import {
  collection,
  doc,
  limit,
  orderBy,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import {
  deleteDoc,
  getDocs,
  setDoc,
  updateDoc,
} from '../utils/trackedFirestore';
import {
  db,
  handleFirestoreError,
  logFirestoreError,
  OperationType,
} from '../firebase';
import { getCachedMasterCatalogue } from './masterCatalogueService';
import { getCachedEquipmentAssets, getCachedVenues } from './vendorVenueService';
import type {
  CatalogueItemDoc,
  CloudMediaFileKind,
  CloudMediaRecord,
  CloudStorageProviderId,
  EventDecorItem,
  GiftCatalogItem,
  MasterCataloguePageDoc,
  MediaUploadLogEntry,
  MenuItem,
  SeoSocialConfig,
  StoreSettings,
  TrustCredential,
  VenueProfileDoc,
  EquipmentAssetDoc,
  CakeDesignExample,
} from '../types/oms';

const MEDIA_COLLECTION = 'cloudMediaLibrary';
const LOGS_COLLECTION = 'mediaUploadLogs';
const MEDIA_CACHE_TTL_MS = 5 * 60 * 1000;
const LOGS_CACHE_TTL_MS = 3 * 60 * 1000;
const USAGE_CACHE_TTL_MS = 3 * 60 * 1000;
const MEDIA_SS_KEY = 'oms_cloud_media_cache_v1';

let mediaListCache: { records: CloudMediaRecord[]; maxCount: number; fetchedAtMs: number } | null = null;
let inFlightMediaList: Promise<CloudMediaRecord[]> | null = null;
let logsListCache: { key: string; logs: MediaUploadLogEntry[]; fetchedAtMs: number } | null = null;
let usageCollectionsCache: {
  venues: VenueProfileDoc[];
  equipmentAssets: EquipmentAssetDoc[];
  cataloguePages: MasterCataloguePageDoc[];
  catalogueItems: CatalogueItemDoc[];
  fetchedAtMs: number;
} | null = null;

function readMediaSessionCache(): { records: CloudMediaRecord[]; maxCount: number; fetchedAtMs: number } | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.sessionStorage.getItem(MEDIA_SS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      records?: CloudMediaRecord[];
      maxCount?: number;
      fetchedAtMs?: number;
    };
    if (
      !Array.isArray(parsed.records) ||
      typeof parsed.fetchedAtMs !== 'number' ||
      Date.now() - parsed.fetchedAtMs > MEDIA_CACHE_TTL_MS
    ) {
      return null;
    }
    return {
      records: parsed.records,
      maxCount: Number(parsed.maxCount) || parsed.records.length,
      fetchedAtMs: parsed.fetchedAtMs,
    };
  } catch {
    return null;
  }
}

function writeMediaCache(records: CloudMediaRecord[], maxCount: number): void {
  const entry = { records, maxCount, fetchedAtMs: Date.now() };
  mediaListCache = entry;
  try {
    if (typeof window !== 'undefined' && records.length <= 200) {
      window.sessionStorage.setItem(MEDIA_SS_KEY, JSON.stringify(entry));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function invalidateCloudMediaCache(): void {
  mediaListCache = null;
  logsListCache = null;
  try {
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem(MEDIA_SS_KEY);
    }
  } catch {
    // ignore
  }
}

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const cleaned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      cleaned[k] = v;
    }
  }
  return cleaned as T;
}

