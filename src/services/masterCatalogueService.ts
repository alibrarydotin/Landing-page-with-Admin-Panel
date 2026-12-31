import {
  collection,
  doc,
  documentId,
  getDocFromServer,
  limit,
  orderBy,
  query,
  serverTimestamp,
  startAfter,
  where,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import {
  deleteDoc,
  getDoc,
  getDocs,
  setDoc,
  writeBatch,
} from '../utils/trackedFirestore';
import { buildInitialSeedEntities } from '../data/masterCatalogueSeed';
import {
  bumpImageCacheVersion,
  stripImageCacheBustParam,
} from '../utils/smartCloudDedupe';
import { isCustomCloudImageUrl } from '../utils/catalogueImageFallbacks';
import {
  auth,
  db,
  FIRESTORE_DATABASE_ID,
  isPermissionOrSetupError,
  isQuotaExceededError,
  logFirestoreError,
  OperationType,
} from '../firebase';
import {
  subscribeSharedChannel,
  updateSharedChannelValue,
} from '../utils/firestoreSubscriptionHub';
import {
  broadcastCacheChange,
  subscribeCacheChange,
} from '../utils/cacheSync';
import {
  CatalogueCategoryDoc,
  CatalogueItemDoc,
  CatalogueItemPrivateMetaDoc,
  CatalogueSubcategoryDoc,
  CustomBuiltPage,
  CustomPageItem,
  EventDecorItem,
  GiftCatalogItem,
  MasterCataloguePageDoc,
  MasterPricingType,
  MenuItem,
} from '../types/oms';

const LS_KEY = 'oms_master_catalogue_cache_v1';
const CATALOGUE_SHARED_CHANNEL = 'masterCatalogue:shared';
const CATALOGUE_CACHE_TTL_MS = 60 * 1000; // 1 min TTL for fresh live storefront updates
const CATALOGUE_PAGES_LIMIT = 60;
const CATALOGUE_CATS_LIMIT = 150;
const CATALOGUE_SUBS_LIMIT = 250;
const CATALOGUE_ITEMS_PAGE_SIZE = 150;

export interface MasterCatalogueSnapshot {
  pages: MasterCataloguePageDoc[];
  categories: CatalogueCategoryDoc[];
  subcategories: CatalogueSubcategoryDoc[];
  items: CatalogueItemDoc[];
  source: 'firestore' | 'local';
  permissionFallback?: boolean;
  hasMoreItems?: boolean;
}

let lastCatalogueFetchAtMs = 0;
let lastCatalogueScope: 'none' | 'published' | 'all' = 'none';
let inFlightCatalogueFetch: Promise<MasterCatalogueSnapshot> | null = null;
let inFlightCatalogueScope: 'published' | 'all' | null = null;
let catalogueFetchGeneration = 0;
let lastCatalogueItemDoc: QueryDocumentSnapshot<DocumentData> | null = null;
let hasMoreCatalogueItemsFlag = false;
const usedFallbackItemsOrderingByScope: Record<'published' | 'all', boolean> = {
  published: false,
  all: false,
};
let lastCatalogueCursorMode: { scope: 'published' | 'all'; fallback: boolean } | null = null;
let cachedCatalogueMemory: MasterCatalogueSnapshot | null = null;
let catalogueSignOutHookBound = false;
let catalogueCrossTabBound = false;

function resetCatalogueMemoryAndCache(clearLocalDrafts = false): void {
  catalogueFetchGeneration += 1;
  lastCatalogueFetchAtMs = 0;
  lastCatalogueScope = 'none';
  inFlightCatalogueFetch = null;
  inFlightCatalogueScope = null;
  lastCatalogueItemDoc = null;
  hasMoreCatalogueItemsFlag = false;
  usedFallbackItemsOrderingByScope.published = false;
  usedFallbackItemsOrderingByScope.all = false;
  lastCatalogueCursorMode = null;
  cachedCatalogueMemory = null;
  if (clearLocalDrafts && typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(LS_KEY);
    } catch {
      // ignore storage errors
    }
  }
}

function ensureCatalogueSignOutHook(): void {
  if (typeof window === 'undefined') return;
  if (!catalogueSignOutHookBound) {
    catalogueSignOutHookBound = true;
    window.addEventListener('oms-before-signout', () => {
      resetCatalogueMemoryAndCache(true);
    });
  }
  if (!catalogueCrossTabBound) {
    catalogueCrossTabBound = true;
    subscribeCacheChange('masterCatalogue', () => {
      if (lastCatalogueScope === 'none' && !cachedCatalogueMemory) return;
      // Immediately reflect any fresher cross-tab localStorage cache without clobbering unsynced edits
      const localFresh = readLocalCache();
      cachedCatalogueMemory = localFresh;
      updateSharedChannelValue(CATALOGUE_SHARED_CHANNEL, localFresh);
      const prevScope = lastCatalogueScope === 'all' ? false : true;
      lastCatalogueFetchAtMs = 0;
      lastCatalogueItemDoc = null;
      usedFallbackItemsOrderingByScope.published = false;
      usedFallbackItemsOrderingByScope.all = false;
      lastCatalogueCursorMode = null;
      void refreshMasterCatalogue({ publishedOnly: prevScope, force: true });
    });
  }
}

const recentLocalPageSaveMs = new Map<string, number>();
const recentLocalItemSaveMs = new Map<string, number>();

