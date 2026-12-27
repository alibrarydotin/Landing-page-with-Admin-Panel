import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, FIRESTORE_DATABASE_ID } from '../firebase';
import type { AttendanceEmployee, EnrollmentPose } from '../types/attendance';

export const STAFF_COLLECTION = 'staff';
export const FACE_PROFILES_COLLECTION = 'faceProfiles';
export const LOCAL_STAFF_KEY = 'oms_attendance_staff_v2';
export const LOCAL_FACE_PROFILES_KEY = 'oms_attendance_face_profiles_v2';

export interface LocalFaceSample {
  pose: EnrollmentPose;
  descriptor: number[];
  brightness: number;
  sharpness: number;
}

export interface PersistedFaceProfile {
  staffId: string;
  employeeCode: string;
  modelName: string;
  sampleCount: number;
  samples: LocalFaceSample[];
  centroid: number[];
  enrolledAtIso: string;
  updatedAtIso: string;
}

export interface CloudSaveResult {
  ok: boolean;
  savedToFirestore: boolean;
  savedToLocal: boolean;
  collectionPath: string;
  databaseId: string;
  errorCode?: string;
  errorMessage?: string;
}

function formatFirestoreError(err: unknown): { code: string; message: string } {
  const errObj = err as { code?: string; message?: string };
  const code = typeof errObj?.code === 'string' && errObj.code ? errObj.code : 'unknown';
  const message =
    err instanceof Error
      ? err.message
      : typeof errObj?.message === 'string'
        ? errObj.message
        : String(err);
  return { code, message };
}

function computeCentroid(samples: LocalFaceSample[]): number[] {
  if (!samples.length) return [];
  const dim = samples[0].descriptor.length;
  const out = new Array<number>(dim).fill(0);
  for (const s of samples) {
    for (let i = 0; i < dim; i++) {
      out[i] += s.descriptor[i] || 0;
    }
  }
  for (let i = 0; i < dim; i++) {
    out[i] = Number((out[i] / samples.length).toFixed(6));
  }
  return out;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

export function readLocalEmployees(): AttendanceEmployee[] {
  try {
    const raw = localStorage.getItem(LOCAL_STAFF_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is AttendanceEmployee =>
        Boolean(item && typeof item === 'object' && typeof item.id === 'string' && item.id)
    );
  } catch {
    return [];
  }
}

export function writeLocalEmployees(employees: AttendanceEmployee[]): void {
  try {
    const map = new Map<string, AttendanceEmployee>();
    for (const emp of employees) {
      if (emp?.id) map.set(emp.id, emp);
    }
    localStorage.setItem(LOCAL_STAFF_KEY, JSON.stringify(Array.from(map.values())));
  } catch {
    // Ignore storage quota errors
  }
}

export function upsertLocalEmployee(emp: AttendanceEmployee): AttendanceEmployee[] {
  const existing = readLocalEmployees();
  const map = new Map<string, AttendanceEmployee>();
  for (const item of existing) {
    if (item?.id) map.set(item.id, item);
  }
  map.set(emp.id, emp);
  const next = Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  writeLocalEmployees(next);
  return next;
}

export function readLocalFaceProfiles(): Record<string, PersistedFaceProfile> {
  try {
    const raw = localStorage.getItem(LOCAL_FACE_PROFILES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, PersistedFaceProfile>;
  } catch {
    return {};
  }
}

export function writeLocalFaceProfiles(profiles: Record<string, PersistedFaceProfile>): void {
  try {
    localStorage.setItem(LOCAL_FACE_PROFILES_KEY, JSON.stringify(profiles));
  } catch {
    // Ignore storage quota errors
  }
}

export function upsertLocalFaceProfile(profile: PersistedFaceProfile): void {
  const existing = readLocalFaceProfiles();
  existing[profile.staffId] = profile;
  writeLocalFaceProfiles(existing);
}

export function removeLocalFaceProfile(staffId: string): void {
  const existing = readLocalFaceProfiles();
  if (existing[staffId]) {
    delete existing[staffId];
    writeLocalFaceProfiles(existing);
  }
}

export function mergeEmployeesNonDestructive(
  serverEmployees: AttendanceEmployee[],
  firestoreEmployees: AttendanceEmployee[],
  localEmployees: AttendanceEmployee[],
  faceProfiles: Record<string, PersistedFaceProfile>
): AttendanceEmployee[] {
  const byId = new Map<string, AttendanceEmployee>();

  const pickNewer = (candidate: AttendanceEmployee) => {
    if (!candidate || !candidate.id) return;
    const prev = byId.get(candidate.id);
    if (!prev) {
      byId.set(candidate.id, { ...candidate });
      return;
    }
    const prevTs = Date.parse(prev.updatedAtIso || prev.createdAtIso || '') || 0;
    const candTs = Date.parse(candidate.updatedAtIso || candidate.createdAtIso || '') || 0;
    const base = candTs >= prevTs ? { ...prev, ...candidate } : { ...candidate, ...prev };
    // Never lose a confirmed enrollment status if a valid face profile exists locally/in Firestore
    if (prev.faceEnrolled || candidate.faceEnrolled) {
      const sampleCount = Math.max(prev.enrolledSampleCount || 0, candidate.enrolledSampleCount || 0);
      if (candTs === prevTs || (candidate.faceEnrolled && !prev.faceEnrolled && candTs >= prevTs)) {
        base.faceEnrolled = true;
        base.enrolledSampleCount = sampleCount;
      } else if (prev.faceEnrolled && !candidate.faceEnrolled && prevTs >= candTs) {
        base.faceEnrolled = true;
        base.enrolledSampleCount = sampleCount;
      }
    }
    byId.set(candidate.id, base);
  };

  for (const e of localEmployees) pickNewer(e);
  for (const e of firestoreEmployees) pickNewer(e);
  for (const e of serverEmployees) pickNewer(e);

  // If a persisted face profile exists for an employee whose metadata was reset on a cold Vercel start, restore the badge & sample count.
  for (const [id, emp] of byId.entries()) {
    const prof = faceProfiles[id];
    if (prof && prof.samples?.length > 0 && !emp.faceEnrolled) {
      emp.faceEnrolled = true;
      emp.enrolledSampleCount = prof.sampleCount || prof.samples.length;
      emp.enrollmentModel = prof.modelName;
      emp.faceEnrolledAtIso = emp.faceEnrolledAtIso || prof.enrolledAtIso;
      emp.faceProfileUpdatedAtIso = prof.updatedAtIso;
    }
  }

  return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name));
}