export async function listCloudMediaRecords(
  maxCount = 50,
  options?: { forceRefresh?: boolean }
): Promise<CloudMediaRecord[]> {
  const forceRefresh = Boolean(options?.forceRefresh);
  if (!forceRefresh) {
    if (
      mediaListCache &&
      Date.now() - mediaListCache.fetchedAtMs < MEDIA_CACHE_TTL_MS &&
      mediaListCache.maxCount >= maxCount
    ) {
      return mediaListCache.records.slice(0, maxCount);
    }
    const ss = readMediaSessionCache();
    if (ss && ss.maxCount >= maxCount) {
      mediaListCache = ss;
      return ss.records.slice(0, maxCount);
    }
    if (inFlightMediaList) {
      const shared = await inFlightMediaList;
      return shared.slice(0, maxCount);
    }
  }

  const fetchPromise = (async () => {
    try {
      const q = query(
        collection(db, MEDIA_COLLECTION),
        orderBy('createdAt', 'desc'),
        limit(maxCount)
      );
      const snap = await getDocs(q);
      const sorted = snap.docs
        .map((d) => d.data() as CloudMediaRecord)
        .sort((a, b) =>
          String(b.createdAtIso || '').localeCompare(String(a.createdAtIso || ''))
        );
      writeMediaCache(sorted, maxCount);
      return sorted;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, MEDIA_COLLECTION);
      return [];
    } finally {
      inFlightMediaList = null;
    }
  })();

  if (!forceRefresh) {
    inFlightMediaList = fetchPromise;
  }
  return fetchPromise;
}

export function normalizeMediaUrlKey(raw: string): string {
  const cleaned = raw.trim().split('?')[0].split('#')[0];
  return cleaned.replace(/\/+$/, '').toLowerCase();
}

/**
 * Separates unique cloud media records from duplicate Firestore metadata entries
 * pointing to the same provider file ID or normalized HTTPS URL (keeps newest).
 */
export function partitionUniqueAndDuplicateMedia(records: CloudMediaRecord[]): {
  uniqueRecords: CloudMediaRecord[];
  duplicateRecords: CloudMediaRecord[];
} {
  const sorted = [...records].sort((a, b) =>
    String(b.createdAtIso || '').localeCompare(String(a.createdAtIso || ''))
  );
  const seenFileIds = new Set<string>();
  const seenUrls = new Set<string>();
  const uniqueRecords: CloudMediaRecord[] = [];
  const duplicateRecords: CloudMediaRecord[] = [];

  for (const rec of sorted) {
    const idKey = rec.providerFileId
      ? `${rec.provider}:${rec.providerFileId.trim().toLowerCase()}`
      : '';
    const urlKey = rec.publicUrl ? normalizeMediaUrlKey(rec.publicUrl) : '';

    const isDup =
      (idKey && seenFileIds.has(idKey)) || (urlKey && seenUrls.has(urlKey));
    if (isDup) {
      duplicateRecords.push(rec);
      continue;
    }
    if (idKey) seenFileIds.add(idKey);
    if (urlKey) seenUrls.add(urlKey);
    uniqueRecords.push(rec);
  }

  return { uniqueRecords, duplicateRecords };
}

export interface SaveCloudMediaInput {
  fileName: string;
  publicUrl: string;
  provider: CloudStorageProviderId;
  providerFileId: string;
  resourceType?: 'image' | 'video' | 'raw';
  mimeType: string;
  fileKind: CloudMediaFileKind;
  category: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  altText?: string;
  tags?: string[];
  verified: boolean;
  uploadedByUid: string;
  uploadedByEmail: string;
}

