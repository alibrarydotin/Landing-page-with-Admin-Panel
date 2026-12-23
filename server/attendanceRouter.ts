import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { Request, Response, Router } from 'express';

export interface VerifiedStaffUser {
  ok: true;
  uid: string;
  email: string;
  role: string;
  isOwner: boolean;
}

export interface WhatsAppConfigRef {
  token: string;
  phoneNumberId: string;
  templateName?: string;
  templateLang: string;
}

export interface AttendanceRouterDeps {
  verifyStaffRequest: (
    req: Request
  ) => Promise<VerifiedStaffUser | { ok: false; status: number; error: string }>;
  getWhatsAppConfig: () => WhatsAppConfigRef | null;
  normalizeWhatsAppPhone: (raw: unknown) => string | null;
  resolvePublicOrigin: (req: Request) => string;
  bootstrappedOwnerEmails: string[];
}

type AttendanceType = 'CHECK_IN' | 'CHECK_OUT';
type DeviceStatus = 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
type QrStatus =
  | 'ACTIVE'
  | 'OTP_SENT'
  | 'OTP_VERIFIED'
  | 'PHOTO_CAPTURED'
  | 'VERIFICATION_DONE'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'EXPIRED';
type FaceStatus =
  | 'VERIFIED'
  | 'FAILED'
  | 'MANUAL_REVIEW_REQUIRED'
  | 'NOT_CONFIGURED'
  | 'ALTERNATIVE_VERIFICATION'
  | 'CONSENT_REQUIRED'
  | 'PENDING';
type FaceProviderId = 'azure-face' | 'facepp' | 'none';

interface StoredEmployee {
  id: string;
  employeeCode: string;
  linkedStaffId?: string;
  name: string;
  email?: string;
  whatsappPhone: string;
  role: string;
  outletName: string;
  scheduleId: string;
  baseMonthlySalary: number;
  active: boolean;
  enrolledFaceCaptureId?: string;
  faceEnrolledAtIso?: string;
  biometricConsentId?: string;
  biometricConsentGranted: boolean;
  alternativeVerificationAllowed: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

interface StoredDevice {
  id: string;
  deviceId: string;
  label: string;
  outletName: string;
  status: DeviceStatus;
  registeredByUid: string;
  registeredByEmail: string;
  registeredAtIso: string;
  lastSeenAtIso?: string;
  revokedAtIso?: string;
  statusNote?: string;
  tokenHash: string;
  tokenPrefix: string;
}

interface StoredQrSession {
  sessionId: string;
  deviceId: string;
  attendanceType: AttendanceType;
  status: QrStatus;
  scanUrl: string;
  createdAtMs: number;
  expiresAtMs: number;
  scannedAtMs?: number;
  formGraceExpiresAtMs?: number;
  used: boolean;
  employeeId?: string;
  employeeCode?: string;
  employeeName?: string;
  maskedPhone?: string;
  otpHash?: string;
  otpSalt?: string;
  otpSentAtMs?: number;
  otpExpiresAtMs?: number;
  otpAttemptsRemaining: number;
  otpVerifiedAtMs?: number;
  otpConsumed: boolean;
  captureId?: string;
  captureSha256?: string;
  capturedAtMs?: number;
  faceStatus?: FaceStatus;
  livenessStatus?: FaceStatus;
  faceMatchScore?: number | null;
  livenessScore?: number | null;
  faceProvider?: FaceProviderId;
  faceMessage?: string;
  alternativeVerificationUsed?: boolean;
  windowWarning?: string;
  completedRecordId?: string;
  cancelledAtMs?: number;
}

interface StoredCaptureMeta {
  id: string;
  filename: string;
  mime: 'image/jpeg' | 'image/png';
  sha256: string;
  purpose: 'LIVE_ATTENDANCE' | 'FACE_ENROLLMENT';
  employeeId?: string;
  sessionId?: string;
  createdAtMs: number;
  createdAtIso: string;
  expiresAtMs: number;
}

interface StoredVerificationLog {
  id: string;
  sessionId: string;
  employeeId?: string;
  employeeCode?: string;
  deviceId: string;
  step:
    | 'QR_CREATED'
    | 'QR_CANCELLED'
    | 'OTP_REQUESTED'
    | 'OTP_FAILED'
    | 'OTP_VERIFIED'
    | 'LIVE_PHOTO_CAPTURED'
    | 'LIVE_PHOTO_REJECTED_REPLAY'
    | 'FACE_VERIFY'
    | 'ATTENDANCE_APPROVED'
    | 'MANUAL_ATTENDANCE';
  result: 'SUCCESS' | 'FAILED' | 'WARNING' | 'NOT_CONFIGURED';
  message: string;
  createdAtIso: string;
}

interface StoredRecord {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  role: string;
  outletName: string;
  dateKeyIst: string;
  attendanceType: AttendanceType;
  status:
    | 'VERIFIED'
    | 'MANUAL_REVIEW_APPROVED'
    | 'ALTERNATIVE_VERIFICATION'
    | 'ADMIN_MANUAL_ATTENDANCE';
  dayOutcome?: 'PRESENT' | 'LATE' | 'HALF_DAY' | 'ABSENT' | 'APPROVED_LEAVE';
  lateMinutes: number;
  overtimeMinutes: number;
  deviceId: string;
  sessionId: string;
  captureId: string;
  captureSha256: string;
  whatsappVerified: boolean;
  faceStatus: FaceStatus;
  livenessStatus: FaceStatus;
  faceMatchScore: number | null;
  livenessScore: number | null;
  faceProvider: FaceProviderId;
  alternativeVerificationUsed: boolean;
  approvedByUid: string;
  approvedByEmail: string;
  approvedByRole: string;
  reason?: string;
  superAdminNotified: boolean;
  serverTimestampMs: number;
  serverTimestampIso: string;
  serverTimestampIst: string;
  windowOpenAtCapture: boolean;
}

interface StoredCorrection {
  id: string;
  recordId: string;
  employeeId: string;
  requestedByUid: string;
  requestedByEmail: string;
  correctionType: 'NOTE_ANNOTATION' | 'LEAVE_LINK' | 'OVERTIME_ADJUSTMENT' | 'EXCEPTION_REVIEW';
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewedByUid?: string;
  reviewedByEmail?: string;
  createdAtIso: string;
  reviewedAtIso?: string;
}

interface StoredSchedule {
  id: string;
  name: string;
  shiftStartIst: string;
  shiftEndIst: string;
  checkInWindowStartIst: string;
  checkInWindowEndIst: string;
  checkOutWindowStartIst: string;
  checkOutWindowEndIst: string;
  lateGraceMinutes: number;
  halfDayThresholdMinutes: number;
  overtimeStartsAfterMinutes: number;
  weeklyOffDays: number[];
}

interface StoredPolicy {
  qrExpirySeconds: number;
  otpExpirySeconds: number;
  otpMaxAttempts: number;
  otpResendCooldownSeconds: number;
  otpMaxPerHour: number;
  faceMatchThreshold: number;
  faceLivenessThreshold: number;
  biometricRetentionDays: number;
  requireBiometricConsent: boolean;
  allowAlternativeNonBiometric: boolean;
  allowAdminManualOutsideWindow: boolean;
  enforceStrictAttendanceWindows: boolean;
  privacyNoticeVersion: string;
  updatedAtIso: string;
  updatedByEmail: string;
}

interface StoredConsent {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  consentGranted: boolean;
  alternativeProcedureRequested: boolean;
  noticeVersion: string;
  retentionDaysAgreed: number;
  signedByName: string;
  recordedByUid: string;
  recordedByEmail: string;
  notes?: string;
  recordedAtIso: string;
  revokedAtIso?: string;
}

interface StoredAuditLog {
  id: string;
  actorUid: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  previousValue?: string;
  newValue?: string;
  deviceId?: string;
  serverTimestampIso: string;
  immutable: true;
}

interface StoredBonusPolicy {
  id: string;
  name: string;
  perfectAttendanceBonus: number;
  maxLateDaysForBonus: number;
  overtimeHourlyRateMultiplier: number;
  latePenaltyPerIncident: number;
  absentDeductionPerDayFactor: number;
  halfDayDeductionFactor: number;
  updatedAtIso: string;
}

interface StoredSalaryAdjustment {
  id: string;
  employeeId: string;
  monthKey: string;
  type: 'INCENTIVE' | 'PERFORMANCE_BONUS' | 'LAWFUL_DEDUCTION';
  amount: number;
  reason: string;
  createdByEmail: string;
  createdAtIso: string;
}

interface StoredPayrollRecord {
  id: string;
  monthKey: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  baseMonthlySalary: number;
  workingDaysInMonth: number;
  presentDays: number;
  lateDays: number;
  halfDays: number;
  absentDays: number;
  approvedLeaveDays: number;
  overtimeMinutes: number;
  overtimePay: number;
  attendanceBonus: number;
  performanceBonus: number;
  incentives: number;
  lawfulDeductions: number;
  grossPay: number;
  netPay: number;
  status: 'DRAFT_PREVIEW' | 'APPROVED_FINAL';
  generatedAtIso: string;
  approvedByUid?: string;
  approvedByEmail?: string;
  approvedAtIso?: string;
}

interface StoredLeaveDay {
  id: string;
  employeeId: string;
  dateKeyIst: string;
  reason: string;
  approvedByEmail: string;
  createdAtIso: string;
}

interface AttendanceStoreData {
  employees: StoredEmployee[];
  devices: StoredDevice[];
  qrSessions: StoredQrSession[];
  otpRateLimits: Record<string, number[]>;
  captures: Record<string, StoredCaptureMeta>;
  usedPhotoHashes: Record<string, string>; // sha256 -> captureId (prevents replay)
  verificationLogs: StoredVerificationLog[];
  records: StoredRecord[];
  corrections: StoredCorrection[];
  schedules: StoredSchedule[];
  policy: StoredPolicy;
  consentRecords: StoredConsent[];
  auditLogs: StoredAuditLog[];
  bonusPolicy: StoredBonusPolicy;
  salaryAdjustments: StoredSalaryAdjustment[];
  payrollRecords: StoredPayrollRecord[];
  approvedLeaves: StoredLeaveDay[];
  businessSettings: {
    businessName: string;
    outletName: string;
    enforceSingleActivePc: boolean;
    superAdminAlertEmails: string[];
    publicScanBaseUrl?: string;
  };
}

const ADMIN_APPROVER_ROLES = new Set(['Store Owner', 'Outlet Manager']);
const MAX_CAPTURE_BYTES = 4 * 1024 * 1024;
const CAPTURE_ID_RE = /^cap_[a-zA-Z0-9_-]{8,40}$/;
const SESSION_ID_RE = /^[a-zA-Z0-9_-]{20,64}$/;
const RECORD_ID_RE = /^[a-zA-Z0-9_-]{6,64}$/;

const EPHEMERAL_SIGNING_SECRET = (() => {
  const configured = (process.env.ATTENDANCE_SIGNING_SECRET || '').trim();
  if (configured.length >= 24) return configured;
  if (configured.length > 0) {
    console.warn(
      '[attendance] ATTENDANCE_SIGNING_SECRET is shorter than 24 chars; using ephemeral CSPRNG key for this boot.'
    );
  }
  return crypto.randomBytes(32).toString('base64url');
})();

function getDataDir(): string {
  const custom = (process.env.ATTENDANCE_DATA_DIR || '').trim();
  return custom ? path.resolve(custom) : path.resolve(process.cwd(), '.tmp_attendance');
}

function getCapturesDir(dataDir: string): string {
  return path.join(dataDir, 'captures');
}

function ensureDirSecure(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true, mode: 0o700 });
  }
}

function formatIstDateTime(ms: number): {
  dateKeyIst: string;
  timeMinutesIst: number;
  labelIst: string;
  isoUtc: string;
} {
  const isoUtc = new Date(ms).toISOString();
  const dateFmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const timeFmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const labelFmt = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
  const dateKeyIst = dateFmt.format(new Date(ms)); // YYYY-MM-DD
  const hhmm = timeFmt.format(new Date(ms));
  const [hh, mm] = hhmm.split(':').map((n) => parseInt(n, 10) || 0);
  return {
    dateKeyIst,
    timeMinutesIst: hh * 60 + mm,
    labelIst: `${labelFmt.format(new Date(ms))} IST`,
    isoUtc,
  };
}

function parseHhMm(raw: string, fallback: number): number {
  const m = String(raw || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallback;
  const hh = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return fallback;
  return hh * 60 + mm;
}

function isWithinWindow(minutesNow: number, startHhMm: string, endHhMm: string): boolean {
  const start = parseHhMm(startHhMm, 0);
  const end = parseHhMm(endHhMm, 1439);
  if (start <= end) {
    return minutesNow >= start && minutesNow <= end;
  }
  return minutesNow >= start || minutesNow <= end;
}

function sha256Hex(value: string | Buffer): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function hmacOtp(otp: string, salt: string, sessionId: string, employeeId: string): string {
  return crypto
    .createHmac('sha256', EPHEMERAL_SIGNING_SECRET)
    .update(`${salt}:${sessionId}:${employeeId}:${otp}`)
    .digest('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    const ba = Buffer.from(a, 'hex');
    const bb = Buffer.from(b, 'hex');
    if (ba.length !== bb.length) return false;
    return crypto.timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '••••';
  return `${digits.slice(0, 2)}••••••${digits.slice(-4)}`;
}

function cleanStr(raw: unknown, maxLen = 200): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, maxLen);
}

function isValidHhMm(raw: unknown): raw is string {
  return typeof raw === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(raw.trim());
}

function getFaceProviderConfig(): {
  provider: FaceProviderId;
  configured: boolean;
  azureEndpoint?: string;
  azureKey?: string;
  faceppKey?: string;
  faceppSecret?: string;
} {
  const requested = (process.env.FACE_PROVIDER || '').trim().toLowerCase();
  const azureEndpoint = (process.env.AZURE_FACE_ENDPOINT || '').trim().replace(/\/+$/, '');
  const azureKey = (process.env.AZURE_FACE_KEY || '').trim();
  const faceppKey = (process.env.FACEPP_API_KEY || '').trim();
  const faceppSecret = (process.env.FACEPP_API_SECRET || '').trim();

  if (requested === 'azure-face' || (!requested && azureEndpoint && azureKey)) {
    if (azureEndpoint && azureKey && /^https:\/\//i.test(azureEndpoint)) {
      return { provider: 'azure-face', configured: true, azureEndpoint, azureKey };
    }
  }
  if (requested === 'facepp' || (!requested && faceppKey && faceppSecret)) {
    if (faceppKey && faceppSecret) {
      return { provider: 'facepp', configured: true, faceppKey, faceppSecret };
    }
  }
  return { provider: 'none', configured: false };
}