export async function saveStaffToCloud(emp: AttendanceEmployee): Promise<CloudSaveResult> {
  upsertLocalEmployee(emp);
  const collectionPath = `/${STAFF_COLLECTION}`;
  const docPayload = stripUndefined({
    id: emp.id,
    employeeCode: emp.employeeCode,
    linkedStaffId: emp.linkedStaffId,
    name: emp.name,
    email: emp.email,
    department: emp.department || 'Parlour Operations',
    designation: emp.designation || emp.role || 'Staff',
    whatsappPhone: emp.whatsappPhone,
    role: emp.role || emp.designation || 'Staff',
    outletName: emp.outletName || 'Main Outlet',
    scheduleId: emp.scheduleId || 'shift_morning',
    baseMonthlySalary: Number(emp.baseMonthlySalary || 0),
    active: Boolean(emp.active),
    biometricConsentId: emp.biometricConsentId,
    biometricConsentGranted: Boolean(emp.biometricConsentGranted),
    alternativeVerificationAllowed: Boolean(emp.alternativeVerificationAllowed),
    faceEnrolled: Boolean(emp.faceEnrolled),
    enrolledSampleCount: Number(emp.enrolledSampleCount || 0),
    enrollmentModel: emp.enrollmentModel,
    faceEnrolledAtIso: emp.faceEnrolledAtIso,
    faceProfileUpdatedAtIso: emp.faceProfileUpdatedAtIso,
    createdAtIso: emp.createdAtIso || new Date().toISOString(),
    updatedAtIso: emp.updatedAtIso || new Date().toISOString(),
  });

  try {
    await setDoc(doc(db, STAFF_COLLECTION, emp.id), docPayload, { merge: true });
    return {
      ok: true,
      savedToFirestore: true,
      savedToLocal: true,
      collectionPath,
      databaseId: FIRESTORE_DATABASE_ID,
    };
  } catch (err) {
    const info = formatFirestoreError(err);
    console.error(`[Attendance] Failed writing to ${collectionPath}/${emp.id} (db: ${FIRESTORE_DATABASE_ID}):`, err);
    return {
      ok: false,
      savedToFirestore: false,
      savedToLocal: true,
      collectionPath,
      databaseId: FIRESTORE_DATABASE_ID,
      errorCode: info.code,
      errorMessage: info.message,
    };
  }
}

