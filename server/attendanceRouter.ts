import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { Request, Response, Router } from 'express';
import * as XLSX from 'xlsx';

export interface VerifiedStaffUser {
  ok: true;
  uid: string;
  email: string;
  role: string;
  isOwner: boolean;
}

export interface AttendanceRouterDeps {
  verifyStaffRequest: (
    req: Request
  ) => Promise<VerifiedStaffUser | { ok: false; status: number; error: string }>;
  bootstrappedOwnerEmails: string[];
}

export const FACE_MODEL_NAME = '@vladmandic/face-api (ResNet-34 128-D + 68-Landmark)';
export const FACE_MODEL_LICENSE = 'MIT License';
export const DESCRIPTOR_LENGTH = 128;

type AttendanceType = 'CHECK_IN' | 'CHECK_OUT';
type DeviceStatus = 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
type VerificationMethod =
  | 'FACE_RECOGNITION'
  | 'ADMIN_MANUAL_OVERRIDE'
  | 'ALTERNATIVE_NON_BIOMETRIC'
  | 'LEGACY_WHATSAPP_VERIFIED_ATTENDANCE';
type RecordStatus =
  | 'CONFIRMED'
  | 'NEEDS_ADMIN_REVIEW'
  | 'MANUAL_REVIEW_APPROVED'
  | 'REJECTED'
  | 'ALTERNATIVE_VERIFICATION'
  | 'ADMIN_MANUAL_ATTENDANCE'
  | 'LEGACY_WHATSAPP_VERIFIED_ATTENDANCE';
type DayOutcome = 'PRESENT' | 'LATE' | 'EARLY_DEPARTURE' | 'HALF_DAY' | 'ABSENT' | 'APPROVED_LEAVE';
type LivenessStatus = 'PASS' | 'FAIL' | 'UNCERTAIN' | 'NOT_APPLICABLE' | 'LEGACY';

interface StoredEmployee {
  id: string;
  employeeCode: string;
  linkedStaffId?: string;
  name: string;
  email?: string;
  department: string;
  designation: string;
  whatsappPhone?: string;
  role: string;
  outletName: string;
  scheduleId: string;
  baseMonthlySalary: number;
  active: boolean;
  faceEnrolled: boolean;
  enrolledSampleCount: number;
  enrollmentModel?: string;
  faceEnrolledAtIso?: string;
  faceProfileUpdatedAtIso?: string;
  biometricConsentId?: string;
  biometricConsentGranted: boolean;
  alternativeVerificationAllowed: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

interface EncryptedPayload {
  iv: string;
  tag: string;
  ciphertext: string;
}

interface StoredFaceProfile {
  staffId: string;
  employeeCode: string;
  modelName: string;
  modelLicense: string;
  descriptorLength: number;
  sampleCount: number;
  encryptedSamples: EncryptedPayload;
  encryptedCentroid: EncryptedPayload;
  qualityStats: {
    avgBrightness: number;
    avgSharpness: number;
    minPairwiseDistance: number;
    maxPairwiseDistance: number;
  };
  enrolledAtIso: string;
  updatedAtIso: string;
  updatedByUid: string;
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

interface StoredRecord {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  department: string;
  designation: string;
  role: string;
  outletName: string;
  dateKeyIst: string;
  attendanceType: AttendanceType;
  status: RecordStatus;
  verificationMethod: VerificationMethod;
  dayOutcome?: DayOutcome;
  lateMinutes: number;
  earlyDepartureMinutes: number;
  overtimeMinutes: number;
  deviceId: string;
  matchDistance: number | null;
  cosineSimilarity: number | null;
  confidencePct: number | null;
  runnerUpDistance: number | null;
  livenessStatus: LivenessStatus;
  livenessScore: number | null;
  livenessDetails?: string;
  modelName?: string;
  reviewSnapshotDataUrl?: string;
  alternativeVerificationUsed: boolean;
  approvedByUid: string;
  approvedByEmail: string;
  approvedByRole: string;
  reason?: string;
  offlineQueued?: boolean;
  superAdminNotified: boolean;
  serverTimestampMs: number;
  serverTimestampIso: string;
  serverTimestampIst: string;
  windowOpenAtCapture: boolean;
  isLegacyRecord?: boolean;
  legacyLabel?: string;
}

interface StoredReviewItem {
  id: string;
  dateKeyIst: string;
  attendanceType: AttendanceType;
  candidateEmployeeId?: string;
  candidateEmployeeCode?: string;
  candidateEmployeeName?: string;
  candidateDepartment?: string;
  runnerUpEmployeeCode?: string;
  runnerUpEmployeeName?: string;
  matchDistance: number | null;
  cosineSimilarity: number | null;
  confidencePct: number | null;
  runnerUpDistance: number | null;
  livenessStatus: LivenessStatus;
  livenessScore: number | null;
  reasonCode:
    | 'LOW_CONFIDENCE'
    | 'AMBIGUOUS_SIMILAR_FACE'
    | 'LIVENESS_UNCERTAIN'
    | 'REPLAY_SUSPECTED'
    | 'OFFLINE_QUEUED_CHECK';
  reasonMessage: string;
  deviceId: string;
  snapshotDataUrl?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAtIso: string;
  createdAtIst: string;
  resolvedByEmail?: string;
  resolvedAtIso?: string;
  resolutionNote?: string;
  resultingRecordId?: string;
}

interface StoredVerificationLog {
  id: string;
  employeeId?: string;
  employeeCode?: string;
  employeeName?: string;
  deviceId: string;
  step: string;
  result: 'SUCCESS' | 'FAILED' | 'WARNING' | 'REVIEW';
  matchDistance?: number | null;
  confidencePct?: number | null;
  runnerUpDistance?: number | null;
  livenessStatus?: LivenessStatus;
  message: string;
  createdAtIso: string;
}

interface StoredEvent {
  id: string;
  eventType: string;
  employeeId?: string;
  employeeCode?: string;
  attendanceType?: AttendanceType;
  recordId?: string;
  deviceId: string;
  serverTimestampIso: string;
  serverTimestampIst: string;
  summary: string;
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
  earlyDepartureGraceMinutes: number;
  halfDayThresholdMinutes: number;
  overtimeStartsAfterMinutes: number;
  weeklyOffDays: number[];
}

interface StoredPolicy {
  matchDistanceThreshold: number;
  reviewDistanceThreshold: number;
  ambiguityMargin: number;
  minCosineSimilarity: number;
  minEnrollmentSamples: number;
  maxEnrollmentSamples: number;
  duplicateSampleMaxCosine: number;
  recognitionCooldownSeconds: number;
  minHoursBetweenCheckInAndOut: number;
  requireLivenessBlinkOrMotion: boolean;
  challengeMode: 'AUTO_ON_UNCERTAIN' | 'ALWAYS' | 'PASSIVE_ONLY';
  livenessEarBlinkThreshold: number;
  minSharpnessScore: number;
  minBrightness: number;
  maxBrightness: number;
  biometricRetentionDays: number;
  requireBiometricConsent: boolean;
  allowAlternativeNonBiometric: boolean;
  allowAdminManualOutsideWindow: boolean;
  enforceStrictAttendanceWindows: boolean;
  enableOfflineQueue: boolean;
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

interface StoredBusinessSettings {
  businessName: string;
  outletName: string;
  enforceSingleActivePc: boolean;
  superAdminAlertEmails: string[];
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

interface StoredPayroll {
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

interface StoredAdminSecurity {
  configured: boolean;
  passwordSalt?: string;
  passwordHash?: string;
  passwordUpdatedAtIso?: string;
  adminFaceEnrolled: boolean;
  adminFaceSampleCount: number;
  adminFaceUpdatedAtIso?: string;
  encryptedAdminFaceSamples?: EncryptedPayload;
  encryptedAdminFaceCentroid?: EncryptedPayload;
  requireBothPasswordAndFace: boolean;
  emergencyBypassEnabled?: boolean;
  emergencyBypassUpdatedAtIso?: string;
  emergencyBypassByEmail?: string;
  authorizedAdminFaceEmployeeIds?: string[];
  failedAttemptsCount: number;
  lockoutUntilMs?: number;
}

interface StoredSecurityIncident {
  id: string;
  incidentType:
    | 'WRONG_PASSWORD'
    | 'FACE_MISMATCH'
    | 'FACE_MISSING'
    | 'LOCKOUT_TRIGGERED'
    | 'LOCKED_ATTEMPT'
    | 'UNAUTHORIZED_ACCESS'
    | 'ADMIN_UNLOCK_SUCCESS'
    | 'ADMIN_PASSWORD_CHANGED'
    | 'ADMIN_FACE_ENROLLED'
    | 'OWNER_EMERGENCY_OVERRIDE'
    | 'DELEGATED_ADMIN_UPDATED';
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  attemptedAction: string;
  targetEntity?: string;
  actorUid: string;
  actorEmail: string;
  actorRole: string;
  ipAddress?: string;
  userAgent?: string;
  faceDistance?: number | null;
  faceConfidencePct?: number | null;
  snapshotDataUrl?: string;
  message: string;
  serverTimestampMs: number;
  serverTimestampIso: string;
  serverTimestampIst: string;
  reviewed: boolean;
}

interface AdminUnlockSession {
  tokenHash: string;
  uid: string;
  email: string;
  mode: 'PASSWORD_AND_FACE' | 'PASSWORD_ONLY';
  createdAtMs: number;
  expiresAtMs: number;
}

interface AttendanceStore {
  schemaVersion: number;
  employees: Record<string, StoredEmployee>;
  faceProfiles: Record<string, StoredFaceProfile>;
  devices: Record<string, StoredDevice>;
  records: StoredRecord[];
  reviewQueue: StoredReviewItem[];
  verificationLogs: StoredVerificationLog[];
  events: StoredEvent[];
  consents: StoredConsent[];
  auditLogs: StoredAuditLog[];
  schedules: StoredSchedule[];
  policy: StoredPolicy;
  businessSettings: StoredBusinessSettings;
  bonusPolicy: StoredBonusPolicy;
  salaryAdjustments: StoredSalaryAdjustment[];
  payrollRecords: StoredPayroll[];
  adminSecurity: StoredAdminSecurity;
  securityIncidents: StoredSecurityIncident[];
}

interface IncomingLiveness {
  blinksDetected?: number;
  headMoved?: boolean;
  yawDelta?: number;
  pitchDelta?: number;
  challengePrompt?: string;
  challengePassed?: boolean;
  motionVariance?: number;
  sharpness?: number;
  brightness?: number;
  glareRatio?: number;
  frameCountAnalyzed?: number;
  faceCount?: number;
  replaySuspected?: boolean;
  replayReason?: string;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function formatIst(ms: number): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(new Date(ms)) + ' IST';
}

function getDateKeyIst(ms: number): string {
  const d = new Date(ms + IST_OFFSET_MS);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getMinutesOfDayIst(ms: number): number {
  const d = new Date(ms + IST_OFFSET_MS);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

function parseHhMm(hhmm: string): number {
  const parts = String(hhmm || '00:00').split(':');
  const h = Number.parseInt(parts[0] || '0', 10);
  const m = Number.parseInt(parts[1] || '0', 10);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return Math.max(0, Math.min(23 * 60 + 59, h * 60 + m));
}

function isWithinWindow(minutesNow: number, startHhMm: string, endHhMm: string): boolean {
  const start = parseHhMm(startHhMm);
  const end = parseHhMm(endHhMm);
  if (start <= end) {
    return minutesNow >= start && minutesNow <= end;
  }
  return minutesNow >= start || minutesNow <= end;
}

function sha256(val: string): string {
  return crypto.createHash('sha256').update(val).digest('hex');
}

function randomId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
}

function sanitizeStr(raw: unknown, maxLen: number): string {
  return String(raw ?? '').trim().slice(0, maxLen);
}

function isValidDescriptor(arr: unknown): arr is number[] {
  if (!Array.isArray(arr) || arr.length !== DESCRIPTOR_LENGTH) return false;
  let normSq = 0;
  for (let i = 0; i < arr.length; i++) {
    const v = arr[i];
    if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > 10) return false;
    normSq += v * v;
  }
  return normSq > 0.01 && normSq < 1000;
}

function euclideanDistance(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < DESCRIPTOR_LENGTH; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < DESCRIPTOR_LENGTH; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  if (denom <= 1e-12) return 0;
  return dot / denom;
}

function computeCentroid(samples: number[][]): number[] {
  const out = new Array<number>(DESCRIPTOR_LENGTH).fill(0);
  if (!samples.length) return out;
  for (const s of samples) {
    for (let i = 0; i < DESCRIPTOR_LENGTH; i++) out[i] += s[i];
  }
  for (let i = 0; i < DESCRIPTOR_LENGTH; i++) out[i] /= samples.length;
  return out;
}

function distanceToConfidencePct(distance: number): number {
  // Smooth transparent mapping from Euclidean distance (0..1.0) to intuitive percentage
  const clamped = Math.max(0, Math.min(1, distance));
  const pct = Math.max(0, Math.min(99.9, (1 - clamped / 1.1) * 100));
  return Number(pct.toFixed(1));
}

function createDefaultSchedules(): StoredSchedule[] {
  return [
    {
      id: 'shift_morning',
      name: 'Morning Opening Shift',
      shiftStartIst: '09:00',
      shiftEndIst: '17:00',
      checkInWindowStartIst: '08:00',
      checkInWindowEndIst: '11:30',
      checkOutWindowStartIst: '16:30',
      checkOutWindowEndIst: '19:30',
      lateGraceMinutes: 10,
      earlyDepartureGraceMinutes: 10,
      halfDayThresholdMinutes: 120,
      overtimeStartsAfterMinutes: 30,
      weeklyOffDays: [0],
    },
    {
      id: 'shift_evening',
      name: 'Evening Parlour Shift',
      shiftStartIst: '14:00',
      shiftEndIst: '22:30',
      checkInWindowStartIst: '13:00',
      checkInWindowEndIst: '16:00',
      checkOutWindowStartIst: '21:30',
      checkOutWindowEndIst: '23:59',
      lateGraceMinutes: 10,
      earlyDepartureGraceMinutes: 10,
      halfDayThresholdMinutes: 120,
      overtimeStartsAfterMinutes: 30,
      weeklyOffDays: [1],
    },
  ];
}

function createDefaultPolicy(): StoredPolicy {
  return {
    matchDistanceThreshold: 0.48,
    reviewDistanceThreshold: 0.58,
    ambiguityMargin: 0.06,
    minCosineSimilarity: 0.86,
    minEnrollmentSamples: 5,
    maxEnrollmentSamples: 10,
    duplicateSampleMaxCosine: 0.996,
    recognitionCooldownSeconds: 60,
    minHoursBetweenCheckInAndOut: 0.02,
    requireLivenessBlinkOrMotion: true,
    challengeMode: 'AUTO_ON_UNCERTAIN',
    livenessEarBlinkThreshold: 0.22,
    minSharpnessScore: 12,
    minBrightness: 40,
    maxBrightness: 235,
    biometricRetentionDays: 365,
    requireBiometricConsent: true,
    allowAlternativeNonBiometric: true,
    allowAdminManualOutsideWindow: true,
    enforceStrictAttendanceWindows: false,
    enableOfflineQueue: true,
    privacyNoticeVersion: '2026-12-v2-face',
    updatedAtIso: new Date().toISOString(),
    updatedByEmail: 'system',
  };
}

function createEmptyStore(ownerEmails: string[]): AttendanceStore {
  return {
    schemaVersion: 2,
    employees: {},
    faceProfiles: {},
    devices: {},
    records: [],
    reviewQueue: [],
    verificationLogs: [],
    events: [],
    consents: [],
    auditLogs: [],
    schedules: createDefaultSchedules(),
    policy: createDefaultPolicy(),
    businessSettings: {
      businessName: 'One More Scoop',
      outletName: 'Renukoot Flagship (Hindalco Mall)',
      enforceSingleActivePc: true,
      superAdminAlertEmails: ownerEmails,
    },
    bonusPolicy: {
      id: 'default_bonus',
      name: 'Standard Parlour Attendance Bonus',
      perfectAttendanceBonus: 1500,
      maxLateDaysForBonus: 2,
      overtimeHourlyRateMultiplier: 1.25,
      latePenaltyPerIncident: 0,
      absentDeductionPerDayFactor: 1.0,
      halfDayDeductionFactor: 0.5,
      updatedAtIso: new Date().toISOString(),
    },
    salaryAdjustments: [],
    payrollRecords: [],
    adminSecurity: {
      configured: false,
      adminFaceEnrolled: false,
      adminFaceSampleCount: 0,
      requireBothPasswordAndFace: true,
      failedAttemptsCount: 0,
    },
    securityIncidents: [],
  };
}

export function createAttendanceRouter(deps: AttendanceRouterDeps): Router {
  const router = Router();
  const isVercel = process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);
  const dataDir = process.env.ATTENDANCE_DATA_DIR
    ? path.resolve(process.env.ATTENDANCE_DATA_DIR)
    : path.resolve(isVercel ? '/tmp' : process.cwd(), '.tmp_attendance');
  const storePath = path.join(dataDir, 'store.json');
  const keyFilePath = path.join(dataDir, '.face_enc_key');

  let storageWritable = true;
  try {
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
  } catch (err) {
    storageWritable = false;
    console.warn('Attendance dataDir not writable, falling back to in-memory mode:', err);
  }

  // Resolve encryption key for biometric vectors at rest (never hardcoded)
  let encryptionKey: Buffer;
  const envSecret = (process.env.ATTENDANCE_SIGNING_SECRET || '').trim();
  if (envSecret.length >= 16) {
    encryptionKey = crypto.createHash('sha256').update(envSecret).digest();
  } else {
    let loadedKey: Buffer | null = null;
    try {
      if (fs.existsSync(keyFilePath)) {
        const raw = fs.readFileSync(keyFilePath, 'utf8').trim();
        const buf = Buffer.from(raw, 'hex');
        if (buf.length === 32) loadedKey = buf;
      }
    } catch {
      loadedKey = null;
    }
    if (loadedKey) {
      encryptionKey = loadedKey;
    } else {
      encryptionKey = crypto.randomBytes(32);
      if (storageWritable) {
        try {
          fs.writeFileSync(keyFilePath, encryptionKey.toString('hex'), { mode: 0o600 });
        } catch {
          storageWritable = false;
        }
      }
    }
  }

  function encryptJson(obj: unknown): EncryptedPayload {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey, iv);
    const plaintext = Buffer.from(JSON.stringify(obj), 'utf8');
    const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const tag = cipher.getAuthTag();
    return {
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      ciphertext: encrypted.toString('base64'),
    };
  }

