export type AttendanceType = 'CHECK_IN' | 'CHECK_OUT';

export type AttendanceDeviceStatus = 'ACTIVE' | 'SUSPENDED' | 'REVOKED';

export type AttendanceVerificationMethod =
  | 'FACE_RECOGNITION'
  | 'ADMIN_MANUAL_OVERRIDE'
  | 'ALTERNATIVE_NON_BIOMETRIC'
  | 'LEGACY_WHATSAPP_VERIFIED_ATTENDANCE';

export type AttendanceRecordStatus =
  | 'CONFIRMED'
  | 'NEEDS_ADMIN_REVIEW'
  | 'MANUAL_REVIEW_APPROVED'
  | 'REJECTED'
  | 'ALTERNATIVE_VERIFICATION'
  | 'ADMIN_MANUAL_ATTENDANCE'
  | 'LEGACY_WHATSAPP_VERIFIED_ATTENDANCE';

export type AttendanceDayOutcome =
  | 'PRESENT'
  | 'LATE'
  | 'EARLY_DEPARTURE'
  | 'HALF_DAY'
  | 'ABSENT'
  | 'APPROVED_LEAVE';

export type LivenessStatus =
  | 'PASS'
  | 'FAIL'
  | 'UNCERTAIN'
  | 'NOT_APPLICABLE'
  | 'LEGACY';

export type EnrollmentPose = 'FRONT' | 'LEFT' | 'RIGHT' | 'UP' | 'CENTER_CLOSE';

export interface StoredFaceDescriptorSample {
  pose: EnrollmentPose;
  descriptor: number[];
  brightness: number;
  sharpness: number;
}