// Sequential save queue so rapid multi-banner/image updates never race or drop writes.
let catalogueWriteQueueChain: Promise<void> = Promise.resolve();
function enqueueCatalogueWrite<T>(task: () => Promise<T>): Promise<T> {
  const run = catalogueWriteQueueChain.then(task, task);
  catalogueWriteQueueChain = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

function parseIsoMs(iso?: string): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

function mergePreservingNewerLocal<T extends { id: string; updatedAtIso?: string }>(
  cloudList: T[],
  localList: T[],
  protectRecentMap?: Map<string, number>
): T[] {
  const byId = new Map<string, T>();
  for (const item of cloudList) {
    byId.set(item.id, item);
  }
  const now = Date.now();
  for (const local of localList) {
    const cloud = byId.get(local.id);
    if (!cloud) continue;
    const recentAt = protectRecentMap?.get(local.id) ?? 0;
    const isProtectedRecent = recentAt > 0 && now - recentAt < 30_000;
    const localMs = parseIsoMs(local.updatedAtIso);
    const cloudMs = parseIsoMs(cloud.updatedAtIso);
    if (isProtectedRecent || (localMs > 0 && localMs > cloudMs)) {
      byId.set(local.id, local);
    }
  }
  return Array.from(byId.values());
}

function compareBySortOrderThenId<T extends { id: string; sortOrder?: number }>(a: T, b: T): number {
  const diff = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
  if (diff !== 0) return diff;
  return a.id.localeCompare(b.id);
}

function isMissingIndexError(error: unknown): boolean {
  const code = (error as { code?: string })?.code ?? '';
  const msg = error instanceof Error ? error.message : String(error);
  return code === 'failed-precondition' || msg.toLowerCase().includes('requires an index');
}

function getWorkingSnapshot(): MasterCatalogueSnapshot {
  return cachedCatalogueMemory ?? readLocalCache();
}

const SEED_BASELINE_ISO = '2025-01-01T00:00:00.000Z';
let canonicalSeedCache: MasterCatalogueSnapshot | null = null;

function getCanonicalSeedSnapshot(): MasterCatalogueSnapshot {
  if (!canonicalSeedCache) {
    const seeded = buildInitialSeedEntities('seed_system', SEED_BASELINE_ISO);
    canonicalSeedCache = {
      pages: [...seeded.pages].sort(compareBySortOrderThenId),
      categories: [...seeded.categories].sort(compareBySortOrderThenId),
      subcategories: [...seeded.subcategories].sort(compareBySortOrderThenId),
      items: [...seeded.items].sort(compareBySortOrderThenId),
      source: 'local',
    };
  }
  return canonicalSeedCache;
}

function filterPublishedSnapshot(snap: MasterCatalogueSnapshot): MasterCatalogueSnapshot {
  return {
    ...snap,
    pages: snap.pages.filter((p) => p.status === 'published'),
    categories: snap.categories.filter((c) => c.active !== false),
    subcategories: snap.subcategories.filter((s) => s.active !== false),
    items: snap.items.filter((it) => it.status === 'published'),
  };
}

/**
 * Merges cloud/local catalogue documents on top of the canonical 21 A–U seed collections.
 * Cloud edits (matching id or slug) override the canonical seed seamlessly, while new custom
 * collections published in Admin appear alongside them. Missing/empty/unpublished Firestore
 * collections never leave the Storefront with 0 collections.
 */
function mergeWithCanonicalSeed(
  incoming: Partial<MasterCatalogueSnapshot>,
  options?: { source?: 'firestore' | 'local'; permissionFallback?: boolean; hasMoreItems?: boolean }
): MasterCatalogueSnapshot {
  const seed = getCanonicalSeedSnapshot();
  const rawPages = Array.isArray(incoming.pages) ? incoming.pages : [];
  const rawCats = Array.isArray(incoming.categories) ? incoming.categories : [];
  const rawSubs = Array.isArray(incoming.subcategories) ? incoming.subcategories : [];
  const rawItems = Array.isArray(incoming.items) ? incoming.items : [];

  // Map canonical seed pages first
  const pagesById = new Map<string, MasterCataloguePageDoc>();
  const slugToPageId = new Map<string, string>();
  const seedIdRedirects = new Map<string, string>();

  for (const sp of seed.pages) {
    pagesById.set(sp.id, { ...sp, showInCatalogueHub: sp.showInCatalogueHub !== false });
    const slugKey = normalizeKey(sp.slug);
    if (slugKey) slugToPageId.set(slugKey, sp.id);
  }

  // Merge incoming cloud/local pages on top (cloud wins by id or slug)
  for (const p of rawPages) {
    if (!p || !p.id) continue;
    const slugKey = normalizeKey(p.slug);
    const matchedSeedId = slugKey ? slugToPageId.get(slugKey) : undefined;
    const targetId = pagesById.has(p.id)
      ? p.id
      : matchedSeedId && p.id !== matchedSeedId
        ? matchedSeedId
        : p.id;

    if (matchedSeedId && p.id !== matchedSeedId) {
      // Cloud doc uses a custom id for an existing canonical slug — override cleanly without duplicate card
      seedIdRedirects.set(matchedSeedId, p.id);
      pagesById.delete(matchedSeedId);
      pagesById.set(p.id, {
        ...p,
        showInCatalogueHub: p.showInCatalogueHub !== false,
      });
      if (slugKey) slugToPageId.set(slugKey, p.id);
    } else {
      pagesById.set(targetId, {
        ...p,
        id: targetId,
        showInCatalogueHub: p.showInCatalogueHub !== false,
      });
      if (slugKey) slugToPageId.set(slugKey, targetId);
    }
  }

  const remapPageId = (pid: string) => seedIdRedirects.get(pid) || pid;

  // Categories: start with canonical seed, overlay incoming cloud/local docs
  const catsById = new Map<string, CatalogueCategoryDoc>();
  for (const sc of seed.categories) {
    const pid = remapPageId(sc.pageId);
    if (pagesById.has(pid)) {
      catsById.set(sc.id, { ...sc, pageId: pid, active: sc.active !== false });
    }
  }
  for (const c of rawCats) {
    if (!c || !c.id) continue;
    const pid = remapPageId(c.pageId);
    catsById.set(c.id, { ...c, pageId: pid, active: c.active !== false });
  }

  // Subcategories: start with canonical seed, overlay incoming cloud/local docs
  const subsById = new Map<string, CatalogueSubcategoryDoc>();
  for (const ss of seed.subcategories) {
    const pid = remapPageId(ss.pageId);
    if (pagesById.has(pid)) {
      subsById.set(ss.id, { ...ss, pageId: pid, active: ss.active !== false });
    }
  }
  for (const s of rawSubs) {
    if (!s || !s.id) continue;
    const pid = remapPageId(s.pageId);
    subsById.set(s.id, { ...s, pageId: pid, active: s.active !== false });
  }

  // Items: start with canonical seed, overlay incoming cloud/local docs
  const itemsById = new Map<string, CatalogueItemDoc>();
  for (const si of seed.items) {
    const pid = remapPageId(si.pageId);
    if (pagesById.has(pid)) {
      itemsById.set(si.id, { ...si, pageId: pid });
    }
  }
  for (const it of rawItems) {
    if (!it || !it.id) continue;
    const pid = remapPageId(it.pageId);
    itemsById.set(it.id, { ...it, pageId: pid });
  }

  return {
    pages: Array.from(pagesById.values()).sort(compareBySortOrderThenId),
    categories: Array.from(catsById.values()).sort(compareBySortOrderThenId),
    subcategories: Array.from(subsById.values()).sort(compareBySortOrderThenId),
    items: Array.from(itemsById.values()).sort(compareBySortOrderThenId),
    source: options?.source ?? incoming.source ?? 'local',
    permissionFallback: options?.permissionFallback ?? incoming.permissionFallback,
    hasMoreItems: options?.hasMoreItems ?? incoming.hasMoreItems,
  };
}

export function getInitialCatalogueSnapshot(options?: {
  publishedOnly?: boolean;
}): MasterCatalogueSnapshot {
  const base = cachedCatalogueMemory ?? readLocalCache();
  return options?.publishedOnly ? filterPublishedSnapshot(base) : base;
}

export function getCachedMasterCatalogue(): MasterCatalogueSnapshot | null {
  return cachedCatalogueMemory;
}

export function getCatalogueCacheMeta(): {
  fetchedAtMs: number;
  scope: 'none' | 'published' | 'all';
  hasMoreItems: boolean;
  itemsLoaded: number;
} {
  return {
    fetchedAtMs: lastCatalogueFetchAtMs,
    scope: lastCatalogueScope,
    hasMoreItems: hasMoreCatalogueItemsFlag,
    itemsLoaded: cachedCatalogueMemory?.items.length ?? 0,
  };
}

function normalizeKey(value?: string): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function dedupeAndHealLocalSnapshot(raw: Partial<MasterCatalogueSnapshot>): MasterCatalogueSnapshot {
  const seeded = buildInitialSeedEntities('seed_system', new Date().toISOString());
  const rawPages = Array.isArray(raw.pages) && raw.pages.length > 0 ? raw.pages : seeded.pages;
  const rawCats = Array.isArray(raw.categories) ? raw.categories : [];
  const rawSubs = Array.isArray(raw.subcategories) ? raw.subcategories : [];
  const rawItems = Array.isArray(raw.items) ? raw.items : [];

  // Deduplicate accidental double-prefixed mpg_mpg_* clones or duplicate slug/title legacy copies
  const prioritized = [...rawPages].sort((a, b) => {
    const aDouble = a.id.startsWith('mpg_mpg_') ? 1 : 0;
    const bDouble = b.id.startsWith('mpg_mpg_') ? 1 : 0;
    if (aDouble !== bDouble) return aDouble - bDouble;
    const aSeeded = seeded.pages.some((sp) => sp.id === a.id) ? 0 : 1;
    const bSeeded = seeded.pages.some((sp) => sp.id === b.id) ? 0 : 1;
    if (aSeeded !== bSeeded) return aSeeded - bSeeded;
    return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
  });

  const seenIds = new Set<string>();
  const seenSlugs = new Set<string>();
  const seenTitles = new Set<string>();
  const duplicateRedirect = new Map<string, string>();
  const keptPages: MasterCataloguePageDoc[] = [];

  for (const p of prioritized) {
    const idKey = normalizeKey(p.id);
    const slugKey = normalizeKey(p.slug);
    const titleKey = normalizeKey(p.title);
    const existingBySlug = slugKey ? keptPages.find((kp) => normalizeKey(kp.slug) === slugKey) : undefined;
    const existingByTitle = titleKey ? keptPages.find((kp) => normalizeKey(kp.title) === titleKey) : undefined;
    if (seenIds.has(idKey)) continue;
    if (p.id.startsWith('mpg_mpg_') && (existingBySlug || existingByTitle)) {
      duplicateRedirect.set(p.id, (existingBySlug || existingByTitle)!.id);
      continue;
    }
    if (slugKey && seenSlugs.has(slugKey) && existingBySlug) {
      duplicateRedirect.set(p.id, existingBySlug.id);
      continue;
    }
    if (titleKey && seenTitles.has(titleKey) && existingByTitle) {
      duplicateRedirect.set(p.id, existingByTitle.id);
      continue;
    }
    seenIds.add(idKey);
    if (slugKey) seenSlugs.add(slugKey);
    if (titleKey) seenTitles.add(titleKey);
    keptPages.push(p);
  }

  const remapPageId = (pid: string) => duplicateRedirect.get(pid) || pid;
  const activePageIds = new Set(keptPages.map((p) => p.id));

  // Merge missing categories/subcategories/items for seeded pages that ended up with 0 categories
  // (e.g. from the previous empty-snapshot wipe bug) while keeping any pages the user deleted out.
  const healedCatsMap = new Map<string, CatalogueCategoryDoc>();
  rawCats.forEach((c) => {
    const pageId = remapPageId(c.pageId);
    if (activePageIds.has(pageId)) {
      healedCatsMap.set(c.id, { ...c, pageId });
    }
  });

  const healedSubsMap = new Map<string, CatalogueSubcategoryDoc>();
  rawSubs.forEach((s) => {
    const pageId = remapPageId(s.pageId);
    if (activePageIds.has(pageId)) {
      healedSubsMap.set(s.id, { ...s, pageId });
    }
  });

  const healedItemsMap = new Map<string, CatalogueItemDoc>();
  rawItems.forEach((it) => {
    const pageId = remapPageId(it.pageId);
    if (activePageIds.has(pageId)) {
      healedItemsMap.set(it.id, { ...it, pageId });
    }
  });

  const pagesMissingCats = new Set(
    keptPages
      .filter((p) => !Array.from(healedCatsMap.values()).some((c) => c.pageId === p.id))
      .map((p) => p.id)
  );
  const referencedCatIds = new Set(Array.from(healedItemsMap.values()).map((it) => it.categoryId));
  const referencedSubIds = new Set(Array.from(healedItemsMap.values()).map((it) => it.subcategoryId));

  // Backfill starter categories if a seeded page has 0 categories OR if an item points to a missing seed category
  for (const sc of seeded.categories) {
    if (
      activePageIds.has(sc.pageId) &&
      (pagesMissingCats.has(sc.pageId) || referencedCatIds.has(sc.id)) &&
      !healedCatsMap.has(sc.id)
    ) {
      healedCatsMap.set(sc.id, sc);
    }
  }
  for (const ss of seeded.subcategories) {
    if (
      activePageIds.has(ss.pageId) &&
      healedCatsMap.has(ss.categoryId) &&
      (pagesMissingCats.has(ss.pageId) || referencedSubIds.has(ss.id)) &&
      !healedSubsMap.has(ss.id)
    ) {
      healedSubsMap.set(ss.id, ss);
    }
  }
  // If overall items list is empty (wiped by empty Firestore snapshot), restore starter items for kept seeded pages
  if (healedItemsMap.size === 0) {
    for (const si of seeded.items) {
      if (activePageIds.has(si.pageId)) {
        healedItemsMap.set(si.id, si);
        if (!healedCatsMap.has(si.categoryId)) {
          const sc = seeded.categories.find((c) => c.id === si.categoryId);
          if (sc) healedCatsMap.set(sc.id, sc);
        }
        if (!healedSubsMap.has(si.subcategoryId)) {
          const ss = seeded.subcategories.find((s) => s.id === si.subcategoryId);
          if (ss) healedSubsMap.set(ss.id, ss);
        }
      }
    }
  } else {
    // Also backfill starter items for seeded pages that ended up with 0 categories AND 0 items
    for (const si of seeded.items) {
      const pageHadItems = Array.from(healedItemsMap.values()).some((it) => it.pageId === si.pageId);
      if (activePageIds.has(si.pageId) && pagesMissingCats.has(si.pageId) && !pageHadItems) {
        healedItemsMap.set(si.id, si);
      }
    }
  }

  return {
    pages: keptPages.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    categories: Array.from(healedCatsMap.values()).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    subcategories: Array.from(healedSubsMap.values()).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    items: Array.from(healedItemsMap.values()).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    source: 'local',
  };
}

function readLocalCache(): MasterCatalogueSnapshot {
  try {
    const raw = window.localStorage.getItem(LS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as MasterCatalogueSnapshot;
      if (Array.isArray(parsed.pages) && parsed.pages.length > 0) {
        const healed = dedupeAndHealLocalSnapshot(parsed);
        const merged = mergeWithCanonicalSeed(healed, { source: 'local' });
        if (
          merged.pages.length !== parsed.pages.length ||
          merged.categories.length !== (parsed.categories?.length ?? 0) ||
          merged.subcategories.length !== (parsed.subcategories?.length ?? 0) ||
          merged.items.length !== (parsed.items?.length ?? 0)
        ) {
          writeLocalCache(merged);
        }
        return merged;
      }
    }
  } catch {
    // ignore storage errors
  }
  const snapshot = mergeWithCanonicalSeed({}, { source: 'local' });
  writeLocalCache(snapshot);
  return snapshot;
}

function writeLocalCache(snap: MasterCatalogueSnapshot): void {
  try {
    window.localStorage.setItem(
      LS_KEY,
      JSON.stringify({
        pages: snap.pages,
        categories: snap.categories,
        subcategories: snap.subcategories,
        items: snap.items,
      })
    );
  } catch {
    // ignore quota errors on local cache
  }
}

function emitLocal(snap: MasterCatalogueSnapshot, broadcast = false): void {
  cachedCatalogueMemory = snap;
  writeLocalCache(snap);
  updateSharedChannelValue(CATALOGUE_SHARED_CHANNEL, snap);
  if (broadcast) {
    broadcastCacheChange('masterCatalogue');
  }
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const clean: Record<string, unknown> = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (v !== undefined) {
      clean[k] = v;
    }
  });
  return clean as T;
}