  function decryptJson<T>(payload: EncryptedPayload): T {
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      encryptionKey,
      Buffer.from(payload.iv, 'base64')
    );
    decipher.setAuthTag(Buffer.from(payload.tag, 'base64'));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(payload.ciphertext, 'base64')),
      decipher.final(),
    ]);
    return JSON.parse(plain.toString('utf8')) as T;
  }

  function loadAndMigrateStore(): AttendanceStore {
    if (!fs.existsSync(storePath)) {
      return createEmptyStore(deps.bootstrappedOwnerEmails);
    }
    try {
      const raw = JSON.parse(fs.readFileSync(storePath, 'utf8')) as Record<string, unknown>;
      const base = createEmptyStore(deps.bootstrappedOwnerEmails);

      // Preserve existing staff profiles cleanly while mapping old schema fields
      const rawEmployees = (raw.employees || {}) as Record<string, Record<string, unknown>>;
      for (const [id, emp] of Object.entries(rawEmployees)) {
        base.employees[id] = {
          id: String(emp.id || id),
          employeeCode: String(emp.employeeCode || id),
          linkedStaffId: emp.linkedStaffId ? String(emp.linkedStaffId) : undefined,
          name: String(emp.name || 'Staff Member'),
          email: emp.email ? String(emp.email) : undefined,
          department: String(emp.department || 'Parlour Operations'),
          designation: String(emp.designation || emp.role || 'Staff'),
          whatsappPhone: emp.whatsappPhone ? String(emp.whatsappPhone) : undefined,
          role: String(emp.role || 'POS Cashier'),
          outletName: String(emp.outletName || base.businessSettings.outletName),
          scheduleId: String(emp.scheduleId || base.schedules[0].id),
          baseMonthlySalary: Number(emp.baseMonthlySalary || 0),
          active: emp.active !== false,
          faceEnrolled: Boolean(emp.faceEnrolled),
          enrolledSampleCount: Number(emp.enrolledSampleCount || 0),
          enrollmentModel: emp.enrollmentModel ? String(emp.enrollmentModel) : undefined,
          faceEnrolledAtIso: emp.faceEnrolledAtIso ? String(emp.faceEnrolledAtIso) : undefined,
          faceProfileUpdatedAtIso: emp.faceProfileUpdatedAtIso
            ? String(emp.faceProfileUpdatedAtIso)
            : undefined,
          biometricConsentId: emp.biometricConsentId ? String(emp.biometricConsentId) : undefined,
          biometricConsentGranted: Boolean(emp.biometricConsentGranted),
          alternativeVerificationAllowed: Boolean(emp.alternativeVerificationAllowed),
          createdAtIso: String(emp.createdAtIso || new Date().toISOString()),
          updatedAtIso: String(emp.updatedAtIso || new Date().toISOString()),
        };
      }

      // Preserve existing enrolled face profiles if already migrated to v2
      if (raw.faceProfiles && typeof raw.faceProfiles === 'object') {
        base.faceProfiles = raw.faceProfiles as Record<string, StoredFaceProfile>;
      }

      // Preserve registered PC devices
      if (raw.devices && typeof raw.devices === 'object') {
        base.devices = raw.devices as Record<string, StoredDevice>;
      }

      // Preserve historical attendance records verbatim — tag old WhatsApp/QR records honestly!
      const rawRecords = Array.isArray(raw.records) ? (raw.records as Record<string, unknown>[]) : [];
      let migratedLegacyCount = 0;
      base.records = rawRecords.map((r) => {
        const isAlreadyV2 = Boolean(r.verificationMethod);
        const emp = base.employees[String(r.employeeId || '')];
        if (!isAlreadyV2) {
          migratedLegacyCount++;
          const oldStatus = String(r.status || 'VERIFIED');
          const wasManual = oldStatus === 'ADMIN_MANUAL_ATTENDANCE';
          const wasAlt = oldStatus === 'ALTERNATIVE_VERIFICATION';
          return {
            id: String(r.id || randomId('leg')),
            employeeId: String(r.employeeId || ''),
            employeeCode: String(r.employeeCode || emp?.employeeCode || ''),
            employeeName: String(r.employeeName || emp?.name || ''),
            department: String(r.department || emp?.department || 'Parlour Operations'),
            designation: String(r.designation || emp?.designation || r.role || 'Staff'),
            role: String(r.role || emp?.role || 'Staff'),
            outletName: String(r.outletName || emp?.outletName || base.businessSettings.outletName),
            dateKeyIst: String(r.dateKeyIst || getDateKeyIst(Number(r.serverTimestampMs || Date.now()))),
            attendanceType: r.attendanceType === 'CHECK_OUT' ? 'CHECK_OUT' : 'CHECK_IN',
            status: wasManual
              ? 'ADMIN_MANUAL_ATTENDANCE'
              : wasAlt
              ? 'ALTERNATIVE_VERIFICATION'
              : 'LEGACY_WHATSAPP_VERIFIED_ATTENDANCE',
            verificationMethod: wasManual
              ? 'ADMIN_MANUAL_OVERRIDE'
              : wasAlt
              ? 'ALTERNATIVE_NON_BIOMETRIC'
              : 'LEGACY_WHATSAPP_VERIFIED_ATTENDANCE',
            dayOutcome: (r.dayOutcome as DayOutcome) || 'PRESENT',
            lateMinutes: Number(r.lateMinutes || 0),
            earlyDepartureMinutes: Number(r.earlyDepartureMinutes || 0),
            overtimeMinutes: Number(r.overtimeMinutes || 0),
            deviceId: String(r.deviceId || 'legacy-pc'),
            matchDistance: null,
            cosineSimilarity: null,
            confidencePct: null,
            runnerUpDistance: null,
            livenessStatus: 'LEGACY',
            livenessScore: null,
            alternativeVerificationUsed: wasAlt,
            approvedByUid: String(r.approvedByUid || 'legacy'),
            approvedByEmail: String(r.approvedByEmail || 'legacy'),
            approvedByRole: String(r.approvedByRole || 'Store Owner'),
            reason: r.reason ? String(r.reason) : undefined,
            superAdminNotified: Boolean(r.superAdminNotified),
            serverTimestampMs: Number(r.serverTimestampMs || Date.now()),
            serverTimestampIso: String(r.serverTimestampIso || new Date().toISOString()),
            serverTimestampIst: String(
              r.serverTimestampIst || formatIst(Number(r.serverTimestampMs || Date.now()))
            ),
            windowOpenAtCapture: r.windowOpenAtCapture !== false,
            isLegacyRecord: true,
            legacyLabel: 'LEGACY WHATSAPP VERIFIED ATTENDANCE',
          } satisfies StoredRecord;
        }
        return r as unknown as StoredRecord;
      });

      if (Array.isArray(raw.reviewQueue)) {
        // Deduplicate any stacked PENDING items so max 1 snapshot exists per employee/date/action
        // and strip redundant base64 snapshots from resolved/rejected items.
        const seenPending = new Set<string>();
        const cleanedQueue: StoredReviewItem[] = [];
        for (const q of raw.reviewQueue as StoredReviewItem[]) {
          if (!q || typeof q !== 'object') continue;
          if (q.status === 'PENDING') {
            const key = `${q.candidateEmployeeId || 'unknown'}|${q.dateKeyIst}|${q.attendanceType}`;
            if (seenPending.has(key)) continue;
            seenPending.add(key);
            cleanedQueue.push(q);
          } else {
            // Resolved (APPROVED/REJECTED): drop duplicate snapshot from queue to save server space
            cleanedQueue.push({ ...q, snapshotDataUrl: undefined });
          }
        }
        base.reviewQueue = cleanedQueue.slice(0, 100);
      }
      if (Array.isArray(raw.verificationLogs)) {
        base.verificationLogs = raw.verificationLogs as StoredVerificationLog[];
      }
      if (Array.isArray(raw.events)) base.events = raw.events as StoredEvent[];
      if (Array.isArray(raw.consents)) base.consents = raw.consents as StoredConsent[];
      if (Array.isArray(raw.auditLogs)) base.auditLogs = raw.auditLogs as StoredAuditLog[];
      if (Array.isArray(raw.schedules) && raw.schedules.length > 0) {
        base.schedules = (raw.schedules as Record<string, unknown>[]).map((s) => ({
          id: String(s.id),
          name: String(s.name),
          shiftStartIst: String(s.shiftStartIst || '09:00'),
          shiftEndIst: String(s.shiftEndIst || '17:00'),
          checkInWindowStartIst: String(s.checkInWindowStartIst || '08:00'),
          checkInWindowEndIst: String(s.checkInWindowEndIst || '11:30'),
          checkOutWindowStartIst: String(s.checkOutWindowStartIst || '16:30'),
          checkOutWindowEndIst: String(s.checkOutWindowEndIst || '19:30'),
          lateGraceMinutes: Number(s.lateGraceMinutes ?? 10),
          earlyDepartureGraceMinutes: Number(s.earlyDepartureGraceMinutes ?? 10),
          halfDayThresholdMinutes: Number(s.halfDayThresholdMinutes ?? 120),
          overtimeStartsAfterMinutes: Number(s.overtimeStartsAfterMinutes ?? 30),
          weeklyOffDays: Array.isArray(s.weeklyOffDays) ? (s.weeklyOffDays as number[]) : [0],
        }));
      }
      if (raw.policy && typeof raw.policy === 'object') {
        base.policy = { ...createDefaultPolicy(), ...(raw.policy as Partial<StoredPolicy>) };
      }
      if (raw.businessSettings && typeof raw.businessSettings === 'object') {
        base.businessSettings = {
          ...base.businessSettings,
          ...(raw.businessSettings as Partial<StoredBusinessSettings>),
        };
      }
      if (raw.bonusPolicy && typeof raw.bonusPolicy === 'object') {
        base.bonusPolicy = { ...base.bonusPolicy, ...(raw.bonusPolicy as Partial<StoredBonusPolicy>) };
      }
      if (Array.isArray(raw.salaryAdjustments)) {
        base.salaryAdjustments = raw.salaryAdjustments as StoredSalaryAdjustment[];
      }
      if (Array.isArray(raw.payrollRecords)) {
        base.payrollRecords = raw.payrollRecords as StoredPayroll[];
      }
      if (raw.adminSecurity && typeof raw.adminSecurity === 'object') {
        base.adminSecurity = {
          ...base.adminSecurity,
          ...(raw.adminSecurity as Partial<StoredAdminSecurity>),
        };
      }
      if (Array.isArray(raw.securityIncidents)) {
        base.securityIncidents = raw.securityIncidents as StoredSecurityIncident[];
      }

      if (migratedLegacyCount > 0) {
        base.verificationLogs.unshift({
          id: randomId('vlog'),
          deviceId: 'system',
          step: 'LEGACY_IMPORT_PRESERVED',
          result: 'WARNING',
          message: `Preserved ${migratedLegacyCount} historical WhatsApp/QR attendance record(s) labeled LEGACY WHATSAPP VERIFIED ATTENDANCE.`,
          createdAtIso: new Date().toISOString(),
        });
      }

      base.schemaVersion = 2;
      if (storageWritable) {
        try {
          fs.writeFileSync(storePath, JSON.stringify(base, null, 2), { mode: 0o600 });
        } catch {
          storageWritable = false;
        }
      }
      return base;
    } catch (err) {
      console.error('Failed to load attendance store, starting clean:', err);
      return createEmptyStore(deps.bootstrappedOwnerEmails);
    }
  }

  let store: AttendanceStore = loadAndMigrateStore();

  function saveStore(): void {
    if (!storageWritable) return;
    try {
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }
      const tmpPath = `${storePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), { mode: 0o600 });
      fs.renameSync(tmpPath, storePath);
    } catch (err) {
      storageWritable = false;
      console.warn('Attendance store write skipped on read-only filesystem:', err);
    }
  }

  function addAudit(entry: Omit<StoredAuditLog, 'id' | 'serverTimestampIso' | 'immutable'>): void {
    store.auditLogs.unshift({
      ...entry,
      id: randomId('aud'),
      serverTimestampIso: new Date().toISOString(),
      immutable: true,
    });
    if (store.auditLogs.length > 2000) store.auditLogs = store.auditLogs.slice(0, 2000);
  }

  function addVerificationLog(entry: Omit<StoredVerificationLog, 'id' | 'createdAtIso'>): void {
    store.verificationLogs.unshift({
      ...entry,
      id: randomId('vlog'),
      createdAtIso: new Date().toISOString(),
    });
    if (store.verificationLogs.length > 2000) {
      store.verificationLogs = store.verificationLogs.slice(0, 2000);
    }
  }

  function addEvent(
    eventType: string,
    summary: string,
    extra: { employeeId?: string; employeeCode?: string; attendanceType?: AttendanceType; recordId?: string; deviceId: string }
  ): void {
    const nowMs = Date.now();
    store.events.unshift({
      id: randomId('evt'),
      eventType,
      summary,
      ...extra,
      serverTimestampIso: new Date(nowMs).toISOString(),
      serverTimestampIst: formatIst(nowMs),
    });
    if (store.events.length > 2000) store.events = store.events.slice(0, 2000);
  }

  function publicDevice(d: StoredDevice) {
    const { tokenHash: _omit, ...rest } = d;
    void _omit;
    return rest;
  }

  // ---- Admin Security Vault (scrypt + AES-256-GCM Admin Face + Timed Unlock + Tamper Log) ----
  const ADMIN_UNLOCK_TTL_MS = 15 * 60 * 1000; // 15 minutes
  const MAX_FAILED_ATTEMPTS = 5;
  const LOCKOUT_DURATION_MS = 5 * 60 * 1000; // 5 minutes cooldown
  const activeUnlockSessions = new Map<string, AdminUnlockSession>();

  function hashPassword(password: string, saltHex?: string): { salt: string; hash: string } {
    const salt = saltHex || crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    return { salt, hash: derived };
  }

  function verifyPassword(password: string, salt: string, storedHash: string): boolean {
    if (!salt || !storedHash) return false;
    const derived = crypto.scryptSync(password, salt, 64);
    const stored = Buffer.from(storedHash, 'hex');
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  }

  function pruneExpiredUnlockSessions(): void {
    const now = Date.now();
    for (const [k, s] of activeUnlockSessions.entries()) {
      if (now >= s.expiresAtMs) activeUnlockSessions.delete(k);
    }
  }

  function getValidUnlockSession(req: Request, actor: VerifiedStaffUser): AdminUnlockSession | null {
    pruneExpiredUnlockSessions();
    const rawToken = sanitizeStr(req.header('X-Admin-Unlock-Token'), 128);
    if (!rawToken) return null;
    const tokenHash = sha256(rawToken);
    const session = activeUnlockSessions.get(tokenHash);
    if (!session) return null;
    if (session.uid !== actor.uid || Date.now() >= session.expiresAtMs) {
      return null;
    }
    return session;
  }

  function getClientMeta(req: Request) {
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    return {
      ipAddress: sanitizeStr(forwarded || req.socket?.remoteAddress || '', 64) || undefined,
      userAgent: sanitizeStr(req.headers['user-agent'] || '', 220) || undefined,
    };
  }

  function recordSecurityIncident(params: {
    incidentType: StoredSecurityIncident['incidentType'];
    severity: StoredSecurityIncident['severity'];
    attemptedAction: string;
    targetEntity?: string;
    actor: VerifiedStaffUser;
    req: Request;
    faceDistance?: number | null;
    faceConfidencePct?: number | null;
    snapshotDataUrl?: string;
    message: string;
  }): StoredSecurityIncident {
    const nowMs = Date.now();
    const meta = getClientMeta(params.req);
    const safeSnap =
      typeof params.snapshotDataUrl === 'string' && params.snapshotDataUrl.startsWith('data:image/')
        ? params.snapshotDataUrl.slice(0, 120000)
        : undefined;
    const inc: StoredSecurityIncident = {
      id: randomId('sec'),
      incidentType: params.incidentType,
      severity: params.severity,
      attemptedAction: sanitizeStr(params.attemptedAction, 120),
      targetEntity: params.targetEntity ? sanitizeStr(params.targetEntity, 120) : undefined,
      actorUid: params.actor.uid,
      actorEmail: params.actor.email,
      actorRole: params.actor.role,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      faceDistance: params.faceDistance ?? null,
      faceConfidencePct: params.faceConfidencePct ?? null,
      snapshotDataUrl: safeSnap,
      message: sanitizeStr(params.message, 400),
      serverTimestampMs: nowMs,
      serverTimestampIso: new Date(nowMs).toISOString(),
      serverTimestampIst: formatIst(nowMs),
      reviewed: params.severity === 'INFO',
    };
    store.securityIncidents.unshift(inc);
    if (store.securityIncidents.length > 500) {
      store.securityIncidents = store.securityIncidents.slice(0, 500);
    }
    addAudit({
      actorUid: params.actor.uid,
      actorEmail: params.actor.email,
      actorRole: params.actor.role,
      action: `SECURITY_${params.incidentType}`,
      entityType: 'adminSecurity',
      entityId: inc.id,
      summary: `${params.message} [Action: ${params.attemptedAction}]`,
    });
    return inc;
  }

  function getAdminSecurityStatusPayload(req: Request, actor: VerifiedStaffUser) {
    const sec = store.adminSecurity;
    const nowMs = Date.now();
    const lockoutRemainingSeconds =
      sec.lockoutUntilMs && sec.lockoutUntilMs > nowMs
        ? Math.ceil((sec.lockoutUntilMs - nowMs) / 1000)
        : 0;
    const emergencyBypassEnabled = Boolean(sec.emergencyBypassEnabled);
    const session = getValidUnlockSession(req, actor);
    const unreadAlertCount = store.securityIncidents.filter(
      (i) => !i.reviewed && (i.severity === 'WARNING' || i.severity === 'CRITICAL')
    ).length;
    const delegatedIds = Array.isArray(sec.authorizedAdminFaceEmployeeIds)
      ? sec.authorizedAdminFaceEmployeeIds.filter((id) => Boolean(store.employees[id]))
      : [];
    const authorizedAdminFaceNames = delegatedIds
      .map((id) => store.employees[id]?.name)
      .filter((n): n is string => Boolean(n));

    return {
      configured: Boolean(sec.configured && sec.passwordHash && sec.passwordSalt),
      adminFaceEnrolled: Boolean(
        (sec.adminFaceEnrolled && sec.encryptedAdminFaceSamples) ||
          delegatedIds.some((id) => Boolean(store.faceProfiles[id]))
      ),
      adminFaceSampleCount: sec.adminFaceSampleCount || 0,
      adminFaceUpdatedAtIso: sec.adminFaceUpdatedAtIso,
      requireBothPasswordAndFace: sec.requireBothPasswordAndFace !== false,
      emergencyBypassEnabled,
      emergencyBypassUpdatedAtIso: sec.emergencyBypassUpdatedAtIso,
      emergencyBypassByEmail: sec.emergencyBypassByEmail,
      authorizedAdminFaceEmployeeIds: delegatedIds,
      authorizedAdminFaceNames,
      unlocked: emergencyBypassEnabled || Boolean(session),
      unlockExpiresAtMs: emergencyBypassEnabled ? undefined : session?.expiresAtMs,
      unlockExpiresAtIst: emergencyBypassEnabled
        ? undefined
        : session
        ? formatIst(session.expiresAtMs)
        : undefined,
      unlockedMode: emergencyBypassEnabled
        ? 'OWNER_EMERGENCY_BYPASS'
        : session?.mode,
      failedAttemptsCount: sec.failedAttemptsCount || 0,
      lockoutUntilMs: sec.lockoutUntilMs && sec.lockoutUntilMs > nowMs ? sec.lockoutUntilMs : undefined,
      lockoutRemainingSeconds,
      unreadAlertCount,
      passwordUpdatedAtIso: sec.passwordUpdatedAtIso,
    };
  }

  function matchEncryptedSamples(
    incomingDescriptor: number[],
    encryptedSamples?: EncryptedPayload,
    encryptedCentroid?: EncryptedPayload
  ): { matched: boolean; distance: number; confidencePct: number; cosine: number } | null {
    if (!encryptedSamples) return null;
    try {
      const samples = decryptJson<number[][]>(encryptedSamples);
      const centroid = encryptedCentroid ? decryptJson<number[]>(encryptedCentroid) : null;
      if (!samples.length) return null;
      let bestDist = Infinity;
      let bestCos = -1;
      for (const s of samples) {
        if (!isValidDescriptor(s)) continue;
        const d = euclideanDistance(incomingDescriptor, s);
        const c = cosineSimilarity(incomingDescriptor, s);
        if (d < bestDist) {
          bestDist = d;
          bestCos = c;
        }
      }
      const centroidDist =
        centroid && isValidDescriptor(centroid)
          ? euclideanDistance(incomingDescriptor, centroid)
          : bestDist;
      const eff = Number((bestDist * 0.6 + centroidDist * 0.4).toFixed(4));
      const threshold = Math.max(0.48, Math.min(0.56, store.policy.matchDistanceThreshold + 0.04));
      const matched = eff <= threshold && bestCos >= 0.82;
      return {
        matched,
        distance: eff,
        confidencePct: distanceToConfidencePct(eff),
        cosine: Number(bestCos.toFixed(4)),
      };
    } catch {
      return null;
    }
  }

  function evaluateAdminFaceMatch(incomingDescriptor: number[]): {
    matched: boolean;
    distance: number;
    confidencePct: number;
    cosine: number;
    matchedByName?: string;
  } | null {
    const sec = store.adminSecurity;
    let bestOverall: {
      matched: boolean;
      distance: number;
      confidencePct: number;
      cosine: number;
      matchedByName?: string;
    } | null = null;

    // 1. Primary Admin Face
    if (sec.adminFaceEnrolled && sec.encryptedAdminFaceSamples) {
      const primary = matchEncryptedSamples(
        incomingDescriptor,
        sec.encryptedAdminFaceSamples,
        sec.encryptedAdminFaceCentroid
      );
      if (primary) {
        bestOverall = { ...primary, matchedByName: 'Primary Admin' };
      }
    }

    // 2. Owner-delegated Staff Faces (for when sub-admin is absent/sick/changed)
    const delegatedIds = Array.isArray(sec.authorizedAdminFaceEmployeeIds)
      ? sec.authorizedAdminFaceEmployeeIds
      : [];
    for (const empId of delegatedIds) {
      const emp = store.employees[empId];
      const profile = store.faceProfiles[empId];
      if (!emp || !emp.active || !profile) continue;
      const res = matchEncryptedSamples(
        incomingDescriptor,
        profile.encryptedSamples,
        profile.encryptedCentroid
      );
      if (!res) continue;
      if (!bestOverall || res.distance < bestOverall.distance) {
        bestOverall = { ...res, matchedByName: `${emp.name} (${emp.employeeCode})` };
      }
    }

    return bestOverall;
  }

  function requireAdminUnlocked(
    req: Request,
    res: Response,
    actor: VerifiedStaffUser,
    actionLabel: string,
    targetEntity?: string
  ): boolean {
    // If Admin Security password hasn't been configured yet OR Owner turned on Emergency Bypass
    if (
      !store.adminSecurity.configured ||
      !store.adminSecurity.passwordHash ||
      store.adminSecurity.emergencyBypassEnabled
    ) {
      return true;
    }
    const session = getValidUnlockSession(req, actor);
    if (session) return true;

    recordSecurityIncident({
      incidentType: 'UNAUTHORIZED_ACCESS',
      severity: 'CRITICAL',
      attemptedAction: actionLabel,
      targetEntity,
      actor,
      req,
      message: `Blocked unauthorized attempt to "${actionLabel}" without valid Admin Password + Face unlock.`,
    });
    saveStore();
    res.status(423).json({
      ok: false,
      locked: true,
      error: 'Admin Security Lock active. Verify Admin Password and Face to continue.',
    });
    return false;
  }

  function resolveAuthorizedDevice(req: Request): { ok: true; device: StoredDevice } | { ok: false; error: string } {
    const deviceId = sanitizeStr(req.header('X-Attendance-Device-Id'), 64);
    const deviceToken = sanitizeStr(req.header('X-Attendance-Device-Token'), 256);
    if (!deviceId || !deviceToken) {
      return { ok: false, error: 'This PC is not paired as an authorized attendance device.' };
    }
    const device = store.devices[deviceId];
    if (!device) return { ok: false, error: 'Unknown attendance device ID.' };
    if (device.status !== 'ACTIVE') {
      return { ok: false, error: `Device is ${device.status}. Only ACTIVE devices may record attendance.` };
    }
    const incomingHash = sha256(deviceToken);
    const bufA = Buffer.from(incomingHash, 'hex');
    const bufB = Buffer.from(device.tokenHash, 'hex');
    if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
      return { ok: false, error: 'Invalid device authentication token.' };
    }
    device.lastSeenAtIso = new Date().toISOString();
    return { ok: true, device };
  }

  async function requireAdmin(req: Request, res: Response): Promise<VerifiedStaffUser | null> {
    const authResult = await deps.verifyStaffRequest(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({ ok: false, error: authResult.error });
      return null;
    }
    const allowedRoles = ['Store Owner', 'Outlet Manager'];
    if (!authResult.isOwner && !allowedRoles.includes(authResult.role)) {
      res.status(403).json({
        ok: false,
        error: 'Attendance management requires Store Owner or Outlet Manager access.',
      });
      return null;
    }
    return authResult;
  }

  function computeShiftMetrics(
    schedule: StoredSchedule,
    attendanceType: AttendanceType,
    nowMs: number
  ): {
    lateMinutes: number;
    earlyDepartureMinutes: number;
    overtimeMinutes: number;
    dayOutcome: DayOutcome;
    windowOpen: boolean;
  } {
    const minNow = getMinutesOfDayIst(nowMs);
    if (attendanceType === 'CHECK_IN') {
      const windowOpen = isWithinWindow(minNow, schedule.checkInWindowStartIst, schedule.checkInWindowEndIst);
      const shiftStart = parseHhMm(schedule.shiftStartIst);
      const rawLate = Math.max(0, minNow - shiftStart);
      const lateMinutes = rawLate > schedule.lateGraceMinutes ? rawLate : 0;
      const dayOutcome: DayOutcome =
        lateMinutes >= schedule.halfDayThresholdMinutes
          ? 'HALF_DAY'
          : lateMinutes > 0
          ? 'LATE'
          : 'PRESENT';
      return { lateMinutes, earlyDepartureMinutes: 0, overtimeMinutes: 0, dayOutcome, windowOpen };
    }

    const windowOpen = isWithinWindow(minNow, schedule.checkOutWindowStartIst, schedule.checkOutWindowEndIst);
    const shiftEnd = parseHhMm(schedule.shiftEndIst);
    const earlyRaw = Math.max(0, shiftEnd - minNow);
    const earlyDepartureMinutes = earlyRaw > schedule.earlyDepartureGraceMinutes ? earlyRaw : 0;
    const overtimeRaw = Math.max(0, minNow - shiftEnd);
    const overtimeMinutes = overtimeRaw >= schedule.overtimeStartsAfterMinutes ? overtimeRaw : 0;
    const dayOutcome: DayOutcome = earlyDepartureMinutes > 0 ? 'EARLY_DEPARTURE' : 'PRESENT';
    return { lateMinutes: 0, earlyDepartureMinutes, overtimeMinutes, dayOutcome, windowOpen };
  }

  function evaluateMatching(incomingDescriptor: number[]) {
    const activeEmployees = Object.values(store.employees).filter((e) => e.active);
    const candidates: Array<{
      employee: StoredEmployee;
      bestDistance: number;
      centroidDistance: number;
      effectiveDistance: number;
      cosine: number;
    }> = [];

    for (const emp of activeEmployees) {
      const profile = store.faceProfiles[emp.id];
      if (!profile) continue;
      let samples: number[][] = [];
      let centroid: number[] = [];
      try {
        samples = decryptJson<number[][]>(profile.encryptedSamples);
        centroid = decryptJson<number[]>(profile.encryptedCentroid);
      } catch {
        continue;
      }
      if (!samples.length) continue;

      let bestDistance = Infinity;
      let bestCosine = -1;
      for (const s of samples) {
        if (!isValidDescriptor(s)) continue;
        const d = euclideanDistance(incomingDescriptor, s);
        const c = cosineSimilarity(incomingDescriptor, s);
        if (d < bestDistance) {
          bestDistance = d;
          bestCosine = c;
        }
      }
      const centroidDistance = isValidDescriptor(centroid)
        ? euclideanDistance(incomingDescriptor, centroid)
        : bestDistance;
      // Blend best sample distance (60%) and centroid distance (40%) to resist single-frame noise
      const effectiveDistance = bestDistance * 0.6 + centroidDistance * 0.4;
      candidates.push({
        employee: emp,
        bestDistance: Number(bestDistance.toFixed(4)),
        centroidDistance: Number(centroidDistance.toFixed(4)),
        effectiveDistance: Number(effectiveDistance.toFixed(4)),
        cosine: Number(bestCosine.toFixed(4)),
      });
    }

    candidates.sort((a, b) => a.effectiveDistance - b.effectiveDistance);
    return candidates;
  }

  function getTodayRecordsForEmployee(employeeId: string, dateKeyIst: string): StoredRecord[] {
    return store.records.filter(
      (r) =>
        r.employeeId === employeeId &&
        r.dateKeyIst === dateKeyIst &&
        r.status !== 'REJECTED' &&
        !r.isLegacyRecord
    );
  }

  function evaluateLiveness(liveness: IncomingLiveness | undefined): {
    status: LivenessStatus;
    score: number;
    details: string;
    replaySuspected: boolean;
    replayReason?: string;
  } {
    if (!liveness) {
      return {
        status: 'UNCERTAIN',
        score: 0.4,
        details: 'No live motion telemetry provided.',
        replaySuspected: false,
      };
    }

    const blinks = Math.max(0, Number(liveness.blinksDetected || 0));
    const headMoved = Boolean(liveness.headMoved);
    const challengePassed = Boolean(liveness.challengePassed);
    const motionVariance = Math.max(0, Number(liveness.motionVariance || 0));
    const sharpness = Math.max(0, Number(liveness.sharpness || 0));
    const brightness = Math.max(0, Number(liveness.brightness || 0));
    const glareRatio = Math.max(0, Number(liveness.glareRatio || 0));
    const frames = Math.max(1, Number(liveness.frameCountAnalyzed || 1));

    // Heuristic photo/screen replay checks (transparent: NOT certified ISO anti-spoofing!)
    if (liveness.replaySuspected) {
      return {
        status: 'FAIL',
        score: 0.15,
        details: liveness.replayReason || 'Replay/spoof heuristic flagged.',
        replaySuspected: true,
        replayReason: liveness.replayReason || 'Replay/spoof heuristic flagged.',
      };
    }
    if (glareRatio > 0.22) {
      return {
        status: 'FAIL',
        score: 0.25,
        details: `Excessive screen glare detected (${(glareRatio * 100).toFixed(1)}% saturated pixels).`,
        replaySuspected: true,
        replayReason: 'Excessive bright screen glare detected on face region.',
      };
    }
    if (frames >= 6 && motionVariance < 0.0005 && blinks === 0 && !headMoved) {
      return {
        status: 'UNCERTAIN',
        score: 0.35,
        details: 'Frame sequence appears nearly static — possible printed photo or frozen feed.',
        replaySuspected: true,
        replayReason: 'Very low facial motion across live frames.',
      };
    }

    let score = 0.35;
    const notes: string[] = [];
    if (blinks > 0) {
      score += 0.3;
      notes.push(`${blinks} blink(s)`);
    }
    if (headMoved) {
      score += 0.2;
      notes.push('head movement');
    }
    if (challengePassed) {
      score += 0.15;
      notes.push('challenge passed');
    }
    if (sharpness >= store.policy.minSharpnessScore) {
      score += 0.05;
    } else {
      notes.push(`soft focus (${sharpness.toFixed(1)})`);
    }
    if (brightness < store.policy.minBrightness || brightness > store.policy.maxBrightness) {
      score -= 0.1;
      notes.push(`lighting ${brightness.toFixed(0)}`);
    }

    const clamped = Number(Math.max(0, Math.min(1, score)).toFixed(2));
    const passed =
      challengePassed ||
      !store.policy.requireLivenessBlinkOrMotion ||
      blinks > 0 ||
      headMoved;

    return {
      status: passed ? 'PASS' : 'UNCERTAIN',
      score: clamped,
      details: notes.length ? notes.join(', ') : 'Passive live frame check',
      replaySuspected: false,
    };
  }

  function recordAttendanceCore(params: {
    emp: StoredEmployee;
    attendanceType: AttendanceType;
    status: RecordStatus;
    verificationMethod: VerificationMethod;
    deviceId: string;
    actor: VerifiedStaffUser;
    matchDistance: number | null;
    cosineSim: number | null;
    confidencePct: number | null;
    runnerUpDistance: number | null;
    livenessStatus: LivenessStatus;
    livenessScore: number | null;
    livenessDetails?: string;
    reason?: string;
    snapshotDataUrl?: string;
    alternativeVerificationUsed?: boolean;
    offlineQueued?: boolean;
    nowMs?: number;
  }): StoredRecord {
    const nowMs = params.nowMs ?? Date.now();
    const dateKeyIst = getDateKeyIst(nowMs);
    const schedule =
      store.schedules.find((s) => s.id === params.emp.scheduleId) || store.schedules[0];
    const metrics = computeShiftMetrics(schedule, params.attendanceType, nowMs);

    const rec: StoredRecord = {
      id: randomId('att'),
      employeeId: params.emp.id,
      employeeCode: params.emp.employeeCode,
      employeeName: params.emp.name,
      department: params.emp.department,
      designation: params.emp.designation,
      role: params.emp.role,
      outletName: params.emp.outletName,
      dateKeyIst,
      attendanceType: params.attendanceType,
      status: params.status,
      verificationMethod: params.verificationMethod,
      dayOutcome: metrics.dayOutcome,
      lateMinutes: metrics.lateMinutes,
      earlyDepartureMinutes: metrics.earlyDepartureMinutes,
      overtimeMinutes: metrics.overtimeMinutes,
      deviceId: params.deviceId,
      matchDistance: params.matchDistance,
      cosineSimilarity: params.cosineSim,
      confidencePct: params.confidencePct,
      runnerUpDistance: params.runnerUpDistance,
      livenessStatus: params.livenessStatus,
      livenessScore: params.livenessScore,
      livenessDetails: params.livenessDetails,
      modelName: params.verificationMethod === 'FACE_RECOGNITION' ? FACE_MODEL_NAME : undefined,
      reviewSnapshotDataUrl: params.snapshotDataUrl?.slice(0, 120000),
      alternativeVerificationUsed: Boolean(params.alternativeVerificationUsed),
      approvedByUid: params.actor.uid,
      approvedByEmail: params.actor.email,
      approvedByRole: params.actor.role,
      reason: params.reason,
      offlineQueued: Boolean(params.offlineQueued),
      superAdminNotified:
        params.verificationMethod === 'ADMIN_MANUAL_OVERRIDE' ||
        params.status === 'MANUAL_REVIEW_APPROVED',
      serverTimestampMs: nowMs,
      serverTimestampIso: new Date(nowMs).toISOString(),
      serverTimestampIst: formatIst(nowMs),
      windowOpenAtCapture: metrics.windowOpen,
    };

    store.records.unshift(rec);
    if (store.records.length > 10000) store.records = store.records.slice(0, 10000);
    return rec;
  }

  // Note: allow larger JSON payload strictly for optional review thumbnail / 10x128 descriptors
  router.use(express.json({ limit: '4mb' }));

  // Strict server-side lock gate: while Admin Security Lock is configured, NO attendance
  // data, staff records, biometrics, reports, or exports can be accessed without a valid
  // Admin Password (+ Face) unlock token.
  const ADMIN_LOCK_OPEN_PATHS = new Set([
    '/admin-security/status',
    '/admin-security/setup',
    '/admin-security/unlock',
    '/admin-security/lock',
    '/owner-security/overview',
    '/owner-security/toggle-lock',
    '/owner-security/delegated-admins',
  ]);

  router.use(async (req: Request, res: Response, next) => {
    if (req.method === 'OPTIONS') {
      next();
      return;
    }
    const normalizedPath = req.path.replace(/\/+$/, '') || '/';
    if (ADMIN_LOCK_OPEN_PATHS.has(normalizedPath)) {
      next();
      return;
    }
    if (
      !store.adminSecurity.configured ||
      !store.adminSecurity.passwordHash ||
      store.adminSecurity.emergencyBypassEnabled
    ) {
      next();
      return;
    }
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    if (
      !requireAdminUnlocked(
        req,
        res,
        actor,
        `Access Attendance API (${req.method} ${normalizedPath})`,
        normalizedPath
      )
    ) {
      return;
    }
    next();
  });

  // ------------------------------------------------------------------
  // 1. System Status
  // ------------------------------------------------------------------
  router.get('/status', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;

    const nowMs = Date.now();
    const deviceHeaderId = sanitizeStr(req.header('X-Attendance-Device-Id'), 64);
    const deviceRes = deviceHeaderId ? resolveAuthorizedDevice(req) : null;
    const registeredDevice = deviceRes && deviceRes.ok ? publicDevice(deviceRes.device) : null;

    const activeDeviceCount = Object.values(store.devices).filter((d) => d.status === 'ACTIVE').length;
    const defaultSchedule = store.schedules[0];
    const minNow = getMinutesOfDayIst(nowMs);
    const legacyRecordCount = store.records.filter((r) => r.isLegacyRecord).length;
    const pendingReviewCount = store.reviewQueue.filter((q) => q.status === 'PENDING').length;

    res.json({
      ok: true,
      serverNowMs: nowMs,
      serverNowIso: new Date(nowMs).toISOString(),
      serverNowIst: formatIst(nowMs),
      dateKeyIst: getDateKeyIst(nowMs),
      modelName: FACE_MODEL_NAME,
      modelLicense: FACE_MODEL_LICENSE,
      modelWeightsPath: '/models/face-api',
      descriptorDimension: DESCRIPTOR_LENGTH,
      enrolledProfileCount: Object.keys(store.faceProfiles).length,
      encryptionAtRestEnabled: true,
      persistenceMode: 'LOCAL_FILE_JSON',
      activeDeviceCount,
      registeredDevice,
      policy: store.policy,
      schedules: store.schedules,
      businessSettings: store.businessSettings,
      checkInWindowOpen: isWithinWindow(
        minNow,
        defaultSchedule.checkInWindowStartIst,
        defaultSchedule.checkInWindowEndIst
      ),
      checkOutWindowOpen: isWithinWindow(
        minNow,
        defaultSchedule.checkOutWindowStartIst,
        defaultSchedule.checkOutWindowEndIst
      ),
      pendingReviewCount,
      legacyRecordCount,
      currentRole: actor.role,
      isOwner: actor.isOwner,
      adminSecurity: getAdminSecurityStatusPayload(req, actor),
      environmentNote:
        'Embeddings are AES-256-GCM encrypted at rest and matched strictly on the server. Note: on serverless platforms (e.g. Vercel), replace local .tmp_attendance/store.json with persistent Firestore/Cloud SQL storage.',
    });
  });

  // ------------------------------------------------------------------
  // 1B. Admin Security Gate (Password + Admin Face + Intrusion Evidence)
  // ------------------------------------------------------------------
  router.get('/admin-security/status', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    res.json({ ok: true, status: getAdminSecurityStatusPayload(req, actor) });
  });

  router.post('/admin-security/setup', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    if (!actor.isOwner) {
      res.status(403).json({
        ok: false,
        error: 'Only the Store Owner can configure the initial Admin Security Password & Face.',
      });
      return;
    }
    if (store.adminSecurity.configured && store.adminSecurity.passwordHash) {
      res.status(409).json({
        ok: false,
        error: 'Admin Security is already configured. Unlock first to update password or face.',
      });
      return;
    }

    const password = String(req.body?.password || '');
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({
        ok: false,
        error: 'Admin Security Password must be between 6 and 128 characters.',
      });
      return;
    }

    const { salt, hash } = hashPassword(password);
    const nowIso = new Date().toISOString();
    store.adminSecurity.configured = true;
    store.adminSecurity.passwordSalt = salt;
    store.adminSecurity.passwordHash = hash;
    store.adminSecurity.passwordUpdatedAtIso = nowIso;
    store.adminSecurity.requireBothPasswordAndFace =
      req.body?.requireBothPasswordAndFace !== false;
    store.adminSecurity.failedAttemptsCount = 0;
    store.adminSecurity.lockoutUntilMs = undefined;

    // Optional Admin Face samples during initial setup
    const rawSamples = Array.isArray(req.body?.faceSamples) ? req.body.faceSamples : [];
    if (rawSamples.length >= 3) {
      const valid = rawSamples.filter((s: unknown) => isValidDescriptor(s)) as number[][];
      if (valid.length >= 3) {
        const centroid = computeCentroid(valid);
        store.adminSecurity.encryptedAdminFaceSamples = encryptJson(valid);
        store.adminSecurity.encryptedAdminFaceCentroid = encryptJson(centroid);
        store.adminSecurity.adminFaceEnrolled = true;
        store.adminSecurity.adminFaceSampleCount = valid.length;
        store.adminSecurity.adminFaceUpdatedAtIso = nowIso;
      }
    }

    // Issue immediate unlock token for this setup session
    const rawToken = crypto.randomBytes(32).toString('hex');
    const nowMs = Date.now();
    const expiresAtMs = nowMs + ADMIN_UNLOCK_TTL_MS;
    activeUnlockSessions.set(sha256(rawToken), {
      tokenHash: sha256(rawToken),
      uid: actor.uid,
      email: actor.email,
      mode: store.adminSecurity.adminFaceEnrolled ? 'PASSWORD_AND_FACE' : 'PASSWORD_ONLY',
      createdAtMs: nowMs,
      expiresAtMs,
    });

    recordSecurityIncident({
      incidentType: 'ADMIN_PASSWORD_CHANGED',
      severity: 'INFO',
      attemptedAction: 'Initial Admin Security Setup',
      actor,
      req,
      message: `Admin Security Lock configured (${store.adminSecurity.adminFaceEnrolled ? 'Password + Admin Face' : 'Password'}).`,
    });
    saveStore();
    res.json({
      ok: true,
      unlockToken: rawToken,
      expiresAtMs,
      status: getAdminSecurityStatusPayload(req, actor),
    });
  });

  router.post('/admin-security/unlock', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;

    const sec = store.adminSecurity;
    if (!sec.configured || !sec.passwordHash || !sec.passwordSalt) {
      res.status(400).json({ ok: false, error: 'Admin Security Password is not set up yet.' });
      return;
    }

    const attemptedAction = sanitizeStr(req.body?.attemptedAction, 100) || 'Admin Protected Action';
    const targetEntity = sanitizeStr(req.body?.targetEntity, 100) || undefined;
    const snapshotDataUrl =
      typeof req.body?.snapshotDataUrl === 'string' ? req.body.snapshotDataUrl : undefined;
    const nowMs = Date.now();

    // Check active brute-force lockout first
    if (sec.lockoutUntilMs && sec.lockoutUntilMs > nowMs) {
      const remSec = Math.ceil((sec.lockoutUntilMs - nowMs) / 1000);
      recordSecurityIncident({
        incidentType: 'LOCKED_ATTEMPT',
        severity: 'CRITICAL',
        attemptedAction,
        targetEntity,
        actor,
        req,
        snapshotDataUrl,
        message: `Forced unlock attempt while system was locked (${remSec}s remaining).`,
      });
      saveStore();
      res.status(429).json({
        ok: false,
        lockedOut: true,
        lockoutRemainingSeconds: remSec,
        error: `Too many failed attempts. Locked for ${remSec}s. Incident recorded.`,
      });
      return;
    }

    const password = String(req.body?.password || '');
    const passwordOk = verifyPassword(password, sec.passwordSalt, sec.passwordHash);

    const recordFailureAndMaybeLock = (
      type: StoredSecurityIncident['incidentType'],
      msg: string,
      extra?: { faceDistance?: number | null; faceConfidencePct?: number | null }
    ) => {
      sec.failedAttemptsCount = (sec.failedAttemptsCount || 0) + 1;
      recordSecurityIncident({
        incidentType: type,
        severity: sec.failedAttemptsCount >= 3 ? 'CRITICAL' : 'WARNING',
        attemptedAction,
        targetEntity,
        actor,
        req,
        snapshotDataUrl,
        faceDistance: extra?.faceDistance,
        faceConfidencePct: extra?.faceConfidencePct,
        message: `${msg} (Attempt #${sec.failedAttemptsCount}/${MAX_FAILED_ATTEMPTS})`,
      });
      if (sec.failedAttemptsCount >= MAX_FAILED_ATTEMPTS) {
        sec.lockoutUntilMs = nowMs + LOCKOUT_DURATION_MS;
        recordSecurityIncident({
          incidentType: 'LOCKOUT_TRIGGERED',
          severity: 'CRITICAL',
          attemptedAction,
          targetEntity,
          actor,
          req,
          snapshotDataUrl,
          message: `5-minute security lockout triggered after ${sec.failedAttemptsCount} failed attempts.`,
        });
      }
      saveStore();
    };

    if (!passwordOk) {
      recordFailureAndMaybeLock('WRONG_PASSWORD', 'Wrong Admin Security Password entered.');
      const lockedOut = Boolean(sec.lockoutUntilMs && sec.lockoutUntilMs > nowMs);
      res.status(lockedOut ? 429 : 401).json({
        ok: false,
        lockedOut,
        failedAttemptsCount: sec.failedAttemptsCount,
        lockoutRemainingSeconds: lockedOut
          ? Math.ceil(((sec.lockoutUntilMs || nowMs) - nowMs) / 1000)
          : 0,
        error: lockedOut
          ? 'Too many wrong passwords! Locked for 5 minutes. Intrusion recorded with photo.'
          : `Incorrect Admin Password (Attempt ${sec.failedAttemptsCount}/${MAX_FAILED_ATTEMPTS}). Incident recorded.`,
      });
      return;
    }

    // Check Admin Face verification when enrolled AND required
    const mustVerifyFace = sec.adminFaceEnrolled && sec.requireBothPasswordAndFace !== false;
    let verifiedMode: 'PASSWORD_AND_FACE' | 'PASSWORD_ONLY' = 'PASSWORD_ONLY';
    let faceInfo: { distance: number; confidencePct: number } | undefined;

    let verifiedByName = 'Admin Password';
    if (mustVerifyFace) {
      const incomingDesc = req.body?.faceDescriptor;
      if (!isValidDescriptor(incomingDesc)) {
        recordFailureAndMaybeLock(
          'FACE_MISSING',
          'Password accepted, but required live Admin Face scan was missing.'
        );
        res.status(401).json({
          ok: false,
          requireFace: true,
          error: 'Both Password and live Admin Face verification are required. Please look at the webcam.',
        });
        return;
      }
      const match = evaluateAdminFaceMatch(incomingDesc);
      if (!match || !match.matched) {
        recordFailureAndMaybeLock(
          'FACE_MISMATCH',
          `Face did NOT match any authorized Admin Face (dist ${match?.distance ?? 'N/A'}).`,
          { faceDistance: match?.distance ?? null, faceConfidencePct: match?.confidencePct ?? null }
        );
        const lockedOut = Boolean(sec.lockoutUntilMs && sec.lockoutUntilMs > nowMs);
        res.status(lockedOut ? 429 : 401).json({
          ok: false,
          faceMismatch: true,
          lockedOut,
          faceDistance: match?.distance,
          faceConfidencePct: match?.confidencePct,
          error: lockedOut
            ? 'Face mismatch limit exceeded! Locked for 5 minutes. Intrusion photo recorded.'
            : `Admin Face verification failed (conf ${match?.confidencePct ?? 0}%). Unauthorized attempt recorded.`,
        });
        return;
      }
      verifiedMode = 'PASSWORD_AND_FACE';
      verifiedByName = match.matchedByName || 'Primary Admin';
      faceInfo = { distance: match.distance, confidencePct: match.confidencePct };
    }

    // Success! Reset failure counter and issue short-lived server unlock session
    sec.failedAttemptsCount = 0;
    sec.lockoutUntilMs = undefined;
    const rawToken = crypto.randomBytes(32).toString('hex');
    const expiresAtMs = nowMs + ADMIN_UNLOCK_TTL_MS;
    activeUnlockSessions.set(sha256(rawToken), {
      tokenHash: sha256(rawToken),
      uid: actor.uid,
      email: actor.email,
      mode: verifiedMode,
      createdAtMs: nowMs,
      expiresAtMs,
    });

    recordSecurityIncident({
      incidentType: 'ADMIN_UNLOCK_SUCCESS',
      severity: 'INFO',
      attemptedAction,
      targetEntity,
      actor,
      req,
      faceDistance: faceInfo?.distance ?? null,
      faceConfidencePct: faceInfo?.confidencePct ?? null,
      message: `Admin unlocked via ${verifiedMode === 'PASSWORD_AND_FACE' ? `Password + Face (${verifiedByName})` : 'Password'} (valid 15 min).`,
    });
    saveStore();

    res.json({
      ok: true,
      unlockToken: rawToken,
      expiresAtMs,
      expiresAtIst: formatIst(expiresAtMs),
      mode: verifiedMode,
      status: getAdminSecurityStatusPayload(req, actor),
    });
  });

  router.post('/admin-security/lock', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    const rawToken = sanitizeStr(req.header('X-Admin-Unlock-Token'), 128);
    if (rawToken) activeUnlockSessions.delete(sha256(rawToken));
    res.json({ ok: true, status: getAdminSecurityStatusPayload(req, actor) });
  });

  router.post('/admin-security/enroll-face', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    if (!actor.isOwner) {
      res.status(403).json({ ok: false, error: 'Only the Store Owner can enroll or update the Admin Face.' });
      return;
    }
    if (
      !requireAdminUnlocked(
        req,
        res,
        actor,
        'Enroll / Update Admin Face',
        'admin-face'
      )
    ) {
      return;
    }

    const rawSamples = Array.isArray(req.body?.samples) ? req.body.samples : [];
    const descriptors: number[][] = rawSamples
      .map((s: { descriptor?: unknown } | unknown) =>
        Array.isArray(s) ? s : (s as { descriptor?: unknown })?.descriptor
      )
      .filter((d: unknown): d is number[] => isValidDescriptor(d))
      .map((d: number[]) => d.map((v) => Number(v.toFixed(6))));

    if (descriptors.length < 4 || descriptors.length > 10) {
      res.status(400).json({
        ok: false,
        error: `Please provide 4–10 clear live Admin Face samples (received ${descriptors.length}).`,
      });
      return;
    }

    const centroid = computeCentroid(descriptors);
    for (let i = 0; i < descriptors.length; i++) {
      if (euclideanDistance(descriptors[i], centroid) > 0.62) {
        res.status(400).json({
          ok: false,
          error: `Sample #${i + 1} differs too much from other frames. Ensure only the Admin stands in front of the webcam.`,
        });
        return;
      }
    }

    const nowIso = new Date().toISOString();
    store.adminSecurity.encryptedAdminFaceSamples = encryptJson(descriptors);
    store.adminSecurity.encryptedAdminFaceCentroid = encryptJson(centroid);
    store.adminSecurity.adminFaceEnrolled = true;
    store.adminSecurity.adminFaceSampleCount = descriptors.length;
    store.adminSecurity.adminFaceUpdatedAtIso = nowIso;

    recordSecurityIncident({
      incidentType: 'ADMIN_FACE_ENROLLED',
      severity: 'INFO',
      attemptedAction: 'Enroll Admin Face',
      actor,
      req,
      message: `Enrolled ${descriptors.length} AES-256-GCM encrypted Admin Face samples.`,
    });
    saveStore();
    res.json({ ok: true, status: getAdminSecurityStatusPayload(req, actor) });
  });

  router.post('/admin-security/change-password', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    if (!actor.isOwner) {
      res.status(403).json({ ok: false, error: 'Only the Store Owner can change the Admin Security Password.' });
      return;
    }
    if (!requireAdminUnlocked(req, res, actor, 'Change Admin Password', 'admin-password')) {
      return;
    }
    const newPassword = String(req.body?.newPassword || '');
    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ ok: false, error: 'New password must be 6–128 characters.' });
      return;
    }
    const { salt, hash } = hashPassword(newPassword);
    store.adminSecurity.passwordSalt = salt;
    store.adminSecurity.passwordHash = hash;
    store.adminSecurity.passwordUpdatedAtIso = new Date().toISOString();
    recordSecurityIncident({
      incidentType: 'ADMIN_PASSWORD_CHANGED',
      severity: 'INFO',
      attemptedAction: 'Change Admin Password',
      actor,
      req,
      message: 'Admin Security Password was updated successfully.',
    });
    saveStore();
    res.json({ ok: true, status: getAdminSecurityStatusPayload(req, actor) });
  });

  router.patch('/admin-security/settings', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    if (!actor.isOwner) {
      res.status(403).json({ ok: false, error: 'Only the Store Owner can update security settings.' });
      return;
    }
    if (!requireAdminUnlocked(req, res, actor, 'Update Admin Security Policy', 'admin-security')) {
      return;
    }
    if (req.body?.requireBothPasswordAndFace !== undefined) {
      store.adminSecurity.requireBothPasswordAndFace = Boolean(req.body.requireBothPasswordAndFace);
    }
    saveStore();
    res.json({ ok: true, status: getAdminSecurityStatusPayload(req, actor) });
  });

  router.get('/security-incidents', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    res.json({ ok: true, incidents: store.securityIncidents.slice(0, 200) });
  });

  router.post('/security-incidents/acknowledge', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    for (const inc of store.securityIncidents) {
      inc.reviewed = true;
    }
    saveStore();
    res.json({ ok: true, status: getAdminSecurityStatusPayload(req, actor) });
  });

  // ------------------------------------------------------------------
  // 1C. Owner-Only Emergency Controls (Used in "Services Live Status")
  // Lets Store Owner turn off Sub-Admin Face Lock in emergencies OR
  // delegate Admin Face Unlock permission to any enrolled staff member.
  // ------------------------------------------------------------------
  router.get('/owner-security/overview', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    if (!actor.isOwner) {
      res.status(403).json({
        ok: false,
        error: 'Only the Store Owner can manage emergency Face Security & delegated Admin logins.',
      });
      return;
    }
    const delegatedSet = new Set(store.adminSecurity.authorizedAdminFaceEmployeeIds || []);
    const staff = Object.values(store.employees)
      .filter((e) => e.active)
      .map((e) => ({
        id: e.id,
        employeeCode: e.employeeCode,
        name: e.name,
        department: e.department,
        designation: e.designation,
        outletName: e.outletName,
        faceEnrolled: e.faceEnrolled && Boolean(store.faceProfiles[e.id]),
        enrolledSampleCount: e.enrolledSampleCount || 0,
        active: e.active,
        authorizedForAdminFace: delegatedSet.has(e.id),
      }))
      .sort((a, b) => Number(b.faceEnrolled) - Number(a.faceEnrolled) || a.name.localeCompare(b.name));

    res.json({
      ok: true,
      status: getAdminSecurityStatusPayload(req, actor),
      staff,
    });
  });

  router.post('/owner-security/toggle-lock', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    if (!actor.isOwner) {
      res.status(403).json({
        ok: false,
        error: 'Only the Store Owner can toggle emergency Face Lock bypass.',
      });
      return;
    }
    const bypass = Boolean(req.body?.bypass);
    const reason = sanitizeStr(req.body?.reason, 200) || (bypass ? 'Owner emergency override (sub-admin unavailable)' : 'Sub-admin Face Lock re-activated by Owner');
    const nowIso = new Date().toISOString();
    store.adminSecurity.emergencyBypassEnabled = bypass;
    store.adminSecurity.emergencyBypassUpdatedAtIso = nowIso;
    store.adminSecurity.emergencyBypassByEmail = actor.email;

    recordSecurityIncident({
      incidentType: 'OWNER_EMERGENCY_OVERRIDE',
      severity: bypass ? 'WARNING' : 'INFO',
      attemptedAction: bypass ? 'Emergency Disable Face Lock' : 'Re-Activate Face Lock',
      actor,
      req,
      message: bypass
        ? `Owner turned Sub-Admin Face Recognition Lock INACTIVE / OFF. Reason: ${reason}`
        : `Owner re-activated Sub-Admin Face Recognition Lock. Reason: ${reason}`,
    });
    saveStore();
    res.json({ ok: true, status: getAdminSecurityStatusPayload(req, actor) });
  });

  router.post('/owner-security/delegated-admins', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    if (!actor.isOwner) {
      res.status(403).json({
        ok: false,
        error: 'Only the Store Owner can grant or revoke delegated Admin Face access.',
      });
      return;
    }
    const employeeId = sanitizeStr(req.body?.employeeId, 64);
    const enabled = Boolean(req.body?.enabled);
    const emp = store.employees[employeeId];
    if (!emp) {
      res.status(404).json({ ok: false, error: 'Staff member not found.' });
      return;
    }
    if (enabled && (!emp.faceEnrolled || !store.faceProfiles[emp.id])) {
      res.status(400).json({
        ok: false,
        error: `${emp.name} does not have an enrolled face yet. Enroll their face first in Face Attendance.`,
      });
      return;
    }
    const current = new Set(store.adminSecurity.authorizedAdminFaceEmployeeIds || []);
    if (enabled) current.add(emp.id);
    else current.delete(emp.id);
    store.adminSecurity.authorizedAdminFaceEmployeeIds = Array.from(current);

    recordSecurityIncident({
      incidentType: 'DELEGATED_ADMIN_UPDATED',
      severity: enabled ? 'WARNING' : 'INFO',
      attemptedAction: enabled ? 'Grant Delegated Admin Face' : 'Revoke Delegated Admin Face',
      targetEntity: emp.employeeCode,
      actor,
      req,
      message: enabled
        ? `Owner granted Admin Face panel unlock access to ${emp.name} (${emp.employeeCode}).`
        : `Owner revoked Admin Face panel unlock access from ${emp.name} (${emp.employeeCode}).`,
    });
    saveStore();
    res.json({ ok: true, status: getAdminSecurityStatusPayload(req, actor) });
  });

  // ------------------------------------------------------------------
  // 2. Registered Physical Admin PC Devices
  // ------------------------------------------------------------------
  router.get('/devices', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    res.json({ ok: true, devices: Object.values(store.devices).map(publicDevice) });
  });

  router.post('/devices/register', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    if (!actor.isOwner) {
      res.status(403).json({ ok: false, error: 'Only the Store Owner can register an official Attendance PC.' });
      return;
    }

    const label = sanitizeStr(req.body?.label, 80) || 'Main Counter Admin PC';
    const outletName = sanitizeStr(req.body?.outletName, 120) || store.businessSettings.outletName;

    if (store.businessSettings.enforceSingleActivePc) {
      for (const dev of Object.values(store.devices)) {
        if (dev.status === 'ACTIVE') {
          dev.status = 'REVOKED';
          dev.revokedAtIso = new Date().toISOString();
          dev.statusNote = 'Auto-revoked when a new official Attendance PC was registered.';
        }
      }
    }

    const deviceId = `oms-pc-${crypto.randomBytes(4).toString('hex')}`;
    const deviceToken = crypto.randomBytes(32).toString('hex');
    const device: StoredDevice = {
      id: deviceId,
      deviceId,
      label,
      outletName,
      status: 'ACTIVE',
      registeredByUid: actor.uid,
      registeredByEmail: actor.email,
      registeredAtIso: new Date().toISOString(),
      lastSeenAtIso: new Date().toISOString(),
      tokenHash: sha256(deviceToken),
      tokenPrefix: deviceToken.slice(0, 6),
    };
    store.devices[deviceId] = device;
    addAudit({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'DEVICE_REGISTERED',
      entityType: 'attendanceDevices',
      entityId: deviceId,
      summary: `Registered official attendance PC "${label}" (${deviceId}).`,
      deviceId,
    });
    saveStore();
    res.json({ ok: true, device: publicDevice(device), deviceToken });
  });

  router.patch('/devices/:deviceId', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    if (!actor.isOwner) {
      res.status(403).json({ ok: false, error: 'Only the Store Owner can modify device status.' });
      return;
    }
    const dev = store.devices[req.params.deviceId];
    if (!dev) {
      res.status(404).json({ ok: false, error: 'Device not found.' });
      return;
    }
    const nextStatus = sanitizeStr(req.body?.status, 20) as DeviceStatus;
    if (!['ACTIVE', 'SUSPENDED', 'REVOKED'].includes(nextStatus)) {
      res.status(400).json({ ok: false, error: 'Invalid device status.' });
      return;
    }
    const prev = dev.status;
    dev.status = nextStatus;
    dev.statusNote = sanitizeStr(req.body?.note, 200) || undefined;
    if (nextStatus === 'REVOKED') dev.revokedAtIso = new Date().toISOString();
    addAudit({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'DEVICE_STATUS_CHANGED',
      entityType: 'attendanceDevices',
      entityId: dev.deviceId,
      summary: `Changed device "${dev.label}" status from ${prev} to ${nextStatus}.`,
      previousValue: prev,
      newValue: nextStatus,
      deviceId: dev.deviceId,
    });
    saveStore();
    res.json({ ok: true, device: publicDevice(dev) });
  });

  // ------------------------------------------------------------------
  // 3. Staff Management, Biometric Consent & Auto Face Enrollment
  // ------------------------------------------------------------------
  router.get('/staff', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    const employees = Object.values(store.employees).sort((a, b) => a.name.localeCompare(b.name));
    const profileSummaries = Object.values(store.faceProfiles).map((p) => ({
      staffId: p.staffId,
      employeeCode: p.employeeCode,
      sampleCount: p.sampleCount,
      modelName: p.modelName,
      modelLicense: p.modelLicense,
      descriptorLength: p.descriptorLength,
      encryptedAtRest: true,
      enrolledAtIso: p.enrolledAtIso,
      updatedAtIso: p.updatedAtIso,
      qualityStats: p.qualityStats,
    }));
    res.json({ ok: true, employees, profileSummaries });
  });

  // Restore staff & face profiles persisted in Firestore when a serverless instance cold-starts empty or re-syncs
  router.post('/hydrate', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;

    const incomingEmployees = Array.isArray(req.body?.employees) ? req.body.employees : [];
    const incomingProfiles = Array.isArray(req.body?.faceProfiles) ? req.body.faceProfiles : [];
    const replaceEmployees = Boolean(req.body?.replaceEmployees);
    const incomingDelegatedIds: string[] | null = Array.isArray(req.body?.authorizedAdminFaceEmployeeIds)
      ? (req.body.authorizedAdminFaceEmployeeIds as unknown[])
          .map((id) => sanitizeStr(id, 128))
          .filter((id): id is string => id.length > 0)
      : null;

    let restoredEmployees = 0;
    let restoredProfiles = 0;
    let prunedEmployees = 0;
    let storeMutated = false;

    const canonicalIds = new Set<string>();
    const derivedDelegatedIds = new Set<string>();

    for (const raw of incomingEmployees.slice(0, 500)) {
      if (!raw || typeof raw !== 'object') continue;
      const r = raw as Record<string, unknown>;
      const id = sanitizeStr(r.id, 128);
      const employeeCode = sanitizeStr(r.employeeCode || r.staffId, 32).toUpperCase();
      const name = sanitizeStr(r.name, 120);
      if (!id || !employeeCode || name.length < 2) continue;

      canonicalIds.add(id);
      if (Boolean(r.adminFaceAuthorized) || Boolean(r.authorizedForAdminFace)) {
        derivedDelegatedIds.add(id);
      }

      const existing = store.employees[id];
      const rawUpdated = sanitizeStr(r.updatedAtIso, 64) || new Date().toISOString();
      const existingTs = existing ? Date.parse(existing.updatedAtIso || existing.createdAtIso || '') || 0 : -1;
      const incomingTs = Date.parse(rawUpdated) || 0;
      const enrolledFlag = Boolean(r.isFaceEnrolled ?? r.faceEnrolled);
      const enrolledCount = Math.max(0, Math.min(10, Number(r.enrolledCount ?? r.enrolledSampleCount ?? 0)));
      const consentFlag = Boolean(r.consentGranted ?? r.biometricConsentGranted);
      const activeFlag = r.status === 'INACTIVE' ? false : r.status === 'ACTIVE' ? true : r.active !== false;

      if (existing && existingTs >= incomingTs && existing.faceEnrolled === enrolledFlag && existing.active === activeFlag) {
        continue;
      }

      store.employees[id] = {
        id,
        employeeCode,
        linkedStaffId: r.linkedStaffId ? sanitizeStr(r.linkedStaffId, 128) : undefined,
        name,
        email: r.email ? sanitizeStr(r.email, 160) : undefined,
        department: sanitizeStr(r.department, 80) || 'Parlour Operations',
        designation: sanitizeStr(r.designation, 80) || 'Staff',
        whatsappPhone: r.whatsappPhone ? sanitizeStr(r.whatsappPhone, 24) : undefined,
        role: sanitizeStr(r.role, 60) || sanitizeStr(r.designation, 80) || 'Staff',
        outletName: sanitizeStr(r.outletName, 120) || store.businessSettings.outletName,
        scheduleId: sanitizeStr(r.scheduleId, 64) || store.schedules[0].id,
        baseMonthlySalary: Math.max(0, Number(r.baseMonthlySalary || 0)),
        active: activeFlag,
        faceEnrolled: enrolledFlag,
        enrolledSampleCount: enrolledFlag ? enrolledCount : 0,
        enrollmentModel: r.enrollmentModel ? sanitizeStr(r.enrollmentModel, 120) : undefined,
        faceEnrolledAtIso: r.faceEnrolledAtIso ? sanitizeStr(r.faceEnrolledAtIso, 64) : undefined,
        faceProfileUpdatedAtIso: r.faceProfileUpdatedAtIso ? sanitizeStr(r.faceProfileUpdatedAtIso, 64) : undefined,
        biometricConsentId: r.biometricConsentId ? sanitizeStr(r.biometricConsentId, 128) : undefined,
        biometricConsentGranted: consentFlag,
        alternativeVerificationAllowed: Boolean(r.alternativeVerificationAllowed),
        createdAtIso: sanitizeStr(r.createdAtIso, 64) || rawUpdated,
        updatedAtIso: rawUpdated,
      };
      if (!enrolledFlag && store.faceProfiles[id]) {
        delete store.faceProfiles[id];
      }
      restoredEmployees++;
      storeMutated = true;
    }

    // When replaceEmployees is true, Firestore is the canonical list — remove deleted/duplicate staff from server memory
    if (replaceEmployees) {
      for (const existingId of Object.keys(store.employees)) {
        if (!canonicalIds.has(existingId)) {
          delete store.employees[existingId];
          delete store.faceProfiles[existingId];
          prunedEmployees++;
          storeMutated = true;
        }
      }
      for (const profId of Object.keys(store.faceProfiles)) {
        if (!canonicalIds.has(profId)) {
          delete store.faceProfiles[profId];
          storeMutated = true;
        }
      }
    }

    for (const rawProf of incomingProfiles.slice(0, 500)) {
      if (!rawProf || typeof rawProf !== 'object') continue;
      const p = rawProf as Record<string, unknown>;
      const staffId = sanitizeStr(p.staffId, 128);
      if (!staffId || !store.employees[staffId]) continue;
      const existingProf = store.faceProfiles[staffId];
      const rawUpdated = sanitizeStr(p.updatedAtIso, 64) || new Date().toISOString();
      if (existingProf && (Date.parse(existingProf.updatedAtIso) || 0) >= (Date.parse(rawUpdated) || 0)) {
        continue;
      }

      const samplesRaw = Array.isArray(p.samples) ? p.samples : [];
      const validDescriptors: number[][] = [];
      let brightnessSum = 0;
      let sharpnessSum = 0;
      for (const s of samplesRaw) {
        if (!s || typeof s !== 'object') continue;
        const sampleObj = s as Record<string, unknown>;
        if (!isValidDescriptor(sampleObj.descriptor)) continue;
        validDescriptors.push(sampleObj.descriptor.map((v) => Number(v.toFixed(6))));
        brightnessSum += Number(sampleObj.brightness ?? 120);
        sharpnessSum += Number(sampleObj.sharpness ?? 25);
      }
      if (validDescriptors.length < 1) continue;

      let minPairDist = Infinity;
      let maxPairDist = 0;
      for (let i = 0; i < validDescriptors.length; i++) {
        for (let j = i + 1; j < validDescriptors.length; j++) {
          const d = euclideanDistance(validDescriptors[i], validDescriptors[j]);
          if (d < minPairDist) minPairDist = d;
          if (d > maxPairDist) maxPairDist = d;
        }
      }
      const centroid = computeCentroid(validDescriptors);
      const emp = store.employees[staffId];
      const enrolledAtIso = sanitizeStr(p.enrolledAtIso, 64) || rawUpdated;

      store.faceProfiles[staffId] = {
        staffId,
        employeeCode: sanitizeStr(p.employeeCode, 32).toUpperCase() || emp.employeeCode,
        modelName: sanitizeStr(p.modelName, 120) || FACE_MODEL_NAME,
        modelLicense: FACE_MODEL_LICENSE,
        descriptorLength: DESCRIPTOR_LENGTH,
        sampleCount: validDescriptors.length,
        encryptedSamples: encryptJson(validDescriptors),
        encryptedCentroid: encryptJson(centroid),
        qualityStats: {
          avgBrightness: Number((brightnessSum / validDescriptors.length).toFixed(1)),
          avgSharpness: Number((sharpnessSum / validDescriptors.length).toFixed(1)),
          minPairwiseDistance: Number((Number.isFinite(minPairDist) ? minPairDist : 0).toFixed(4)),
          maxPairwiseDistance: Number(maxPairDist.toFixed(4)),
        },
        enrolledAtIso,
        updatedAtIso: rawUpdated,
        updatedByUid: actor.uid,
      };
      emp.faceEnrolled = true;
      emp.enrolledSampleCount = validDescriptors.length;
      emp.enrollmentModel = store.faceProfiles[staffId].modelName;
      emp.faceEnrolledAtIso = emp.faceEnrolledAtIso || enrolledAtIso;
      emp.faceProfileUpdatedAtIso = rawUpdated;
      restoredProfiles++;
      storeMutated = true;
    }

    // Deduplicate store.employees by employeeCode just in case older instances retained duplicates
    const byCode = new Map<string, string[]>();
    for (const emp of Object.values(store.employees)) {
      const code = emp.employeeCode.trim().toUpperCase();
      const arr = byCode.get(code) || [];
      arr.push(emp.id);
      byCode.set(code, arr);
    }
    for (const ids of byCode.values()) {
      if (ids.length <= 1) continue;
      ids.sort((aId, bId) => {
        const a = store.employees[aId];
        const b = store.employees[bId];
        const aEnrolled = a.faceEnrolled && Boolean(store.faceProfiles[aId]);
        const bEnrolled = b.faceEnrolled && Boolean(store.faceProfiles[bId]);
        if (aEnrolled !== bEnrolled) return aEnrolled ? -1 : 1;
        if ((a.enrolledSampleCount || 0) !== (b.enrolledSampleCount || 0)) {
          return (b.enrolledSampleCount || 0) - (a.enrolledSampleCount || 0);
        }
        return (Date.parse(b.updatedAtIso || '') || 0) - (Date.parse(a.updatedAtIso || '') || 0);
      });
      for (let i = 1; i < ids.length; i++) {
        delete store.employees[ids[i]];
        delete store.faceProfiles[ids[i]];
        prunedEmployees++;
        storeMutated = true;
      }
    }

    // Keep delegated Admin Face unlock list synced with Firestore canonical state
    const nextDelegatedSource = incomingDelegatedIds !== null
      ? incomingDelegatedIds
      : replaceEmployees
        ? Array.from(derivedDelegatedIds)
        : null;
    if (nextDelegatedSource !== null) {
      const validDelegated = Array.from(
        new Set(nextDelegatedSource.filter((id) => Boolean(store.employees[id])))
      ).sort();
      const prevDelegated = Array.from(new Set(store.adminSecurity.authorizedAdminFaceEmployeeIds || [])).sort();
      if (JSON.stringify(validDelegated) !== JSON.stringify(prevDelegated)) {
        store.adminSecurity.authorizedAdminFaceEmployeeIds = validDelegated;
        storeMutated = true;
      }
    }

    if (storeMutated) {
      saveStore();
    }
    res.json({
      ok: true,
      restoredEmployees,
      restoredProfiles,
      prunedEmployees,
      totalEmployees: Object.keys(store.employees).length,
      totalProfiles: Object.keys(store.faceProfiles).length,
    });
  });

  function generateServerUniqueStaffCode(outletName: string): string {
    const cleanPrefix = outletName
      .replace(/[^a-zA-Z0-9]+/g, ' ')
      .trim()
      .split(/\s+/)
      .slice(0, 1)
      .join('')
      .slice(0, 3)
      .toUpperCase();
    const prefix = cleanPrefix && cleanPrefix.length >= 2 ? `OMS-${cleanPrefix}` : 'OMS-EMP';
    const existingCodes = new Set(
      Object.values(store.employees).map((e) => e.employeeCode.toUpperCase())
    );
    let seq = 1;
    while (seq < 10000) {
      const candidate = `${prefix}-${String(seq).padStart(3, '0')}`;
      if (!existingCodes.has(candidate)) return candidate;
      seq++;
    }
    return `${prefix}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
  }

  router.post('/staff', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;

    const name = sanitizeStr(req.body?.name, 120);
    const outletName = sanitizeStr(req.body?.outletName, 120) || store.businessSettings.outletName;
    const rawCode = sanitizeStr(req.body?.employeeCode, 32).toUpperCase();
    const employeeCode = rawCode.length >= 2 ? rawCode : generateServerUniqueStaffCode(outletName);
    const linkedStaffId = sanitizeStr(req.body?.linkedStaffId, 128) || undefined;
    const department = sanitizeStr(req.body?.department, 80) || 'Parlour Operations';
    const designation = sanitizeStr(req.body?.designation, 80) || 'Staff';
    const role = sanitizeStr(req.body?.role, 60) || designation;
    const scheduleId = sanitizeStr(req.body?.scheduleId, 64) || store.schedules[0].id;
    const baseMonthlySalary = Math.max(0, Number(req.body?.baseMonthlySalary || 0));
    const email = sanitizeStr(req.body?.email, 160) || undefined;
    const whatsappPhone = sanitizeStr(req.body?.whatsappPhone, 24) || undefined;

    if (name.length < 2) {
      res.status(400).json({ ok: false, error: 'Staff full name (min 2 chars) is required.' });
      return;
    }
    const duplicate = Object.values(store.employees).find(
      (e) => e.employeeCode.toUpperCase() === employeeCode
    );
    if (duplicate) {
      res.status(409).json({ ok: false, error: `Staff ID "${employeeCode}" already exists.` });
      return;
    }

    const nowIso = new Date().toISOString();
    const emp: StoredEmployee = {
      id: randomId('emp'),
      employeeCode,
      linkedStaffId,
      name,
      email,
      department,
      designation,
      whatsappPhone,
      role,
      outletName,
      scheduleId,
      baseMonthlySalary,
      active: true,
      faceEnrolled: false,
      enrolledSampleCount: 0,
      biometricConsentGranted: false,
      alternativeVerificationAllowed: Boolean(req.body?.alternativeVerificationAllowed),
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    store.employees[emp.id] = emp;
    addAudit({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'STAFF_CREATED',
      entityType: 'staff',
      entityId: emp.id,
      summary: `Created staff profile ${emp.name} (${emp.employeeCode}) at ${emp.outletName} — ${emp.department}.`,
    });
    saveStore();
    res.json({ ok: true, employee: emp });
  });

  router.patch('/staff/:id', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    const emp = store.employees[req.params.id];
    if (!emp) {
      res.status(404).json({ ok: false, error: 'Staff profile not found.' });
      return;
    }
    if (!requireAdminUnlocked(req, res, actor, `Edit Staff Details (${emp.name})`, emp.employeeCode)) {
      return;
    }

    const changes: string[] = [];

    if (req.body?.employeeCode !== undefined) {
      const nextCode = sanitizeStr(req.body.employeeCode, 32).toUpperCase();
      if (nextCode.length >= 2 && nextCode !== emp.employeeCode.toUpperCase()) {
        const dup = Object.values(store.employees).find(
          (e) => e.id !== emp.id && e.employeeCode.toUpperCase() === nextCode
        );
        if (dup) {
          res.status(409).json({
            ok: false,
            error: `Staff ID "${nextCode}" is already assigned to ${dup.name}.`,
          });
          return;
        }
        changes.push(`ID ${emp.employeeCode}→${nextCode}`);
        emp.employeeCode = nextCode;
        if (store.faceProfiles[emp.id]) {
          store.faceProfiles[emp.id].employeeCode = nextCode;
        }
      }
    }
    if (req.body?.name !== undefined) {
      const nextName = sanitizeStr(req.body.name, 120);
      if (nextName.length >= 2 && nextName !== emp.name) {
        changes.push(`Name "${emp.name}"→"${nextName}"`);
        emp.name = nextName;
      }
    }
    if (req.body?.department !== undefined) {
      emp.department = sanitizeStr(req.body.department, 80) || emp.department;
    }
    if (req.body?.designation !== undefined) {
      emp.designation = sanitizeStr(req.body.designation, 80) || emp.designation;
    }
    if (req.body?.role !== undefined) {
      emp.role = sanitizeStr(req.body.role, 60) || emp.role;
    }
    if (req.body?.scheduleId !== undefined) {
      emp.scheduleId = sanitizeStr(req.body.scheduleId, 64) || emp.scheduleId;
    }
    if (req.body?.outletName !== undefined) {
      emp.outletName = sanitizeStr(req.body.outletName, 120) || emp.outletName;
    }
    if (req.body?.email !== undefined) {
      emp.email = sanitizeStr(req.body.email, 160) || undefined;
    }
    if (req.body?.whatsappPhone !== undefined) {
      emp.whatsappPhone = sanitizeStr(req.body.whatsappPhone, 24) || undefined;
    }
    if (req.body?.baseMonthlySalary !== undefined) {
      emp.baseMonthlySalary = Math.max(0, Number(req.body.baseMonthlySalary || 0));
    }
    if (req.body?.active !== undefined) {
      const nextActive = Boolean(req.body.active);
      if (nextActive !== emp.active) changes.push(`Active=${nextActive}`);
      emp.active = nextActive;
    }
    if (req.body?.alternativeVerificationAllowed !== undefined) {
      emp.alternativeVerificationAllowed = Boolean(req.body.alternativeVerificationAllowed);
    }
    emp.updatedAtIso = new Date().toISOString();
    addAudit({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'STAFF_UPDATED',
      entityType: 'staff',
      entityId: emp.id,
      summary: `Updated staff profile ${emp.name} (${emp.employeeCode})${changes.length ? ': ' + changes.join(', ') : ''}. Active=${emp.active}.`,
    });
    saveStore();
    res.json({ ok: true, employee: emp });
  });

  router.post('/staff/:id/consent', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    const emp = store.employees[req.params.id];
    if (!emp) {
      res.status(404).json({ ok: false, error: 'Staff profile not found.' });
      return;
    }

    const consentGranted = Boolean(req.body?.consentGranted);
    const alternativeProcedureRequested = Boolean(req.body?.alternativeProcedureRequested);
    const signedByName = sanitizeStr(req.body?.signedByName, 120) || emp.name;
    const notes = sanitizeStr(req.body?.notes, 400) || undefined;
    const nowIso = new Date().toISOString();

    const record: StoredConsent = {
      id: randomId('cns'),
      employeeId: emp.id,
      employeeCode: emp.employeeCode,
      employeeName: emp.name,
      consentGranted,
      alternativeProcedureRequested,
      noticeVersion: store.policy.privacyNoticeVersion,
      retentionDaysAgreed: store.policy.biometricRetentionDays,
      signedByName,
      recordedByUid: actor.uid,
      recordedByEmail: actor.email,
      notes,
      recordedAtIso: nowIso,
      revokedAtIso: consentGranted ? undefined : nowIso,
    };
    store.consents.unshift(record);
    emp.biometricConsentId = record.id;
    emp.biometricConsentGranted = consentGranted;
    emp.alternativeVerificationAllowed = alternativeProcedureRequested || !consentGranted;
    emp.updatedAtIso = nowIso;

    // Withdrawing consent immediately deletes stored biometric embeddings!
    let biometricsDeleted = false;
    if (!consentGranted && store.faceProfiles[emp.id]) {
      delete store.faceProfiles[emp.id];
      emp.faceEnrolled = false;
      emp.enrolledSampleCount = 0;
      emp.faceProfileUpdatedAtIso = nowIso;
      biometricsDeleted = true;
    }

    addVerificationLog({
      employeeId: emp.id,
      employeeCode: emp.employeeCode,
      employeeName: emp.name,
      deviceId: sanitizeStr(req.header('X-Attendance-Device-Id'), 64) || 'admin-pc',
      step: 'CONSENT_UPDATED',
      result: consentGranted ? 'SUCCESS' : 'WARNING',
      message: consentGranted
        ? `Informed biometric consent recorded for ${emp.name} (${store.policy.privacyNoticeVersion}).`
        : `Consent declined/withdrawn for ${emp.name}.${biometricsDeleted ? ' Biometric vectors permanently deleted.' : ''}`,
    });
    addAudit({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: consentGranted ? 'BIOMETRIC_CONSENT_GRANTED' : 'BIOMETRIC_CONSENT_REVOKED',
      entityType: 'biometricConsentRecords',
      entityId: record.id,
      summary: `${emp.name} (${emp.employeeCode}): consentGranted=${consentGranted}, altRequested=${alternativeProcedureRequested}, biometricsDeleted=${biometricsDeleted}.`,
    });
    saveStore();
    res.json({ ok: true, employee: emp, consentRecord: record, biometricsDeleted });
  });

  router.post('/staff/:id/enroll', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    const emp = store.employees[req.params.id];
    if (!emp) {
      res.status(404).json({ ok: false, error: 'Staff profile not found.' });
      return;
    }
    if (!emp.active) {
      res.status(400).json({ ok: false, error: 'Cannot enroll an inactive staff member.' });
      return;
    }
    if (emp.faceEnrolled) {
      if (!requireAdminUnlocked(req, res, actor, `Re-Enroll Face (${emp.name})`, emp.employeeCode)) {
        return;
      }
    }
    if (store.policy.requireBiometricConsent && !emp.biometricConsentGranted) {
      res.status(403).json({
        ok: false,
        error: 'Documented biometric consent is required before enrolling facial embeddings.',
      });
      return;
    }

    const deviceId = sanitizeStr(req.header('X-Attendance-Device-Id'), 64) || 'admin-pc';
    const rawSamples = Array.isArray(req.body?.samples) ? req.body.samples : [];
    const minS = store.policy.minEnrollmentSamples;
    const maxS = store.policy.maxEnrollmentSamples;

    if (rawSamples.length < minS || rawSamples.length > maxS) {
      addVerificationLog({
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        employeeName: emp.name,
        deviceId,
        step: 'FACE_ENROLL_REJECTED',
        result: 'FAILED',
        message: `Enrollment rejected: received ${rawSamples.length} sample(s); expected between ${minS} and ${maxS}.`,
      });
      saveStore();
      res.status(400).json({
        ok: false,
        error: `Please provide between ${minS} and ${maxS} distinct live face samples (received ${rawSamples.length}).`,
      });
      return;
    }

    const validDescriptors: number[][] = [];
    let brightnessSum = 0;
    let sharpnessSum = 0;

    for (let i = 0; i < rawSamples.length; i++) {
      const s = rawSamples[i] as {
        descriptor?: unknown;
        brightness?: unknown;
        sharpness?: unknown;
      };
      if (!isValidDescriptor(s?.descriptor)) {
        res.status(400).json({
          ok: false,
          error: `Sample #${i + 1} does not contain a valid 128-dimensional facial embedding vector.`,
        });
        return;
      }
      const brightness = Number(s.brightness ?? 120);
      const sharpness = Number(s.sharpness ?? 25);
      brightnessSum += brightness;
      sharpnessSum += sharpness;
      validDescriptors.push(s.descriptor.map((v) => Number(v.toFixed(6))));
    }

    // Anti-duplication check strictly on the server!
    let minPairDist = Infinity;
    let maxPairDist = 0;
    for (let i = 0; i < validDescriptors.length; i++) {
      for (let j = i + 1; j < validDescriptors.length; j++) {
        const cos = cosineSimilarity(validDescriptors[i], validDescriptors[j]);
        const d = euclideanDistance(validDescriptors[i], validDescriptors[j]);
        if (cos > store.policy.duplicateSampleMaxCosine || d < 0.015) {
          addVerificationLog({
            employeeId: emp.id,
            employeeCode: emp.employeeCode,
            employeeName: emp.name,
            deviceId,
            step: 'FACE_ENROLL_REJECTED',
            result: 'FAILED',
            message: `Enrollment rejected: duplicate/near-identical frames detected (#${i + 1} & #${j + 1}, cos=${cos.toFixed(4)}).`,
          });
          saveStore();
          res.status(400).json({
            ok: false,
            error: `Duplicate frames detected (samples #${i + 1} and #${j + 1} are too similar). Please move slightly between captures.`,
          });
          return;
        }
        if (d < minPairDist) minPairDist = d;
        if (d > maxPairDist) maxPairDist = d;
      }
    }

    // Cross-sample self-consistency check (prevent enrolling 2 different people in one profile!)
    const centroid = computeCentroid(validDescriptors);
    for (let i = 0; i < validDescriptors.length; i++) {
      const distToCentroid = euclideanDistance(validDescriptors[i], centroid);
      if (distToCentroid > 0.62) {
        res.status(400).json({
          ok: false,
          error: `Sample #${i + 1} deviates too far from the other samples (distance ${distToCentroid.toFixed(3)}). Ensure only ${emp.name} is in front of the camera and retry.`,
        });
        return;
      }
    }

    const nowIso = new Date().toISOString();
    const profile: StoredFaceProfile = {
      staffId: emp.id,
      employeeCode: emp.employeeCode,
      modelName: FACE_MODEL_NAME,
      modelLicense: FACE_MODEL_LICENSE,
      descriptorLength: DESCRIPTOR_LENGTH,
      sampleCount: validDescriptors.length,
      encryptedSamples: encryptJson(validDescriptors),
      encryptedCentroid: encryptJson(centroid),
      qualityStats: {
        avgBrightness: Number((brightnessSum / validDescriptors.length).toFixed(1)),
        avgSharpness: Number((sharpnessSum / validDescriptors.length).toFixed(1)),
        minPairwiseDistance: Number((Number.isFinite(minPairDist) ? minPairDist : 0).toFixed(4)),
        maxPairwiseDistance: Number(maxPairDist.toFixed(4)),
      },
      enrolledAtIso: store.faceProfiles[emp.id]?.enrolledAtIso || nowIso,
      updatedAtIso: nowIso,
      updatedByUid: actor.uid,
    };

    store.faceProfiles[emp.id] = profile;
    emp.faceEnrolled = true;
    emp.enrolledSampleCount = validDescriptors.length;
    emp.enrollmentModel = FACE_MODEL_NAME;
    emp.faceEnrolledAtIso = profile.enrolledAtIso;
    emp.faceProfileUpdatedAtIso = nowIso;
    emp.updatedAtIso = nowIso;

    addVerificationLog({
      employeeId: emp.id,
      employeeCode: emp.employeeCode,
      employeeName: emp.name,
      deviceId,
      step: 'FACE_ENROLLED',
      result: 'SUCCESS',
      message: `Enrolled ${validDescriptors.length} distinct 128-D embeddings (AES-256-GCM encrypted) for ${emp.name}.`,
    });
    addAudit({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'STAFF_FACE_ENROLLED',
      entityType: 'staffFaceProfiles',
      entityId: emp.id,
      summary: `Saved ${validDescriptors.length} encrypted facial embeddings for ${emp.name} (${emp.employeeCode}). No raw photos persisted.`,
      deviceId,
    });
    saveStore();

    res.json({
      ok: true,
      employee: emp,
      profileSummary: {
        staffId: profile.staffId,
        employeeCode: profile.employeeCode,
        sampleCount: profile.sampleCount,
        modelName: profile.modelName,
        modelLicense: profile.modelLicense,
        descriptorLength: profile.descriptorLength,
        encryptedAtRest: true,
        enrolledAtIso: profile.enrolledAtIso,
        updatedAtIso: profile.updatedAtIso,
        qualityStats: profile.qualityStats,
      },
    });
  });

  router.delete('/staff/:id/biometrics', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    if (!actor.isOwner) {
      res.status(403).json({ ok: false, error: 'Only the Store Owner can permanently delete biometric templates.' });
      return;
    }
    const emp = store.employees[req.params.id];
    if (!emp) {
      res.status(404).json({ ok: false, error: 'Staff profile not found.' });
      return;
    }
    if (!requireAdminUnlocked(req, res, actor, `Delete Biometrics (${emp.name})`, emp.employeeCode)) {
      return;
    }
    const existed = Boolean(store.faceProfiles[emp.id]);
    delete store.faceProfiles[emp.id];
    emp.faceEnrolled = false;
    emp.enrolledSampleCount = 0;
    emp.faceProfileUpdatedAtIso = new Date().toISOString();
    emp.updatedAtIso = emp.faceProfileUpdatedAtIso;

    addVerificationLog({
      employeeId: emp.id,
      employeeCode: emp.employeeCode,
      employeeName: emp.name,
      deviceId: sanitizeStr(req.header('X-Attendance-Device-Id'), 64) || 'admin-pc',
      step: 'BIOMETRICS_DELETED',
      result: 'WARNING',
      message: existed
        ? `Permanently deleted encrypted facial embeddings for ${emp.name}.`
        : `No biometric profile existed for ${emp.name}.`,
    });
    addAudit({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'BIOMETRICS_DELETED',
      entityType: 'staffFaceProfiles',
      entityId: emp.id,
      summary: `Deleted biometric face embeddings for ${emp.name} (${emp.employeeCode}).`,
    });
    saveStore();
    res.json({ ok: true, deleted: existed, employee: emp });
  });

  // ------------------------------------------------------------------
  // 4. Core Automatic Face Recognition & Attendance Recording
  // ------------------------------------------------------------------
  function processRecognition(params: {
    actor: VerifiedStaffUser;
    deviceId: string;
    descriptor: unknown;
    liveness?: IncomingLiveness;
    snapshotDataUrl?: string;
    offlineQueued?: boolean;
    nowMs?: number;
  }): { status: number; body: Record<string, unknown> } {
    const nowMs = params.nowMs ?? Date.now();
    const dateKeyIst = getDateKeyIst(nowMs);
    const snapshot =
      typeof params.snapshotDataUrl === 'string' && params.snapshotDataUrl.startsWith('data:image/')
        ? params.snapshotDataUrl.slice(0, 120000)
        : undefined;

    if (params.liveness?.faceCount && params.liveness.faceCount > 1) {
      addVerificationLog({
        deviceId: params.deviceId,
        step: 'MULTI_FACE_REJECTED',
        result: 'FAILED',
        message: `Multiple faces detected (${params.liveness.faceCount}). Attendance requires exactly one face.`,
      });
      saveStore();
      return {
        status: 400,
        body: {
          ok: false,
          outcome: 'REJECTED_MULTI_FACE',
          message: `Multiple faces detected (${params.liveness.faceCount}). Please ensure only one person stands in front of the camera.`,
        },
      };
    }

    if (!isValidDescriptor(params.descriptor)) {
      return {
        status: 400,
        body: {
          ok: false,
          outcome: 'REJECTED_INVALID',
          message: 'Invalid facial embedding vector (expected 128 finite numeric dimensions).',
        },
      };
    }

    const totalProfiles = Object.keys(store.faceProfiles).length;
    if (totalProfiles === 0) {
      return {
        status: 409,
        body: {
          ok: false,
          outcome: 'REJECTED_NO_PROFILES',
          message: 'No staff face profiles are enrolled yet. Enroll employees in Staff & Face Registration first.',
        },
      };
    }

    const candidates = evaluateMatching(params.descriptor);
    if (!candidates.length) {
      return {
        status: 409,
        body: {
          ok: false,
          outcome: 'REJECTED_NO_PROFILES',
          message: 'No active enrolled staff profiles available for matching.',
        },
      };
    }

    const best = candidates[0];
    const runnerUp = candidates[1] || null;
    const margin = runnerUp ? Number((runnerUp.effectiveDistance - best.effectiveDistance).toFixed(4)) : null;
    const confidencePct = distanceToConfidencePct(best.effectiveDistance);
    const livenessEval = evaluateLiveness(params.liveness);

    // 1. Unknown face (beyond review threshold)
    if (best.effectiveDistance > store.policy.reviewDistanceThreshold) {
      addVerificationLog({
        deviceId: params.deviceId,
        step: 'UNKNOWN_FACE_REJECTED',
        result: 'FAILED',
        matchDistance: best.effectiveDistance,
        confidencePct,
        runnerUpDistance: runnerUp?.effectiveDistance ?? null,
        livenessStatus: livenessEval.status,
        message: `Unrecognized face rejected (best distance ${best.effectiveDistance.toFixed(3)} > limit ${store.policy.reviewDistanceThreshold}).`,
      });
      saveStore();
      return {
        status: 200,
        body: {
          ok: false,
          outcome: 'UNKNOWN_FACE',
          message: 'Face not recognized. Unknown visitors are never marked present.',
          matchDistance: best.effectiveDistance,
          cosineSimilarity: best.cosine,
          confidencePct,
          runnerUpDistance: runnerUp?.effectiveDistance ?? null,
          livenessStatus: livenessEval.status,
        },
      };
    }

    // Determine likely Check-In / Check-Out action for candidate
    const todayRecords = getTodayRecordsForEmployee(best.employee.id, dateKeyIst);
    const hasCheckIn = todayRecords.some((r) => r.attendanceType === 'CHECK_IN');
    const hasCheckOut = todayRecords.some((r) => r.attendanceType === 'CHECK_OUT');
    const attendanceType: AttendanceType = hasCheckIn ? 'CHECK_OUT' : 'CHECK_IN';

    // Check cooldown BEFORE creating duplicate review items
    const lastRecForEmp = store.records.find(
      (r) => r.employeeId === best.employee.id && !r.isLegacyRecord && r.status !== 'REJECTED'
    );
    if (lastRecForEmp) {
      const elapsedSec = Math.floor((nowMs - lastRecForEmp.serverTimestampMs) / 1000);
      if (elapsedSec >= 0 && elapsedSec < store.policy.recognitionCooldownSeconds) {
        const remaining = store.policy.recognitionCooldownSeconds - elapsedSec;
        return {
          status: 200,
          body: {
            ok: false,
            outcome: 'REJECTED_COOLDOWN',
            message: `${best.employee.name} was just scanned ${elapsedSec}s ago. Please wait ${remaining}s before scanning again.`,
            employee: {
              id: best.employee.id,
              employeeCode: best.employee.employeeCode,
              name: best.employee.name,
              department: best.employee.department,
              designation: best.employee.designation,
            },
            cooldownRemainingSeconds: remaining,
            matchDistance: best.effectiveDistance,
            confidencePct,
          },
        };
      }
    }

    // Helper to queue ambiguous/uncertain/replay cases into NEEDS_ADMIN_REVIEW
    // Deduplicates strictly: at most ONE pending review + snapshot per employee/date/action
    const enqueueReview = (
      reasonCode: StoredReviewItem['reasonCode'],
      reasonMessage: string,
      step: string
    ) => {
      const existingIdx = store.reviewQueue.findIndex(
        (q) =>
          q.status === 'PENDING' &&
          q.candidateEmployeeId === best.employee.id &&
          q.dateKeyIst === dateKeyIst &&
          q.attendanceType === attendanceType
      );

      let item: StoredReviewItem;
      let mergedExisting = false;
      if (existingIdx !== -1) {
        // Update the single existing PENDING entry in place (replaces old snapshot instead of piling up)
        mergedExisting = true;
        const prev = store.reviewQueue[existingIdx];
        item = {
          ...prev,
          runnerUpEmployeeCode: runnerUp?.employee.employeeCode,
          runnerUpEmployeeName: runnerUp?.employee.name,
          matchDistance: best.effectiveDistance,
          cosineSimilarity: best.cosine,
          confidencePct,
          runnerUpDistance: runnerUp?.effectiveDistance ?? null,
          livenessStatus: livenessEval.status,
          livenessScore: livenessEval.score,
          reasonCode,
          reasonMessage,
          deviceId: params.deviceId,
          snapshotDataUrl: snapshot || prev.snapshotDataUrl,
          createdAtIso: new Date(nowMs).toISOString(),
          createdAtIst: formatIst(nowMs),
        };
        store.reviewQueue.splice(existingIdx, 1);
        store.reviewQueue.unshift(item);
      } else {
        item = {
          id: randomId('rev'),
          dateKeyIst,
          attendanceType,
          candidateEmployeeId: best.employee.id,
          candidateEmployeeCode: best.employee.employeeCode,
          candidateEmployeeName: best.employee.name,
          candidateDepartment: best.employee.department,
          runnerUpEmployeeCode: runnerUp?.employee.employeeCode,
          runnerUpEmployeeName: runnerUp?.employee.name,
          matchDistance: best.effectiveDistance,
          cosineSimilarity: best.cosine,
          confidencePct,
          runnerUpDistance: runnerUp?.effectiveDistance ?? null,
          livenessStatus: livenessEval.status,
          livenessScore: livenessEval.score,
          reasonCode,
          reasonMessage,
          deviceId: params.deviceId,
          snapshotDataUrl: snapshot,
          status: 'PENDING',
          createdAtIso: new Date(nowMs).toISOString(),
          createdAtIst: formatIst(nowMs),
        };
        store.reviewQueue.unshift(item);
      }
      if (store.reviewQueue.length > 100) store.reviewQueue = store.reviewQueue.slice(0, 100);
      addVerificationLog({
        employeeId: best.employee.id,
        employeeCode: best.employee.employeeCode,
        employeeName: best.employee.name,
        deviceId: params.deviceId,
        step,
        result: 'REVIEW',
        matchDistance: best.effectiveDistance,
        confidencePct,
        runnerUpDistance: runnerUp?.effectiveDistance ?? null,
        livenessStatus: livenessEval.status,
        message: mergedExisting
          ? `${reasonMessage} (Updated existing pending snapshot instead of creating duplicate)`
          : reasonMessage,
      });
      if (!mergedExisting) {
        addAudit({
          actorUid: params.actor.uid,
          actorEmail: params.actor.email,
          actorRole: params.actor.role,
          action: 'ATTENDANCE_SENT_TO_REVIEW',
          entityType: 'attendanceReviewQueue',
          entityId: item.id,
          summary: `${best.employee.name}: ${reasonMessage}`,
          deviceId: params.deviceId,
        });
      }
      saveStore();
      return {
        status: 200,
        body: {
          ok: false,
          outcome: 'NEEDS_ADMIN_REVIEW',
          message: reasonMessage,
          employee: {
            id: best.employee.id,
            employeeCode: best.employee.employeeCode,
            name: best.employee.name,
            department: best.employee.department,
            designation: best.employee.designation,
          },
          matchDistance: best.effectiveDistance,
          cosineSimilarity: best.cosine,
          confidencePct,
          runnerUpDistance: runnerUp?.effectiveDistance ?? null,
          livenessStatus: livenessEval.status,
          attendanceType,
          reviewItem: item,
        },
      };
    };

    // 2. Replay / Spoof heuristic check
    if (livenessEval.replaySuspected) {
      return enqueueReview(
        'REPLAY_SUSPECTED',
        `Potential photo/screen replay flagged for ${best.employee.name}: ${livenessEval.replayReason}. Sent to Admin Review.`,
        'LIVENESS_FAILED_REVIEW'
      );
    }

    // 3. Similar-looking employee ambiguity check
    if (runnerUp && margin !== null && margin < store.policy.ambiguityMargin) {
      return enqueueReview(
        'AMBIGUOUS_SIMILAR_FACE',
        `Similar-looking match detected between ${best.employee.name} (${best.effectiveDistance.toFixed(3)}) and ${runnerUp.employee.name} (${runnerUp.effectiveDistance.toFixed(3)}). Sent to Admin Review.`,
        'AMBIGUOUS_MATCH_REVIEW'
      );
    }

    // 4. Low confidence / borderline distance check
    if (
      best.effectiveDistance > store.policy.matchDistanceThreshold ||
      best.cosine < store.policy.minCosineSimilarity
    ) {
      return enqueueReview(
        'LOW_CONFIDENCE',
        `Borderline recognition confidence for ${best.employee.name} (dist ${best.effectiveDistance.toFixed(3)}, cos ${best.cosine.toFixed(3)}). Sent to Admin Review.`,
        'LIVENESS_FAILED_REVIEW'
      );
    }

    // 5. Liveness uncertainty check
    if (livenessEval.status !== 'PASS') {
      return enqueueReview(
        'LIVENESS_UNCERTAIN',
        `Liveness check uncertain for ${best.employee.name} (${livenessEval.details}). Complete a blink/head-turn challenge or approve in Admin Review.`,
        'LIVENESS_FAILED_REVIEW'
      );
    }

    // 6. Duplicate daily attendance guard
    if (hasCheckIn && hasCheckOut) {
      addVerificationLog({
        employeeId: best.employee.id,
        employeeCode: best.employee.employeeCode,
        employeeName: best.employee.name,
        deviceId: params.deviceId,
        step: 'DUPLICATE_BLOCKED',
        result: 'WARNING',
        matchDistance: best.effectiveDistance,
        confidencePct,
        livenessStatus: livenessEval.status,
        message: `${best.employee.name} has already completed both Check-In and Check-Out for ${dateKeyIst}.`,
      });
      saveStore();
      return {
        status: 200,
        body: {
          ok: false,
          outcome: 'REJECTED_DUPLICATE',
          message: `${best.employee.name} already completed Check-In & Check-Out today (${dateKeyIst}).`,
          employee: {
            id: best.employee.id,
            employeeCode: best.employee.employeeCode,
            name: best.employee.name,
            department: best.employee.department,
            designation: best.employee.designation,
          },
        },
      };
    }

    // 7. Strict attendance window check (if enabled)
    const schedule =
      store.schedules.find((s) => s.id === best.employee.scheduleId) || store.schedules[0];
    const metrics = computeShiftMetrics(schedule, attendanceType, nowMs);
    if (store.policy.enforceStrictAttendanceWindows && !metrics.windowOpen) {
      return {
        status: 200,
        body: {
          ok: false,
          outcome: 'REJECTED_OUTSIDE_WINDOW',
          message: `${attendanceType.replace('_', '-')} window is currently closed for ${schedule.name}. Use Manual Override if authorized.`,
          employee: {
            id: best.employee.id,
            employeeCode: best.employee.employeeCode,
            name: best.employee.name,
            department: best.employee.department,
            designation: best.employee.designation,
          },
        },
      };
    }

    // 8. Minimum elapsed time before auto Check-Out after Check-In
    if (attendanceType === 'CHECK_OUT') {
      const checkInRec = todayRecords.find((r) => r.attendanceType === 'CHECK_IN');
      if (checkInRec) {
        const minMs = store.policy.minHoursBetweenCheckInAndOut * 3600 * 1000;
        if (nowMs - checkInRec.serverTimestampMs < minMs) {
          return {
            status: 200,
            body: {
              ok: false,
              outcome: 'REJECTED_COOLDOWN',
              message: `${best.employee.name} checked in too recently to auto check-out. Wait before checking out.`,
              employee: {
                id: best.employee.id,
                employeeCode: best.employee.employeeCode,
                name: best.employee.name,
                department: best.employee.department,
                designation: best.employee.designation,
              },
            },
          };
        }
      }
    }

    // 9. ALL CHECKS PASSED — Confirm Attendance with Trusted Server Timestamp!
    const rec = recordAttendanceCore({
      emp: best.employee,
      attendanceType,
      status: 'CONFIRMED',
      verificationMethod: 'FACE_RECOGNITION',
      deviceId: params.deviceId,
      actor: params.actor,
      matchDistance: best.effectiveDistance,
      cosineSim: best.cosine,
      confidencePct,
      runnerUpDistance: runnerUp?.effectiveDistance ?? null,
      livenessStatus: livenessEval.status,
      livenessScore: livenessEval.score,
      livenessDetails: livenessEval.details,
      snapshotDataUrl: snapshot,
      offlineQueued: params.offlineQueued,
      nowMs,
    });

    addVerificationLog({
      employeeId: best.employee.id,
      employeeCode: best.employee.employeeCode,
      employeeName: best.employee.name,
      deviceId: params.deviceId,
      step:
        attendanceType === 'CHECK_IN'
          ? 'FACE_RECOGNIZED_CHECK_IN'
          : 'FACE_RECOGNIZED_CHECK_OUT',
      result: 'SUCCESS',
      matchDistance: best.effectiveDistance,
      confidencePct,
      runnerUpDistance: runnerUp?.effectiveDistance ?? null,
      livenessStatus: livenessEval.status,
      message: `${attendanceType.replace('_', '-')} confirmed for ${best.employee.name} (dist ${best.effectiveDistance.toFixed(3)}, conf ${confidencePct}%).`,
    });
    addEvent(
      attendanceType === 'CHECK_IN' ? 'AUTO_CHECK_IN' : 'AUTO_CHECK_OUT',
      `${best.employee.name} (${best.employee.employeeCode}) ${attendanceType.replace('_', '-')} confirmed via AI Face Recognition.`,
      {
        employeeId: best.employee.id,
        employeeCode: best.employee.employeeCode,
        attendanceType,
        recordId: rec.id,
        deviceId: params.deviceId,
      }
    );
    addAudit({
      actorUid: params.actor.uid,
      actorEmail: params.actor.email,
      actorRole: params.actor.role,
      action: attendanceType === 'CHECK_IN' ? 'FACE_CHECK_IN_CONFIRMED' : 'FACE_CHECK_OUT_CONFIRMED',
      entityType: 'attendance',
      entityId: rec.id,
      summary: `${best.employee.name} (${best.employee.employeeCode}) ${attendanceType} confirmed at ${rec.serverTimestampIst} (dist=${best.effectiveDistance.toFixed(3)}, liveness=${livenessEval.status}).`,
      deviceId: params.deviceId,
    });
    saveStore();

    return {
      status: 200,
      body: {
        ok: true,
        outcome: attendanceType === 'CHECK_IN' ? 'CHECK_IN_CONFIRMED' : 'CHECK_OUT_CONFIRMED',
        message: `${best.employee.name} ${attendanceType === 'CHECK_IN' ? 'Checked In' : 'Checked Out'} successfully at ${rec.serverTimestampIst}.`,
        employee: {
          id: best.employee.id,
          employeeCode: best.employee.employeeCode,
          name: best.employee.name,
          department: best.employee.department,
          designation: best.employee.designation,
        },
        matchDistance: best.effectiveDistance,
        cosineSimilarity: best.cosine,
        confidencePct,
        runnerUpDistance: runnerUp?.effectiveDistance ?? null,
        livenessStatus: livenessEval.status,
        attendanceType,
        record: rec,
      },
    };
  }

  router.post('/recognize', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;

    const activeDeviceCount = Object.values(store.devices).filter((d) => d.status === 'ACTIVE').length;
    let deviceId = 'unpaired-admin-pc';
    if (activeDeviceCount > 0) {
      const devCheck = resolveAuthorizedDevice(req);
      if (!devCheck.ok) {
        res.status(403).json({ ok: false, outcome: 'REJECTED_INVALID', error: devCheck.error, message: devCheck.error });
        return;
      }
      deviceId = devCheck.device.deviceId;
    }

    const result = processRecognition({
      actor,
      deviceId,
      descriptor: req.body?.descriptor,
      liveness: req.body?.liveness,
      snapshotDataUrl: req.body?.snapshotDataUrl,
    });
    res.status(result.status).json(result.body);
  });

  // ------------------------------------------------------------------
  // 5. Manual Review Queue, Manual Override & Alternative Non-Biometric
  // ------------------------------------------------------------------
  router.get('/review-queue', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    res.json({ ok: true, items: store.reviewQueue });
  });

  router.post('/review/:id/resolve', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    const item = store.reviewQueue.find((q) => q.id === req.params.id);
    if (!item) {
      res.status(404).json({ ok: false, error: 'Review item not found.' });
      return;
    }
    if (item.status !== 'PENDING') {
      res.status(409).json({ ok: false, error: 'Review item has already been resolved.' });
      return;
    }
    const decision = sanitizeStr(req.body?.decision, 20);
    const rawNote = sanitizeStr(req.body?.note, 300);
    if (!['APPROVED', 'REJECTED'].includes(decision)) {
      res.status(400).json({ ok: false, error: 'Decision must be APPROVED or REJECTED.' });
      return;
    }
    if (decision === 'REJECTED' && rawNote.length < 5) {
      res.status(400).json({
        ok: false,
        error: 'A rejection reason (min 5 characters, e.g. photo not clear) is required.',
      });
      return;
    }
    const note = rawNote || 'Approved by Admin';

    const nowIso = new Date().toISOString();
    item.status = decision as 'APPROVED' | 'REJECTED';
    item.resolvedByEmail = actor.email;
    item.resolvedAtIso = nowIso;
    item.resolutionNote = note;

    let createdRecord: StoredRecord | null = null;
    let removedDuplicatesCount = 0;
    const savedSnapshotForRecord = item.snapshotDataUrl;
    if (decision === 'APPROVED') {
      const targetEmpId = sanitizeStr(req.body?.employeeId, 64) || item.candidateEmployeeId;
      const emp = targetEmpId ? store.employees[targetEmpId] : undefined;
      if (!emp) {
        res.status(400).json({ ok: false, error: 'Valid staff member is required to approve review item.' });
        return;
      }
      createdRecord = recordAttendanceCore({
        emp,
        attendanceType: item.attendanceType,
        status: 'MANUAL_REVIEW_APPROVED',
        verificationMethod: 'FACE_RECOGNITION',
        deviceId: item.deviceId,
        actor,
        matchDistance: item.matchDistance,
        cosineSim: item.cosineSimilarity,
        confidencePct: item.confidencePct,
        runnerUpDistance: item.runnerUpDistance,
        livenessStatus: item.livenessStatus,
        livenessScore: item.livenessScore,
        reason: `Admin Review Approved: ${note}`,
        snapshotDataUrl: savedSnapshotForRecord,
      });
      item.resultingRecordId = createdRecord.id;
      // Drop duplicate snapshot copy from review queue (record already holds the approved photo)
      item.snapshotDataUrl = undefined;

      // Auto-delete ALL other PENDING review entries & photos for this user on the same date
      const beforeCount = store.reviewQueue.length;
      store.reviewQueue = store.reviewQueue.filter((q) => {
        if (q.id === item.id) return true;
        if (q.status === 'PENDING' && q.candidateEmployeeId === emp.id && q.dateKeyIst === item.dateKeyIst) {
          return false;
        }
        return true;
      });
      removedDuplicatesCount = beforeCount - store.reviewQueue.length;

      addVerificationLog({
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        employeeName: emp.name,
        deviceId: item.deviceId,
        step: 'MANUAL_REVIEW_APPROVED',
        result: 'SUCCESS',
        message:
          removedDuplicatesCount > 0
            ? `Admin approved queued ${item.attendanceType} for ${emp.name} and auto-deleted ${removedDuplicatesCount} duplicate pending item(s). Note: ${note}`
            : `Admin approved queued ${item.attendanceType} for ${emp.name}. Note: ${note}`,
      });
    } else {
      // Rejected: delete image immediately so rejected photos do not bloat server storage
      item.snapshotDataUrl = undefined;
      addVerificationLog({
        employeeId: item.candidateEmployeeId,
        employeeCode: item.candidateEmployeeCode,
        employeeName: item.candidateEmployeeName,
        deviceId: item.deviceId,
        step: 'MANUAL_REVIEW_REJECTED',
        result: 'WARNING',
        message: `Admin rejected queued ${item.attendanceType} (snapshot deleted). Note: ${note}`,
      });
    }

    addAudit({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: `REVIEW_ITEM_${decision}`,
      entityType: 'attendanceReviewQueue',
      entityId: item.id,
      summary: `${decision} review item for ${item.candidateEmployeeName || 'Unknown'}${removedDuplicatesCount > 0 ? ` (auto-deleted ${removedDuplicatesCount} duplicate pending review(s))` : ''}: ${note}`,
    });
    saveStore();
    res.json({ ok: true, item, record: createdRecord, removedDuplicatesCount });
  });

  router.post('/manual-override', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;

    const employeeId = sanitizeStr(req.body?.employeeId, 64);
    const attendanceType = req.body?.attendanceType === 'CHECK_OUT' ? 'CHECK_OUT' : 'CHECK_IN';
    const reason = sanitizeStr(req.body?.reason, 300);
    const isAlternative = Boolean(req.body?.alternativeNonBiometric);
    const snapshotDataUrl = typeof req.body?.snapshotDataUrl === 'string' ? req.body.snapshotDataUrl : undefined;

    const emp = store.employees[employeeId];
    if (!emp) {
      res.status(404).json({ ok: false, error: 'Staff member not found.' });
      return;
    }
    if (!emp.active) {
      res.status(400).json({ ok: false, error: 'Cannot record attendance for an inactive staff member.' });
      return;
    }
    if (reason.length < 10) {
      res.status(400).json({
        ok: false,
        error: 'A clear mandatory reason (min 10 characters) is required for manual/alternative attendance.',
      });
      return;
    }
    if (isAlternative && !store.policy.allowAlternativeNonBiometric) {
      res.status(403).json({
        ok: false,
        error: 'Alternative non-biometric attendance is currently disabled in policy settings.',
      });
      return;
    }

    const deviceId = sanitizeStr(req.header('X-Attendance-Device-Id'), 64) || 'admin-pc';
    const rec = recordAttendanceCore({
      emp,
      attendanceType,
      status: isAlternative ? 'ALTERNATIVE_VERIFICATION' : 'ADMIN_MANUAL_ATTENDANCE',
      verificationMethod: isAlternative ? 'ALTERNATIVE_NON_BIOMETRIC' : 'ADMIN_MANUAL_OVERRIDE',
      deviceId,
      actor,
      matchDistance: null,
      cosineSim: null,
      confidencePct: null,
      runnerUpDistance: null,
      livenessStatus: 'NOT_APPLICABLE',
      livenessScore: null,
      reason,
      snapshotDataUrl,
      alternativeVerificationUsed: isAlternative,
    });

    addVerificationLog({
      employeeId: emp.id,
      employeeCode: emp.employeeCode,
      employeeName: emp.name,
      deviceId,
      step: isAlternative ? 'ALTERNATIVE_VERIFICATION' : 'ADMIN_MANUAL_ATTENDANCE',
      result: 'WARNING',
      message: `${isAlternative ? 'Alternative non-biometric' : 'Admin manual override'} ${attendanceType} recorded for ${emp.name}. Reason: ${reason}`,
    });
    addEvent(
      isAlternative ? 'ALTERNATIVE_ATTENDANCE' : 'MANUAL_OVERRIDE',
      `${emp.name} (${emp.employeeCode}) ${attendanceType} recorded by ${actor.email}.`,
      {
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        attendanceType,
        recordId: rec.id,
        deviceId,
      }
    );
    addAudit({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: isAlternative ? 'ALTERNATIVE_ATTENDANCE_RECORDED' : 'ADMIN_MANUAL_OVERRIDE',
      entityType: 'attendance',
      entityId: rec.id,
      summary: `${emp.name} ${attendanceType} recorded at trusted server time ${rec.serverTimestampIst}. Reason: ${reason}`,
      deviceId,
    });
    saveStore();
    res.json({ ok: true, record: rec });
  });

  // ------------------------------------------------------------------
  // 6. Offline Queue Reconciliation
  // ------------------------------------------------------------------
  router.post('/sync-offline', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;

    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const deviceId = sanitizeStr(req.header('X-Attendance-Device-Id'), 64) || 'offline-sync-pc';
    const results: Array<{ id: string; status: 'CONFIRMED' | 'REVIEW' | 'REJECTED'; message: string }> = [];

    for (const item of items.slice(0, 50)) {
      const id = sanitizeStr(item?.id, 64);
      const out = processRecognition({
        actor,
        deviceId,
        descriptor: item?.descriptor,
        liveness: item?.liveness,
        snapshotDataUrl: item?.snapshotDataUrl,
        offlineQueued: true,
      });
      const body = out.body as { ok?: boolean; outcome?: string; message?: string };
      results.push({
        id,
        status: body.ok
          ? 'CONFIRMED'
          : body.outcome === 'NEEDS_ADMIN_REVIEW'
          ? 'REVIEW'
          : 'REJECTED',
        message: String(body.message || 'Processed'),
      });
    }
    res.json({ ok: true, results });
  });

  // ------------------------------------------------------------------
  // 7. Records, Events, Logs, Dashboard, Audit & Consents
  // ------------------------------------------------------------------
  router.get('/records', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    const from = sanitizeStr(req.query.from, 10);
    const to = sanitizeStr(req.query.to, 10);
    const employeeId = sanitizeStr(req.query.employeeId, 64);

    let list = store.records;
    if (from) list = list.filter((r) => r.dateKeyIst >= from);
    if (to) list = list.filter((r) => r.dateKeyIst <= to);
    if (employeeId) list = list.filter((r) => r.employeeId === employeeId);
    res.json({ ok: true, records: list.slice(0, 500) });
  });

  router.get('/events', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    res.json({ ok: true, events: store.events.slice(0, 200) });
  });

  router.get('/verification-logs', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    res.json({ ok: true, logs: store.verificationLogs.slice(0, 300) });
  });

  router.get('/audit', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    res.json({ ok: true, auditLogs: store.auditLogs.slice(0, 300) });
  });

  router.get('/consents', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    res.json({ ok: true, consents: store.consents.slice(0, 300) });
  });

  router.get('/dashboard', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;

    const nowMs = Date.now();
    const todayKey = getDateKeyIst(nowMs);
    const sevenDaysAgoIso = new Date(nowMs - 7 * 24 * 3600 * 1000).toISOString();

    const activeEmps = Object.values(store.employees).filter((e) => e.active);
    const enrolledEmployees = activeEmps.filter((e) => e.faceEnrolled && Boolean(store.faceProfiles[e.id])).length;

    const todayConfirmed = store.records.filter(
      (r) => r.dateKeyIst === todayKey && r.status !== 'REJECTED'
    );
    const checkedInIds = new Set(
      todayConfirmed.filter((r) => r.attendanceType === 'CHECK_IN').map((r) => r.employeeId)
    );
    const checkedOutIds = new Set(
      todayConfirmed.filter((r) => r.attendanceType === 'CHECK_OUT').map((r) => r.employeeId)
    );
    const lateIds = new Set(
      todayConfirmed
        .filter((r) => r.attendanceType === 'CHECK_IN' && r.lateMinutes > 0)
        .map((r) => r.employeeId)
    );
    const earlyIds = new Set(
      todayConfirmed
        .filter((r) => r.attendanceType === 'CHECK_OUT' && r.earlyDepartureMinutes > 0)
        .map((r) => r.employeeId)
    );

    const verificationFailures7d = store.verificationLogs.filter(
      (l) => l.createdAtIso >= sevenDaysAgoIso && (l.result === 'FAILED' || l.result === 'REVIEW')
    ).length;
    const manualReports = store.records.filter(
      (r) =>
        r.serverTimestampIso >= sevenDaysAgoIso &&
        (r.verificationMethod === 'ADMIN_MANUAL_OVERRIDE' ||
          r.verificationMethod === 'ALTERNATIVE_NON_BIOMETRIC')
    );

    res.json({
      ok: true,
      stats: {
        dateKeyIst: todayKey,
        totalActiveEmployees: activeEmps.length,
        enrolledEmployees,
        checkedInToday: checkedInIds.size,
        checkedOutToday: checkedOutIds.size,
        lateToday: lateIds.size,
        earlyDeparturesToday: earlyIds.size,
        absentToday: Math.max(0, activeEmps.length - checkedInIds.size),
        pendingReviews: store.reviewQueue.filter((q) => q.status === 'PENDING').length,
        legacyRecordsTotal: store.records.filter((r) => r.isLegacyRecord).length,
        verificationFailures7d,
        manualAttendances7d: manualReports.length,
        activeDevices: Object.values(store.devices).filter((d) => d.status === 'ACTIVE').length,
        recentLogs: store.verificationLogs.slice(0, 20),
        manualReports: manualReports.slice(0, 20),
      },
    });
  });

  // ------------------------------------------------------------------
  // 8. Automatic Performance Grading, Auto-Leave & Payroll Engine
  // ------------------------------------------------------------------
  function computePerformancePayroll(monthKeyInput?: string) {
    const nowMs = Date.now();
    const todayKeyIst = getDateKeyIst(nowMs);
    const defaultMonth = todayKeyIst.slice(0, 7);
    const monthKey = /^\d{4}-\d{2}$/.test(monthKeyInput || '') ? String(monthKeyInput) : defaultMonth;
    const [yearNum, monthNum] = monthKey.split('-').map(Number);
    const daysInMonth = new Date(yearNum, monthNum, 0).getDate();

    const defaultOffDays = new Set(store.schedules[0]?.weeklyOffDays ?? [0]);
    const calcWorkingDays = (offDays: Set<number>) => {
      let total = 0;
      let elapsed = 0;
      for (let d = 1; d <= daysInMonth; d++) {
        const dt = new Date(Date.UTC(yearNum, monthNum - 1, d));
        const dow = dt.getUTCDay();
        if (offDays.has(dow)) continue;
        total++;
        const dk = `${monthKey}-${String(d).padStart(2, '0')}`;
        if (monthKey < defaultMonth || (monthKey === defaultMonth && dk <= todayKeyIst)) {
          elapsed++;
        }
      }
      return { total: Math.max(1, total), elapsed };
    };

    const bp = store.bonusPolicy;
    const monthRecords = store.records.filter(
      (r) => r.dateKeyIst.startsWith(monthKey) && r.status !== 'REJECTED'
    );
    const activeEmployees = Object.values(store.employees).filter((e) => e.active);
    const gradeCounts: Record<'A+' | 'A' | 'B' | 'C' | 'D', number> = {
      'A+': 0,
      A: 0,
      B: 0,
      C: 0,
      D: 0,
    };

    const rows = activeEmployees.map((emp) => {
      const sched = store.schedules.find((s) => s.id === emp.scheduleId) || store.schedules[0];
      const offDays = new Set(sched?.weeklyOffDays ?? Array.from(defaultOffDays));
      const { total: workingDaysInMonth, elapsed: elapsedWorkingDays } = calcWorkingDays(offDays);

      const empRecs = monthRecords.filter((r) => r.employeeId === emp.id);
      const byDay = new Map<string, StoredRecord[]>();
      for (const r of empRecs) {
        const arr = byDay.get(r.dateKeyIst) || [];
        arr.push(r);
        byDay.set(r.dateKeyIst, arr);
      }

      let presentDays = 0;
      let completedBothDays = 0;
      let onTimeDays = 0;
      let lateDays = 0;
      let totalLateMinutes = 0;
      let earlyDepartureDays = 0;
      let totalEarlyMinutes = 0;
      let halfDays = 0;
      let approvedLeaveDays = 0;
      let overtimeMinutes = 0;

      for (const dayRecs of byDay.values()) {
        const checkIn = dayRecs.find((r) => r.attendanceType === 'CHECK_IN');
        const checkOut = dayRecs.find((r) => r.attendanceType === 'CHECK_OUT');
        const isApprovedLeave = dayRecs.some((r) => r.dayOutcome === 'APPROVED_LEAVE');
        if (isApprovedLeave && !checkIn && !checkOut) {
          approvedLeaveDays++;
          continue;
        }
        if (checkIn || checkOut) {
          presentDays++;
          if (checkIn && checkOut) completedBothDays++;
          const isHalf = dayRecs.some((r) => r.dayOutcome === 'HALF_DAY');
          if (isHalf) halfDays++;
          const lateM = checkIn?.lateMinutes || 0;
          if (lateM > 0) {
            lateDays++;
            totalLateMinutes += lateM;
          } else if (checkIn) {
            onTimeDays++;
          }
          const earlyM = checkOut?.earlyDepartureMinutes || 0;
          if (earlyM > 0) {
            earlyDepartureDays++;
            totalEarlyMinutes += earlyM;
          }
          overtimeMinutes += checkOut?.overtimeMinutes || 0;
        }
      }

      const effectiveAttended = Math.max(0, presentDays - halfDays * 0.5);
      const autoAbsentLeaveDays = Math.max(
        0,
        Math.round((elapsedWorkingDays - presentDays - approvedLeaveDays) * 10) / 10
      );

      const denom = Math.max(1, elapsedWorkingDays);
      const attendanceRatePct = Math.min(100, Math.round((effectiveAttended / denom) * 100));
      const punctualityRatePct =
        presentDays > 0 ? Math.min(100, Math.round((onTimeDays / presentDays) * 100)) : 0;
      const completionRatePct =
        presentDays > 0 ? Math.min(100, Math.round((completedBothDays / presentDays) * 100)) : 0;
      const otScoreBonus = Math.min(10, Math.round((overtimeMinutes / 60) * 1.5));

      const performanceScore = Math.min(
        100,
        Math.round(
          attendanceRatePct * 0.5 +
            punctualityRatePct * 0.25 +
            completionRatePct * 0.15 +
            otScoreBonus
        )
      );
      const grade: 'A+' | 'A' | 'B' | 'C' | 'D' =
        performanceScore >= 92
          ? 'A+'
          : performanceScore >= 82
          ? 'A'
          : performanceScore >= 70
          ? 'B'
          : performanceScore >= 55
          ? 'C'
          : 'D';
      gradeCounts[grade]++;

      const baseMonthlySalary = Math.max(0, Number(emp.baseMonthlySalary || 0));
      const perDayRate = baseMonthlySalary / workingDaysInMonth;
      const hourlyRate = perDayRate / 8;

      const absentDeduction = Math.round(
        autoAbsentLeaveDays * perDayRate * (bp.absentDeductionPerDayFactor ?? 1)
      );
      const halfDayDeduction = Math.round(
        halfDays * perDayRate * (bp.halfDayDeductionFactor ?? 0.5)
      );
      const lateDeduction = Math.round(lateDays * (bp.latePenaltyPerIncident ?? 0));
      const overtimePay = Math.round(
        (overtimeMinutes / 60) * hourlyRate * (bp.overtimeHourlyRateMultiplier ?? 1.25)
      );
      const attendanceBonus =
        baseMonthlySalary > 0 &&
        autoAbsentLeaveDays === 0 &&
        elapsedWorkingDays > 0 &&
        lateDays <= (bp.maxLateDaysForBonus ?? 2)
          ? Math.round(bp.perfectAttendanceBonus ?? 0)
          : 0;

      const adjustments = store.salaryAdjustments.filter(
        (a) => a.employeeId === emp.id && a.monthKey === monthKey
      );
      const extraIncentives = Math.round(
        adjustments
          .filter((a) => a.type === 'INCENTIVE' || a.type === 'PERFORMANCE_BONUS')
          .reduce((s, a) => s + Number(a.amount || 0), 0)
      );
      const extraDeductions = Math.round(
        adjustments
          .filter((a) => a.type === 'LAWFUL_DEDUCTION')
          .reduce((s, a) => s + Number(a.amount || 0), 0)
      );

      const grossEarnings = baseMonthlySalary + overtimePay + attendanceBonus + extraIncentives;
      const totalDeductions = absentDeduction + halfDayDeduction + lateDeduction + extraDeductions;
      const netPay = Math.max(0, Math.round(grossEarnings - totalDeductions));

      return {
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        name: emp.name,
        department: emp.department,
        designation: emp.designation,
        outletName: emp.outletName,
        active: emp.active,
        faceEnrolled: emp.faceEnrolled && Boolean(store.faceProfiles[emp.id]),
        baseMonthlySalary,
        workingDaysInMonth,
        elapsedWorkingDays,
        presentDays,
        completedBothDays,
        onTimeDays,
        lateDays,
        totalLateMinutes,
        earlyDepartureDays,
        totalEarlyMinutes,
        halfDays,
        approvedLeaveDays,
        autoAbsentLeaveDays,
        overtimeMinutes,
        attendanceRatePct,
        punctualityRatePct,
        performanceScore,
        grade,
        perDayRate: Math.round(perDayRate),
        absentDeduction,
        halfDayDeduction,
        lateDeduction,
        overtimePay,
        attendanceBonus,
        extraIncentives,
        extraDeductions,
        grossEarnings,
        totalDeductions,
        netPay,
      };
    });

    const avgScore = rows.length
      ? Math.round(rows.reduce((s, r) => s + r.performanceScore, 0) / rows.length)
      : 0;
    const baseWorking = calcWorkingDays(defaultOffDays);

    return {
      monthKey,
      workingDaysInMonth: baseWorking.total,
      elapsedWorkingDays: baseWorking.elapsed,
      generatedAtIst: formatIst(nowMs),
      bonusPolicy: bp,
      summary: {
        totalStaff: rows.length,
        avgScore,
        totalBaseSalary: Math.round(rows.reduce((s, r) => s + r.baseMonthlySalary, 0)),
        totalAutoLeaveDays: Math.round(rows.reduce((s, r) => s + r.autoAbsentLeaveDays, 0) * 10) / 10,
        totalBonusAndOt: Math.round(
          rows.reduce((s, r) => s + r.attendanceBonus + r.overtimePay + r.extraIncentives, 0)
        ),
        totalDeductions: Math.round(rows.reduce((s, r) => s + r.totalDeductions, 0)),
        totalNetPay: Math.round(rows.reduce((s, r) => s + r.netPay, 0)),
        gradeCounts,
      },
      rows: rows.sort((a, b) => b.performanceScore - a.performanceScore),
    };
  }

  router.get('/performance-payroll', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    const month = sanitizeStr(req.query.month, 7);
    const report = computePerformancePayroll(month);
    res.json({ ok: true, report });
  });

  router.patch('/bonus-policy', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    if (!actor.isOwner) {
      res.status(403).json({ ok: false, error: 'Only the Store Owner can modify bonus & deduction policy.' });
      return;
    }
    const bp = store.bonusPolicy;
    if (req.body?.perfectAttendanceBonus !== undefined) {
      bp.perfectAttendanceBonus = Math.max(0, Math.min(50000, Number(req.body.perfectAttendanceBonus)));
    }
    if (req.body?.maxLateDaysForBonus !== undefined) {
      bp.maxLateDaysForBonus = Math.max(0, Math.min(15, Math.round(Number(req.body.maxLateDaysForBonus))));
    }
    if (req.body?.overtimeHourlyRateMultiplier !== undefined) {
      bp.overtimeHourlyRateMultiplier = Math.max(0, Math.min(4, Number(req.body.overtimeHourlyRateMultiplier)));
    }
    if (req.body?.latePenaltyPerIncident !== undefined) {
      bp.latePenaltyPerIncident = Math.max(0, Math.min(5000, Number(req.body.latePenaltyPerIncident)));
    }
    if (req.body?.absentDeductionPerDayFactor !== undefined) {
      bp.absentDeductionPerDayFactor = Math.max(0, Math.min(2, Number(req.body.absentDeductionPerDayFactor)));
    }
    if (req.body?.halfDayDeductionFactor !== undefined) {
      bp.halfDayDeductionFactor = Math.max(0, Math.min(1, Number(req.body.halfDayDeductionFactor)));
    }
    bp.updatedAtIso = new Date().toISOString();
    addAudit({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'BONUS_POLICY_UPDATED',
      entityType: 'bonusPolicy',
      entityId: bp.id,
      summary: `Bonus=₹${bp.perfectAttendanceBonus}, LatePenalty=₹${bp.latePenaltyPerIncident}, AbsentFactor=${bp.absentDeductionPerDayFactor}x, OT=${bp.overtimeHourlyRateMultiplier}x`,
    });
    saveStore();
    res.json({ ok: true, bonusPolicy: bp });
  });

  // ------------------------------------------------------------------
  // 8B. Real Excel (.xlsx) & CSV Export
  // ------------------------------------------------------------------
  router.get('/export', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;

    const format = sanitizeStr(req.query.format, 10).toLowerCase() === 'csv' ? 'csv' : 'xlsx';
    const from = sanitizeStr(req.query.from, 10);
    const to = sanitizeStr(req.query.to, 10);
    const monthParam = sanitizeStr(req.query.month, 7) || (from ? from.slice(0, 7) : undefined);

    let filtered = store.records;
    if (from) filtered = filtered.filter((r) => r.dateKeyIst >= from);
    if (to) filtered = filtered.filter((r) => r.dateKeyIst <= to);

    const rows = filtered.map((r) => ({
      Date_IST: r.dateKeyIst,
      Time_IST: r.serverTimestampIst,
      Staff_ID: r.employeeCode,
      Name: r.employeeName,
      Department: r.department,
      Designation: r.designation,
      Type: r.attendanceType,
      Status: r.isLegacyRecord ? 'LEGACY WHATSAPP VERIFIED ATTENDANCE' : r.status,
      Verification_Method: r.isLegacyRecord
        ? 'LEGACY WHATSAPP VERIFIED ATTENDANCE'
        : r.verificationMethod,
      Outcome: r.dayOutcome || '',
      Late_Min: r.lateMinutes,
      Early_Leave_Min: r.earlyDepartureMinutes,
      Overtime_Min: r.overtimeMinutes,
      Confidence_Pct: r.confidencePct ?? '',
      Match_Distance: r.matchDistance ?? '',
      Liveness: r.livenessStatus,
      Device_ID: r.deviceId,
      Approved_By: r.approvedByEmail,
      Notes: r.reason || '',
    }));

    const wb = XLSX.utils.book_new();
    const wsAll = XLSX.utils.json_to_sheet(
      rows.length ? rows : [{ Message: 'No attendance records match the selected date range.' }]
    );
    XLSX.utils.book_append_sheet(wb, wsAll, 'Attendance Records');

    // Performance, Auto-Leave & Payroll Sheet
    const payrollReport = computePerformancePayroll(monthParam);
    const perfRows = payrollReport.rows.map((r) => ({
      Staff_ID: r.employeeCode,
      Name: r.name,
      Department: r.department,
      Designation: r.designation,
      Present_Days: r.presentDays,
      Completed_Both_Punches: r.completedBothDays,
      Auto_Leave_Absent_Days: r.autoAbsentLeaveDays,
      Approved_Leave_Days: r.approvedLeaveDays,
      Late_Days: r.lateDays,
      Late_Minutes: r.totalLateMinutes,
      Overtime_Minutes: r.overtimeMinutes,
      Score_Pct: r.performanceScore,
      Auto_Grade: r.grade,
      Base_Salary_INR: r.baseMonthlySalary,
      Bonus_INR: r.attendanceBonus,
      Overtime_Pay_INR: r.overtimePay,
      Absent_Cut_INR: r.absentDeduction,
      Half_Day_Cut_INR: r.halfDayDeduction,
      Late_Cut_INR: r.lateDeduction,
      Total_Deductions_INR: r.totalDeductions,
      Net_Payable_INR: r.netPay,
    }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(perfRows.length ? perfRows : [{ Message: 'No active staff found.' }]),
      'Performance & Payroll'
    );

    const legacyRows = rows.filter((r) => r.Verification_Method === 'LEGACY WHATSAPP VERIFIED ATTENDANCE');
    if (legacyRows.length > 0) {
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(legacyRows),
        'Legacy WhatsApp'
      );
    }

    addAudit({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'ATTENDANCE_EXPORTED',
      entityType: 'attendance',
      entityId: format,
      summary: `Exported ${filtered.length} attendance records & ${perfRows.length} payroll rows as .${format.toUpperCase()} (${from || 'all'} to ${to || 'latest'}).`,
    });
    saveStore();

    if (format === 'csv') {
      const csv = XLSX.utils.sheet_to_csv(wsAll);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="one-more-scoop-attendance-${from || 'all'}-${to || 'latest'}.csv"`
      );
      res.send(csv);
      return;
    }

    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="one-more-scoop-attendance-${from || 'all'}-${to || 'latest'}.xlsx"`
    );
    res.send(buf);
  });

  // ------------------------------------------------------------------
  // 9. Biometric Policy, Shift Schedules & Business Settings
  // ------------------------------------------------------------------
  router.patch('/policy', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    if (!actor.isOwner) {
      res.status(403).json({ ok: false, error: 'Only the Store Owner can modify biometric policy thresholds.' });
      return;
    }
    const p = store.policy;
    if (req.body?.matchDistanceThreshold !== undefined) {
      p.matchDistanceThreshold = Math.max(0.3, Math.min(0.65, Number(req.body.matchDistanceThreshold)));
    }
    if (req.body?.reviewDistanceThreshold !== undefined) {
      p.reviewDistanceThreshold = Math.max(p.matchDistanceThreshold, Math.min(0.8, Number(req.body.reviewDistanceThreshold)));
    }
    if (req.body?.ambiguityMargin !== undefined) {
      p.ambiguityMargin = Math.max(0.01, Math.min(0.25, Number(req.body.ambiguityMargin)));
    }
    if (req.body?.minCosineSimilarity !== undefined) {
      p.minCosineSimilarity = Math.max(0.6, Math.min(0.98, Number(req.body.minCosineSimilarity)));
    }
    if (req.body?.recognitionCooldownSeconds !== undefined) {
      p.recognitionCooldownSeconds = Math.max(10, Math.min(600, Math.round(Number(req.body.recognitionCooldownSeconds))));
    }
    if (req.body?.biometricRetentionDays !== undefined) {
      p.biometricRetentionDays = Math.max(30, Math.min(1825, Math.round(Number(req.body.biometricRetentionDays))));
    }
    if (req.body?.minEnrollmentSamples !== undefined) {
      p.minEnrollmentSamples = Math.max(5, Math.min(8, Math.round(Number(req.body.minEnrollmentSamples))));
    }
    if (req.body?.maxEnrollmentSamples !== undefined) {
      p.maxEnrollmentSamples = Math.max(p.minEnrollmentSamples, Math.min(10, Math.round(Number(req.body.maxEnrollmentSamples))));
    }
    if (req.body?.requireLivenessBlinkOrMotion !== undefined) {
      p.requireLivenessBlinkOrMotion = Boolean(req.body.requireLivenessBlinkOrMotion);
    }
    if (['AUTO_ON_UNCERTAIN', 'ALWAYS', 'PASSIVE_ONLY'].includes(String(req.body?.challengeMode))) {
      p.challengeMode = req.body.challengeMode;
    }
    if (req.body?.enforceStrictAttendanceWindows !== undefined) {
      p.enforceStrictAttendanceWindows = Boolean(req.body.enforceStrictAttendanceWindows);
    }
    if (req.body?.requireBiometricConsent !== undefined) {
      p.requireBiometricConsent = Boolean(req.body.requireBiometricConsent);
    }
    if (req.body?.allowAlternativeNonBiometric !== undefined) {
      p.allowAlternativeNonBiometric = Boolean(req.body.allowAlternativeNonBiometric);
    }
    if (req.body?.enableOfflineQueue !== undefined) {
      p.enableOfflineQueue = Boolean(req.body.enableOfflineQueue);
    }
    p.updatedAtIso = new Date().toISOString();
    p.updatedByEmail = actor.email;

    addAudit({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'BIOMETRIC_POLICY_UPDATED',
      entityType: 'attendancePolicies',
      entityId: 'default',
      summary: `Updated policy: matchDist=${p.matchDistanceThreshold}, margin=${p.ambiguityMargin}, cooldown=${p.recognitionCooldownSeconds}s, retention=${p.biometricRetentionDays}d.`,
    });
    saveStore();
    res.json({ ok: true, policy: p });
  });

  router.patch('/schedules/:id', async (req: Request, res: Response) => {
    const actor = await requireAdmin(req, res);
    if (!actor) return;
    if (!actor.isOwner) {
      res.status(403).json({ ok: false, error: 'Only the Store Owner can modify shift schedules.' });
      return;
    }
    const sched = store.schedules.find((s) => s.id === req.params.id);
    if (!sched) {
      res.status(404).json({ ok: false, error: 'Shift schedule not found.' });
      return;
    }
    if (req.body?.name !== undefined) sched.name = sanitizeStr(req.body.name, 80) || sched.name;
    if (req.body?.shiftStartIst !== undefined) sched.shiftStartIst = sanitizeStr(req.body.shiftStartIst, 5);
    if (req.body?.shiftEndIst !== undefined) sched.shiftEndIst = sanitizeStr(req.body.shiftEndIst, 5);
    if (req.body?.checkInWindowStartIst !== undefined) sched.checkInWindowStartIst = sanitizeStr(req.body.checkInWindowStartIst, 5);
    if (req.body?.checkInWindowEndIst !== undefined) sched.checkInWindowEndIst = sanitizeStr(req.body.checkInWindowEndIst, 5);
    if (req.body?.checkOutWindowStartIst !== undefined) sched.checkOutWindowStartIst = sanitizeStr(req.body.checkOutWindowStartIst, 5);
    if (req.body?.checkOutWindowEndIst !== undefined) sched.checkOutWindowEndIst = sanitizeStr(req.body.checkOutWindowEndIst, 5);
    if (req.body?.lateGraceMinutes !== undefined) sched.lateGraceMinutes = Math.max(0, Math.min(120, Number(req.body.lateGraceMinutes)));
    if (req.body?.earlyDepartureGraceMinutes !== undefined) sched.earlyDepartureGraceMinutes = Math.max(0, Math.min(120, Number(req.body.earlyDepartureGraceMinutes)));
    if (req.body?.halfDayThresholdMinutes !== undefined) sched.halfDayThresholdMinutes = Math.max(30, Math.min(360, Number(req.body.halfDayThresholdMinutes)));
    if (req.body?.overtimeStartsAfterMinutes !== undefined) sched.overtimeStartsAfterMinutes = Math.max(0, Math.min(240, Number(req.body.overtimeStartsAfterMinutes)));

    addAudit({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'SCHEDULE_UPDATED',
      entityType: 'workSchedules',
      entityId: sched.id,
      summary: `Updated shift "${sched.name}" (${sched.shiftStartIst}–${sched.shiftEndIst}, late grace ${sched.lateGraceMinutes}m, early grace ${sched.earlyDepartureGraceMinutes}m).`,
    });
    saveStore();
    res.json({ ok: true, schedule: sched });
  });

  // Note: Expose helper solely for automated unit/QA verification without touching HTTP auth
  (router as Router & { __testHelpers?: unknown }).__testHelpers = {
    processRecognition,
    storePath,
  };

  return router;
}
