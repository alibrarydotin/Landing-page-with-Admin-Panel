import QRCode from 'qrcode';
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
  ExhibitionRegistration,
  FoodExhibitionConfig,
} from '../types/oms';

export const EXHIBITION_PASSES_COLLECTION = 'exhibitionPasses';
export const LS_MY_EXHIBITION_PASS_IDS = 'oms_my_exhibition_pass_ids_v1';
export const LS_MY_EXHIBITION_PASS_CACHE = 'oms_my_exhibition_pass_cache_v1';
export const LS_DELETED_MY_PASS_IDS = 'oms_deleted_my_exhibition_pass_ids_v1';
export const VERIFIED_FLAG_DURATION_MS = 24 * 60 * 60 * 1000;
export const GATE_OTP_TTL_MS = 18 * 1000;
export const LS_EXPIRED_GATE_OTP_KEYS = 'oms_expired_gate_otp_keys_v1';

export function resolvePassOtpExpiresAt(
  pass: Pick<ExhibitionPassDoc, 'otpExpiresAt' | 'otpGeneratedAtMs'> | null | undefined
): number | null {
  if (!pass) return null;
  if (typeof pass.otpExpiresAt === 'number' && Number.isFinite(pass.otpExpiresAt) && pass.otpExpiresAt > 0) {
    return pass.otpExpiresAt;
  }
  if (
    typeof pass.otpGeneratedAtMs === 'number' &&
    Number.isFinite(pass.otpGeneratedAtMs) &&
    pass.otpGeneratedAtMs > 0
  ) {
    return pass.otpGeneratedAtMs + GATE_OTP_TTL_MS;
  }
  return null;
}

export function isPassOtpActive(
  pass:
    | Pick<
        ExhibitionPassDoc,
        'scanStatus' | 'activeOtp' | 'gateOtp' | 'otpExpiresAt' | 'otpGeneratedAtMs' | 'gateVerificationStatus'
      >
    | null
    | undefined,
  nowMs = Date.now()
): boolean {
  if (!pass) return false;
  const code = pass.activeOtp || pass.gateOtp;
  if (pass.scanStatus !== 'otp_requested' || !code) return false;
  if (pass.gateVerificationStatus === 'expired' || pass.gateVerificationStatus === 'cancelled') {
    return false;
  }
  const expiresAt = resolvePassOtpExpiresAt(pass);
  if (expiresAt === null) return false;
  return nowMs < expiresAt;
}

export function getPassOtpRemainingMs(
  pass:
    | Pick<ExhibitionPassDoc, 'otpExpiresAt' | 'otpGeneratedAtMs'>
    | null
    | undefined,
  nowMs = Date.now()
): number {
  const expiresAt = resolvePassOtpExpiresAt(pass);
  if (expiresAt === null) return 0;
  return Math.max(0, Math.min(GATE_OTP_TTL_MS, expiresAt - nowMs));
}

export function getPassOtpRemainingSeconds(
  pass:
    | Pick<ExhibitionPassDoc, 'otpExpiresAt' | 'otpGeneratedAtMs'>
    | null
    | undefined,
  nowMs = Date.now()
): number {
  const ms = getPassOtpRemainingMs(pass, nowMs);
  if (ms <= 0) return 0;
  return Math.max(1, Math.ceil(ms / 1000));
}

export function readExpiredOtpKeys(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(LS_EXPIRED_GATE_OTP_KEYS);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((item): item is string => typeof item === 'string' && item.length > 0));
  } catch {
    return new Set();
  }
}

export function markOtpKeyExpired(key: string): void {
  if (typeof window === 'undefined' || !key) return;
  try {
    const next = readExpiredOtpKeys();
    next.add(key);
    // Keep only the most recent 100 expired keys to stay tiny in localStorage
    const compact = Array.from(next).slice(-100);
    window.localStorage.setItem(LS_EXPIRED_GATE_OTP_KEYS, JSON.stringify(compact));
  } catch {
    // Ignore storage errors silently
  }
}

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

export function normalizePhone10(phone?: string | null): string {
  return (phone || '').replace(/[^\d]/g, '').replace(/^0+/, '').slice(-10);
}

export function isPassStatusConfirmed(status?: string | null): boolean {
  const normalized = String(status || '').trim().toLowerCase().replace(/\s+/g, '_');
  return normalized === 'confirmed';
}

export function isPassStatusCheckedIn(status?: string | null): boolean {
  const normalized = String(status || '').trim().toLowerCase().replace(/\s+/g, '_');
  return normalized === 'checked_in';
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
      ? parsed.filter(
          (x): x is string =>
            typeof x === 'string' && /^(OMS-EXH-[A-Z0-9]{6}|EXH-[A-Z0-9]+)$/.test(x)
        )
      : [];
  } catch {
    return [];
  }
}

export function rememberMyPassId(passId: string): void {
  try {
    const clean = passId.trim().toUpperCase();
    if (!/^(OMS-EXH-[A-Z0-9]{6}|EXH-[A-Z0-9]+)$/.test(clean)) return;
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

export function readCachedMyPasses(): ExhibitionPassDoc[] {
  try {
    const raw = localStorage.getItem(LS_MY_EXHIBITION_PASS_CACHE);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ExhibitionPassDoc[]) : [];
  } catch {
    return [];
  }
}

export function cacheMyPassLocally(pass: ExhibitionPassDoc): void {
  try {
    const prev = readCachedMyPasses().filter((p) => p.passId !== pass.passId);
    const next = [pass, ...prev].slice(0, 20);
    localStorage.setItem(LS_MY_EXHIBITION_PASS_CACHE, JSON.stringify(next));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('oms:exhibition-pass-saved', { detail: pass.passId }));
    }
  } catch {
    // Ignore storage quota issues gracefully
  }
}

export function readDeletedMyPassIds(): Set<string> {
  try {
    const raw = localStorage.getItem(LS_DELETED_MY_PASS_IDS);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(
      Array.isArray(parsed) ? parsed.map((x) => String(x || '').trim().toUpperCase()).filter(Boolean) : []
    );
  } catch {
    return new Set();
  }
}

function forgetMyPassLocally(passIds: string[]): void {
  const toRemove = new Set(passIds.map((x) => x.trim().toUpperCase()).filter(Boolean));
  if (toRemove.size === 0) return;
  try {
    const nextIds = readStoredMyPassIds().filter((id) => !toRemove.has(id.toUpperCase()));
    localStorage.setItem(LS_MY_EXHIBITION_PASS_IDS, JSON.stringify(nextIds));

    const nextCache = readCachedMyPasses().filter(
      (p) =>
        !toRemove.has((p.passId || '').toUpperCase()) &&
        !(p.registrationId && toRemove.has(p.registrationId.toUpperCase()))
    );
    localStorage.setItem(LS_MY_EXHIBITION_PASS_CACHE, JSON.stringify(nextCache));

    const nextDeleted = readDeletedMyPassIds();
    toRemove.forEach((id) => nextDeleted.add(id));
    localStorage.setItem(LS_DELETED_MY_PASS_IDS, JSON.stringify(Array.from(nextDeleted).slice(-100)));

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('oms:exhibition-pass-saved'));
    }
  } catch {
    // Ignore storage quota issues gracefully
  }
}

