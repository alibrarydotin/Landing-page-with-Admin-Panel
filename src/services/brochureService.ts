import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  type BrochureAccessType,
  type BrochureFormDraft,
  type BrochureRecord,
  type BrochureVideoHotspot,
  normalizeVideoButtonShape,
  normalizeVideoButtonSize,
  normalizeVideoHotspotMode,
} from '../types/brochure';
import { parseYouTubeVideo } from '../utils/youtube';

const BROCHURES_COLLECTION = 'brochures';
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
const MIN_HOTSPOT_WIDTH_PCT = 10;
const MIN_HOTSPOT_HEIGHT_PCT = 7;

function clampPct(value: number, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.round(Math.max(min, Math.min(max, n)) * 100) / 100;
}

function sanitizeVideoHotspots(
  raw: BrochureVideoHotspot[] | undefined,
  totalPages: number
): BrochureVideoHotspot[] {
  if (!Array.isArray(raw)) return [];
  const safeList: BrochureVideoHotspot[] = [];
  for (let i = 0; i < raw.length && safeList.length < 100; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const parsed = parseYouTubeVideo(item.youtubeUrl || item.youtubeId);
    if (!parsed) continue;
    const x = clampPct(item.x, 0, 100 - MIN_HOTSPOT_WIDTH_PCT);
    const y = clampPct(item.y, 0, 100 - MIN_HOTSPOT_HEIGHT_PCT);
    const width = clampPct(item.width, MIN_HOTSPOT_WIDTH_PCT, 100 - x);
    const height = clampPct(item.height, MIN_HOTSPOT_HEIGHT_PCT, 100 - y);
    const page = Math.max(1, Math.min(totalPages, Math.floor(Number(item.page) || 1)));
    const mode = normalizeVideoHotspotMode(item.mode);
    const label = (typeof item.label === 'string' ? item.label.trim() : 'Watch Video').slice(0, 60) || 'Watch Video';
    const accentColor =
      typeof item.accentColor === 'string' && HEX_COLOR_REGEX.test(item.accentColor.trim())
        ? item.accentColor.trim()
        : '#d97706';
    const id =
      typeof item.id === 'string' && item.id.trim()
        ? item.id.trim().slice(0, 64)
        : `vh-${Date.now().toString(36)}-${i}`;

    safeList.push({
      id,
      page,
      x,
      y,
      width,
      height,
      youtubeUrl: parsed.watchUrl,
      youtubeId: parsed.videoId,
      label,
      mode,
      accentColor,
      buttonShape: normalizeVideoButtonShape(item.buttonShape),
      buttonSize: normalizeVideoButtonSize(item.buttonSize),
    });
  }
  return safeList;
}

function logBrochureFirestoreError(operation: string, path: string, err: unknown): never {
  const user = auth.currentUser;
  console.error(
    'Firestore Error:',
    JSON.stringify({
      operation,
      path,
      error: err instanceof Error ? err.message : String(err),
      uid: user?.uid || null,
      email: user?.email || null,
    })
  );
  throw err;
}

function generateBrochureId(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  return slug ? `${slug}-${suffix}` : `brochure-${suffix}`;
}

export async function listPublicBrochures(): Promise<BrochureRecord[]> {
  try {
    const q = query(
      collection(db, BROCHURES_COLLECTION),
      where('published', '==', true),
      limit(100)
    );
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({ ...(d.data() as BrochureRecord), id: d.id }));
    rows.sort((a, b) => {
      if (a.featured !== b.featured) return a.featured ? -1 : 1;
      return String(b.updatedAtIso || '').localeCompare(String(a.updatedAtIso || ''));
    });
    return rows;
  } catch (err) {
    logBrochureFirestoreError('list', BROCHURES_COLLECTION, err);
  }
}

export async function listAllBrochuresAdmin(): Promise<BrochureRecord[]> {
  try {
    const q = query(collection(db, BROCHURES_COLLECTION), limit(150));
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({ ...(d.data() as BrochureRecord), id: d.id }));
    rows.sort((a, b) => String(b.updatedAtIso || '').localeCompare(String(a.updatedAtIso || '')));
    return rows;
  } catch (err) {
    logBrochureFirestoreError('list', BROCHURES_COLLECTION, err);
  }
}

