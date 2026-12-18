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

export function subscribeVenues(onData: (rows: VenueProfileDoc[]) => void): () => void {
  const initial = readOrSeed(LS_VENUES, () =>
    buildInitialMasterVenues(getUid(), new Date().toISOString())
  );
  onData(initial);

  return onSnapshot(
    query(collection(db, 'venues'), limit(150)),
    (snap) => {
      if (!snap.empty) {
        const rows = snap.docs.map((d) => d.data() as VenueProfileDoc);
        writeCache(LS_VENUES, rows);
        onData(rows);
      }
    },
    (err) => logFirestoreError(err, OperationType.LIST, 'venues')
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

export async function saveVenueProfile(venue: VenueProfileDoc): Promise<void> {
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const clean: VenueProfileDoc = {
    ...venue,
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
    await setDoc(refDoc, {
      ...clean,
      createdByUid: prev.exists() ? (prev.data().createdByUid || uid) : uid,
      createdAt: prev.exists() ? prev.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `venues/${clean.id}`);
  }
}

export async function saveEquipmentAsset(asset: EquipmentAssetDoc): Promise<void> {
  const uid = getUid();
  const nowIso = new Date().toISOString();
  const clean: EquipmentAssetDoc = {
    ...asset,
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
      batch.set(doc(db, 'venues', v.id), {
        ...v,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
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
