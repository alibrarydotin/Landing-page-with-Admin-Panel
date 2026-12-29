import {
  collection,
  deleteField,
  doc,
  limit,
  orderBy,
  query,
  serverTimestamp,
} from 'firebase/firestore';
import {
  deleteDoc,
  getDoc,
  onSnapshot,
  setDoc,
  updateDoc,
} from '../utils/trackedFirestore';
import { auth, db, isPermissionOrSetupError, logFirestoreError, OperationType } from '../firebase';
import {
  DEMO_WEDDING_INVITE,
  DEMO_WEDDING_INVITE_SLUG,
  decodeInviteFromCloud,
  encodeInviteForCloud,
} from '../data/weddingInviteSeed';
import {
  WeddingInviteDoc,
  WeddingInviteRsvpDoc,
} from '../types/weddingInvite';

export const WEDDING_INVITES_COLLECTION = 'weddingInvites';
const CATERING_MODULE_PATH = 'workspaceModules';
const CATERING_MODULE_KEY = 'catering';
const LOCAL_INVITES_CACHE_KEY = 'oms_wedding_invites_cache_v1';
const SESSION_PREVIEW_KEY = 'oms_wedding_invite_preview_draft_v1';
const LOCAL_RSVP_FALLBACK_KEY = 'oms_wedding_invite_rsvps_fallback_v1';

// In-memory draft map for instant zero-read Admin preview
const memoryPreviewDrafts = new Map<string, WeddingInviteDoc>();

export type InviteLoadSource =
  | 'draft-preview'
  | 'catering-mirror'
  | 'dedicated-collection'
  | 'local-cache'
  | 'bundled-demo';

export interface FetchInviteResult {
  invite: WeddingInviteDoc | null;
  source: InviteLoadSource | null;
  rulesPending: boolean;
}

export interface SaveInviteResult {
  invite: WeddingInviteDoc;
  savedToCloud: boolean;
  savedToDedicatedCollection: boolean;
  savedToCateringMirror: boolean;
  rulesPending: boolean;
  errorMessage?: string;
}

export function slugifyInviteCode(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return cleaned || `invite-${Date.now().toString(36)}`;
}

