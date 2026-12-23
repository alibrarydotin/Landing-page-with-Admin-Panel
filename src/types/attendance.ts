export type AttendanceType = 'CHECK_IN' | 'CHECK_OUT';

export type AttendanceDeviceStatus = 'ACTIVE' | 'SUSPENDED' | 'REVOKED';

export type AttendanceQrStatus =
  | 'ACTIVE'
  | 'OTP_SENT'
  | 'OTP_VERIFIED'
  | 'PHOTO_CAPTURED'
  | 'VERIFICATION_DONE'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'EXPIRED';

export type FaceVerificationStatus =
  | 'VERIFIED'
  | 'FAILED'
  | 'MANUAL_REVIEW_REQUIRED'
  | 'NOT_CONFIGURED'
  | 'ALTERNATIVE_VERIFICATION'
  | 'CONSENT_REQUIRED'
  | 'PENDING';

export type AttendanceRecordStatus =
  | 'VERIFIED'
  | 'MANUAL_REVIEW_APPROVED'
  | 'ALTERNATIVE_VERIFICATION'
  | 'ADMIN_MANUAL_ATTENDANCE';

export type AttendanceDayOutcome =
  | 'PRESENT'
  | 'LATE'
  | 'HALF_DAY'
  | 'ABSENT'
  | 'APPROVED_LEAVE';

export type FaceProviderId = 'azure-face' | 'facepp' | 'none';

export interface AttendanceEmployee {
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

export interface AttendanceDevice {
  id: string;
  deviceId: string;
  label: string;
  outletName: string;
  status: AttendanceDeviceStatus;
  registeredByUid: string;
  registeredByEmail: string;
  registeredAtIso: string;
  lastSeenAtIso?: string;
  revokedAtIso?: string;
  statusNote?: string;
  tokenPrefix: string; // first 6 chars for admin recognition only, never full secret
}

export interface AttendanceQrSessionSummary {
  sessionId: string;
  deviceId: string;
  attendanceType: AttendanceType;
  status: AttendanceQrStatus;
  scanUrl: string;
  createdAtMs: number;
  expiresAtMs: number;
  scannedAtMs?: number;
  formGraceExpiresAtMs?: number;
  employeeId?: string;
  employeeCode?: string;
  employeeName?: string;
  maskedPhone?: string;
  otpSentAtMs?: number;
  otpExpiresAtMs?: number;
  otpAttemptsRemaining?: number;
  otpVerifiedAtMs?: number;
  captureId?: string;
  captureSha256?: string;
  capturedAtMs?: number;
  faceStatus?: FaceVerificationStatus;
  livenessStatus?: FaceVerificationStatus;
  faceMatchScore?: number | null;
  livenessScore?: number | null;
  faceProvider?: FaceProviderId;
  faceMessage?: string;
  alternativeVerificationUsed?: boolean;
  windowWarning?: string;
  completedRecordId?: string;
  cancelledAtMs?: number;
}

export interface PublicQrSessionStatus {
  ok: boolean;
  sessionId: string;
  status: AttendanceQrStatus;
  valid: boolean;
  attendanceType?: AttendanceType;
  expiresAtMs?: number;
  scannedAtMs?: number;
  serverNowMs: number;
  otpExpiresAtMs?: number;
  otpSent?: boolean;
  resendCooldownSec?: number;
  maskedPhone?: string;
  whatsappConfigured: boolean;
  faceProviderConfigured: boolean;
  privacyNoticeVersion: string;
  businessName: string;
  error?: string;
}

export interface AttendanceVerificationLog {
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

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  role: string;
  outletName: string;
  dateKeyIst: string; // YYYY-MM-DD in IST
  attendanceType: AttendanceType;
  status: AttendanceRecordStatus;
  dayOutcome?: AttendanceDayOutcome;
  lateMinutes: number;
  overtimeMinutes: number;
  deviceId: string;
  sessionId: string;
  captureId: string;
  captureSha256: string;
  whatsappVerified: boolean;
  faceStatus: FaceVerificationStatus;
  livenessStatus: FaceVerificationStatus;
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

export interface AttendanceCorrection {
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

export interface WorkSchedule {
  id: string;
  name: string;
  shiftStartIst: string; // HH:mm
  shiftEndIst: string; // HH:mm
  checkInWindowStartIst: string; // HH:mm
  checkInWindowEndIst: string; // HH:mm
  checkOutWindowStartIst: string; // HH:mm
  checkOutWindowEndIst: string; // HH:mm
  lateGraceMinutes: number;
  halfDayThresholdMinutes: number;
  overtimeStartsAfterMinutes: number;
  weeklyOffDays: number[]; // 0=Sun..6=Sat
}

export interface AttendancePolicy {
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

export interface BiometricConsentRecord {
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

export interface AttendanceAuditLog {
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

export interface BonusPolicy {
  id: string;
  name: string;
  perfectAttendanceBonus: number;
  maxLateDaysForBonus: number;
  overtimeHourlyRateMultiplier: number;
  latePenaltyPerIncident: number;
  absentDeductionPerDayFactor: number; // e.g., 1.0 = 1/workingDays
  halfDayDeductionFactor: number; // e.g., 0.5
  updatedAtIso: string;
}

export interface SalaryAdjustment {
  id: string;
  employeeId: string;
  monthKey: string; // YYYY-MM
  type: 'INCENTIVE' | 'PERFORMANCE_BONUS' | 'LAWFUL_DEDUCTION';
  amount: number;
  reason: string;
  createdByEmail: string;
  createdAtIso: string;
}

export interface PayrollRecord {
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

export interface AttendanceBusinessSettings {
  businessName: string;
  outletName: string;
  enforceSingleActivePc: boolean;
  superAdminAlertEmails: string[];
  publicScanBaseUrl?: string;
}

export interface AttendanceSystemStatus {
  ok: boolean;
  serverNowMs: number;
  serverNowIso: string;
  serverNowIst: string;
  dateKeyIst: string;
  whatsappConfigured: boolean;
  whatsappStatus: 'CONFIGURED' | 'NOT_CONFIGURED';
  whatsappTemplateMode: 'TEMPLATE' | 'TEXT' | 'NONE';
  faceProviderConfigured: boolean;
  faceProvider: FaceProviderId;
  faceProviderStatus: 'CONFIGURED' | 'NOT_CONFIGURED';
  activeDeviceCount: number;
  registeredDevice: AttendanceDevice | null;
  policy: AttendancePolicy;
  schedules: WorkSchedule[];
  businessSettings: AttendanceBusinessSettings;
  checkInWindowOpen: boolean;
  checkOutWindowOpen: boolean;
  currentRole: string;
  isOwner: boolean;
  environmentNote: string;
}

export interface AttendanceDashboardStats {
  dateKeyIst: string;
  totalActiveEmployees: number;
  checkedInToday: number;
  checkedOutToday: number;
  lateToday: number;
  absentToday: number;
  verificationFailures7d: number;
  manualAttendances7d: number;
  replayBlocks7d: number;
  activeDevices: number;
  pendingCorrections: number;
  recentFailures: AttendanceVerificationLog[];
  manualReports: AttendanceRecord[];
}