export async function saveBrochureRecord(
  draft: BrochureFormDraft,
  existing?: BrochureRecord | null
): Promise<BrochureRecord> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in as an authorized admin to save brochures.');
  }

  const title = draft.title.trim().slice(0, 160);
  if (!title) {
    throw new Error('Brochure title is required.');
  }
  const fileUrl = draft.fileUrl.trim();
  if (!fileUrl || (!fileUrl.startsWith('https://') && !fileUrl.startsWith('/api/'))) {
    throw new Error('Please upload a PDF or EPUB file first so a valid HTTPS file URL is available.');
  }

  const id = existing?.id || draft.id || generateBrochureId(title);
  const nowIso = new Date().toISOString();
  const totalPages = Math.max(1, Math.min(2000, Math.floor(Number(draft.totalPages) || 1)));
  const hardLockAfterPage = Math.max(
    0,
    Math.min(2000, Math.floor(Number(draft.hardLockAfterPage) || 0))
  );
  const accessType: BrochureAccessType = draft.accessType === 'PAID' ? 'PAID' : 'FREE';
  const dynamicWatermark = Boolean(draft.dynamicWatermark || draft.watermarkEnabled);
  const fileFormat = draft.fileFormat === 'epub' ? 'epub' : 'pdf';

  const payload: Record<string, unknown> = {
    id,
    title,
    subtitle: draft.subtitle.trim().slice(0, 280),
    author: (draft.author || '').trim().slice(0, 160),
    description: (draft.description || '').trim().slice(0, 1200),
    category: (draft.category.trim() || 'Corporate').slice(0, 60),
    published: Boolean(draft.published),
    featured: Boolean(draft.featured),
    fileFormat,
    fileUrl: fileUrl.slice(0, 2048),
    fileName: draft.fileName.trim().slice(0, 200),
    fileSizeBytes: Math.max(0, Math.min(200_000_000, Math.floor(Number(draft.fileSizeBytes) || 0))),
    storageProvider: draft.storageProvider,
    providerFileId: draft.providerFileId.trim().slice(0, 512),
    resourceType: draft.resourceType || 'raw',
    totalPages,
    isLinearized: fileFormat === 'epub' ? true : Boolean(draft.isLinearized),
    coverThumbnailUrl: draft.coverThumbnailUrl.trim().slice(0, 200000),
    accessType,
    allowDownload: accessType === 'FREE' ? Boolean(draft.allowDownload) : false,
    freePreviewRanges: draft.freePreviewRanges.trim().slice(0, 200),
    blurTeaserPages: draft.blurTeaserPages.trim().slice(0, 200),
    hardLockAfterPage,
    allowAccessibleView: Boolean(draft.allowAccessibleView),
    watermarkEnabled: dynamicWatermark,
    dynamicWatermark,
    videoHotspots: sanitizeVideoHotspots(draft.videoHotspots, totalPages),
    createdByUid: existing?.createdByUid || user.uid,
    updatedByUid: user.uid,
    createdAtIso: existing?.createdAtIso || nowIso,
    updatedAtIso: nowIso,
    createdAt: existing?.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, BROCHURES_COLLECTION, id), payload);
    return {
      ...(payload as unknown as BrochureRecord),
      id,
    };
  } catch (err) {
    logBrochureFirestoreError(existing ? 'update' : 'create', `${BROCHURES_COLLECTION}/${id}`, err);
  }
}

export async function quickUpdateBrochureFields(
  brochureId: string,
  patch: Partial<
    Pick<
      BrochureRecord,
      'published' | 'accessType' | 'allowDownload' | 'featured' | 'dynamicWatermark' | 'watermarkEnabled'
    >
  >
): Promise<{ updatedByUid: string; updatedAtIso: string }> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in as an authorized admin to update brochures.');
  }

  const nowIso = new Date().toISOString();
  const payload: Record<string, unknown> = {
    ...patch,
    updatedByUid: user.uid,
    updatedAtIso: nowIso,
    updatedAt: serverTimestamp(),
  };

  if (patch.accessType === 'PAID') {
    payload.allowDownload = false;
  }
  if (typeof patch.dynamicWatermark === 'boolean') {
    payload.watermarkEnabled = patch.dynamicWatermark;
  }

  try {
    await updateDoc(doc(db, BROCHURES_COLLECTION, brochureId), payload);
    return { updatedByUid: user.uid, updatedAtIso: nowIso };
  } catch (err) {
    logBrochureFirestoreError('update', `${BROCHURES_COLLECTION}/${brochureId}`, err);
  }
}

export async function deleteBrochureRecord(brochureId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, BROCHURES_COLLECTION, brochureId));
  } catch (err) {
    logBrochureFirestoreError('delete', `${BROCHURES_COLLECTION}/${brochureId}`, err);
  }
}
