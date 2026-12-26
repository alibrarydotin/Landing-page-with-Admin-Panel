import {
  collection,
  doc,
  limit,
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
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { buildInitialSeedEntities } from '../data/masterCatalogueSeed';
import {
  auth,
  db,
  isPermissionOrSetupError,
  isQuotaExceededError,
  logFirestoreError,
  OperationType,
  storage,
} from '../firebase';
import {
  subscribeSharedChannel,
  updateSharedChannelValue,
} from '../utils/firestoreSubscriptionHub';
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
const CATALOGUE_CACHE_TTL_MS = 10 * 60 * 1000; // 10 min TTL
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

const listeners = new Set<(snap: MasterCatalogueSnapshot) => void>();
let lastCatalogueFetchAtMs = 0;
let lastCatalogueScope: 'none' | 'published' | 'all' = 'none';
let inFlightCatalogueFetch: Promise<MasterCatalogueSnapshot> | null = null;
let lastCatalogueItemDoc: QueryDocumentSnapshot<DocumentData> | null = null;
let hasMoreCatalogueItemsFlag = false;
let cachedCatalogueMemory: MasterCatalogueSnapshot | null = null;
let catalogueSignOutHookBound = false;

function ensureCatalogueSignOutHook(): void {
  if (catalogueSignOutHookBound || typeof window === 'undefined') return;
  catalogueSignOutHookBound = true;
  window.addEventListener('oms-before-signout', () => {
    lastCatalogueFetchAtMs = 0;
    lastCatalogueScope = 'none';
    inFlightCatalogueFetch = null;
    lastCatalogueItemDoc = null;
    hasMoreCatalogueItemsFlag = false;
    cachedCatalogueMemory = null;
  });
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
        // Persist healed snapshot when duplicates were removed or missing categories were restored
        if (
          healed.pages.length !== parsed.pages.length ||
          healed.categories.length !== (parsed.categories?.length ?? 0) ||
          healed.subcategories.length !== (parsed.subcategories?.length ?? 0) ||
          healed.items.length !== (parsed.items?.length ?? 0)
        ) {
          writeLocalCache(healed);
        }
        return healed;
      }
    }
  } catch {
    // ignore storage errors
  }
  const seeded = buildInitialSeedEntities('seed_system', new Date().toISOString());
  const snapshot: MasterCatalogueSnapshot = { ...seeded, source: 'local' };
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

function emitLocal(snap: MasterCatalogueSnapshot): void {
  cachedCatalogueMemory = snap;
  writeLocalCache(snap);
  updateSharedChannelValue(CATALOGUE_SHARED_CHANNEL, snap);
  listeners.forEach((cb) => cb(snap));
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
  folder: 'pages' | 'items' | 'venues' | 'vendors' | 'equipment' = 'items'
): Promise<string> {
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
  const safeName = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const path = `one-more-scoop/catalogue/${folder}/${safeName}`;
  try {
    const storageRef = ref(storage, path);
    await uploadBytes(storageRef, file, {
      contentType: file.type || 'image/jpeg',
    });
    return await getDownloadURL(storageRef);
  } catch (err) {
    // Fallback to compressed canvas data URL if Firebase Storage bucket CORS/rules block upload
    logFirestoreError(err, OperationType.WRITE, path);
    return await compressImageFileToDataUrl(file, 900, 0.78);
  }
}