export async function saveCloudMediaRecord(
  input: SaveCloudMediaInput
): Promise<CloudMediaRecord> {
  const id = makeSafeId('med');
  const nowIso = new Date().toISOString();
  const payload: CloudMediaRecord = {
    id,
    fileName: input.fileName.trim().slice(0, 200) || 'untitled',
    publicUrl: input.publicUrl.trim().slice(0, 1000),
    provider: input.provider,
    providerFileId: input.providerFileId.trim().slice(0, 300),
    resourceType: input.resourceType,
    mimeType: input.mimeType.slice(0, 100),
    fileKind: input.fileKind,
    category: input.category.trim().slice(0, 80) || 'general',
    sizeBytes: Math.max(1, Math.min(104857600, Math.round(input.sizeBytes))),
    width: input.width && input.width > 0 ? Math.min(20000, Math.round(input.width)) : undefined,
    height: input.height && input.height > 0 ? Math.min(20000, Math.round(input.height)) : undefined,
    altText: input.altText ? input.altText.trim().slice(0, 240) : undefined,
    tags: input.tags
      ? input.tags
          .map((t) => t.trim().slice(0, 40))
          .filter(Boolean)
          .slice(0, 15)
      : undefined,
    verified: Boolean(input.verified),
    uploadedByUid: input.uploadedByUid,
    uploadedByEmail: input.uploadedByEmail.slice(0, 254),
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  try {
    await setDoc(doc(db, MEDIA_COLLECTION, id), {
      ...stripUndefined(payload as unknown as Record<string, unknown>),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (mediaListCache) {
      const next = [payload, ...mediaListCache.records.filter((r) => r.id !== payload.id)];
      writeMediaCache(next, Math.max(mediaListCache.maxCount, next.length));
    }
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${MEDIA_COLLECTION}/${id}`);
    throw err;
  }
}

export async function updateCloudMediaRecord(
  existing: CloudMediaRecord,
  patch: Partial<
    Pick<
      CloudMediaRecord,
      | 'fileName'
      | 'category'
      | 'altText'
      | 'tags'
      | 'publicUrl'
      | 'provider'
      | 'providerFileId'
      | 'resourceType'
      | 'mimeType'
      | 'fileKind'
      | 'sizeBytes'
      | 'width'
      | 'height'
      | 'verified'
    >
  >
): Promise<CloudMediaRecord> {
  const nowIso = new Date().toISOString();
  const next: CloudMediaRecord = {
    ...existing,
    ...patch,
    id: existing.id,
    uploadedByUid: existing.uploadedByUid,
    uploadedByEmail: existing.uploadedByEmail,
    createdAtIso: existing.createdAtIso,
    fileName: (patch.fileName ?? existing.fileName).trim().slice(0, 200) || existing.fileName,
    category: (patch.category ?? existing.category).trim().slice(0, 80) || 'general',
    altText:
      patch.altText !== undefined
        ? patch.altText.trim().slice(0, 240) || undefined
        : existing.altText,
    tags:
      patch.tags !== undefined
        ? patch.tags
            .map((t) => t.trim().slice(0, 40))
            .filter(Boolean)
            .slice(0, 15)
        : existing.tags,
    updatedAtIso: nowIso,
  };

  try {
    await updateDoc(doc(db, MEDIA_COLLECTION, existing.id), {
      fileName: next.fileName,
      publicUrl: next.publicUrl.trim().slice(0, 1000),
      provider: next.provider,
      providerFileId: next.providerFileId.trim().slice(0, 300),
      ...(next.resourceType ? { resourceType: next.resourceType } : {}),
      mimeType: next.mimeType.slice(0, 100),
      fileKind: next.fileKind,
      category: next.category,
      sizeBytes: Math.max(1, Math.min(104857600, Math.round(next.sizeBytes))),
      ...(next.width ? { width: Math.min(20000, Math.round(next.width)) } : {}),
      ...(next.height ? { height: Math.min(20000, Math.round(next.height)) } : {}),
      ...(next.altText !== undefined ? { altText: next.altText ?? '' } : {}),
      ...(next.tags !== undefined ? { tags: next.tags ?? [] } : {}),
      verified: Boolean(next.verified),
      updatedAtIso: nowIso,
      updatedAt: serverTimestamp(),
    });
    if (mediaListCache) {
      const nextList = mediaListCache.records.map((r) => (r.id === next.id ? next : r));
      writeMediaCache(nextList, mediaListCache.maxCount);
    }
    return next;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${MEDIA_COLLECTION}/${existing.id}`);
    throw err;
  }
}

export async function deleteCloudMediaRecord(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, MEDIA_COLLECTION, id));
    if (mediaListCache) {
      const nextList = mediaListCache.records.filter((r) => r.id !== id);
      writeMediaCache(nextList, mediaListCache.maxCount);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${MEDIA_COLLECTION}/${id}`);
    throw err;
  }
}

export async function appendMediaUploadLog(input: {
  action: 'upload' | 'replace' | 'delete' | 'error';
  provider: CloudStorageProviderId;
  fileName: string;
  publicUrl?: string;
  status: 'success' | 'failed';
  errorMessage?: string;
  uploadedByUid: string;
  uploadedByEmail: string;
}): Promise<MediaUploadLogEntry | null> {
  const id = makeSafeId('mlog');
  const nowIso = new Date().toISOString();
  const safePublicUrl =
    input.publicUrl && input.publicUrl.startsWith('https://')
      ? input.publicUrl.slice(0, 1000)
      : undefined;

  const entry: MediaUploadLogEntry = {
    id,
    action: input.action,
    provider: input.provider,
    fileName: input.fileName.trim().slice(0, 200) || 'untitled',
    publicUrl: safePublicUrl,
    status: input.status,
    errorMessage: input.errorMessage ? input.errorMessage.slice(0, 500) : undefined,
    uploadedByUid: input.uploadedByUid,
    uploadedByEmail: input.uploadedByEmail.slice(0, 254),
    createdAtIso: nowIso,
  };

  try {
    await setDoc(doc(db, LOGS_COLLECTION, id), {
      ...stripUndefined(entry as unknown as Record<string, unknown>),
      createdAt: serverTimestamp(),
    });
    if (logsListCache) {
      logsListCache = {
        ...logsListCache,
        logs: [entry, ...logsListCache.logs.filter((l) => l.id !== entry.id)].slice(0, 50),
      };
    }
    return entry;
  } catch (err) {
    // Log silently so audit log failures never hide the real upload error
    logFirestoreError(err, OperationType.CREATE, `${LOGS_COLLECTION}/${id}`);
    return null;
  }
}

export async function listMediaUploadLogs(
  maxCount = 30,
  options?: { isOwner?: boolean; uid?: string; forceRefresh?: boolean }
): Promise<MediaUploadLogEntry[]> {
  const cacheKey = `${options?.isOwner ? 'owner' : options?.uid || 'anon'}:${maxCount}`;
  if (
    !options?.forceRefresh &&
    logsListCache &&
    logsListCache.key === cacheKey &&
    Date.now() - logsListCache.fetchedAtMs < LOGS_CACHE_TTL_MS
  ) {
    return logsListCache.logs;
  }
  try {
    const colRef = collection(db, LOGS_COLLECTION);
    const q =
      options && !options.isOwner && options.uid
        ? query(
            colRef,
            where('uploadedByUid', '==', options.uid),
            orderBy('createdAt', 'desc'),
            limit(maxCount)
          )
        : query(colRef, orderBy('createdAt', 'desc'), limit(maxCount));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => d.data() as MediaUploadLogEntry);
    logsListCache = { key: cacheKey, logs: list, fetchedAtMs: Date.now() };
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, LOGS_COLLECTION);
    return [];
  }
}

export async function deleteMediaUploadLog(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, LOGS_COLLECTION, id));
    if (logsListCache) {
      logsListCache = {
        ...logsListCache,
        logs: logsListCache.logs.filter((l) => l.id !== id),
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${LOGS_COLLECTION}/${id}`);
    throw err;
  }
}

