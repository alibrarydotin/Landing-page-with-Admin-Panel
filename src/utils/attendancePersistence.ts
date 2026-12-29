import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, FIRESTORE_DATABASE_ID } from '../firebase';
import type {
  AttendanceEmployee,
  EnrollmentPose,
  StoredFaceDescriptorSample,
} from '../types/attendance';

export const STAFF_COLLECTION = 'staff';
export const FACE_PROFILES_COLLECTION = 'faceProfiles';
// Legacy localStorage keys — purged on boot so localStorage never splits from Firestore
const LEGACY_LOCAL_STAFF_KEY = 'oms_attendance_staff_v2';
const LEGACY_LOCAL_FACE_PROFILES_KEY = 'oms_attendance_face_profiles_v2';

export interface LocalFaceSample extends StoredFaceDescriptorSample {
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
  collectionPath: string;
  databaseId: string;
  errorCode?: string;
  errorMessage?: string;
}

// Track in-flight dedup/migration operations to guarantee we NEVER loop writes inside onSnapshot
const dedupInFlightIds = new Set<string>();
const migratedLegacyProfileIds = new Set<string>();
let purgedLegacyLocal = false;

export function clearLegacyLocalAttendanceCache(): void {
  if (purgedLegacyLocal || typeof window === 'undefined') return;
  purgedLegacyLocal = true;
  try {
    localStorage.removeItem(LEGACY_LOCAL_STAFF_KEY);
    localStorage.removeItem(LEGACY_LOCAL_FACE_PROFILES_KEY);
  } catch {
    // Ignore storage access restrictions
  }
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

export function computeCentroid(samples: LocalFaceSample[]): number[] {
  if (!samples.length) return [];
  const valid = samples.filter((s) => Array.isArray(s.descriptor) && s.descriptor.length === 128);
  if (!valid.length) return [];
  const dim = valid[0].descriptor.length;
  const out = new Array<number>(dim).fill(0);
  for (const s of valid) {
    for (let i = 0; i < dim; i++) {
      out[i] += Number(s.descriptor[i] || 0);
    }
  }
  for (let i = 0; i < dim; i++) {
    out[i] = Number((out[i] / valid.length).toFixed(6));
  }
  return out;
}

function sanitizeSamples(raw: unknown): LocalFaceSample[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((s) => {
      const desc = Array.isArray(s.descriptor)
        ? s.descriptor.slice(0, 128).map((v) => Number(Number(v).toFixed(6)))
        : [];
      const poseRaw = typeof s.pose === 'string' ? s.pose : 'FRONT';
      const pose: EnrollmentPose = (['FRONT', 'LEFT', 'RIGHT', 'UP', 'CENTER_CLOSE'] as const).includes(
        poseRaw as EnrollmentPose
      )
        ? (poseRaw as EnrollmentPose)
        : 'FRONT';
      return {
        pose,
        brightness: Number(s.brightness || 0),
        sharpness: Number(s.sharpness || 0),
        descriptor: desc,
      };
    })
    .filter((s) => s.descriptor.length === 128)
    .slice(0, 10);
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

export function normalizeStaffDoc(docId: string, raw: Record<string, unknown>): AttendanceEmployee {
  const samples = sanitizeSamples(raw.faceDescriptors);
  const enrolledFlag =
    Boolean(raw.isFaceEnrolled) || Boolean(raw.faceEnrolled) || samples.length > 0;
  const enrolledCount = Math.max(
    samples.length,
    Number(raw.enrolledCount ?? raw.enrolledSampleCount ?? 0)
  );
  const activeFlag =
    raw.status === 'INACTIVE' ? false : raw.status === 'ACTIVE' ? true : raw.active !== false;
  const consentFlag = Boolean(raw.consentGranted ?? raw.biometricConsentGranted);
  const adminAuthFlag = Boolean(raw.adminFaceAuthorized ?? raw.authorizedForAdminFace);
  const employeeCode = String(raw.employeeCode || raw.staffId || docId).trim().toUpperCase();
  const nowIso = new Date().toISOString();
  const createdAtIso = typeof raw.createdAtIso === 'string' && raw.createdAtIso ? raw.createdAtIso : nowIso;
  const updatedAtIso = typeof raw.updatedAtIso === 'string' && raw.updatedAtIso ? raw.updatedAtIso : createdAtIso;

  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : docId,
    staffId: employeeCode,
    employeeCode,
    linkedStaffId: typeof raw.linkedStaffId === 'string' && raw.linkedStaffId ? raw.linkedStaffId : undefined,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'Staff Member',
    email: typeof raw.email === 'string' && raw.email.trim() ? raw.email.trim() : undefined,
    department:
      typeof raw.department === 'string' && raw.department.trim()
        ? raw.department.trim()
        : 'Parlour Operations',
    designation:
      typeof raw.designation === 'string' && raw.designation.trim()
        ? raw.designation.trim()
        : typeof raw.role === 'string' && raw.role.trim()
          ? raw.role.trim()
          : 'Staff',
    whatsappPhone:
      typeof raw.whatsappPhone === 'string' && raw.whatsappPhone.trim()
        ? raw.whatsappPhone.trim()
        : undefined,
    role:
      typeof raw.role === 'string' && raw.role.trim()
        ? raw.role.trim()
        : typeof raw.designation === 'string' && raw.designation.trim()
          ? raw.designation.trim()
          : 'Staff',
    outletName:
      typeof raw.outletName === 'string' && raw.outletName.trim()
        ? raw.outletName.trim()
        : 'Main Outlet',
    scheduleId:
      typeof raw.scheduleId === 'string' && raw.scheduleId.trim()
        ? raw.scheduleId.trim()
        : 'shift_morning',
    baseMonthlySalary: Number(raw.baseMonthlySalary || 0),
    active: activeFlag,
    status: activeFlag ? 'ACTIVE' : 'INACTIVE',
    faceEnrolled: enrolledFlag,
    isFaceEnrolled: enrolledFlag,
    enrolledSampleCount: enrolledFlag ? enrolledCount : 0,
    enrolledCount: enrolledFlag ? enrolledCount : 0,
    faceDescriptors: samples.length > 0 ? samples : undefined,
    centroid:
      Array.isArray(raw.centroid) && raw.centroid.length === 128
        ? raw.centroid.map((v) => Number(Number(v).toFixed(6)))
        : samples.length > 0
          ? computeCentroid(samples)
          : undefined,
    enrollmentModel:
      typeof raw.enrollmentModel === 'string' && raw.enrollmentModel ? raw.enrollmentModel : undefined,
    faceEnrolledAtIso:
      typeof raw.faceEnrolledAtIso === 'string' && raw.faceEnrolledAtIso
        ? raw.faceEnrolledAtIso
        : undefined,
    faceProfileUpdatedAtIso:
      typeof raw.faceProfileUpdatedAtIso === 'string' && raw.faceProfileUpdatedAtIso
        ? raw.faceProfileUpdatedAtIso
        : undefined,
    biometricConsentId:
      typeof raw.biometricConsentId === 'string' && raw.biometricConsentId
        ? raw.biometricConsentId
        : undefined,
    biometricConsentGranted: consentFlag,
    consentGranted: consentFlag,
    adminFaceAuthorized: adminAuthFlag,
    authorizedForAdminFace: adminAuthFlag,
    alternativeVerificationAllowed: Boolean(raw.alternativeVerificationAllowed),
    createdAtIso,
    updatedAtIso,
  };
}

function rankDuplicateCandidate(a: AttendanceEmployee, b: AttendanceEmployee): number {
  // Higher priority comes first (negative return means a wins)
  const aEnrolled = Boolean(a.isFaceEnrolled || a.faceEnrolled || (a.faceDescriptors?.length || 0) > 0);
  const bEnrolled = Boolean(b.isFaceEnrolled || b.faceEnrolled || (b.faceDescriptors?.length || 0) > 0);
  if (aEnrolled !== bEnrolled) return aEnrolled ? -1 : 1;

  const aCount = Math.max(a.enrolledCount || 0, a.enrolledSampleCount || 0, a.faceDescriptors?.length || 0);
  const bCount = Math.max(b.enrolledCount || 0, b.enrolledSampleCount || 0, b.faceDescriptors?.length || 0);
  if (aCount !== bCount) return bCount - aCount;

  const aTs = Date.parse(a.updatedAtIso || a.createdAtIso || '') || 0;
  const bTs = Date.parse(b.updatedAtIso || b.createdAtIso || '') || 0;
  if (aTs !== bTs) return bTs - aTs;

  const aAuth = Boolean(a.adminFaceAuthorized || a.authorizedForAdminFace);
  const bAuth = Boolean(b.adminFaceAuthorized || b.authorizedForAdminFace);
  if (aAuth !== bAuth) return aAuth ? -1 : 1;

  const aConsent = Boolean(a.consentGranted ?? a.biometricConsentGranted);
  const bConsent = Boolean(b.consentGranted ?? b.biometricConsentGranted);
  if (aConsent !== bConsent) return aConsent ? -1 : 1;

  return a.id.localeCompare(b.id);
}

function buildStaffFirestorePayload(emp: AttendanceEmployee): Record<string, unknown> {
  const employeeCode = (emp.employeeCode || emp.staffId || emp.id).trim().toUpperCase();
  const samples = sanitizeSamples(emp.faceDescriptors);
  const enrolledFlag = Boolean(emp.isFaceEnrolled ?? emp.faceEnrolled) || samples.length > 0;
  const enrolledCount = enrolledFlag
    ? Math.max(samples.length, Number(emp.enrolledCount ?? emp.enrolledSampleCount ?? 0))
    : 0;
  const activeFlag = emp.status === 'INACTIVE' ? false : emp.active !== false;
  const consentFlag = Boolean(emp.consentGranted ?? emp.biometricConsentGranted);
  const adminAuthFlag = Boolean(emp.adminFaceAuthorized ?? emp.authorizedForAdminFace);
  const nowIso = new Date().toISOString();

  return stripUndefined({
    id: emp.id,
    staffId: employeeCode,
    employeeCode,
    linkedStaffId: emp.linkedStaffId,
    name: emp.name.trim(),
    email: emp.email?.trim() || undefined,
    department: emp.department?.trim() || 'Parlour Operations',
    designation: emp.designation?.trim() || emp.role?.trim() || 'Staff',
    whatsappPhone: emp.whatsappPhone?.trim() || undefined,
    role: emp.role?.trim() || emp.designation?.trim() || 'Staff',
    outletName: emp.outletName?.trim() || 'Main Outlet',
    scheduleId: emp.scheduleId?.trim() || 'shift_morning',
    baseMonthlySalary: Number(emp.baseMonthlySalary || 0),
    active: activeFlag,
    status: activeFlag ? 'ACTIVE' : 'INACTIVE',
    biometricConsentId: emp.biometricConsentId,
    biometricConsentGranted: consentFlag,
    consentGranted: consentFlag,
    adminFaceAuthorized: adminAuthFlag,
    authorizedForAdminFace: adminAuthFlag,
    alternativeVerificationAllowed: Boolean(emp.alternativeVerificationAllowed),
    faceEnrolled: enrolledFlag,
    isFaceEnrolled: enrolledFlag,
    enrolledSampleCount: Math.min(10, Math.max(0, enrolledCount)),
    enrolledCount: Math.min(10, Math.max(0, enrolledCount)),
    faceDescriptors: samples.length > 0 ? samples : undefined,
    centroid:
      samples.length > 0
        ? Array.isArray(emp.centroid) && emp.centroid.length === 128
          ? emp.centroid.map((v) => Number(Number(v).toFixed(6)))
          : computeCentroid(samples)
        : undefined,
    enrollmentModel: emp.enrollmentModel,
    faceEnrolledAtIso: emp.faceEnrolledAtIso,
    faceProfileUpdatedAtIso: emp.faceProfileUpdatedAtIso,
    createdAtIso: emp.createdAtIso || nowIso,
    updatedAtIso: emp.updatedAtIso || nowIso,
  });
}

export interface DeduplicationResult {
  deduplicated: AttendanceEmployee[];
  duplicatesRemoved: number;
  winnerUpdates: AttendanceEmployee[];
}

/**
 * Deterministically deduplicates staff records by normalized `staffId`/`employeeCode`
 * or lowercase `email`. Keeps the record with enrolled face -> highest count -> latest updatedAt.
 * Optionally persists merges and deletes duplicate Firestore documents (guarded against loops).
 */
export function deduplicateStaffList(
  rows: AttendanceEmployee[],
  options?: { pruneFirestore?: boolean }
): DeduplicationResult {
  if (rows.length <= 1) {
    return { deduplicated: [...rows], duplicatesRemoved: 0, winnerUpdates: [] };
  }

  // Disjoint-set union so docs matching by employeeCode OR email merge into one group
  const parent = rows.map((_, i) => i);
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  const byCode = new Map<string, number>();
  const byEmail = new Map<string, number>();

  for (let i = 0; i < rows.length; i++) {
    const code = (rows[i].employeeCode || rows[i].staffId || '').trim().toUpperCase();
    const email = (rows[i].email || '').trim().toLowerCase();
    if (code) {
      const prev = byCode.get(code);
      if (prev !== undefined) union(prev, i);
      else byCode.set(code, i);
    }
    if (email) {
      const prev = byEmail.get(email);
      if (prev !== undefined) union(prev, i);
      else byEmail.set(email, i);
    }
  }

  const groups = new Map<number, AttendanceEmployee[]>();
  for (let i = 0; i < rows.length; i++) {
    const root = find(i);
    const list = groups.get(root);
    if (list) list.push(rows[i]);
    else groups.set(root, [rows[i]]);
  }

  const winners: AttendanceEmployee[] = [];
  const winnerUpdates: AttendanceEmployee[] = [];
  const losersToDelete: Array<{ loserId: string; winnerId: string }> = [];

  for (const group of groups.values()) {
    if (group.length === 1) {
      winners.push(group[0]);
      continue;
    }

    const sorted = [...group].sort(rankDuplicateCandidate);
    const winner = { ...sorted[0] };
    let winnerNeedsPatch = false;

    for (let i = 1; i < sorted.length; i++) {
      const loser = sorted[i];
      // Preserve any biometric vectors, consent, or admin auth flags from losing duplicates
      if ((!winner.faceDescriptors || winner.faceDescriptors.length === 0) && loser.faceDescriptors?.length) {
        winner.faceDescriptors = loser.faceDescriptors;
        winner.centroid = loser.centroid || computeCentroid(loser.faceDescriptors);
        winner.faceEnrolled = true;
        winner.isFaceEnrolled = true;
        winner.enrolledSampleCount = Math.max(winner.enrolledSampleCount || 0, loser.faceDescriptors.length);
        winner.enrolledCount = winner.enrolledSampleCount;
        winner.enrollmentModel = winner.enrollmentModel || loser.enrollmentModel;
        winner.faceEnrolledAtIso = winner.faceEnrolledAtIso || loser.faceEnrolledAtIso;
        winnerNeedsPatch = true;
      }
      if (!(winner.adminFaceAuthorized || winner.authorizedForAdminFace) && (loser.adminFaceAuthorized || loser.authorizedForAdminFace)) {
        winner.adminFaceAuthorized = true;
        winner.authorizedForAdminFace = true;
        winnerNeedsPatch = true;
      }
      if (!(winner.consentGranted ?? winner.biometricConsentGranted) && (loser.consentGranted ?? loser.biometricConsentGranted)) {
        winner.consentGranted = true;
        winner.biometricConsentGranted = true;
        winnerNeedsPatch = true;
      }
      if (!winner.email && loser.email) {
        winner.email = loser.email;
        winnerNeedsPatch = true;
      }
      if (!winner.whatsappPhone && loser.whatsappPhone) {
        winner.whatsappPhone = loser.whatsappPhone;
        winnerNeedsPatch = true;
      }

      losersToDelete.push({ loserId: loser.id, winnerId: winner.id });
    }

    winners.push(winner);
    if (winnerNeedsPatch) {
      winner.updatedAtIso = new Date().toISOString();
      winnerUpdates.push(winner);
    }
  }

  winners.sort((a, b) => a.name.localeCompare(b.name));

  if (options?.pruneFirestore && losersToDelete.length > 0) {
    void (async () => {
      for (const w of winnerUpdates) {
        const key = `merge:${w.id}`;
        if (dedupInFlightIds.has(key)) continue;
        dedupInFlightIds.add(key);
        try {
          await setDoc(doc(db, STAFF_COLLECTION, w.id), buildStaffFirestorePayload(w), { merge: true });
        } catch (err) {
          console.warn(`[Attendance Dedup] Failed updating winning staff doc ${w.id}:`, err);
        } finally {
          dedupInFlightIds.delete(key);
        }
      }
      for (const { loserId, winnerId } of losersToDelete) {
        if (loserId === winnerId || dedupInFlightIds.has(loserId)) continue;
        dedupInFlightIds.add(loserId);
        try {
          await deleteDoc(doc(db, STAFF_COLLECTION, loserId));
          await deleteDoc(doc(db, FACE_PROFILES_COLLECTION, loserId)).catch(() => {});
        } catch (err) {
          console.warn(`[Attendance Dedup] Failed deleting duplicate staff doc ${loserId}:`, err);
          dedupInFlightIds.delete(loserId);
        }
      }
    })();
  }

  return {
    deduplicated: winners,
    duplicatesRemoved: losersToDelete.length,
    winnerUpdates,
  };
}

export function extractFaceProfilesFromStaff(
  employees: AttendanceEmployee[]
): Record<string, PersistedFaceProfile> {
  const out: Record<string, PersistedFaceProfile> = {};
  for (const emp of employees) {
    const samples = sanitizeSamples(emp.faceDescriptors);
    if (!samples.length) continue;
    const nowIso = new Date().toISOString();
    out[emp.id] = {
      staffId: emp.id,
      employeeCode: emp.employeeCode,
      modelName: emp.enrollmentModel || '@vladmandic/face-api (ResNet-34 128-D + 68-Landmark)',
      sampleCount: samples.length,
      samples,
      centroid:
        Array.isArray(emp.centroid) && emp.centroid.length === 128
          ? emp.centroid
          : computeCentroid(samples),
      enrolledAtIso: emp.faceEnrolledAtIso || emp.createdAtIso || nowIso,
      updatedAtIso: emp.faceProfileUpdatedAtIso || emp.updatedAtIso || nowIso,
    };
  }
  return out;
}

export async function saveStaffToCloud(emp: AttendanceEmployee): Promise<CloudSaveResult> {
  clearLegacyLocalAttendanceCache();
  const collectionPath = `/${STAFF_COLLECTION}`;
  const docPayload = buildStaffFirestorePayload(emp);

  try {
    await setDoc(doc(db, STAFF_COLLECTION, emp.id), docPayload, { merge: true });
    return {
      ok: true,
      savedToFirestore: true,
      collectionPath,
      databaseId: FIRESTORE_DATABASE_ID,
    };
  } catch (err) {
    const info = formatFirestoreError(err);
    console.error(`[Attendance] Failed writing to ${collectionPath}/${emp.id} (db: ${FIRESTORE_DATABASE_ID}):`, err);
    return {
      ok: false,
      savedToFirestore: false,
      collectionPath,
      databaseId: FIRESTORE_DATABASE_ID,
      errorCode: info.code,
      errorMessage: info.message,
    };
  }
}

export async function updateStaffAdminFaceAuthInCloud(
  staffId: string,
  enabled: boolean
): Promise<CloudSaveResult> {
  const collectionPath = `/${STAFF_COLLECTION}`;
  try {
    await updateDoc(doc(db, STAFF_COLLECTION, staffId), {
      adminFaceAuthorized: enabled,
      authorizedForAdminFace: enabled,
      updatedAtIso: new Date().toISOString(),
    });
    return {
      ok: true,
      savedToFirestore: true,
      collectionPath,
      databaseId: FIRESTORE_DATABASE_ID,
    };
  } catch (err) {
    const info = formatFirestoreError(err);
    console.error(`[Attendance] Failed toggling adminFaceAuthorized on ${collectionPath}/${staffId}:`, err);
    return {
      ok: false,
      savedToFirestore: false,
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
  clearLegacyLocalAttendanceCache();
  const nowIso = new Date().toISOString();
  const sanitized = sanitizeSamples(params.samples);
  const centroid = computeCentroid(sanitized);
  const profile: PersistedFaceProfile = {
    staffId: params.staffId,
    employeeCode: params.employeeCode,
    modelName: params.modelName,
    sampleCount: sanitized.length,
    samples: sanitized,
    centroid,
    enrolledAtIso: params.enrolledAtIso || nowIso,
    updatedAtIso: nowIso,
  };

  // Write 128-D embeddings directly into /staff/{staffId} (single source of truth)
  // AND mirror into /faceProfiles/{staffId} for backward compatibility.
  const staffPatch = stripUndefined({
    id: params.staffId,
    staffId: params.employeeCode.trim().toUpperCase(),
    employeeCode: params.employeeCode.trim().toUpperCase(),
    faceEnrolled: true,
    isFaceEnrolled: true,
    enrolledSampleCount: sanitized.length,
    enrolledCount: sanitized.length,
    faceDescriptors: sanitized,
    centroid,
    enrollmentModel: params.modelName,
    faceEnrolledAtIso: profile.enrolledAtIso,
    faceProfileUpdatedAtIso: nowIso,
    updatedAtIso: nowIso,
  });

  const legacyProfilePayload = {
    staffId: profile.staffId,
    employeeCode: profile.employeeCode,
    modelName: profile.modelName,
    sampleCount: profile.sampleCount,
    samples: sanitized,
    centroid,
    enrolledAtIso: profile.enrolledAtIso,
    updatedAtIso: nowIso,
  };

  try {
    await setDoc(doc(db, STAFF_COLLECTION, params.staffId), staffPatch, { merge: true });
    // Mirror non-blocking to /faceProfiles for any older server route expecting it
    await setDoc(doc(db, FACE_PROFILES_COLLECTION, params.staffId), legacyProfilePayload, { merge: true }).catch(
      (mirrorErr) => {
        console.warn(`[Attendance] Optional mirror write to /${FACE_PROFILES_COLLECTION}/${params.staffId} skipped:`, mirrorErr);
      }
    );
    return {
      profile,
      result: {
        ok: true,
        savedToFirestore: true,
        collectionPath: `/${STAFF_COLLECTION}`,
        databaseId: FIRESTORE_DATABASE_ID,
      },
    };
  } catch (err) {
    const info = formatFirestoreError(err);
    console.error(
      `[Attendance] Failed writing face descriptors to /${STAFF_COLLECTION}/${params.staffId} (db: ${FIRESTORE_DATABASE_ID}):`,
      err
    );
    return {
      profile,
      result: {
        ok: false,
        savedToFirestore: false,
        collectionPath: `/${STAFF_COLLECTION}`,
        databaseId: FIRESTORE_DATABASE_ID,
        errorCode: info.code,
        errorMessage: info.message,
      },
    };
  }
}

export async function deleteFaceProfileFromCloud(staffId: string): Promise<CloudSaveResult> {
  clearLegacyLocalAttendanceCache();
  const nowIso = new Date().toISOString();
  try {
    await setDoc(
      doc(db, STAFF_COLLECTION, staffId),
      {
        faceEnrolled: false,
        isFaceEnrolled: false,
        enrolledSampleCount: 0,
        enrolledCount: 0,
        faceDescriptors: [],
        centroid: [],
        faceProfileUpdatedAtIso: nowIso,
        updatedAtIso: nowIso,
      },
      { merge: true }
    );
    await deleteDoc(doc(db, FACE_PROFILES_COLLECTION, staffId)).catch(() => {});
    return {
      ok: true,
      savedToFirestore: true,
      collectionPath: `/${STAFF_COLLECTION}`,
      databaseId: FIRESTORE_DATABASE_ID,
    };
  } catch (err) {
    const info = formatFirestoreError(err);
    console.error(`[Attendance] Failed deleting face descriptors for ${staffId}:`, err);
    return {
      ok: false,
      savedToFirestore: false,
      collectionPath: `/${STAFF_COLLECTION}`,
      databaseId: FIRESTORE_DATABASE_ID,
      errorCode: info.code,
      errorMessage: info.message,
    };
  }
}

export async function loadAttendanceFromFirestore(): Promise<{
  employees: AttendanceEmployee[];
  faceProfiles: Record<string, PersistedFaceProfile>;
  duplicatesRemoved: number;
  staffError?: { path: string; code: string; message: string };
  faceError?: { path: string; code: string; message: string };
}> {
  clearLegacyLocalAttendanceCache();
  let rawEmployees: AttendanceEmployee[] = [];
  const legacyFaceProfiles: Record<string, PersistedFaceProfile> = {};
  let staffError: { path: string; code: string; message: string } | undefined;
  let faceError: { path: string; code: string; message: string } | undefined;

  const [staffRes, faceRes] = await Promise.allSettled([
    getDocs(collection(db, STAFF_COLLECTION)),
    getDocs(collection(db, FACE_PROFILES_COLLECTION)),
  ]);

  if (staffRes.status === 'fulfilled') {
    rawEmployees = staffRes.value.docs.map((d) =>
      normalizeStaffDoc(d.id, d.data() as Record<string, unknown>)
    );
  } else {
    const info = formatFirestoreError(staffRes.reason);
    staffError = { path: `/${STAFF_COLLECTION}`, code: info.code, message: info.message };
  }

  if (faceRes.status === 'fulfilled') {
    for (const d of faceRes.value.docs) {
      const data = d.data() as Record<string, unknown>;
      const samples = sanitizeSamples(data.samples);
      if (samples.length > 0) {
        const sid = String(data.staffId || d.id);
        legacyFaceProfiles[sid] = {
          staffId: sid,
          employeeCode: String(data.employeeCode || d.id),
          modelName:
            typeof data.modelName === 'string' && data.modelName
              ? data.modelName
              : '@vladmandic/face-api (ResNet-34 128-D + 68-Landmark)',
          sampleCount: Number(data.sampleCount || samples.length),
          samples,
          centroid:
            Array.isArray(data.centroid) && data.centroid.length === 128
              ? (data.centroid as number[])
              : computeCentroid(samples),
          enrolledAtIso:
            typeof data.enrolledAtIso === 'string' && data.enrolledAtIso
              ? data.enrolledAtIso
              : new Date().toISOString(),
          updatedAtIso:
            typeof data.updatedAtIso === 'string' && data.updatedAtIso
              ? data.updatedAtIso
              : new Date().toISOString(),
        };
      }
    }
  } else {
    const info = formatFirestoreError(faceRes.reason);
    faceError = { path: `/${FACE_PROFILES_COLLECTION}`, code: info.code, message: info.message };
  }

  // One-time seamless migration: if any legacy /faceProfiles doc has 128-D samples not yet embedded in /staff, copy them into /staff
  const enrichedEmployees = rawEmployees.map((emp) => {
    const legacy = legacyFaceProfiles[emp.id];
    if ((!emp.faceDescriptors || emp.faceDescriptors.length === 0) && legacy && legacy.samples.length > 0) {
      const migrated: AttendanceEmployee = {
        ...emp,
        faceEnrolled: true,
        isFaceEnrolled: true,
        enrolledSampleCount: legacy.sampleCount || legacy.samples.length,
        enrolledCount: legacy.sampleCount || legacy.samples.length,
        faceDescriptors: legacy.samples,
        centroid: legacy.centroid,
        enrollmentModel: emp.enrollmentModel || legacy.modelName,
        faceEnrolledAtIso: emp.faceEnrolledAtIso || legacy.enrolledAtIso,
        faceProfileUpdatedAtIso: legacy.updatedAtIso,
      };
      if (!migratedLegacyProfileIds.has(emp.id)) {
        migratedLegacyProfileIds.add(emp.id);
        void setDoc(doc(db, STAFF_COLLECTION, emp.id), buildStaffFirestorePayload(migrated), { merge: true }).catch(
          (err) => {
            migratedLegacyProfileIds.delete(emp.id);
            console.warn(`[Attendance Migration] Could not embed faceDescriptors into /staff/${emp.id}:`, err);
          }
        );
      }
      return migrated;
    }
    return emp;
  });

  const { deduplicated, duplicatesRemoved } = deduplicateStaffList(enrichedEmployees, {
    pruneFirestore: true,
  });

  const embeddedProfiles = extractFaceProfilesFromStaff(deduplicated);
  const mergedProfiles: Record<string, PersistedFaceProfile> = {
    ...legacyFaceProfiles,
    ...embeddedProfiles,
  };

  return {
    employees: deduplicated,
    faceProfiles: mergedProfiles,
    duplicatesRemoved,
    staffError,
    faceError,
  };
}

/**
 * Real-time Firestore-only listener on `/staff` (database `ai-studio-landingpagewitha-ad46b1e5-6c81-4dde-b71f-200c52b0e35b`).
 * Automatically deduplicates duplicates and never mixes localStorage state.
 */
export function subscribeAttendanceStaffRealtime(
  onData: (employees: AttendanceEmployee[], meta: { duplicatesRemoved: number }) => void,
  onError: (info: { path: string; code: string; message: string }) => void,
  options?: { pruneDuplicates?: boolean }
): Unsubscribe {
  clearLegacyLocalAttendanceCache();
  return onSnapshot(
    collection(db, STAFF_COLLECTION),
    (snapshot) => {
      const rows = snapshot.docs.map((d) =>
        normalizeStaffDoc(d.id, d.data() as Record<string, unknown>)
      );
      const { deduplicated, duplicatesRemoved } = deduplicateStaffList(rows, {
        pruneFirestore: options?.pruneDuplicates !== false,
      });
      onData(deduplicated, { duplicatesRemoved });
    },
    (err) => {
      const info = formatFirestoreError(err);
      onError({ path: `/${STAFF_COLLECTION}`, code: info.code, message: info.message });
    }
  );
}