export interface AttendanceEmployee {
  id: string;
  staffId?: string; // Canonical alias for employeeCode (e.g., OMS-EMP-001)
  employeeCode: string; // Unique Staff ID, e.g., OMS-EMP-001
  linkedStaffId?: string;
  name: string;
  email?: string;
  department: string;
  designation: string;
  whatsappPhone?: string; // Optional contact only — never used for attendance auth
  role: string;
  outletName: string;
  scheduleId: string;
  baseMonthlySalary: number;
  active: boolean;
  status?: 'ACTIVE' | 'INACTIVE';
  // Face enrollment metadata & embedded 128-D descriptors (single source of truth in Firestore /staff)
  faceEnrolled: boolean;
  isFaceEnrolled?: boolean;
  enrolledSampleCount: number;
  enrolledCount?: number;
  faceDescriptors?: StoredFaceDescriptorSample[];
  centroid?: number[];
  enrollmentModel?: string;
  faceEnrolledAtIso?: string;
  faceProfileUpdatedAtIso?: string;
  // Privacy, consent & delegated admin unlock
  biometricConsentId?: string;
  biometricConsentGranted: boolean;
  consentGranted?: boolean;
  adminFaceAuthorized?: boolean;
  authorizedForAdminFace?: boolean;
  alternativeVerificationAllowed: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface FaceProfileSummary {
  staffId: string;
  employeeCode: string;
  sampleCount: number;
  modelName: string;
  modelLicense: string;
  descriptorLength: number;
  encryptedAtRest: boolean;
  enrolledAtIso: string;
  updatedAtIso: string;
  qualityStats: {
    avgBrightness: number;
    avgSharpness: number;
    minPairwiseDistance: number;
    maxPairwiseDistance: number;
  };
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
  tokenPrefix: string;
}

export interface AttendanceVerificationLog {
  id: string;
  employeeId?: string;
  employeeCode?: string;
  employeeName?: string;
  deviceId: string;
  step:
    | 'FACE_ENROLLED'
    | 'FACE_ENROLL_REJECTED'
    | 'BIOMETRICS_DELETED'
    | 'CONSENT_UPDATED'
    | 'FACE_RECOGNIZED_CHECK_IN'
    | 'FACE_RECOGNIZED_CHECK_OUT'
    | 'UNKNOWN_FACE_REJECTED'
    | 'AMBIGUOUS_MATCH_REVIEW'
    | 'LIVENESS_FAILED_REVIEW'
    | 'MULTI_FACE_REJECTED'
    | 'COOLDOWN_BLOCKED'
    | 'DUPLICATE_BLOCKED'
    | 'MANUAL_REVIEW_APPROVED'
    | 'MANUAL_REVIEW_REJECTED'
    | 'ADMIN_MANUAL_ATTENDANCE'
    | 'ALTERNATIVE_VERIFICATION'
    | 'OFFLINE_SYNC_CONFIRMED'
    | 'OFFLINE_SYNC_REJECTED'
    | 'LEGACY_IMPORT_PRESERVED';
  result: 'SUCCESS' | 'FAILED' | 'WARNING' | 'REVIEW';
  matchDistance?: number | null;
  confidencePct?: number | null;
  runnerUpDistance?: number | null;
  livenessStatus?: LivenessStatus;
  message: string;
  createdAtIso: string;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  department: string;
  designation: string;
  role: string;
  outletName: string;
  dateKeyIst: string; // YYYY-MM-DD in IST
  attendanceType: AttendanceType;
  status: AttendanceRecordStatus;
  verificationMethod: AttendanceVerificationMethod;
  dayOutcome?: AttendanceDayOutcome;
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
  reviewSnapshotDataUrl?: string; // Optional temporary snapshot for manual review / recent card only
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

export interface AttendanceReviewItem {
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

export interface AttendanceEvent {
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
  earlyDepartureGraceMinutes: number;
  halfDayThresholdMinutes: number;
  overtimeStartsAfterMinutes: number;
  weeklyOffDays: number[]; // 0=Sun..6=Sat
}

export interface FaceAttendancePolicy {
  matchDistanceThreshold: number; // Euclidean distance max for auto-confirm (default 0.48)
  reviewDistanceThreshold: number; // Max distance to queue for admin review (default 0.58)
  ambiguityMargin: number; // Min gap between best and 2nd-best match (default 0.06)
  minCosineSimilarity: number; // Min cosine similarity for auto-confirm (default 0.86)
  minEnrollmentSamples: number; // Default 5
  maxEnrollmentSamples: number; // Default 10
  duplicateSampleMaxCosine: number; // Reject near-duplicate frames above this (default 0.996)
  recognitionCooldownSeconds: number; // Cooldown per staff (default 60)
  minHoursBetweenCheckInAndOut: number; // Prevent accidental immediate check-out (default 0.02 = ~1 min in config, adjustable)
  requireLivenessBlinkOrMotion: boolean;
  challengeMode: 'AUTO_ON_UNCERTAIN' | 'ALWAYS' | 'PASSIVE_ONLY';
  livenessEarBlinkThreshold: number; // Default 0.22
  minSharpnessScore: number; // Blur threshold (default 14)
  minBrightness: number; // Default 45
  maxBrightness: number; // Default 230
  biometricRetentionDays: number; // Default 365
  requireBiometricConsent: boolean;
  allowAlternativeNonBiometric: boolean;
  allowAdminManualOutsideWindow: boolean;
  enforceStrictAttendanceWindows: boolean;
  enableOfflineQueue: boolean;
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

export interface AttendanceBusinessSettings {
  businessName: string;
  outletName: string;
  enforceSingleActivePc: boolean;
  superAdminAlertEmails: string[];
}

export interface AttendanceSystemStatus {
  ok: boolean;
  serverNowMs: number;
  serverNowIso: string;
  serverNowIst: string;
  dateKeyIst: string;
  modelName: string;
  modelLicense: string;
  modelWeightsPath: string;
  descriptorDimension: number;
  enrolledProfileCount: number;
  encryptionAtRestEnabled: boolean;
  persistenceMode: 'LOCAL_FILE_JSON' | 'FIRESTORE_TEMPLATE_READY';
  activeDeviceCount: number;
  registeredDevice: AttendanceDevice | null;
  policy: FaceAttendancePolicy;
  schedules: WorkSchedule[];
  businessSettings: AttendanceBusinessSettings;
  checkInWindowOpen: boolean;
  checkOutWindowOpen: boolean;
  pendingReviewCount: number;
  legacyRecordCount: number;
  currentRole: string;
  isOwner: boolean;
  environmentNote: string;
  adminSecurity?: AdminSecurityStatus;
}

export type SecurityIncidentType =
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

export interface AdminSecurityStatus {
  configured: boolean;
  adminFaceEnrolled: boolean;
  adminFaceSampleCount: number;
  adminFaceUpdatedAtIso?: string;
  requireBothPasswordAndFace: boolean;
  emergencyBypassEnabled?: boolean;
  emergencyBypassUpdatedAtIso?: string;
  emergencyBypassByEmail?: string;
  authorizedAdminFaceEmployeeIds?: string[];
  authorizedAdminFaceNames?: string[];
  unlocked: boolean;
  unlockExpiresAtMs?: number;
  unlockExpiresAtIst?: string;
  unlockedMode?: 'PASSWORD_AND_FACE' | 'PASSWORD_ONLY' | 'OWNER_EMERGENCY_BYPASS';
  failedAttemptsCount: number;
  lockoutUntilMs?: number;
  lockoutRemainingSeconds: number;
  unreadAlertCount: number;
  passwordUpdatedAtIso?: string;
}

export interface DelegatedAdminFaceStaff {
  id: string;
  employeeCode: string;
  name: string;
  department: string;
  designation: string;
  outletName: string;
  faceEnrolled: boolean;
  enrolledSampleCount: number;
  active: boolean;
  authorizedForAdminFace: boolean;
}

export interface SecurityIncident {
  id: string;
  incidentType: SecurityIncidentType;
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

export interface AttendanceDashboardStats {
  dateKeyIst: string;
  totalActiveEmployees: number;
  enrolledEmployees: number;
  checkedInToday: number;
  checkedOutToday: number;
  lateToday: number;
  earlyDeparturesToday: number;
  absentToday: number;
  pendingReviews: number;
  legacyRecordsTotal: number;
  verificationFailures7d: number;
  manualAttendances7d: number;
  activeDevices: number;
  recentLogs: AttendanceVerificationLog[];
  manualReports: AttendanceRecord[];
}

export interface LivenessTelemetry {
  blinksDetected: number;
  headMoved: boolean;
  yawDelta: number;
  pitchDelta: number;
  challengePrompt?: string;
  challengePassed: boolean;
  motionVariance: number;
  sharpness: number;
  brightness: number;
  glareRatio: number;
  frameCountAnalyzed: number;
  faceCount: number;
  replaySuspected: boolean;
  replayReason?: string;
}

export interface RecognizeResponse {
  ok: boolean;
  outcome:
    | 'CHECK_IN_CONFIRMED'
    | 'CHECK_OUT_CONFIRMED'
    | 'NEEDS_ADMIN_REVIEW'
    | 'UNKNOWN_FACE'
    | 'REJECTED_MULTI_FACE'
    | 'REJECTED_COOLDOWN'
    | 'REJECTED_DUPLICATE'
    | 'REJECTED_INACTIVE'
    | 'REJECTED_NO_PROFILES'
    | 'REJECTED_INVALID'
    | 'REJECTED_OUTSIDE_WINDOW';
  message: string;
  employee?: {
    id: string;
    employeeCode: string;
    name: string;
    department: string;
    designation: string;
  };
  matchDistance?: number | null;
  cosineSimilarity?: number | null;
  confidencePct?: number | null;
  runnerUpDistance?: number | null;
  livenessStatus?: LivenessStatus;
  attendanceType?: AttendanceType;
  record?: AttendanceRecord;
  reviewItem?: AttendanceReviewItem;
  cooldownRemainingSeconds?: number;
  error?: string;
}

export interface OfflinePendingItem {
  id: string;
  queuedAtIso: string;
  descriptor: number[];
  liveness: LivenessTelemetry;
  snapshotDataUrl?: string;
  requestedType?: AttendanceType;
  status: 'QUEUED' | 'SYNCING' | 'CONFIRMED' | 'REJECTED';
  resultMessage?: string;
}

export interface BonusPolicy {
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

export interface SalaryAdjustment {
  id: string;
  employeeId: string;
  monthKey: string;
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

export type PerformanceGrade = 'A+' | 'A' | 'B' | 'C' | 'D';

export interface StaffPerformanceRow {
  employeeId: string;
  employeeCode: string;
  name: string;
  department: string;
  designation: string;
  outletName: string;
  active: boolean;
  faceEnrolled: boolean;
  baseMonthlySalary: number;
  workingDaysInMonth: number;
  elapsedWorkingDays: number;
  presentDays: number;
  completedBothDays: number;
  onTimeDays: number;
  lateDays: number;
  totalLateMinutes: number;
  earlyDepartureDays: number;
  totalEarlyMinutes: number;
  halfDays: number;
  approvedLeaveDays: number;
  autoAbsentLeaveDays: number;
  overtimeMinutes: number;
  attendanceRatePct: number;
  punctualityRatePct: number;
  performanceScore: number;
  grade: PerformanceGrade;
  perDayRate: number;
  absentDeduction: number;
  halfDayDeduction: number;
  lateDeduction: number;
  overtimePay: number;
  attendanceBonus: number;
  extraIncentives: number;
  extraDeductions: number;
  grossEarnings: number;
  totalDeductions: number;
  netPay: number;
}

export interface PerformancePayrollReport {
  monthKey: string;
  workingDaysInMonth: number;
  elapsedWorkingDays: number;
  generatedAtIst: string;
  bonusPolicy: BonusPolicy;
  summary: {
    totalStaff: number;
    avgScore: number;
    totalBaseSalary: number;
    totalAutoLeaveDays: number;
    totalBonusAndOt: number;
    totalDeductions: number;
    totalNetPay: number;
    gradeCounts: Record<PerformanceGrade, number>;
  };
  rows: StaffPerformanceRow[];
}