export interface WebsiteUsageScanContext {
  settings?: StoreSettings;
  menuItems?: MenuItem[];
  decorItems?: EventDecorItem[];
  giftItems?: GiftCatalogItem[];
  venues?: VenueProfileDoc[];
  equipmentAssets?: EquipmentAssetDoc[];
  cataloguePages?: MasterCataloguePageDoc[];
  catalogueItems?: CatalogueItemDoc[];
  cakeExamples?: CakeDesignExample[];
  trustCredentials?: TrustCredential[];
  seoSocial?: SeoSocialConfig;
}

function normalizeUrlForCompare(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  try {
    if (/^https?:\/\//i.test(trimmed)) {
      const parsed = new URL(trimmed);
      parsed.searchParams.delete('v');
      return parsed.toString().replace(/\/+$/, '').toLowerCase();
    }
  } catch {
    // Fall back to plain lowercase compare
  }
  return trimmed.toLowerCase();
}

function objectContainsUrl(obj: unknown, needle: string): boolean {
  if (!obj || !needle) return false;
  if (typeof obj === 'string') {
    return normalizeUrlForCompare(obj).includes(needle);
  }
  if (Array.isArray(obj)) {
    return obj.some((item) => objectContainsUrl(item, needle));
  }
  if (typeof obj === 'object') {
    return Object.values(obj as Record<string, unknown>).some((v) =>
      objectContainsUrl(v, needle)
    );
  }
  return false;
}