export function extractPassIdFromScanText(raw: string): string | null {
  let candidate = (raw || '').trim();
  if (!candidate) return null;
  try {
    const parsed = JSON.parse(candidate) as {
      passId?: unknown;
      id?: unknown;
      passCode?: unknown;
      code?: unknown;
    };
    const jsonId = parsed?.passId ?? parsed?.id ?? parsed?.passCode ?? parsed?.code;
    if (typeof jsonId === 'string' && jsonId.trim()) {
      candidate = jsonId.trim();
    }
  } catch {
    // Plain text QR or manual input
  }
  const upper = candidate.toUpperCase();
  const omsMatch = upper.match(/OMS-EXH-[A-Z0-9]{6}/);
  if (omsMatch) return omsMatch[0];
  const exhMatch = upper.match(/EXH-[A-Z0-9]+/);
  if (exhMatch) return exhMatch[0];
  return upper;
}

function extractRawTrimmedId(raw: string): string {
  let candidate = (raw || '').trim();
  if (!candidate) return '';
  try {
    const parsed = JSON.parse(candidate) as {
      passId?: unknown;
      id?: unknown;
      passCode?: unknown;
      code?: unknown;
    };
    const jsonId = parsed?.passId ?? parsed?.id ?? parsed?.passCode ?? parsed?.code;
    if (typeof jsonId === 'string' && jsonId.trim()) {
      candidate = jsonId.trim();
    }
  } catch {
    // Plain text input
  }
  return candidate;
}

export function encodeExhibitionQrPayload(
  pass: Pick<ExhibitionPassDoc, 'passId' | 'fullName' | 'phone' | 'guestCount'>
): string {
  return JSON.stringify({
    passId: pass.passId,
    name: pass.fullName,
    phone: pass.phone,
    guests: pass.guestCount,
    type: 'OMS_EXHIBITION_PASS',
  });
}

export async function generateExhibitionQrDataUrl(
  pass: Pick<ExhibitionPassDoc, 'passId' | 'fullName' | 'phone' | 'guestCount'>
): Promise<string> {
  try {
    return await QRCode.toDataURL(encodeExhibitionQrPayload(pass), {
      width: 260,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#261105',
        light: '#FFFDF9',
      },
    });
  } catch {
    return '';
  }
}

function toIsoTimestampString(val: unknown): string | undefined {
  if (!val) return undefined;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    return trimmed || undefined;
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    return new Date(val).toISOString();
  }
  if (typeof val === 'object') {
    const maybeTs = val as { toDate?: () => Date; seconds?: number };
    if (typeof maybeTs.toDate === 'function') {
      try {
        return maybeTs.toDate().toISOString();
      } catch {
        return undefined;
      }
    }
    if (typeof maybeTs.seconds === 'number' && Number.isFinite(maybeTs.seconds)) {
      return new Date(maybeTs.seconds * 1000).toISOString();
    }
  }
  return undefined;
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

  const entryHistoryRaw = Array.isArray(data.entryHistory) ? data.entryHistory : [];
  const entryHistory = entryHistoryRaw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      timestamp: String(item.timestamp || item.scannedAt || ''),
      verifiedBy: String(item.verifiedBy || 'Admin Gate Desk'),
    }));

  const normalizedScanStatus: ExhibitionPassDoc['scanStatus'] =
    data.scanStatus === 'otp_requested' || data.scanStatus === 'verified'
      ? data.scanStatus
      : 'registered';
  const rawOtp =
    typeof data.activeOtp === 'string' && data.activeOtp
      ? data.activeOtp
      : typeof data.gateOtp === 'string' && data.gateOtp
        ? data.gateOtp
        : null;
  const otpGeneratedAtMs =
    typeof data.otpGeneratedAtMs === 'number' && Number.isFinite(data.otpGeneratedAtMs)
      ? data.otpGeneratedAtMs
      : undefined;
  const otpExpiresAt =
    typeof data.otpExpiresAt === 'number' && Number.isFinite(data.otpExpiresAt)
      ? data.otpExpiresAt
      : otpGeneratedAtMs
        ? otpGeneratedAtMs + GATE_OTP_TTL_MS
        : null;
  const gateVerificationStatus =
    data.gateVerificationStatus === 'requested' ||
    data.gateVerificationStatus === 'verified' ||
    data.gateVerificationStatus === 'expired' ||
    data.gateVerificationStatus === 'cancelled'
      ? data.gateVerificationStatus
      : undefined;

  return {
    passId: String(data.passId || id).trim().toUpperCase(),
    editionTitle: String(data.editionTitle || 'The Grand Artisanal Food Exhibition'),
    venueName: String(data.venueName || 'Renukoot'),
    eventDate: String(data.eventDate || ''),
    eventTiming: String(data.eventTiming || ''),
    userId: typeof data.userId === 'string' && data.userId ? data.userId : undefined,
    uid: typeof data.uid === 'string' && data.uid ? data.uid : undefined,
    registrationId:
      typeof data.registrationId === 'string' && data.registrationId
        ? data.registrationId
        : undefined,
    status:
      typeof data.status === 'string' && data.status
        ? (data.status as ExhibitionPassDoc['status'])
        : undefined,
    confirmedAt:
      toIsoTimestampString(data.confirmedAtIso) ||
      toIsoTimestampString(data.confirmedAt),
    qrDataUrl:
      typeof data.qrDataUrl === 'string' && data.qrDataUrl ? data.qrDataUrl : undefined,
    fullName: String(data.fullName || ''),
    phone: String(data.phone || ''),
    phoneNormalized: String(data.phoneNormalized || normalizePhone10(String(data.phone || ''))),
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
    scanStatus: normalizedScanStatus,
    activeOtp:
      normalizedScanStatus === 'otp_requested' && gateVerificationStatus !== 'expired'
        ? rawOtp
        : null,
    gateOtp:
      normalizedScanStatus === 'otp_requested' && gateVerificationStatus !== 'expired'
        ? rawOtp
        : null,
    otpGeneratedAtMs,
    otpExpiresAt,
    gateVerificationStatus,
    entries,
    entryHistory,
    verifiedFlagActive: Boolean(data.verifiedFlagActive),
    verifiedExpiresAt:
      typeof data.verifiedExpiresAt === 'number' ? data.verifiedExpiresAt : undefined,
    checkedInAt: toIsoTimestampString(data.checkedInAt),
    createdAtIso:
      toIsoTimestampString(data.createdAtIso) ||
      toIsoTimestampString(data.createdAt) ||
      toIsoTimestampString(data.updatedAtIso) ||
      toIsoTimestampString(data.updatedAt) ||
      new Date(0).toISOString(),
    updatedAtIso:
      toIsoTimestampString(data.updatedAtIso) ||
      toIsoTimestampString(data.updatedAt) ||
      toIsoTimestampString(data.createdAtIso) ||
      toIsoTimestampString(data.createdAt) ||
      new Date(0).toISOString(),
  };
}

