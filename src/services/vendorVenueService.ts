import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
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

const LS_VENDORS = 'oms_master_vendors_v1';
const LS_VENUES = 'oms_master_venues_v1';
const LS_EQUIPMENT = 'oms_master_equipment_v1';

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

export function subscribeVendors(onData: (rows: VendorProfileDoc[]) => void): () => void {
  const initial = readOrSeed(LS_VENDORS, () =>
    buildInitialMasterVendors(getUid(), new Date().toISOString())
  );
  onData(initial);

  return onSnapshot(
    query(collection(db, 'vendors'), limit(200)),
    (snap) => {
      if (!snap.empty) {
        const rows = snap.docs.map((d) => d.data() as VendorProfileDoc);
        writeCache(LS_VENDORS, rows);
        onData(rows);
      }
    },
    (err) => logFirestoreError(err, OperationType.LIST, 'vendors')
  );
}

function mergeCachedBookedRanges(
  cloudRows: VenueProfileDoc[],
  cachedRows: VenueProfileDoc[]
): VenueProfileDoc[] {
  if (cachedRows.length === 0) return cloudRows;
  const cachedById = new Map(cachedRows.map((v) => [v.id, v]));
  return cloudRows.map((row) => {
    if (Array.isArray(row.bookedRanges)) return row;
    const prev = cachedById.get(row.id);
    if (prev && Array.isArray(prev.bookedRanges) && prev.bookedRanges.length > 0) {
      return { ...row, bookedRanges: prev.bookedRanges };
    }
    return row;
  });
}

export function subscribeVenues(onData: (rows: VenueProfileDoc[]) => void): () => void {
  const initial = readOrSeed(LS_VENUES, () =>
    buildInitialMasterVenues(getUid(), new Date().toISOString())
  );
  onData(initial);

  return onSnapshot(
    query(collection(db, 'venues'), limit(150)),
    (snap) => {
      if (!snap.empty) {
        const cachedNow = readOrSeed<VenueProfileDoc>(LS_VENUES, () => []);
        const rows = mergeCachedBookedRanges(
          snap.docs.map((d) => d.data() as VenueProfileDoc),
          cachedNow
        );
        writeCache(LS_VENUES, rows);
        onData(rows);
      }
    },
    (err) => logFirestoreError(err, OperationType.LIST, 'venues')
  );
}

/**
 * Customer-facing subscription to published, active venues & banquet halls.
 * Matches firestore.rules allow list predicate (published == true && active == true).
 */
export function subscribePublicVenues(onData: (rows: VenueProfileDoc[]) => void): () => void {
  const cached = readOrSeed(LS_VENUES, () =>
    buildInitialMasterVenues(getUid(), new Date().toISOString())
  ).filter((v) => v.published && v.active);
  onData(cached);

  return onSnapshot(
    query(
      collection(db, 'venues'),
      where('published', '==', true),
      where('active', '==', true),
      limit(40)
    ),
    (snap) => {
      const cachedNow = readOrSeed<VenueProfileDoc>(LS_VENUES, () => []);
      const rows = mergeCachedBookedRanges(
        snap.docs.map((d) => d.data() as VenueProfileDoc),
        cachedNow
      );
      if (rows.length > 0) {
        writeCache(LS_VENUES, rows);
        onData(rows);
      } else if (!snap.metadata.fromCache) {
        onData([]);
      }
    },
    (err) => logFirestoreError(err, OperationType.LIST, 'venues/public')
  );
}

export function subscribeEquipmentAssets(
  onData: (rows: EquipmentAssetDoc[]) => void
): () => void {
  const initial = readOrSeed(LS_EQUIPMENT, () =>
    buildInitialEquipmentAssets(getUid(), new Date().toISOString())
  );
  onData(initial);

  return onSnapshot(
    query(collection(db, 'equipmentAssets'), limit(200)),
    (snap) => {
      if (!snap.empty) {
        const rows = snap.docs.map((d) => d.data() as EquipmentAssetDoc);
        writeCache(LS_EQUIPMENT, rows);
        onData(rows);
      }
    },
    (err) => logFirestoreError(err, OperationType.LIST, 'equipmentAssets')
  );
}

/**
 * Customer-facing subscription to active, storefront-visible owned equipment.
 * Matches firestore.rules allow list predicate (active == true && showOnStorefront == true).
 */