function readLocalInvitesCache(): Record<string, WeddingInviteDoc> {
  try {
    const raw = window.localStorage.getItem(LOCAL_INVITES_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, WeddingInviteDoc>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalInviteCache(invite: WeddingInviteDoc): void {
  try {
    const map = readLocalInvitesCache();
    map[invite.slug] = encodeInviteForCloud(invite);
    window.localStorage.setItem(LOCAL_INVITES_CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

function removeLocalInviteCache(slug: string): void {
  try {
    const map = readLocalInvitesCache();
    if (map[slug]) {
      delete map[slug];
      window.localStorage.setItem(LOCAL_INVITES_CACHE_KEY, JSON.stringify(map));
    }
  } catch {
    // ignore
  }
}

/**
 * Stores an unsaved/live draft invite in memory + sessionStorage so Admin Preview
 * renders immediately with zero Firestore calls and zero 403 errors.
 */
export function setLiveInvitePreviewDraft(invite: WeddingInviteDoc): WeddingInviteDoc {
  const safeSlug = slugifyInviteCode(invite.slug || invite.coupleTitle || 'draft-preview');
  const decoded = decodeInviteFromCloud({ ...invite, slug: safeSlug });
  memoryPreviewDrafts.set(safeSlug, decoded);
  try {
    window.sessionStorage.setItem(
      SESSION_PREVIEW_KEY,
      JSON.stringify({ slug: safeSlug, invite: encodeInviteForCloud(decoded) })
    );
  } catch {
    // ignore storage limits
  }
  return decoded;
}

export function getLiveInvitePreviewDraft(slug: string): WeddingInviteDoc | null {
  const safeSlug = slugifyInviteCode(slug);
  const inMemory = memoryPreviewDrafts.get(safeSlug);
  if (inMemory) return inMemory;
  try {
    const raw = window.sessionStorage.getItem(SESSION_PREVIEW_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { slug?: string; invite?: WeddingInviteDoc };
    if (parsed?.slug === safeSlug && parsed.invite) {
      return decodeInviteFromCloud(parsed.invite);
    }
  } catch {
    // ignore
  }
  return null;
}

function readLocalRsvpFallback(slug: string): WeddingInviteRsvpDoc[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_RSVP_FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Record<string, WeddingInviteRsvpDoc[]>;
    return Array.isArray(parsed[slug]) ? parsed[slug] : [];
  } catch {
    return [];
  }
}

function saveLocalRsvpFallback(slug: string, rsvp: WeddingInviteRsvpDoc): void {
  try {
    const raw = window.localStorage.getItem(LOCAL_RSVP_FALLBACK_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, WeddingInviteRsvpDoc[]>) : {};
    const existing = Array.isArray(parsed[slug]) ? parsed[slug] : [];
    parsed[slug] = [rsvp, ...existing.filter((item) => item.id !== rsvp.id)].slice(0, 100);
    window.localStorage.setItem(LOCAL_RSVP_FALLBACK_KEY, JSON.stringify(parsed));
  } catch {
    // ignore storage quota errors
  }
}

function sanitizeInviteDoc(invite: WeddingInviteDoc): WeddingInviteDoc {
  const safeSlug = slugifyInviteCode(invite.slug || invite.coupleTitle);
  const nowIso = new Date().toISOString();
  const isPublished = Boolean(invite.published);
  return {
    ...invite,
    slug: safeSlug,
    coupleTitle: invite.coupleTitle.trim().slice(0, 140),
    brideName: invite.brideName.trim().slice(0, 60),
    groomName: invite.groomName.trim().slice(0, 60),
    monogram: invite.monogram.trim().slice(0, 20),
    familyLine: invite.familyLine.trim().slice(0, 180),
    storyHeadline: invite.storyHeadline.trim().slice(0, 140),
    storyBody: invite.storyBody.trim().slice(0, 1200),
    weddingDateDisplay: invite.weddingDateDisplay.trim().slice(0, 80),
    weddingDayOfWeek: invite.weddingDayOfWeek.trim().slice(0, 30),
    muhuratTimeDisplay: invite.muhuratTimeDisplay.trim().slice(0, 100),
    venueName: invite.venueName.trim().slice(0, 160),
    venueAddress: invite.venueAddress.trim().slice(0, 300),
    googleMapsUrl: invite.googleMapsUrl.trim().slice(0, 600),
    hashtag: (invite.hashtag || '').trim().slice(0, 80),
    rsvpDeadlineLabel: (invite.rsvpDeadlineLabel || '').trim().slice(0, 120),
    contactLine: (invite.contactLine || '').trim().slice(0, 140),
    heroMedia: (invite.heroMedia || [])
      .filter((s) => s && typeof s.url === 'string' && s.url.trim())
      .slice(0, 12)
      .map((s, idx) => ({
        id: (s.id || `hm-${idx}-${Date.now().toString(36)}`).slice(0, 60),
        url: s.url.trim().slice(0, 800),
        mediaType: s.mediaType === 'video' ? 'video' : 'image',
        caption: (s.caption || '').trim().slice(0, 140),
        posterUrl: (s.posterUrl || '').trim().slice(0, 800),
        ambientThemeId: s.ambientThemeId || 'auto',
      })),
    inLovingMemory: invite.inLovingMemory
      ? {
          enabled: Boolean(invite.inLovingMemory.enabled),
          heading: (invite.inLovingMemory.heading || '').trim().slice(0, 100),
          subheading: (invite.inLovingMemory.subheading || '').trim().slice(0, 140),
          eldersText: (invite.inLovingMemory.eldersText || '').trim().slice(0, 600),
        }
      : undefined,
    familyWelcome: invite.familyWelcome
      ? {
          enabled: Boolean(invite.familyWelcome.enabled),
          heading: (invite.familyWelcome.heading || '').trim().slice(0, 100),
          groomSideLabel: (invite.familyWelcome.groomSideLabel || '').trim().slice(0, 100),
          groomSideRelatives: (invite.familyWelcome.groomSideRelatives || '').trim().slice(0, 900),
          brideSideLabel: (invite.familyWelcome.brideSideLabel || '').trim().slice(0, 100),
          brideSideRelatives: (invite.familyWelcome.brideSideRelatives || '').trim().slice(0, 900),
        }
      : undefined,
    balManuhar: invite.balManuhar
      ? {
          enabled: Boolean(invite.balManuhar.enabled),
          heading: (invite.balManuhar.heading || '').trim().slice(0, 100),
          kidsNames: (invite.balManuhar.kidsNames || '').trim().slice(0, 220),
          quote: (invite.balManuhar.quote || '').trim().slice(0, 320),
        }
      : undefined,
    spiritualEmblem: invite.spiritualEmblem || 'ganesha',
    spiritualBlessingLine: (invite.spiritualBlessingLine || '').trim().slice(0, 140),
    feastMenu: Array.isArray(invite.feastMenu)
      ? invite.feastMenu.slice(0, 8).map((cat, cIdx) => ({
          id: (cat.id || `fm-cat-${cIdx}`).slice(0, 60),
          title: (cat.title || '').trim().slice(0, 80),
          subtitle: (cat.subtitle || '').trim().slice(0, 140),
          items: Array.isArray(cat.items)
            ? cat.items
                .filter((it) => it && typeof it.name === 'string' && it.name.trim())
                .slice(0, 20)
                .map((it, iIdx) => ({
                  id: (it.id || `fm-it-${cIdx}-${iIdx}`).slice(0, 60),
                  name: it.name.trim().slice(0, 90),
                  description: (it.description || '').trim().slice(0, 180),
                  dietary: it.dietary || 'Pure Veg',
                }))
            : [],
        }))
      : undefined,
    published: isPublished,
    status: isPublished ? 'published' : 'draft',
    createdAtIso: invite.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  };
}

/** Reads the publicly-readable workspaceModules/catering.payload.publishedInvites map. */
async function readPublishedInvitesFromCateringMirror(): Promise<Record<string, WeddingInviteDoc>> {
  try {
    const snap = await getDoc(doc(db, CATERING_MODULE_PATH, CATERING_MODULE_KEY));
    if (!snap.exists()) return {};
    const data = snap.data() as { payload?: { publishedInvites?: Record<string, WeddingInviteDoc> } };
    const map = data?.payload?.publishedInvites;
    if (!map || typeof map !== 'object') return {};
    const decoded: Record<string, WeddingInviteDoc> = {};
    for (const [k, val] of Object.entries(map)) {
      if (val && typeof val === 'object' && val.coupleTitle) {
        decoded[k] = decodeInviteFromCloud({ ...val, slug: k });
      }
    }
    return decoded;
  } catch {
    return {};
  }
}

/**
 * Resolves an invite for `#/invite/:slug` with ZERO 403 crashes:
 * 1. Live in-memory / sessionStorage preview draft (instant)
 * 2. Already-publicly-readable `workspaceModules/catering -> payload.publishedInvites[slug]`
 * 3. Dedicated `/weddingInvites/{slug}` doc (catches permission-denied gracefully)
 * 4. Local browser cache
 * 5. Bundled `DEMO_WEDDING_INVITE`
 */
export async function fetchWeddingInviteBySlug(slug: string): Promise<FetchInviteResult> {
  const safeSlug = slugifyInviteCode(slug);

  // 1. Live Admin preview draft
  const draft = getLiveInvitePreviewDraft(safeSlug);
  if (draft) {
    return { invite: draft, source: 'draft-preview', rulesPending: false };
  }

  let rulesPending = false;

  // 2. Publicly-readable catering module mirror (works even before new rules are published!)
  const mirrorMap = await readPublishedInvitesFromCateringMirror();
  if (mirrorMap[safeSlug]) {
    writeLocalInviteCache(mirrorMap[safeSlug]);
    return { invite: mirrorMap[safeSlug], source: 'catering-mirror', rulesPending: false };
  }

  // 3. Dedicated /weddingInvites/{slug} collection (gracefully catch permission-denied)
  try {
    const ref = doc(db, WEDDING_INVITES_COLLECTION, safeSlug);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const decoded = decodeInviteFromCloud({ ...(snap.data() as WeddingInviteDoc), slug: snap.id });
      writeLocalInviteCache(decoded);
      return { invite: decoded, source: 'dedicated-collection', rulesPending: false };
    }
  } catch (err) {
    if (isPermissionOrSetupError(err)) {
      rulesPending = true;
    } else if (safeSlug !== DEMO_WEDDING_INVITE_SLUG) {
      logFirestoreError(err, OperationType.GET, `${WEDDING_INVITES_COLLECTION}/${safeSlug}`);
    }
  }

  // 4. Local saved cache (survives reload when rules aren't published yet)
  const localMap = readLocalInvitesCache();
  if (localMap[safeSlug]) {
    return {
      invite: decodeInviteFromCloud({ ...localMap[safeSlug], slug: safeSlug }),
      source: 'local-cache',
      rulesPending,
    };
  }

  // 5. Built-in bundled demo invite
  if (safeSlug === DEMO_WEDDING_INVITE_SLUG) {
    return {
      invite: decodeInviteFromCloud(DEMO_WEDDING_INVITE),
      source: 'bundled-demo',
      rulesPending,
    };
  }

  return { invite: null, source: null, rulesPending };
}

/**
 * Merges invites from the catering module mirror, local cache, and dedicated
 * `/weddingInvites` collection without crashing if `/weddingInvites` rules are not yet published.
 */
export function subscribeAllWeddingInvites(
  onUpdate: (invites: WeddingInviteDoc[], meta: { rulesPending: boolean }) => void,
  onWarning?: (message: string) => void
): () => void {
  let cancelled = false;
  let rulesPending = false;
  let mirrorMap: Record<string, WeddingInviteDoc> = {};
  let dedicatedMap: Record<string, WeddingInviteDoc> = {};

  const emitMerged = () => {
    if (cancelled) return;
    const localMap = readLocalInvitesCache();
    const combined: Record<string, WeddingInviteDoc> = {};
    for (const [k, v] of Object.entries(localMap)) {
      combined[k] = decodeInviteFromCloud({ ...v, slug: k });
    }
    for (const [k, v] of Object.entries(mirrorMap)) {
      combined[k] = v;
    }
    for (const [k, v] of Object.entries(dedicatedMap)) {
      combined[k] = v;
    }
    const list = Object.values(combined).sort((a, b) =>
      (b.updatedAtIso || '').localeCompare(a.updatedAtIso || '')
    );
    onUpdate(list, { rulesPending });
  };

  // Initial load from publicly-readable catering mirror + local cache
  readPublishedInvitesFromCateringMirror().then((map) => {
    if (cancelled) return;
    mirrorMap = map;
    emitMerged();
  });

  // Also subscribe to dedicated /weddingInvites collection when rules allow
  const q = query(
    collection(db, WEDDING_INVITES_COLLECTION),
    orderBy('updatedAtIso', 'desc'),
    limit(100)
  );
  const unsub = onSnapshot(
    q,
    (snap) => {
      const next: Record<string, WeddingInviteDoc> = {};
      snap.docs.forEach((d) => {
        next[d.id] = decodeInviteFromCloud({ ...(d.data() as WeddingInviteDoc), slug: d.id });
      });
      dedicatedMap = next;
      rulesPending = false;
      emitMerged();
    },
    (err) => {
      if (isPermissionOrSetupError(err)) {
        rulesPending = true;
        emitMerged();
        onWarning?.(
          'Dedicated /weddingInvites rules are not yet published in Firebase Console. Published invites are syncing safely via the existing Catering cloud mirror and browser cache.'
        );
        return;
      }
      logFirestoreError(err, OperationType.LIST, WEDDING_INVITES_COLLECTION);
      emitMerged();
    }
  );

  return () => {
    cancelled = true;
    unsub();
  };
}

/**
 * Saves an invite cleanly:
 * - Always caches in memory + localStorage so Preview works instantly.
 * - Mirrors into already-deployed `workspaceModules/catering.payload.publishedInvites[slug]`.
 * - Also writes to `/weddingInvites/{slug}` (gracefully reports `rulesPending` on 403).
 */
export async function saveWeddingInvite(invite: WeddingInviteDoc): Promise<SaveInviteResult> {
  const sanitized = sanitizeInviteDoc(invite);
  const cloudEncoded = encodeInviteForCloud(sanitized);
  const decodedForUi = decodeInviteFromCloud(sanitized);

  // Instant local persistence + live preview availability
  writeLocalInviteCache(decodedForUi);
  setLiveInvitePreviewDraft(decodedForUi);

  let savedToDedicatedCollection = false;
  let savedToCateringMirror = false;
  let rulesPending = false;
  let errorMessage: string | undefined;

  // 1. Mirror to publicly-readable workspaceModules/catering (already allowed in live rules)
  if (auth.currentUser?.uid) {
    try {
      const cateringRef = doc(db, CATERING_MODULE_PATH, CATERING_MODULE_KEY);
      const revision = `invite:${Date.now()}`;
      if (sanitized.published) {
        await updateDoc(cateringRef, {
          [`payload.publishedInvites.${sanitized.slug}`]: cloudEncoded,
          revision,
          updatedBy: auth.currentUser.uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(cateringRef, {
          [`payload.publishedInvites.${sanitized.slug}`]: deleteField(),
          revision,
          updatedBy: auth.currentUser.uid,
          updatedAt: serverTimestamp(),
        });
      }
      savedToCateringMirror = true;
    } catch {
      // Non-fatal: catering doc may not exist yet or user lacks staff role
    }
  }

  // 2. Write to dedicated /weddingInvites/{slug} collection
  try {
    const ref = doc(db, WEDDING_INVITES_COLLECTION, sanitized.slug);
    await setDoc(ref, cloudEncoded);
    savedToDedicatedCollection = true;
  } catch (err) {
    if (isPermissionOrSetupError(err)) {
      rulesPending = true;
      errorMessage = savedToCateringMirror
        ? 'Saved & published via Catering Cloud Mirror (works publicly right now). Publish firestore.rules to also enable the dedicated /weddingInvites collection.'
        : 'Saved locally on this device. Sign in as Staff/Admin and publish firestore.rules for full cross-device cloud sync.';
    } else {
      logFirestoreError(err, OperationType.WRITE, `${WEDDING_INVITES_COLLECTION}/${sanitized.slug}`);
      errorMessage = err instanceof Error ? err.message : 'Cloud save failed; saved locally.';
    }
  }

  return {
    invite: decodedForUi,
    savedToCloud: savedToDedicatedCollection || savedToCateringMirror,
    savedToDedicatedCollection,
    savedToCateringMirror,
    rulesPending,
    errorMessage,
  };
}

export async function deleteWeddingInvite(slug: string): Promise<void> {
  const safeSlug = slugifyInviteCode(slug);
  removeLocalInviteCache(safeSlug);
  memoryPreviewDrafts.delete(safeSlug);

  if (auth.currentUser?.uid) {
    try {
      await updateDoc(doc(db, CATERING_MODULE_PATH, CATERING_MODULE_KEY), {
        [`payload.publishedInvites.${safeSlug}`]: deleteField(),
        revision: `invite-del:${Date.now()}`,
        updatedBy: auth.currentUser.uid,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // non-fatal
    }
  }

  try {
    const ref = doc(db, WEDDING_INVITES_COLLECTION, safeSlug);
    await deleteDoc(ref);
  } catch (err) {
    if (!isPermissionOrSetupError(err)) {
      logFirestoreError(err, OperationType.DELETE, `${WEDDING_INVITES_COLLECTION}/${safeSlug}`);
      throw err;
    }
  }
}

export async function submitInviteRsvp(
  inviteSlug: string,
  input: Omit<WeddingInviteRsvpDoc, 'id' | 'inviteSlug' | 'createdAtIso'>
): Promise<{ rsvp: WeddingInviteRsvpDoc; savedToCloud: boolean }> {
  const safeSlug = slugifyInviteCode(inviteSlug);
  const rsvpId = `rsvp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const rsvp: WeddingInviteRsvpDoc = {
    id: rsvpId,
    inviteSlug: safeSlug,
    guestName: input.guestName.trim().slice(0, 120),
    phone: input.phone.trim().slice(0, 30),
    attending: input.attending,
    guestCount: Math.max(1, Math.min(20, Math.round(Number(input.guestCount) || 1))),
    dietaryPref: input.dietaryPref.trim().slice(0, 80) || 'Pure Veg',
    message: (input.message || '').trim().slice(0, 500),
    createdAtIso: new Date().toISOString(),
  };

  try {
    const ref = doc(db, WEDDING_INVITES_COLLECTION, safeSlug, 'rsvps', rsvpId);
    await setDoc(ref, rsvp);
    return { rsvp, savedToCloud: true };
  } catch (err) {
    // Save local confirmation fallback so guests always see instant confirmation
    // even before updated Firestore rules are published in Firebase Console.
    if (!isPermissionOrSetupError(err)) {
      logFirestoreError(
        err,
        OperationType.CREATE,
        `${WEDDING_INVITES_COLLECTION}/${safeSlug}/rsvps/${rsvpId}`
      );
    }
    saveLocalRsvpFallback(safeSlug, rsvp);
    return { rsvp, savedToCloud: false };
  }
}

export function subscribeInviteRsvps(
  inviteSlug: string,
  onUpdate: (rsvps: WeddingInviteRsvpDoc[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const safeSlug = slugifyInviteCode(inviteSlug);
  const q = query(
    collection(db, WEDDING_INVITES_COLLECTION, safeSlug, 'rsvps'),
    orderBy('createdAtIso', 'desc'),
    limit(300)
  );
  return onSnapshot(
    q,
    (snap) => {
      const cloudRsvps: WeddingInviteRsvpDoc[] = snap.docs.map((d) => ({
        ...(d.data() as WeddingInviteRsvpDoc),
        id: d.id,
      }));
      const localFallback = readLocalRsvpFallback(safeSlug);
      const seen = new Set(cloudRsvps.map((r) => r.id));
      const merged = [...cloudRsvps, ...localFallback.filter((r) => !seen.has(r.id))];
      onUpdate(merged);
    },
    (err) => {
      if (!isPermissionOrSetupError(err)) {
        logFirestoreError(err, OperationType.LIST, `${WEDDING_INVITES_COLLECTION}/${safeSlug}/rsvps`);
      }
      onUpdate(readLocalRsvpFallback(safeSlug));
      onError?.(err);
    }
  );
}