export async function saveFaceProfileToCloud(params: {
  staffId: string;
  employeeCode: string;
  modelName: string;
  samples: LocalFaceSample[];
  enrolledAtIso?: string;
}): Promise<{ result: CloudSaveResult; profile: PersistedFaceProfile }> {
  const nowIso = new Date().toISOString();
  const profile: PersistedFaceProfile = {
    staffId: params.staffId,
    employeeCode: params.employeeCode,
    modelName: params.modelName,
    sampleCount: params.samples.length,
    samples: params.samples,
    centroid: computeCentroid(params.samples),
    enrolledAtIso: params.enrolledAtIso || nowIso,
    updatedAtIso: nowIso,
  };

  upsertLocalFaceProfile(profile);
  const collectionPath = `/${FACE_PROFILES_COLLECTION}`;

  // Store descriptors cleanly as nested maps/arrays (Firestore forbids nested arrays directly inside arrays)
  const firestorePayload = {
    staffId: profile.staffId,
    employeeCode: profile.employeeCode,
    modelName: profile.modelName,
    sampleCount: profile.sampleCount,
    samples: profile.samples.map((s) => ({
      pose: s.pose,
      brightness: Number(s.brightness || 0),
      sharpness: Number(s.sharpness || 0),
      descriptor: s.descriptor.map((v) => Number(Number(v).toFixed(6))),
    })),
    centroid: profile.centroid,
    enrolledAtIso: profile.enrolledAtIso,
    updatedAtIso: profile.updatedAtIso,
  };

  try {
    await setDoc(doc(db, FACE_PROFILES_COLLECTION, params.staffId), firestorePayload, { merge: true });
    return {
      profile,
      result: {
        ok: true,
        savedToFirestore: true,
        savedToLocal: true,
        collectionPath,
        databaseId: FIRESTORE_DATABASE_ID,
      },
    };
  } catch (err) {
    const info = formatFirestoreError(err);
    console.error(
      `[Attendance] Failed writing to ${collectionPath}/${params.staffId} (db: ${FIRESTORE_DATABASE_ID}):`,
      err
    );
    return {
      profile,
      result: {
        ok: false,
        savedToFirestore: false,
        savedToLocal: true,
        collectionPath,
        databaseId: FIRESTORE_DATABASE_ID,
        errorCode: info.code,
        errorMessage: info.message,
      },
    };
  }
}

export async function deleteFaceProfileFromCloud(staffId: string): Promise<CloudSaveResult> {
  removeLocalFaceProfile(staffId);
  const collectionPath = `/${FACE_PROFILES_COLLECTION}`;
  try {
    await deleteDoc(doc(db, FACE_PROFILES_COLLECTION, staffId));
    return {
      ok: true,
      savedToFirestore: true,
      savedToLocal: true,
      collectionPath,
      databaseId: FIRESTORE_DATABASE_ID,
    };
  } catch (err) {
    const info = formatFirestoreError(err);
    console.error(`[Attendance] Failed deleting ${collectionPath}/${staffId}:`, err);
    return {
      ok: false,
      savedToFirestore: false,
      savedToLocal: true,
      collectionPath,
      databaseId: FIRESTORE_DATABASE_ID,
      errorCode: info.code,
      errorMessage: info.message,
    };
  }
}