export function subscribePublicEquipmentAssets(
  onData: (rows: EquipmentAssetDoc[]) => void
): () => void {
  const cached = readOrSeed(LS_EQUIPMENT, () =>
    buildInitialEquipmentAssets(getUid(), new Date().toISOString())
  ).filter((a) => a.active && a.showOnStorefront !== false);
  onData(cached);

  return onSnapshot(
    query(
      collection(db, 'equipmentAssets'),
      where('active', '==', true),
      where('showOnStorefront', '==', true),
      limit(60)
    ),
    (snap) => {
      const rows = snap.docs.map((d) => d.data() as EquipmentAssetDoc);
      if (rows.length > 0) {
        onData(rows);
      } else if (!snap.metadata.fromCache) {
        onData([]);
      }
    },
    (err) => logFirestoreError(err, OperationType.LIST, 'equipmentAssets/public')
  );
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
  const current = readOrSeed<VendorProfileDoc>(LS_VENDORS, () => []);
  const next = current.some((v) => v.id === clean.id)
    ? current.map((v) => (v.id === clean.id ? clean : v))
    : [clean, ...current];
  writeCache(LS_VENDORS, next);

  try {
    const refDoc = doc(db, 'vendors', clean.id);
    const prev = await getDoc(refDoc);
    await setDoc(refDoc, {
      ...clean,
      createdByUid: prev.exists() ? (prev.data().createdByUid || uid) : uid,
      createdAt: prev.exists() ? prev.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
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

export async function saveVenueProfile(venue: VenueProfileDoc): Promise<void> {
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
        .sort((a, b) => a.fromDate.localeCompare(b.fromDate))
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
  const current = readOrSeed<VenueProfileDoc>(LS_VENUES, () => []);
  const next = current.some((v) => v.id === clean.id)
    ? current.map((v) => (v.id === clean.id ? clean : v))
    : [clean, ...current];
  writeCache(LS_VENUES, next);

  try {
    const refDoc = doc(db, 'venues', clean.id);
    const prev = await getDoc(refDoc);
    const createdByUid = prev.exists() ? (prev.data().createdByUid || uid) : uid;
    const createdAtVal = prev.exists() ? (prev.data().createdAt || serverTimestamp()) : serverTimestamp();
    const shouldTryBookedRanges = cleanBookedRanges.length > 0;
    const payload = buildVenueCloudPayload(
      clean,
      createdByUid,
      createdAtVal,
      serverTimestamp(),
      shouldTryBookedRanges
    );

    try {
      await setDoc(refDoc, payload);
    } catch (writeErr) {
      if (shouldTryBookedRanges && isPermissionDeniedError(writeErr)) {
        // Live deployed rules may not include bookedRanges yet; retry without it so venue & hall edits still save.
        const fallbackPayload = buildVenueCloudPayload(
          clean,
          createdByUid,
          createdAtVal,
          serverTimestamp(),
          false
        );
        await setDoc(refDoc, fallbackPayload);
        console.warn(
          `Saved venue ${clean.id} without bookedRanges because deployed Firestore rules rejected the new field. Booked dates remain cached locally until rules are deployed.`
        );
      } else {
        throw writeErr;
      }
    }
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `venues/${clean.id}`);
  }
}

export async function saveEquipmentAsset(asset: EquipmentAssetDoc): Promise<void> {
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const clean: EquipmentAssetDoc = {
    ...asset,
    showOnStorefront: asset.showOnStorefront ?? true,
    photos: Array.isArray(asset.photos) ? asset.photos.slice(0, 12) : [],
    youtubeUrl: asset.youtubeUrl?.trim() || '',
    howItWorks: asset.howItWorks?.trim() || '',
    createdByUid: asset.createdByUid || uid,
    updatedByUid: uid,
    createdAtIso: asset.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  };
  const current = readOrSeed<EquipmentAssetDoc>(LS_EQUIPMENT, () => []);
  const next = current.some((a) => a.id === clean.id)
    ? current.map((a) => (a.id === clean.id ? clean : a))
    : [clean, ...current];
  writeCache(LS_EQUIPMENT, next);

  try {
    const refDoc = doc(db, 'equipmentAssets', clean.id);
    const prev = await getDoc(refDoc);
    await setDoc(refDoc, {
      ...clean,
      createdByUid: prev.exists() ? (prev.data().createdByUid || uid) : uid,
      createdAt: prev.exists() ? prev.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `equipmentAssets/${clean.id}`);
  }
}

export async function deleteEquipmentAsset(id: string): Promise<void> {
  const current = readOrSeed<EquipmentAssetDoc>(LS_EQUIPMENT, () => []);
  writeCache(
    LS_EQUIPMENT,
    current.filter((a) => a.id !== id)
  );
  try {
    await deleteDoc(doc(db, 'equipmentAssets', id));
  } catch (err) {
    logFirestoreError(err, OperationType.DELETE, `equipmentAssets/${id}`);
  }
}

export async function deleteVendorProfile(id: string): Promise<void> {
  const current = readOrSeed<VendorProfileDoc>(LS_VENDORS, () => []);
  writeCache(
    LS_VENDORS,
    current.filter((v) => v.id !== id)
  );
  try {
    await deleteDoc(doc(db, 'vendors', id));
  } catch (err) {
    logFirestoreError(err, OperationType.DELETE, `vendors/${id}`);
  }
}

export async function seedInitialVendorsAndVenuesToCloud(): Promise<void> {
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const vendors = readOrSeed(LS_VENDORS, () => buildInitialMasterVendors(uid, nowIso));
  const venues = readOrSeed(LS_VENUES, () => buildInitialMasterVenues(uid, nowIso));
  const equipment = readOrSeed(LS_EQUIPMENT, () => buildInitialEquipmentAssets(uid, nowIso));

  try {
    const batch = writeBatch(db);
    vendors.forEach((v) =>
      batch.set(doc(db, 'vendors', v.id), {
        ...v,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    venues.forEach((v) =>
      batch.set(
        doc(db, 'venues', v.id),
        buildVenueCloudPayload(
          {
            ...v,
            createdByUid: v.createdByUid || uid,
            updatedByUid: uid,
            createdAtIso: v.createdAtIso || nowIso,
            updatedAtIso: nowIso,
          },
          v.createdByUid || uid,
          serverTimestamp(),
          serverTimestamp(),
          false
        )
      )
    );
    equipment.forEach((e) =>
      batch.set(doc(db, 'equipmentAssets', e.id), {
        ...e,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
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