export function sanitizeFirestoreId(raw: string, prefix = 'id'): string {
  let cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 110);
  // Prevent accidental double prefixing (e.g. mpg_mpg_a_wedding_planning)
  const prefixToken = `${prefix.toLowerCase()}_`;
  while (cleaned.startsWith(prefixToken)) {
    cleaned = cleaned.slice(prefixToken.length);
  }
  return cleaned ? `${prefix}_${cleaned}`.slice(0, 120) : `${prefix}_${Date.now()}`;
}

export function formatMasterPricingUnit(
  pricingType: MasterPricingType,
  unitLabel?: string
): string {
  if (unitLabel && unitLabel.trim()) return unitLabel.trim();
  switch (pricingType) {
    case 'fixed_price':
      return 'fixed setup';
    case 'per_person':
      return 'per person';
    case 'per_plate':
      return 'per plate';
    case 'per_hour':
      return 'per hour';
    case 'per_day':
      return 'per day';
    case 'per_unit':
      return 'per unit';
    case 'per_sqft':
      return 'per sq.ft';
    case 'starting_from':
      return 'starting from';
    case 'custom_quotation':
      return 'on request';
    default:
      return 'per unit';
  }
}

export function formatCataloguePriceDisplay(item: CatalogueItemDoc): string {
  if (item.pricingType === 'custom_quotation') return 'On Request';
  const amount = `₹${Number(item.basePrice || 0).toLocaleString('en-IN')}`;
  if (item.pricingType === 'starting_from') return `From ${amount}`;
  return amount;
}

export async function uploadCatalogueMediaFile(
  file: File,
  folder: 'pages' | 'items' | 'venues' | 'vendors' | 'equipment' = 'items',
  options?: {
    forceFreshUpload?: boolean;
    sectionTitle?: string;
    itemTitle?: string;
    category?: string;
  }
): Promise<string> {
  const { uploadFileToCloudProvider, validateMediaFileClient } = await import(
    '../utils/cloudMediaRouter'
  );
  const check = validateMediaFileClient(file);
  if (!check.ok) {
    throw new Error(check.error);
  }
  const defaultSection =
    folder === 'pages'
      ? 'Custom Studio Pages'
      : folder === 'items'
      ? 'Service Catalogue'
      : folder === 'venues'
      ? 'Venue Directory'
      : folder === 'vendors'
      ? 'Vendor Directory'
      : 'Event Equipment';
  const category =
    options?.category ||
    (folder === 'pages'
      ? 'hero-banners'
      : folder === 'items'
      ? 'products'
      : 'venues-equipment');
  // Policy: Video/PDF -> Cloudinary, all catalogue/venue/vendor/equipment images -> ImageKit.
  // NO Base64 fallback to Firestore.
  const targetProvider =
    check.fileKind === 'video' || check.fileKind === 'document'
      ? 'cloudinary'
      : 'imagekit';
  const uploaded = await uploadFileToCloudProvider(file, {
    provider: targetProvider,
    category,
    sectionTitle: options?.sectionTitle || defaultSection,
    itemTitle: options?.itemTitle,
    forceFreshUpload: options?.forceFreshUpload,
  });
  return uploaded.publicUrl;
}

function buildCatalogueItemsQuery(
  fetchAll: boolean,
  cursor: QueryDocumentSnapshot<DocumentData> | null,
  useFallbackOrder: boolean
) {
  const col = collection(db, 'catalogueItems');
  const constraints: Parameters<typeof query>[1][] = [];
  if (!fetchAll) {
    constraints.push(where('status', '==', 'published'));
  }
  if (!useFallbackOrder) {
    constraints.push(orderBy('sortOrder', 'asc'));
  }
  constraints.push(orderBy(documentId(), 'asc'));
  if (cursor) {
    constraints.push(startAfter(cursor));
  }
  constraints.push(limit(CATALOGUE_ITEMS_PAGE_SIZE));
  return query(col, ...constraints);
}

/**
 * Loads Master Catalogue once via bounded `getDocs` queries with 10-min TTL caching,
 * deterministic `orderBy('sortOrder'), orderBy(documentId())` pagination (150/page),
 * and safe scope-upgrade handling so Admin requests never receive published-only data.
 */
export async function refreshMasterCatalogue(options?: {
  publishedOnly?: boolean;
  force?: boolean;
}): Promise<MasterCatalogueSnapshot> {
  ensureCatalogueSignOutHook();
  const requestAll = options?.publishedOnly === false;
  const scopeNeeded: 'all' | 'published' = requestAll ? 'all' : 'published';
  const cacheCoversScope =
    lastCatalogueScope === 'all' ||
    (lastCatalogueScope === 'published' && scopeNeeded === 'published');
  const cacheFresh =
    !options?.force &&
    cachedCatalogueMemory !== null &&
    cacheCoversScope &&
    Date.now() - lastCatalogueFetchAtMs < CATALOGUE_CACHE_TTL_MS;

  if (cacheFresh && cachedCatalogueMemory) {
    return scopeNeeded === 'published'
      ? filterPublishedSnapshot(cachedCatalogueMemory)
      : cachedCatalogueMemory;
  }

  // Reuse in-flight request ONLY when its scope strictly covers what the caller needs.
  // Never return a `published`-only in-flight result to an Admin (`all`) caller.
  if (
    inFlightCatalogueFetch &&
    !options?.force &&
    (inFlightCatalogueScope === 'all' ||
      (inFlightCatalogueScope === 'published' && scopeNeeded === 'published'))
  ) {
    const res = await inFlightCatalogueFetch;
    return scopeNeeded === 'published' ? filterPublishedSnapshot(res) : res;
  }

  const fetchAll = scopeNeeded === 'all';
  const myGeneration = ++catalogueFetchGeneration;
  inFlightCatalogueScope = scopeNeeded;

  const run = async (): Promise<MasterCatalogueSnapshot> => {
    const baseState: MasterCatalogueSnapshot = cachedCatalogueMemory
      ? { ...cachedCatalogueMemory }
      : { ...readLocalCache() };

    try {
      const pagesQuery = fetchAll
        ? query(collection(db, 'cataloguePages'), limit(CATALOGUE_PAGES_LIMIT))
        : query(
            collection(db, 'cataloguePages'),
            where('status', '==', 'published'),
            limit(CATALOGUE_PAGES_LIMIT)
          );

      const catsQuery = fetchAll
        ? query(collection(db, 'catalogueCategories'), limit(CATALOGUE_CATS_LIMIT))
        : query(
            collection(db, 'catalogueCategories'),
            where('active', '==', true),
            limit(CATALOGUE_CATS_LIMIT)
          );

      const subsQuery = fetchAll
        ? query(collection(db, 'catalogueSubcategories'), limit(CATALOGUE_SUBS_LIMIT))
        : query(
            collection(db, 'catalogueSubcategories'),
            where('active', '==', true),
            limit(CATALOGUE_SUBS_LIMIT)
          );

      let scopeFallbackUsed = false;
      const fetchItemsPage = async () => {
        try {
          const snap = await getDocs(buildCatalogueItemsQuery(fetchAll, null, false));
          scopeFallbackUsed = false;
          usedFallbackItemsOrderingByScope[scopeNeeded] = false;
          return snap;
        } catch (err) {
          if (isMissingIndexError(err)) {
            scopeFallbackUsed = true;
            usedFallbackItemsOrderingByScope[scopeNeeded] = true;
            return await getDocs(buildCatalogueItemsQuery(fetchAll, null, true));
          }
          throw err;
        }
      };

      const [pagesSnap, catsSnap, subsSnap, itemsSnap] = await Promise.all([
        getDocs(pagesQuery),
        getDocs(catsQuery),
        getDocs(subsQuery),
        fetchItemsPage(),
      ]);

      // Ignore stale responses if a higher-scope (`all`) fetch or sign-out superseded us.
      if (myGeneration !== catalogueFetchGeneration) {
        return cachedCatalogueMemory ?? baseState;
      }

      const pagesFromCloud = pagesSnap.docs
        .map((d) => d.data() as MasterCataloguePageDoc)
        .sort(compareBySortOrderThenId);
      const catsFromCloud = catsSnap.docs
        .map((d) => d.data() as CatalogueCategoryDoc)
        .sort(compareBySortOrderThenId);
      const subsFromCloud = subsSnap.docs
        .map((d) => d.data() as CatalogueSubcategoryDoc)
        .sort(compareBySortOrderThenId);
      const itemsFromCloud = itemsSnap.docs
        .map((d) => d.data() as CatalogueItemDoc)
        .sort(compareBySortOrderThenId);

      // Merge Firestore records on top of the 21 canonical Master Catalogue collections.
      // When Firestore is empty, missing `status: 'published'` flags, or partially seeded,
      // the Storefront still renders all 21 collections seamlessly instead of `All (0)`.
      const nextCursor =
        itemsSnap.docs.length > 0 ? itemsSnap.docs[itemsSnap.docs.length - 1] : null;
      const hasMore = itemsSnap.docs.length === CATALOGUE_ITEMS_PAGE_SIZE;

      const mergedWithLocalNewer = mergePreservingNewerLocal(
        pagesFromCloud,
        baseState.pages,
        recentLocalPageSaveMs
      );
      const mergedItemsWithLocalNewer = mergePreservingNewerLocal(
        itemsFromCloud,
        baseState.items,
        recentLocalItemSaveMs
      );
      const mergedCatsWithLocalNewer = mergePreservingNewerLocal(
        catsFromCloud,
        baseState.categories
      );
      const mergedSubsWithLocalNewer = mergePreservingNewerLocal(
        subsFromCloud,
        baseState.subcategories
      );

      const nextState: MasterCatalogueSnapshot = mergeWithCanonicalSeed(
        {
          pages: mergedWithLocalNewer.sort(compareBySortOrderThenId),
          categories: mergedCatsWithLocalNewer.sort(compareBySortOrderThenId),
          subcategories: mergedSubsWithLocalNewer.sort(compareBySortOrderThenId),
          items: mergedItemsWithLocalNewer.sort(compareBySortOrderThenId),
        },
        {
          source: pagesFromCloud.length > 0 ? 'firestore' : 'local',
          permissionFallback: false,
          hasMoreItems: hasMore,
        }
      );

      lastCatalogueItemDoc = nextCursor;
      lastCatalogueCursorMode = { scope: scopeNeeded, fallback: scopeFallbackUsed };
      hasMoreCatalogueItemsFlag = hasMore;
      cachedCatalogueMemory = nextState;
      lastCatalogueFetchAtMs = Date.now();
      lastCatalogueScope = fetchAll ? 'all' : 'published';
      writeLocalCache(nextState);
      updateSharedChannelValue(CATALOGUE_SHARED_CHANNEL, nextState);
      return nextState;
    } catch (error) {
      logFirestoreError(error, OperationType.LIST, 'cataloguePages');
      const healedFallback = mergeWithCanonicalSeed(baseState, {
        permissionFallback: isPermissionOrSetupError(error) || isQuotaExceededError(error),
        source: 'local',
      });
      if (myGeneration === catalogueFetchGeneration) {
        cachedCatalogueMemory = healedFallback;
        updateSharedChannelValue(CATALOGUE_SHARED_CHANNEL, healedFallback);
      }
      return healedFallback;
    } finally {
      if (myGeneration === catalogueFetchGeneration) {
        inFlightCatalogueFetch = null;
        inFlightCatalogueScope = null;
      }
    }
  };

  const promise = run();
  inFlightCatalogueFetch = promise;
  const result = await promise;
  return scopeNeeded === 'published' ? filterPublishedSnapshot(result) : result;
}