function mapRegistrationToPassDoc(
  reg: ExhibitionRegistration,
  config?: Partial<FoodExhibitionConfig> | null
): ExhibitionPassDoc {
  const regAny = reg as ExhibitionRegistration & {
    passId?: string;
    scanStatus?: ExhibitionPassDoc['scanStatus'];
    activeOtp?: string | null;
    gateOtp?: string | null;
    otpGeneratedAtMs?: number;
    otpExpiresAt?: number | null;
    gateVerificationStatus?: ExhibitionPassDoc['gateVerificationStatus'];
    entries?: ExhibitionPassEntryLog[];
    verifiedFlagActive?: boolean;
    verifiedExpiresAt?: number;
  };
  const passId = (reg.linkedPassId || regAny.passId || reg.id).trim().toUpperCase();
  const checkedIn = isPassStatusCheckedIn(reg.status);
  const confirmed = isPassStatusConfirmed(reg.status);
  const scanStatus: ExhibitionPassDoc['scanStatus'] = checkedIn
    ? 'verified'
    : regAny.scanStatus === 'otp_requested' || regAny.scanStatus === 'verified'
      ? regAny.scanStatus
      : 'registered';
  const rawOtp =
    typeof regAny.activeOtp === 'string' && regAny.activeOtp
      ? regAny.activeOtp
      : typeof regAny.gateOtp === 'string' && regAny.gateOtp
        ? regAny.gateOtp
        : null;
  const otpGeneratedAtMs =
    typeof regAny.otpGeneratedAtMs === 'number' && Number.isFinite(regAny.otpGeneratedAtMs)
      ? regAny.otpGeneratedAtMs
      : undefined;
  const otpExpiresAt =
    typeof regAny.otpExpiresAt === 'number' && Number.isFinite(regAny.otpExpiresAt)
      ? regAny.otpExpiresAt
      : otpGeneratedAtMs
        ? otpGeneratedAtMs + GATE_OTP_TTL_MS
        : null;
  return {
    passId,
    registrationId: reg.id,
    editionTitle: config?.editionTitle || 'The Grand Artisanal Food Exhibition',
    venueName: config?.venueName || 'Renukoot',
    eventDate: config?.eventDate || '',
    eventTiming: config?.eventTiming || '',
    ...(reg.userId ? { userId: reg.userId } : {}),
    status: checkedIn ? 'checked_in' : confirmed ? 'confirmed' : 'pending',
    ...(reg.confirmedAt ? { confirmedAt: reg.confirmedAt } : {}),
    ...(reg.qrDataUrl ? { qrDataUrl: reg.qrDataUrl } : {}),
    fullName: reg.fullName || '',
    phone: reg.phone || '',
    phoneNormalized: normalizePhone10(reg.phone),
    ...(reg.email ? { email: reg.email } : {}),
    city: 'Renukoot',
    guestCount: Math.max(1, Number(reg.guestCount) || 1),
    visitorType: reg.kind || 'VIP Visitor Pass',
    preferredSlot: reg.preferredSlot || '06:00 PM – 08:00 PM',
    entryMode: config?.entryMode === 'paid' ? 'paid' : 'free',
    ticketPriceInr:
      config?.entryMode === 'paid' ? Math.max(0, Number(config?.ticketPriceInr) || 0) : 0,
    paymentConfirmed: confirmed || checkedIn || config?.entryMode !== 'paid',
    ...(reg.notes ? { notes: reg.notes } : {}),
    scanStatus,
    activeOtp:
      scanStatus === 'otp_requested' && regAny.gateVerificationStatus !== 'expired'
        ? rawOtp
        : null,
    gateOtp:
      scanStatus === 'otp_requested' && regAny.gateVerificationStatus !== 'expired'
        ? rawOtp
        : null,
    ...(typeof otpGeneratedAtMs === 'number' ? { otpGeneratedAtMs } : {}),
    otpExpiresAt,
    ...(regAny.gateVerificationStatus ? { gateVerificationStatus: regAny.gateVerificationStatus } : {}),
    entries: Array.isArray(regAny.entries) ? regAny.entries : [],
    verifiedFlagActive: Boolean(regAny.verifiedFlagActive),
    ...(typeof regAny.verifiedExpiresAt === 'number'
      ? { verifiedExpiresAt: regAny.verifiedExpiresAt }
      : {}),
    createdAtIso: reg.createdAt || new Date().toISOString(),
    updatedAtIso: reg.confirmedAt || reg.createdAt || new Date().toISOString(),
  };
}