export async function loadAttendanceFromFirestore(): Promise<{
  employees: AttendanceEmployee[];
  faceProfiles: Record<string, PersistedFaceProfile>;
  staffError?: { path: string; code: string; message: string };
  faceError?: { path: string; code: string; message: string };
}> {
  const employees: AttendanceEmployee[] = [];
  const faceProfiles: Record<string, PersistedFaceProfile> = {};
  let staffError: { path: string; code: string; message: string } | undefined;
  let faceError: { path: string; code: string; message: string } | undefined;

  const [staffRes, faceRes] = await Promise.allSettled([
    getDocs(collection(db, STAFF_COLLECTION)),
    getDocs(collection(db, FACE_PROFILES_COLLECTION)),
  ]);

  if (staffRes.status === 'fulfilled') {
    for (const d of staffRes.value.docs) {
      const data = d.data() as Partial<AttendanceEmployee>;
      employees.push({
        id: data.id || d.id,
        employeeCode: data.employeeCode || d.id,
        linkedStaffId: data.linkedStaffId,
        name: data.name || 'Staff Member',
        email: data.email,
        department: data.department || 'Parlour Operations',
        designation: data.designation || data.role || 'Staff',
        whatsappPhone: data.whatsappPhone,
        role: data.role || data.designation || 'Staff',
        outletName: data.outletName || 'Main Outlet',
        scheduleId: data.scheduleId || 'shift_morning',
        baseMonthlySalary: Number(data.baseMonthlySalary || 0),
        active: data.active !== false,
        faceEnrolled: Boolean(data.faceEnrolled),
        enrolledSampleCount: Number(data.enrolledSampleCount || 0),
        enrollmentModel: data.enrollmentModel,
        faceEnrolledAtIso: data.faceEnrolledAtIso,
        faceProfileUpdatedAtIso: data.faceProfileUpdatedAtIso,
        biometricConsentId: data.biometricConsentId,
        biometricConsentGranted: Boolean(data.biometricConsentGranted),
        alternativeVerificationAllowed: Boolean(data.alternativeVerificationAllowed),
        createdAtIso: data.createdAtIso || new Date().toISOString(),
        updatedAtIso: data.updatedAtIso || new Date().toISOString(),
      });
    }
  } else {
    const info = formatFirestoreError(staffRes.reason);
    staffError = { path: `/${STAFF_COLLECTION}`, code: info.code, message: info.message };
  }

  if (faceRes.status === 'fulfilled') {
    for (const d of faceRes.value.docs) {
      const data = d.data() as Partial<PersistedFaceProfile>;
      if (Array.isArray(data.samples) && data.samples.length > 0) {
        faceProfiles[data.staffId || d.id] = {
          staffId: data.staffId || d.id,
          employeeCode: data.employeeCode || d.id,
          modelName: data.modelName || '@vladmandic/face-api (ResNet-34 128-D + 68-Landmark)',
          sampleCount: Number(data.sampleCount || data.samples.length),
          samples: data.samples as LocalFaceSample[],
          centroid: Array.isArray(data.centroid) ? (data.centroid as number[]) : computeCentroid(data.samples as LocalFaceSample[]),
          enrolledAtIso: data.enrolledAtIso || new Date().toISOString(),
          updatedAtIso: data.updatedAtIso || new Date().toISOString(),
        };
      }
    }
  } else {
    const info = formatFirestoreError(faceRes.reason);
    faceError = { path: `/${FACE_PROFILES_COLLECTION}`, code: info.code, message: info.message };
  }

  return { employees, faceProfiles, staffError, faceError };
}

export function subscribeStaffNonDestructive(
  onData: (employees: AttendanceEmployee[]) => void,
  onError: (info: { path: string; code: string; message: string }) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, STAFF_COLLECTION),
    (snapshot) => {
      // Never wipe out existing state if Firestore emits an empty snapshot
      if (snapshot.empty) return;
      const rows: AttendanceEmployee[] = snapshot.docs.map((d) => {
        const data = d.data() as Partial<AttendanceEmployee>;
        return {
          id: data.id || d.id,
          employeeCode: data.employeeCode || d.id,
          linkedStaffId: data.linkedStaffId,
          name: data.name || 'Staff Member',
          email: data.email,
          department: data.department || 'Parlour Operations',
          designation: data.designation || data.role || 'Staff',
          whatsappPhone: data.whatsappPhone,
          role: data.role || data.designation || 'Staff',
          outletName: data.outletName || 'Main Outlet',
          scheduleId: data.scheduleId || 'shift_morning',
          baseMonthlySalary: Number(data.baseMonthlySalary || 0),
          active: data.active !== false,
          faceEnrolled: Boolean(data.faceEnrolled),
          enrolledSampleCount: Number(data.enrolledSampleCount || 0),
          enrollmentModel: data.enrollmentModel,
          faceEnrolledAtIso: data.faceEnrolledAtIso,
          faceProfileUpdatedAtIso: data.faceProfileUpdatedAtIso,
          biometricConsentId: data.biometricConsentId,
          biometricConsentGranted: Boolean(data.biometricConsentGranted),
          alternativeVerificationAllowed: Boolean(data.alternativeVerificationAllowed),
          createdAtIso: data.createdAtIso || new Date().toISOString(),
          updatedAtIso: data.updatedAtIso || new Date().toISOString(),
        };
      });
      onData(rows);
    },
    (err) => {
      const info = formatFirestoreError(err);
      onError({ path: `/${STAFF_COLLECTION}`, code: info.code, message: info.message });
    }
  );
}