/** On-demand cursor pagination for loading additional catalogueItems pages (items #151+). */
export async function loadMoreCatalogueItems(options?: {
  publishedOnly?: boolean;
}): Promise<{ added: number; hasMore: boolean }> {
  if (!hasMoreCatalogueItemsFlag) {
    return { added: 0, hasMore: false };
  }
  const fetchAll = options?.publishedOnly === false;
  const scopeKey: 'published' | 'all' = fetchAll ? 'all' : 'published';
  const useFallback = usedFallbackItemsOrderingByScope[scopeKey];
  if (
    !lastCatalogueItemDoc ||
    !lastCatalogueCursorMode ||
    lastCatalogueCursorMode.scope !== scopeKey ||
    lastCatalogueCursorMode.fallback !== useFallback
  ) {
    // Never mix cursors across published/all scopes or different orderBy modes.
    lastCatalogueItemDoc = null;
    lastCatalogueCursorMode = null;
    return { added: 0, hasMore: false };
  }

  try {
    let snap;
    let usedFallbackForThisPage = useFallback;
    try {
      snap = await getDocs(
        buildCatalogueItemsQuery(fetchAll, lastCatalogueItemDoc, useFallback)
      );
    } catch (err) {
      if (!useFallback && isMissingIndexError(err)) {
        // Fallback ordering requires resetting the cursor instead of reusing sortOrder cursor.
        usedFallbackItemsOrderingByScope[scopeKey] = true;
        usedFallbackForThisPage = true;
        lastCatalogueItemDoc = null;
        lastCatalogueCursorMode = null;
        snap = await getDocs(buildCatalogueItemsQuery(fetchAll, null, true));
      } else {
        throw err;
      }
    }

    if (snap.empty) {
      hasMoreCatalogueItemsFlag = false;
      const currentEmpty = getWorkingSnapshot();
      emitLocal({ ...currentEmpty, hasMoreItems: false }, false);
      return { added: 0, hasMore: false };
    }

    const newItems = snap.docs.map((d) => d.data() as CatalogueItemDoc);
    lastCatalogueItemDoc = snap.docs[snap.docs.length - 1];
    lastCatalogueCursorMode = { scope: scopeKey, fallback: usedFallbackForThisPage };
    hasMoreCatalogueItemsFlag = snap.docs.length === CATALOGUE_ITEMS_PAGE_SIZE;

    const current = getWorkingSnapshot();
    const byId = new Map<string, CatalogueItemDoc>();
    current.items.forEach((it) => byId.set(it.id, it));
    newItems.forEach((it) => byId.set(it.id, it));
    const mergedItems = Array.from(byId.values()).sort(compareBySortOrderThenId);

    const addedCount = mergedItems.length - current.items.length;
    const nextState: MasterCatalogueSnapshot = {
      ...current,
      items: mergedItems,
      hasMoreItems: hasMoreCatalogueItemsFlag,
    };
    emitLocal(nextState, false);
    return { added: Math.max(0, addedCount), hasMore: hasMoreCatalogueItemsFlag };
  } catch (error) {
    logFirestoreError(error, OperationType.LIST, 'catalogueItems');
    return { added: 0, hasMore: hasMoreCatalogueItemsFlag };
  }
}

/** Loads all remaining catalogue item pages sequentially (up to maxPages safety cap). */
export async function loadAllCatalogueItems(options?: {
  publishedOnly?: boolean;
  maxPages?: number;
}): Promise<{ totalAdded: number; hasMore: boolean }> {
  const maxPages = Math.min(25, Math.max(1, options?.maxPages ?? 15));
  let totalAdded = 0;
  let hasMore = hasMoreCatalogueItemsFlag;
  for (let i = 0; i < maxPages && hasMore; i += 1) {
    const res = await loadMoreCatalogueItems({ publishedOnly: options?.publishedOnly });
    totalAdded += res.added;
    hasMore = res.hasMore;
    if (res.added === 0 && !res.hasMore) break;
  }
  return { totalAdded, hasMore };
}

/**
 * Unified single-channel subscription wrapper for Master Catalogue.
 * Reuses a single shared cache across Admin (`all`) and Storefront (`published`)
 * screens instead of opening duplicate real-time listeners.
 */
export function subscribeMasterCatalogue(
  options: { publishedOnly?: boolean },
  onData: (snap: MasterCatalogueSnapshot) => void
): () => void {
  ensureCatalogueSignOutHook();
  const publishedOnly = Boolean(options.publishedOnly);
  const initialLocal = getWorkingSnapshot();

  const adapter = (snap: MasterCatalogueSnapshot) => {
    onData(publishedOnly ? filterPublishedSnapshot(snap) : snap);
  };

  const unsubShared = subscribeSharedChannel<MasterCatalogueSnapshot>(
    CATALOGUE_SHARED_CHANNEL,
    () => {
      void refreshMasterCatalogue({ publishedOnly });
      return () => {
        // Cache persists across navigation until TTL expires, cross-tab invalidation, or sign-out.
      };
    },
    adapter,
    { initialValue: publishedOnly ? filterPublishedSnapshot(initialLocal) : initialLocal, graceMs: 60_000 }
  );

  // If an admin mounts `publishedOnly: false` while only `published` scope was cached
  // or while a `published`-only fetch is currently in flight, upgrade to `all`.
  if (
    !publishedOnly &&
    (lastCatalogueScope === 'published' || inFlightCatalogueScope === 'published')
  ) {
    void refreshMasterCatalogue({ publishedOnly: false, force: false });
  }

  return () => {
    unsubShared();
  };
}

function getUid(): string {
  return auth.currentUser?.uid || 'local_admin';
}

function isValidCreatorString(uid?: unknown): uid is string {
  return typeof uid === 'string' && uid.trim().length >= 1 && uid.trim().length <= 128;
}

const CATALOGUE_PAGE_ALLOWED_KEYS = [
  'id',
  'slug',
  'pageCode',
  'title',
  'subtitle',
  'categoryLabel',
  'pageType',
  'defaultInteractionMode',
  'status',
  'sortOrder',
  'showInAdminSidebar',
  'showInStorefrontNav',
  'showInCatalogueHub',
  'showBrandLogo',
  'customHeaderNote',
  'icon',
  'iconSizePx',
  'buttonLabel',
  'buttonStyle',
  'buttonShape',
  'buttonBorderPx',
  'buttonBgColor',
  'buttonTextColor',
  'showIconOnButton',
  'primaryColor',
  'textColor',
  'cardBgColor',
  'bgMode',
  'bgColor',
  'bgGradientEnd',
  'tilePattern',
  'tileOpacity',
  'showBanner',
  'bannerImageUrl',
  'additionalBannerUrls',
  'bannerHeight',
  'bannerOverlayOpacity',
  'displayFont',
  'bodyFont',
  'fontSizeScale',
  'legacyCustomPageId',
  'createdByUid',
  'updatedByUid',
  'createdAtIso',
  'updatedAtIso',
] as const;

function isFirestoreTimestampLike(val: unknown): boolean {
  return Boolean(
    val &&
      typeof val === 'object' &&
      (typeof (val as { toMillis?: unknown }).toMillis === 'function' ||
        typeof (val as { seconds?: unknown }).seconds === 'number')
  );
}