function mergePassRecords(
  primary: ExhibitionPassDoc,
  secondary: ExhibitionPassDoc
): ExhibitionPassDoc {
  const statusRank = (s?: string) =>
    isPassStatusCheckedIn(s) ? 3 : isPassStatusConfirmed(s) ? 2 : 1;
  const pickStatus =
    statusRank(primary.status) >= statusRank(secondary.status)
      ? primary.status || secondary.status
      : secondary.status || primary.status;

  return {
    ...secondary,
    ...primary,
    userId: primary.userId || secondary.userId,
    uid: primary.uid || secondary.uid,
    registrationId: primary.registrationId || secondary.registrationId,
    status: pickStatus,
    confirmedAt: primary.confirmedAt || secondary.confirmedAt,
    qrDataUrl: primary.qrDataUrl || secondary.qrDataUrl,
    email: primary.email || secondary.email,
    phone: primary.phone || secondary.phone,
    phoneNormalized:
      primary.phoneNormalized ||
      secondary.phoneNormalized ||
      normalizePhone10(primary.phone || secondary.phone),
    entries:
      primary.entries && primary.entries.length > 0 ? primary.entries : secondary.entries || [],
    entryHistory:
      primary.entryHistory && primary.entryHistory.length > 0
        ? primary.entryHistory
        : secondary.entryHistory || [],
    verifiedFlagActive: primary.verifiedFlagActive || secondary.verifiedFlagActive,
    verifiedExpiresAt: primary.verifiedExpiresAt || secondary.verifiedExpiresAt,
    scanStatus:
      primary.scanStatus === 'verified' || secondary.scanStatus === 'verified'
        ? 'verified'
        : primary.scanStatus === 'otp_requested' || secondary.scanStatus === 'otp_requested'
          ? 'otp_requested'
          : 'registered',
    activeOtp:
      primary.scanStatus === 'verified' || secondary.scanStatus === 'verified'
        ? null
        : primary.scanStatus === 'otp_requested'
          ? primary.activeOtp || secondary.activeOtp || null
          : secondary.scanStatus === 'otp_requested'
            ? secondary.activeOtp || null
            : null,
    gateOtp:
      primary.scanStatus === 'verified' || secondary.scanStatus === 'verified'
        ? null
        : primary.scanStatus === 'otp_requested'
          ? primary.gateOtp || primary.activeOtp || secondary.gateOtp || secondary.activeOtp || null
          : secondary.scanStatus === 'otp_requested'
            ? secondary.gateOtp || secondary.activeOtp || null
            : null,
    otpGeneratedAtMs:
      primary.scanStatus === 'otp_requested'
        ? primary.otpGeneratedAtMs ?? secondary.otpGeneratedAtMs
        : secondary.scanStatus === 'otp_requested'
          ? secondary.otpGeneratedAtMs ?? primary.otpGeneratedAtMs
          : primary.otpGeneratedAtMs,
    otpExpiresAt:
      primary.scanStatus === 'verified' || secondary.scanStatus === 'verified'
        ? null
        : primary.scanStatus === 'otp_requested'
          ? primary.otpExpiresAt ?? secondary.otpExpiresAt ?? null
          : secondary.scanStatus === 'otp_requested'
            ? secondary.otpExpiresAt ?? primary.otpExpiresAt ?? null
            : null,
    gateVerificationStatus:
      primary.scanStatus === 'verified' || secondary.scanStatus === 'verified'
        ? 'verified'
        : primary.gateVerificationStatus || secondary.gateVerificationStatus,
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
  const fullName = input.fullName.trim();
  const phone = input.phone.trim();
  const phoneNormalized = normalizePhone10(phone);
  const guestCount = Math.max(1, Math.min(20, Math.round(input.guestCount) || 1));

  const qrDataUrl = await generateExhibitionQrDataUrl({
    passId,
    fullName,
    phone,
    guestCount,
  });

  const passDoc: ExhibitionPassDoc = {
    passId,
    editionTitle: input.editionTitle.trim() || 'The Grand Artisanal Food Exhibition',
    venueName: input.venueName.trim() || 'Renukoot',
    eventDate: input.eventDate.trim(),
    eventTiming: input.eventTiming.trim(),
    ...(uid ? { userId: uid } : {}),
    status: 'pending',
    ...(qrDataUrl ? { qrDataUrl } : {}),
    fullName,
    phone,
    phoneNormalized,
    ...(input.email?.trim() ? { email: input.email.trim() } : {}),
    city: input.city.trim() || 'Renukoot',
    guestCount,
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

  // Always cache locally & remember passId immediately so QR displays in Profile even offline
  rememberMyPassId(passId);
  cacheMyPassLocally(passDoc);

  try {
    const ref = doc(db, EXHIBITION_PASSES_COLLECTION, passId);
    await setDoc(ref, {
      ...passDoc,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return passDoc;
  } catch (error) {
    logFirestoreError(error, OperationType.CREATE, `${EXHIBITION_PASSES_COLLECTION}/${passId}`);
    return passDoc;
  }
}

export async function syncExhibitionPassConfirmationToCloud(params: {
  registration: ExhibitionRegistration;
  status: 'Confirmed' | 'Checked In' | 'Pending';
  confirmedAtIso?: string;
}): Promise<void> {
  const targetStatus =
    params.status === 'Checked In'
      ? 'checked_in'
      : params.status === 'Confirmed'
        ? 'confirmed'
        : 'pending';
  const nowIso = params.confirmedAtIso || new Date().toISOString();
  const phone10 = normalizePhone10(params.registration.phone);
  const candidateIds = new Set<string>();

  if (
    params.registration.linkedPassId &&
    /^OMS-EXH-[A-Z0-9]{6}$/i.test(params.registration.linkedPassId)
  ) {
    candidateIds.add(params.registration.linkedPassId.toUpperCase());
  }

  try {
    if (candidateIds.size === 0 && phone10.length === 10) {
      const q = query(
        collection(db, EXHIBITION_PASSES_COLLECTION),
        where('phoneNormalized', '==', phone10),
        limit(20)
      );
      const snap = await getDocs(q);
      snap.forEach((docSnap) => candidateIds.add(docSnap.id));
    }

    await Promise.all(
      Array.from(candidateIds).map(async (passId) => {
        const ref = doc(db, EXHIBITION_PASSES_COLLECTION, passId);
        await updateDoc(ref, {
          status: targetStatus,
          ...(targetStatus === 'confirmed'
            ? { confirmedAt: serverTimestamp(), confirmedAtIso: nowIso }
            : {}),
          updatedAtIso: nowIso,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      })
    );
  } catch {
    // Non-fatal: workspaceModules/catering already carries authoritative registration status
  }
}

interface ResolvedPassMatch {
  source: 'cloud' | 'catering-mirror';
  cleanPassId: string;
  ref: ReturnType<typeof doc>;
  docId: string;
  data: Record<string, unknown>;
  mappedPass: ExhibitionPassDoc;
  cateringRegIndex?: number;
}

async function resolveExhibitionPassDoc(
  rawInput: string,
  fallbackPasses?: ExhibitionPassDoc[],
  allowCateringRecursion = true
): Promise<ResolvedPassMatch | null> {
  // Step A: Normalize input (trim, unwrap JSON passId/id/passCode/code, uppercase)
  const originalTrimmed = extractRawTrimmedId(rawInput);
  const normalizedId = extractPassIdFromScanText(rawInput) || originalTrimmed.toUpperCase();
  if (!normalizedId) return null;

  // Step B: Direct document ID lookup (uppercase normalized AND original case)
  const directCandidates = Array.from(
    new Set([normalizedId, originalTrimmed].filter((id) => Boolean(id) && !id.includes('/')))
  );
  for (const candidateId of directCandidates) {
    try {
      const directRef = doc(db, EXHIBITION_PASSES_COLLECTION, candidateId);
      const directSnap = await getDoc(directRef);
      if (directSnap.exists()) {
        const data = directSnap.data() as Record<string, unknown>;
        return {
          source: 'cloud',
          cleanPassId: normalizedId,
          ref: directSnap.ref,
          docId: directSnap.id,
          data,
          mappedPass: mapDocToPass(directSnap.id, data),
        };
      }
    } catch {
      // Continue to field query fallbacks
    }
  }

  // Step C: Field query fallback on /exhibitionPasses (passId, passCode, code)
  const fieldQueries: Array<{ field: string; value: string }> = [
    { field: 'passId', value: normalizedId },
    ...(originalTrimmed && originalTrimmed !== normalizedId
      ? [{ field: 'passId', value: originalTrimmed }]
      : []),
    { field: 'passCode', value: normalizedId },
    { field: 'code', value: normalizedId },
  ];
  for (const fq of fieldQueries) {
    try {
      const q = query(
        collection(db, EXHIBITION_PASSES_COLLECTION),
        where(fq.field, '==', fq.value),
        limit(1)
      );
      const querySnap = await getDocs(q);
      if (!querySnap.empty) {
        const first = querySnap.docs[0];
        const data = first.data() as Record<string, unknown>;
        return {
          source: 'cloud',
          cleanPassId: normalizedId,
          ref: first.ref,
          docId: first.id,
          data,
          mappedPass: mapDocToPass(first.id, data),
        };
      }
    } catch {
      // Continue to next field / mirror fallback
    }
  }

  // Step D1: Legacy mirror lookup inside workspaceModules/catering
  if (allowCateringRecursion) {
    try {
      const cateringRef = doc(db, 'workspaceModules', 'catering');
      const snap = await getDoc(cateringRef);
      if (snap.exists()) {
        const docData = snap.data() as {
          payload?: {
            foodExhibitionConfig?: Partial<FoodExhibitionConfig>;
            exhibitionRegistrations?: ExhibitionRegistration[];
          };
        };
        const regs = Array.isArray(docData?.payload?.exhibitionRegistrations)
          ? docData.payload!.exhibitionRegistrations!
          : [];
        const matchIdx = regs.findIndex((reg) => {
          const regAny = reg as ExhibitionRegistration & {
            passId?: string;
            passCode?: string;
            code?: string;
          };
          return (
            (reg.linkedPassId || '').trim().toUpperCase() === normalizedId ||
            (reg.id || '').trim().toUpperCase() === normalizedId ||
            (regAny.passId || '').trim().toUpperCase() === normalizedId ||
            (regAny.passCode || '').trim().toUpperCase() === normalizedId ||
            (regAny.code || '').trim().toUpperCase() === normalizedId
          );
        });
        if (matchIdx >= 0) {
          const matchedReg = regs[matchIdx];
          if (
            matchedReg.linkedPassId &&
            matchedReg.linkedPassId.trim().toUpperCase() !== normalizedId
          ) {
            const linked = await resolveExhibitionPassDoc(
              matchedReg.linkedPassId,
              fallbackPasses,
              false
            );
            if (linked) return linked;
          }
          const mappedPass = mapRegistrationToPassDoc(
            matchedReg,
            docData?.payload?.foodExhibitionConfig || null
          );
          return {
            source: 'catering-mirror',
            cleanPassId: mappedPass.passId,
            ref: cateringRef,
            docId: matchedReg.id,
            data: matchedReg as unknown as Record<string, unknown>,
            mappedPass,
            cateringRegIndex: matchIdx,
          };
        }
      }
    } catch {
      // Fall through to in-memory fallback below
    }
  }

  // Step D2: Loaded in-memory fallback list (case-insensitive match)
  if (Array.isArray(fallbackPasses) && fallbackPasses.length > 0) {
    const localHit = fallbackPasses.find(
      (p) =>
        (p.passId || '').trim().toUpperCase() === normalizedId ||
        (p.registrationId || '').trim().toUpperCase() === normalizedId
    );
    if (localHit) {
      return {
        source: 'catering-mirror',
        cleanPassId: localHit.passId,
        ref: doc(db, EXHIBITION_PASSES_COLLECTION, localHit.passId),
        docId: localHit.passId,
        data: localHit as unknown as Record<string, unknown>,
        mappedPass: localHit,
      };
    }
  }

  return null;
}

export async function fetchExhibitionPassById(
  rawPassId: string,
  fallbackPasses?: ExhibitionPassDoc[]
): Promise<ExhibitionPassDoc | null> {
  const cleanPassId = extractPassIdFromScanText(rawPassId) || rawPassId.trim().toUpperCase();
  if (!cleanPassId) return null;
  try {
    const resolved = await resolveExhibitionPassDoc(rawPassId, fallbackPasses);
    if (!resolved) return null;
    return resolved.mappedPass;
  } catch (error) {
    logFirestoreError(error, OperationType.GET, `${EXHIBITION_PASSES_COLLECTION}/${cleanPassId}`);
    throw error;
  }
}

export function subscribeUserExhibitionPasses(
  opts: {
    uid?: string | null;
    phone?: string | null;
    email?: string | null;
    passIds?: string[];
    isStaff?: boolean;
  },
  onChange: (passes: ExhibitionPassDoc[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const cloudById = new Map<string, ExhibitionPassDoc>();
  const cateringById = new Map<string, ExhibitionPassDoc>();
  const localById = new Map<string, ExhibitionPassDoc>();
  const linkedDocUnsubs = new Map<string, () => void>();
  const unsubs: Array<() => void> = [];

  const uid = opts.uid?.trim() || '';
  const phone10 = normalizePhone10(opts.phone);
  const emailLower = (opts.email || '').trim().toLowerCase();
  const explicitIds = new Set(
    (opts.passIds || []).map((id) => id.trim().toUpperCase()).filter(Boolean)
  );

  const matchesUser = (pass: ExhibitionPassDoc): boolean => {
    const pId = (pass.passId || '').trim().toUpperCase();
    const regId = (pass.registrationId || '').trim().toUpperCase();
    if (explicitIds.has(pId) || (regId && explicitIds.has(regId))) return true;
    if (uid && (pass.userId === uid || pass.uid === uid)) return true;
    if (phone10.length === 10) {
      const passPhone10 = normalizePhone10(pass.phone || pass.phoneNormalized);
      if (passPhone10.length === 10 && passPhone10 === phone10) return true;
    }
    if (emailLower && pass.email && pass.email.trim().toLowerCase() === emailLower) {
      return true;
    }
    return false;
  };

  const emit = () => {
    const deletedSet = readDeletedMyPassIds();
    const merged = new Map<string, ExhibitionPassDoc>();

    // Seed with local cached passes that match this user or browser
    localById.forEach((p, id) => {
      if (deletedSet.has(id.toUpperCase())) return;
      if (p.registrationId && deletedSet.has(p.registrationId.toUpperCase())) return;
      if (matchesUser(p) || explicitIds.has(id.toUpperCase())) {
        merged.set(id, p);
      }
    });

    // Merge catering module registrations (authoritative status for Admin Mark Confirmed & legacy EXH-* passes)
    cateringById.forEach((p, id) => {
      if (deletedSet.has(id.toUpperCase())) return;
      if (p.registrationId && deletedSet.has(p.registrationId.toUpperCase())) return;
      const existing = merged.get(id);
      merged.set(id, existing ? mergePassRecords(p, existing) : p);
    });

    // Merge dedicated exhibitionPasses docs (authoritative for live OTP, entries, 24h Verified Flag)
    cloudById.forEach((p, id) => {
      if (deletedSet.has(id.toUpperCase())) return;
      if (p.registrationId && deletedSet.has(p.registrationId.toUpperCase())) return;
      const existing = merged.get(id);
      merged.set(id, existing ? mergePassRecords(p, existing) : p);
    });

    const list = Array.from(merged.values()).sort((a, b) =>
      b.createdAtIso.localeCompare(a.createdAtIso)
    );
    onChange(list);
  };

  const ensurePassDocListener = (passId: string) => {
    const clean = passId.trim().toUpperCase();
    if (!/^OMS-EXH-[A-Z0-9]{6}$/.test(clean) || linkedDocUnsubs.has(clean)) return;
    const ref = doc(db, EXHIBITION_PASSES_COLLECTION, clean);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          cloudById.set(snap.id, mapDocToPass(snap.id, snap.data() as Record<string, unknown>));
        } else {
          cloudById.delete(clean);
        }
        emit();
      },
      () => {
        // Non-fatal if doc doesn't exist yet or rules pending
      }
    );
    linkedDocUnsubs.set(clean, unsub);
  };

  // 1. Seed local cached passes immediately for instant frame-1 QR display
  for (const cached of readCachedMyPasses()) {
    if (matchesUser(cached) || explicitIds.has(cached.passId.toUpperCase())) {
      localById.set(cached.passId, cached);
    }
  }
  if (localById.size > 0) {
    emit();
  }

  // 2. Listen to dedicated exhibitionPasses collection by userId AND legacy uid field
  const applySnapToCloud = (snap: {
    docChanges: () => Array<{ type: string; doc: { id: string; data: () => unknown } }>;
  }) => {
    for (const change of snap.docChanges()) {
      const mapped = mapDocToPass(
        change.doc.id,
        change.doc.data() as Record<string, unknown>
      );
      if (change.type === 'removed') {
        cloudById.delete(mapped.passId);
      } else {
        cloudById.set(mapped.passId, mapped);
      }
    }
    emit();
  };

  if (uid) {
    const qUserId = query(
      collection(db, EXHIBITION_PASSES_COLLECTION),
      where('userId', '==', uid),
      limit(50)
    );
    unsubs.push(
      onSnapshot(
        qUserId,
        applySnapToCloud,
        (err) => {
          logFirestoreError(err, OperationType.LIST, EXHIBITION_PASSES_COLLECTION);
          onError?.(err);
        }
      )
    );

    const qLegacyUid = query(
      collection(db, EXHIBITION_PASSES_COLLECTION),
      where('uid', '==', uid),
      limit(50)
    );
    unsubs.push(
      onSnapshot(
        qLegacyUid,
        applySnapToCloud,
        () => {
          // Graceful fallback if composite/index or rules restrict uid query
        }
      )
    );
  }

  // 3. For Staff/Admins, also query exhibitionPasses by normalized 10-digit phone & email
  if (opts.isStaff && phone10.length === 10) {
    const qPhone = query(
      collection(db, EXHIBITION_PASSES_COLLECTION),
      where('phoneNormalized', '==', phone10),
      limit(30)
    );
    unsubs.push(onSnapshot(qPhone, applySnapToCloud, () => {}));
  }
  if (opts.isStaff && emailLower) {
    const qEmail = query(
      collection(db, EXHIBITION_PASSES_COLLECTION),
      where('email', '==', opts.email!.trim()),
      limit(30)
    );
    unsubs.push(onSnapshot(qEmail, applySnapToCloud, () => {}));
  }

  // 4. Listen directly to known explicit OMS-EXH-* pass IDs
  const uniquePassIds = Array.from(explicitIds)
    .filter((id) => /^OMS-EXH-[A-Z0-9]{6}$/.test(id))
    .slice(0, 20);
  for (const passId of uniquePassIds) {
    ensurePassDocListener(passId);
  }

  // 5. Real-time sync from workspaceModules/catering (captures Admin Mark Confirmed & EXH-* passes!)
  const cateringRef = doc(db, 'workspaceModules', 'catering');
  unsubs.push(
    onSnapshot(
      cateringRef,
      (snap) => {
        cateringById.clear();
        if (snap.exists()) {
          const data = snap.data() as {
            payload?: {
              foodExhibitionConfig?: Partial<FoodExhibitionConfig>;
              exhibitionRegistrations?: ExhibitionRegistration[];
            };
          };
          const regs = Array.isArray(data?.payload?.exhibitionRegistrations)
            ? data.payload!.exhibitionRegistrations!
            : [];
          const cfg = data?.payload?.foodExhibitionConfig || null;
          for (const reg of regs) {
            const mapped = mapRegistrationToPassDoc(reg, cfg);
            if (matchesUser(mapped)) {
              cateringById.set(mapped.passId, mapped);
              if (reg.linkedPassId) {
                ensurePassDocListener(reg.linkedPassId);
              }
            }
          }
        }
        emit();
      },
      () => {
        // Non-fatal offline fallback
      }
    )
  );

  if (!uid && uniquePassIds.length === 0 && phone10.length !== 10 && !emailLower && localById.size === 0) {
    onChange([]);
  }

  return () => {
    for (const u of unsubs) u();
    linkedDocUnsubs.forEach((u) => u());
    linkedDocUnsubs.clear();
  };
}

function sortPassesNewestFirst(list: ExhibitionPassDoc[]): ExhibitionPassDoc[] {
  return [...list].sort((a, b) => {
    const aTime = Date.parse(a.createdAtIso || a.updatedAtIso || '') || 0;
    const bTime = Date.parse(b.createdAtIso || b.updatedAtIso || '') || 0;
    if (bTime !== aTime) return bTime - aTime;
    return (b.updatedAtIso || '').localeCompare(a.updatedAtIso || '');
  });
}

export function subscribeAllExhibitionPasses(
  onChange: (passes: ExhibitionPassDoc[]) => void,
  onError?: (err: unknown) => void
): () => void {
  // Query without orderBy('createdAt') so older docs missing createdAt are never silently excluded;
  // sorting happens client-side using createdAtIso -> createdAt -> updatedAtIso.
  const q = query(collection(db, EXHIBITION_PASSES_COLLECTION), limit(250));
  return onSnapshot(
    q,
    (snap) => {
      const list: ExhibitionPassDoc[] = [];
      snap.forEach((docSnap) => {
        list.push(mapDocToPass(docSnap.id, docSnap.data() as Record<string, unknown>));
      });
      onChange(sortPassesNewestFirst(list));
    },
    (err) => {
      logFirestoreError(err, OperationType.LIST, EXHIBITION_PASSES_COLLECTION);
      onError?.(err);
    }
  );
}

export async function fetchAllExhibitionPasses(): Promise<ExhibitionPassDoc[]> {
  try {
    const q = query(collection(db, EXHIBITION_PASSES_COLLECTION), limit(250));
    const snap = await getDocs(q);
    const list: ExhibitionPassDoc[] = [];
    snap.forEach((docSnap) => {
      list.push(mapDocToPass(docSnap.id, docSnap.data() as Record<string, unknown>));
    });
    return sortPassesNewestFirst(list);
  } catch (err) {
    logFirestoreError(err, OperationType.LIST, EXHIBITION_PASSES_COLLECTION);
    throw err;
  }
}

export async function updateExhibitionPassStatusAdmin(params: {
  passId: string;
  status: 'Confirmed' | 'Checked In' | 'Pending';
  confirmedAtIso?: string;
}): Promise<boolean> {
  const cleanId = extractPassIdFromScanText(params.passId) || params.passId.trim().toUpperCase();
  if (!cleanId) return false;
  const resolved = await resolveExhibitionPassDoc(cleanId);
  if (!resolved) return false;

  const targetStatus =
    params.status === 'Checked In'
      ? 'checked_in'
      : params.status === 'Confirmed'
        ? 'confirmed'
        : 'pending';
  const nowIso = params.confirmedAtIso || new Date().toISOString();

  try {
    await updateDoc(resolved.ref, {
      status: targetStatus,
      ...(targetStatus === 'confirmed'
        ? { confirmedAt: serverTimestamp(), confirmedAtIso: nowIso }
        : {}),
      updatedAtIso: nowIso,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    logFirestoreError(error, OperationType.UPDATE, `${EXHIBITION_PASSES_COLLECTION}/${resolved.docId}`);
    throw error;
  }
}

export async function deleteExhibitionPassAdmin(passId: string): Promise<boolean> {
  const cleanId = extractPassIdFromScanText(passId) || passId.trim().toUpperCase();
  if (!cleanId) return false;
  const resolved = await resolveExhibitionPassDoc(cleanId);
  if (!resolved) return false;

  try {
    await deleteDoc(resolved.ref);
    return true;
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, `${EXHIBITION_PASSES_COLLECTION}/${resolved.docId}`);
    throw error;
  }
}

export async function requestPassOtpAtGate(
  rawPassId: string,
  fallbackPasses?: ExhibitionPassDoc[]
): Promise<{
  pass: ExhibitionPassDoc;
  otpSent: true;
}> {
  const cleanPassId = extractPassIdFromScanText(rawPassId) || rawPassId.trim().toUpperCase();
  if (!cleanPassId) {
    throw new Error('Invalid Pass ID. Scan a valid Exhibition QR Code or enter OMS-EXH-XXXXXX.');
  }

  const resolved = await resolveExhibitionPassDoc(rawPassId, fallbackPasses);
  if (!resolved) {
    throw new Error(`No exhibition pass found for "${cleanPassId}".`);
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
  const otpExpiresAt = nowMs + GATE_OTP_TTL_MS;
  const nowIso = new Date(nowMs).toISOString();

  if (resolved.source === 'cloud') {
    try {
      await updateDoc(resolved.ref, {
        scanStatus: 'otp_requested',
        activeOtp: uniqueOtp,
        gateOtp: uniqueOtp,
        otpGeneratedAtMs: nowMs,
        otpExpiresAt,
        gateVerificationStatus: 'requested',
        otpGeneratedAt: serverTimestamp(),
        updatedAtIso: nowIso,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      logFirestoreError(error, OperationType.UPDATE, `${EXHIBITION_PASSES_COLLECTION}/${resolved.docId}`);
      throw error;
    }

    const updated = mapDocToPass(resolved.docId, {
      ...resolved.data,
      scanStatus: 'otp_requested',
      activeOtp: uniqueOtp,
      gateOtp: uniqueOtp,
      otpGeneratedAtMs: nowMs,
      otpExpiresAt,
      gateVerificationStatus: 'requested',
      updatedAtIso: nowIso,
    });
    return { pass: updated, otpSent: true };
  }

  // Legacy workspaceModules/catering mirror pass: persist OTP directly on the mirrored registration
  try {
    const cateringRef = doc(db, 'workspaceModules', 'catering');
    const snap = await getDoc(cateringRef);
    if (snap.exists()) {
      const docData = snap.data() as {
        payload?: {
          exhibitionRegistrations?: Array<ExhibitionRegistration & Record<string, unknown>>;
        };
      };
      const regs = Array.isArray(docData?.payload?.exhibitionRegistrations)
        ? [...docData.payload!.exhibitionRegistrations!]
        : [];
      const targetId = resolved.cleanPassId.trim().toUpperCase();
      const idx =
        typeof resolved.cateringRegIndex === 'number' && resolved.cateringRegIndex < regs.length
          ? resolved.cateringRegIndex
          : regs.findIndex(
              (r) =>
                (r.linkedPassId || '').trim().toUpperCase() === targetId ||
                (r.id || '').trim().toUpperCase() === targetId
            );
      if (idx >= 0) {
        regs[idx] = {
          ...regs[idx],
          scanStatus: 'otp_requested',
          activeOtp: uniqueOtp,
          gateOtp: uniqueOtp,
          otpGeneratedAtMs: nowMs,
          otpExpiresAt,
          gateVerificationStatus: 'requested',
        };
        await updateDoc(cateringRef, {
          'payload.exhibitionRegistrations': regs,
          updatedBy: auth.currentUser?.uid || 'admin',
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    logFirestoreError(error, OperationType.UPDATE, 'workspaceModules/catering');
    throw error;
  }

  const updatedMirror: ExhibitionPassDoc = {
    ...resolved.mappedPass,
    scanStatus: 'otp_requested',
    activeOtp: uniqueOtp,
    gateOtp: uniqueOtp,
    otpGeneratedAtMs: nowMs,
    otpExpiresAt,
    gateVerificationStatus: 'requested',
    updatedAtIso: nowIso,
  };
  return { pass: updatedMirror, otpSent: true };
}

export async function verifyPassOtpAtGate(
  params: {
    passId: string;
    enteredOtp: string;
    verifiedBy: string;
    outlet: string;
  },
  fallbackPasses?: ExhibitionPassDoc[]
): Promise<ExhibitionPassDoc> {
  const cleanPassId = extractPassIdFromScanText(params.passId) || params.passId.trim().toUpperCase();
  const cleanOtp = params.enteredOtp.replace(/[^\d]/g, '').slice(0, 6);
  if (cleanOtp.length !== 6) {
    throw new Error('Enter the 6-digit numeric OTP displayed on the visitor phone.');
  }

  const resolved = await resolveExhibitionPassDoc(params.passId, fallbackPasses);
  if (!resolved) {
    throw new Error(`Pass "${cleanPassId}" not found.`);
  }
  const current = resolved.mappedPass;
  if (
    current.scanStatus !== 'otp_requested' ||
    !current.activeOtp ||
    current.gateVerificationStatus === 'expired'
  ) {
    throw new Error('OTP Expired — Ask visitor to request a fresh code');
  }
  const expiresAt = resolvePassOtpExpiresAt(current);
  if (expiresAt === null || Date.now() > expiresAt) {
    void expirePassOtpInCloud(params.passId, fallbackPasses);
    throw new Error('OTP Expired — Ask visitor to request a fresh code');
  }
  if (current.activeOtp !== cleanOtp) {
    throw new Error('Incorrect 6-digit OTP. Ask the visitor to check the live code below their QR.');
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const verifiedExpiresAt = nowMs + VERIFIED_FLAG_DURATION_MS;
  const adminLabel = params.verifiedBy.trim() || 'Admin Gate Desk';
  const newEntry: ExhibitionPassEntryLog = {
    scannedAt: nowIso,
    verifiedBy: adminLabel,
    outlet: params.outlet.trim() || 'Renukoot Flagship',
  };
  const nextEntries = [...current.entries, newEntry];
  const nextEntryHistory = [
    ...(current.entryHistory || []),
    { timestamp: nowIso, verifiedBy: adminLabel },
  ];

  if (resolved.source === 'cloud') {
    try {
      await updateDoc(resolved.ref, {
        status: 'checked_in',
        scanStatus: 'verified',
        activeOtp: null,
        gateOtp: null,
        otpExpiresAt: null,
        gateVerificationStatus: 'verified',
        entries: nextEntries,
        entryHistory: nextEntryHistory,
        verifiedFlagActive: true,
        verifiedExpiresAt,
        checkedInAt: serverTimestamp(),
        updatedAtIso: nowIso,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      logFirestoreError(error, OperationType.UPDATE, `${EXHIBITION_PASSES_COLLECTION}/${resolved.docId}`);
      throw error;
    }
  } else {
    try {
      const cateringRef = doc(db, 'workspaceModules', 'catering');
      const snap = await getDoc(cateringRef);
      if (snap.exists()) {
        const docData = snap.data() as {
          payload?: {
            exhibitionRegistrations?: Array<ExhibitionRegistration & Record<string, unknown>>;
          };
        };
        const regs = Array.isArray(docData?.payload?.exhibitionRegistrations)
          ? [...docData.payload!.exhibitionRegistrations!]
          : [];
        const targetId = resolved.cleanPassId.trim().toUpperCase();
        const idx =
          typeof resolved.cateringRegIndex === 'number' && resolved.cateringRegIndex < regs.length
            ? resolved.cateringRegIndex
            : regs.findIndex(
                (r) =>
                  (r.linkedPassId || '').trim().toUpperCase() === targetId ||
                  (r.id || '').trim().toUpperCase() === targetId
              );
        if (idx >= 0) {
          regs[idx] = {
            ...regs[idx],
            status: 'Checked In',
            scanStatus: 'verified',
            activeOtp: null,
            gateOtp: null,
            otpExpiresAt: null,
            gateVerificationStatus: 'verified',
            entries: nextEntries,
            verifiedFlagActive: true,
            verifiedExpiresAt,
          };
          await updateDoc(cateringRef, {
            'payload.exhibitionRegistrations': regs,
            updatedBy: auth.currentUser?.uid || 'admin',
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch (error) {
      logFirestoreError(error, OperationType.UPDATE, 'workspaceModules/catering');
      throw error;
    }
  }

  return {
    ...current,
    status: 'checked_in',
    scanStatus: 'verified',
    activeOtp: null,
    gateOtp: null,
    otpExpiresAt: null,
    gateVerificationStatus: 'verified',
    entries: nextEntries,
    entryHistory: nextEntryHistory,
    verifiedFlagActive: true,
    verifiedExpiresAt,
    checkedInAt: nowIso,
    updatedAtIso: nowIso,
  };
}

export async function expirePassOtpInCloud(
  passId: string,
  fallbackPasses?: ExhibitionPassDoc[]
): Promise<void> {
  try {
    const resolved = await resolveExhibitionPassDoc(passId, fallbackPasses);
    if (!resolved) return;
    const current = resolved.mappedPass;
    const nowIso = new Date().toISOString();
    if (resolved.source === 'cloud') {
      await updateDoc(resolved.ref, {
        scanStatus: current.entries.length > 0 ? 'verified' : 'registered',
        activeOtp: null,
        gateOtp: null,
        otpExpiresAt: null,
        gateVerificationStatus: 'expired',
        updatedAtIso: nowIso,
        updatedAt: serverTimestamp(),
      });
      return;
    }
    const cateringRef = doc(db, 'workspaceModules', 'catering');
    const snap = await getDoc(cateringRef);
    if (snap.exists()) {
      const docData = snap.data() as {
        payload?: {
          exhibitionRegistrations?: Array<ExhibitionRegistration & Record<string, unknown>>;
        };
      };
      const regs = Array.isArray(docData?.payload?.exhibitionRegistrations)
        ? [...docData.payload!.exhibitionRegistrations!]
        : [];
      const targetId = resolved.cleanPassId.trim().toUpperCase();
      const idx =
        typeof resolved.cateringRegIndex === 'number' && resolved.cateringRegIndex < regs.length
          ? resolved.cateringRegIndex
          : regs.findIndex(
              (r) =>
                (r.linkedPassId || '').trim().toUpperCase() === targetId ||
                (r.id || '').trim().toUpperCase() === targetId
            );
      if (idx >= 0) {
        regs[idx] = {
          ...regs[idx],
          scanStatus: current.entries.length > 0 ? 'verified' : 'registered',
          activeOtp: null,
          gateOtp: null,
          otpExpiresAt: null,
          gateVerificationStatus: 'expired',
        };
        await updateDoc(cateringRef, {
          'payload.exhibitionRegistrations': regs,
          updatedBy: auth.currentUser?.uid || 'visitor',
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch {
    // Non-fatal: non-staff visitors may not hold update permission; localStorage guard still prevents re-opening
  }
}

export async function resetPassOtpRequest(
  passId: string,
  fallbackPasses?: ExhibitionPassDoc[]
): Promise<void> {
  const resolved = await resolveExhibitionPassDoc(passId, fallbackPasses);
  if (!resolved) return;
  const current = resolved.mappedPass;
  if (resolved.source === 'cloud') {
    await updateDoc(resolved.ref, {
      scanStatus: current.entries.length > 0 ? 'verified' : 'registered',
      activeOtp: null,
      gateOtp: null,
      otpExpiresAt: null,
      gateVerificationStatus: 'cancelled',
      updatedAtIso: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });
    return;
  }
  const cateringRef = doc(db, 'workspaceModules', 'catering');
  const snap = await getDoc(cateringRef);
  if (snap.exists()) {
    const docData = snap.data() as {
      payload?: {
        exhibitionRegistrations?: Array<ExhibitionRegistration & Record<string, unknown>>;
      };
    };
    const regs = Array.isArray(docData?.payload?.exhibitionRegistrations)
      ? [...docData.payload!.exhibitionRegistrations!]
      : [];
    const targetId = resolved.cleanPassId.trim().toUpperCase();
    const idx = regs.findIndex(
      (r) =>
        (r.linkedPassId || '').trim().toUpperCase() === targetId ||
        (r.id || '').trim().toUpperCase() === targetId
    );
    if (idx >= 0) {
      regs[idx] = {
        ...regs[idx],
        scanStatus: current.entries.length > 0 ? 'verified' : 'registered',
        activeOtp: null,
        gateOtp: null,
        otpExpiresAt: null,
        gateVerificationStatus: 'cancelled',
      };
      await updateDoc(cateringRef, {
        'payload.exhibitionRegistrations': regs,
        updatedBy: auth.currentUser?.uid || 'admin',
        updatedAt: serverTimestamp(),
      });
    }
  }
}

export async function deleteUserExhibitionPass(
  pass: Pick<ExhibitionPassDoc, 'passId' | 'registrationId' | 'scanStatus' | 'status'>
): Promise<{ removedFromCloud: boolean; removedFromCatering: boolean }> {
  const idsToRemove = [pass.passId, pass.registrationId || ''].filter(Boolean);
  let removedFromCloud = false;
  let removedFromCatering = false;

  // 1. Delete from dedicated /exhibitionPasses collection (supports both docId and passId query)
  try {
    const resolved = await resolveExhibitionPassDoc(pass.passId);
    if (resolved) {
      await deleteDoc(resolved.ref);
      removedFromCloud = true;
    }
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, `${EXHIBITION_PASSES_COLLECTION}/${pass.passId}`);
    // Re-throw permission/network errors ONLY if this was a signed-in dedicated pass that failed deletion
    if (auth.currentUser) {
      throw error;
    }
  }

  // 2. Also remove from workspaceModules/catering exhibitionRegistrations when permitted (Admins/Staff)
  try {
    const cateringRef = doc(db, 'workspaceModules', 'catering');
    const snap = await getDoc(cateringRef);
    if (snap.exists()) {
      const docData = snap.data() as {
        payload?: {
          exhibitionRegistrations?: ExhibitionRegistration[];
          [key: string]: unknown;
        };
      };
      const existingRegs = Array.isArray(docData?.payload?.exhibitionRegistrations)
        ? docData.payload!.exhibitionRegistrations!
        : [];
      const removeSet = new Set(idsToRemove.map((id) => id.trim().toUpperCase()));
      const filtered = existingRegs.filter((reg) => {
        const regId = (reg.id || '').trim().toUpperCase();
        const linkedId = (reg.linkedPassId || '').trim().toUpperCase();
        return !removeSet.has(regId) && !(linkedId && removeSet.has(linkedId));
      });
      if (filtered.length !== existingRegs.length) {
        await updateDoc(cateringRef, {
          'payload.exhibitionRegistrations': filtered,
          updatedBy: auth.currentUser?.uid || 'user',
          updatedAt: serverTimestamp(),
        });
        removedFromCatering = true;
      }
    }
  } catch {
    // Expected for non-staff visitors (workspaceModules/catering writes are staff/admin-only)
  }

  // 3. Remove from local cache & remember locally deleted ID so UI updates immediately
  forgetMyPassLocally(idsToRemove);

  return { removedFromCloud, removedFromCatering };
}
