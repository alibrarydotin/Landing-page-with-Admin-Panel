import {
  collection,
  doc,
  limit,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import {
  deleteDoc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
  writeBatch,
} from '../utils/trackedFirestore';
import {
  buildInitialEquipmentAssets,
  buildInitialMasterVendors,
  buildInitialMasterVenues,
} from '../data/masterCatalogueSeed';
import { auth, db, logFirestoreError, OperationType } from '../firebase';
import {
  EquipmentAssetDoc,
  EventFunctionDoc,
  EventProjectDoc,
  FunctionServiceSelectionDoc,
  VendorProfileDoc,
  VenueProfileDoc,
} from '../types/oms';
import { getProjectSubcollectionsSnapshot } from './eventManagementService';
import {
  subscribeSharedChannel,
  updateSharedChannelValue,
} from '../utils/firestoreSubscriptionHub';
import {
  broadcastCacheChange,
  subscribeCacheChange,
} from '../utils/cacheSync';

const LS_VENDORS = 'oms_master_vendors_v1';
const LS_VENUES = 'oms_master_venues_v1';
const LS_EQUIPMENT = 'oms_master_equipment_v1';
const LS_EQUIPMENT_PENDING = 'oms_master_equipment_pending_v1';
const LS_EQUIPMENT_DELETED = 'oms_master_equipment_deleted_v1';
const EQUIP_IDB_NAME = 'oms_equipment_store_v1';
const EQUIP_IDB_STORE = 'equipment';
const VENUE_IDB_NAME = 'oms_venues_store_v1';
const VENUE_IDB_STORE = 'venues';

let inMemoryEquipmentCache: EquipmentAssetDoc[] | null = null;
let inMemoryPendingEquipmentIds: Set<string> | null = null;
let inMemoryDeletedEquipmentIds: Set<string> | null = null;
let equipmentIdbHydrated = false;
let equipmentIdbPromise: Promise<IDBDatabase | null> | null = null;
const equipmentListeners = new Set<(rows: EquipmentAssetDoc[]) => void>();

let inMemoryVenueCache: VenueProfileDoc[] | null = null;
let venueIdbHydrated = false;
let venueIdbPromise: Promise<IDBDatabase | null> | null = null;

function openEquipmentIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (equipmentIdbPromise) return equipmentIdbPromise;
  equipmentIdbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(EQUIP_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const dbInst = req.result;
        if (!dbInst.objectStoreNames.contains(EQUIP_IDB_STORE)) {
          dbInst.createObjectStore(EQUIP_IDB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return equipmentIdbPromise;
}

async function readAllEquipmentFromIdb(): Promise<EquipmentAssetDoc[]> {
  const dbInst = await openEquipmentIdb();
  if (!dbInst) return [];
  return await new Promise<EquipmentAssetDoc[]>((resolve) => {
    try {
      const tx = dbInst.transaction(EQUIP_IDB_STORE, 'readonly');
      const store = tx.objectStore(EQUIP_IDB_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const result = Array.isArray(req.result) ? (req.result as EquipmentAssetDoc[]) : [];
        resolve(result);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

async function writeAllEquipmentToIdb(rows: EquipmentAssetDoc[]): Promise<void> {
  const dbInst = await openEquipmentIdb();
  if (!dbInst) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = dbInst.transaction(EQUIP_IDB_STORE, 'readwrite');
      const store = tx.objectStore(EQUIP_IDB_STORE);
      store.clear();
      rows.forEach((row) => {
        store.put(row);
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function clearEquipmentIdb(): Promise<void> {
  const dbInst = await openEquipmentIdb();
  if (!dbInst) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = dbInst.transaction(EQUIP_IDB_STORE, 'readwrite');
      tx.objectStore(EQUIP_IDB_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function openVenueIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (venueIdbPromise) return venueIdbPromise;
  venueIdbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(VENUE_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const dbInst = req.result;
        if (!dbInst.objectStoreNames.contains(VENUE_IDB_STORE)) {
          dbInst.createObjectStore(VENUE_IDB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return venueIdbPromise;
}

async function readAllVenuesFromIdb(): Promise<VenueProfileDoc[]> {
  const dbInst = await openVenueIdb();
  if (!dbInst) return [];
  return await new Promise<VenueProfileDoc[]>((resolve) => {
    try {
      const tx = dbInst.transaction(VENUE_IDB_STORE, 'readonly');
      const store = tx.objectStore(VENUE_IDB_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        resolve(Array.isArray(req.result) ? (req.result as VenueProfileDoc[]) : []);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

async function writeAllVenuesToIdb(rows: VenueProfileDoc[]): Promise<void> {
  const dbInst = await openVenueIdb();
  if (!dbInst) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = dbInst.transaction(VENUE_IDB_STORE, 'readwrite');
      const store = tx.objectStore(VENUE_IDB_STORE);
      store.clear();
      rows.forEach((row) => {
        store.put(row);
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function clearVenueIdb(): Promise<void> {
  const dbInst = await openVenueIdb();
  if (!dbInst) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = dbInst.transaction(VENUE_IDB_STORE, 'readwrite');
      tx.objectStore(VENUE_IDB_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function stripBase64FromVenue(venue: VenueProfileDoc): VenueProfileDoc {
  return {
    ...venue,
    photos: Array.isArray(venue.photos)
      ? venue.photos.filter((p) => typeof p === 'string' && !p.startsWith('data:'))
      : [],
    spaces: Array.isArray(venue.spaces)
      ? venue.spaces.map((sp) => ({
          ...sp,
          photos: Array.isArray(sp.photos)
            ? sp.photos.filter((p) => typeof p === 'string' && !p.startsWith('data:'))
            : [],
        }))
      : [],
  };
}

function persistVenueCache(rows: VenueProfileDoc[]): void {
  const sorted = sortByNewest(rows);
  inMemoryVenueCache = sorted;
  void writeAllVenuesToIdb(sorted);
  try {
    window.localStorage.setItem(LS_VENUES, JSON.stringify(sorted));
  } catch {
    // QuotaExceededError when base64 hall/venue photos fill localStorage — save compact copy so halls & details survive
    try {
      window.localStorage.setItem(
        LS_VENUES,
        JSON.stringify(sorted.map(stripBase64FromVenue))
      );
    } catch {
      // IndexedDB & in-memory cache still hold the complete list
    }
  }
}

function getCurrentVenueList(): VenueProfileDoc[] {
  if (inMemoryVenueCache !== null) {
    return inMemoryVenueCache;
  }
  const rows = sortByNewest(
    readOrSeed(LS_VENUES, () =>
      buildInitialMasterVenues(getUid(), new Date().toISOString())
    )
  );
  inMemoryVenueCache = rows;
  return rows;
}

function mergeVenuePhotos(
  newer: VenueProfileDoc,
  older: VenueProfileDoc
): VenueProfileDoc {
  const olderSpacesById = new Map((older.spaces || []).map((s) => [s.id, s]));
  const mergedSpaces = (newer.spaces || []).map((sp) => {
    const prevSp = olderSpacesById.get(sp.id);
    if (!prevSp) return sp;
    return {
      ...sp,
      photos:
        Array.isArray(sp.photos) && sp.photos.length > 0
          ? sp.photos
          : Array.isArray(prevSp.photos)
            ? prevSp.photos
            : [],
    };
  });

  return {
    ...older,
    ...newer,
    photos:
      Array.isArray(newer.photos) && newer.photos.length > 0
        ? newer.photos
        : Array.isArray(older.photos)
          ? older.photos
          : [],
    spaces: mergedSpaces,
    bookedRanges:
      Array.isArray(newer.bookedRanges) && newer.bookedRanges.length > 0
        ? newer.bookedRanges
        : Array.isArray(older.bookedRanges)
          ? older.bookedRanges
          : [],
  };
}

function reconcileAuthoritativeVenues(
  cloudRows: VenueProfileDoc[],
  cachedRows: VenueProfileDoc[]
): VenueProfileDoc[] {
  const cachedById = new Map(cachedRows.map((v) => [v.id, v]));
  const reconciled = cloudRows
    .filter((cloud) => Boolean(cloud?.id))
    .map((cloud) => {
      const prev = cachedById.get(cloud.id);
      if (!prev) return cloud;
      return mergeVenuePhotos(cloud, prev);
    });
  return sortByNewest(reconciled);
}

function hydrateVenuesFromIdbOnce(): void {
  if (venueIdbHydrated || lastVenuesFetchAtMs > 0) return;
  venueIdbHydrated = true;
  void readAllVenuesFromIdb().then((idbRows) => {
    if (idbRows.length === 0 || lastVenuesFetchAtMs > 0) return;
    const currentById = new Map(getCurrentVenueList().map((v) => [v.id, v]));
    const hydrated = sortByNewest(
      idbRows.map((row) => {
        const prev = currentById.get(row.id);
        return prev ? mergeVenuePhotos(row, prev) : row;
      })
    );
    inMemoryVenueCache = hydrated;
    venueListeners.forEach((cb) => cb(hydrated));
  });
}

function readIdSetFromLs(key: string): Set<string> {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return new Set(parsed.filter((x) => typeof x === 'string'));
    }
  } catch {
    // ignore
  }
  return new Set();
}

function writeIdSetToLs(key: string, ids: Set<string>): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(Array.from(ids)));
  } catch {
    // ignore (in-memory Set remains authoritative for this session)
  }
}

function getPendingEquipmentIds(): Set<string> {
  if (!inMemoryPendingEquipmentIds) {
    inMemoryPendingEquipmentIds = readIdSetFromLs(LS_EQUIPMENT_PENDING);
  }
  return inMemoryPendingEquipmentIds;
}

function persistPendingEquipmentIds(): void {
  writeIdSetToLs(LS_EQUIPMENT_PENDING, getPendingEquipmentIds());
}

function getDeletedEquipmentIds(): Set<string> {
  if (!inMemoryDeletedEquipmentIds) {
    inMemoryDeletedEquipmentIds = readIdSetFromLs(LS_EQUIPMENT_DELETED);
  }
  return inMemoryDeletedEquipmentIds;
}

function persistDeletedEquipmentIds(): void {
  writeIdSetToLs(LS_EQUIPMENT_DELETED, getDeletedEquipmentIds());
}

function stripBase64FromEquipmentList(rows: EquipmentAssetDoc[]): EquipmentAssetDoc[] {
  return rows.map((row) => ({
    ...row,
    photos: Array.isArray(row.photos)
      ? row.photos.filter((p) => typeof p === 'string' && !p.startsWith('data:'))
      : [],
  }));
}

function persistEquipmentCache(rows: EquipmentAssetDoc[]): void {
  inMemoryEquipmentCache = rows;
  void writeAllEquipmentToIdb(rows);
  try {
    window.localStorage.setItem(LS_EQUIPMENT, JSON.stringify(rows));
  } catch {
    // QuotaExceededError when many base64 photos are stored — save compact metadata copy so LS stays healthy
    try {
      window.localStorage.setItem(LS_EQUIPMENT, JSON.stringify(stripBase64FromEquipmentList(rows)));
    } catch {
      // IndexedDB & in-memory cache still hold the complete list
    }
  }
}

function notifyEquipmentListeners(rows: EquipmentAssetDoc[], broadcast = false): void {
  persistEquipmentCache(rows);
  updateSharedChannelValue('equipmentAssets:all', rows);
  equipmentListeners.forEach((cb) => cb(rows));
  if (broadcast) broadcastCacheChange('equipmentAssets');
}

function sortByNewest<T extends { updatedAtIso?: string; createdAtIso?: string }>(
  rows: T[]
): T[] {
  return [...rows].sort((a, b) => {
    const tA = a.updatedAtIso || a.createdAtIso || '';
    const tB = b.updatedAtIso || b.createdAtIso || '';
    return tB.localeCompare(tA);
  });
}

function sortEquipmentByNewest(rows: EquipmentAssetDoc[]): EquipmentAssetDoc[] {
  return sortByNewest(rows);
}

const vendorListeners = new Set<(rows: VendorProfileDoc[]) => void>();
const venueListeners = new Set<(rows: VenueProfileDoc[]) => void>();

function mergeEquipmentLists(
  baseRows: EquipmentAssetDoc[],
  incomingRows: EquipmentAssetDoc[]
): EquipmentAssetDoc[] {
  const deletedIds = getDeletedEquipmentIds();
  const byId = new Map<string, EquipmentAssetDoc>();

  for (const row of baseRows) {
    if (!row?.id || deletedIds.has(row.id)) continue;
    byId.set(row.id, row);
  }

  for (const row of incomingRows) {
    if (!row?.id || deletedIds.has(row.id)) continue;
    const prev = byId.get(row.id);
    if (!prev) {
      byId.set(row.id, row);
    } else {
      const prevTs = prev.updatedAtIso || prev.createdAtIso || '';
      const nextTs = row.updatedAtIso || row.createdAtIso || '';
      const newer = nextTs >= prevTs ? row : prev;
      const older = nextTs >= prevTs ? prev : row;
      byId.set(row.id, {
        ...older,
        ...newer,
        photos:
          Array.isArray(newer.photos) && newer.photos.length > 0
            ? newer.photos
            : Array.isArray(older.photos)
              ? older.photos
              : [],
        youtubeUrl:
          typeof newer.youtubeUrl === 'string' && newer.youtubeUrl.trim().length > 0
            ? newer.youtubeUrl
            : older.youtubeUrl || '',
        howItWorks:
          typeof newer.howItWorks === 'string' && newer.howItWorks.trim().length > 0
            ? newer.howItWorks
            : older.howItWorks || '',
        showOnStorefront:
          typeof newer.showOnStorefront === 'boolean'
            ? newer.showOnStorefront
            : (older.showOnStorefront ?? true),
      });
    }
  }

  return sortEquipmentByNewest(Array.from(byId.values()));
}

function getCurrentEquipmentList(): EquipmentAssetDoc[] {
  if (inMemoryEquipmentCache !== null) {
    return inMemoryEquipmentCache;
  }
  const rows = readOrSeed(LS_EQUIPMENT, () =>
    buildInitialEquipmentAssets(getUid(), new Date().toISOString())
  );
  inMemoryEquipmentCache = rows;
  return rows;
}

function hydrateEquipmentFromIdbOnce(): void {
  if (equipmentIdbHydrated || lastEquipmentFetchAtMs > 0) return;
  equipmentIdbHydrated = true;
  void readAllEquipmentFromIdb().then((idbRows) => {
    if (idbRows.length === 0 || lastEquipmentFetchAtMs > 0) return;
    const merged = mergeEquipmentLists(getCurrentEquipmentList(), idbRows);
    inMemoryEquipmentCache = merged;
    equipmentListeners.forEach((cb) => cb(merged));
  });
}

function readOrSeed<T>(key: string, seeder: () => T[]): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as T[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  const seeded = seeder();
  try {
    window.localStorage.setItem(key, JSON.stringify(seeded));
  } catch {
    // ignore
  }
  return seeded;
}

function readCacheOnly<T>(key: string): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as T[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

function writeCache<T>(key: string, rows: T[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(rows));
  } catch {
    // ignore
  }
}

function getUid(): string {
  return auth.currentUser?.uid || 'local_admin';
}

const LOW_CHURN_CACHE_TTL_MS = 10 * 60 * 1000;
let lastVendorsFetchAtMs = 0;
let lastVenuesFetchAtMs = 0;
let lastEquipmentFetchAtMs = 0;
let inMemoryVendorCache: VendorProfileDoc[] | null = null;
let vendorVenueHooksBound = false;

function notifyVendorListeners(rows: VendorProfileDoc[], broadcast = false): void {
  const sorted = sortByNewest(rows);
  inMemoryVendorCache = sorted;
  writeCache(LS_VENDORS, sorted);
  updateSharedChannelValue('vendors:all', sorted);
  vendorListeners.forEach((cb) => cb(sorted));
  if (broadcast) broadcastCacheChange('vendors');
}

function notifyVenueListeners(rows: VenueProfileDoc[], broadcast = false): void {
  const sorted = sortByNewest(rows);
  persistVenueCache(sorted);
  updateSharedChannelValue('venues:all', sorted);
  venueListeners.forEach((cb) => cb(sorted));
  if (broadcast) broadcastCacheChange('venues');
}

function ensureVendorVenueHooks(): void {
  if (vendorVenueHooksBound || typeof window === 'undefined') return;
  vendorVenueHooksBound = true;
  window.addEventListener('oms-before-signout', () => {
    const pendingIds = getPendingEquipmentIds();
    const deletedIds = getDeletedEquipmentIds();
    const hasPendingEquipmentEdits = pendingIds.size > 0 || deletedIds.size > 0;
    const retainedPendingItems = hasPendingEquipmentEdits
      ? (inMemoryEquipmentCache ?? readCacheOnly<EquipmentAssetDoc>(LS_EQUIPMENT)).filter((item) =>
          pendingIds.has(item.id)
        )
      : [];

    lastVendorsFetchAtMs = 0;
    lastVenuesFetchAtMs = 0;
    lastEquipmentFetchAtMs = 0;
    inMemoryVendorCache = null;
    inMemoryVenueCache = null;
    inMemoryEquipmentCache = null;
    inMemoryPendingEquipmentIds = null;
    inMemoryDeletedEquipmentIds = null;
    venueIdbHydrated = false;
    equipmentIdbHydrated = false;
    void clearVenueIdb();
    void clearEquipmentIdb();
    try {
      window.localStorage.removeItem(LS_VENDORS);
      window.localStorage.removeItem(LS_VENUES);
      if (!hasPendingEquipmentEdits) {
        window.localStorage.removeItem(LS_EQUIPMENT);
        window.localStorage.removeItem(LS_EQUIPMENT_PENDING);
        window.localStorage.removeItem(LS_EQUIPMENT_DELETED);
      } else if (retainedPendingItems.length > 0) {
        try {
          window.localStorage.setItem(LS_EQUIPMENT, JSON.stringify(retainedPendingItems));
        } catch {
          window.localStorage.setItem(
            LS_EQUIPMENT,
            JSON.stringify(stripBase64FromEquipmentList(retainedPendingItems))
          );
        }
      } else {
        window.localStorage.removeItem(LS_EQUIPMENT);
      }
    } catch {
      // ignore storage errors
    }
  });
  subscribeCacheChange('vendors', () => {
    if (!inMemoryVendorCache && lastVendorsFetchAtMs === 0) return;
    lastVendorsFetchAtMs = 0;
    void refreshVendors(true);
  });
  subscribeCacheChange('venues', () => {
    if (!inMemoryVenueCache && lastVenuesFetchAtMs === 0) return;
    lastVenuesFetchAtMs = 0;
    void refreshVenues(true);
  });
  subscribeCacheChange('equipmentAssets', () => {
    if (!inMemoryEquipmentCache && lastEquipmentFetchAtMs === 0) return;
    lastEquipmentFetchAtMs = 0;
    void refreshEquipmentAssets(true);
  });
}

export function getCachedVendors(): VendorProfileDoc[] | null {
  return inMemoryVendorCache;
}
export function getCachedVenues(): VenueProfileDoc[] | null {
  return inMemoryVenueCache;
}
export function getCachedEquipmentAssets(): EquipmentAssetDoc[] | null {
  return inMemoryEquipmentCache;
}

export async function refreshVendors(force = false): Promise<VendorProfileDoc[]> {
  ensureVendorVenueHooks();
  if (!force && inMemoryVendorCache && lastVendorsFetchAtMs > 0 && Date.now() - lastVendorsFetchAtMs < LOW_CHURN_CACHE_TTL_MS) {
    return inMemoryVendorCache;
  }
  try {
    const snap = await getDocs(query(collection(db, 'vendors'), limit(200)));
    const rows = sortByNewest(snap.docs.map((d) => d.data() as VendorProfileDoc));
    lastVendorsFetchAtMs = Date.now();
    notifyVendorListeners(rows, false);
    return rows;
  } catch (err) {
    logFirestoreError(err, OperationType.LIST, 'vendors');
  }
  return inMemoryVendorCache ?? sortByNewest(readCacheOnly<VendorProfileDoc>(LS_VENDORS));
}

export async function refreshVenues(force = false): Promise<VenueProfileDoc[]> {
  ensureVendorVenueHooks();
  if (!force && inMemoryVenueCache && lastVenuesFetchAtMs > 0 && Date.now() - lastVenuesFetchAtMs < LOW_CHURN_CACHE_TTL_MS) {
    return inMemoryVenueCache;
  }
  try {
    const snap = await getDocs(query(collection(db, 'venues'), limit(150)));
    const cloudRows = snap.docs.map((d) => d.data() as VenueProfileDoc);
    const reconciled = reconcileAuthoritativeVenues(cloudRows, getCurrentVenueList());
    lastVenuesFetchAtMs = Date.now();
    notifyVenueListeners(reconciled, false);
    return reconciled;
  } catch (err) {
    logFirestoreError(err, OperationType.LIST, 'venues');
  }
  return getCurrentVenueList();
}

export async function refreshEquipmentAssets(force = false): Promise<EquipmentAssetDoc[]> {
  ensureVendorVenueHooks();
  if (!force && inMemoryEquipmentCache && lastEquipmentFetchAtMs > 0 && Date.now() - lastEquipmentFetchAtMs < LOW_CHURN_CACHE_TTL_MS) {
    return inMemoryEquipmentCache;
  }
  try {
    const snap = await getDocs(query(collection(db, 'equipmentAssets'), limit(200)));
    const cachedNow = getCurrentEquipmentList();
    const cloudRows = snap.docs.map((d) => d.data() as EquipmentAssetDoc);
    const rows = mergeCachedEquipmentMedia(cloudRows, cachedNow, false);
    lastEquipmentFetchAtMs = Date.now();
    notifyEquipmentListeners(rows, false);
    return rows;
  } catch (err) {
    logFirestoreError(err, OperationType.LIST, 'equipmentAssets');
  }
  return getCurrentEquipmentList();
}

export function subscribeVendors(onData: (rows: VendorProfileDoc[]) => void): () => void {
  ensureVendorVenueHooks();
  const initial = inMemoryVendorCache ?? sortByNewest(
    readOrSeed(LS_VENDORS, () =>
      buildInitialMasterVendors(getUid(), new Date().toISOString())
    )
  );
  inMemoryVendorCache = initial;

  const unsubShared = subscribeSharedChannel<VendorProfileDoc[]>(
    'vendors:all',
    () => {
      void refreshVendors(false);
      return () => {};
    },
    onData,
    { initialValue: initial, graceMs: 60_000 }
  );

  return () => {
    unsubShared();
  };
}

export function subscribeVenues(onData: (rows: VenueProfileDoc[]) => void): () => void {
  ensureVendorVenueHooks();
  const initial = getCurrentVenueList();
  hydrateVenuesFromIdbOnce();

  const unsubShared = subscribeSharedChannel<VenueProfileDoc[]>(
    'venues:all',
    () => {
      void refreshVenues(false);
      return () => {};
    },
    onData,
    { initialValue: initial, graceMs: 60_000 }
  );

  return () => {
    unsubShared();
  };
}

/**
 * Customer-facing subscription to published, active venues & banquet halls.
 * Matches firestore.rules allow list predicate (published == true && active == true).
 */
export function subscribePublicVenues(onData: (rows: VenueProfileDoc[]) => void): () => void {
  const emitLocal = (rows: VenueProfileDoc[]) => {
    onData(rows.filter((v) => v.published && v.active));
  };

  hydrateVenuesFromIdbOnce();
  venueListeners.add(emitLocal);
  const initial = getCurrentVenueList().filter((v) => v.published && v.active);

  const unsubShared = subscribeSharedChannel<VenueProfileDoc[]>(
    'venues:public',
    (emit) =>
      onSnapshot(
        query(
          collection(db, 'venues'),
          where('published', '==', true),
          where('active', '==', true),
          limit(40)
        ),
        (snap) => {
          const publicCloud = snap.docs.map((d) => d.data() as VenueProfileDoc);
          const current = getCurrentVenueList();
          const publicRows = reconcileAuthoritativeVenues(publicCloud, current);
          if (!snap.metadata.fromCache || publicRows.length > 0) {
            const publicCloudIds = new Set(publicCloud.map((v) => v.id));
            const nonPublicDrafts = current.filter(
              (v) => !(v.published && v.active) && !publicCloudIds.has(v.id)
            );
            persistVenueCache([...publicRows, ...nonPublicDrafts]);
            emit(publicRows.filter((v) => v.published && v.active));
          }
        },
        (err) => logFirestoreError(err, OperationType.LIST, 'venues/public')
      ),
    onData,
    { initialValue: initial }
  );

  return () => {
    venueListeners.delete(emitLocal);
    unsubShared();
  };
}

function mergeCachedEquipmentMedia(
  cloudRows: EquipmentAssetDoc[],
  cachedRows: EquipmentAssetDoc[],
  preserveLocalItems: boolean
): EquipmentAssetDoc[] {
  const deletedIds = getDeletedEquipmentIds();
  const pendingIds = getPendingEquipmentIds();
  const cachedById = new Map(cachedRows.map((a) => [a.id, a]));
  const cloudIds = new Set<string>();

  const merged = cloudRows
    .filter((row) => row?.id && !deletedIds.has(row.id))
    .map((row) => {
      cloudIds.add(row.id);
      const prev = cachedById.get(row.id);
      if (!prev) return row;
      return {
        ...row,
        photos:
          Array.isArray(row.photos) && row.photos.length > 0
            ? row.photos
            : prev.photos || [],
        youtubeUrl:
          typeof row.youtubeUrl === 'string' && row.youtubeUrl.trim().length > 0
            ? row.youtubeUrl
            : prev.youtubeUrl || '',
        howItWorks:
          typeof row.howItWorks === 'string' && row.howItWorks.trim().length > 0
            ? row.howItWorks
            : prev.howItWorks || '',
        showOnStorefront:
          typeof row.showOnStorefront === 'boolean'
            ? row.showOnStorefront
            : (prev.showOnStorefront ?? true),
      };
    });

  let pendingChanged = false;
  for (const cid of cloudIds) {
    if (pendingIds.delete(cid)) pendingChanged = true;
  }
  if (pendingChanged) persistPendingEquipmentIds();

  if (!preserveLocalItems) {
    // Authoritative snapshot overwrites deleted records cleanly while retaining
    // items actively queued in LS_EQUIPMENT_PENDING for offline sync.
    const pendingLocals = cachedRows.filter(
      (item) =>
        item?.id &&
        pendingIds.has(item.id) &&
        !cloudIds.has(item.id) &&
        !deletedIds.has(item.id)
    );
    return sortEquipmentByNewest([...pendingLocals, ...merged]);
  }

  // Preserve any pending or locally-created equipment items not yet present in Firestore
  const preservedLocals = cachedRows.filter(
    (item) => item?.id && !cloudIds.has(item.id) && !deletedIds.has(item.id)
  );
  return sortEquipmentByNewest([...preservedLocals, ...merged]);
}

function buildVendorCloudPayload(
  clean: VendorProfileDoc,
  createdByUid: string,
  createdAtVal: unknown,
  updatedAtVal: unknown
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: clean.id,
    businessName: (clean.businessName.trim() || 'Partner Vendor').slice(0, 160),
    contactPerson: (clean.contactPerson.trim() || 'Contact Person').slice(0, 120),
    phone: (clean.phone.trim() || '+91 0000000000').slice(0, 30),
    city: (clean.city.trim() || 'Sonbhadra').slice(0, 100),
    serviceAreas: (Array.isArray(clean.serviceAreas) ? clean.serviceAreas.filter(Boolean) : []).slice(
      0,
      30
    ),
    vendorCategory: (clean.vendorCategory.trim() || 'General Services').slice(0, 100),
    linkedCataloguePageIds: (Array.isArray(clean.linkedCataloguePageIds)
      ? clean.linkedCataloguePageIds.filter(Boolean)
      : []
    ).slice(0, 30),
    linkedCatalogueItemIds: (Array.isArray(clean.linkedCatalogueItemIds)
      ? clean.linkedCatalogueItemIds.filter(Boolean)
      : []
    ).slice(0, 100),
    rateCardNotes: (clean.rateCardNotes ?? '').trim().slice(0, 1000),
    defaultRateInr: clampNum(clean.defaultRateInr, 0, 50000000),
    rating: Math.min(5, Math.max(0, Number.isFinite(Number(clean.rating)) ? Number(clean.rating) : 4.8)),
    kycVerified: Boolean(clean.kycVerified),
    blockedDates: (Array.isArray(clean.blockedDates) ? clean.blockedDates.filter(Boolean) : []).slice(
      0,
      365
    ),
    active: Boolean(clean.active),
    createdByUid,
    updatedByUid: clean.updatedByUid,
    createdAtIso: clean.createdAtIso.slice(0, 40),
    updatedAtIso: clean.updatedAtIso.slice(0, 40),
    createdAt: createdAtVal,
    updatedAt: updatedAtVal,
  };

  if (typeof clean.email === 'string' && clean.email.trim().length > 0) {
    payload.email = clean.email.trim().slice(0, 254);
  }
  if (typeof clean.gstin === 'string' && clean.gstin.trim().length > 0) {
    payload.gstin = clean.gstin.trim().slice(0, 30);
  }
  if (typeof clean.payoutSummaryNote === 'string' && clean.payoutSummaryNote.trim().length > 0) {
    payload.payoutSummaryNote = clean.payoutSummaryNote.trim().slice(0, 500);
  }
  return payload;
}

function buildEquipmentCloudPayload(
  clean: EquipmentAssetDoc,
  createdByUid: string,
  createdAtVal: unknown,
  updatedAtVal: unknown,
  includeStorefrontMedia: boolean
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: clean.id,
    name: (clean.name.trim() || 'Equipment Asset').slice(0, 160),
    category: (clean.category.trim() || 'General Equipment').slice(0, 100),
    totalUnitsOwned: clampNum(clean.totalUnitsOwned, 0, 100000),
    unitLabel: (clean.unitLabel.trim() || 'Units').slice(0, 60),
    dailyRentalRateInr: clampNum(clean.dailyRentalRateInr, 0, 5000000),
    active: Boolean(clean.active),
    createdByUid,
    updatedByUid: clean.updatedByUid,
    createdAtIso: clean.createdAtIso.slice(0, 40),
    updatedAtIso: clean.updatedAtIso.slice(0, 40),
    createdAt: createdAtVal,
    updatedAt: updatedAtVal,
  };

  if (
    typeof clean.linkedCatalogueItemId === 'string' &&
    clean.linkedCatalogueItemId.trim().length > 0
  ) {
    payload.linkedCatalogueItemId = clean.linkedCatalogueItemId.trim().slice(0, 128);
  }
  if (typeof clean.notes === 'string' && clean.notes.trim().length > 0) {
    payload.notes = clean.notes.trim().slice(0, 1000);
  }

  if (includeStorefrontMedia) {
    if (Array.isArray(clean.photos) && clean.photos.length > 0) {
      payload.photos = clean.photos.filter(Boolean).slice(0, 12);
    }
    if (typeof clean.youtubeUrl === 'string' && clean.youtubeUrl.trim().length > 0) {
      payload.youtubeUrl = clean.youtubeUrl.trim().slice(0, 500);
    }
    if (typeof clean.howItWorks === 'string' && clean.howItWorks.trim().length > 0) {
      payload.howItWorks = clean.howItWorks.trim().slice(0, 1200);
    }
    if (typeof clean.showOnStorefront === 'boolean') {
      payload.showOnStorefront = clean.showOnStorefront;
    }
  }

  return payload;
}

export function subscribeEquipmentAssets(
  onData: (rows: EquipmentAssetDoc[]) => void
): () => void {
  ensureVendorVenueHooks();
  const initial = getCurrentEquipmentList();
  hydrateEquipmentFromIdbOnce();

  const unsubShared = subscribeSharedChannel<EquipmentAssetDoc[]>(
    'equipmentAssets:all',
    () => {
      void refreshEquipmentAssets(false);
      return () => {};
    },
    onData,
    { initialValue: initial, graceMs: 60_000 }
  );

  return () => {
    unsubShared();
  };
}

/**
 * Customer-facing subscription to active, storefront-visible owned equipment.
 * Matches firestore.rules allow list predicate (active == true && showOnStorefront == true).
 */
export function subscribePublicEquipmentAssets(
  onData: (rows: EquipmentAssetDoc[]) => void
): () => void {
  const cachedInitial = getCurrentEquipmentList().filter(
    (a) => a.active && a.showOnStorefront !== false
  );
  hydrateEquipmentFromIdbOnce();

  const listener = (rows: EquipmentAssetDoc[]) => {
    onData(rows.filter((a) => a.active && a.showOnStorefront !== false));
  };
  equipmentListeners.add(listener);

  const unsubShared = subscribeSharedChannel<EquipmentAssetDoc[]>(
    'equipmentAssets:public',
    (emit) =>
      onSnapshot(
        query(
          collection(db, 'equipmentAssets'),
          where('active', '==', true),
          where('showOnStorefront', '==', true),
          limit(60)
        ),
        (snap) => {
          const cachedNow = getCurrentEquipmentList();
          const rows = mergeCachedEquipmentMedia(
            snap.docs.map((d) => d.data() as EquipmentAssetDoc),
            cachedNow,
            false
          ).filter((a) => a.active && a.showOnStorefront !== false);
          if (!snap.metadata.fromCache || rows.length > 0) {
            emit(rows);
          }
        },
        (err) => logFirestoreError(err, OperationType.LIST, 'equipmentAssets/public')
      ),
    onData,
    { initialValue: cachedInitial }
  );

  return () => {
    equipmentListeners.delete(listener);
    unsubShared();
  };
}

export async function saveVendorProfile(vendor: VendorProfileDoc): Promise<void> {
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const clean: VendorProfileDoc = {
    ...vendor,
    createdByUid: vendor.createdByUid || uid,
    updatedByUid: uid,
    createdAtIso: vendor.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  };
  const current = inMemoryVendorCache ?? readCacheOnly<VendorProfileDoc>(LS_VENDORS);
  const next = sortByNewest([clean, ...current.filter((v) => v.id !== clean.id)]);
  notifyVendorListeners(next, false);

  try {
    const refDoc = doc(db, 'vendors', clean.id);
    const prev = await getDoc(refDoc);
    const createdByUid = prev.exists() ? (prev.data().createdByUid || uid) : uid;
    const createdAtVal = prev.exists() ? (prev.data().createdAt || serverTimestamp()) : serverTimestamp();
    await setDoc(
      refDoc,
      buildVendorCloudPayload(clean, createdByUid, createdAtVal, serverTimestamp())
    );
    broadcastCacheChange('vendors');
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `vendors/${clean.id}`);
  }
}

const ALLOWED_VENUE_TYPES: ReadonlySet<VenueProfileDoc['venueType']> = new Set([
  'Banquet Hall',
  'Wedding Lawn',
  'Resort',
  'Hotel',
  'Farmhouse',
  'Community Hall',
]);

const ALLOWED_CATERING_POLICIES: ReadonlySet<VenueProfileDoc['cateringPolicy']> = new Set([
  'in_house_only',
  'outside_allowed',
  'panel_royalty',
]);

function isPermissionDeniedError(err: unknown): boolean {
  const code = (err as { code?: string })?.code;
  const msg = err instanceof Error ? err.message : String(err);
  return (
    code === 'permission-denied' ||
    msg.includes('permission-denied') ||
    msg.includes('Missing or insufficient permissions')
  );
}

function clampNum(val: number, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function buildVenueCloudPayload(
  clean: VenueProfileDoc,
  createdByUid: string,
  createdAtVal: unknown,
  updatedAtVal: unknown,
  includeBookedRanges: boolean
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: clean.id,
    name: (clean.name.trim() || 'Partner Venue').slice(0, 160),
    venueType: ALLOWED_VENUE_TYPES.has(clean.venueType) ? clean.venueType : 'Banquet Hall',
    city: (clean.city.trim() || 'Sonbhadra').slice(0, 100),
    address: (clean.address.trim() || 'Sonbhadra, UP').slice(0, 400),
    spaces: clean.spaces.slice(0, 30),
    parkingCapacityCars: clampNum(clean.parkingCapacityCars, 0, 20000),
    roomsAvailableCount: clampNum(clean.roomsAvailableCount, 0, 5000),
    cateringPolicy: ALLOWED_CATERING_POLICIES.has(clean.cateringPolicy)
      ? clean.cateringPolicy
      : 'outside_allowed',
    decorPolicy: (clean.decorPolicy ?? '').trim().slice(0, 500),
    photos: (Array.isArray(clean.photos) ? clean.photos.filter(Boolean) : []).slice(0, 20),
    contactManagerName: (clean.contactManagerName.trim() || 'Venue Manager').slice(0, 120),
    contactPhone: (clean.contactPhone.trim() || '+91 0000000000').slice(0, 30),
    published: Boolean(clean.published),
    active: Boolean(clean.active),
    createdByUid,
    updatedByUid: clean.updatedByUid,
    createdAtIso: clean.createdAtIso.slice(0, 40),
    updatedAtIso: clean.updatedAtIso.slice(0, 40),
    createdAt: createdAtVal,
    updatedAt: updatedAtVal,
  };

  if (typeof clean.googleMapsUrl === 'string' && clean.googleMapsUrl.trim().length > 0) {
    payload.googleMapsUrl = clean.googleMapsUrl.trim().slice(0, 1500);
  }
  if (typeof clean.floorplanUrl === 'string' && clean.floorplanUrl.trim().length > 0) {
    payload.floorplanUrl = clean.floorplanUrl.trim().slice(0, 250000);
  }
  if (includeBookedRanges && Array.isArray(clean.bookedRanges) && clean.bookedRanges.length > 0) {
    payload.bookedRanges = clean.bookedRanges.slice(0, 40);
  }

  return payload;
}

export interface SaveVenueResult {
  venue: VenueProfileDoc;
  savedToCloud: boolean;
  strippedBase64ForCloud: boolean;
  usedLegacySchema: boolean;
}

export async function saveVenueProfile(venue: VenueProfileDoc): Promise<SaveVenueResult> {
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const cleanBookedRanges = Array.isArray(venue.bookedRanges)
    ? venue.bookedRanges
        .filter((r) => Boolean(r && r.fromDate))
        .map((r) => ({
          id: r.id || `br_${Date.now().toString(36)}`,
          spaceId: r.spaceId?.trim() || 'all',
          fromDate: r.fromDate,
          toDate: r.toDate && r.toDate >= r.fromDate ? r.toDate : r.fromDate,
          status: r.status || 'booked',
          note: r.note?.trim().slice(0, 120) || '',
        }))
        .slice(0, 40)
    : [];
  const cleanSpaces = Array.isArray(venue.spaces)
    ? venue.spaces.slice(0, 30).map((sp) => {
        const sanitized = {
          ...sp,
          name: sp.name.trim(),
          description: sp.description?.trim().slice(0, 300) || '',
          photos: Array.isArray(sp.photos) ? sp.photos.filter(Boolean).slice(0, 8) : [],
        };
        if (typeof sp.roomsAvailableCount === 'number' && Number.isFinite(sp.roomsAvailableCount)) {
          sanitized.roomsAvailableCount = clampNum(sp.roomsAvailableCount, 0, 5000);
        } else {
          delete sanitized.roomsAvailableCount;
        }
        if (typeof sp.parkingCapacityCars === 'number' && Number.isFinite(sp.parkingCapacityCars)) {
          sanitized.parkingCapacityCars = clampNum(sp.parkingCapacityCars, 0, 20000);
        } else {
          delete sanitized.parkingCapacityCars;
        }
        if (sp.cateringPolicy && ALLOWED_CATERING_POLICIES.has(sp.cateringPolicy)) {
          sanitized.cateringPolicy = sp.cateringPolicy;
        } else {
          delete sanitized.cateringPolicy;
        }
        return sanitized;
      })
    : [];
  const clean: VenueProfileDoc = {
    ...venue,
    spaces: cleanSpaces,
    bookedRanges: cleanBookedRanges,
    createdByUid: venue.createdByUid || uid,
    updatedByUid: uid,
    createdAtIso: venue.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  };

  // Persist COMPLETE venue (including ALL halls & base64 photos) to memory + IndexedDB + compact LS fallback
  const current = getCurrentVenueList();
  const next = sortByNewest([clean, ...current.filter((v) => v.id !== clean.id)]);
  notifyVenueListeners(next, false);

  let savedToCloud = false;
  let strippedBase64ForCloud = false;
  let usedLegacySchema = false;

  try {
    const refDoc = doc(db, 'venues', clean.id);
    const prev = await getDoc(refDoc);
    const createdByUid = prev.exists() ? (prev.data().createdByUid || uid) : uid;
    const createdAtVal = prev.exists() ? (prev.data().createdAt || serverTimestamp()) : serverTimestamp();
    const shouldTryBookedRanges = cleanBookedRanges.length > 0;

    // Guard against Firestore's hard 1MB document limit when venues/halls contain base64 photos
    const fullApproxBytes = JSON.stringify(clean).length;
    const cloudCandidate =
      fullApproxBytes >= 850000 ? stripBase64FromVenue(clean) : clean;
    if (fullApproxBytes >= 850000) {
      strippedBase64ForCloud = true;
    }

    const payload = buildVenueCloudPayload(
      cloudCandidate,
      createdByUid,
      createdAtVal,
      serverTimestamp(),
      shouldTryBookedRanges
    );

    try {
      await setDoc(refDoc, payload);
      savedToCloud = true;
    } catch (writeErr) {
      if (shouldTryBookedRanges && isPermissionDeniedError(writeErr)) {
        // Live deployed rules may not include bookedRanges yet; retry without it so venue & hall edits still save to cloud.
        const fallbackPayload = buildVenueCloudPayload(
          cloudCandidate,
          createdByUid,
          createdAtVal,
          serverTimestamp(),
          false
        );
        await setDoc(refDoc, fallbackPayload);
        savedToCloud = true;
        usedLegacySchema = true;
        console.warn(
          `Saved venue ${clean.id} without bookedRanges because deployed Firestore rules rejected the new field. Booked dates remain cached safely in IndexedDB.`
        );
      } else {
        throw writeErr;
      }
    }
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `venues/${clean.id}`);
  }

  if (savedToCloud) {
    broadcastCacheChange('venues');
  }

  return {
    venue: clean,
    savedToCloud,
    strippedBase64ForCloud,
    usedLegacySchema,
  };
}

export interface SaveEquipmentResult {
  asset: EquipmentAssetDoc;
  savedToCloud: boolean;
  usedLegacySchema: boolean;
}

export async function saveEquipmentAsset(asset: EquipmentAssetDoc): Promise<SaveEquipmentResult> {
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const safeId =
    asset.id && asset.id.trim().length > 0
      ? asset.id.trim()
      : `eq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  const clean: EquipmentAssetDoc = {
    ...asset,
    id: safeId,
    showOnStorefront: asset.showOnStorefront ?? true,
    photos: Array.isArray(asset.photos) ? asset.photos.filter(Boolean).slice(0, 12) : [],
    youtubeUrl: asset.youtubeUrl?.trim() || '',
    howItWorks: asset.howItWorks?.trim() || '',
    createdByUid: asset.createdByUid || uid,
    updatedByUid: uid,
    createdAtIso: asset.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  };

  // Un-mark deleted if re-saved, and track pending in memory + LS until cloud confirms.
  const deletedIds = getDeletedEquipmentIds();
  if (deletedIds.delete(clean.id)) persistDeletedEquipmentIds();

  const pendingIds = getPendingEquipmentIds();
  pendingIds.add(clean.id);
  persistPendingEquipmentIds();

  const current = getCurrentEquipmentList();
  const next = sortEquipmentByNewest(
    current.some((a) => a.id === clean.id)
      ? current.map((a) => (a.id === clean.id ? clean : a))
      : [clean, ...current]
  );
  notifyEquipmentListeners(next, false);

  try {
    const refDoc = doc(db, 'equipmentAssets', clean.id);
    const prev = await getDoc(refDoc);
    const createdByUid = prev.exists() ? (prev.data().createdByUid || uid) : uid;
    const createdAtVal = prev.exists() ? (prev.data().createdAt || serverTimestamp()) : serverTimestamp();
    const payloadWithMedia = buildEquipmentCloudPayload(
      clean,
      createdByUid,
      createdAtVal,
      serverTimestamp(),
      true
    );

    // Avoid Firestore 1MB document limit when photos are base64 data URLs.
    const approxBytes = JSON.stringify({
      ...payloadWithMedia,
      createdAt: null,
      updatedAt: null,
    }).length;
    const canSendMediaToCloud = approxBytes < 850000;

    try {
      await setDoc(
        refDoc,
        canSendMediaToCloud
          ? payloadWithMedia
          : buildEquipmentCloudPayload(clean, createdByUid, createdAtVal, serverTimestamp(), false)
      );
      if (pendingIds.delete(clean.id)) persistPendingEquipmentIds();
      broadcastCacheChange('equipmentAssets');
      return {
        asset: clean,
        savedToCloud: true,
        usedLegacySchema: !canSendMediaToCloud,
      };
    } catch (writeErr) {
      if (canSendMediaToCloud && isPermissionDeniedError(writeErr)) {
        // Live deployed rules may not include photos/youtubeUrl/howItWorks/showOnStorefront yet.
        const legacyPayload = buildEquipmentCloudPayload(
          clean,
          createdByUid,
          createdAtVal,
          serverTimestamp(),
          false
        );
        await setDoc(refDoc, legacyPayload);
        if (pendingIds.delete(clean.id)) persistPendingEquipmentIds();
        broadcastCacheChange('equipmentAssets');
        console.warn(
          `Saved equipmentAsset ${clean.id} using legacy fields because deployed Firestore rules rejected storefront media fields. Photos/video remain saved in IndexedDB.`
        );
        return { asset: clean, savedToCloud: true, usedLegacySchema: true };
      } else {
        throw writeErr;
      }
    }
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `equipmentAssets/${clean.id}`);
    return { asset: clean, savedToCloud: false, usedLegacySchema: false };
  }
}

export async function deleteEquipmentAsset(id: string): Promise<void> {
  const deletedIds = getDeletedEquipmentIds();
  deletedIds.add(id);
  persistDeletedEquipmentIds();

  const pendingIds = getPendingEquipmentIds();
  if (pendingIds.delete(id)) persistPendingEquipmentIds();

  const current = getCurrentEquipmentList();
  notifyEquipmentListeners(
    current.filter((a) => a.id !== id),
    false
  );
  try {
    await deleteDoc(doc(db, 'equipmentAssets', id));
    if (deletedIds.delete(id)) persistDeletedEquipmentIds();
    broadcastCacheChange('equipmentAssets');
  } catch (err) {
    logFirestoreError(err, OperationType.DELETE, `equipmentAssets/${id}`);
  }
}

export async function deleteVendorProfile(id: string): Promise<void> {
  const current = inMemoryVendorCache ?? readCacheOnly<VendorProfileDoc>(LS_VENDORS);
  const next = current.filter((v) => v.id !== id);
  notifyVendorListeners(next, false);
  try {
    await deleteDoc(doc(db, 'vendors', id));
    broadcastCacheChange('vendors');
  } catch (err) {
    logFirestoreError(err, OperationType.DELETE, `vendors/${id}`);
  }
}

export async function seedInitialVendorsAndVenuesToCloud(): Promise<void> {
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const vendors = readOrSeed(LS_VENDORS, () => buildInitialMasterVendors(uid, nowIso));
  const venues = getCurrentVenueList();
  const equipment = readOrSeed(LS_EQUIPMENT, () => buildInitialEquipmentAssets(uid, nowIso));

  try {
    const [vendorSnaps, venueSnaps, eqSnaps] = await Promise.all([
      Promise.all(vendors.map((v) => getDoc(doc(db, 'vendors', v.id)))),
      Promise.all(venues.map((v) => getDoc(doc(db, 'venues', v.id)))),
      Promise.all(equipment.map((e) => getDoc(doc(db, 'equipmentAssets', e.id)))),
    ]);

    const batch = writeBatch(db);

    vendors.forEach((v, idx) => {
      const prev = vendorSnaps[idx];
      const createdByUid = prev.exists() ? (prev.data().createdByUid || uid) : uid;
      const createdAtVal = prev.exists() ? (prev.data().createdAt || serverTimestamp()) : serverTimestamp();
      batch.set(
        doc(db, 'vendors', v.id),
        buildVendorCloudPayload(
          {
            ...v,
            createdByUid,
            updatedByUid: uid,
            createdAtIso: v.createdAtIso || nowIso,
            updatedAtIso: nowIso,
          },
          createdByUid,
          createdAtVal,
          serverTimestamp()
        )
      );
    });

    venues.forEach((v, idx) => {
      const prev = venueSnaps[idx];
      const createdByUid = prev.exists() ? (prev.data().createdByUid || uid) : uid;
      const createdAtVal = prev.exists() ? (prev.data().createdAt || serverTimestamp()) : serverTimestamp();
      batch.set(
        doc(db, 'venues', v.id),
        buildVenueCloudPayload(
          {
            ...v,
            createdByUid,
            updatedByUid: uid,
            createdAtIso: v.createdAtIso || nowIso,
            updatedAtIso: nowIso,
          },
          createdByUid,
          createdAtVal,
          serverTimestamp(),
          false
        )
      );
    });

    equipment.forEach((e, idx) => {
      const prev = eqSnaps[idx];
      const createdByUid = prev.exists() ? (prev.data().createdByUid || uid) : uid;
      const createdAtVal = prev.exists() ? (prev.data().createdAt || serverTimestamp()) : serverTimestamp();
      batch.set(
        doc(db, 'equipmentAssets', e.id),
        buildEquipmentCloudPayload(
          {
            ...e,
            createdByUid,
            updatedByUid: uid,
            createdAtIso: e.createdAtIso || nowIso,
            updatedAtIso: nowIso,
          },
          createdByUid,
          createdAtVal,
          serverTimestamp(),
          false
        )
      );
    });

    await batch.commit();
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, 'vendors_venues_seed');
  }
}

export interface VendorConflictReport {
  hasConflict: boolean;
  reason?: string;
  conflictingProjectTitle?: string;
  conflictingFunctionName?: string;
}

export function checkVendorAvailabilityOnDate(
  vendor: VendorProfileDoc,
  targetDate: string,
  projects: EventProjectDoc[],
  ignoreSelectionId?: string
): VendorConflictReport {
  if (!targetDate) return { hasConflict: false };
  if (vendor.blockedDates?.includes(targetDate)) {
    return {
      hasConflict: true,
      reason: `Vendor marked ${targetDate} as manually blocked/unavailable.`,
    };
  }

  for (const proj of projects) {
    if (proj.status === 'Cancelled') continue;
    const sub = getProjectSubcollectionsSnapshot(proj.id);
    const fnsOnDate: EventFunctionDoc[] = sub.functions.filter((f) => f.date === targetDate);
    if (fnsOnDate.length === 0) continue;

    for (const fn of fnsOnDate) {
      const conflictSel: FunctionServiceSelectionDoc | undefined = sub.serviceSelections.find(
        (s) =>
          s.functionId === fn.id &&
          s.assignedVendorId === vendor.id &&
          s.id !== ignoreSelectionId
      );
      if (conflictSel) {
        return {
          hasConflict: true,
          reason: `Already assigned to "${proj.title}" (${fn.functionName}) on ${targetDate}`,
          conflictingProjectTitle: proj.title,
          conflictingFunctionName: fn.functionName,
        };
      }
    }
  }

  return { hasConflict: false };
}