function parseValidatedImageDataUrl(raw: unknown):
  | { ok: true; buffer: Buffer; mime: 'image/jpeg' | 'image/png'; ext: '.jpg' | '.png' }
  | { ok: false; error: string } {
  if (typeof raw !== 'string' || raw.length < 100) {
    return { ok: false, error: 'Missing live webcam image data.' };
  }
  const m = raw.match(/^data:(image\/(?:jpeg|png));base64,([A-Za-z0-9+/=\r\n]+)$/);
  if (!m) {
    return { ok: false, error: 'Only JPEG or PNG live camera captures are accepted.' };
  }
  const mime = m[1] as 'image/jpeg' | 'image/png';
  const buffer = Buffer.from(m[2].replace(/\s+/g, ''), 'base64');
  if (buffer.length < 256 || buffer.length > MAX_CAPTURE_BYTES) {
    return { ok: false, error: 'Captured image size must be between 256 bytes and 4 MB.' };
  }
  // Magic-byte validation to block disguised non-image payloads
  const isJpeg =
    buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  if ((mime === 'image/jpeg' && !isJpeg) || (mime === 'image/png' && !isPng)) {
    return { ok: false, error: 'Image content does not match declared file format.' };
  }
  return {
    ok: true,
    buffer,
    mime,
    ext: mime === 'image/png' ? '.png' : '.jpg',
  };
}

function defaultStore(ownerEmails: string[]): AttendanceStoreData {
  const nowIso = new Date().toISOString();
  const envMatchThresh = parseFloat(process.env.FACE_MATCH_THRESHOLD || '');
  const envLiveThresh = parseFloat(process.env.FACE_LIVENESS_THRESHOLD || '');
  return {
    employees: [],
    devices: [],
    qrSessions: [],
    otpRateLimits: {},
    captures: {},
    usedPhotoHashes: {},
    verificationLogs: [],
    records: [],
    corrections: [],
    schedules: [
      {
        id: 'shift-flagship-main',
        name: 'Flagship Parlor Shift (10:00 AM - 08:00 PM)',
        shiftStartIst: '10:00',
        shiftEndIst: '20:00',
        checkInWindowStartIst: '08:30',
        checkInWindowEndIst: '13:00',
        checkOutWindowStartIst: '17:00',
        checkOutWindowEndIst: '23:30',
        lateGraceMinutes: 15,
        halfDayThresholdMinutes: 180,
        overtimeStartsAfterMinutes: 30,
        weeklyOffDays: [0],
      },
      {
        id: 'shift-morning-kitchen',
        name: 'Morning Kitchen Prep (07:30 AM - 04:30 PM)',
        shiftStartIst: '07:30',
        shiftEndIst: '16:30',
        checkInWindowStartIst: '06:30',
        checkInWindowEndIst: '10:30',
        checkOutWindowStartIst: '15:00',
        checkOutWindowEndIst: '19:30',
        lateGraceMinutes: 10,
        halfDayThresholdMinutes: 180,
        overtimeStartsAfterMinutes: 30,
        weeklyOffDays: [0],
      },
    ],
    policy: {
      qrExpirySeconds: 30,
      otpExpirySeconds: 120,
      otpMaxAttempts: 3,
      otpResendCooldownSeconds: 30,
      otpMaxPerHour: 5,
      faceMatchThreshold: Number.isFinite(envMatchThresh) && envMatchThresh > 0 && envMatchThresh <= 1 ? envMatchThresh : 0.72,
      faceLivenessThreshold: Number.isFinite(envLiveThresh) && envLiveThresh > 0 && envLiveThresh <= 1 ? envLiveThresh : 0.75,
      biometricRetentionDays: 90,
      requireBiometricConsent: true,
      allowAlternativeNonBiometric: true,
      allowAdminManualOutsideWindow: true,
      enforceStrictAttendanceWindows: true,
      privacyNoticeVersion: 'v1.0-2026',
      updatedAtIso: nowIso,
      updatedByEmail: ownerEmails[0] || 'system',
    },
    consentRecords: [],
    auditLogs: [],
    bonusPolicy: {
      id: 'bonus-default',
      name: 'Standard Monthly Attendance & Performance Policy',
      perfectAttendanceBonus: 1500,
      maxLateDaysForBonus: 1,
      overtimeHourlyRateMultiplier: 1.5,
      latePenaltyPerIncident: 100,
      absentDeductionPerDayFactor: 1.0,
      halfDayDeductionFactor: 0.5,
      updatedAtIso: nowIso,
    },
    salaryAdjustments: [],
    payrollRecords: [],
    approvedLeaves: [],
    businessSettings: {
      businessName: 'One More Scoop',
      outletName: 'Renukoot Flagship (Hindalco Mall)',
      enforceSingleActivePc: true,
      superAdminAlertEmails: [...ownerEmails],
    },
  };
}

function daysInMonth(year: number, month1Based: number): number {
  return new Date(year, month1Based, 0).getDate();
}