async function compressImageFileToDataUrl(
  file: File,
  maxWidth: number,
  quality: number
): Promise<string> {
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Failed to process image file'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

/**
 * Loads Master Catalogue once via bounded `getDocs` queries with 10-min TTL caching
 * and cursor-paginated `catalogueItems` (150/page) instead of 4 permanent `onSnapshot`
 * listeners (`120 + 400 + 800 + 1200 = 2,520` docs).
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

  if (inFlightCatalogueFetch && !options?.force) {
    const res = await inFlightCatalogueFetch;
    return scopeNeeded === 'published' ? filterPublishedSnapshot(res) : res;
  }

  const fetchAll = scopeNeeded === 'all';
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

      const itemsQuery = fetchAll
        ? query(collection(db, 'catalogueItems'), limit(CATALOGUE_ITEMS_PAGE_SIZE))
        : query(
            collection(db, 'catalogueItems'),
            where('status', '==', 'published'),
            limit(CATALOGUE_ITEMS_PAGE_SIZE)
          );

      const [pagesSnap, catsSnap, subsSnap, itemsSnap] = await Promise.all([
        getDocs(pagesQuery),
        getDocs(catsQuery),
        getDocs(subsQuery),
        getDocs(itemsQuery),
      ]);

      let nextState: MasterCatalogueSnapshot = { ...baseState };
      let firestoreHasPages = false;

      if (!pagesSnap.empty) {
        firestoreHasPages = true;
        nextState.pages = pagesSnap.docs
          .map((d) => d.data() as MasterCataloguePageDoc)
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      }
      if (!catsSnap.empty) {
        nextState.categories = catsSnap.docs
          .map((d) => d.data() as CatalogueCategoryDoc)
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      }
      if (!subsSnap.empty) {
        nextState.subcategories = subsSnap.docs
          .map((d) => d.data() as CatalogueSubcategoryDoc)
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      }
      if (!itemsSnap.empty) {
        nextState.items = itemsSnap.docs
          .map((d) => d.data() as CatalogueItemDoc)
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        lastCatalogueItemDoc = itemsSnap.docs[itemsSnap.docs.length - 1];
        hasMoreCatalogueItemsFlag = itemsSnap.docs.length === CATALOGUE_ITEMS_PAGE_SIZE;
      } else {
        lastCatalogueItemDoc = null;
        hasMoreCatalogueItemsFlag = false;
      }

      if (firestoreHasPages) {
        const healed = dedupeAndHealLocalSnapshot(nextState);
        nextState = {
          ...healed,
          source: 'firestore',
          permissionFallback: false,
          hasMoreItems: hasMoreCatalogueItemsFlag,
        };
        cachedCatalogueMemory = nextState;
        lastCatalogueFetchAtMs = Date.now();
        lastCatalogueScope = fetchAll ? 'all' : 'published';
        writeLocalCache(nextState);
        updateSharedChannelValue(CATALOGUE_SHARED_CHANNEL, nextState);
        listeners.forEach((cb) => cb(nextState));
      }
      return nextState;
    } catch (error) {
      logFirestoreError(error, OperationType.LIST, 'cataloguePages');
      if (isPermissionOrSetupError(error) || isQuotaExceededError(error)) {
        const fallbackState: MasterCatalogueSnapshot = {
          ...baseState,
          permissionFallback: true,
          source: 'local',
        };
        cachedCatalogueMemory = fallbackState;
        updateSharedChannelValue(CATALOGUE_SHARED_CHANNEL, fallbackState);
        return fallbackState;
      }
      return baseState;
    } finally {
      inFlightCatalogueFetch = null;
    }
  };

  inFlightCatalogueFetch = run();
  const result = await inFlightCatalogueFetch;
  return scopeNeeded === 'published' ? filterPublishedSnapshot(result) : result;
}

/** On-demand cursor pagination for loading additional catalogueItems pages. */
export async function loadMoreCatalogueItems(options?: {
  publishedOnly?: boolean;
}): Promise<{ added: number; hasMore: boolean }> {
  if (!lastCatalogueItemDoc || !hasMoreCatalogueItemsFlag) {
    return { added: 0, hasMore: false };
  }
  const fetchAll = options?.publishedOnly === false || lastCatalogueScope === 'all';
  try {
    const q = fetchAll
      ? query(
          collection(db, 'catalogueItems'),
          startAfter(lastCatalogueItemDoc),
          limit(CATALOGUE_ITEMS_PAGE_SIZE)
        )
      : query(
          collection(db, 'catalogueItems'),
          where('status', '==', 'published'),
          startAfter(lastCatalogueItemDoc),
          limit(CATALOGUE_ITEMS_PAGE_SIZE)
        );
    const snap = await getDocs(q);
    if (snap.empty) {
      hasMoreCatalogueItemsFlag = false;
      return { added: 0, hasMore: false };
    }
    const newItems = snap.docs.map((d) => d.data() as CatalogueItemDoc);
    lastCatalogueItemDoc = snap.docs[snap.docs.length - 1];
    hasMoreCatalogueItemsFlag = snap.docs.length === CATALOGUE_ITEMS_PAGE_SIZE;

    const current = cachedCatalogueMemory ?? readLocalCache();
    const byId = new Map<string, CatalogueItemDoc>();
    current.items.forEach((it) => byId.set(it.id, it));
    newItems.forEach((it) => byId.set(it.id, it));
    const mergedItems = Array.from(byId.values()).sort(
      (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
    );
    const nextState: MasterCatalogueSnapshot = {
      ...current,
      items: mergedItems,
      hasMoreItems: hasMoreCatalogueItemsFlag,
    };
    emitLocal(nextState);
    return { added: newItems.length, hasMore: hasMoreCatalogueItemsFlag };
  } catch (error) {
    logFirestoreError(error, OperationType.LIST, 'catalogueItems');
    return { added: 0, hasMore: hasMoreCatalogueItemsFlag };
  }
}

/**
 * Unified single-channel subscription wrapper for Master Catalogue.
 * Reuses a single shared cache across Admin (`all`) and Storefront (`published`)
 * screens instead of opening duplicate `masterCatalogue:all` + `masterCatalogue:published`
 * real-time listeners.
 */
export function subscribeMasterCatalogue(
  options: { publishedOnly?: boolean },
  onData: (snap: MasterCatalogueSnapshot) => void
): () => void {
  ensureCatalogueSignOutHook();
  const publishedOnly = Boolean(options.publishedOnly);
  const initialLocal = cachedCatalogueMemory ?? readLocalCache();

  const adapter = (snap: MasterCatalogueSnapshot) => {
    onData(publishedOnly ? filterPublishedSnapshot(snap) : snap);
  };

  listeners.add(adapter);

  const unsubShared = subscribeSharedChannel<MasterCatalogueSnapshot>(
    CATALOGUE_SHARED_CHANNEL,
    () => {
      // Trigger one cached, paginated fetch; no persistent onSnapshot listeners kept open.
      void refreshMasterCatalogue({ publishedOnly });
      return () => {
        // Cache persists across navigation until TTL expires or sign-out clears it.
      };
    },
    adapter,
    { initialValue: initialLocal, graceMs: 60_000 }
  );

  // If an admin mounts `publishedOnly: false` while only `published` scope was cached,
  // upgrade the shared cache to `all` once without opening a second listener.
  if (!publishedOnly && lastCatalogueScope === 'published') {
    void refreshMasterCatalogue({ publishedOnly: false, force: false });
  }

  return () => {
    listeners.delete(adapter);
    unsubShared();
  };
}

function getUid(): string {
  return auth.currentUser?.uid || 'local_admin';
}

export async function saveCataloguePage(page: MasterCataloguePageDoc): Promise<{ syncedToCloud: boolean }> {
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const cleanPage: MasterCataloguePageDoc = stripUndefined({
    ...page,
    createdByUid: page.createdByUid || uid,
    updatedByUid: uid,
    createdAtIso: page.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  });

  const local = readLocalCache();
  const nextPages = local.pages.some((p) => p.id === cleanPage.id)
    ? local.pages.map((p) => (p.id === cleanPage.id ? cleanPage : p))
    : [...local.pages, cleanPage];
  emitLocal({ ...local, pages: nextPages });

  try {
    const existingRef = doc(db, 'cataloguePages', cleanPage.id);
    const prev = await getDoc(existingRef);
    const payload = {
      ...cleanPage,
      createdByUid: prev.exists() ? (prev.data().createdByUid || uid) : uid,
      createdAt: prev.exists() ? prev.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(existingRef, payload);
    return { syncedToCloud: true };
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, `cataloguePages/${cleanPage.id}`);
    return { syncedToCloud: false };
  }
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

  const local = readLocalCache();
  const next = local.categories.some((c) => c.id === cleanCat.id)
    ? local.categories.map((c) => (c.id === cleanCat.id ? cleanCat : c))
    : [...local.categories, cleanCat];
  emitLocal({ ...local, categories: next });

  try {
    const refDoc = doc(db, 'catalogueCategories', cleanCat.id);
    const prev = await getDoc(refDoc);
    await setDoc(refDoc, {
      ...cleanCat,
      createdByUid: prev.exists() ? (prev.data().createdByUid || uid) : uid,
      createdAt: prev.exists() ? prev.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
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

  const local = readLocalCache();
  const next = local.subcategories.some((s) => s.id === cleanSub.id)
    ? local.subcategories.map((s) => (s.id === cleanSub.id ? cleanSub : s))
    : [...local.subcategories, cleanSub];
  emitLocal({ ...local, subcategories: next });

  try {
    const refDoc = doc(db, 'catalogueSubcategories', cleanSub.id);
    const prev = await getDoc(refDoc);
    await setDoc(refDoc, {
      ...cleanSub,
      createdByUid: prev.exists() ? (prev.data().createdByUid || uid) : uid,
      createdAt: prev.exists() ? prev.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { syncedToCloud: true };
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, `catalogueSubcategories/${cleanSub.id}`);
    return { syncedToCloud: false };
  }
}

export async function saveCatalogueItem(
  item: CatalogueItemDoc,
  privateMeta?: Partial<CatalogueItemPrivateMetaDoc>
): Promise<{ syncedToCloud: boolean }> {
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const cleanItem: CatalogueItemDoc = stripUndefined({
    ...item,
    galleryImages: (item.galleryImages || []).filter(Boolean).slice(0, 12),
    mainImageUrl: (item.mainImageUrl || item.galleryImages?.[0] || '').slice(0, 3900),
    createdByUid: item.createdByUid || uid,
    updatedByUid: uid,
    createdAtIso: item.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  });

  const local = readLocalCache();
  const next = local.items.some((it) => it.id === cleanItem.id)
    ? local.items.map((it) => (it.id === cleanItem.id ? cleanItem : it))
    : [...local.items, cleanItem];
  emitLocal({ ...local, items: next });

  try {
    const refDoc = doc(db, 'catalogueItems', cleanItem.id);
    const prev = await getDoc(refDoc);
    await setDoc(refDoc, {
      ...cleanItem,
      createdByUid: prev.exists() ? (prev.data().createdByUid || uid) : uid,
      createdAt: prev.exists() ? prev.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (privateMeta) {
      const metaDoc: CatalogueItemPrivateMetaDoc = stripUndefined({
        itemId: cleanItem.id,
        internalAdminNotes: privateMeta.internalAdminNotes ?? '',
        costPriceInr: Number(privateMeta.costPriceInr ?? 0),
        preferredVendorId: privateMeta.preferredVendorId,
        updatedByUid: uid,
        updatedAtIso: nowIso,
      });
      await setDoc(doc(db, 'catalogueItems', cleanItem.id, 'privateMeta', 'main'), {
        ...metaDoc,
        updatedAt: serverTimestamp(),
      });
    }
    return { syncedToCloud: true };
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, `catalogueItems/${cleanItem.id}`);
    return { syncedToCloud: false };
  }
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
  const local = readLocalCache();
  emitLocal({
    ...local,
    pages: local.pages.filter((p) => p.id !== pageId),
    categories: local.categories.filter((c) => c.pageId !== pageId),
    subcategories: local.subcategories.filter((s) => s.pageId !== pageId),
    items: local.items.filter((i) => i.pageId !== pageId),
  });
  try {
    await deleteDoc(doc(db, 'cataloguePages', pageId));
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, `cataloguePages/${pageId}`);
  }
}

export async function deleteCatalogueCategory(categoryId: string): Promise<void> {
  const local = readLocalCache();
  emitLocal({
    ...local,
    categories: local.categories.filter((c) => c.id !== categoryId),
    subcategories: local.subcategories.filter((s) => s.categoryId !== categoryId),
    items: local.items.filter((i) => i.categoryId !== categoryId),
  });
  try {
    await deleteDoc(doc(db, 'catalogueCategories', categoryId));
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, `catalogueCategories/${categoryId}`);
  }
}

export async function deleteCatalogueSubcategory(subcategoryId: string): Promise<void> {
  const local = readLocalCache();
  emitLocal({
    ...local,
    subcategories: local.subcategories.filter((s) => s.id !== subcategoryId),
    items: local.items.filter((i) => i.subcategoryId !== subcategoryId),
  });
  try {
    await deleteDoc(doc(db, 'catalogueSubcategories', subcategoryId));
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, `catalogueSubcategories/${subcategoryId}`);
  }
}

export async function deleteCatalogueItem(itemId: string): Promise<void> {
  const local = readLocalCache();
  emitLocal({
    ...local,
    items: local.items.filter((i) => i.id !== itemId),
  });
  try {
    await deleteDoc(doc(db, 'catalogueItems', itemId));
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