/**
 * Scans live website data structures to detect whether a media URL is actively
 * referenced anywhere on the storefront or admin panel before allowing deletion.
 */
export function findMediaUrlUsages(
  targetUrl: string,
  ctx: WebsiteUsageScanContext
): string[] {
  const needle = normalizeUrlForCompare(targetUrl);
  if (!needle) return [];
  const usages: string[] = [];

  if (ctx.settings?.theme && objectContainsUrl(ctx.settings.theme, needle)) {
    usages.push('Landing Theme, Logos & Hero Slides');
  }
  if (ctx.settings?.catalogueHubHero && objectContainsUrl(ctx.settings.catalogueHubHero, needle)) {
    usages.push('Catalogue Hub Hero Banner');
  }
  if (ctx.settings?.storefrontServices && objectContainsUrl(ctx.settings.storefrontServices, needle)) {
    usages.push('Services & Live Status');
  }
  if (ctx.settings?.customPages && objectContainsUrl(ctx.settings.customPages, needle)) {
    usages.push('Create Page Studio');
  }
  if (ctx.settings?.customIconLibrary && objectContainsUrl(ctx.settings.customIconLibrary, needle)) {
    usages.push('Custom Icon Library');
  }
  if (ctx.seoSocial && objectContainsUrl(ctx.seoSocial, needle)) {
    usages.push('Analytics, Social & SEO');
  }

  for (const page of ctx.cataloguePages ?? []) {
    if (objectContainsUrl(page, needle)) {
      usages.push(`Catalogue Page: ${page.title}`);
    }
  }
  for (const cItem of ctx.catalogueItems ?? []) {
    if (objectContainsUrl(cItem, needle)) {
      usages.push(`Catalogue Item: ${cItem.title}`);
    }
  }
  for (const item of ctx.menuItems ?? []) {
    if (objectContainsUrl(item, needle)) {
      usages.push(`Menu Item: ${item.name}`);
    }
  }
  for (const item of ctx.decorItems ?? []) {
    if (objectContainsUrl(item, needle)) {
      usages.push(`Party Decor: ${item.name}`);
    }
  }
  for (const item of ctx.giftItems ?? []) {
    if (objectContainsUrl(item, needle)) {
      usages.push(`Gift Item: ${item.name}`);
    }
  }
  for (const venue of ctx.venues ?? []) {
    if (objectContainsUrl(venue, needle)) {
      usages.push(`Venue: ${venue.name}`);
    }
  }
  for (const eq of ctx.equipmentAssets ?? []) {
    if (objectContainsUrl(eq, needle)) {
      usages.push(`Equipment Asset: ${eq.name}`);
    }
  }
  for (const cake of ctx.cakeExamples ?? []) {
    if (objectContainsUrl(cake, needle)) {
      usages.push(`Cake Studio Example: ${cake.title}`);
    }
  }
  for (const cred of ctx.trustCredentials ?? []) {
    if (objectContainsUrl(cred, needle)) {
      usages.push(`Licence / Award: ${cred.title}`);
    }
  }

  return Array.from(new Set(usages));
}