function sanitizeCataloguePageForCloud(page: MasterCataloguePageDoc): MasterCataloguePageDoc {
  const src = page as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of CATALOGUE_PAGE_ALLOWED_KEYS) {
    if (src[key] !== undefined && src[key] !== null) {
      out[key] = src[key];
    }
  }
  const clampNum = (v: unknown, min: number, max: number, fallback: number): number => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  };
  const clampStr = (v: unknown, maxLen: number, fallback = ''): string =>
    typeof v === 'string' ? v.slice(0, maxLen) : fallback;
  const pickEnum = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
    typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
  const asBool = (v: unknown, fallback: boolean): boolean =>
    typeof v === 'boolean' ? v : fallback;

  out.id = clampStr(out.id, 128, page.id);
  out.slug = clampStr(out.slug, 120, 'collection') || 'collection';
  out.pageCode = clampStr(out.pageCode, 20, 'PG') || 'PG';
  out.title = clampStr(out.title, 120, 'Collection') || 'Collection';
  out.subtitle = clampStr(out.subtitle, 300, '');
  out.categoryLabel = clampStr(out.categoryLabel, 100, 'Catalogue') || 'Catalogue';
  out.pageType = pickEnum(
    out.pageType,
    ['retail_menu', 'event_service', 'hybrid_showcase', 'venue_directory'] as const,
    'event_service'
  );
  out.defaultInteractionMode = pickEnum(
    out.defaultInteractionMode,
    ['direct_purchase', 'event_enquiry', 'both'] as const,
    'event_enquiry'
  );
  out.status = pickEnum(out.status, ['draft', 'published', 'archived'] as const, 'published');
  out.sortOrder = clampNum(out.sortOrder, 0, 10000, 0);
  out.showInAdminSidebar = asBool(out.showInAdminSidebar, true);
  out.showInStorefrontNav = asBool(out.showInStorefrontNav, false);
  out.showInCatalogueHub = asBool(out.showInCatalogueHub, true);
  out.showBrandLogo = asBool(out.showBrandLogo, true);
  if (typeof out.customHeaderNote === 'string') {
    out.customHeaderNote = out.customHeaderNote.slice(0, 300);
  }
  if (typeof out.legacyCustomPageId === 'string') {
    out.legacyCustomPageId = out.legacyCustomPageId.slice(0, 128);
  }
  const rawIcon = clampStr(out.icon, 160000, 'celebration').trim() || 'celebration';
  out.icon = /^data:/i.test(rawIcon) && rawIcon.length > 20000 ? 'celebration' : rawIcon;
  out.iconSizePx = clampNum(out.iconSizePx, 10, 64, 18);
  out.buttonLabel = clampStr(out.buttonLabel, 80, out.title as string) || (out.title as string);
  out.buttonStyle = clampStr(out.buttonStyle, 40, 'outline') || 'outline';
  out.buttonShape = pickEnum(out.buttonShape, ['pill', 'rounded', 'sharp'] as const, 'pill');
  out.buttonBorderPx = clampNum(out.buttonBorderPx, 1, 4, 1.5);
  out.buttonBgColor = clampStr(out.buttonBgColor, 32, '#411902');
  out.buttonTextColor = clampStr(out.buttonTextColor, 32, '#411902');
  out.showIconOnButton = asBool(out.showIconOnButton, true);
  out.primaryColor = clampStr(out.primaryColor, 32, '#411902');
  out.textColor = clampStr(out.textColor, 32, '#1D1B17');
  out.cardBgColor = clampStr(out.cardBgColor, 32, '#FFFFFF');
  out.bgMode = pickEnum(out.bgMode, ['solid', 'gradient', 'pattern-tile'] as const, 'pattern-tile');
  out.bgColor = clampStr(out.bgColor, 32, '#FFF8F0');
  out.bgGradientEnd = clampStr(out.bgGradientEnd, 32, '#F3E5D5');
  out.tilePattern = clampStr(out.tilePattern, 40, 'subtle-grid');
  out.tileOpacity = clampNum(out.tileOpacity, 0, 100, 6);
  out.showBanner = asBool(out.showBanner, true);
  out.bannerHeight = pickEnum(out.bannerHeight, ['compact', 'standard', 'tall'] as const, 'standard');
  out.bannerOverlayOpacity = clampNum(out.bannerOverlayOpacity, 0, 100, 50);
  out.displayFont = clampStr(out.displayFont, 60, 'Playfair Display');
  out.bodyFont = clampStr(out.bodyFont, 60, 'Plus Jakarta Sans');
  out.fontSizeScale = pickEnum(out.fontSizeScale, ['compact', 'standard', 'large'] as const, 'standard');
  const fallbackIso = new Date().toISOString();
  const createdIso = typeof out.createdAtIso === 'string' ? out.createdAtIso.trim() : '';
  const updatedIso = typeof out.updatedAtIso === 'string' ? out.updatedAtIso.trim() : '';
  out.createdAtIso =
    createdIso.length >= 10 && createdIso.length <= 40 ? createdIso : fallbackIso;
  out.updatedAtIso =
    updatedIso.length >= 10 && updatedIso.length <= 40 ? updatedIso : fallbackIso;
  if (typeof out.bannerImageUrl === 'string') {
    const trimmed = out.bannerImageUrl.trim();
    if (/^data:/i.test(trimmed) && trimmed.length > 20000) {
      delete out.bannerImageUrl;
    } else {
      out.bannerImageUrl = trimmed.slice(0, 250000);
    }
  }
  if (Array.isArray(out.additionalBannerUrls)) {
    const cleaned = out.additionalBannerUrls
      .filter(
        (u): u is string =>
          typeof u === 'string' &&
          u.trim().length > 0 &&
          !(/^data:/i.test(u.trim()) && u.trim().length > 20000)
      )
      .map((u) => u.trim().slice(0, 250000))
      .slice(0, 12);
    if (cleaned.length > 0) {
      out.additionalBannerUrls = cleaned;
    } else {
      delete out.additionalBannerUrls;
    }
  }
  return out as unknown as MasterCataloguePageDoc;
}

function isPermissionDeniedError(error: unknown): boolean {
  const code = (error as { code?: string })?.code ?? '';
  const msg = error instanceof Error ? error.message : String(error);
  return (
    code === 'permission-denied' ||
    msg.includes('permission-denied') ||
    msg.includes('Missing or insufficient permissions')
  );
}

