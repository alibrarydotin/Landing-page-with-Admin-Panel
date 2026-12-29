import {
  collection,
  doc,
  limit,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import {
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
  updateDoc,
} from '../utils/trackedFirestore';
import {
  auth,
  db,
  logFirestoreError,
  OperationType,
} from '../firebase';
import {
  ExhibitionEntryMode,
  ExhibitionPassDoc,
  ExhibitionPassEntryLog,
} from '../types/oms';

export const EXHIBITION_PASSES_COLLECTION = 'exhibitionPasses';
export const LS_MY_EXHIBITION_PASS_IDS = 'oms_my_exhibition_pass_ids_v1';
export const VERIFIED_FLAG_DURATION_MS = 24 * 60 * 60 * 1000;

const PASS_ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomInt(maxExclusive: number): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0] % maxExclusive;
  }
  return Math.floor(Math.random() * maxExclusive);
}

export function generateExhibitionPassId(): string {
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += PASS_ID_ALPHABET[randomInt(PASS_ID_ALPHABET.length)];
  }
  return `OMS-EXH-${code}`;
}

export function generateUnique6DigitOtp(existingActiveOtps: Set<string>): string {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const value = 100000 + randomInt(900000);
    const otp = String(value);
    if (!existingActiveOtps.has(otp)) {
      return otp;
    }
  }
  // Extremely unlikely fallback combining timestamp tail + random
  const fallback = String(100000 + ((Date.now() % 899999) ^ randomInt(899999)) % 900000);
  return fallback;
}

export function normalizePhone10(phone: string): string {
  return (phone || '').replace(/[^\d]/g, '').slice(-10);
}

export function isPassVerifiedFlagActive(
  pass: Pick<ExhibitionPassDoc, 'verifiedFlagActive' | 'verifiedExpiresAt'> | null | undefined,
  nowMs = Date.now()
): boolean {
  if (!pass || !pass.verifiedFlagActive) return false;
  if (typeof pass.verifiedExpiresAt !== 'number' || !Number.isFinite(pass.verifiedExpiresAt)) {
    return false;
  }
  return pass.verifiedExpiresAt > nowMs;
}

export function format24hCountdown(
  expiresAtMs: number | undefined,
  nowMs = Date.now()
): { expired: boolean; label: string } {
  if (typeof expiresAtMs !== 'number' || !Number.isFinite(expiresAtMs)) {
    return { expired: true, label: 'Expired' };
  }
  const diff = expiresAtMs - nowMs;
  if (diff <= 0) {
    return { expired: true, label: 'Expired' };
  }
  const totalSec = Math.floor(diff / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return {
    expired: false,
    label: `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`,
  };
}

export function readStoredMyPassIds(): string[] {
  try {
    const raw = localStorage.getItem(LS_MY_EXHIBITION_PASS_IDS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string' && /^OMS-EXH-[A-Z0-9]{6}$/.test(x))
      : [];
  } catch {
    return [];
  }
}

export function rememberMyPassId(passId: string): void {
  try {
    const clean = passId.trim().toUpperCase();
    if (!/^OMS-EXH-[A-Z0-9]{6}$/.test(clean)) return;
    const prev = readStoredMyPassIds().filter((id) => id !== clean);
    const next = [clean, ...prev].slice(0, 30);
    localStorage.setItem(LS_MY_EXHIBITION_PASS_IDS, JSON.stringify(next));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('oms:exhibition-pass-saved', { detail: clean }));
    }
  } catch {
    // Ignore storage issues gracefully
  }
}

export function extractPassIdFromScanText(raw: string): string | null {
  const text = (raw || '').trim().toUpperCase();
  const match = text.match(/OMS-EXH-[A-Z0-9]{6}/);
  return match ? match[0] : null;
}

export function encodeExhibitionQrPayload(pass: Pick<ExhibitionPassDoc, 'passId' | 'fullName' | 'guestCount'>): string {
  return JSON.stringify({
    type: 'OMS_EXHIBITION_PASS',
    passId: pass.passId,
    name: pass.fullName,
    guests: pass.guestCount,
  });
}