/**
 * Checks live OMS state plus bounded reads of Firestore catalogue, venue, and
 * equipment collections so admins never accidentally delete a file in use.
 */
export async function findMediaUrlUsagesFull(
  targetUrl: string,
  baseCtx: WebsiteUsageScanContext,
  options?: { forceRefresh?: boolean }
): Promise<string[]> {
  const isFresh =
    !options?.forceRefresh &&
    usageCollectionsCache &&
    Date.now() - usageCollectionsCache.fetchedAtMs < USAGE_CACHE_TTL_MS;

  if (!isFresh) {
    const cachedCat = getCachedMasterCatalogue();
    const sharedVenues =
      baseCtx.venues && baseCtx.venues.length > 0 ? baseCtx.venues : getCachedVenues();
    const sharedEquip =
      baseCtx.equipmentAssets && baseCtx.equipmentAssets.length > 0
        ? baseCtx.equipmentAssets
        : getCachedEquipmentAssets();
    const sharedPages =
      baseCtx.cataloguePages && baseCtx.cataloguePages.length > 0
        ? baseCtx.cataloguePages
        : cachedCat?.pages;
    const sharedItems =
      baseCtx.catalogueItems && baseCtx.catalogueItems.length > 0
        ? baseCtx.catalogueItems
        : cachedCat?.items;

    const needVenues = Boolean(options?.forceRefresh) || !sharedVenues || sharedVenues.length === 0;
    const needEquip = Boolean(options?.forceRefresh) || !sharedEquip || sharedEquip.length === 0;
    const needPages = Boolean(options?.forceRefresh) || !sharedPages || sharedPages.length === 0;
    const needItems = Boolean(options?.forceRefresh) || !sharedItems || sharedItems.length === 0;

    const [venuesSnap, eqSnap, pagesSnap, itemsSnap] = await Promise.all([
      needVenues ? getDocs(query(collection(db, 'venues'), limit(100))).catch(() => null) : Promise.resolve(null),
      needEquip ? getDocs(query(collection(db, 'equipmentAssets'), limit(100))).catch(() => null) : Promise.resolve(null),
      needPages ? getDocs(query(collection(db, 'cataloguePages'), limit(50))).catch(() => null) : Promise.resolve(null),
      needItems ? getDocs(query(collection(db, 'catalogueItems'), limit(150))).catch(() => null) : Promise.resolve(null),
    ]);

    usageCollectionsCache = {
      venues: venuesSnap
        ? venuesSnap.docs.map((d) => d.data() as VenueProfileDoc)
        : (sharedVenues ?? []),
      equipmentAssets: eqSnap
        ? eqSnap.docs.map((d) => d.data() as EquipmentAssetDoc)
        : (sharedEquip ?? []),
      cataloguePages: pagesSnap
        ? pagesSnap.docs.map((d) => d.data() as MasterCataloguePageDoc)
        : (sharedPages ?? []),
      catalogueItems: itemsSnap
        ? itemsSnap.docs.map((d) => d.data() as CatalogueItemDoc)
        : (sharedItems ?? []),
      fetchedAtMs: Date.now(),
    };
  }

  return findMediaUrlUsages(targetUrl, {
    ...baseCtx,
    venues: usageCollectionsCache?.venues ?? baseCtx.venues,
    equipmentAssets: usageCollectionsCache?.equipmentAssets ?? baseCtx.equipmentAssets,
    cataloguePages: usageCollectionsCache?.cataloguePages ?? baseCtx.cataloguePages,
    catalogueItems: usageCollectionsCache?.catalogueItems ?? baseCtx.catalogueItems,
  });
}