export function createAttendanceRouter(deps: AttendanceRouterDeps): Router {
  const router = Router();
  const dataDir = getDataDir();
  const capturesDir = getCapturesDir(dataDir);
  const storePath = path.join(dataDir, 'store.json');

  ensureDirSecure(dataDir);
  ensureDirSecure(capturesDir);

  let store: AttendanceStoreData = (() => {
    try {
      if (fs.existsSync(storePath)) {
        const parsed = JSON.parse(fs.readFileSync(storePath, 'utf8')) as Partial<AttendanceStoreData>;
        const base = defaultStore(deps.bootstrappedOwnerEmails);
        return {
          ...base,
          ...parsed,
          policy: { ...base.policy, ...(parsed.policy || {}) },
          bonusPolicy: { ...base.bonusPolicy, ...(parsed.bonusPolicy || {}) },
          businessSettings: { ...base.businessSettings, ...(parsed.businessSettings || {}) },
        };
      }
    } catch (err) {
      console.error('[attendance] Failed to read existing store.json, starting fresh:', err);
    }
    return defaultStore(deps.bootstrappedOwnerEmails);
  })();

  function persistStore(): void {
    ensureDirSecure(dataDir);
    const tmpPath = `${storePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), { mode: 0o600 });
    fs.renameSync(tmpPath, storePath);
  }

  function appendAudit(params: {
    actor: VerifiedStaffUser;
    action: string;
    entityType: string;
    entityId: string;
    summary: string;
    previousValue?: string;
    newValue?: string;
    deviceId?: string;
  }): void {
    const entry: StoredAuditLog = {
      id: `aud_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      actorUid: params.actor.uid,
      actorEmail: params.actor.email,
      actorRole: params.actor.role,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      summary: params.summary,
      previousValue: params.previousValue,
      newValue: params.newValue,
      deviceId: params.deviceId,
      serverTimestampIso: new Date().toISOString(),
      immutable: true,
    };
    store.auditLogs.unshift(entry);
    if (store.auditLogs.length > 5000) {
      store.auditLogs = store.auditLogs.slice(0, 5000);
    }
  }

  function appendVerificationLog(params: {
    sessionId: string;
    employeeId?: string;
    employeeCode?: string;
    deviceId: string;
    step: StoredVerificationLog['step'];
    result: StoredVerificationLog['result'];
    message: string;
  }): void {
    store.verificationLogs.unshift({
      id: `vlog_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      ...params,
      createdAtIso: new Date().toISOString(),
    });
    if (store.verificationLogs.length > 3000) {
      store.verificationLogs = store.verificationLogs.slice(0, 3000);
    }
  }

  function sanitizeDevice(d: StoredDevice) {
    const { tokenHash: _hidden, ...safe } = d;
    return safe;
  }

  function sanitizeQrSession(s: StoredQrSession) {
    const { otpHash: _h, otpSalt: _s, ...safe } = s;
    return safe;
  }

  function expireStaleSessions(nowMs: number): void {
    let dirty = false;
    for (const s of store.qrSessions) {
      const effectiveScanDeadline = s.formGraceExpiresAtMs
        ? Math.max(s.expiresAtMs, s.formGraceExpiresAtMs)
        : s.expiresAtMs;
      if (
        (s.status === 'ACTIVE' || s.status === 'OTP_SENT') &&
        !s.used &&
        !s.otpVerifiedAtMs &&
        nowMs > effectiveScanDeadline &&
        !(s.status === 'OTP_SENT' && s.otpExpiresAtMs && nowMs <= s.otpExpiresAtMs)
      ) {
        s.status = 'EXPIRED';
        s.otpHash = undefined;
        s.otpSalt = undefined;
        dirty = true;
      }
    }
    if (dirty) persistStore();
  }

  function runScheduledCleanup(): void {
    const nowMs = Date.now();
    let changed = false;
    // Purge old expired QR sessions (> 24 hours old) to minimize memory/disk bloat
    const beforeQr = store.qrSessions.length;
    store.qrSessions = store.qrSessions.filter((s) => nowMs - s.createdAtMs < 24 * 60 * 60 * 1000);
    if (store.qrSessions.length !== beforeQr) changed = true;

    // Purge expired OTP rate-limit timestamps (> 1 hour)
    for (const [key, list] of Object.entries(store.otpRateLimits)) {
      const kept = list.filter((ts) => nowMs - ts < 60 * 60 * 1000);
      if (kept.length !== list.length) {
        changed = true;
        if (kept.length === 0) delete store.otpRateLimits[key];
        else store.otpRateLimits[key] = kept;
      }
    }

    // Purge expired biometric capture files past retention policy
    const resolvedBase = path.resolve(capturesDir);
    for (const [capId, meta] of Object.entries(store.captures)) {
      if (meta.purpose === 'LIVE_ATTENDANCE' && nowMs > meta.expiresAtMs) {
        const target = path.resolve(capturesDir, meta.filename);
        if (target.startsWith(`${resolvedBase}${path.sep}`) && fs.existsSync(target)) {
          try {
            fs.unlinkSync(target);
          } catch {
            // ignore unlink errors
          }
        }
        delete store.captures[capId];
        changed = true;
      }
    }
    if (changed) persistStore();
  }

  // Run cleanup hourly (unref so it never blocks shutdown)
  const cleanupTimer = setInterval(runScheduledCleanup, 60 * 60 * 1000);
  if (typeof cleanupTimer.unref === 'function') cleanupTimer.unref();

  function verifyDeviceHeader(req: Request):
    | { ok: true; device: StoredDevice }
    | { ok: false; status: number; error: string } {
    const deviceId = cleanStr(req.headers['x-attendance-device-id'], 80);
    const deviceToken = cleanStr(req.headers['x-attendance-device-token'], 200);
    if (!deviceId || !deviceToken) {
      return {
        ok: false,
        status: 403,
        error: 'Authorized Admin PC credentials are required. Register and pair this PC first.',
      };
    }
    const found = store.devices.find((d) => d.deviceId === deviceId);
    if (!found) {
      return {
        ok: false,
        status: 403,
        error: 'This device is not registered as an authorized attendance PC.',
      };
    }
    if (found.status !== 'ACTIVE') {
      return {
        ok: false,
        status: 403,
        error: `This attendance PC is currently ${found.status}. Contact Store Owner.`,
      };
    }
    const candidateHash = sha256Hex(deviceToken);
    if (!safeEqualHex(candidateHash, found.tokenHash)) {
      return {
        ok: false,
        status: 403,
        error: 'Invalid device authorization token for this PC.',
      };
    }
    found.lastSeenAtIso = new Date().toISOString();
    return { ok: true, device: found };
  }

  async function requireAdminAuth(req: Request, res: Response, ownerOnly = false): Promise<VerifiedStaffUser | null> {
    const auth = await deps.verifyStaffRequest(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, error: auth.error });
      return null;
    }
    if (ownerOnly && !auth.isOwner) {
      res.status(403).json({ ok: false, error: 'Store Owner privilege is required for this action.' });
      return null;
    }
    if (!ADMIN_APPROVER_ROLES.has(auth.role) && !auth.isOwner) {
      res.status(403).json({
        ok: false,
        error: 'Only Store Owner or authorized Outlet Manager can perform attendance approvals.',
      });
      return null;
    }
    return auth;
  }

  function checkDayAttendanceState(
    employeeId: string,
    dateKeyIst: string,
    attendanceType: AttendanceType
  ): { ok: true } | { ok: false; error: string } {
    const dayRecords = store.records
      .filter((r) => r.employeeId === employeeId && r.dateKeyIst === dateKeyIst)
      .sort((a, b) => a.serverTimestampMs - b.serverTimestampMs);
    const hasCheckIn = dayRecords.some((r) => r.attendanceType === 'CHECK_IN');
    const hasCheckOut = dayRecords.some((r) => r.attendanceType === 'CHECK_OUT');

    if (attendanceType === 'CHECK_IN') {
      if (hasCheckIn && !hasCheckOut) {
        return {
          ok: false,
          error: 'Duplicate Check-In blocked: employee already has an active Check-In today.',
        };
      }
      if (hasCheckIn && hasCheckOut) {
        return {
          ok: false,
          error: 'Duplicate Check-In blocked: employee has already completed Check-In and Check-Out today.',
        };
      }
      return { ok: true };
    }

    // CHECK_OUT
    if (!hasCheckIn) {
      return {
        ok: false,
        error: 'Check-Out blocked: no active Check-In found for this employee today.',
      };
    }
    if (hasCheckOut) {
      return {
        ok: false,
        error: 'Duplicate Check-Out blocked: employee has already checked out today.',
      };
    }
    return { ok: true };
  }

  function computeLateAndOvertime(
    employee: StoredEmployee,
    attendanceType: AttendanceType,
    timeMinutesIst: number
  ): {
    lateMinutes: number;
    overtimeMinutes: number;
    dayOutcome: 'PRESENT' | 'LATE' | 'HALF_DAY';
    windowOpen: boolean;
  } {
    const schedule =
      store.schedules.find((s) => s.id === employee.scheduleId) ?? store.schedules[0];
    if (!schedule) {
      return { lateMinutes: 0, overtimeMinutes: 0, dayOutcome: 'PRESENT', windowOpen: true };
    }
    if (attendanceType === 'CHECK_IN') {
      const windowOpen = isWithinWindow(
        timeMinutesIst,
        schedule.checkInWindowStartIst,
        schedule.checkInWindowEndIst
      );
      const shiftStart = parseHhMm(schedule.shiftStartIst, 600);
      const diff = timeMinutesIst - (shiftStart + schedule.lateGraceMinutes);
      const lateMinutes = diff > 0 ? diff : 0;
      const dayOutcome =
        lateMinutes >= schedule.halfDayThresholdMinutes
          ? 'HALF_DAY'
          : lateMinutes > 0
            ? 'LATE'
            : 'PRESENT';
      return { lateMinutes, overtimeMinutes: 0, dayOutcome, windowOpen };
    }
    const windowOpen = isWithinWindow(
      timeMinutesIst,
      schedule.checkOutWindowStartIst,
      schedule.checkOutWindowEndIst
    );
    const shiftEnd = parseHhMm(schedule.shiftEndIst, 1200);
    const rawOt = timeMinutesIst - (shiftEnd + schedule.overtimeStartsAfterMinutes);
    return {
      lateMinutes: 0,
      overtimeMinutes: rawOt > 0 ? rawOt : 0,
      dayOutcome: 'PRESENT',
      windowOpen,
    };
  }

  async function sendRealWhatsAppOtp(params: {
    phone: string;
    otp: string;
    employeeName: string;
    attendanceType: AttendanceType;
  }): Promise<{ ok: true; messageId?: string } | { ok: false; configured: boolean; error: string }> {
    const waCfg = deps.getWhatsAppConfig();
    if (!waCfg) {
      return {
        ok: false,
        configured: false,
        error:
          'WhatsApp Business Cloud API is NOT CONFIGURED on the server. Set WHATSAPP_CLOUD_TOKEN and WHATSAPP_PHONE_NUMBER_ID to enable real OTP delivery.',
      };
    }

    const otpTemplate = (process.env.WHATSAPP_OTP_TEMPLATE_NAME || '').trim();
    const otpLang = (process.env.WHATSAPP_OTP_TEMPLATE_LANG || 'en').trim() || 'en';
    const typeLabel = params.attendanceType === 'CHECK_IN' ? 'Check-In' : 'Check-Out';

    const payload = otpTemplate
      ? {
          messaging_product: 'whatsapp',
          to: params.phone,
          type: 'template',
          template: {
            name: otpTemplate,
            language: { code: otpLang },
            components: [
              {
                type: 'body',
                parameters: [{ type: 'text', text: params.otp }],
              },
              {
                type: 'button',
                sub_type: 'url',
                index: '0',
                parameters: [{ type: 'text', text: params.otp }],
              },
            ],
          },
        }
      : {
          messaging_product: 'whatsapp',
          to: params.phone,
          type: 'text',
          text: {
            preview_url: false,
            body: `${store.businessSettings.businessName} Attendance OTP (${typeLabel}): ${params.otp}. Valid for ${Math.round(store.policy.otpExpirySeconds / 60)} minutes. Enter this code ONLY on the shop Admin PC. Do not share it.`,
          },
        };

    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(waCfg.phoneNumberId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${waCfg.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      }
    );

    const json = (await res.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string };
    };

    if (!res.ok) {
      return {
        ok: false,
        configured: true,
        error:
          json.error?.message ||
          `WhatsApp Cloud API rejected OTP delivery (HTTP ${res.status}).`,
      };
    }

    return { ok: true, messageId: json.messages?.[0]?.id };
  }

  function saveCaptureToDisk(params: {
    buffer: Buffer;
    mime: 'image/jpeg' | 'image/png';
    ext: '.jpg' | '.png';
    purpose: StoredCaptureMeta['purpose'];
    employeeId?: string;
    sessionId?: string;
    rejectReplay?: boolean;
  }): { ok: true; meta: StoredCaptureMeta } | { ok: false; status: number; error: string } {
    const sha256 = sha256Hex(params.buffer);
    if (params.rejectReplay && store.usedPhotoHashes[sha256]) {
      return {
        ok: false,
        status: 409,
        error:
          'Photo replay blocked: this exact image hash has already been used in an earlier attendance capture. Capture a fresh live webcam frame.',
      };
    }
    const id = `cap_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
    const filename = `${id}${params.ext}`;
    const target = path.resolve(capturesDir, filename);
    const base = path.resolve(capturesDir);
    if (!target.startsWith(`${base}${path.sep}`)) {
      return { ok: false, status: 400, error: 'Invalid capture path.' };
    }
    ensureDirSecure(capturesDir);
    fs.writeFileSync(target, params.buffer, { mode: 0o600 });

    const nowMs = Date.now();
    const retentionMs = Math.max(7, store.policy.biometricRetentionDays) * 24 * 60 * 60 * 1000;
    const meta: StoredCaptureMeta = {
      id,
      filename,
      mime: params.mime,
      sha256,
      purpose: params.purpose,
      employeeId: params.employeeId,
      sessionId: params.sessionId,
      createdAtMs: nowMs,
      createdAtIso: new Date(nowMs).toISOString(),
      expiresAtMs: nowMs + retentionMs,
    };
    store.captures[id] = meta;
    if (params.purpose === 'LIVE_ATTENDANCE') {
      store.usedPhotoHashes[sha256] = id;
    }
    return { ok: true, meta };
  }

  function loadCaptureBuffer(captureId: string): { buffer: Buffer; mime: string } | null {
    if (!CAPTURE_ID_RE.test(captureId)) return null;
    const meta = store.captures[captureId];
    if (!meta) return null;
    const target = path.resolve(capturesDir, meta.filename);
    const base = path.resolve(capturesDir);
    if (!target.startsWith(`${base}${path.sep}`) || !fs.existsSync(target)) return null;
    return { buffer: fs.readFileSync(target), mime: meta.mime };
  }

  async function runFaceVerificationAdapter(params: {
    enrolledCaptureId: string;
    liveCaptureId: string;
  }): Promise<{
    configured: boolean;
    provider: FaceProviderId;
    faceStatus: FaceStatus;
    livenessStatus: FaceStatus;
    matchScore: number | null;
    livenessScore: number | null;
    message: string;
  }> {
    const cfg = getFaceProviderConfig();
    if (!cfg.configured || cfg.provider === 'none') {
      return {
        configured: false,
        provider: 'none',
        faceStatus: 'MANUAL_REVIEW_REQUIRED',
        livenessStatus: 'NOT_CONFIGURED',
        matchScore: null,
        livenessScore: null,
        message:
          'Automated Face Match & Liveness provider is NOT CONFIGURED (set FACE_PROVIDER with Azure Face or Face++ credentials). Use documented Admin Manual Review with reason.',
      };
    }

    const enrolled = loadCaptureBuffer(params.enrolledCaptureId);
    const live = loadCaptureBuffer(params.liveCaptureId);
    if (!enrolled || !live) {
      return {
        configured: true,
        provider: cfg.provider,
        faceStatus: 'MANUAL_REVIEW_REQUIRED',
        livenessStatus: 'MANUAL_REVIEW_REQUIRED',
        matchScore: null,
        livenessScore: null,
        message: 'Enrolled reference photo or live capture is missing on server. Manual review required.',
      };
    }

    try {
      if (cfg.provider === 'facepp' && cfg.faceppKey && cfg.faceppSecret) {
        const form = new FormData();
        form.append('api_key', cfg.faceppKey);
        form.append('api_secret', cfg.faceppSecret);
        form.append('image_base64_1', enrolled.buffer.toString('base64'));
        form.append('image_base64_2', live.buffer.toString('base64'));

        const compareRes = await fetch('https://api-us.faceplusplus.com/facepp/v3/compare', {
          method: 'POST',
          body: form,
        });
        const compareJson = (await compareRes.json().catch(() => ({}))) as {
          confidence?: number;
          error_message?: string;
        };
        if (!compareRes.ok || typeof compareJson.confidence !== 'number') {
          return {
            configured: true,
            provider: 'facepp',
            faceStatus: 'MANUAL_REVIEW_REQUIRED',
            livenessStatus: 'NOT_CONFIGURED',
            matchScore: null,
            livenessScore: null,
            message: compareJson.error_message || `Face++ verification returned HTTP ${compareRes.status}.`,
          };
        }
        const matchScore = Math.round((compareJson.confidence / 100) * 1000) / 1000;
        const facePassed = matchScore >= store.policy.faceMatchThreshold;
        return {
          configured: true,
          provider: 'facepp',
          faceStatus: facePassed ? 'VERIFIED' : 'FAILED',
          // Face++ v3 /compare does not provide certified anti-spoofing liveness — stay strictly honest
          livenessStatus: 'NOT_CONFIGURED',
          matchScore,
          livenessScore: null,
          message: facePassed
            ? `Face++ match confidence ${(matchScore * 100).toFixed(1)}% met threshold ${(store.policy.faceMatchThreshold * 100).toFixed(0)}%. Note: Face++ v3 /compare does not return certified passive liveness; Admin visual confirmation required.`
            : `Face++ match confidence ${(matchScore * 100).toFixed(1)}% is below required threshold ${(store.policy.faceMatchThreshold * 100).toFixed(0)}%.`,
        };
      }

      if (cfg.provider === 'azure-face' && cfg.azureEndpoint && cfg.azureKey) {
        const detect = async (buf: Buffer): Promise<string | null> => {
          const dRes = await fetch(
            `${cfg.azureEndpoint}/face/v1.0/detect?returnFaceId=true&recognitionModel=recognition_04&detectionModel=detection_03`,
            {
              method: 'POST',
              headers: {
                'Ocp-Apim-Subscription-Key': cfg.azureKey!,
                'Content-Type': 'application/octet-stream',
              },
              body: new Uint8Array(buf),
            }
          );
          if (!dRes.ok) return null;
          const arr = (await dRes.json().catch(() => [])) as Array<{ faceId?: string }>;
          return arr[0]?.faceId || null;
        };
        const [faceId1, faceId2] = await Promise.all([detect(enrolled.buffer), detect(live.buffer)]);
        if (!faceId1 || !faceId2) {
          return {
            configured: true,
            provider: 'azure-face',
            faceStatus: 'FAILED',
            livenessStatus: 'NOT_CONFIGURED',
            matchScore: null,
            livenessScore: null,
            message: 'Azure Face could not detect a single clear face in the enrolled or live capture.',
          };
        }
        const vRes = await fetch(`${cfg.azureEndpoint}/face/v1.0/verify`, {
          method: 'POST',
          headers: {
            'Ocp-Apim-Subscription-Key': cfg.azureKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ faceId1, faceId2 }),
        });
        const vJson = (await vRes.json().catch(() => ({}))) as {
          isIdentical?: boolean;
          confidence?: number;
          error?: { message?: string };
        };
        if (!vRes.ok || typeof vJson.confidence !== 'number') {
          return {
            configured: true,
            provider: 'azure-face',
            faceStatus: 'MANUAL_REVIEW_REQUIRED',
            livenessStatus: 'NOT_CONFIGURED',
            matchScore: null,
            livenessScore: null,
            message: vJson.error?.message || `Azure Face verify failed (HTTP ${vRes.status}).`,
          };
        }
        const matchScore = Math.round(vJson.confidence * 1000) / 1000;
        const facePassed = matchScore >= store.policy.faceMatchThreshold;
        return {
          configured: true,
          provider: 'azure-face',
          faceStatus: facePassed ? 'VERIFIED' : 'FAILED',
          // Dedicated Azure Face Liveness Session requires separate client SDK & approval
          livenessStatus: 'NOT_CONFIGURED',
          matchScore,
          livenessScore: null,
          message: facePassed
            ? `Azure Face match ${(matchScore * 100).toFixed(1)}% verified. Passive liveness SDK session not attached; Admin visual confirmation required.`
            : `Azure Face match ${(matchScore * 100).toFixed(1)}% is below threshold ${(store.policy.faceMatchThreshold * 100).toFixed(0)}%.`,
        };
      }
    } catch (err) {
      console.error('[attendance] Face provider error:', err);
      return {
        configured: true,
        provider: cfg.provider,
        faceStatus: 'MANUAL_REVIEW_REQUIRED',
        livenessStatus: 'NOT_CONFIGURED',
        matchScore: null,
        livenessScore: null,
        message: 'External face verification provider was unreachable. Escalate to Admin manual review.',
      };
    }

    return {
      configured: false,
      provider: 'none',
      faceStatus: 'MANUAL_REVIEW_REQUIRED',
      livenessStatus: 'NOT_CONFIGURED',
      matchScore: null,
      livenessScore: null,
      message: 'Face provider configuration incomplete.',
    };
  }

  // Body size limit tailored to live webcam base64 captures (max ~6 MB JSON)
  router.use(express.json({ limit: '7mb' }));

  // -------------------------------------------------------------------------
  // 1. System Status & Readiness (Admin)
  // -------------------------------------------------------------------------
  router.get('/status', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res);
    if (!auth) return;

    const nowMs = Date.now();
    expireStaleSessions(nowMs);
    const ist = formatIstDateTime(nowMs);
    const waCfg = deps.getWhatsAppConfig();
    const faceCfg = getFaceProviderConfig();
    const otpTemplate = (process.env.WHATSAPP_OTP_TEMPLATE_NAME || '').trim();

    const headerDeviceId = cleanStr(req.headers['x-attendance-device-id'], 80);
    const headerDeviceToken = cleanStr(req.headers['x-attendance-device-token'], 200);
    let registeredDevice: ReturnType<typeof sanitizeDevice> | null = null;
    if (headerDeviceId && headerDeviceToken) {
      const candidate = store.devices.find(
        (d) =>
          d.deviceId === headerDeviceId &&
          d.status === 'ACTIVE' &&
          safeEqualHex(sha256Hex(headerDeviceToken), d.tokenHash)
      );
      if (candidate) registeredDevice = sanitizeDevice(candidate);
    }

    const defaultSchedule = store.schedules[0];
    const checkInWindowOpen = defaultSchedule
      ? isWithinWindow(ist.timeMinutesIst, defaultSchedule.checkInWindowStartIst, defaultSchedule.checkInWindowEndIst)
      : true;
    const checkOutWindowOpen = defaultSchedule
      ? isWithinWindow(ist.timeMinutesIst, defaultSchedule.checkOutWindowStartIst, defaultSchedule.checkOutWindowEndIst)
      : true;

    res.json({
      ok: true,
      serverNowMs: nowMs,
      serverNowIso: ist.isoUtc,
      serverNowIst: ist.labelIst,
      dateKeyIst: ist.dateKeyIst,
      whatsappConfigured: Boolean(waCfg),
      whatsappStatus: waCfg ? 'CONFIGURED' : 'NOT_CONFIGURED',
      whatsappTemplateMode: waCfg ? (otpTemplate ? 'TEMPLATE' : 'TEXT') : 'NONE',
      faceProviderConfigured: faceCfg.configured,
      faceProvider: faceCfg.provider,
      faceProviderStatus: faceCfg.configured ? 'CONFIGURED' : 'NOT_CONFIGURED',
      activeDeviceCount: store.devices.filter((d) => d.status === 'ACTIVE').length,
      registeredDevice,
      policy: store.policy,
      schedules: store.schedules,
      businessSettings: store.businessSettings,
      checkInWindowOpen,
      checkOutWindowOpen,
      currentRole: auth.role,
      isOwner: auth.isOwner,
      environmentNote:
        'Running live server-side verification in Express (/api/attendance). Deployable Firebase Cloud Functions v2 reference is included at /functions/src/index.ts for Blaze tier production deployment.',
    });
  });

  // -------------------------------------------------------------------------
  // 2. Registered Authorized Physical Admin PC Device Management
  // -------------------------------------------------------------------------
  router.get('/devices', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res);
    if (!auth) return;
    res.json({ ok: true, devices: store.devices.map(sanitizeDevice) });
  });

  router.post('/devices/register', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res, true);
    if (!auth) return;

    const label = cleanStr(req.body?.label, 80) || 'Shop Counter Admin PC';
    const outletName =
      cleanStr(req.body?.outletName, 120) || store.businessSettings.outletName;

    if (store.businessSettings.enforceSingleActivePc) {
      const existingActive = store.devices.find((d) => d.status === 'ACTIVE');
      if (existingActive) {
        res.status(409).json({
          ok: false,
          error: `Single-PC policy active: "${existingActive.label}" (${existingActive.deviceId}) is already ACTIVE. Suspend or revoke it before registering a new official PC.`,
        });
        return;
      }
    }

    const deviceId = `POS-PC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const rawDeviceToken = crypto.randomBytes(32).toString('base64url');
    const nowIso = new Date().toISOString();
    const record: StoredDevice = {
      id: `dev_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      deviceId,
      label,
      outletName,
      status: 'ACTIVE',
      registeredByUid: auth.uid,
      registeredByEmail: auth.email,
      registeredAtIso: nowIso,
      lastSeenAtIso: nowIso,
      tokenHash: sha256Hex(rawDeviceToken),
      tokenPrefix: rawDeviceToken.slice(0, 6),
    };
    store.devices.unshift(record);
    appendAudit({
      actor: auth,
      action: 'DEVICE_REGISTERED',
      entityType: 'attendanceDevices',
      entityId: deviceId,
      summary: `Registered official attendance PC "${label}" (${deviceId}) at ${outletName}`,
      newValue: JSON.stringify({ deviceId, label, outletName, status: 'ACTIVE' }),
      deviceId,
    });
    persistStore();

    // Return plaintext deviceToken ONCE so the physical PC can store it locally during pairing
    res.status(201).json({
      ok: true,
      device: sanitizeDevice(record),
      deviceToken: rawDeviceToken,
    });
  });

  router.patch('/devices/:deviceId', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res, true);
    if (!auth) return;

    const deviceId = cleanStr(req.params.deviceId, 80);
    const nextStatus = cleanStr(req.body?.status, 20) as DeviceStatus;
    const note = cleanStr(req.body?.note, 240);
    if (!['ACTIVE', 'SUSPENDED', 'REVOKED'].includes(nextStatus)) {
      res.status(400).json({ ok: false, error: 'Status must be ACTIVE, SUSPENDED, or REVOKED.' });
      return;
    }

    const found = store.devices.find((d) => d.deviceId === deviceId);
    if (!found) {
      res.status(404).json({ ok: false, error: 'Attendance device not found.' });
      return;
    }
    if (found.status === 'REVOKED' && nextStatus === 'ACTIVE') {
      res.status(400).json({
        ok: false,
        error: 'Revoked devices cannot be reactivated. Register a fresh device credential.',
      });
      return;
    }
    if (nextStatus === 'ACTIVE' && store.businessSettings.enforceSingleActivePc) {
      const otherActive = store.devices.find((d) => d.status === 'ACTIVE' && d.deviceId !== deviceId);
      if (otherActive) {
        res.status(409).json({
          ok: false,
          error: `Cannot activate: "${otherActive.label}" (${otherActive.deviceId}) is already ACTIVE.`,
        });
        return;
      }
    }

    const prevStatus = found.status;
    found.status = nextStatus;
    if (note) found.statusNote = note;
    if (nextStatus === 'REVOKED') {
      found.revokedAtIso = new Date().toISOString();
      // Invalidate any open QR sessions tied to this revoked PC
      for (const s of store.qrSessions) {
        if (s.deviceId === deviceId && !s.used) {
          s.status = 'CANCELLED';
          s.cancelledAtMs = Date.now();
        }
      }
    }
    appendAudit({
      actor: auth,
      action: `DEVICE_${nextStatus}`,
      entityType: 'attendanceDevices',
      entityId: deviceId,
      summary: `Changed device ${deviceId} status from ${prevStatus} to ${nextStatus}${note ? `: ${note}` : ''}`,
      previousValue: prevStatus,
      newValue: nextStatus,
      deviceId,
    });
    persistStore();
    res.json({ ok: true, device: sanitizeDevice(found) });
  });

  // -------------------------------------------------------------------------
  // 3. Employees & Biometric Consent Management
  // -------------------------------------------------------------------------
  router.get('/employees', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res);
    if (!auth) return;
    res.json({
      ok: true,
      employees: store.employees,
      consentRecords: store.consentRecords,
    });
  });

  router.post('/employees', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res, true);
    if (!auth) return;

    const name = cleanStr(req.body?.name, 100);
    const employeeCode = cleanStr(req.body?.employeeCode, 30).toUpperCase();
    const whatsappPhone = deps.normalizeWhatsAppPhone(req.body?.whatsappPhone);
    const role = cleanStr(req.body?.role, 60) || 'Staff';
    const outletName =
      cleanStr(req.body?.outletName, 120) || store.businessSettings.outletName;
    const scheduleId =
      cleanStr(req.body?.scheduleId, 60) || store.schedules[0]?.id || 'shift-flagship-main';
    const email = cleanStr(req.body?.email, 120).toLowerCase() || undefined;
    const linkedStaffId = cleanStr(req.body?.linkedStaffId, 80) || undefined;
    const baseMonthlySalary = Math.max(0, Number(req.body?.baseMonthlySalary) || 0);
    const alternativeVerificationAllowed = Boolean(req.body?.alternativeVerificationAllowed ?? true);

    if (!name || name.length < 2) {
      res.status(400).json({ ok: false, error: 'Employee full name is required.' });
      return;
    }
    if (!employeeCode || !/^[A-Z0-9_-]{3,24}$/.test(employeeCode)) {
      res.status(400).json({
        ok: false,
        error: 'Employee ID/Code must be 3–24 uppercase letters, numbers, hyphens, or underscores.',
      });
      return;
    }
    if (!whatsappPhone) {
      res.status(400).json({ ok: false, error: 'Valid registered WhatsApp phone number is required.' });
      return;
    }
    if (store.employees.some((e) => e.employeeCode === employeeCode)) {
      res.status(409).json({ ok: false, error: `Employee code ${employeeCode} already exists.` });
      return;
    }
    if (store.employees.some((e) => e.whatsappPhone === whatsappPhone)) {
      res.status(409).json({
        ok: false,
        error: 'This WhatsApp phone number is already registered to another employee.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const emp: StoredEmployee = {
      id: `emp_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      employeeCode,
      linkedStaffId,
      name,
      email,
      whatsappPhone,
      role,
      outletName,
      scheduleId,
      baseMonthlySalary,
      active: true,
      biometricConsentGranted: false,
      alternativeVerificationAllowed,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    store.employees.push(emp);
    appendAudit({
      actor: auth,
      action: 'EMPLOYEE_CREATED',
      entityType: 'employees',
      entityId: emp.id,
      summary: `Enrolled employee ${emp.name} (${emp.employeeCode}) for QR attendance`,
      newValue: JSON.stringify({ employeeCode, name, role, outletName, whatsappPhone: maskPhone(whatsappPhone) }),
    });
    persistStore();
    res.status(201).json({ ok: true, employee: emp });
  });

  router.patch('/employees/:id', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res, true);
    if (!auth) return;

    const emp = store.employees.find((e) => e.id === req.params.id);
    if (!emp) {
      res.status(404).json({ ok: false, error: 'Employee not found.' });
      return;
    }

    const prevSnapshot = JSON.stringify({
      active: emp.active,
      role: emp.role,
      scheduleId: emp.scheduleId,
      baseMonthlySalary: emp.baseMonthlySalary,
      alternativeVerificationAllowed: emp.alternativeVerificationAllowed,
    });

    if (typeof req.body?.active === 'boolean') emp.active = req.body.active;
    if (typeof req.body?.alternativeVerificationAllowed === 'boolean') {
      emp.alternativeVerificationAllowed = req.body.alternativeVerificationAllowed;
    }
    if (req.body?.name) emp.name = cleanStr(req.body.name, 100);
    if (req.body?.role) emp.role = cleanStr(req.body.role, 60);
    if (req.body?.outletName) emp.outletName = cleanStr(req.body.outletName, 120);
    if (req.body?.scheduleId && store.schedules.some((s) => s.id === req.body.scheduleId)) {
      emp.scheduleId = req.body.scheduleId;
    }
    if (req.body?.baseMonthlySalary !== undefined) {
      emp.baseMonthlySalary = Math.max(0, Number(req.body.baseMonthlySalary) || 0);
    }
    if (req.body?.whatsappPhone) {
      const norm = deps.normalizeWhatsAppPhone(req.body.whatsappPhone);
      if (!norm) {
        res.status(400).json({ ok: false, error: 'Invalid WhatsApp phone number.' });
        return;
      }
      if (store.employees.some((e) => e.id !== emp.id && e.whatsappPhone === norm)) {
        res.status(409).json({ ok: false, error: 'WhatsApp number already used by another employee.' });
        return;
      }
      emp.whatsappPhone = norm;
    }
    emp.updatedAtIso = new Date().toISOString();

    appendAudit({
      actor: auth,
      action: 'EMPLOYEE_UPDATED',
      entityType: 'employees',
      entityId: emp.id,
      summary: `Updated attendance profile for ${emp.name} (${emp.employeeCode})`,
      previousValue: prevSnapshot,
      newValue: JSON.stringify({
        active: emp.active,
        role: emp.role,
        scheduleId: emp.scheduleId,
        baseMonthlySalary: emp.baseMonthlySalary,
        alternativeVerificationAllowed: emp.alternativeVerificationAllowed,
      }),
    });
    persistStore();
    res.json({ ok: true, employee: emp });
  });

  // Record explicit Biometric Consent or Alternative Non-Biometric Preference
  router.post('/employees/:id/consent', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res);
    if (!auth) return;

    const emp = store.employees.find((e) => e.id === req.params.id);
    if (!emp) {
      res.status(404).json({ ok: false, error: 'Employee not found.' });
      return;
    }

    const consentGranted = Boolean(req.body?.consentGranted);
    const alternativeProcedureRequested = Boolean(req.body?.alternativeProcedureRequested);
    const signedByName = cleanStr(req.body?.signedByName, 100);
    const notes = cleanStr(req.body?.notes, 300) || undefined;

    if (!signedByName || signedByName.length < 2) {
      res.status(400).json({
        ok: false,
        error: 'Employee acknowledgement name/signature is required.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const consent: StoredConsent = {
      id: `con_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      employeeId: emp.id,
      employeeCode: emp.employeeCode,
      employeeName: emp.name,
      consentGranted,
      alternativeProcedureRequested,
      noticeVersion: store.policy.privacyNoticeVersion,
      retentionDaysAgreed: store.policy.biometricRetentionDays,
      signedByName,
      recordedByUid: auth.uid,
      recordedByEmail: auth.email,
      notes,
      recordedAtIso: nowIso,
    };

    // If consent withdrawn, clear enrolled reference image from active disk immediately
    if (!consentGranted && emp.enrolledFaceCaptureId) {
      const oldMeta = store.captures[emp.enrolledFaceCaptureId];
      if (oldMeta) {
        const target = path.resolve(capturesDir, oldMeta.filename);
        if (target.startsWith(`${path.resolve(capturesDir)}${path.sep}`) && fs.existsSync(target)) {
          try {
            fs.unlinkSync(target);
          } catch {
            // ignore
          }
        }
        delete store.captures[emp.enrolledFaceCaptureId];
      }
      emp.enrolledFaceCaptureId = undefined;
      emp.faceEnrolledAtIso = undefined;
    }

    emp.biometricConsentId = consent.id;
    emp.biometricConsentGranted = consentGranted;
    emp.alternativeVerificationAllowed = alternativeProcedureRequested || !consentGranted || emp.alternativeVerificationAllowed;
    emp.updatedAtIso = nowIso;
    store.consentRecords.unshift(consent);

    appendAudit({
      actor: auth,
      action: consentGranted ? 'BIOMETRIC_CONSENT_GRANTED' : 'BIOMETRIC_CONSENT_DECLINED',
      entityType: 'biometricConsentRecords',
      entityId: consent.id,
      summary: `${emp.name} (${emp.employeeCode}) ${consentGranted ? 'granted' : 'declined/revoked'} biometric consent (${store.policy.privacyNoticeVersion})`,
      newValue: JSON.stringify({ consentGranted, alternativeProcedureRequested, signedByName }),
    });
    persistStore();
    res.status(201).json({ ok: true, consent, employee: emp });
  });

  // Enroll reference photo for an employee (requires active biometric consent!)
  router.post('/employees/:id/enroll-face', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res, true);
    if (!auth) return;

    const emp = store.employees.find((e) => e.id === req.params.id);
    if (!emp) {
      res.status(404).json({ ok: false, error: 'Employee not found.' });
      return;
    }
    if (store.policy.requireBiometricConsent && !emp.biometricConsentGranted) {
      res.status(403).json({
        ok: false,
        error:
          'Documented biometric consent must be recorded before enrolling a reference face photograph.',
      });
      return;
    }

    const parsed = parseValidatedImageDataUrl(req.body?.imageDataUrl);
    if (!parsed.ok) {
      res.status(400).json({ ok: false, error: parsed.error });
      return;
    }

    const saved = saveCaptureToDisk({
      buffer: parsed.buffer,
      mime: parsed.mime,
      ext: parsed.ext,
      purpose: 'FACE_ENROLLMENT',
      employeeId: emp.id,
      rejectReplay: false,
    });
    if (!saved.ok) {
      res.status(saved.status).json({ ok: false, error: saved.error });
      return;
    }

    emp.enrolledFaceCaptureId = saved.meta.id;
    emp.faceEnrolledAtIso = saved.meta.createdAtIso;
    emp.updatedAtIso = saved.meta.createdAtIso;

    appendAudit({
      actor: auth,
      action: 'FACE_REFERENCE_ENROLLED',
      entityType: 'attendanceFaceProfiles',
      entityId: emp.id,
      summary: `Enrolled reference photograph for ${emp.name} (${emp.employeeCode})`,
      newValue: saved.meta.id,
    });
    persistStore();
    res.status(201).json({ ok: true, employee: emp, captureId: saved.meta.id });
  });

  // -------------------------------------------------------------------------
  // 4. Dynamic QR Session Lifecycle (Device-Bound, 30s Expiry, Single-Use)
  // -------------------------------------------------------------------------
  router.post('/qr/generate', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res);
    if (!auth) return;

    const deviceCheck = verifyDeviceHeader(req);
    if (!deviceCheck.ok) {
      res.status(deviceCheck.status).json({ ok: false, error: deviceCheck.error });
      return;
    }

    const attendanceType = cleanStr(req.body?.attendanceType, 20) as AttendanceType;
    if (attendanceType !== 'CHECK_IN' && attendanceType !== 'CHECK_OUT') {
      res.status(400).json({ ok: false, error: 'attendanceType must be CHECK_IN or CHECK_OUT.' });
      return;
    }

    const nowMs = Date.now();
    expireStaleSessions(nowMs);
    const ist = formatIstDateTime(nowMs);
    const defaultSchedule = store.schedules[0];
    let windowWarning: string | undefined;

    if (defaultSchedule) {
      const open =
        attendanceType === 'CHECK_IN'
          ? isWithinWindow(ist.timeMinutesIst, defaultSchedule.checkInWindowStartIst, defaultSchedule.checkInWindowEndIst)
          : isWithinWindow(ist.timeMinutesIst, defaultSchedule.checkOutWindowStartIst, defaultSchedule.checkOutWindowEndIst);
      if (!open) {
        if (store.policy.enforceStrictAttendanceWindows) {
          res.status(403).json({
            ok: false,
            code: 'WINDOW_CLOSED',
            error: `${attendanceType === 'CHECK_IN' ? 'Check-In' : 'Check-Out'} window is currently closed (${attendanceType === 'CHECK_IN' ? `${defaultSchedule.checkInWindowStartIst}–${defaultSchedule.checkInWindowEndIst}` : `${defaultSchedule.checkOutWindowStartIst}–${defaultSchedule.checkOutWindowEndIst}`} IST). Use Admin Manual Attendance (ADMIN_MANUAL_ATTENDANCE) with a fresh live photo and mandatory reason.`,
          });
          return;
        }
        windowWarning = 'Outside configured standard attendance window.';
      }
    }

    // Cancel any previous open QR session bound to this device
    for (const s of store.qrSessions) {
      if (
        s.deviceId === deviceCheck.device.deviceId &&
        !s.used &&
        !['COMPLETED', 'CANCELLED', 'EXPIRED'].includes(s.status)
      ) {
        s.status = 'CANCELLED';
        s.cancelledAtMs = nowMs;
        s.otpHash = undefined;
        s.otpSalt = undefined;
      }
    }

    const sessionId = crypto.randomBytes(24).toString('base64url');
    const expiryMs = Math.max(15, Math.min(120, store.policy.qrExpirySeconds)) * 1000;
    const configuredOrigin = (store.businessSettings.publicScanBaseUrl || '').trim().replace(/\/+$/, '');
    const publicOrigin = /^https?:\/\//i.test(configuredOrigin)
      ? configuredOrigin
      : deps.resolvePublicOrigin(req);
    // ZERO employee PII inside the QR URL — only the CSPRNG session identifier
    const scanUrl = `${publicOrigin}/#/attendance-scan?sid=${encodeURIComponent(sessionId)}`;

    const session: StoredQrSession = {
      sessionId,
      deviceId: deviceCheck.device.deviceId,
      attendanceType,
      status: 'ACTIVE',
      scanUrl,
      createdAtMs: nowMs,
      expiresAtMs: nowMs + expiryMs,
      used: false,
      otpAttemptsRemaining: store.policy.otpMaxAttempts,
      otpConsumed: false,
      windowWarning,
    };

    store.qrSessions.unshift(session);
    appendVerificationLog({
      sessionId,
      deviceId: deviceCheck.device.deviceId,
      step: 'QR_CREATED',
      result: 'SUCCESS',
      message: `Dynamic ${attendanceType} QR session created (expires in ${expiryMs / 1000}s).`,
    });
    persistStore();
    res.status(201).json({ ok: true, session: sanitizeQrSession(session), serverNowMs: nowMs });
  });

  // Admin PC polls session status safely (requires both Admin auth AND device token)
  router.get('/qr/:sessionId', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res);
    if (!auth) return;
    const deviceCheck = verifyDeviceHeader(req);
    if (!deviceCheck.ok) {
      res.status(deviceCheck.status).json({ ok: false, error: deviceCheck.error });
      return;
    }

    const sessionId = cleanStr(req.params.sessionId, 80);
    if (!SESSION_ID_RE.test(sessionId)) {
      res.status(400).json({ ok: false, error: 'Invalid session identifier.' });
      return;
    }
    expireStaleSessions(Date.now());
    const session = store.qrSessions.find(
      (s) => s.sessionId === sessionId && s.deviceId === deviceCheck.device.deviceId
    );
    if (!session) {
      res.status(404).json({ ok: false, error: 'QR session not found for this device.' });
      return;
    }
    res.json({ ok: true, session: sanitizeQrSession(session), serverNowMs: Date.now() });
  });

  router.post('/qr/:sessionId/cancel', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res);
    if (!auth) return;
    const deviceCheck = verifyDeviceHeader(req);
    if (!deviceCheck.ok) {
      res.status(deviceCheck.status).json({ ok: false, error: deviceCheck.error });
      return;
    }
    const sessionId = cleanStr(req.params.sessionId, 80);
    const session = store.qrSessions.find(
      (s) => s.sessionId === sessionId && s.deviceId === deviceCheck.device.deviceId
    );
    if (!session) {
      res.status(404).json({ ok: false, error: 'QR session not found.' });
      return;
    }
    session.status = 'CANCELLED';
    session.cancelledAtMs = Date.now();
    session.otpHash = undefined;
    session.otpSalt = undefined;
    appendVerificationLog({
      sessionId,
      employeeId: session.employeeId,
      employeeCode: session.employeeCode,
      deviceId: session.deviceId,
      step: 'QR_CANCELLED',
      result: 'WARNING',
      message: 'QR session cancelled by authorized Admin.',
    });
    persistStore();
    res.json({ ok: true, session: sanitizeQrSession(session) });
  });

  // Public minimal status endpoint for staff mobile phone after scanning QR (zero employee PII!)
  router.get('/qr/:sessionId/public', (req: Request, res: Response) => {
    const sessionId = cleanStr(req.params.sessionId, 80);
    const nowMs = Date.now();
    const waCfg = deps.getWhatsAppConfig();
    const faceCfg = getFaceProviderConfig();

    if (!SESSION_ID_RE.test(sessionId)) {
      res.status(400).json({
        ok: false,
        sessionId,
        status: 'EXPIRED',
        valid: false,
        serverNowMs: nowMs,
        whatsappConfigured: Boolean(waCfg),
        faceProviderConfigured: faceCfg.configured,
        privacyNoticeVersion: store.policy.privacyNoticeVersion,
        businessName: store.businessSettings.businessName,
        error: 'Invalid attendance QR code.',
      });
      return;
    }

    expireStaleSessions(nowMs);
    const session = store.qrSessions.find((s) => s.sessionId === sessionId);
    if (!session) {
      res.status(404).json({
        ok: false,
        sessionId,
        status: 'EXPIRED',
        valid: false,
        serverNowMs: nowMs,
        whatsappConfigured: Boolean(waCfg),
        faceProviderConfigured: faceCfg.configured,
        privacyNoticeVersion: store.policy.privacyNoticeVersion,
        businessName: store.businessSettings.businessName,
        error: 'QR session not found or has already expired.',
      });
      return;
    }

    // If scanned within the valid QR window for the first time, grant 60s form grace to enter ID/phone
    if (
      !session.used &&
      session.status === 'ACTIVE' &&
      !session.scannedAtMs &&
      nowMs <= session.expiresAtMs
    ) {
      session.scannedAtMs = nowMs;
      session.formGraceExpiresAtMs = nowMs + 60 * 1000;
      persistStore();
    }

    const effectiveDeadlineMs = session.formGraceExpiresAtMs
      ? Math.max(session.expiresAtMs, session.formGraceExpiresAtMs)
      : session.expiresAtMs;

    const valid =
      !session.used &&
      (session.status === 'ACTIVE' || session.status === 'OTP_SENT') &&
      (session.status === 'OTP_SENT'
        ? Boolean(session.otpExpiresAtMs && nowMs <= session.otpExpiresAtMs)
        : nowMs <= effectiveDeadlineMs);

    const cooldownSec = session.otpSentAtMs
      ? Math.max(
          0,
          Math.ceil(
            (session.otpSentAtMs + store.policy.otpResendCooldownSeconds * 1000 - nowMs) / 1000
          )
        )
      : 0;

    res.json({
      ok: true,
      sessionId: session.sessionId,
      status: session.status,
      valid,
      attendanceType: session.attendanceType,
      expiresAtMs: effectiveDeadlineMs,
      scannedAtMs: session.scannedAtMs,
      serverNowMs: nowMs,
      otpExpiresAtMs: session.otpExpiresAtMs,
      otpSent: session.status === 'OTP_SENT' && !session.otpConsumed,
      resendCooldownSec: cooldownSec,
      maskedPhone: session.maskedPhone,
      whatsappConfigured: Boolean(waCfg),
      faceProviderConfigured: faceCfg.configured,
      privacyNoticeVersion: store.policy.privacyNoticeVersion,
      businessName: store.businessSettings.businessName,
    });
  });

  // -------------------------------------------------------------------------
  // 5. WhatsApp OTP Send (Staff Mobile Scan Step) & Verify (Admin PC Step)
  // -------------------------------------------------------------------------
  router.post('/otp/send', async (req: Request, res: Response) => {
    const sessionId = cleanStr(req.body?.sessionId, 80);
    const identifier = cleanStr(req.body?.identifier, 80); // Employee Code OR registered WhatsApp number
    const nowMs = Date.now();

    if (!SESSION_ID_RE.test(sessionId)) {
      res.status(400).json({ ok: false, error: 'Invalid QR session ID.' });
      return;
    }
    if (!identifier) {
      res.status(400).json({
        ok: false,
        error: 'Enter your Employee ID (e.g. EMP-01) or registered WhatsApp number.',
      });
      return;
    }

    expireStaleSessions(nowMs);
    const session = store.qrSessions.find((s) => s.sessionId === sessionId);
    if (!session || session.used) {
      res.status(404).json({ ok: false, error: 'This QR session is invalid or already used.' });
      return;
    }
    if (session.status !== 'ACTIVE' && session.status !== 'OTP_SENT') {
      res.status(409).json({
        ok: false,
        error: `QR session is no longer accepting OTP requests (${session.status}).`,
      });
      return;
    }
    const effectiveOtpWindowEnd = session.formGraceExpiresAtMs
      ? Math.max(session.expiresAtMs, session.formGraceExpiresAtMs)
      : session.expiresAtMs;
    if (session.status === 'ACTIVE' && nowMs > effectiveOtpWindowEnd) {
      session.status = 'EXPIRED';
      persistStore();
      res.status(410).json({ ok: false, error: 'QR code expired. Request a fresh QR on the Admin PC.' });
      return;
    }

    // Identify employee strictly from registered active records
    const upperCode = identifier.toUpperCase();
    const normPhone = deps.normalizeWhatsAppPhone(identifier);
    const employee = store.employees.find(
      (e) => e.employeeCode === upperCode || (normPhone && e.whatsappPhone === normPhone)
    );
    if (!employee) {
      res.status(404).json({
        ok: false,
        error: 'No registered employee found matching that Employee ID or WhatsApp number.',
      });
      return;
    }
    if (!employee.active) {
      res.status(403).json({
        ok: false,
        error: 'This employee account is suspended/inactive. Contact Store Owner.',
      });
      return;
    }

    // Bind employee check: if OTP already started on this session, prevent hijacking to a different employee
    if (session.employeeId && session.employeeId !== employee.id) {
      res.status(409).json({
        ok: false,
        error: 'This QR session is already bound to another employee. Ask Admin to generate a new QR.',
      });
      return;
    }

    // Enforce Check-In / Check-Out state rules before issuing OTP
    const ist = formatIstDateTime(nowMs);
    const stateCheck = checkDayAttendanceState(employee.id, ist.dateKeyIst, session.attendanceType);
    if (!stateCheck.ok) {
      res.status(409).json({ ok: false, error: stateCheck.error });
      return;
    }

    // Resend cooldown check
    if (
      session.otpSentAtMs &&
      nowMs < session.otpSentAtMs + store.policy.otpResendCooldownSeconds * 1000
    ) {
      const waitSec = Math.ceil(
        (session.otpSentAtMs + store.policy.otpResendCooldownSeconds * 1000 - nowMs) / 1000
      );
      res.status(429).json({
        ok: false,
        error: `Please wait ${waitSec}s before requesting another OTP.`,
      });
      return;
    }

    // Hourly rate limit per employee
    const rateKey = employee.id;
    const recentSends = (store.otpRateLimits[rateKey] || []).filter(
      (ts) => nowMs - ts < 60 * 60 * 1000
    );
    if (recentSends.length >= store.policy.otpMaxPerHour) {
      res.status(429).json({
        ok: false,
        error: 'Hourly OTP limit reached for this employee. Contact Admin.',
      });
      return;
    }

    // Check real WhatsApp Cloud API config — NEVER fake/simulate OTP delivery
    const waCfg = deps.getWhatsAppConfig();
    if (!waCfg) {
      appendVerificationLog({
        sessionId,
        employeeId: employee.id,
        employeeCode: employee.employeeCode,
        deviceId: session.deviceId,
        step: 'OTP_REQUESTED',
        result: 'NOT_CONFIGURED',
        message: 'WhatsApp Business Cloud API credentials missing on server. OTP not sent or simulated.',
      });
      persistStore();
      res.status(503).json({
        ok: false,
        configured: false,
        status: 'NOT_CONFIGURED',
        error:
          'WhatsApp OTP delivery is NOT CONFIGURED on this server. Ask the Store Owner to configure WHATSAPP_CLOUD_TOKEN and WHATSAPP_PHONE_NUMBER_ID.',
      });
      return;
    }

    // Generate cryptographically secure 6-digit OTP and send via real WhatsApp Cloud API
    const otpCode = String(crypto.randomInt(100000, 1000000));
    const delivery = await sendRealWhatsAppOtp({
      phone: employee.whatsappPhone,
      otp: otpCode,
      employeeName: employee.name,
      attendanceType: session.attendanceType,
    });
    if (!delivery.ok) {
      appendVerificationLog({
        sessionId,
        employeeId: employee.id,
        employeeCode: employee.employeeCode,
        deviceId: session.deviceId,
        step: 'OTP_REQUESTED',
        result: delivery.configured ? 'FAILED' : 'NOT_CONFIGURED',
        message: delivery.error,
      });
      persistStore();
      res.status(delivery.configured ? 502 : 503).json({
        ok: false,
        configured: delivery.configured,
        status: delivery.configured ? 'DELIVERY_FAILED' : 'NOT_CONFIGURED',
        error: delivery.error,
      });
      return;
    }

    // Store ONLY HMAC-SHA256 hash + per-session CSPRNG salt (NEVER plaintext OTP)
    const salt = crypto.randomBytes(16).toString('hex');
    session.employeeId = employee.id;
    session.employeeCode = employee.employeeCode;
    session.employeeName = employee.name;
    session.maskedPhone = maskPhone(employee.whatsappPhone);
    session.otpSalt = salt;
    session.otpHash = hmacOtp(otpCode, salt, session.sessionId, employee.id);
    session.otpSentAtMs = nowMs;
    session.otpExpiresAtMs = nowMs + store.policy.otpExpirySeconds * 1000;
    session.otpAttemptsRemaining = store.policy.otpMaxAttempts;
    session.otpConsumed = false;
    session.status = 'OTP_SENT';

    recentSends.push(nowMs);
    store.otpRateLimits[rateKey] = recentSends;

    appendVerificationLog({
      sessionId,
      employeeId: employee.id,
      employeeCode: employee.employeeCode,
      deviceId: session.deviceId,
      step: 'OTP_REQUESTED',
      result: 'SUCCESS',
      message: `6-digit OTP dispatched via WhatsApp Cloud API to ${session.maskedPhone}.`,
    });
    persistStore();

    res.json({
      ok: true,
      configured: true,
      status: 'OTP_SENT',
      maskedPhone: session.maskedPhone,
      otpExpiresAtMs: session.otpExpiresAtMs,
      resendCooldownSec: store.policy.otpResendCooldownSeconds,
      serverNowMs: nowMs,
      message: `OTP sent to your registered WhatsApp (${session.maskedPhone}). Enter the 6-digit code on the shop Admin PC.`,
    });
  });

  // Verify OTP strictly on the registered Admin PC
  router.post('/otp/verify', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res);
    if (!auth) return;
    const deviceCheck = verifyDeviceHeader(req);
    if (!deviceCheck.ok) {
      res.status(deviceCheck.status).json({ ok: false, error: deviceCheck.error });
      return;
    }

    const sessionId = cleanStr(req.body?.sessionId, 80);
    const otpInput = cleanStr(req.body?.otp, 10).replace(/\D/g, '');
    const nowMs = Date.now();

    if (!SESSION_ID_RE.test(sessionId) || !/^\d{6}$/.test(otpInput)) {
      res.status(400).json({ ok: false, error: 'Enter a valid 6-digit OTP code.' });
      return;
    }

    const session = store.qrSessions.find(
      (s) => s.sessionId === sessionId && s.deviceId === deviceCheck.device.deviceId
    );
    if (!session || session.used || !session.employeeId || !session.otpHash || !session.otpSalt) {
      res.status(404).json({ ok: false, error: 'No active OTP session found on this PC.' });
      return;
    }
    if (session.otpConsumed) {
      res.status(409).json({ ok: false, error: 'OTP has already been consumed and invalidated.' });
      return;
    }
    if (!session.otpExpiresAtMs || nowMs > session.otpExpiresAtMs) {
      session.status = 'EXPIRED';
      session.otpHash = undefined;
      session.otpSalt = undefined;
      persistStore();
      res.status(410).json({ ok: false, error: 'OTP expired (2-minute limit). Generate a new QR session.' });
      return;
    }
    if (session.otpAttemptsRemaining <= 0) {
      session.status = 'CANCELLED';
      session.otpHash = undefined;
      session.otpSalt = undefined;
      persistStore();
      res.status(429).json({ ok: false, error: 'Maximum OTP attempts exceeded. Session locked.' });
      return;
    }

    const candidateHash = hmacOtp(otpInput, session.otpSalt, session.sessionId, session.employeeId);
    if (!safeEqualHex(candidateHash, session.otpHash)) {
      session.otpAttemptsRemaining = Math.max(0, session.otpAttemptsRemaining - 1);
      if (session.otpAttemptsRemaining === 0) {
        session.status = 'CANCELLED';
        session.otpHash = undefined;
        session.otpSalt = undefined;
      }
      appendVerificationLog({
        sessionId,
        employeeId: session.employeeId,
        employeeCode: session.employeeCode,
        deviceId: session.deviceId,
        step: 'OTP_FAILED',
        result: 'FAILED',
        message: `Incorrect OTP entered. Remaining attempts: ${session.otpAttemptsRemaining}.`,
      });
      persistStore();
      res.status(401).json({
        ok: false,
        attemptsRemaining: session.otpAttemptsRemaining,
        error:
          session.otpAttemptsRemaining === 0
            ? 'Maximum 3 incorrect attempts reached. Session cancelled — start a new QR.'
            : `Incorrect OTP. ${session.otpAttemptsRemaining} attempt(s) remaining.`,
      });
      return;
    }

    // Immediate invalidation after successful OTP verification
    session.otpConsumed = true;
    session.otpHash = undefined;
    session.otpSalt = undefined;
    session.otpVerifiedAtMs = nowMs;
    session.status = 'OTP_VERIFIED';

    appendVerificationLog({
      sessionId,
      employeeId: session.employeeId,
      employeeCode: session.employeeCode,
      deviceId: session.deviceId,
      step: 'OTP_VERIFIED',
      result: 'SUCCESS',
      message: 'WhatsApp OTP verified and immediately invalidated.',
    });
    persistStore();
    res.json({ ok: true, session: sanitizeQrSession(session), serverNowMs: nowMs });
  });

  // -------------------------------------------------------------------------
  // 6. Live Webcam Capture (Anti-Replay SHA-256 Deduplication)
  // -------------------------------------------------------------------------
  router.post('/capture/live', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res);
    if (!auth) return;
    const deviceCheck = verifyDeviceHeader(req);
    if (!deviceCheck.ok) {
      res.status(deviceCheck.status).json({ ok: false, error: deviceCheck.error });
      return;
    }

    const sessionId = cleanStr(req.body?.sessionId, 80);
    const parsed = parseValidatedImageDataUrl(req.body?.imageDataUrl);
    if (!parsed.ok) {
      res.status(400).json({ ok: false, error: parsed.error });
      return;
    }

    // Mode A: Manual attendance capture (no QR session required)
    if (!sessionId || sessionId === 'MANUAL') {
      const saved = saveCaptureToDisk({
        buffer: parsed.buffer,
        mime: parsed.mime,
        ext: parsed.ext,
        purpose: 'LIVE_ATTENDANCE',
        rejectReplay: true,
      });
      if (!saved.ok) {
        appendVerificationLog({
          sessionId: 'MANUAL',
          deviceId: deviceCheck.device.deviceId,
          step: 'LIVE_PHOTO_REJECTED_REPLAY',
          result: 'FAILED',
          message: saved.error,
        });
        persistStore();
        res.status(saved.status).json({ ok: false, error: saved.error });
        return;
      }
      persistStore();
      res.status(201).json({ ok: true, captureId: saved.meta.id, sha256: saved.meta.sha256 });
      return;
    }

    // Mode B: Standard QR session capture (strictly after OTP verification!)
    const session = store.qrSessions.find(
      (s) => s.sessionId === sessionId && s.deviceId === deviceCheck.device.deviceId
    );
    if (!session || session.used) {
      res.status(404).json({ ok: false, error: 'Active QR session not found.' });
      return;
    }
    if (!session.otpVerifiedAtMs) {
      res.status(403).json({
        ok: false,
        error: 'Complete WhatsApp OTP verification before capturing the live attendance photo.',
      });
      return;
    }

    const saved = saveCaptureToDisk({
      buffer: parsed.buffer,
      mime: parsed.mime,
      ext: parsed.ext,
      purpose: 'LIVE_ATTENDANCE',
      employeeId: session.employeeId,
      sessionId: session.sessionId,
      rejectReplay: true,
    });
    if (!saved.ok) {
      appendVerificationLog({
        sessionId: session.sessionId,
        employeeId: session.employeeId,
        employeeCode: session.employeeCode,
        deviceId: session.deviceId,
        step: 'LIVE_PHOTO_REJECTED_REPLAY',
        result: 'FAILED',
        message: saved.error,
      });
      persistStore();
      res.status(saved.status).json({ ok: false, error: saved.error });
      return;
    }

    session.captureId = saved.meta.id;
    session.captureSha256 = saved.meta.sha256;
    session.capturedAtMs = saved.meta.createdAtMs;
    session.status = 'PHOTO_CAPTURED';

    appendVerificationLog({
      sessionId: session.sessionId,
      employeeId: session.employeeId,
      employeeCode: session.employeeCode,
      deviceId: session.deviceId,
      step: 'LIVE_PHOTO_CAPTURED',
      result: 'SUCCESS',
      message: `Fresh live webcam photo captured (SHA-256 ${saved.meta.sha256.slice(0, 12)}…).`,
    });
    persistStore();
    res.status(201).json({
      ok: true,
      session: sanitizeQrSession(session),
      captureId: saved.meta.id,
      sha256: saved.meta.sha256,
    });
  });

  // Private authenticated image retrieval (never publicly accessible)
  router.get('/captures/:captureId', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res);
    if (!auth) return;
    const captureId = cleanStr(req.params.captureId, 60);
    const loaded = loadCaptureBuffer(captureId);
    if (!loaded) {
      res.status(404).json({ ok: false, error: 'Capture image not found or expired per retention policy.' });
      return;
    }
    res.setHeader('Content-Type', loaded.mime);
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(loaded.buffer);
  });

  // -------------------------------------------------------------------------
  // 7. Face Match & Liveness Verification (Real Adapter or Honest Manual Review)
  // -------------------------------------------------------------------------
  router.post('/face/verify', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res);
    if (!auth) return;
    const deviceCheck = verifyDeviceHeader(req);
    if (!deviceCheck.ok) {
      res.status(deviceCheck.status).json({ ok: false, error: deviceCheck.error });
      return;
    }

    const sessionId = cleanStr(req.body?.sessionId, 80);
    const useAlternative = Boolean(req.body?.useAlternativeVerification);
    const session = store.qrSessions.find(
      (s) => s.sessionId === sessionId && s.deviceId === deviceCheck.device.deviceId
    );
    if (!session || session.used || !session.employeeId) {
      res.status(404).json({ ok: false, error: 'Active QR session not found.' });
      return;
    }
    if (!session.captureId) {
      res.status(400).json({ ok: false, error: 'Capture a live webcam photo first.' });
      return;
    }

    const employee = store.employees.find((e) => e.id === session.employeeId);
    if (!employee) {
      res.status(404).json({ ok: false, error: 'Employee profile missing.' });
      return;
    }

    if (useAlternative) {
      if (!store.policy.allowAlternativeNonBiometric || !employee.alternativeVerificationAllowed) {
        res.status(403).json({
          ok: false,
          error: 'Alternative non-biometric verification is disabled by policy for this employee.',
        });
        return;
      }
      session.faceStatus = 'ALTERNATIVE_VERIFICATION';
      session.livenessStatus = 'ALTERNATIVE_VERIFICATION';
      session.faceMatchScore = null;
      session.livenessScore = null;
      session.faceProvider = 'none';
      session.alternativeVerificationUsed = true;
      session.faceMessage =
        'Alternative non-biometric verification requested (in-person Admin visual + ID check). Mandatory reason required at approval.';
      session.status = 'VERIFICATION_DONE';
      appendVerificationLog({
        sessionId,
        employeeId: employee.id,
        employeeCode: employee.employeeCode,
        deviceId: session.deviceId,
        step: 'FACE_VERIFY',
        result: 'WARNING',
        message: 'Employee routed to alternative non-biometric verification procedure.',
      });
      persistStore();
      res.json({ ok: true, session: sanitizeQrSession(session) });
      return;
    }

    if (store.policy.requireBiometricConsent && !employee.biometricConsentGranted) {
      session.faceStatus = 'CONSENT_REQUIRED';
      session.livenessStatus = 'CONSENT_REQUIRED';
      session.faceProvider = 'none';
      session.faceMatchScore = null;
      session.livenessScore = null;
      session.faceMessage =
        'Biometric consent is NOT on file for this employee. Record consent or use Alternative Non-Biometric Verification.';
      session.status = 'VERIFICATION_DONE';
      appendVerificationLog({
        sessionId,
        employeeId: employee.id,
        employeeCode: employee.employeeCode,
        deviceId: session.deviceId,
        step: 'FACE_VERIFY',
        result: 'WARNING',
        message: 'Blocked automated face check: biometric consent not granted.',
      });
      persistStore();
      res.json({ ok: true, session: sanitizeQrSession(session) });
      return;
    }

    if (!employee.enrolledFaceCaptureId) {
      session.faceStatus = 'MANUAL_REVIEW_REQUIRED';
      session.livenessStatus = 'NOT_CONFIGURED';
      session.faceProvider = 'none';
      session.faceMatchScore = null;
      session.livenessScore = null;
      session.faceMessage =
        'No enrolled reference photo on file for this employee. Admin Manual Review required (or enroll a reference photo after consent).';
      session.status = 'VERIFICATION_DONE';
      persistStore();
      res.json({ ok: true, session: sanitizeQrSession(session) });
      return;
    }

    const result = await runFaceVerificationAdapter({
      enrolledCaptureId: employee.enrolledFaceCaptureId,
      liveCaptureId: session.captureId,
    });

    session.faceStatus = result.faceStatus;
    session.livenessStatus = result.livenessStatus;
    session.faceMatchScore = result.matchScore;
    session.livenessScore = result.livenessScore;
    session.faceProvider = result.provider;
    session.faceMessage = result.message;
    session.status = 'VERIFICATION_DONE';

    appendVerificationLog({
      sessionId,
      employeeId: employee.id,
      employeeCode: employee.employeeCode,
      deviceId: session.deviceId,
      step: 'FACE_VERIFY',
      result:
        result.faceStatus === 'VERIFIED'
          ? 'SUCCESS'
          : result.configured
            ? 'FAILED'
            : 'NOT_CONFIGURED',
      message: result.message,
    });
    persistStore();
    res.json({ ok: true, configured: result.configured, session: sanitizeQrSession(session) });
  });

  // -------------------------------------------------------------------------
  // 8. Admin Final Approval (Trusted Server Time & Single-Use Finalization)
  // -------------------------------------------------------------------------
  router.post('/approve', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res);
    if (!auth) return;
    const deviceCheck = verifyDeviceHeader(req);
    if (!deviceCheck.ok) {
      res.status(deviceCheck.status).json({ ok: false, error: deviceCheck.error });
      return;
    }

    const sessionId = cleanStr(req.body?.sessionId, 80);
    const reason = cleanStr(req.body?.reason, 300);
    const session = store.qrSessions.find(
      (s) => s.sessionId === sessionId && s.deviceId === deviceCheck.device.deviceId
    );
    if (!session || session.used) {
      res.status(404).json({ ok: false, error: 'QR session not found or already finalized.' });
      return;
    }
    if (!session.employeeId || !session.otpVerifiedAtMs) {
      res.status(403).json({ ok: false, error: 'WhatsApp OTP verification is required before approval.' });
      return;
    }
    if (!session.captureId || !session.captureSha256) {
      res.status(403).json({ ok: false, error: 'Live webcam photo capture is required before approval.' });
      return;
    }

    const employee = store.employees.find((e) => e.id === session.employeeId);
    if (!employee || !employee.active) {
      res.status(403).json({ ok: false, error: 'Employee is inactive or missing.' });
      return;
    }

    const nowMs = Date.now();
    const ist = formatIstDateTime(nowMs);
    const stateCheck = checkDayAttendanceState(employee.id, ist.dateKeyIst, session.attendanceType);
    if (!stateCheck.ok) {
      res.status(409).json({ ok: false, error: stateCheck.error });
      return;
    }

    const faceVerified = session.faceStatus === 'VERIFIED' && session.livenessStatus === 'VERIFIED';
    const isAlternative = Boolean(session.alternativeVerificationUsed);
    if (!faceVerified && !reason) {
      res.status(400).json({
        ok: false,
        error:
          'A mandatory Admin review reason is required whenever automated face match or liveness is unverified, failed, unconfigured, or using alternative verification.',
      });
      return;
    }

    const metrics = computeLateAndOvertime(employee, session.attendanceType, ist.timeMinutesIst);
    const recordStatus: StoredRecord['status'] = faceVerified
      ? 'VERIFIED'
      : isAlternative
        ? 'ALTERNATIVE_VERIFICATION'
        : 'MANUAL_REVIEW_APPROVED';

    const record: StoredRecord = {
      id: `att_${nowMs}_${crypto.randomBytes(4).toString('hex')}`,
      employeeId: employee.id,
      employeeCode: employee.employeeCode,
      employeeName: employee.name,
      role: employee.role,
      outletName: employee.outletName,
      dateKeyIst: ist.dateKeyIst,
      attendanceType: session.attendanceType,
      status: recordStatus,
      dayOutcome: session.attendanceType === 'CHECK_IN' ? metrics.dayOutcome : undefined,
      lateMinutes: metrics.lateMinutes,
      overtimeMinutes: metrics.overtimeMinutes,
      deviceId: deviceCheck.device.deviceId,
      sessionId: session.sessionId,
      captureId: session.captureId,
      captureSha256: session.captureSha256,
      whatsappVerified: true,
      faceStatus: session.faceStatus || 'MANUAL_REVIEW_REQUIRED',
      livenessStatus: session.livenessStatus || 'NOT_CONFIGURED',
      faceMatchScore: session.faceMatchScore ?? null,
      livenessScore: session.livenessScore ?? null,
      faceProvider: session.faceProvider || 'none',
      alternativeVerificationUsed: isAlternative,
      approvedByUid: auth.uid,
      approvedByEmail: auth.email,
      approvedByRole: auth.role,
      reason: reason || undefined,
      superAdminNotified: recordStatus !== 'VERIFIED',
      serverTimestampMs: nowMs,
      serverTimestampIso: ist.isoUtc,
      serverTimestampIst: ist.labelIst,
      windowOpenAtCapture: metrics.windowOpen,
    };

    // Invalidate QR session immediately (single-use guarantee)
    session.used = true;
    session.status = 'COMPLETED';
    session.completedRecordId = record.id;

    store.records.unshift(record);
    appendVerificationLog({
      sessionId: session.sessionId,
      employeeId: employee.id,
      employeeCode: employee.employeeCode,
      deviceId: session.deviceId,
      step: 'ATTENDANCE_APPROVED',
      result: 'SUCCESS',
      message: `${session.attendanceType} approved by ${auth.email} (${recordStatus}) at ${ist.labelIst}.`,
    });
    appendAudit({
      actor: auth,
      action: 'ATTENDANCE_APPROVED',
      entityType: 'attendanceRecords',
      entityId: record.id,
      summary: `Approved ${session.attendanceType} for ${employee.name} (${employee.employeeCode}) [${recordStatus}] at ${ist.labelIst}`,
      newValue: JSON.stringify({
        dateKeyIst: ist.dateKeyIst,
        attendanceType: session.attendanceType,
        status: recordStatus,
        reason: reason || null,
        serverTimestampIso: ist.isoUtc,
      }),
      deviceId: deviceCheck.device.deviceId,
    });
    persistStore();
    res.status(201).json({ ok: true, record, session: sanitizeQrSession(session) });
  });

  // -------------------------------------------------------------------------
  // 9. ADMIN_MANUAL_ATTENDANCE (Window Closed Exception — NO Backdating!)
  // -------------------------------------------------------------------------
  router.post('/manual', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res);
    if (!auth) return;
    const deviceCheck = verifyDeviceHeader(req);
    if (!deviceCheck.ok) {
      res.status(deviceCheck.status).json({ ok: false, error: deviceCheck.error });
      return;
    }
    if (!store.policy.allowAdminManualOutsideWindow) {
      res.status(403).json({
        ok: false,
        error: 'Admin Manual Attendance is currently disabled by policy.',
      });
      return;
    }

    const employeeId = cleanStr(req.body?.employeeId, 80);
    const attendanceType = cleanStr(req.body?.attendanceType, 20) as AttendanceType;
    const reason = cleanStr(req.body?.reason, 300);
    const captureId = cleanStr(req.body?.captureId, 60);

    if (attendanceType !== 'CHECK_IN' && attendanceType !== 'CHECK_OUT') {
      res.status(400).json({ ok: false, error: 'attendanceType must be CHECK_IN or CHECK_OUT.' });
      return;
    }
    if (!reason || reason.length < 10) {
      res.status(400).json({
        ok: false,
        error: 'A detailed reason (at least 10 characters) is mandatory for ADMIN_MANUAL_ATTENDANCE.',
      });
      return;
    }
    if (!CAPTURE_ID_RE.test(captureId) || !store.captures[captureId]) {
      res.status(400).json({
        ok: false,
        error: 'A fresh live webcam photo capture is mandatory for ADMIN_MANUAL_ATTENDANCE.',
      });
      return;
    }
    const captureMeta = store.captures[captureId];
    if (captureMeta.sessionId) {
      res.status(409).json({
        ok: false,
        error: 'Capture is already bound to another attendance session. Take a fresh live photo.',
      });
      return;
    }

    const employee = store.employees.find((e) => e.id === employeeId);
    if (!employee || !employee.active) {
      res.status(404).json({ ok: false, error: 'Active employee not found.' });
      return;
    }

    // STRICTLY use current trusted server time — IGNORE any client-supplied timestamp/date
    const nowMs = Date.now();
    const ist = formatIstDateTime(nowMs);
    const stateCheck = checkDayAttendanceState(employee.id, ist.dateKeyIst, attendanceType);
    if (!stateCheck.ok) {
      res.status(409).json({ ok: false, error: stateCheck.error });
      return;
    }

    const metrics = computeLateAndOvertime(employee, attendanceType, ist.timeMinutesIst);
    const manualSessionId = `MANUAL_${nowMs}_${crypto.randomBytes(4).toString('hex')}`;
    captureMeta.sessionId = manualSessionId;
    captureMeta.employeeId = employee.id;

    const record: StoredRecord = {
      id: `att_man_${nowMs}_${crypto.randomBytes(4).toString('hex')}`,
      employeeId: employee.id,
      employeeCode: employee.employeeCode,
      employeeName: employee.name,
      role: employee.role,
      outletName: employee.outletName,
      dateKeyIst: ist.dateKeyIst,
      attendanceType,
      status: 'ADMIN_MANUAL_ATTENDANCE',
      dayOutcome: attendanceType === 'CHECK_IN' ? metrics.dayOutcome : undefined,
      lateMinutes: metrics.lateMinutes,
      overtimeMinutes: metrics.overtimeMinutes,
      deviceId: deviceCheck.device.deviceId,
      sessionId: manualSessionId,
      captureId: captureMeta.id,
      captureSha256: captureMeta.sha256,
      whatsappVerified: false,
      faceStatus: 'MANUAL_REVIEW_REQUIRED',
      livenessStatus: 'NOT_CONFIGURED',
      faceMatchScore: null,
      livenessScore: null,
      faceProvider: 'none',
      alternativeVerificationUsed: true,
      approvedByUid: auth.uid,
      approvedByEmail: auth.email,
      approvedByRole: auth.role,
      reason,
      superAdminNotified: true,
      serverTimestampMs: nowMs,
      serverTimestampIso: ist.isoUtc,
      serverTimestampIst: ist.labelIst,
      windowOpenAtCapture: metrics.windowOpen,
    };

    store.records.unshift(record);
    appendVerificationLog({
      sessionId: manualSessionId,
      employeeId: employee.id,
      employeeCode: employee.employeeCode,
      deviceId: deviceCheck.device.deviceId,
      step: 'MANUAL_ATTENDANCE',
      result: 'WARNING',
      message: `ADMIN_MANUAL_ATTENDANCE recorded by ${auth.email} (no backdating; server time ${ist.labelIst}). Reason: ${reason}`,
    });
    appendAudit({
      actor: auth,
      action: 'ADMIN_MANUAL_ATTENDANCE',
      entityType: 'attendanceRecords',
      entityId: record.id,
      summary: `Manual ${attendanceType} recorded for ${employee.name} (${employee.employeeCode}) — Super Admin alerted`,
      newValue: JSON.stringify({
        status: 'ADMIN_MANUAL_ATTENDANCE',
        reason,
        serverTimestampIso: ist.isoUtc,
        superAdminNotified: true,
      }),
      deviceId: deviceCheck.device.deviceId,
    });
    persistStore();
    res.status(201).json({ ok: true, record });
  });

  // -------------------------------------------------------------------------
  // 10. Records, Corrections, Leaves & Immutable Audit Logs
  // -------------------------------------------------------------------------
  router.get('/records', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res);
    if (!auth) return;
    const dateFilter = cleanStr(req.query.date, 20);
    const records = dateFilter
      ? store.records.filter((r) => r.dateKeyIst === dateFilter)
      : store.records.slice(0, 500);
    res.json({
      ok: true,
      records,
      corrections: store.corrections.slice(0, 200),
      verificationLogs: store.verificationLogs.slice(0, 200),
      approvedLeaves: store.approvedLeaves.slice(0, 300),
    });
  });

  router.post('/corrections', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res);
    if (!auth) return;
    const recordId = cleanStr(req.body?.recordId, 64);
    const reason = cleanStr(req.body?.reason, 300);
    const correctionType = cleanStr(req.body?.correctionType, 40) as StoredCorrection['correctionType'];
    if (!RECORD_ID_RE.test(recordId) || !reason) {
      res.status(400).json({ ok: false, error: 'Record ID and reason are required.' });
      return;
    }
    const rec = store.records.find((r) => r.id === recordId);
    if (!rec) {
      res.status(404).json({ ok: false, error: 'Attendance record not found.' });
      return;
    }
    const corr: StoredCorrection = {
      id: `cor_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      recordId: rec.id,
      employeeId: rec.employeeId,
      requestedByUid: auth.uid,
      requestedByEmail: auth.email,
      correctionType: ['NOTE_ANNOTATION', 'LEAVE_LINK', 'OVERTIME_ADJUSTMENT', 'EXCEPTION_REVIEW'].includes(correctionType)
        ? correctionType
        : 'NOTE_ANNOTATION',
      reason,
      status: 'PENDING',
      createdAtIso: new Date().toISOString(),
    };
    store.corrections.unshift(corr);
    appendAudit({
      actor: auth,
      action: 'CORRECTION_REQUESTED',
      entityType: 'attendanceCorrections',
      entityId: corr.id,
      summary: `Requested annotation/correction on record ${rec.id} (${rec.employeeCode}) — original record preserved`,
      newValue: reason,
    });
    persistStore();
    res.status(201).json({ ok: true, correction: corr });
  });

  router.post('/leaves', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res, true);
    if (!auth) return;
    const employeeId = cleanStr(req.body?.employeeId, 80);
    const dateKeyIst = cleanStr(req.body?.dateKeyIst, 12);
    const reason = cleanStr(req.body?.reason, 200);
    if (!employeeId || !/^\d{4}-\d{2}-\d{2}$/.test(dateKeyIst) || !reason) {
      res.status(400).json({ ok: false, error: 'Employee, valid date (YYYY-MM-DD), and reason are required.' });
      return;
    }
    const emp = store.employees.find((e) => e.id === employeeId);
    if (!emp) {
      res.status(404).json({ ok: false, error: 'Employee not found.' });
      return;
    }
    const leave: StoredLeaveDay = {
      id: `lv_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      employeeId,
      dateKeyIst,
      reason,
      approvedByEmail: auth.email,
      createdAtIso: new Date().toISOString(),
    };
    store.approvedLeaves.unshift(leave);
    appendAudit({
      actor: auth,
      action: 'APPROVED_LEAVE_RECORDED',
      entityType: 'attendanceLeaves',
      entityId: leave.id,
      summary: `Approved leave recorded for ${emp.name} (${emp.employeeCode}) on ${dateKeyIst}`,
      newValue: reason,
    });
    persistStore();
    res.status(201).json({ ok: true, leave });
  });

  router.get('/audit', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res);
    if (!auth) return;
    res.json({ ok: true, auditLogs: store.auditLogs.slice(0, 500) });
  });

  // -------------------------------------------------------------------------
  // 11. Policies, Schedules & Business Settings (Owner Only to Update)
  // -------------------------------------------------------------------------
  router.patch('/policy', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res, true);
    if (!auth) return;

    const prev = JSON.stringify(store.policy);
    const body = req.body || {};
    if (body.qrExpirySeconds !== undefined) {
      store.policy.qrExpirySeconds = Math.max(15, Math.min(120, Number(body.qrExpirySeconds) || 30));
    }
    if (body.otpExpirySeconds !== undefined) {
      store.policy.otpExpirySeconds = Math.max(60, Math.min(300, Number(body.otpExpirySeconds) || 120));
    }
    if (body.otpMaxAttempts !== undefined) {
      store.policy.otpMaxAttempts = Math.max(1, Math.min(5, Number(body.otpMaxAttempts) || 3));
    }
    if (body.otpResendCooldownSeconds !== undefined) {
      store.policy.otpResendCooldownSeconds = Math.max(15, Math.min(120, Number(body.otpResendCooldownSeconds) || 30));
    }
    if (body.faceMatchThreshold !== undefined) {
      const v = Number(body.faceMatchThreshold);
      if (Number.isFinite(v) && v >= 0.4 && v <= 0.99) store.policy.faceMatchThreshold = v;
    }
    if (body.faceLivenessThreshold !== undefined) {
      const v = Number(body.faceLivenessThreshold);
      if (Number.isFinite(v) && v >= 0.4 && v <= 0.99) store.policy.faceLivenessThreshold = v;
    }
    if (body.biometricRetentionDays !== undefined) {
      store.policy.biometricRetentionDays = Math.max(7, Math.min(365, Number(body.biometricRetentionDays) || 90));
    }
    if (typeof body.requireBiometricConsent === 'boolean') {
      store.policy.requireBiometricConsent = body.requireBiometricConsent;
    }
    if (typeof body.allowAlternativeNonBiometric === 'boolean') {
      store.policy.allowAlternativeNonBiometric = body.allowAlternativeNonBiometric;
    }
    if (typeof body.allowAdminManualOutsideWindow === 'boolean') {
      store.policy.allowAdminManualOutsideWindow = body.allowAdminManualOutsideWindow;
    }
    if (typeof body.enforceStrictAttendanceWindows === 'boolean') {
      store.policy.enforceStrictAttendanceWindows = body.enforceStrictAttendanceWindows;
    }
    if (typeof body.publicScanBaseUrl === 'string') {
      const cleaned = body.publicScanBaseUrl.trim().replace(/\/+$/, '');
      if (cleaned === '') {
        store.businessSettings.publicScanBaseUrl = undefined;
      } else if (/^https?:\/\/[a-zA-Z0-9.-]+(?::\d+)?(?:\/[^\s?#]*)?$/i.test(cleaned)) {
        store.businessSettings.publicScanBaseUrl = cleaned;
      } else {
        res.status(400).json({
          ok: false,
          error: 'Public Mobile Scan Base URL must start with https:// (or http://) without query strings.',
        });
        return;
      }
    }
    store.policy.updatedAtIso = new Date().toISOString();
    store.policy.updatedByEmail = auth.email;

    appendAudit({
      actor: auth,
      action: 'POLICY_UPDATED',
      entityType: 'attendancePolicies',
      entityId: 'global',
      summary: 'Updated attendance verification & retention policy',
      previousValue: prev,
      newValue: JSON.stringify({
        policy: store.policy,
        publicScanBaseUrl: store.businessSettings.publicScanBaseUrl || null,
      }),
    });
    persistStore();
    res.json({
      ok: true,
      policy: store.policy,
      businessSettings: store.businessSettings,
    });
  });

  router.patch('/schedules/:id', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res, true);
    if (!auth) return;
    const sched = store.schedules.find((s) => s.id === req.params.id);
    if (!sched) {
      res.status(404).json({ ok: false, error: 'Schedule not found.' });
      return;
    }
    const prev = JSON.stringify(sched);
    const b = req.body || {};
    if (b.name) sched.name = cleanStr(b.name, 100);
    if (isValidHhMm(b.shiftStartIst)) sched.shiftStartIst = b.shiftStartIst;
    if (isValidHhMm(b.shiftEndIst)) sched.shiftEndIst = b.shiftEndIst;
    if (isValidHhMm(b.checkInWindowStartIst)) sched.checkInWindowStartIst = b.checkInWindowStartIst;
    if (isValidHhMm(b.checkInWindowEndIst)) sched.checkInWindowEndIst = b.checkInWindowEndIst;
    if (isValidHhMm(b.checkOutWindowStartIst)) sched.checkOutWindowStartIst = b.checkOutWindowStartIst;
    if (isValidHhMm(b.checkOutWindowEndIst)) sched.checkOutWindowEndIst = b.checkOutWindowEndIst;
    if (b.lateGraceMinutes !== undefined) sched.lateGraceMinutes = Math.max(0, Math.min(120, Number(b.lateGraceMinutes) || 0));
    if (b.halfDayThresholdMinutes !== undefined) sched.halfDayThresholdMinutes = Math.max(30, Math.min(480, Number(b.halfDayThresholdMinutes) || 180));
    if (b.overtimeStartsAfterMinutes !== undefined) sched.overtimeStartsAfterMinutes = Math.max(0, Math.min(180, Number(b.overtimeStartsAfterMinutes) || 30));

    appendAudit({
      actor: auth,
      action: 'SCHEDULE_UPDATED',
      entityType: 'workSchedules',
      entityId: sched.id,
      summary: `Updated attendance window / shift schedule "${sched.name}"`,
      previousValue: prev,
      newValue: JSON.stringify(sched),
    });
    persistStore();
    res.json({ ok: true, schedule: sched });
  });

  // -------------------------------------------------------------------------
  // 12. Payroll & Bonus Engine (Configurable, Requires Owner Final Approval)
  // -------------------------------------------------------------------------
  router.get('/payroll', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res);
    if (!auth) return;
    const nowIst = formatIstDateTime(Date.now());
    const monthKey = /^\d{4}-\d{2}$/.test(cleanStr(req.query.month, 10))
      ? cleanStr(req.query.month, 10)
      : nowIst.dateKeyIst.slice(0, 7);

    res.json({
      ok: true,
      monthKey,
      bonusPolicy: store.bonusPolicy,
      adjustments: store.salaryAdjustments.filter((a) => a.monthKey === monthKey),
      payrollRecords: store.payrollRecords.filter((p) => p.monthKey === monthKey),
    });
  });

  router.patch('/payroll/policy', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res, true);
    if (!auth) return;
    const prev = JSON.stringify(store.bonusPolicy);
    const b = req.body || {};
    if (b.perfectAttendanceBonus !== undefined) store.bonusPolicy.perfectAttendanceBonus = Math.max(0, Number(b.perfectAttendanceBonus) || 0);
    if (b.maxLateDaysForBonus !== undefined) store.bonusPolicy.maxLateDaysForBonus = Math.max(0, Number(b.maxLateDaysForBonus) || 0);
    if (b.overtimeHourlyRateMultiplier !== undefined) store.bonusPolicy.overtimeHourlyRateMultiplier = Math.max(1, Number(b.overtimeHourlyRateMultiplier) || 1.5);
    if (b.latePenaltyPerIncident !== undefined) store.bonusPolicy.latePenaltyPerIncident = Math.max(0, Number(b.latePenaltyPerIncident) || 0);
    if (b.absentDeductionPerDayFactor !== undefined) store.bonusPolicy.absentDeductionPerDayFactor = Math.max(0, Math.min(2, Number(b.absentDeductionPerDayFactor) || 1));
    if (b.halfDayDeductionFactor !== undefined) store.bonusPolicy.halfDayDeductionFactor = Math.max(0, Math.min(1, Number(b.halfDayDeductionFactor) || 0.5));
    store.bonusPolicy.updatedAtIso = new Date().toISOString();

    appendAudit({
      actor: auth,
      action: 'BONUS_POLICY_UPDATED',
      entityType: 'bonusPolicies',
      entityId: store.bonusPolicy.id,
      summary: 'Updated configurable attendance bonus & lawful deduction policy',
      previousValue: prev,
      newValue: JSON.stringify(store.bonusPolicy),
    });
    persistStore();
    res.json({ ok: true, bonusPolicy: store.bonusPolicy });
  });

  router.post('/payroll/adjustments', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res, true);
    if (!auth) return;
    const employeeId = cleanStr(req.body?.employeeId, 80);
    const monthKey = cleanStr(req.body?.monthKey, 10);
    const type = cleanStr(req.body?.type, 30) as StoredSalaryAdjustment['type'];
    const amount = Math.max(0, Number(req.body?.amount) || 0);
    const reason = cleanStr(req.body?.reason, 240);
    if (!employeeId || !/^\d{4}-\d{2}$/.test(monthKey) || !['INCENTIVE', 'PERFORMANCE_BONUS', 'LAWFUL_DEDUCTION'].includes(type) || amount <= 0 || !reason) {
      res.status(400).json({ ok: false, error: 'Employee, month, valid type, positive amount, and reason are required.' });
      return;
    }
    const adj: StoredSalaryAdjustment = {
      id: `adj_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      employeeId,
      monthKey,
      type,
      amount,
      reason,
      createdByEmail: auth.email,
      createdAtIso: new Date().toISOString(),
    };
    store.salaryAdjustments.unshift(adj);
    appendAudit({
      actor: auth,
      action: 'SALARY_ADJUSTMENT_ADDED',
      entityType: 'salaryAdjustments',
      entityId: adj.id,
      summary: `Added ${type} of ₹${amount} for ${employeeId} (${monthKey})`,
      newValue: reason,
    });
    persistStore();
    res.status(201).json({ ok: true, adjustment: adj });
  });

  router.post('/payroll/preview', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res);
    if (!auth) return;
    const monthKey = cleanStr(req.body?.monthKey, 10);
    if (!/^\d{4}-\d{2}$/.test(monthKey)) {
      res.status(400).json({ ok: false, error: 'Valid monthKey (YYYY-MM) is required.' });
      return;
    }

    const [yStr, mStr] = monthKey.split('-');
    const year = parseInt(yStr, 10);
    const month = parseInt(mStr, 10);
    const totalDays = daysInMonth(year, month);
    const nowIst = formatIstDateTime(Date.now());
    const maxDayToCount =
      monthKey === nowIst.dateKeyIst.slice(0, 7)
        ? parseInt(nowIst.dateKeyIst.slice(8, 10), 10)
        : totalDays;

    const previews: StoredPayrollRecord[] = [];
    for (const emp of store.employees.filter((e) => e.active)) {
      const existingApproved = store.payrollRecords.find(
        (p) => p.monthKey === monthKey && p.employeeId === emp.id && p.status === 'APPROVED_FINAL'
      );
      if (existingApproved) {
        previews.push(existingApproved);
        continue;
      }

      const schedule =
        store.schedules.find((s) => s.id === emp.scheduleId) ?? store.schedules[0];
      const weeklyOffs = new Set(schedule?.weeklyOffDays ?? [0]);

      let workingDaysElapsed = 0;
      let totalWorkingDaysInMonth = 0;
      for (let d = 1; d <= totalDays; d++) {
        const dow = new Date(Date.UTC(year, month - 1, d)).getUTCDay();
        if (!weeklyOffs.has(dow)) {
          totalWorkingDaysInMonth++;
          if (d <= maxDayToCount) workingDaysElapsed++;
        }
      }

      const empRecords = store.records.filter(
        (r) => r.employeeId === emp.id && r.dateKeyIst.startsWith(monthKey)
      );
      const checkInsByDate = new Map<string, StoredRecord>();
      let overtimeMinutes = 0;
      for (const rec of empRecords) {
        if (rec.attendanceType === 'CHECK_IN' && !checkInsByDate.has(rec.dateKeyIst)) {
          checkInsByDate.set(rec.dateKeyIst, rec);
        }
        if (rec.attendanceType === 'CHECK_OUT') {
          overtimeMinutes += rec.overtimeMinutes;
        }
      }

      let presentDays = 0;
      let lateDays = 0;
      let halfDays = 0;
      for (const rec of checkInsByDate.values()) {
        if (rec.dayOutcome === 'HALF_DAY') halfDays++;
        else if (rec.dayOutcome === 'LATE') {
          presentDays++;
          lateDays++;
        } else {
          presentDays++;
        }
      }

      const approvedLeaveDays = store.approvedLeaves.filter(
        (l) => l.employeeId === emp.id && l.dateKeyIst.startsWith(monthKey)
      ).length;

      const accountedDays = presentDays + halfDays + approvedLeaveDays;
      const absentDays = Math.max(0, workingDaysElapsed - accountedDays);

      const safeWorkingDays = Math.max(1, totalWorkingDaysInMonth);
      const perDayPay = emp.baseMonthlySalary / safeWorkingDays;
      const hourlyRate = perDayPay / 8;

      const bp = store.bonusPolicy;
      const overtimePay = Math.round(
        (overtimeMinutes / 60) * hourlyRate * bp.overtimeHourlyRateMultiplier
      );
      const attendanceBonus =
        absentDays === 0 && halfDays === 0 && lateDays <= bp.maxLateDaysForBonus && presentDays > 0
          ? bp.perfectAttendanceBonus
          : 0;

      const adjs = store.salaryAdjustments.filter(
        (a) => a.employeeId === emp.id && a.monthKey === monthKey
      );
      const performanceBonus = adjs
        .filter((a) => a.type === 'PERFORMANCE_BONUS')
        .reduce((sum, a) => sum + a.amount, 0);
      const incentives = adjs
        .filter((a) => a.type === 'INCENTIVE')
        .reduce((sum, a) => sum + a.amount, 0);
      const manualDeductions = adjs
        .filter((a) => a.type === 'LAWFUL_DEDUCTION')
        .reduce((sum, a) => sum + a.amount, 0);

      const policyDeductions = Math.round(
        absentDays * perDayPay * bp.absentDeductionPerDayFactor +
          halfDays * perDayPay * bp.halfDayDeductionFactor +
          lateDays * bp.latePenaltyPerIncident
      );
      const lawfulDeductions = policyDeductions + manualDeductions;
      const grossPay = Math.round(
        emp.baseMonthlySalary + overtimePay + attendanceBonus + performanceBonus + incentives
      );
      const netPay = Math.max(0, Math.round(grossPay - lawfulDeductions));

      const rec: StoredPayrollRecord = {
        id: `pay_${monthKey}_${emp.id}`,
        monthKey,
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        employeeName: emp.name,
        baseMonthlySalary: emp.baseMonthlySalary,
        workingDaysInMonth: totalWorkingDaysInMonth,
        presentDays,
        lateDays,
        halfDays,
        absentDays,
        approvedLeaveDays,
        overtimeMinutes,
        overtimePay,
        attendanceBonus,
        performanceBonus,
        incentives,
        lawfulDeductions,
        grossPay,
        netPay,
        status: 'DRAFT_PREVIEW',
        generatedAtIso: new Date().toISOString(),
      };
      previews.push(rec);
    }

    // Replace drafts for this month without touching finalized APPROVED_FINAL records
    store.payrollRecords = store.payrollRecords
      .filter((p) => p.monthKey !== monthKey || p.status === 'APPROVED_FINAL')
      .concat(previews.filter((p) => p.status === 'DRAFT_PREVIEW'));
    persistStore();
    res.json({ ok: true, monthKey, payrollRecords: previews });
  });

  router.post('/payroll/approve', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res, true);
    if (!auth) return;
    const payrollId = cleanStr(req.body?.payrollId, 120);
    const rec = store.payrollRecords.find((p) => p.id === payrollId);
    if (!rec) {
      res.status(404).json({ ok: false, error: 'Draft payroll record not found. Run preview first.' });
      return;
    }
    if (rec.status === 'APPROVED_FINAL') {
      res.status(409).json({ ok: false, error: 'Payroll record is already finalized.' });
      return;
    }
    rec.status = 'APPROVED_FINAL';
    rec.approvedByUid = auth.uid;
    rec.approvedByEmail = auth.email;
    rec.approvedAtIso = new Date().toISOString();

    appendAudit({
      actor: auth,
      action: 'PAYROLL_FINALIZED',
      entityType: 'payrollRecords',
      entityId: rec.id,
      summary: `Store Owner finalized payroll for ${rec.employeeName} (${rec.monthKey}) — Net ₹${rec.netPay}`,
      newValue: JSON.stringify({ netPay: rec.netPay, grossPay: rec.grossPay, lawfulDeductions: rec.lawfulDeductions }),
    });
    persistStore();
    res.json({ ok: true, record: rec });
  });

  // -------------------------------------------------------------------------
  // 13. Super Admin Analytics Dashboard
  // -------------------------------------------------------------------------
  router.get('/dashboard', async (req: Request, res: Response) => {
    const auth = await requireAdminAuth(req, res);
    if (!auth) return;
    const nowMs = Date.now();
    const ist = formatIstDateTime(nowMs);
    const sevenDaysAgoMs = nowMs - 7 * 24 * 60 * 60 * 1000;

    const activeEmployees = store.employees.filter((e) => e.active);
    const todayRecords = store.records.filter((r) => r.dateKeyIst === ist.dateKeyIst);
    const checkedInIds = new Set(
      todayRecords.filter((r) => r.attendanceType === 'CHECK_IN').map((r) => r.employeeId)
    );
    const checkedOutIds = new Set(
      todayRecords.filter((r) => r.attendanceType === 'CHECK_OUT').map((r) => r.employeeId)
    );
    const lateIds = new Set(
      todayRecords
        .filter((r) => r.attendanceType === 'CHECK_IN' && r.lateMinutes > 0)
        .map((r) => r.employeeId)
    );

    const recentFailures = store.verificationLogs
      .filter((l) => l.result === 'FAILED' && Date.parse(l.createdAtIso) >= sevenDaysAgoMs)
      .slice(0, 20);
    const replayBlocks7d = store.verificationLogs.filter(
      (l) => l.step === 'LIVE_PHOTO_REJECTED_REPLAY' && Date.parse(l.createdAtIso) >= sevenDaysAgoMs
    ).length;
    const manualReports = store.records
      .filter((r) => r.status === 'ADMIN_MANUAL_ATTENDANCE' && r.serverTimestampMs >= sevenDaysAgoMs)
      .slice(0, 20);

    res.json({
      ok: true,
      stats: {
        dateKeyIst: ist.dateKeyIst,
        totalActiveEmployees: activeEmployees.length,
        checkedInToday: checkedInIds.size,
        checkedOutToday: checkedOutIds.size,
        lateToday: lateIds.size,
        absentToday: Math.max(0, activeEmployees.length - checkedInIds.size),
        verificationFailures7d: recentFailures.length,
        manualAttendances7d: manualReports.length,
        replayBlocks7d,
        activeDevices: store.devices.filter((d) => d.status === 'ACTIVE').length,
        pendingCorrections: store.corrections.filter((c) => c.status === 'PENDING').length,
        recentFailures,
        manualReports,
      },
    });
  });

  return router;
}