function mapDocToPass(id: string, data: Record<string, unknown>): ExhibitionPassDoc {
  const entriesRaw = Array.isArray(data.entries) ? data.entries : [];
  const entries: ExhibitionPassEntryLog[] = entriesRaw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      scannedAt: String(item.scannedAt || ''),
      verifiedBy: String(item.verifiedBy || 'Admin Gate Desk'),
      outlet: String(item.outlet || 'Renukoot Flagship'),
    }));

  return {
    passId: String(data.passId || id),
    editionTitle: String(data.editionTitle || 'The Grand Artisanal Food Exhibition'),
    venueName: String(data.venueName || 'Renukoot'),
    eventDate: String(data.eventDate || ''),
    eventTiming: String(data.eventTiming || ''),
    userId: typeof data.userId === 'string' && data.userId ? data.userId : undefined,
    fullName: String(data.fullName || ''),
    phone: String(data.phone || ''),
    phoneNormalized: String(data.phoneNormalized || ''),
    email: typeof data.email === 'string' && data.email ? data.email : undefined,
    city: String(data.city || 'Renukoot'),
    guestCount: Math.max(1, Number(data.guestCount) || 1),
    visitorType: String(data.visitorType || 'VIP Visitor'),
    preferredSlot: String(data.preferredSlot || '06:00 PM – 08:00 PM'),
    entryMode: data.entryMode === 'paid' ? 'paid' : 'free',
    ticketPriceInr: Math.max(0, Number(data.ticketPriceInr) || 0),
    paymentConfirmed: Boolean(data.paymentConfirmed),
    paymentReference:
      typeof data.paymentReference === 'string' && data.paymentReference
        ? data.paymentReference
        : undefined,
    notes: typeof data.notes === 'string' && data.notes ? data.notes : undefined,
    scanStatus:
      data.scanStatus === 'otp_requested' || data.scanStatus === 'verified'
        ? data.scanStatus
        : 'registered',
    activeOtp:
      typeof data.activeOtp === 'string' && data.activeOtp ? data.activeOtp : undefined,
    otpGeneratedAtMs:
      typeof data.otpGeneratedAtMs === 'number' ? data.otpGeneratedAtMs : undefined,
    entries,
    verifiedFlagActive: Boolean(data.verifiedFlagActive),
    verifiedExpiresAt:
      typeof data.verifiedExpiresAt === 'number' ? data.verifiedExpiresAt : undefined,
    createdAtIso: String(data.createdAtIso || new Date().toISOString()),
    updatedAtIso: String(data.updatedAtIso || new Date().toISOString()),
  };
}

export interface CreateExhibitionPassInput {
  editionTitle: string;
  venueName: string;
  eventDate: string;
  eventTiming: string;
  fullName: string;
  phone: string;
  email?: string;
  city: string;
  guestCount: number;
  visitorType: string;
  preferredSlot: string;
  entryMode: ExhibitionEntryMode;
  ticketPriceInr: number;
  paymentConfirmed: boolean;
  paymentReference?: string;
  notes?: string;
}