async function writeCatalogueDocSafely<T extends { id: string; createdByUid?: string }>(
  collectionName: 'cataloguePages' | 'catalogueCategories' | 'catalogueSubcategories' | 'catalogueItems',
  cleanDoc: T,
  existingLocal: T | undefined,
  uid: string
): Promise<void> {
  const refDoc = doc(db, collectionName, cleanDoc.id);

  // Fast path: merge into existing doc preserving its exact createdByUid (including 'seed_system')
  // and leaving server-owned createdAt untouched.
  const canTryMerge = Boolean(existingLocal && isValidCreatorString(existingLocal.createdByUid));
  if (canTryMerge) {
    try {
      await setDoc(
        refDoc,
        {
          ...cleanDoc,
          createdByUid: existingLocal!.createdByUid,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      return;
    } catch (error) {
      if (!isPermissionDeniedError(error)) {
        throw error;
      }
      // Fall through to authoritative server read so stale/missing cache fields never block updates.
    }
  }

  // Authoritative read: fetch existing doc from cache first, or directly from server if retry needed.
  let prevData: Record<string, unknown> | null = null;
  let prevExists = false;
  try {
    const prev = await getDoc(refDoc);
    prevExists = prev.exists();
    prevData = prevExists ? (prev.data() as Record<string, unknown>) : null;
  } catch {
    prevExists = false;
    prevData = null;
  }

  const writeWithPrev = async (exists: boolean, data: Record<string, unknown> | null) => {
    // Always preserve the existing Firestore document's createdByUid & createdAt verbatim
    // (even when seeded as 'seed_system' / 'local_admin' / 'system') to satisfy immutable-creator rules.
    const creatorUid =
      exists && data && isValidCreatorString(data.createdByUid)
        ? data.createdByUid
        : uid;
    const createdAtVal =
      exists && data && isFirestoreTimestampLike(data.createdAt)
        ? data.createdAt
        : serverTimestamp();
    await setDoc(refDoc, {
      ...cleanDoc,
      createdByUid: creatorUid,
      createdAt: createdAtVal,
      updatedAt: serverTimestamp(),
    });
  };

  try {
    await writeWithPrev(prevExists, prevData);
    return;
  } catch (error) {
    if (!isPermissionDeniedError(error)) {
      throw error;
    }
  }

  // Final recovery: read directly from server (bypassing stale IndexedDB cache) once and retry.
  try {
    const serverSnap = await getDocFromServer(refDoc);
    const serverExists = serverSnap.exists();
    const serverData = serverExists ? (serverSnap.data() as Record<string, unknown>) : null;
    await writeWithPrev(serverExists, serverData);
  } catch (serverErr) {
    if (!isPermissionDeniedError(serverErr)) {
      throw serverErr;
    }
    // Last-resort write with current UID and fresh server timestamps (handles brand-new or legacy repair docs).
    await setDoc(refDoc, {
      ...cleanDoc,
      createdByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
}

export async function saveCataloguePage(
  page: MasterCataloguePageDoc
): Promise<{ syncedToCloud: boolean; error?: string; updatedAtIso?: string; requiresGoogleSignIn?: boolean }> {
  const activeUser = auth.currentUser;
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const cleanBannerUrl =
    typeof page.bannerImageUrl === 'string'
      ? stripImageCacheBustParam(page.bannerImageUrl)
      : page.bannerImageUrl;
  const cleanAdditionalUrls = Array.isArray(page.additionalBannerUrls)
    ? page.additionalBannerUrls.map((u) => stripImageCacheBustParam(u)).filter(Boolean)
    : page.additionalBannerUrls;
  const cleanPage: MasterCataloguePageDoc = stripUndefined({
    ...page,
    bannerImageUrl: cleanBannerUrl,
    additionalBannerUrls: cleanAdditionalUrls,
    createdByUid: page.createdByUid || uid,
    updatedByUid: uid,
    createdAtIso: page.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  });

  if (cleanPage.bannerImageUrl) {
    bumpImageCacheVersion(cleanPage.bannerImageUrl, nowIso);
  }
  if (Array.isArray(cleanPage.additionalBannerUrls)) {
    cleanPage.additionalBannerUrls.forEach((u) => bumpImageCacheVersion(u, nowIso));
  }
  recentLocalPageSaveMs.set(cleanPage.id, Date.now());

  const local = getWorkingSnapshot();
  const existingLocal = local.pages.find((p) => p.id === cleanPage.id);
  const nextPages = existingLocal
    ? local.pages.map((p) => (p.id === cleanPage.id ? cleanPage : p))
    : [...local.pages, cleanPage];
  // Immediately overwrite localStorage & in-memory cache so reloads never show stale banner URLs
  emitLocal({ ...local, pages: nextPages.sort(compareBySortOrderThenId) }, true);

  if (!activeUser || !activeUser.emailVerified) {
    return {
      syncedToCloud: false,
      requiresGoogleSignIn: true,
      error: !activeUser
        ? 'Saved locally for preview. Open your live website in a browser tab and sign in with Google (alibrary.in@gmail.com) to publish changes to Cloud Firestore for all customers.'
        : 'Your Google/email account is not verified. Please sign in with a verified owner Google account (alibrary.in@gmail.com or hashcracker444@gmail.com).',
      updatedAtIso: nowIso,
    };
  }

  // Build strict rule-compliant cloud payload (exact allowed keys + guaranteed defaults + bounded values)
  const cloudPayload = sanitizeCataloguePageForCloud(cleanPage);

  return enqueueCatalogueWrite(async () => {
    try {
      await writeCatalogueDocSafely('cataloguePages', cloudPayload, existingLocal, uid);
      lastCatalogueFetchAtMs = Date.now();
      broadcastCacheChange('masterCatalogue');
      return { syncedToCloud: true, updatedAtIso: nowIso };
    } catch (error) {
      const formatSaveErr = (err: unknown): string => {
        const baseMsg = err instanceof Error ? err.message : 'Firestore write failed.';
        if (isPermissionDeniedError(err)) {
          console.warn('cataloguePages permission-denied diagnostics:', {
            databaseId: FIRESTORE_DATABASE_ID,
            pageId: cleanPage.id,
            keys: Object.keys(cloudPayload),
            authUid: activeUser.uid,
            email: activeUser.email,
            createdByUid: cloudPayload.createdByUid,
            updatedByUid: cloudPayload.updatedByUid,
            createdAtIsoLen: String(cloudPayload.createdAtIso ?? '').length,
            updatedAtIsoLen: String(cloudPayload.updatedAtIso ?? '').length,
            bannerLength: typeof cloudPayload.bannerImageUrl === 'string' ? cloudPayload.bannerImageUrl.length : 0,
            bannerScheme:
              typeof cloudPayload.bannerImageUrl === 'string'
                ? cloudPayload.bannerImageUrl.slice(0, 16)
                : 'none',
            hasAdditionalBannerUrls: Array.isArray(cloudPayload.additionalBannerUrls),
          });
          return `Missing or insufficient permissions on database "${FIRESTORE_DATABASE_ID}". Copy the latest firestore.rules from API & License Vault and publish them to that exact database (not "(default)").`;
        }
        return baseMsg;
      };
      // If deployed Firestore rules don't yet list `additionalBannerUrls` in `hasOnly`,
      // retry without that field so main banner, title, status & all edits STILL sync live!
      if (
        isPermissionDeniedError(error) &&
        Object.prototype.hasOwnProperty.call(cloudPayload, 'additionalBannerUrls')
      ) {
        const legacyPayload: MasterCataloguePageDoc = { ...cloudPayload };
        delete legacyPayload.additionalBannerUrls;
        try {
          await writeCatalogueDocSafely('cataloguePages', legacyPayload, existingLocal, uid);
          lastCatalogueFetchAtMs = Date.now();
          broadcastCacheChange('masterCatalogue');
          return { syncedToCloud: true, updatedAtIso: nowIso };
        } catch (retryError) {
          logFirestoreError(retryError, OperationType.WRITE, `cataloguePages/${cleanPage.id}`);
          return {
            syncedToCloud: false,
            error: formatSaveErr(retryError),
            updatedAtIso: nowIso,
          };
        }
      }
      logFirestoreError(error, OperationType.WRITE, `cataloguePages/${cleanPage.id}`);
      return {
        syncedToCloud: false,
        error: formatSaveErr(error),
        updatedAtIso: nowIso,
      };
    }
  });
}

export async function saveCatalogueCategory(
  category: CatalogueCategoryDoc
): Promise<{ syncedToCloud: boolean }> {
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const cleanCat: CatalogueCategoryDoc = stripUndefined({
    ...category,
    createdByUid: category.createdByUid || uid,
    updatedByUid: uid,
    createdAtIso: category.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  });

  const local = getWorkingSnapshot();
  const existingLocal = local.categories.find((c) => c.id === cleanCat.id);
  const next = existingLocal
    ? local.categories.map((c) => (c.id === cleanCat.id ? cleanCat : c))
    : [...local.categories, cleanCat];
  emitLocal({ ...local, categories: next.sort(compareBySortOrderThenId) }, false);

  try {
    await writeCatalogueDocSafely('catalogueCategories', cleanCat, existingLocal, uid);
    broadcastCacheChange('masterCatalogue');
    return { syncedToCloud: true };
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, `catalogueCategories/${cleanCat.id}`);
    return { syncedToCloud: false };
  }
}

export async function saveCatalogueSubcategory(
  sub: CatalogueSubcategoryDoc
): Promise<{ syncedToCloud: boolean }> {
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const cleanSub: CatalogueSubcategoryDoc = stripUndefined({
    ...sub,
    createdByUid: sub.createdByUid || uid,
    updatedByUid: uid,
    createdAtIso: sub.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  });

  const local = getWorkingSnapshot();
  const existingLocal = local.subcategories.find((s) => s.id === cleanSub.id);
  const next = existingLocal
    ? local.subcategories.map((s) => (s.id === cleanSub.id ? cleanSub : s))
    : [...local.subcategories, cleanSub];
  emitLocal({ ...local, subcategories: next.sort(compareBySortOrderThenId) }, false);

  try {
    await writeCatalogueDocSafely('catalogueSubcategories', cleanSub, existingLocal, uid);
    broadcastCacheChange('masterCatalogue');
    return { syncedToCloud: true };
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, `catalogueSubcategories/${cleanSub.id}`);
    return { syncedToCloud: false };
  }
}

export async function saveCatalogueItem(
  item: CatalogueItemDoc,
  privateMeta?: Partial<CatalogueItemPrivateMetaDoc>
): Promise<{ syncedToCloud: boolean; error?: string; updatedAtIso?: string }> {
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const cleanGallery = (item.galleryImages || [])
    .map((u) => stripImageCacheBustParam(u))
    .filter(Boolean)
    .slice(0, 12);
  const cleanMain = stripImageCacheBustParam(item.mainImageUrl || cleanGallery[0] || '').slice(
    0,
    3900
  );
  const cleanItem: CatalogueItemDoc = stripUndefined({
    ...item,
    galleryImages: cleanGallery,
    mainImageUrl: cleanMain,
    createdByUid: item.createdByUid || uid,
    updatedByUid: uid,
    createdAtIso: item.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  });

  if (cleanMain) bumpImageCacheVersion(cleanMain, nowIso);
  cleanGallery.forEach((u) => bumpImageCacheVersion(u, nowIso));
  recentLocalItemSaveMs.set(cleanItem.id, Date.now());

  const local = getWorkingSnapshot();
  const existingLocal = local.items.find((it) => it.id === cleanItem.id);
  const next = existingLocal
    ? local.items.map((it) => (it.id === cleanItem.id ? cleanItem : it))
    : [...local.items, cleanItem];
  emitLocal({ ...local, items: next.sort(compareBySortOrderThenId) }, true);

  return enqueueCatalogueWrite(async () => {
    try {
      await writeCatalogueDocSafely('catalogueItems', cleanItem, existingLocal, uid);

      if (privateMeta) {
        const metaDoc: CatalogueItemPrivateMetaDoc = stripUndefined({
          itemId: cleanItem.id,
          internalAdminNotes: privateMeta.internalAdminNotes ?? '',
          costPriceInr: Number(privateMeta.costPriceInr ?? 0),
          preferredVendorId: privateMeta.preferredVendorId,
          updatedByUid: uid,
          updatedAtIso: nowIso,
        });
        await setDoc(
          doc(db, 'catalogueItems', cleanItem.id, 'privateMeta', 'main'),
          {
            ...metaDoc,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
      broadcastCacheChange('masterCatalogue');
      return { syncedToCloud: true, updatedAtIso: nowIso };
    } catch (error) {
      logFirestoreError(error, OperationType.WRITE, `catalogueItems/${cleanItem.id}`);
      return {
        syncedToCloud: false,
        error: error instanceof Error ? error.message : 'Firestore write failed.',
        updatedAtIso: nowIso,
      };
    }
  });
}

export async function loadCatalogueItemPrivateMeta(
  itemId: string
): Promise<CatalogueItemPrivateMetaDoc | null> {
  try {
    const snap = await getDoc(doc(db, 'catalogueItems', itemId, 'privateMeta', 'main'));
    if (snap.exists()) {
      return snap.data() as CatalogueItemPrivateMetaDoc;
    }
  } catch (error) {
    logFirestoreError(error, OperationType.GET, `catalogueItems/${itemId}/privateMeta/main`);
  }
  return null;
}

export async function deleteCataloguePage(pageId: string): Promise<void> {
  const local = getWorkingSnapshot();
  emitLocal(
    {
      ...local,
      pages: local.pages.filter((p) => p.id !== pageId),
      categories: local.categories.filter((c) => c.pageId !== pageId),
      subcategories: local.subcategories.filter((s) => s.pageId !== pageId),
      items: local.items.filter((i) => i.pageId !== pageId),
    },
    false
  );
  try {
    await deleteDoc(doc(db, 'cataloguePages', pageId));
    broadcastCacheChange('masterCatalogue');
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, `cataloguePages/${pageId}`);
  }
}

export async function deleteCatalogueCategory(categoryId: string): Promise<void> {
  const local = getWorkingSnapshot();
  emitLocal(
    {
      ...local,
      categories: local.categories.filter((c) => c.id !== categoryId),
      subcategories: local.subcategories.filter((s) => s.categoryId !== categoryId),
      items: local.items.filter((i) => i.categoryId !== categoryId),
    },
    false
  );
  try {
    await deleteDoc(doc(db, 'catalogueCategories', categoryId));
    broadcastCacheChange('masterCatalogue');
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, `catalogueCategories/${categoryId}`);
  }
}

export async function deleteCatalogueSubcategory(subcategoryId: string): Promise<void> {
  const local = getWorkingSnapshot();
  emitLocal(
    {
      ...local,
      subcategories: local.subcategories.filter((s) => s.id !== subcategoryId),
      items: local.items.filter((i) => i.subcategoryId !== subcategoryId),
    },
    false
  );
  try {
    await deleteDoc(doc(db, 'catalogueSubcategories', subcategoryId));
    broadcastCacheChange('masterCatalogue');
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, `catalogueSubcategories/${subcategoryId}`);
  }
}

export async function deleteCatalogueItem(itemId: string): Promise<void> {
  const local = getWorkingSnapshot();
  emitLocal(
    {
      ...local,
      items: local.items.filter((i) => i.id !== itemId),
    },
    false
  );
  try {
    await deleteDoc(doc(db, 'catalogueItems', itemId));
    broadcastCacheChange('masterCatalogue');
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, `catalogueItems/${itemId}`);
  }
}

export async function restoreCataloguePageBundle(bundle: {
  page: MasterCataloguePageDoc;
  categories?: CatalogueCategoryDoc[];
  subcategories?: CatalogueSubcategoryDoc[];
  items?: CatalogueItemDoc[];
}): Promise<void> {
  const local = readLocalCache();
  const nextPages = local.pages.some((p) => p.id === bundle.page.id)
    ? local.pages.map((p) => (p.id === bundle.page.id ? bundle.page : p))
    : [...local.pages, bundle.page];
  const mergeById = <T extends { id: string }>(existing: T[], incoming: T[] = []): T[] => {
    const map = new Map<string, T>();
    existing.forEach((e) => map.set(e.id, e));
    incoming.forEach((i) => map.set(i.id, i));
    return Array.from(map.values());
  };
  emitLocal({
    ...local,
    pages: nextPages.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    categories: mergeById(local.categories, bundle.categories).sort(
      (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
    ),
    subcategories: mergeById(local.subcategories, bundle.subcategories).sort(
      (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
    ),
    items: mergeById(local.items, bundle.items).sort(
      (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
    ),
  });

  await saveCataloguePage(bundle.page);
  for (const c of bundle.categories || []) await saveCatalogueCategory(c);
  for (const s of bundle.subcategories || []) await saveCatalogueSubcategory(s);
  for (const it of bundle.items || []) await saveCatalogueItem(it);
}

export async function restoreCatalogueCategoryBundle(bundle: {
  category: CatalogueCategoryDoc;
  subcategories?: CatalogueSubcategoryDoc[];
  items?: CatalogueItemDoc[];
}): Promise<void> {
  await saveCatalogueCategory(bundle.category);
  for (const s of bundle.subcategories || []) await saveCatalogueSubcategory(s);
  for (const it of bundle.items || []) await saveCatalogueItem(it);
}

export async function restoreCatalogueSubcategoryBundle(bundle: {
  subcategory: CatalogueSubcategoryDoc;
  items?: CatalogueItemDoc[];
}): Promise<void> {
  await saveCatalogueSubcategory(bundle.subcategory);
  for (const it of bundle.items || []) await saveCatalogueItem(it);
}

export async function duplicateCatalogueItem(
  source: CatalogueItemDoc
): Promise<CatalogueItemDoc> {
  const nowIso = new Date().toISOString();
  const uid = getUid();
  const copyId = `${source.id}_copy_${Date.now().toString(36)}`.slice(0, 118);
  const copy: CatalogueItemDoc = {
    ...source,
    id: copyId,
    skuCode: `${source.skuCode}-COPY`.slice(0, 60),
    title: `${source.title} (Copy)`.slice(0, 155),
    sortOrder: (source.sortOrder || 0) + 1,
    createdByUid: uid,
    updatedByUid: uid,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
  await saveCatalogueItem(copy);
  return copy;
}

export async function seed21DomainCatalogues(forceOverwrite = false): Promise<{
  pagesCount: number;
  categoriesCount: number;
  itemsCount: number;
  restoredCategories: number;
  restoredItems: number;
  syncedToCloud: boolean;
}> {
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const seed = buildInitialSeedEntities(uid, nowIso);
  const local = readLocalCache();

  const mergedPagesRaw = forceOverwrite
    ? seed.pages
    : [
        ...local.pages,
        ...seed.pages.filter((sp) => !local.pages.some((lp) => lp.id === sp.id)),
      ];
  const mergedCatsRaw = forceOverwrite
    ? seed.categories
    : [
        ...local.categories,
        ...seed.categories.filter((sc) => !local.categories.some((lc) => lc.id === sc.id)),
      ];
  const mergedSubsRaw = forceOverwrite
    ? seed.subcategories
    : [
        ...local.subcategories,
        ...seed.subcategories.filter((ss) => !local.subcategories.some((ls) => ls.id === ss.id)),
      ];
  const mergedItemsRaw = forceOverwrite
    ? seed.items
    : [
        ...local.items,
        ...seed.items.filter((si) => !local.items.some((li) => li.id === si.id)),
      ];

  const healed = dedupeAndHealLocalSnapshot({
    pages: mergedPagesRaw,
    categories: mergedCatsRaw,
    subcategories: mergedSubsRaw,
    items: mergedItemsRaw,
  });

  const restoredCategories = Math.max(0, healed.categories.length - local.categories.length);
  const restoredItems = Math.max(0, healed.items.length - local.items.length);

  emitLocal(healed);

  try {
    const [existingPagesSnap, existingCatsSnap] = await Promise.all([
      getDocs(query(collection(db, 'cataloguePages'), limit(1))),
      getDocs(query(collection(db, 'catalogueCategories'), limit(1))),
    ]);
    if (!forceOverwrite && !existingPagesSnap.empty && !existingCatsSnap.empty) {
      return {
        pagesCount: healed.pages.length,
        categoriesCount: healed.categories.length,
        itemsCount: healed.items.length,
        restoredCategories,
        restoredItems,
        syncedToCloud: true,
      };
    }

    const ops: Array<() => Promise<void>> = [];
    const enqueueChunk = <T extends { id: string }>(
      colName: string,
      docsList: T[]
    ) => {
      for (let i = 0; i < docsList.length; i += 250) {
        const chunk = docsList.slice(i, i + 250);
        ops.push(async () => {
          const batch = writeBatch(db);
          chunk.forEach((d) => {
            batch.set(doc(db, colName, d.id), {
              ...d,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
          await batch.commit();
        });
      }
    };

    enqueueChunk('cataloguePages', seed.pages);
    enqueueChunk('catalogueCategories', seed.categories);
    enqueueChunk('catalogueSubcategories', seed.subcategories);
    enqueueChunk('catalogueItems', seed.items);

    for (const op of ops) {
      await op();
    }
    return {
      pagesCount: healed.pages.length,
      categoriesCount: healed.categories.length,
      itemsCount: healed.items.length,
      restoredCategories,
      restoredItems,
      syncedToCloud: true,
    };
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, 'cataloguePages/seed');
    return {
      pagesCount: healed.pages.length,
      categoriesCount: healed.categories.length,
      itemsCount: healed.items.length,
      restoredCategories,
      restoredItems,
      syncedToCloud: false,
    };
  }
}

export async function syncLegacyCataloguesToMaster(input: {
  customPages: CustomBuiltPage[];
  products: MenuItem[];
  decorItems: EventDecorItem[];
  giftItems: GiftCatalogItem[];
}): Promise<{ importedItems: number; importedPages: number }> {
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const local = readLocalCache();
  let importedPages = 0;
  let importedItems = 0;

  const nextPages = [...local.pages];
  const nextCats = [...local.categories];
  const nextSubs = [...local.subcategories];
  const nextItems = [...local.items];

  const ensureCatAndSub = (pageId: string, catName: string, subName: string): { catId: string; subId: string } => {
    const catId = sanitizeFirestoreId(`${pageId}_${catName}`, 'mcat');
    if (!nextCats.some((c) => c.id === catId)) {
      nextCats.push({
        id: catId,
        pageId,
        name: catName,
        slug: catName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60) || 'general',
        sortOrder: nextCats.length * 10,
        active: true,
        createdByUid: uid,
        updatedByUid: uid,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      });
    }
    const subId = sanitizeFirestoreId(`${catId}_${subName}`, 'msub');
    if (!nextSubs.some((s) => s.id === subId)) {
      nextSubs.push({
        id: subId,
        pageId,
        categoryId: catId,
        name: subName,
        slug: subName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60) || 'standard',
        sortOrder: nextSubs.length * 10,
        active: true,
        createdByUid: uid,
        updatedByUid: uid,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      });
    }
    return { catId, subId };
  };

  input.customPages.forEach((cp, idx) => {
    const pageId = sanitizeFirestoreId(cp.id || cp.slug, 'mpg');
    const cpSlugKey = normalizeKey(cp.slug);
    const cpTitleKey = normalizeKey(cp.title);
    const cpLabelKey = normalizeKey(cp.buttonLabel);
    const existingMatch = nextPages.find(
      (p) =>
        p.id === cp.id ||
        p.id === pageId ||
        p.legacyCustomPageId === cp.id ||
        (cpSlugKey && normalizeKey(p.slug) === cpSlugKey) ||
        (cpTitleKey && normalizeKey(p.title) === cpTitleKey) ||
        (cpLabelKey && normalizeKey(p.buttonLabel) === cpLabelKey)
    );
    if (!existingMatch) {
      nextPages.push({
        id: pageId,
        slug: cp.slug || pageId,
        pageCode: `C${idx + 1}`,
        title: cp.title,
        subtitle: cp.subtitle,
        categoryLabel: cp.categoryLabel || 'Custom Studio',
        pageType: 'hybrid_showcase',
        defaultInteractionMode: 'event_enquiry',
        status: cp.published ? 'published' : 'draft',
        sortOrder: 300 + idx * 10,
        showInAdminSidebar: cp.showInAdminSidebar,
        showInStorefrontNav: cp.showInStorefrontNav,
        showInCatalogueHub: true,
        showBrandLogo: cp.showBrandLogo,
        customHeaderNote: cp.customHeaderNote,
        icon: cp.icon,
        iconSizePx: cp.iconSizePx ?? 18,
        buttonLabel: cp.buttonLabel,
        buttonStyle: cp.buttonStyle,
        buttonShape: cp.buttonShape,
        buttonBorderPx: cp.buttonBorderPx,
        buttonBgColor: cp.buttonBgColor,
        buttonTextColor: cp.buttonTextColor,
        showIconOnButton: cp.showIconOnButton,
        primaryColor: cp.primaryColor,
        textColor: cp.textColor,
        cardBgColor: cp.cardBgColor,
        bgMode: cp.bgMode,
        bgColor: cp.bgColor,
        bgGradientEnd: cp.bgGradientEnd,
        tilePattern: cp.tilePattern,
        tileOpacity: cp.tileOpacity,
        showBanner: cp.showBanner,
        bannerImageUrl: cp.bannerImageUrl,
        bannerHeight: cp.bannerHeight,
        bannerOverlayOpacity: cp.bannerOverlayOpacity,
        displayFont: cp.displayFont,
        bodyFont: cp.bodyFont,
        fontSizeScale: cp.fontSizeScale,
        legacyCustomPageId: cp.id,
        createdByUid: uid,
        updatedByUid: uid,
        createdAtIso: nowIso,
        updatedAtIso: cp.updatedAtIso || nowIso,
      });
      importedPages++;
    }

    (cp.items || []).forEach((it, itemIdx) => {
      const targetPageId = existingMatch?.id || pageId;
      const { catId, subId } = ensureCatAndSub(targetPageId, it.category || 'Signature', 'General');
      const itemId = sanitizeFirestoreId(`${targetPageId}_${it.id}`, 'mitem');
      if (!nextItems.some((m) => m.id === itemId)) {
        nextItems.push({
          id: itemId,
          skuCode: `LEG-${idx + 1}-${itemIdx + 1}`,
          pageId: targetPageId,
          categoryId: catId,
          subcategoryId: subId,
          title: it.title,
          shortDescription: it.description,
          detailedDescription: it.description,
          mainImageUrl: it.imageUrl || '/src/assets/images/catering_royal_banquet_1797269102431.jpg',
          galleryImages: it.imageUrl ? [it.imageUrl] : [],
          basePrice: Number(it.price || 0),
          pricingType: 'fixed_price',
          unitLabel: it.unitLabel || 'per setup',
          qualityGrade: it.qualityGrade || 'Studio Standard',
          interactionMode: 'inherit_page',
          minQty: 1,
          maxQty: 200,
          gstConfig: { applicable: true, gstRatePercent: 18, taxMode: 'exclusive' },
          variants: [],
          addons: [],
          customerVisibleInfo: it.description,
          tags: ['Legacy Imported'],
          availabilityStatus: it.active ? 'available' : 'on_request',
          featuredPopular: false,
          sortOrder: (itemIdx + 1) * 10,
          status: it.active ? 'published' : 'draft',
          ctaLabel: it.ctaLabel || 'Request Quote',
          defaultVendorIds: [],
          eligibleOutletIds: ['all'],
          createdByUid: uid,
          updatedByUid: uid,
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
        });
        importedItems++;
      }
    });
  });

  // Also map Decor packages into Page B (Wedding Decor) and Gift Hampers into Page O (Return Gifting)
  const decorPage = nextPages.find((p) => p.pageCode === 'B') || nextPages[0];
  if (decorPage) {
    input.decorItems.forEach((d, idx) => {
      const { catId, subId } = ensureCatAndSub(decorPage.id, d.category || d.occasion || 'Party Decor', 'Curated Setups');
      const itemId = sanitizeFirestoreId(`decor_${d.id}`, 'mitem');
      if (!nextItems.some((m) => m.id === itemId)) {
        nextItems.push({
          id: itemId,
          skuCode: `DEC-${idx + 1}`,
          pageId: decorPage.id,
          categoryId: catId,
          subcategoryId: subId,
          title: d.name,
          shortDescription: d.description || (d.includesList || []).join(', '),
          detailedDescription: (d.includesList || []).join(' • ') || d.description,
          mainImageUrl: d.image || '/src/assets/images/decor_luxury_arch_backdrop_1797497188673.jpg',
          galleryImages: d.galleryImages?.length ? d.galleryImages.slice(0, 8) : d.image ? [d.image] : [],
          basePrice: d.price,
          pricingType: 'fixed_price',
          unitLabel: d.unit || 'per setup',
          qualityGrade: d.occasion || 'Standard Setup',
          interactionMode: 'event_enquiry',
          minQty: 1,
          maxQty: 20,
          gstConfig: { applicable: true, gstRatePercent: 18, taxMode: 'exclusive' },
          variants: [],
          addons: [],
          customerVisibleInfo: d.description,
          tags: [d.category || d.occasion, ...(d.featured ? ['Featured'] : [])].filter(Boolean),
          availabilityStatus: d.available ? 'available' : 'on_request',
          featuredPopular: Boolean(d.featured),
          sortOrder: 200 + idx,
          status: 'published',
          ctaLabel: 'Add to Event Plan',
          defaultVendorIds: [],
          eligibleOutletIds: ['all'],
          createdByUid: uid,
          updatedByUid: uid,
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
        });
        importedItems++;
      }
    });
  }

  const giftPage = nextPages.find((p) => p.pageCode === 'O') || nextPages[0];
  if (giftPage) {
    input.giftItems.forEach((g, idx) => {
      const occasionLabel = g.occasions?.[0] || g.category || 'Gift Hampers';
      const { catId, subId } = ensureCatAndSub(giftPage.id, occasionLabel, 'Curated Boxes');
      const itemId = sanitizeFirestoreId(`gift_${g.id}`, 'mitem');
      if (!nextItems.some((m) => m.id === itemId)) {
        nextItems.push({
          id: itemId,
          skuCode: `GIFT-${idx + 1}`,
          pageId: giftPage.id,
          categoryId: catId,
          subcategoryId: subId,
          title: g.name,
          shortDescription: (g.highlights || []).join(', ') || g.description,
          detailedDescription: g.description,
          mainImageUrl: g.image || '/src/assets/images/decor_table_topper_kit_1797497187039.jpg',
          galleryImages: g.image ? [g.image] : [],
          basePrice: g.price,
          pricingType: 'per_unit',
          unitLabel: g.unit || 'per box',
          qualityGrade: g.category,
          interactionMode: 'both',
          minQty: 1,
          maxQty: 2000,
          gstConfig: { applicable: true, gstRatePercent: 12, taxMode: 'exclusive' },
          variants: [],
          addons: [],
          customerVisibleInfo: g.description,
          tags: [occasionLabel],
          availabilityStatus: g.available ? 'available' : 'on_request',
          featuredPopular: Boolean(g.featured),
          sortOrder: 200 + idx,
          status: 'published',
          ctaLabel: 'Add to Cart / Plan',
          defaultVendorIds: [],
          eligibleOutletIds: ['all'],
          createdByUid: uid,
          updatedByUid: uid,
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
        });
        importedItems++;
      }
    });
  }

  // Also map Gelato/Bakery retail items into Page M
  const dessertPage = nextPages.find((p) => p.pageCode === 'M');
  if (dessertPage) {
    input.products.slice(0, 20).forEach((prod, idx) => {
      const dietaryLabel = prod.dietary?.[0] || 'Pure Veg';
      const { catId, subId } = ensureCatAndSub(dessertPage.id, prod.category || 'Artisanal Desserts', 'Storefront Menu');
      const itemId = sanitizeFirestoreId(`prod_${prod.id}`, 'mitem');
      if (!nextItems.some((m) => m.id === itemId)) {
        nextItems.push({
          id: itemId,
          skuCode: `OMS-P-${idx + 1}`,
          pageId: dessertPage.id,
          categoryId: catId,
          subcategoryId: subId,
          title: prod.name,
          shortDescription: prod.description || `${prod.category} — ${dietaryLabel}`,
          detailedDescription: prod.description || prod.name,
          mainImageUrl: prod.image || '/src/assets/images/event_gelato_cart_1797092463947.jpg',
          galleryImages: prod.image ? [prod.image] : [],
          basePrice: prod.price,
          pricingType: 'per_unit',
          unitLabel: prod.unitLabel || 'per serving',
          qualityGrade: dietaryLabel,
          interactionMode: 'direct_purchase',
          minQty: 1,
          maxQty: 100,
          gstConfig: { applicable: true, gstRatePercent: 5, taxMode: 'inclusive' },
          variants: [],
          addons: [],
          customerVisibleInfo: prod.description || '',
          tags: [prod.category, dietaryLabel],
          availabilityStatus: prod.available ? 'available' : 'on_request',
          featuredPopular: Boolean(prod.popular),
          sortOrder: 300 + idx,
          status: prod.available ? 'published' : 'draft',
          ctaLabel: 'Add to Cart',
          defaultVendorIds: [],
          eligibleOutletIds: ['all'],
          createdByUid: uid,
          updatedByUid: uid,
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
        });
        importedItems++;
      }
    });
  }

  const healed = dedupeAndHealLocalSnapshot({
    pages: nextPages,
    categories: nextCats,
    subcategories: nextSubs,
    items: nextItems,
  });
  emitLocal(healed);

  return { importedItems, importedPages };
}

export function toCustomBuiltPageAdapter(
  page: MasterCataloguePageDoc,
  categories: CatalogueCategoryDoc[],
  items: CatalogueItemDoc[]
): CustomBuiltPage {
  const pageCats = categories
    .filter((c) => c.pageId === page.id && c.active)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const pageItems = items
    .filter((it) => it.pageId === page.id && it.status !== 'archived')
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const adaptedItems: CustomPageItem[] = pageItems.map((it) => {
    const catName = pageCats.find((c) => c.id === it.categoryId)?.name || 'Signature';
    return {
      id: it.id,
      title: it.title,
      category: catName,
      imageUrl: it.mainImageUrl,
      price: it.basePrice,
      unitLabel: formatMasterPricingUnit(it.pricingType, it.unitLabel),
      qualityGrade: it.qualityGrade || 'Boutique Standard',
      description: it.shortDescription || it.detailedDescription,
      ctaLabel: it.ctaLabel || 'Request Quote',
      active: it.status === 'published' && it.availabilityStatus !== 'booked_out',
    };
  });

  return {
    id: page.id,
    slug: page.slug,
    title: page.title,
    subtitle: page.subtitle,
    categoryLabel: page.categoryLabel,
    icon: page.icon,
    iconSizePx: page.iconSizePx,
    published: page.status === 'published',
    showInAdminSidebar: page.showInAdminSidebar,
    showInStorefrontNav: page.showInStorefrontNav,
    showBrandLogo: page.showBrandLogo,
    customHeaderNote: page.customHeaderNote,
    buttonLabel: page.buttonLabel,
    buttonStyle: page.buttonStyle,
    buttonShape: page.buttonShape,
    buttonBorderPx: page.buttonBorderPx,
    buttonBgColor: page.buttonBgColor,
    buttonTextColor: page.buttonTextColor,
    showIconOnButton: page.showIconOnButton,
    primaryColor: page.primaryColor,
    textColor: page.textColor,
    cardBgColor: page.cardBgColor,
    bgMode: page.bgMode,
    bgColor: page.bgColor,
    bgGradientEnd: page.bgGradientEnd,
    tilePattern: page.tilePattern,
    tileOpacity: page.tileOpacity,
    showBanner: page.showBanner,
    bannerImageUrl: page.bannerImageUrl,
    additionalBannerUrls: page.additionalBannerUrls,
    bannerHeight: page.bannerHeight,
    bannerOverlayOpacity: page.bannerOverlayOpacity,
    displayFont: page.displayFont,
    bodyFont: page.bodyFont,
    fontSizeScale: page.fontSizeScale,
    categories: pageCats.map((c) => c.name),
    items: adaptedItems,
    updatedAtIso: page.updatedAtIso,
  };
}

/**
 * Single shared resolver that merges a MasterCataloguePageDoc with any matching
 * legacy `settings.customPages` record so Storefront Collection Detail, Featured
 * Collections cards, and Admin Sidebar Custom Studio Pages ALWAYS agree on the
 * newest banner, gallery extras, and header metadata.
 */
export function mergeMasterPageWithCustomOverride(
  masterPage: MasterCataloguePageDoc,
  customPages: CustomBuiltPage[]
): MasterCataloguePageDoc {
  const matchedCustom = customPages.find(
    (cp) => cp.id === masterPage.id || cp.slug === masterPage.slug
  );
  if (!matchedCustom) return masterPage;

  const masterMs = Date.parse(masterPage.updatedAtIso || '') || 0;
  const customMs = Date.parse(matchedCustom.updatedAtIso || '') || 0;
  const customHasNewerTimestamp = customMs > masterMs;
  const masterMissingBannerButCustomHasCloudUrl =
    !masterPage.bannerImageUrl?.trim() && isCustomCloudImageUrl(matchedCustom.bannerImageUrl);
  const customHasMissingExtras =
    (!masterPage.additionalBannerUrls || masterPage.additionalBannerUrls.length === 0) &&
    Array.isArray(matchedCustom.additionalBannerUrls) &&
    matchedCustom.additionalBannerUrls.length > 0;

  if (customHasNewerTimestamp) {
    return {
      ...masterPage,
      title: matchedCustom.title || masterPage.title,
      subtitle: matchedCustom.subtitle ?? masterPage.subtitle,
      categoryLabel: matchedCustom.categoryLabel || masterPage.categoryLabel,
      customHeaderNote: matchedCustom.customHeaderNote ?? masterPage.customHeaderNote,
      showBrandLogo: matchedCustom.showBrandLogo ?? masterPage.showBrandLogo,
      showBanner: matchedCustom.showBanner ?? masterPage.showBanner,
      bannerImageUrl:
        matchedCustom.bannerImageUrl !== undefined
          ? stripImageCacheBustParam(matchedCustom.bannerImageUrl)
          : masterPage.bannerImageUrl,
      additionalBannerUrls: Array.isArray(matchedCustom.additionalBannerUrls)
        ? matchedCustom.additionalBannerUrls.map((u) => stripImageCacheBustParam(u)).filter(Boolean)
        : masterPage.additionalBannerUrls,
      bannerHeight: matchedCustom.bannerHeight || masterPage.bannerHeight,
      bannerOverlayOpacity: Number.isFinite(Number(matchedCustom.bannerOverlayOpacity))
        ? Number(matchedCustom.bannerOverlayOpacity)
        : masterPage.bannerOverlayOpacity,
      primaryColor: matchedCustom.primaryColor || masterPage.primaryColor,
      bgColor: matchedCustom.bgColor || masterPage.bgColor,
      displayFont: matchedCustom.displayFont || masterPage.displayFont,
      updatedAtIso: matchedCustom.updatedAtIso || masterPage.updatedAtIso,
    };
  }

  if (masterMissingBannerButCustomHasCloudUrl || customHasMissingExtras) {
    return {
      ...masterPage,
      ...(masterMissingBannerButCustomHasCloudUrl
        ? { bannerImageUrl: stripImageCacheBustParam(matchedCustom.bannerImageUrl) }
        : {}),
      ...(customHasMissingExtras
        ? {
            additionalBannerUrls: matchedCustom.additionalBannerUrls!
              .map((u) => stripImageCacheBustParam(u))
              .filter(Boolean),
          }
        : {}),
    };
  }

  return masterPage;
}

export function reconcileMasterPagesWithCustomOverrides(
  masterPages: MasterCataloguePageDoc[],
  customPages: CustomBuiltPage[]
): MasterCataloguePageDoc[] {
  if (!customPages || customPages.length === 0) return masterPages;
  return masterPages.map((mp) => mergeMasterPageWithCustomOverride(mp, customPages));
}