export async function createExhibitionPass(
  input: CreateExhibitionPassInput
): Promise<ExhibitionPassDoc> {
  const passId = generateExhibitionPassId();
  const nowIso = new Date().toISOString();
  const uid = auth.currentUser?.uid;
  const passDoc: ExhibitionPassDoc = {
    passId,
    editionTitle: input.editionTitle.trim() || 'The Grand Artisanal Food Exhibition',
    venueName: input.venueName.trim() || 'Renukoot',
    eventDate: input.eventDate.trim(),
    eventTiming: input.eventTiming.trim(),
    ...(uid ? { userId: uid } : {}),
    fullName: input.fullName.trim(),
    phone: input.phone.trim(),
    phoneNormalized: normalizePhone10(input.phone),
    ...(input.email?.trim() ? { email: input.email.trim() } : {}),
    city: input.city.trim() || 'Renukoot',
    guestCount: Math.max(1, Math.min(20, Math.round(input.guestCount) || 1)),
    visitorType: input.visitorType.trim() || 'VIP Visitor',
    preferredSlot: input.preferredSlot.trim() || '06:00 PM – 08:00 PM',
    entryMode: input.entryMode,
    ticketPriceInr: input.entryMode === 'paid' ? Math.max(0, Number(input.ticketPriceInr) || 0) : 0,
    paymentConfirmed: input.entryMode === 'free' ? true : Boolean(input.paymentConfirmed),
    ...(input.paymentReference?.trim() ? { paymentReference: input.paymentReference.trim() } : {}),
    ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
    scanStatus: 'registered',
    entries: [],
    verifiedFlagActive: false,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  try {
    const ref = doc(db, EXHIBITION_PASSES_COLLECTION, passId);
    await setDoc(ref, {
      ...passDoc,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    rememberMyPassId(passId);
    return passDoc;
  } catch (error) {
    logFirestoreError(error, OperationType.CREATE, `${EXHIBITION_PASSES_COLLECTION}/${passId}`);
    // Save local pass ID so user sees their generated QR immediately even if rules pending publish
    rememberMyPassId(passId);
    throw error;
  }
}

export async function fetchExhibitionPassById(
  rawPassId: string
): Promise<ExhibitionPassDoc | null> {
  const passId = extractPassIdFromScanText(rawPassId) || rawPassId.trim().toUpperCase();
  if (!/^OMS-EXH-[A-Z0-9]{6}$/.test(passId)) return null;
  try {
    const ref = doc(db, EXHIBITION_PASSES_COLLECTION, passId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    return mapDocToPass(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    logFirestoreError(error, OperationType.GET, `${EXHIBITION_PASSES_COLLECTION}/${passId}`);
    throw error;
  }
}

export function subscribeUserExhibitionPasses(
  opts: { uid?: string | null; passIds?: string[] },
  onChange: (passes: ExhibitionPassDoc[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const byId = new Map<string, ExhibitionPassDoc>();
  const unsubs: Array<() => void> = [];

  const emit = () => {
    const list = Array.from(byId.values()).sort((a, b) =>
      b.createdAtIso.localeCompare(a.createdAtIso)
    );
    onChange(list);
  };

  const uid = opts.uid?.trim() || '';
  if (uid) {
    const q = query(
      collection(db, EXHIBITION_PASSES_COLLECTION),
      where('userId', '==', uid),
      limit(50)
    );
    unsubs.push(
      onSnapshot(
        q,
        (snap) => {
          const seenFromQuery = new Set<string>();
          snap.forEach((docSnap) => {
            seenFromQuery.add(docSnap.id);
            byId.set(docSnap.id, mapDocToPass(docSnap.id, docSnap.data() as Record<string, unknown>));
          });
          emit();
        },
        (err) => {
          logFirestoreError(err, OperationType.LIST, EXHIBITION_PASSES_COLLECTION);
          onError?.(err);
        }
      )
    );
  }

  const uniquePassIds = Array.from(
    new Set((opts.passIds || []).map((id) => id.trim().toUpperCase()))
  )
    .filter((id) => /^OMS-EXH-[A-Z0-9]{6}$/.test(id))
    .slice(0, 20);

  for (const passId of uniquePassIds) {
    const ref = doc(db, EXHIBITION_PASSES_COLLECTION, passId);
    unsubs.push(
      onSnapshot(
        ref,
        (snap) => {
          if (snap.exists()) {
            byId.set(snap.id, mapDocToPass(snap.id, snap.data() as Record<string, unknown>));
          } else {
            byId.delete(passId);
          }
          emit();
        },
        (err) => {
          logFirestoreError(err, OperationType.GET, `${EXHIBITION_PASSES_COLLECTION}/${passId}`);
        }
      )
    );
  }

  if (unsubs.length === 0) {
    onChange([]);
  }

  return () => {
    for (const u of unsubs) u();
  };
}

export function subscribeAllExhibitionPasses(
  onChange: (passes: ExhibitionPassDoc[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, EXHIBITION_PASSES_COLLECTION), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const list: ExhibitionPassDoc[] = [];
      snap.forEach((docSnap) => {
        list.push(mapDocToPass(docSnap.id, docSnap.data() as Record<string, unknown>));
      });
      list.sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
      onChange(list);
    },
    (err) => {
      logFirestoreError(err, OperationType.LIST, EXHIBITION_PASSES_COLLECTION);
      onError?.(err);
    }
  );
}

export async function requestPassOtpAtGate(rawPassId: string): Promise<{
  pass: ExhibitionPassDoc;
  otpSent: true;
}> {
  const passId = extractPassIdFromScanText(rawPassId) || rawPassId.trim().toUpperCase();
  if (!/^OMS-EXH-[A-Z0-9]{6}$/.test(passId)) {
    throw new Error('Invalid Pass ID format. Expected OMS-EXH-XXXXXX.');
  }

  const ref = doc(db, EXHIBITION_PASSES_COLLECTION, passId);
  const existingSnap = await getDoc(ref);
  if (!existingSnap.exists()) {
    throw new Error(`No exhibition pass found for ${passId}.`);
  }

  // Collect all currently active OTPs so no two active passes share an OTP
  const activeOtpSet = new Set<string>();
  try {
    const activeQuery = query(
      collection(db, EXHIBITION_PASSES_COLLECTION),
      where('scanStatus', '==', 'otp_requested'),
      limit(100)
    );
    const activeSnap = await getDocs(activeQuery);
    activeSnap.forEach((d) => {
      const otp = d.data()?.activeOtp;
      if (typeof otp === 'string' && otp.length === 6) {
        activeOtpSet.add(otp);
      }
    });
  } catch {
    // Still generate a strong random 6-digit OTP even if list check fails
  }

  const uniqueOtp = generateUnique6DigitOtp(activeOtpSet);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  try {
    await updateDoc(ref, {
      scanStatus: 'otp_requested',
      activeOtp: uniqueOtp,
      otpGeneratedAtMs: nowMs,
      otpGeneratedAt: serverTimestamp(),
      updatedAtIso: nowIso,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    logFirestoreError(error, OperationType.UPDATE, `${EXHIBITION_PASSES_COLLECTION}/${passId}`);
    throw error;
  }

  const updated = mapDocToPass(passId, {
    ...(existingSnap.data() as Record<string, unknown>),
    scanStatus: 'otp_requested',
    activeOtp: uniqueOtp,
    otpGeneratedAtMs: nowMs,
    updatedAtIso: nowIso,
  });
  return { pass: updated, otpSent: true };
}

export async function verifyPassOtpAtGate(params: {
  passId: string;
  enteredOtp: string;
  verifiedBy: string;
  outlet: string;
}): Promise<ExhibitionPassDoc> {
  const passId = extractPassIdFromScanText(params.passId) || params.passId.trim().toUpperCase();
  const cleanOtp = params.enteredOtp.replace(/[^\d]/g, '').slice(0, 6);
  if (cleanOtp.length !== 6) {
    throw new Error('Enter the 6-digit numeric OTP displayed on the visitor phone.');
  }

  const ref = doc(db, EXHIBITION_PASSES_COLLECTION, passId);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    throw new Error(`Pass ${passId} not found.`);
  }
  const current = mapDocToPass(snap.id, snap.data() as Record<string, unknown>);
  if (current.scanStatus !== 'otp_requested' || !current.activeOtp) {
    throw new Error('No active OTP request for this pass. Scan the QR code first to generate OTP.');
  }
  if (current.activeOtp !== cleanOtp) {
    throw new Error('Incorrect 6-digit OTP. Ask the visitor to check the live code below their QR.');
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const verifiedExpiresAt = nowMs + VERIFIED_FLAG_DURATION_MS;
  const newEntry: ExhibitionPassEntryLog = {
    scannedAt: nowIso,
    verifiedBy: params.verifiedBy.trim() || 'Admin Gate Desk',
    outlet: params.outlet.trim() || 'Renukoot Flagship',
  };
  const nextEntries = [...current.entries, newEntry];

  try {
    await updateDoc(ref, {
      scanStatus: 'verified',
      activeOtp: '',
      entries: nextEntries,
      verifiedFlagActive: true,
      verifiedExpiresAt,
      updatedAtIso: nowIso,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    logFirestoreError(error, OperationType.UPDATE, `${EXHIBITION_PASSES_COLLECTION}/${passId}`);
    throw error;
  }

  return {
    ...current,
    scanStatus: 'verified',
    activeOtp: undefined,
    entries: nextEntries,
    verifiedFlagActive: true,
    verifiedExpiresAt,
    updatedAtIso: nowIso,
  };
}

export async function resetPassOtpRequest(passId: string): Promise<void> {
  const cleanId = extractPassIdFromScanText(passId) || passId.trim().toUpperCase();
  const ref = doc(db, EXHIBITION_PASSES_COLLECTION, cleanId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const current = mapDocToPass(snap.id, snap.data() as Record<string, unknown>);
  await updateDoc(ref, {
    scanStatus: current.entries.length > 0 ? 'verified' : 'registered',
    activeOtp: '',
    updatedAtIso: new Date().toISOString(),
    updatedAt: serverTimestamp(),
  });
}
