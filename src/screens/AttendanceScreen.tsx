import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Building2,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Laptop,
  Loader2,
  Lock,
  Mail,
  Pencil,
  Phone,
  RefreshCw,
  ScanFace,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  Star,
  Trash2,
  Unlock,
  UserCheck,
  UserPlus,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { AdminSecurityModal } from '../components/AdminSecurityModal';
import { AttendanceWebcamCapture } from '../components/AttendanceWebcamCapture';
import { EditStaffModal } from '../components/EditStaffModal';
import { FaceEnrollmentModal } from '../components/FaceEnrollmentModal';
import { CameraProvider, useCamera } from '../context/CameraContext';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import type { StaffMember } from '../types/oms';
import {
  attendanceFetch,
  clearAdminUnlockToken,
  clearLocalDevicePairing,
  downloadAttendanceExcel,
  getLocalDevicePairing,
  saveLocalDevicePairing,
} from '../utils/attendanceApi';
import {
  deleteFaceProfileFromCloud,
  extractFaceProfilesFromStaff,
  FACE_PROFILES_COLLECTION,
  loadAttendanceFromFirestore,
  saveStaffToCloud,
  STAFF_COLLECTION,
  subscribeAttendanceStaffRealtime,
} from '../utils/attendancePersistence';
import { downloadAttendanceCompletePdf } from '../utils/attendancePdf';
import {
  detectAndExtractFace,
  FACE_MODEL_LICENSE,
  FACE_MODEL_NAME,
  type FaceBox,
  loadFaceModels,
} from '../utils/faceEngine';
import type {
  AdminSecurityStatus,
  AttendanceAuditLog,
  AttendanceDashboardStats,
  AttendanceDevice,
  AttendanceEmployee,
  AttendanceRecord,
  AttendanceReviewItem,
  AttendanceSystemStatus,
  AttendanceType,
  AttendanceVerificationLog,
  BiometricConsentRecord,
  BonusPolicy,
  FaceAttendancePolicy,
  OfflinePendingItem,
  PerformanceGrade,
  PerformancePayrollReport,
  RecognizeResponse,
  SecurityIncident,
  WorkSchedule,
} from '../types/attendance';

type TabKey =
  | 'live'
  | 'staff'
  | 'review'
  | 'reports'
  | 'device'
  | 'settings'
  | 'audit';

const OFFLINE_QUEUE_KEY = 'oms_face_attendance_offline_queue_v1';

const CHALLENGE_OPTIONS = [
  { id: 'BLINK', label: 'Please blink once clearly' },
  { id: 'TURN_LEFT', label: 'Turn your head slightly left' },
  { id: 'TURN_RIGHT', label: 'Turn your head slightly right' },
] as const;

function readOfflineQueue(): OfflinePendingItem[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeOfflineQueue(items: OfflinePendingItem[]): void {
  try {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items.slice(0, 50)));
  } catch {
    // Ignore storage quota errors
  }
}

function AttendanceDashboardInner() {
  const {
    devices,
    selectedDeviceId,
    defaultDeviceId,
    isActive: cameraActive,
    status: cameraStatus,
    permissionState,
    switchCamera,
    setDefaultCamera,
    refreshDevices,
    ensureStream,
    stopStream,
    captureThumbnail,
  } = useCamera();
  const { isStoreOwner } = useAuth();
  const { outlets, staff: omsStaff, activeOutlet } = useOms();

  const [tab, setTab] = useState<TabKey>('live');
  const [loading, setLoading] = useState(true);
  const [securityChecked, setSecurityChecked] = useState(false);
  const [toast, setToast] = useState<{ tone: 'ok' | 'warn' | 'err'; text: string } | null>(null);

  const [statusData, setStatusData] = useState<AttendanceSystemStatus | null>(null);
  const [stats, setStats] = useState<AttendanceDashboardStats | null>(null);
  const [employees, setEmployees] = useState<AttendanceEmployee[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [reviewQueue, setReviewQueue] = useState<AttendanceReviewItem[]>([]);
  const [logs, setLogs] = useState<AttendanceVerificationLog[]>([]);
  const [auditLogs, setAuditLogs] = useState<AttendanceAuditLog[]>([]);
  const [consents, setConsents] = useState<BiometricConsentRecord[]>([]);
  const [pcDevices, setPcDevices] = useState<AttendanceDevice[]>([]);
  const [offlineQueue, setOfflineQueue] = useState<OfflinePendingItem[]>(() => readOfflineQueue());
  const offlineQueueRef = useRef<OfflinePendingItem[]>(offlineQueue);
  const [syncingOffline, setSyncingOffline] = useState(false);

  useEffect(() => {
    offlineQueueRef.current = offlineQueue;
  }, [offlineQueue]);

  // Local AI model state
  const [modelsReady, setModelsReady] = useState(false);
  const [modelStatusText, setModelStatusText] = useState('Initializing AI Face Engine…');

  // Live Attendance mode state
  const [attendanceModeOn, setAttendanceModeOn] = useState(true);
  const [cameraPowerSaver, setCameraPowerSaver] = useState(false);
  const [overlayBox, setOverlayBox] = useState<FaceBox | null>(null);
  const [overlayLandmarks, setOverlayLandmarks] = useState<Array<{ x: number; y: number }> | null>(null);
  const [liveFlashTick, setLiveFlashTick] = useState(0);
  const [refreshingCams, setRefreshingCams] = useState(false);
  const [overlayLabel, setOverlayLabel] = useState('');
  const [overlayTone, setOverlayTone] = useState<'ok' | 'warn' | 'error' | 'idle'>('idle');
  const [recognitionBanner, setRecognitionBanner] = useState<string>(
    'Stand in front of the Admin PC webcam for automatic Check-In / Check-Out.'
  );
  const [lastResult, setLastResult] = useState<{
    response: RecognizeResponse;
    snapshotDataUrl?: string;
    atTime: string;
  } | null>(null);
  const [challengePrompt, setChallengePrompt] = useState<string>('');
  const [liveBlinkCount, setLiveBlinkCount] = useState(0);
  const [liveMotionOk, setLiveMotionOk] = useState(false);
  const [submittingScan, setSubmittingScan] = useState(false);
  const [clockTick, setClockTick] = useState(() => Date.now());

  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const scanBusyRef = useRef(false);
  const lastScanMsRef = useRef(0);
  const lastCameraActivityRef = useRef<number>(Date.now());
  const prevTabRef = useRef<TabKey>(tab);
  const livenessRef = useRef<{
    earPrev: number;
    eyeClosed: boolean;
    blinks: number;
    yawMin: number;
    yawMax: number;
    pitchMin: number;
    pitchMax: number;
    frames: number;
    noseSamples: Array<{ x: number; y: number }>;
    challengeIdx: number;
    challengePassed: boolean;
    lastFaceSeenMs: number;
  }>({
    earPrev: 0.3,
    eyeClosed: false,
    blinks: 0,
    yawMin: 0,
    yawMax: 0,
    pitchMin: 0,
    pitchMax: 0,
    frames: 0,
    noseSamples: [],
    challengeIdx: 0,
    challengePassed: false,
    lastFaceSeenMs: 0,
  });

  // Modals & forms
  const [enrollTarget, setEnrollTarget] = useState<AttendanceEmployee | null>(null);
  const [enrollingAdminFace, setEnrollingAdminFace] = useState(false);
  const [editTarget, setEditTarget] = useState<AttendanceEmployee | null>(null);
  const [consentTarget, setConsentTarget] = useState<AttendanceEmployee | null>(null);
  const [autoEnrollAfterConsent, setAutoEnrollAfterConsent] = useState(false);
  const [deleteBioTarget, setDeleteBioTarget] = useState<AttendanceEmployee | null>(null);

  // Admin Security Gate & Intrusion Records
  const [adminSecurity, setAdminSecurity] = useState<AdminSecurityStatus | null>(null);
  const [securityIncidents, setSecurityIncidents] = useState<SecurityIncident[]>([]);
  const [securityModalOpen, setSecurityModalOpen] = useState(false);
  const [securityModalAction, setSecurityModalAction] = useState('Protected Admin Action');
  const [securityModalTarget, setSecurityModalTarget] = useState<string | undefined>(undefined);
  const pendingProtectedActionRef = useRef<(() => void) | null>(null);

  const [showAddStaff, setShowAddStaff] = useState(false);
  const [staffModalListTab, setStaffModalListTab] = useState<'store' | 'added'>('store');
  const [staffModalSearch, setStaffModalSearch] = useState('');
  const [staffDirSearch, setStaffDirSearch] = useState('');
  const [staffDirOutletFilter, setStaffDirOutletFilter] = useState('ALL');
  const [codeManuallyEdited, setCodeManuallyEdited] = useState(false);
  const [newStaff, setNewStaff] = useState({
    name: '',
    employeeCode: '',
    linkedStaffId: '',
    outletName: '',
    department: 'Parlour Operations',
    designation: 'Scoop Specialist',
    scheduleId: 'shift_morning',
    baseMonthlySalary: '',
    email: '',
    whatsappPhone: '',
    alternativeVerificationAllowed: false,
  });
  const [consentForm, setConsentForm] = useState({
    consentGranted: true,
    alternativeProcedureRequested: false,
    signedByName: '',
    notes: '',
  });

  // Review & manual override
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [manualForm, setManualForm] = useState({
    employeeId: '',
    attendanceType: 'CHECK_IN' as AttendanceType,
    alternativeNonBiometric: false,
    reason: '',
  });
  const [manualBusy, setManualBusy] = useState(false);

  // Device pairing
  const [newDeviceLabel, setNewDeviceLabel] = useState('Main Counter Admin PC');
  const [localPairing, setLocalPairing] = useState(() => getLocalDevicePairing());

  // Report date filter & automated payroll/performance
  const [reportFrom, setReportFrom] = useState('');
  const [reportTo, setReportTo] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [payrollMonth, setPayrollMonth] = useState(() =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()).slice(0, 7)
  );
  const [payrollReport, setPayrollReport] = useState<PerformancePayrollReport | null>(null);
  const [bonusDraft, setBonusDraft] = useState<BonusPolicy | null>(null);
  const [savingBonus, setSavingBonus] = useState(false);
  const [showBonusRules, setShowBonusRules] = useState(false);
  const [todayFilter, setTodayFilter] = useState<'ALL' | 'COMPLETED' | 'CHECKED_IN' | 'ABSENT'>('ALL');

  // Editable policy & schedule drafts
  const [policyDraft, setPolicyDraft] = useState<FaceAttendancePolicy | null>(null);
  const [savingPolicy, setSavingPolicy] = useState(false);

  const notify = useCallback((tone: 'ok' | 'warn' | 'err', text: string) => {
    setToast({ tone, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  // Live IST clock tick
  useEffect(() => {
    const t = setInterval(() => setClockTick(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const serverClockDisplay = useMemo(() => {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(new Date(clockTick));
  }, [clockTick]);

  const clearSensitiveData = useCallback(() => {
    setStatusData(null);
    setStats(null);
    setEmployees([]);
    setRecords([]);
    setReviewQueue([]);
    setLogs([]);
    setAuditLogs([]);
    setConsents([]);
    setPcDevices([]);
    setSecurityIncidents([]);
    setPayrollReport(null);
    setBonusDraft(null);
    setPolicyDraft(null);
    setLastResult(null);
    setOverlayBox(null);
    setOverlayLandmarks(null);
    setEnrollTarget(null);
    setEditTarget(null);
    setConsentTarget(null);
    setDeleteBioTarget(null);
    setShowAddStaff(false);
    setSecurityModalOpen(false);
    stopStream();
  }, [stopStream]);

  const handleServerLocked = useCallback(() => {
    clearAdminUnlockToken();
    setAdminSecurity((prev) =>
      prev ? { ...prev, configured: true, unlocked: false } : prev
    );
    clearSensitiveData();
  }, [clearSensitiveData]);

  const warnedCloudPathsRef = useRef<Set<string>>(new Set());
  const lastHydrateSigRef = useRef<string>('');

  const reportCloudPathError = useCallback(
    (path: string, code: string, message: string, fallbackNote = 'Please verify connection and Firestore rules.') => {
      const key = `${path}:${code}`;
      if (warnedCloudPathsRef.current.has(key)) return;
      warnedCloudPathsRef.current.add(key);
      notify('err', `Firestore error on ${path} (${code}): ${message} ${fallbackNote}`);
    },
    [notify]
  );

  const buildHydrateSignature = useCallback((rows: AttendanceEmployee[]) => {
    return rows
      .map(
        (e) =>
          `${e.id}:${e.employeeCode}:${e.active ? 1 : 0}:${e.isFaceEnrolled || e.faceEnrolled ? 1 : 0}:${e.enrolledCount ?? e.enrolledSampleCount ?? 0}:${e.consentGranted ?? e.biometricConsentGranted ? 1 : 0}:${e.adminFaceAuthorized || e.authorizedForAdminFace ? 1 : 0}:${e.updatedAtIso || ''}`
      )
      .join('|');
  }, []);

  const syncServerFromFirestore = useCallback(
    async (rows: AttendanceEmployee[], force = false) => {
      const sig = buildHydrateSignature(rows);
      if (!force && sig === lastHydrateSigRef.current) return;
      lastHydrateSigRef.current = sig;
      const profiles = extractFaceProfilesFromStaff(rows);
      const authorizedIds = rows
        .filter((e) => e.active && (e.adminFaceAuthorized || e.authorizedForAdminFace))
        .map((e) => e.id);
      await attendanceFetch('/hydrate', {
        method: 'POST',
        body: {
          employees: rows,
          faceProfiles: Object.values(profiles),
          authorizedAdminFaceEmployeeIds: authorizedIds,
          replaceEmployees: true,
        },
      }).catch(() => {
        // Non-fatal; Firestore remains canonical single source of truth
      });
    },
    [buildHydrateSignature]
  );

  const loadAll = useCallback(async () => {
    try {
      const [stRes, dashRes, revRes, devRes, cloudRes] = await Promise.all([
        attendanceFetch<AttendanceSystemStatus>('/status'),
        attendanceFetch<{ ok: boolean; stats: AttendanceDashboardStats }>('/dashboard'),
        attendanceFetch<{ ok: boolean; items: AttendanceReviewItem[] }>('/review-queue'),
        attendanceFetch<{ ok: boolean; devices: AttendanceDevice[] }>('/devices'),
        loadAttendanceFromFirestore(),
      ]);

      if ([stRes, dashRes, revRes, devRes].some((r) => r.status === 423)) {
        handleServerLocked();
        return;
      }

      if (cloudRes.staffError) {
        reportCloudPathError(cloudRes.staffError.path, cloudRes.staffError.code, cloudRes.staffError.message);
      } else {
        // Firestore /staff is the single canonical source of truth (already deduplicated)
        setEmployees(cloudRes.employees);
        await syncServerFromFirestore(cloudRes.employees, true);
      }
      if (cloudRes.faceError) {
        reportCloudPathError(cloudRes.faceError.path, cloudRes.faceError.code, cloudRes.faceError.message);
      }

      if (stRes.ok && stRes.data.ok) {
        setStatusData(stRes.data);
        setPolicyDraft((prev) => prev ?? stRes.data.policy);
        if (stRes.data.adminSecurity) {
          setAdminSecurity(stRes.data.adminSecurity);
        }
      }
      if (dashRes.ok && dashRes.data.ok) setStats(dashRes.data.stats);
      if (revRes.ok && revRes.data.ok) setReviewQueue(revRes.data.items);
      if (devRes.ok && devRes.data.ok) setPcDevices(devRes.data.devices);
    } catch {
      notify('err', 'Could not reach attendance server. Firestore staff data remains live.');
    } finally {
      setLoading(false);
    }
  }, [notify, handleServerLocked, reportCloudPathError, syncServerFromFirestore]);

  const loadReports = useCallback(async () => {
    const qs = new URLSearchParams();
    if (reportFrom) qs.set('from', reportFrom);
    if (reportTo) qs.set('to', reportTo);
    const res = await attendanceFetch<{ ok: boolean; records: AttendanceRecord[] }>(
      `/records?${qs.toString()}`
    );
    if (res.status === 423) {
      handleServerLocked();
      return;
    }
    if (res.ok && res.data.ok) setRecords(res.data.records);
  }, [reportFrom, reportTo, handleServerLocked]);

  const loadPayroll = useCallback(
    async (monthOverride?: string): Promise<PerformancePayrollReport | null> => {
      const m = monthOverride || payrollMonth;
      const res = await attendanceFetch<{
        ok: boolean;
        report?: PerformancePayrollReport;
        error?: string;
      }>(`/performance-payroll?month=${encodeURIComponent(m)}`);
      if (res.status === 423) {
        handleServerLocked();
        return null;
      }
      if (res.ok && res.data.ok && res.data.report) {
        setPayrollReport(res.data.report);
        setBonusDraft(res.data.report.bonusPolicy);
        return res.data.report;
      }
      return null;
    },
    [payrollMonth, handleServerLocked]
  );

  const loadAudit = useCallback(async () => {
    const [aRes, lRes, cRes, sRes] = await Promise.all([
      attendanceFetch<{ ok: boolean; auditLogs: AttendanceAuditLog[] }>('/audit'),
      attendanceFetch<{ ok: boolean; logs: AttendanceVerificationLog[] }>('/verification-logs'),
      attendanceFetch<{ ok: boolean; consents: BiometricConsentRecord[] }>('/consents'),
      attendanceFetch<{ ok: boolean; incidents: SecurityIncident[] }>('/security-incidents'),
    ]);
    if ([aRes, lRes, cRes, sRes].some((r) => r.status === 423)) {
      handleServerLocked();
      return;
    }
    if (aRes.ok && aRes.data.ok) setAuditLogs(aRes.data.auditLogs);
    if (lRes.ok && lRes.data.ok) setLogs(lRes.data.logs);
    if (cRes.ok && cRes.data.ok) setConsents(cRes.data.consents);
    if (sRes.ok && sRes.data.ok) setSecurityIncidents(sRes.data.incidents);
  }, [handleServerLocked]);

  const runWithAdminLock = useCallback(
    (actionLabel: string, targetEntity: string | undefined, fn: () => void) => {
      // If Admin Security is configured and currently locked -> prompt Password + Admin Face!
      if (adminSecurity?.configured && !adminSecurity.unlocked) {
        pendingProtectedActionRef.current = fn;
        setSecurityModalAction(actionLabel);
        setSecurityModalTarget(targetEntity);
        setSecurityModalOpen(true);
        return;
      }
      fn();
    },
    [adminSecurity]
  );

  const unlockRemainingLabel = useMemo(() => {
    if (!adminSecurity?.unlocked || !adminSecurity.unlockExpiresAtMs) return '';
    const rem = Math.max(0, Math.floor((adminSecurity.unlockExpiresAtMs - clockTick) / 1000));
    if (rem <= 0) return 'Expiring';
    const m = Math.floor(rem / 60);
    const s = rem % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }, [adminSecurity, clockTick]);

  const handleAcknowledgeSecurityAlerts = async () => {
    const res = await attendanceFetch<{ ok: boolean; status?: AdminSecurityStatus }>(
      '/security-incidents/acknowledge',
      { method: 'POST' }
    );
    if (res.ok && res.data.status) {
      setAdminSecurity(res.data.status);
      setSecurityIncidents((prev) => prev.map((i) => ({ ...i, reviewed: true })));
      notify('ok', 'All security alerts marked as reviewed (logs preserved).');
    }
  };

  const isPageLocked = Boolean(adminSecurity?.configured && !adminSecurity.unlocked);
  const didInitSecurityRef = useRef(false);

  // Check Admin Security Lock status FIRST before calling any protected endpoints
  useEffect(() => {
    if (didInitSecurityRef.current) return;
    didInitSecurityRef.current = true;
    void (async () => {
      try {
        const secRes = await attendanceFetch<{ ok: boolean; status?: AdminSecurityStatus }>(
          '/admin-security/status'
        );
        if (secRes.ok && secRes.data.status) {
          setAdminSecurity(secRes.data.status);
          if (secRes.data.status.configured && !secRes.data.status.unlocked) {
            clearAdminUnlockToken();
            clearSensitiveData();
            setSecurityChecked(true);
            setLoading(false);
            return;
          }
        }
      } catch {
        // Proceed cleanly to show offline/error feedback if server unreachable
      }
      setSecurityChecked(true);
      await Promise.all([loadAll(), loadReports()]);
    })();
  }, [clearSensitiveData, loadAll, loadReports]);

  // Auto-lock immediately if the 15-minute server unlock token expires
  useEffect(() => {
    if (
      adminSecurity?.configured &&
      adminSecurity.unlocked &&
      adminSecurity.unlockExpiresAtMs &&
      clockTick >= adminSecurity.unlockExpiresAtMs
    ) {
      handleServerLocked();
      notify('warn', 'Admin unlock session expired. Please verify Password & Face again.');
    }
  }, [adminSecurity, clockTick, handleServerLocked, notify]);

  useEffect(() => {
    if (!securityChecked || isPageLocked) return;
    if (tab === 'reports') {
      void loadReports();
      void loadPayroll();
    }
    if (tab === 'audit') void loadAudit();
  }, [securityChecked, isPageLocked, tab, loadReports, loadPayroll, loadAudit]);

  // Live real-time Firestore /staff listener (single source of truth shared between AI Studio & Vercel)
  useEffect(() => {
    if (!securityChecked || isPageLocked) return;
    const unsub = subscribeAttendanceStaffRealtime(
      (cloudRows) => {
        setEmployees(cloudRows);
        void syncServerFromFirestore(cloudRows);
      },
      (errInfo) => {
        reportCloudPathError(errInfo.path, errInfo.code, errInfo.message);
      }
    );
    return () => unsub();
  }, [securityChecked, isPageLocked, reportCloudPathError, syncServerFromFirestore]);

  // Load local @vladmandic/face-api weights only once unlocked
  useEffect(() => {
    if (!securityChecked || isPageLocked) return;
    let cancelled = false;
    loadFaceModels((msg) => {
      if (!cancelled) setModelStatusText(msg);
    })
      .then(() => {
        if (!cancelled) {
          setModelsReady(true);
          setModelStatusText('AI Engine Ready · 128-D MIT');
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setModelStatusText('Model Load Error');
          notify('err', err instanceof Error ? err.message : 'Failed to load local face models.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [securityChecked, isPageLocked, notify]);

  const handleVideoReady = useCallback((el: HTMLVideoElement | null) => {
    liveVideoRef.current = el;
  }, []);

  const resetLivenessBuffer = useCallback(() => {
    const nextChallenge = Math.floor(Math.random() * CHALLENGE_OPTIONS.length);
    livenessRef.current = {
      earPrev: 0.3,
      eyeClosed: false,
      blinks: 0,
      yawMin: 0,
      yawMax: 0,
      pitchMin: 0,
      pitchMax: 0,
      frames: 0,
      noseSamples: [],
      challengeIdx: nextChallenge,
      challengePassed: false,
      lastFaceSeenMs: Date.now(),
    };
    setLiveBlinkCount(0);
    setLiveMotionOk(false);
    setChallengePrompt('');
  }, []);

  // Continuous automatic face detection + liveness + server-side recognition loop
  useEffect(() => {
    if (
      !securityChecked ||
      isPageLocked ||
      tab !== 'live' ||
      !attendanceModeOn ||
      !modelsReady ||
      !cameraActive ||
      enrollTarget
    ) {
      return;
    }

    let cancelled = false;
    const earThreshold = statusData?.policy.livenessEarBlinkThreshold ?? 0.22;

    const tick = async () => {
      if (cancelled || scanBusyRef.current) return;
      const video = liveVideoRef.current;
      if (!video || video.readyState < 2) return;

      scanBusyRef.current = true;
      try {
        const detection = await detectAndExtractFace(video, {
          useAccurateDetector: false,
          extractDescriptor: true,
        });

        if (cancelled) return;

        if (!detection) {
          setOverlayBox(null);
          setOverlayLandmarks(null);
          setOverlayLabel('');
          setOverlayTone('idle');
          if (Date.now() - livenessRef.current.lastFaceSeenMs > 2500) {
            resetLivenessBuffer();
            setRecognitionBanner('No face detected. Step in front of the webcam for automatic attendance.');
          }
          return;
        }

        if ('multipleFaces' in detection) {
          lastCameraActivityRef.current = Date.now();
          setOverlayBox(null);
          setOverlayLandmarks(null);
          setOverlayLabel(`${detection.faceCount} faces`);
          setOverlayTone('error');
          setRecognitionBanner(
            `Multiple faces detected (${detection.faceCount}). Attendance requires only ONE person at a time.`
          );
          return;
        }

        const lv = livenessRef.current;
        const nowMs = Date.now();
        lv.lastFaceSeenMs = nowMs;
        lastCameraActivityRef.current = nowMs;
        lv.frames += 1;
        setOverlayBox(detection.bbox);
        setOverlayLandmarks(detection.landmarks);

        // Lighting feedback
        if (detection.quality.brightness < (statusData?.policy.minBrightness ?? 40)) {
          setOverlayTone('warn');
          setOverlayLabel('Low light');
          setRecognitionBanner('Poor lighting detected. Move to brighter light for accurate recognition.');
          return;
        }

        // Sharpness feedback
        if (detection.quality.sharpness < (statusData?.policy.minSharpnessScore ?? 12)) {
          setOverlayTone('warn');
          setOverlayLabel('Blurry');
          setRecognitionBanner('Hold still briefly so the webcam gets a clear frame.');
          return;
        }

        // Update real 68-landmark EAR blink detection
        const ear = detection.earAvg;
        if (ear < earThreshold) {
          lv.eyeClosed = true;
        } else if (lv.eyeClosed && ear >= earThreshold + 0.03) {
          lv.eyeClosed = false;
          lv.blinks += 1;
          setLiveBlinkCount(lv.blinks);
        }
        lv.earPrev = ear;

        // Track head yaw/pitch range
        if (lv.frames === 1) {
          lv.yawMin = lv.yawMax = detection.poseEstimate.yawRatio;
          lv.pitchMin = lv.pitchMax = detection.poseEstimate.pitchRatio;
        } else {
          lv.yawMin = Math.min(lv.yawMin, detection.poseEstimate.yawRatio);
          lv.yawMax = Math.max(lv.yawMax, detection.poseEstimate.yawRatio);
          lv.pitchMin = Math.min(lv.pitchMin, detection.poseEstimate.pitchRatio);
          lv.pitchMax = Math.max(lv.pitchMax, detection.poseEstimate.pitchRatio);
        }
        lv.noseSamples.push(detection.noseTipNormalized);
        if (lv.noseSamples.length > 16) lv.noseSamples.shift();

        const yawDelta = lv.yawMax - lv.yawMin;
        const pitchDelta = lv.pitchMax - lv.pitchMin;
        const headMoved = yawDelta >= 0.09 || pitchDelta >= 0.07;
        setLiveMotionOk(headMoved);

        // Compute normalized nose motion variance for static-photo replay heuristic
        let motionVariance = 0;
        if (lv.noseSamples.length >= 2) {
          const avgX = lv.noseSamples.reduce((s, p) => s + p.x, 0) / lv.noseSamples.length;
          const avgY = lv.noseSamples.reduce((s, p) => s + p.y, 0) / lv.noseSamples.length;
          motionVariance =
            lv.noseSamples.reduce((s, p) => s + (p.x - avgX) ** 2 + (p.y - avgY) ** 2, 0) /
            lv.noseSamples.length;
        }

        // Check active challenge prompt if needed
        const ch = CHALLENGE_OPTIONS[lv.challengeIdx];
        if (
          (ch.id === 'BLINK' && lv.blinks > 0) ||
          (ch.id === 'TURN_LEFT' && lv.yawMax >= 0.09) ||
          (ch.id === 'TURN_RIGHT' && lv.yawMin <= -0.09)
        ) {
          lv.challengePassed = true;
        }

        const requireLiveness = statusData?.policy.requireLivenessBlinkOrMotion ?? true;
        const livenessReady = !requireLiveness || lv.blinks > 0 || headMoved || lv.challengePassed;

        if (!livenessReady && lv.frames >= 2) {
          setOverlayTone('warn');
          setOverlayLabel('Liveness check');
          setChallengePrompt(ch.label);
          setRecognitionBanner(`Face detected — ${ch.label} to verify live presence.`);
          return;
        }

        // Throttle server recognition requests so PC isn't flooded
        if (Date.now() - lastScanMsRef.current < 3200) {
          return;
        }
        lastScanMsRef.current = Date.now();
        setChallengePrompt('');
        setOverlayTone('idle');
        setOverlayLabel('Verifying…');
        setSubmittingScan(true);

        const snapshotDataUrl = captureThumbnail(video, 240, 0.72);
        const livenessPayload = {
          blinksDetected: lv.blinks,
          headMoved,
          yawDelta: Number(yawDelta.toFixed(4)),
          pitchDelta: Number(pitchDelta.toFixed(4)),
          challengePrompt: ch.label,
          challengePassed: lv.challengePassed,
          motionVariance: Number(motionVariance.toFixed(6)),
          sharpness: detection.quality.sharpness,
          brightness: detection.quality.brightness,
          glareRatio: detection.quality.glareRatio,
          frameCountAnalyzed: lv.frames,
          faceCount: detection.faceCount,
          replaySuspected: detection.quality.glareRatio > 0.22,
          replayReason:
            detection.quality.glareRatio > 0.22
              ? 'Strong bright screen glare detected over face.'
              : undefined,
        };

        try {
          const res = await attendanceFetch<RecognizeResponse>('/recognize', {
            method: 'POST',
            body: {
              descriptor: detection.descriptor,
              liveness: livenessPayload,
              snapshotDataUrl,
            },
          });

          const atTime = new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' });
          lastCameraActivityRef.current = Date.now();
          setLastResult({ response: res.data, snapshotDataUrl, atTime });

          if (res.data.ok) {
            setLiveFlashTick((t) => t + 1);
            setOverlayTone('ok');
            setOverlayLabel(res.data.employee?.name || 'Verified');
            setRecognitionBanner(res.data.message);
            notify('ok', res.data.message);
            resetLivenessBuffer();
            void loadAll();
            void loadReports();
          } else if (res.data.outcome === 'NEEDS_ADMIN_REVIEW') {
            setOverlayTone('warn');
            setOverlayLabel('Needs Review');
            setRecognitionBanner(res.data.message);
            notify('warn', res.data.message);
            resetLivenessBuffer();
            void loadAll();
          } else if (res.data.outcome === 'REJECTED_COOLDOWN') {
            setOverlayTone('ok');
            setOverlayLabel('Already Scanned');
            setRecognitionBanner(res.data.message);
          } else if (res.data.outcome === 'UNKNOWN_FACE') {
            setOverlayTone('error');
            setOverlayLabel('Unknown Face');
            setRecognitionBanner(res.data.message);
            resetLivenessBuffer();
          } else {
            setOverlayTone('warn');
            setOverlayLabel('Hold');
            setRecognitionBanner(res.data.message || res.data.error || 'Verification did not pass.');
          }
        } catch {
          // Internet interruption fallback -> queue safely if enabled
          if (statusData?.policy.enableOfflineQueue) {
            const qItem: OfflinePendingItem = {
              id: `off_${Date.now().toString(36)}`,
              queuedAtIso: new Date().toISOString(),
              descriptor: detection.descriptor,
              liveness: livenessPayload,
              snapshotDataUrl,
              status: 'QUEUED',
              resultMessage: 'Pending server sync',
            };
            const nextQ = [qItem, ...offlineQueueRef.current];
            offlineQueueRef.current = nextQ;
            setOfflineQueue(nextQ);
            writeOfflineQueue(nextQ);
            setRecognitionBanner('Internet offline — scan queued locally as UNCONFIRMED until synced.');
            notify('warn', 'Connection interrupted. Scan queued for verification once online.');
            resetLivenessBuffer();
          } else {
            setRecognitionBanner('Network error contacting verification server. Retry when online.');
          }
        } finally {
          setSubmittingScan(false);
        }
      } catch {
        // Ignore single transient inference error
      } finally {
        scanBusyRef.current = false;
      }
    };

    const interval = setInterval(() => {
      void tick();
    }, 650);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [
    securityChecked,
    isPageLocked,
    tab,
    attendanceModeOn,
    modelsReady,
    cameraActive,
    enrollTarget,
    statusData,
    captureThumbnail,
    notify,
    loadAll,
    loadReports,
    resetLivenessBuffer,
  ]);

  const handlePauseCamera = useCallback(() => {
    stopStream();
    setCameraPowerSaver(true);
    setOverlayBox(null);
    setOverlayLandmarks(null);
    setOverlayLabel('');
    setOverlayTone('idle');
    setChallengePrompt('');
  }, [stopStream]);

  const handleResumeCamera = useCallback(() => {
    lastCameraActivityRef.current = Date.now();
    setCameraPowerSaver(false);
    setAttendanceModeOn(true);
    void ensureStream();
  }, [ensureStream]);

  // Reset inactivity timer whenever the live camera starts up or detects activity
  useEffect(() => {
    if (cameraActive && tab === 'live' && !cameraPowerSaver) {
      lastCameraActivityRef.current = Date.now();
    }
  }, [cameraActive, tab, cameraPowerSaver]);

  // 60-second inactivity auto-off power saver when no face/attendance occurs
  useEffect(() => {
    if (tab !== 'live' || !cameraActive || cameraPowerSaver || enrollTarget) {
      return;
    }
    const timer = window.setInterval(() => {
      if (Date.now() - lastCameraActivityRef.current >= 60_000) {
        handlePauseCamera();
        setRecognitionBanner(
          'Camera paused automatically after 60s of inactivity to save battery & privacy.'
        );
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [tab, cameraActive, cameraPowerSaver, enrollTarget, handlePauseCamera]);

  // Immediately stop camera when app/browser tab is hidden or minimized
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handlePauseCamera();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [handlePauseCamera]);

  // Immediately stop camera when leaving the Live Attendance tab
  useEffect(() => {
    if (prevTabRef.current === 'live' && tab !== 'live') {
      handlePauseCamera();
    }
    prevTabRef.current = tab;
  }, [tab, handlePauseCamera]);

  // Ensure camera tracks always stop immediately when AttendanceScreen unmounts
  useEffect(() => {
    return () => {
      stopStream();
    };
  }, [stopStream]);

  const handleSyncOffline = async () => {
    const pending = offlineQueue.filter((i) => i.status === 'QUEUED');
    if (!pending.length) return;
    setSyncingOffline(true);
    try {
      const res = await attendanceFetch<{
        ok: boolean;
        results?: Array<{ id: string; status: 'CONFIRMED' | 'REVIEW' | 'REJECTED'; message: string }>;
      }>('/sync-offline', { method: 'POST', body: { items: pending } });
      if (res.ok && res.data.ok && res.data.results) {
        const resultMap = new Map(res.data.results.map((r) => [r.id, r]));
        const updated = offlineQueue.map((item) => {
          const matched = resultMap.get(item.id);
          if (!matched) return item;
          return {
            ...item,
            status: (matched.status === 'CONFIRMED' ? 'CONFIRMED' : 'REJECTED') as
              | 'CONFIRMED'
              | 'REJECTED',
            resultMessage: matched.message,
          };
        });
        setOfflineQueue(updated);
        writeOfflineQueue(updated);
        notify('ok', `Synced ${res.data.results.length} queued scan(s).`);
        void loadAll();
        void loadReports();
      }
    } catch {
      notify('err', 'Still unable to reach server for offline sync.');
    } finally {
      setSyncingOffline(false);
    }
  };

  const DEPARTMENT_PRESETS = [
    'Parlour Operations',
    'Kitchen',
    'POS Counter',
    'Delivery',
    'Catering & Events',
    'Management',
  ];

  const DESIGNATION_PRESETS = [
    'Scoop Specialist',
    'Store Owner',
    'Outlet Manager',
    'Kitchen Lead',
    'POS Cashier',
    'Waffle & Sundae Chef',
    'Delivery Rider',
    'Catering Coordinator',
  ];

  const inferDepartmentFromRole = (role: string): string => {
    const r = role.toLowerCase();
    if (r.includes('kitchen') || r.includes('chef') || r.includes('cook')) return 'Kitchen';
    if (r.includes('cashier') || r.includes('pos') || r.includes('billing')) return 'POS Counter';
    if (r.includes('owner') || r.includes('manager') || r.includes('admin')) return 'Management';
    if (r.includes('deliver') || r.includes('rider')) return 'Delivery';
    if (r.includes('cater') || r.includes('event')) return 'Catering & Events';
    return 'Parlour Operations';
  };

  const generateUniqueStaffId = useCallback(
    (outletName?: string): string => {
      const matchedOutlet = outlets.find(
        (o) => o.name.toLowerCase() === String(outletName || '').toLowerCase()
      );
      const codePart = (matchedOutlet?.code || '')
        .replace(/[^a-zA-Z0-9]/g, '')
        .toUpperCase()
        .slice(0, 4);
      const prefix = codePart ? `OMS-${codePart}` : 'OMS-EMP';
      const used = new Set(employees.map((e) => e.employeeCode.trim().toUpperCase()));
      let seq = 1;
      while (seq < 10000) {
        const candidate = `${prefix}-${String(seq).padStart(3, '0')}`;
        if (!used.has(candidate)) return candidate;
        seq++;
      }
      return `${prefix}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
    },
    [employees, outlets]
  );

  const openAddStaffModal = useCallback(
    (prefillTab: 'store' | 'added' = 'store') => {
      const defaultOutlet =
        activeOutlet?.name ||
        outlets[0]?.name ||
        statusData?.businessSettings.outletName ||
        'Renukoot Flagship (Hindalco Mall)';
      const defaultShift = statusData?.schedules[0]?.id || 'shift_morning';
      setCodeManuallyEdited(false);
      setStaffModalSearch('');
      setStaffModalListTab(prefillTab);
      setNewStaff({
        name: '',
        employeeCode: generateUniqueStaffId(defaultOutlet),
        linkedStaffId: '',
        outletName: defaultOutlet,
        department: 'Parlour Operations',
        designation: 'Scoop Specialist',
        scheduleId: defaultShift,
        baseMonthlySalary: '',
        email: '',
        whatsappPhone: '',
        alternativeVerificationAllowed: false,
      });
      setShowAddStaff(true);
    },
    [activeOutlet, outlets, statusData, generateUniqueStaffId]
  );

  const isStoreStaffAdded = useCallback(
    (member: StaffMember): AttendanceEmployee | undefined => {
      return employees.find(
        (e) =>
          (e.linkedStaffId && e.linkedStaffId === member.id) ||
          (member.email && e.email && e.email.toLowerCase() === member.email.toLowerCase()) ||
          e.name.trim().toLowerCase() === member.name.trim().toLowerCase()
      );
    },
    [employees]
  );

  const handleSelectExistingStaff = (member: StaffMember) => {
    const resolvedOutlet =
      outlets.find((o) => o.name.toLowerCase() === member.outletName.toLowerCase())?.name ||
      member.outletName ||
      activeOutlet?.name ||
      outlets[0]?.name ||
      '';
    setCodeManuallyEdited(false);
    setNewStaff((prev) => ({
      ...prev,
      name: member.name,
      linkedStaffId: member.id,
      email: member.email || '',
      whatsappPhone: member.phone || '',
      outletName: resolvedOutlet,
      designation: member.role || prev.designation,
      department: inferDepartmentFromRole(member.role || ''),
      employeeCode: generateUniqueStaffId(resolvedOutlet),
    }));
  };

  const duplicateIdMatch = useMemo(() => {
    const code = newStaff.employeeCode.trim().toUpperCase();
    if (!code) return null;
    return employees.find((e) => e.employeeCode.trim().toUpperCase() === code) || null;
  }, [employees, newStaff.employeeCode]);

  const unlinkedStoreStaffCount = useMemo(() => {
    return omsStaff.filter((m) => m.active && !isStoreStaffAdded(m)).length;
  }, [omsStaff, isStoreStaffAdded]);

  const filteredDirectoryEmployees = useMemo(() => {
    const q = staffDirSearch.trim().toLowerCase();
    return employees.filter((e) => {
      if (staffDirOutletFilter !== 'ALL' && e.outletName !== staffDirOutletFilter) return false;
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        e.employeeCode.toLowerCase().includes(q) ||
        e.department.toLowerCase().includes(q) ||
        e.designation.toLowerCase().includes(q) ||
        e.outletName.toLowerCase().includes(q)
      );
    });
  }, [employees, staffDirSearch, staffDirOutletFilter]);

  const activeEmployeesList = useMemo(
    () => employees.filter((e) => e.active),
    [employees]
  );

  const enrolledActiveCount = useMemo(
    () => activeEmployeesList.filter((e) => Boolean(e.isFaceEnrolled || e.faceEnrolled)).length,
    [activeEmployeesList]
  );

  const handleCreateStaff = async () => {
    if (!newStaff.name.trim()) {
      notify('err', 'Please enter the staff member’s full name.');
      return;
    }
    if (duplicateIdMatch) {
      notify('err', `Staff ID "${newStaff.employeeCode}" is already used by ${duplicateIdMatch.name}. Click Auto to generate a unique ID.`);
      return;
    }
    const finalOutlet =
      newStaff.outletName ||
      activeOutlet?.name ||
      outlets[0]?.name ||
      statusData?.businessSettings.outletName ||
      'Main Outlet';
    const finalCode = newStaff.employeeCode.trim() || generateUniqueStaffId(finalOutlet);
    const nowIso = new Date().toISOString();
    const res = await attendanceFetch<{ ok: boolean; employee?: AttendanceEmployee; error?: string }>(
      '/staff',
      {
        method: 'POST',
        body: {
          ...newStaff,
          employeeCode: finalCode.toUpperCase(),
          outletName: finalOutlet,
          linkedStaffId: newStaff.linkedStaffId || undefined,
          baseMonthlySalary: Number(newStaff.baseMonthlySalary || 0),
        },
      }
    ).catch((err) => ({
      ok: false,
      status: 0,
      data: {
        ok: false,
        employee: undefined as AttendanceEmployee | undefined,
        error: err instanceof Error ? err.message : 'Network error.',
      },
    }));
    if (!res.ok && (res.status === 400 || res.status === 409 || res.status === 403)) {
      notify('err', res.data.error || 'Failed to add staff member.');
      return;
    }

    const createdEmp: AttendanceEmployee = res.ok && res.data.employee
      ? {
          ...res.data.employee,
          staffId: res.data.employee.employeeCode.toUpperCase(),
          status: res.data.employee.active ? 'ACTIVE' : 'INACTIVE',
          isFaceEnrolled: Boolean(res.data.employee.faceEnrolled),
          enrolledCount: res.data.employee.enrolledSampleCount || 0,
          consentGranted: Boolean(res.data.employee.biometricConsentGranted),
        }
      : {
          id: `emp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
          staffId: finalCode.toUpperCase(),
          employeeCode: finalCode.toUpperCase(),
          linkedStaffId: newStaff.linkedStaffId || undefined,
          name: newStaff.name.trim(),
          email: newStaff.email.trim() || undefined,
          department: newStaff.department || 'Parlour Operations',
          designation: newStaff.designation || 'Staff',
          whatsappPhone: newStaff.whatsappPhone.trim() || undefined,
          role: newStaff.designation || 'Staff',
          outletName: finalOutlet,
          scheduleId: newStaff.scheduleId || statusData?.schedules[0]?.id || 'shift_morning',
          baseMonthlySalary: Number(newStaff.baseMonthlySalary || 0),
          active: true,
          status: 'ACTIVE',
          faceEnrolled: false,
          isFaceEnrolled: false,
          enrolledSampleCount: 0,
          enrolledCount: 0,
          biometricConsentGranted: false,
          consentGranted: false,
          adminFaceAuthorized: false,
          authorizedForAdminFace: false,
          alternativeVerificationAllowed: Boolean(newStaff.alternativeVerificationAllowed),
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
        };

    // Write directly to Firestore /staff (single source of truth)
    const cloudSave = await saveStaffToCloud(createdEmp);
    setShowAddStaff(false);

    if (!cloudSave.ok) {
      notify(
        'err',
        `Firestore save failed on ${cloudSave.collectionPath} (${cloudSave.errorCode || 'error'}: ${cloudSave.errorMessage || 'rejected'}). Please retry while online.`
      );
      return;
    }

    setEmployees((prev) => {
      const filtered = prev.filter(
        (e) => e.id !== createdEmp.id && e.employeeCode.toUpperCase() !== createdEmp.employeeCode.toUpperCase()
      );
      return [...filtered, createdEmp].sort((a, b) => a.name.localeCompare(b.name));
    });

    if (!res.ok) {
      notify(
        'warn',
        `Saved ${createdEmp.name} (${createdEmp.employeeCode}) directly to Firestore /${STAFF_COLLECTION} (server sync pending: HTTP ${res.status || 'offline'}).`
      );
    } else {
      notify(
        'ok',
        `Added ${createdEmp.name} (${createdEmp.employeeCode}) at ${finalOutlet}. Record consent to start face enrollment.`
      );
    }
    void loadAll();
  };

  const handleToggleActive = async (emp: AttendanceEmployee) => {
    runWithAdminLock(`${emp.active ? 'Disable' : 'Enable'} Staff (${emp.name})`, emp.employeeCode, () => {
      void (async () => {
        const nextActive = !emp.active;
        const res = await attendanceFetch<{ ok: boolean; locked?: boolean; error?: string }>(
          `/staff/${emp.id}`,
          {
            method: 'PATCH',
            body: { active: nextActive },
          }
        ).catch(() => ({ ok: false, status: 0, data: { ok: false, locked: false, error: 'Network error.' } }));
        if (res.status === 423 || res.data.locked) {
          setSecurityModalAction(`${emp.active ? 'Disable' : 'Enable'} Staff (${emp.name})`);
          setSecurityModalTarget(emp.employeeCode);
          setSecurityModalOpen(true);
          return;
        }
        const updatedEmp: AttendanceEmployee = {
          ...emp,
          active: nextActive,
          status: nextActive ? 'ACTIVE' : 'INACTIVE',
          updatedAtIso: new Date().toISOString(),
        };
        const cloudSave = await saveStaffToCloud(updatedEmp);
        if (!cloudSave.ok) {
          notify(
            'err',
            `Firestore update failed on ${cloudSave.collectionPath} (${cloudSave.errorCode || 'error'}: ${cloudSave.errorMessage || 'rejected'}). Please retry while online.`
          );
          return;
        }
        setEmployees((prev) => prev.map((item) => (item.id === emp.id ? updatedEmp : item)));
        notify('ok', `${emp.name} marked ${nextActive ? 'Active' : 'Inactive'}.`);
        void loadAll();
      })();
    });
  };

  const handleSaveConsent = async () => {
    if (!consentTarget) return;
    const target = consentTarget;
    const shouldOpenEnroll = autoEnrollAfterConsent && consentForm.consentGranted;
    const res = await attendanceFetch<{
      ok: boolean;
      employee?: AttendanceEmployee;
      biometricsDeleted?: boolean;
      error?: string;
    }>(`/staff/${target.id}/consent`, {
      method: 'POST',
      body: {
        ...consentForm,
        signedByName: consentForm.signedByName.trim() || target.name,
      },
    }).catch((err) => ({
      ok: false,
      status: 0,
      data: {
        ok: false,
        employee: undefined as AttendanceEmployee | undefined,
        biometricsDeleted: false,
        error: err instanceof Error ? err.message : 'Network error.',
      },
    }));

    const nowIso = new Date().toISOString();
    const keepFace = Boolean(consentForm.consentGranted && (target.isFaceEnrolled || target.faceEnrolled));
    const updatedEmp: AttendanceEmployee = {
      ...(res.ok && res.data.employee ? res.data.employee : target),
      staffId: target.employeeCode.toUpperCase(),
      status: target.active ? 'ACTIVE' : 'INACTIVE',
      biometricConsentGranted: consentForm.consentGranted,
      consentGranted: consentForm.consentGranted,
      alternativeVerificationAllowed: consentForm.alternativeProcedureRequested || !consentForm.consentGranted,
      faceEnrolled: keepFace,
      isFaceEnrolled: keepFace,
      enrolledSampleCount: keepFace ? target.enrolledSampleCount : 0,
      enrolledCount: keepFace ? (target.enrolledCount ?? target.enrolledSampleCount) : 0,
      faceDescriptors: keepFace ? target.faceDescriptors : undefined,
      centroid: keepFace ? target.centroid : undefined,
      updatedAtIso: nowIso,
    };

    const staffSave = await saveStaffToCloud(updatedEmp);
    let faceDeleteErr = '';
    if (!consentForm.consentGranted) {
      const delRes = await deleteFaceProfileFromCloud(target.id);
      if (!delRes.ok) {
        faceDeleteErr = ` Also failed clearing /${FACE_PROFILES_COLLECTION}/${target.id}: ${delRes.errorMessage || delRes.errorCode}.`;
      }
    }

    setConsentTarget(null);
    setAutoEnrollAfterConsent(false);

    if (!staffSave.ok) {
      notify(
        'err',
        `Firestore consent save failed on ${staffSave.collectionPath} (${staffSave.errorCode || 'error'}: ${staffSave.errorMessage || 'rejected'}).${faceDeleteErr}`
      );
      return;
    }

    setEmployees((prev) => prev.map((e) => (e.id === target.id ? updatedEmp : e)));
    notify(
      consentForm.consentGranted ? 'ok' : 'warn',
      consentForm.consentGranted
        ? shouldOpenEnroll
          ? `Consent saved! Opening live face scanner for ${target.name}…`
          : `Biometric consent recorded for ${target.name}.`
        : `Consent withdrawn for ${target.name}.${res.data.biometricsDeleted ? ' Face templates deleted.' : ''}`
    );

    if (shouldOpenEnroll) {
      setEnrollTarget(updatedEmp);
    }
    void loadAll();
  };

  const handleConfirmDeleteBiometrics = async () => {
    if (!deleteBioTarget) return;
    const target = deleteBioTarget;
    const res = await attendanceFetch<{ ok: boolean; locked?: boolean; error?: string }>(
      `/staff/${target.id}/biometrics`,
      { method: 'DELETE' }
    ).catch(() => ({ ok: false, status: 0, data: { ok: false, locked: false, error: 'Network error.' } }));
    if (res.status === 423 || res.data.locked) {
      setDeleteBioTarget(null);
      setSecurityModalAction(`Delete Biometrics (${target.name})`);
      setSecurityModalTarget(target.employeeCode);
      setSecurityModalOpen(true);
      return;
    }
    const nowIso = new Date().toISOString();
    const updatedEmp: AttendanceEmployee = {
      ...target,
      faceEnrolled: false,
      isFaceEnrolled: false,
      enrolledSampleCount: 0,
      enrolledCount: 0,
      faceDescriptors: [],
      centroid: [],
      faceProfileUpdatedAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    const [delRes, staffSave] = await Promise.all([
      deleteFaceProfileFromCloud(target.id),
      saveStaffToCloud(updatedEmp),
    ]);
    setDeleteBioTarget(null);
    if (!delRes.ok || !staffSave.ok) {
      const path = !delRes.ok ? delRes.collectionPath : staffSave.collectionPath;
      const errMsg = !delRes.ok ? delRes.errorMessage : staffSave.errorMessage;
      notify('err', `Firestore delete failed on ${path}: ${errMsg || 'rejected'}.`);
      return;
    }
    setEmployees((prev) => prev.map((e) => (e.id === target.id ? updatedEmp : e)));
    notify('warn', `Biometric face embeddings permanently deleted for ${target.name}.`);
    void loadAll();
  };

  const handleResolveReview = async (item: AttendanceReviewItem, decision: 'APPROVED' | 'REJECTED') => {
    const note = (reviewNotes[item.id] || '').trim();
    if (decision === 'REJECTED' && note.length < 5) {
      notify('err', 'Reject karne ke liye reason zaroori hai (min 5 chars, jaise "Photo not clear").');
      return;
    }
    const res = await attendanceFetch<{
      ok: boolean;
      removedDuplicatesCount?: number;
      error?: string;
    }>(`/review/${item.id}/resolve`, {
      method: 'POST',
      body: { decision, note, employeeId: item.candidateEmployeeId },
    });
    if (!res.ok || !res.data.ok) {
      notify('err', res.data.error || 'Could not resolve review item.');
      return;
    }
    const removed = res.data.removedDuplicatesCount || 0;
    notify(
      'ok',
      decision === 'APPROVED' && removed > 0
        ? `Attendance approved! Auto-deleted ${removed} duplicate pending review(s) & photo(s).`
        : decision === 'REJECTED'
        ? 'Review item rejected and snapshot photo deleted.'
        : `Review item ${decision.toLowerCase()} successfully.`
    );
    void loadAll();
    void loadReports();
  };

  const handleManualOverride = async () => {
    if (!manualForm.employeeId) {
      notify('err', 'Select an employee first.');
      return;
    }
    if (manualForm.reason.trim().length < 10) {
      notify('err', 'Mandatory reason must be at least 10 characters.');
      return;
    }
    setManualBusy(true);
    const snapshotDataUrl = liveVideoRef.current
      ? captureThumbnail(liveVideoRef.current, 240, 0.72)
      : undefined;
    const res = await attendanceFetch<{ ok: boolean; error?: string }>('/manual-override', {
      method: 'POST',
      body: {
        ...manualForm,
        snapshotDataUrl,
      },
    });
    setManualBusy(false);
    if (!res.ok || !res.data.ok) {
      notify('err', res.data.error || 'Manual override failed.');
      return;
    }
    notify('ok', 'Attendance recorded using trusted server IST timestamp.');
    setManualForm({ ...manualForm, reason: '' });
    void loadAll();
    void loadReports();
  };

  const handleRegisterDevice = async () => {
    const res = await attendanceFetch<{
      ok: boolean;
      device?: AttendanceDevice;
      deviceToken?: string;
      error?: string;
    }>('/devices/register', {
      method: 'POST',
      body: {
        label: newDeviceLabel.trim() || 'Main Counter Admin PC',
        outletName: statusData?.businessSettings.outletName,
      },
    });
    if (!res.ok || !res.data.ok || !res.data.device || !res.data.deviceToken) {
      notify('err', res.data.error || 'Could not register PC device.');
      return;
    }
    const pairing = { deviceId: res.data.device.deviceId, deviceToken: res.data.deviceToken };
    saveLocalDevicePairing(pairing);
    setLocalPairing(pairing);
    notify('ok', `Registered & paired this PC as "${res.data.device.label}".`);
    void loadAll();
  };

  const handleDeviceStatus = async (deviceId: string, status: 'ACTIVE' | 'SUSPENDED' | 'REVOKED') => {
    const res = await attendanceFetch<{ ok: boolean; error?: string }>(`/devices/${deviceId}`, {
      method: 'PATCH',
      body: { status },
    });
    if (!res.ok) {
      notify('err', res.data.error || 'Failed to update device status.');
      return;
    }
    if (status === 'REVOKED' && localPairing?.deviceId === deviceId) {
      clearLocalDevicePairing();
      setLocalPairing(null);
    }
    notify('ok', `Device status changed to ${status}.`);
    void loadAll();
  };

  const handleExport = async (format: 'xlsx' | 'csv') => {
    setExporting(true);
    const res = await downloadAttendanceExcel({
      from: reportFrom,
      to: reportTo,
      format,
      month: payrollMonth,
    });
    setExporting(false);
    if (res.locked) {
      handleServerLocked();
      notify('err', 'Admin session lock ho gaya hai. Dobara unlock karke export karein.');
      return;
    }
    if (!res.ok) notify('err', res.error || 'Export failed.');
    else notify('ok', `Downloaded attendance report (.${format.toUpperCase()}).`);
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      let reportToUse = payrollReport;
      if (!reportToUse || reportToUse.monthKey !== payrollMonth) {
        reportToUse = await loadPayroll(payrollMonth);
      }
      if (!reportToUse) {
        notify('err', 'Could not load performance & payroll report for PDF.');
        return;
      }
      downloadAttendanceCompletePdf({
        report: reportToUse,
        records,
        businessName: statusData?.businessSettings.businessName || 'One More Scoop',
        outletName: activeOutlet?.name || 'All Outlets',
        fromDate: reportFrom || undefined,
        toDate: reportTo || undefined,
      });
      notify('ok', `Downloaded Complete PDF Report (${reportToUse.monthKey}).`);
    } catch {
      notify('err', 'PDF generation failed. Please try again.');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleSaveBonusPolicy = async () => {
    if (!bonusDraft) return;
    setSavingBonus(true);
    const res = await attendanceFetch<{
      ok: boolean;
      bonusPolicy?: BonusPolicy;
      locked?: boolean;
      error?: string;
    }>('/bonus-policy', {
      method: 'PATCH',
      body: bonusDraft,
    });
    setSavingBonus(false);
    if (res.status === 423 || res.data.locked) {
      handleServerLocked();
      return;
    }
    if (!res.ok || !res.data.ok) {
      notify('err', res.data.error || 'Could not update bonus & deduction rules.');
      return;
    }
    notify('ok', 'Bonus, OT & leave deduction rules saved! Payroll recalculated automatically.');
    await loadPayroll();
  };

  const todayCompletionRows = useMemo(() => {
    const todayKey =
      statusData?.dateKeyIst ||
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    const activeEmps = employees.filter((e) => e.active);
    const validRecords = records.filter(
      (r) =>
        r.dateKeyIst === todayKey &&
        (r.status === 'CONFIRMED' || r.status === 'MANUAL_REVIEW_APPROVED' || r.isLegacyRecord)
    );
    return activeEmps.map((emp) => {
      const empRecs = validRecords.filter((r) => r.employeeId === emp.id);
      const checkIn = empRecs
        .filter((r) => r.attendanceType === 'CHECK_IN')
        .sort((a, b) => a.serverTimestampMs - b.serverTimestampMs)[0];
      const checkOut = empRecs
        .filter((r) => r.attendanceType === 'CHECK_OUT')
        .sort((a, b) => b.serverTimestampMs - a.serverTimestampMs)[0];
      const stage: 'COMPLETED' | 'CHECKED_IN' | 'ABSENT' =
        checkIn && checkOut ? 'COMPLETED' : checkIn ? 'CHECKED_IN' : 'ABSENT';
      return {
        emp,
        stage,
        checkIn,
        checkOut,
        lateMinutes: checkIn?.lateMinutes || 0,
        overtimeMinutes: checkOut?.overtimeMinutes || 0,
      };
    });
  }, [employees, records, statusData?.dateKeyIst]);

  const filteredTodayCompletionRows = useMemo(() => {
    if (todayFilter === 'ALL') return todayCompletionRows;
    return todayCompletionRows.filter((r) => r.stage === todayFilter);
  }, [todayCompletionRows, todayFilter]);

  const gradeBadgeClass = (grade: PerformanceGrade) => {
    switch (grade) {
      case 'A+':
        return 'bg-emerald-600 text-white';
      case 'A':
        return 'bg-emerald-100 text-emerald-800 border border-emerald-300';
      case 'B':
        return 'bg-sky-100 text-sky-800 border border-sky-300';
      case 'C':
        return 'bg-amber-100 text-amber-800 border border-amber-300';
      default:
        return 'bg-rose-100 text-rose-800 border border-rose-300';
    }
  };

  const handleSavePolicy = async () => {
    if (!policyDraft) return;
    setSavingPolicy(true);
    const res = await attendanceFetch<{ ok: boolean; policy?: FaceAttendancePolicy; error?: string }>(
      '/policy',
      { method: 'PATCH', body: policyDraft }
    );
    setSavingPolicy(false);
    if (!res.ok || !res.data.ok || !res.data.policy) {
      notify('err', res.data.error || 'Failed to save biometric settings.');
      return;
    }
    setPolicyDraft(res.data.policy);
    notify('ok', 'Biometric policy & thresholds updated.');
    void loadAll();
  };

  const handleSaveSchedule = async (sched: WorkSchedule) => {
    const res = await attendanceFetch<{ ok: boolean; error?: string }>(`/schedules/${sched.id}`, {
      method: 'PATCH',
      body: sched,
    });
    if (!res.ok) {
      notify('err', res.data.error || 'Failed to update shift schedule.');
      return;
    }
    notify('ok', `Updated shift "${sched.name}".`);
    void loadAll();
  };

  const pendingReviews = reviewQueue.filter((q) => q.status === 'PENDING');
  const queuedOfflineCount = offlineQueue.filter((q) => q.status === 'QUEUED').length;

  if (!securityChecked) {
    return (
      <div className="min-h-[65vh] flex items-center justify-center p-6">
        <div className="rounded-3xl bg-[#FFFDF9] border border-[#3E2723]/15 px-8 py-7 shadow-lg flex items-center gap-3 text-[#2C160C]">
          <Loader2 className="h-5 w-5 animate-spin text-[#C98E40]" />
          <span className="text-sm font-semibold">Checking Admin Security Lock…</span>
        </div>
      </div>
    );
  }

  if (isPageLocked) {
    return (
      <div className="pb-10">
        <AdminSecurityModal
          fullPageGate
          securityStatus={adminSecurity}
          attemptedAction="Open Face Attendance Page"
          targetEntity="face-attendance"
          isOwner={isStoreOwner || Boolean(statusData?.isOwner)}
          onClose={() => {}}
          onStatusChanged={(next) => {
            setAdminSecurity(next);
            if (next.configured && !next.unlocked) {
              clearSensitiveData();
            }
          }}
          onUnlocked={(next) => {
            setAdminSecurity(next);
            setLoading(true);
            notify(
              'ok',
              `Attendance unlocked via ${next.unlockedMode === 'PASSWORD_AND_FACE' ? 'Password + Admin Face' : 'Password'} (valid 15 min).`
            );
            void loadAll();
            void loadReports();
            if (tab === 'audit') void loadAudit();
          }}
          onRequestAdminFaceEnroll={() => {}}
        />
        {toast && (
          <div
            role="status"
            className={`fixed bottom-5 right-5 z-50 rounded-2xl px-4 py-3 text-xs font-semibold shadow-xl border ${
              toast.tone === 'ok'
                ? 'bg-emerald-950 text-emerald-100 border-emerald-500/40'
                : toast.tone === 'warn'
                ? 'bg-amber-950 text-amber-100 border-amber-500/40'
                : 'bg-rose-950 text-rose-100 border-rose-500/40'
            }`}
          >
            {toast.text}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5 sm:gap-5 pb-[calc(2.5rem+env(safe-area-inset-bottom,0px))] min-w-0 w-full">
      {/* Top Banner (Below Live Camera on mobile Live tab so camera + status card fit on one screen) */}
      <div className={`${tab === 'live' ? 'order-3 sm:order-1' : 'order-1'} rounded-2xl sm:rounded-3xl bg-gradient-to-br from-[#2C160C] via-[#3B1F14] to-[#561A30] p-3 sm:p-6 text-[#FBF6EE] shadow-lg border border-[#D4A359]/20 min-w-0 overflow-hidden`}>
        <div className="flex flex-col gap-2.5 sm:gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.16em] text-[#D4A359]">
              <ScanFace className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
              <span className="break-words">One More Scoop · AI Face Attendance</span>
            </div>
            <h1 className="mt-1 text-lg sm:text-2xl leading-snug font-bold tracking-tight break-words">
              AI Face Recognition Attendance
            </h1>
            <p className="mt-0.5 text-[11px] sm:text-xs text-[#FBF6EE]/75 hidden sm:block">
              Zero WhatsApp OTP · Zero QR codes · Zero staff phones · Server-side 128-D embedding verification ({FACE_MODEL_LICENSE})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            <div className="rounded-2xl bg-black/25 border border-white/10 px-3 py-2 text-xs flex-1 sm:flex-initial min-w-[140px]">
              <div className="flex items-center gap-1.5 text-[#D4A359] text-[10px] uppercase tracking-wider font-semibold">
                <Clock className="h-3.5 w-3.5 shrink-0" /> Server Time (IST)
              </div>
              <div className="font-mono font-semibold text-white mt-0.5 truncate">{serverClockDisplay}</div>
            </div>

            <div className="rounded-2xl bg-black/25 border border-white/10 px-3 py-2 text-xs flex-1 sm:flex-initial min-w-[120px]">
              <div className="text-[10px] uppercase tracking-wider text-[#FBF6EE]/65 font-semibold">
                Camera Feed
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 font-semibold">
                <span
                  className={`h-2 w-2 rounded-full shrink-0 ${
                    cameraActive
                      ? 'bg-emerald-400 animate-pulse'
                      : cameraStatus === 'error'
                      ? 'bg-rose-400'
                      : 'bg-amber-300'
                  }`}
                />
                <span className="truncate">
                  {cameraActive
                    ? 'Persistent Live'
                    : permissionState === 'denied'
                    ? 'Blocked'
                    : 'Standby'}
                </span>
              </div>
            </div>

            {devices.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-black/30 border border-white/15 p-1 w-full sm:w-auto max-w-full">
                <select
                  value={selectedDeviceId}
                  onChange={(e) => void switchCamera(e.target.value)}
                  className="min-w-0 flex-1 sm:flex-initial max-w-full sm:max-w-[190px] truncate rounded-lg bg-transparent px-2 py-1.5 text-xs text-white focus:outline-none"
                  aria-label="Select webcam"
                >
                  {devices.map((d) => (
                    <option key={d.deviceId} value={d.deviceId} className="text-[#2C160C]">
                      {d.deviceId === defaultDeviceId ? `★ ${d.label} (Default)` : d.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!selectedDeviceId || selectedDeviceId === defaultDeviceId}
                  onClick={() => {
                    setDefaultCamera(selectedDeviceId);
                    notify('ok', 'Default webcam saved. It will auto-open every future session.');
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition cursor-pointer shrink-0 ${
                    selectedDeviceId && selectedDeviceId === defaultDeviceId
                      ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40 cursor-default'
                      : 'bg-white/10 text-[#F2C97D] hover:bg-white/20'
                  }`}
                  title="Save selected webcam as the default camera"
                >
                  <Star
                    className={`h-3 w-3 ${
                      selectedDeviceId && selectedDeviceId === defaultDeviceId
                        ? 'fill-emerald-300 text-emerald-300'
                        : 'text-[#D4A359]'
                    }`}
                  />
                  {selectedDeviceId && selectedDeviceId === defaultDeviceId ? 'Default' : 'Set Default'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRefreshingCams(true);
                    void refreshDevices().finally(() => setRefreshingCams(false));
                  }}
                  disabled={refreshingCams}
                  className="inline-flex items-center justify-center rounded-lg bg-white/10 p-1.5 text-white/85 hover:bg-white/20 transition cursor-pointer disabled:opacity-50 shrink-0"
                  title="Refresh connected cameras"
                  aria-label="Refresh connected cameras"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${refreshingCams ? 'animate-spin' : ''}`} />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => (cameraActive ? handlePauseCamera() : handleResumeCamera())}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#D4A359] px-3.5 py-2.5 text-xs font-bold text-[#2C160C] hover:bg-[#E2B770] transition cursor-pointer"
            >
              {cameraActive ? <CameraOff className="h-3.5 w-3.5" /> : <Camera className="h-3.5 w-3.5" />}
              {cameraActive ? 'Turn Off Camera' : 'Start Camera'}
            </button>
          </div>
        </div>

        {/* Status pills strip */}
        <div className="mt-2.5 sm:mt-4 flex flex-wrap items-center gap-x-2.5 sm:gap-x-3 gap-y-1.5 text-[10px] sm:text-[11px] text-[#FBF6EE]/85 border-t border-white/10 pt-2 sm:pt-3">
          <span className="inline-flex items-center gap-1.5">
            {modelsReady ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            ) : (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D4A359] shrink-0" />
            )}
            {modelStatusText}
          </span>
          <span className="text-white/30 hidden sm:inline">•</span>
          <span className="inline-flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 text-[#D4A359] shrink-0" />
            {enrolledActiveCount} Encrypted Face Profile(s)
          </span>
          <span className="text-white/30">•</span>
          <span className="inline-flex items-center gap-1.5">
            <Laptop className="h-3.5 w-3.5 text-[#D4A359]" />
            {statusData?.registeredDevice
              ? `Paired: ${statusData.registeredDevice.label}`
              : 'Device Not Paired'}
          </span>
          <span className="text-white/30">•</span>
          <span className="inline-flex items-center gap-1.5 text-emerald-300/95">
            <ShieldCheck className="h-3.5 w-3.5" />
            Camera Auto-Off on Exit
          </span>
          <span className="text-white/30">•</span>
          <button
            type="button"
            onClick={() => {
              pendingProtectedActionRef.current = null;
              setSecurityModalAction('Admin Security Vault (Password + Face)');
              setSecurityModalTarget(undefined);
              setSecurityModalOpen(true);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-0.5 text-[11px] font-bold transition cursor-pointer ${
              !adminSecurity?.configured
                ? 'bg-amber-400/20 text-amber-200 border border-amber-300/40 hover:bg-amber-400/30'
                : adminSecurity.unlocked
                ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40 hover:bg-emerald-500/35'
                : 'bg-rose-500/25 text-rose-200 border border-rose-400/40 hover:bg-rose-500/35'
            }`}
          >
            {adminSecurity?.unlocked ? (
              <Unlock className="h-3 w-3" />
            ) : (
              <Lock className="h-3 w-3" />
            )}
            {!adminSecurity?.configured
              ? 'Setup Admin Lock (Password + Face)'
              : adminSecurity.unlocked
              ? `Admin Unlocked (${unlockRemainingLabel || '15m'})`
              : 'Admin Locked'}
          </button>
          {(adminSecurity?.unreadAlertCount || 0) > 0 && (
            <button
              type="button"
              onClick={() => {
                setTab('audit');
                void loadAudit();
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white animate-pulse hover:bg-rose-700 cursor-pointer"
            >
              <ShieldAlert className="h-3 w-3" />
              {adminSecurity?.unreadAlertCount} Security Alert(s)
            </button>
          )}
          {queuedOfflineCount > 0 && (
            <>
              <span className="text-white/30">•</span>
              <button
                type="button"
                onClick={() => void handleSyncOffline()}
                disabled={syncingOffline}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400/20 px-2.5 py-0.5 text-amber-200 hover:bg-amber-400/30 transition cursor-pointer"
              >
                <WifiOff className="h-3 w-3" />
                {syncingOffline ? 'Syncing…' : `${queuedOfflineCount} Offline Pending · Sync Now`}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Emergency Override Banner (Owner Turned Sub-Admin Face Lock OFF) */}
      {adminSecurity?.emergencyBypassEnabled && (
        <div className="order-1 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/70 bg-amber-50 px-4 py-3 text-xs text-amber-950 shadow-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldOff className="h-4 w-4 text-amber-700 shrink-0" />
            <span className="break-words min-w-0">
              <strong>Emergency Override Active:</strong> Sub-Admin Face Lock is temporarily{' '}
              <span className="font-bold underline">INACTIVE</span> (by{' '}
              {adminSecurity.emergencyBypassByEmail || 'Owner'}). Other staff can mark attendance smoothly. Re-activate Face Lock from{' '}
              <strong>Services &amp; Live Status</strong> once ready.
            </span>
          </div>
        </div>
      )}

      {/* Inline Toast */}
      {toast && (
        <div
          className={`order-1 flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-medium shadow-sm ${
            toast.tone === 'ok'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
              : toast.tone === 'warn'
              ? 'border-amber-300 bg-amber-50 text-amber-900'
              : 'border-rose-300 bg-rose-50 text-rose-900'
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* KPI Cards (Placed below Live Camera on mobile <640px so camera is immediately above the fold) */}
      <div className="order-4 sm:order-2 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-2.5 min-w-0">
        {[
          { label: "Today's Present", value: stats?.checkedInToday ?? 0, tone: 'text-emerald-700', bg: 'bg-emerald-50/70 border-emerald-200/70' },
          { label: 'Checked Out', value: stats?.checkedOutToday ?? 0, tone: 'text-[#2C160C]', bg: 'bg-[#FFFDF9] border-[#3E2723]/10' },
          { label: 'Late Arrivals', value: stats?.lateToday ?? 0, tone: 'text-amber-700', bg: 'bg-amber-50/70 border-amber-200/70' },
          { label: 'Today Absent', value: stats?.absentToday ?? 0, tone: 'text-rose-700', bg: 'bg-rose-50/70 border-rose-200/70' },
          { label: 'Review Queue', value: pendingReviews.length, tone: 'text-[#6B1D3B]', bg: 'bg-[#6B1D3B]/5 border-[#6B1D3B]/20' },
          { label: 'Enrolled Faces', value: `${enrolledActiveCount} / ${activeEmployeesList.length}`, tone: 'text-[#8B5E2E]', bg: 'bg-[#FBF6EE] border-[#C98E40]/30' },
        ].map((kpi) => (
          <div key={kpi.label} className={`rounded-2xl border p-3 sm:p-4 min-w-0 ${kpi.bg}`}>
            <p className="text-[11px] font-medium text-[#6D4C41] truncate">{kpi.label}</p>
            <p className={`mt-1 text-xl sm:text-2xl font-bold tabular-nums ${kpi.tone}`}>{kpi.value}</p>
          </div>
        ))}
      </div>

      {/* Navigation Tabs */}
      <div className="order-1 sm:order-3 flex overflow-x-auto no-scrollbar whitespace-nowrap items-center gap-1 sm:gap-1.5 rounded-2xl bg-[#FFFDF9] border border-[#3E2723]/10 p-1 sm:p-1.5 max-w-full min-w-0">
        {(
          [
            { key: 'live', label: 'Live Attendance', icon: ScanFace },
            { key: 'staff', label: 'Staff & Face Registration', icon: Users },
            { key: 'review', label: `Review Queue (${pendingReviews.length})`, icon: ShieldAlert },
            { key: 'reports', label: 'Reports & Excel', icon: FileSpreadsheet },
            { key: 'device', label: 'Registered PC', icon: Laptop },
            { key: 'settings', label: 'Biometric Settings', icon: Settings2 },
            {
              key: 'audit',
              label: (adminSecurity?.unreadAlertCount || 0) > 0
                ? `Audit & Alerts (${adminSecurity?.unreadAlertCount})`
                : 'Audit & Security',
              icon: ShieldCheck,
            },
          ] as const
        ).map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`shrink-0 min-h-[34px] sm:min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-[11px] sm:text-xs font-semibold transition cursor-pointer ${
              tab === key
                ? 'bg-[#2C160C] text-[#FBF6EE] shadow-sm'
                : 'text-[#4E342E] hover:bg-[#F5ECE0]'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            {label}
          </button>
        ))}
      </div>

      {loading && (
        <div className="order-2 sm:order-4 flex items-center justify-center py-12 text-sm text-[#6D4C41]">
          <Loader2 className="h-5 w-5 animate-spin mr-2 text-[#C98E40]" />
          Loading attendance console…
        </div>
      )}

      {/* ---------------- TAB 1: LIVE ATTENDANCE ---------------- */}
      {!loading && tab === 'live' && (
        <div className="order-2 sm:order-4 grid gap-3 sm:gap-6 lg:grid-cols-12 min-w-0 w-full">
          <div className="lg:col-span-7 space-y-2.5 sm:space-y-4 min-w-0 w-full">
            <div className="w-full max-w-full overflow-hidden box-border rounded-2xl bg-[#FFFDF9] border border-[#3E2723]/10 p-3.5 sm:p-6 shadow-sm space-y-3 sm:space-y-4 min-w-0">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5 min-w-0">
                <div className="min-w-0 flex-1">
                  <h2 className="text-base sm:text-xl font-bold text-[#2C160C] leading-tight break-words">
                    Live AI Recognition Camera
                  </h2>
                  <p className="mt-1 text-xs sm:text-sm leading-relaxed text-[#6D4C41] break-words">
                    Auto-detects, verifies liveness, matches encrypted 128-D embeddings on server, and logs Check-In / Check-Out.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (attendanceModeOn && !cameraPowerSaver) {
                      setAttendanceModeOn(false);
                    } else {
                      handleResumeCamera();
                    }
                  }}
                  className={`self-start shrink-0 rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                    attendanceModeOn && !cameraPowerSaver
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                      : 'bg-[#EFE5D8] text-[#3E2723] hover:bg-[#E4D5C2]'
                  }`}
                >
                  {attendanceModeOn && !cameraPowerSaver ? 'Auto-Scan ACTIVE' : 'Auto-Scan PAUSED'}
                </button>
              </div>

              <AttendanceWebcamCapture
                onVideoReady={handleVideoReady}
                overlayBox={overlayBox}
                overlayLandmarks={overlayLandmarks}
                overlayLabel={overlayLabel}
                overlayTone={overlayTone}
                autoStart={attendanceModeOn && !cameraPowerSaver}
                powerSaverPaused={cameraPowerSaver}
                onResumeCamera={handleResumeCamera}
                onPauseCamera={handlePauseCamera}
                showStopButton
                aspectClass="w-full max-w-lg mx-auto aspect-[3/4] sm:aspect-[4/3] max-h-[52dvh]"
                scanning={attendanceModeOn && cameraActive && modelsReady && !cameraPowerSaver}
                flashTick={liveFlashTick}
                guidePose={
                  challengePrompt
                    ? challengePrompt.toLowerCase().includes('left')
                      ? 'LEFT'
                      : challengePrompt.toLowerCase().includes('right')
                      ? 'RIGHT'
                      : 'FRONT'
                    : null
                }
                guideText={challengePrompt || undefined}
              />

              {/* Live status bar */}
              <div
                className={`w-full min-w-0 overflow-hidden break-words whitespace-normal rounded-2xl border p-3 sm:p-4 text-xs flex items-start gap-2.5 ${
                  overlayTone === 'ok'
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : overlayTone === 'error'
                    ? 'border-rose-300 bg-rose-50 text-rose-900'
                    : overlayTone === 'warn'
                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                    : 'border-[#C98E40]/30 bg-[#FBF6EE] text-[#2C160C]'
                }`}
              >
                {submittingScan ? (
                  <Loader2 className="h-4 w-4 animate-spin shrink-0 mt-0.5 text-[#C98E40]" />
                ) : overlayTone === 'ok' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
                ) : overlayTone === 'error' ? (
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
                ) : (
                  <ScanFace className="h-4 w-4 shrink-0 mt-0.5 text-[#8B5E2E]" />
                )}
                <div className="flex-1 min-w-0 break-words whitespace-normal">
                  <p className="font-semibold break-words whitespace-normal leading-snug">{recognitionBanner}</p>
                  {challengePrompt && (
                    <p className="mt-1 text-[11px] sm:text-xs font-bold text-[#6B1D3B] break-words whitespace-normal">
                      Challenge: {challengePrompt}
                    </p>
                  )}
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs opacity-85 min-w-0">
                    <span className="break-words">Blinks: {liveBlinkCount}</span>
                    <span className="break-words">Head Motion: {liveMotionOk ? 'Detected' : 'Waiting'}</span>
                    <span className="break-words">Enrolled Staff: {enrolledActiveCount} / {activeEmployeesList.length}</span>
                  </div>
                </div>
              </div>

              {/* Honest Anti-Spoofing Disclosure */}
              <div className="w-full min-w-0 overflow-hidden break-words whitespace-normal rounded-xl bg-[#FBF6EE] border border-[#C98E40]/25 p-3 sm:p-4 text-[11px] sm:text-xs leading-relaxed text-[#6D4C41]">
                <strong className="text-[#2C160C]">Security Transparency:</strong> Standard webcam blink &amp;
                head-movement checks deter casual photo replay, but do not equal certified hardware 3D passive
                anti-spoofing. Uncertain matches, similar-looking staff, or flagged glare automatically route to{' '}
                <span className="font-semibold text-[#6B1D3B]">Manual Verification Queue</span>.
              </div>
            </div>
          </div>

          {/* Right Panel: Recognized Employee Card & Quick Stats */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-3xl bg-[#FFFDF9] border border-[#3E2723]/10 p-5 shadow-sm">
              <h3 className="text-sm font-bold text-[#2C160C] flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-[#C98E40]" />
                Latest Recognition Result
              </h3>

              {!lastResult ? (
                <div className="mt-4 rounded-2xl border border-dashed border-[#3E2723]/20 bg-[#FBF6EE]/60 p-8 text-center">
                  <ScanFace className="mx-auto h-10 w-10 text-[#C98E40]/70" />
                  <p className="mt-2 text-xs font-medium text-[#4E342E]">Waiting for live scan</p>
                  <p className="mt-1 text-[11px] text-[#6D4C41]">
                    Recognized employee details will appear here automatically. Zero fake/demo entries shown.
                  </p>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  <div className="flex items-center gap-3.5">
                    <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-[#3E2723]/15 bg-[#EFE5D8]">
                      {lastResult.snapshotDataUrl ? (
                        <img
                          src={lastResult.snapshotDataUrl}
                          alt="Live snap"
                          className="h-full w-full object-cover scale-x-[-1]"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[#8B5E2E]">
                          <ScanFace className="h-7 w-7" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <span
                        className={`inline-block rounded-lg px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                          lastResult.response.ok
                            ? 'bg-emerald-100 text-emerald-800'
                            : lastResult.response.outcome === 'NEEDS_ADMIN_REVIEW'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {(lastResult.response.outcome || 'UNKNOWN').replace(/_/g, ' ')}
                      </span>
                      <h4 className="mt-1 truncate text-base font-bold text-[#2C160C]">
                        {lastResult.response.employee?.name || 'Unknown Visitor'}
                      </h4>
                      <p className="text-xs text-[#6D4C41]">
                        {lastResult.response.employee
                          ? `${lastResult.response.employee.employeeCode} · ${lastResult.response.employee.department}`
                          : 'Not enrolled in staff database'}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-xl bg-[#FBF6EE] p-2.5">
                      <span className="text-[10px] text-[#6D4C41] block">Confidence</span>
                      <span className="font-bold text-[#2C160C]">
                        {lastResult.response.confidencePct !== undefined &&
                        lastResult.response.confidencePct !== null
                          ? `${lastResult.response.confidencePct}%`
                          : '—'}
                      </span>
                    </div>
                    <div className="rounded-xl bg-[#FBF6EE] p-2.5">
                      <span className="text-[10px] text-[#6D4C41] block">Match Distance</span>
                      <span className="font-mono font-bold text-[#2C160C]">
                        {lastResult.response.matchDistance !== undefined &&
                        lastResult.response.matchDistance !== null
                          ? lastResult.response.matchDistance.toFixed(3)
                          : '—'}
                      </span>
                    </div>
                    <div className="rounded-xl bg-[#FBF6EE] p-2.5">
                      <span className="text-[10px] text-[#6D4C41] block">Liveness</span>
                      <span className="font-bold text-[#2C160C]">
                        {lastResult.response.livenessStatus || '—'}
                      </span>
                    </div>
                    <div className="rounded-xl bg-[#FBF6EE] p-2.5">
                      <span className="text-[10px] text-[#6D4C41] block">Time (IST)</span>
                      <span className="font-mono font-bold text-[#2C160C]">
                        {(lastResult.response.record?.serverTimestampIst || '').split(',')[1]?.trim() ||
                          lastResult.atTime}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-[#4E342E]">{lastResult.response.message}</p>
                </div>
              )}
            </div>

            {/* Today's recent check-ins */}
            <div className="rounded-3xl bg-[#FFFDF9] border border-[#3E2723]/10 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#2C160C]">Recent Activity Today</h3>
                <button
                  type="button"
                  onClick={() => void loadReports()}
                  className="text-xs font-semibold text-[#8B5E2E] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" /> Refresh
                </button>
              </div>
              <div className="mt-3 space-y-2 max-h-64 overflow-y-auto pr-1">
                {records.slice(0, 8).length === 0 ? (
                  <p className="text-xs text-[#6D4C41] py-4 text-center">
                    No attendance records recorded yet.
                  </p>
                ) : (
                  records.slice(0, 8).map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between rounded-xl border border-[#3E2723]/10 bg-[#FBF6EE]/60 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#2C160C] truncate">{r.employeeName}</p>
                        <p className="text-[11px] text-[#6D4C41]">
                          {(r.attendanceType || 'CHECK_IN').replace('_', '-')} · {r.dateKeyIst || '—'}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                          r.isLegacyRecord
                            ? 'bg-slate-200 text-slate-700'
                            : r.status === 'CONFIRMED' || r.status === 'MANUAL_REVIEW_APPROVED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {r.isLegacyRecord ? 'LEGACY WA' : r.status}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Today's Completed Attendance Board */}
          <div className="lg:col-span-12 rounded-3xl bg-[#FFFDF9] border border-[#3E2723]/10 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#2C160C] flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Today&apos;s Staff Attendance Status ({statusData?.dateKeyIst || 'Today IST'})
                </h3>
                <p className="text-xs text-[#6D4C41]">
                  Live view of who completed both Check-In &amp; Check-Out, who is currently on duty, and who is auto-marked Absent / Leave.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                {(
                  [
                    { id: 'ALL', label: `All (${todayCompletionRows.length})` },
                    {
                      id: 'COMPLETED',
                      label: `Completed (${todayCompletionRows.filter((r) => r.stage === 'COMPLETED').length})`,
                    },
                    {
                      id: 'CHECKED_IN',
                      label: `On Duty (${todayCompletionRows.filter((r) => r.stage === 'CHECKED_IN').length})`,
                    },
                    {
                      id: 'ABSENT',
                      label: `Pending / Leave (${todayCompletionRows.filter((r) => r.stage === 'ABSENT').length})`,
                    },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setTodayFilter(f.id)}
                    className={`rounded-xl px-3 py-1.5 transition cursor-pointer ${
                      todayFilter === f.id
                        ? 'bg-[#2C160C] text-[#FBF6EE]'
                        : 'bg-[#FBF6EE] text-[#4E342E] border border-[#3E2723]/15 hover:bg-[#F3E7D4]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredTodayCompletionRows.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#3E2723]/15 bg-[#FBF6EE]/60 px-4 py-8 text-center text-xs text-[#6D4C41]">
                No staff members match this status filter today.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-[#3E2723]/10">
                <table className="min-w-full text-left text-xs">
                  <thead className="bg-[#FBF6EE] text-[#4E342E] uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="px-4 py-2.5">Staff</th>
                      <th className="px-4 py-2.5">Outlet &amp; Role</th>
                      <th className="px-4 py-2.5">Check-In (IST)</th>
                      <th className="px-4 py-2.5">Check-Out (IST)</th>
                      <th className="px-4 py-2.5">Punctuality / OT</th>
                      <th className="px-4 py-2.5 text-right">Today&apos;s Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#3E2723]/10">
                    {filteredTodayCompletionRows.map(({ emp, stage, checkIn, checkOut, lateMinutes, overtimeMinutes }) => (
                      <tr key={emp.id} className="hover:bg-[#FBF6EE]/60">
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-[#2C160C]">{emp.name}</div>
                          <div className="font-mono text-[10px] text-[#6D4C41]">{emp.employeeCode}</div>
                        </td>
                        <td className="px-4 py-2.5 text-[#4E342E]">
                          <div>{emp.outletName}</div>
                          <div className="text-[10px] text-[#6D4C41]">{emp.designation}</div>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-[#2C160C]">
                          {checkIn ? checkIn.serverTimestampIst.split(',')[1]?.trim() || checkIn.serverTimestampIst : '—'}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-[#2C160C]">
                          {checkOut ? checkOut.serverTimestampIst.split(',')[1]?.trim() || checkOut.serverTimestampIst : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-[11px] whitespace-nowrap">
                          {lateMinutes > 0 && (
                            <span className="mr-1.5 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                              Late {lateMinutes}m
                            </span>
                          )}
                          {overtimeMinutes > 0 && (
                            <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                              OT +{overtimeMinutes}m
                            </span>
                          )}
                          {!lateMinutes && !overtimeMinutes && (
                            <span className="text-[#6D4C41]">{stage === 'ABSENT' ? 'Not scanned' : 'On Time'}</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          {stage === 'COMPLETED' ? (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[10px] font-bold text-white">
                              <CheckCircle2 className="h-3 w-3" /> Completed
                            </span>
                          ) : stage === 'CHECKED_IN' ? (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-sky-100 px-2.5 py-1 text-[10px] font-bold text-sky-800 border border-sky-200">
                              <Clock className="h-3 w-3" /> Checked In
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 text-[10px] font-bold text-rose-700 border border-rose-200">
                              Absent / Leave
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------------- TAB 2: STAFF & FACE REGISTRATION ---------------- */}
      {!loading && tab === 'staff' && (
        <div className="order-3 sm:order-4 space-y-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#2C160C]">Staff Directory &amp; Face Enrollment</h2>
              <p className="text-xs text-[#6D4C41]">
                Auto-generated unique Staff IDs, outlet assignment &amp; automatic multi-pose enrollment (5–10 genuine distinct samples).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {unlinkedStoreStaffCount > 0 && (
                <button
                  type="button"
                  onClick={() => openAddStaffModal('store')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#C98E40]/50 bg-[#FBF6EE] px-3.5 py-2.5 text-xs font-semibold text-[#6B3E1E] hover:bg-[#F3E7D4] transition cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#C98E40]" />
                  {unlinkedStoreStaffCount} Existing Staff Ready
                </button>
              )}
              <button
                type="button"
                onClick={() => openAddStaffModal('store')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2C160C] px-4 py-2.5 text-xs font-semibold text-[#FBF6EE] hover:bg-[#3E2723] transition cursor-pointer"
              >
                <UserPlus className="h-4 w-4 text-[#D4A359]" />
                Add Staff Member
              </button>
            </div>
          </div>

          {/* Search & Outlet Filter Bar */}
          {employees.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#3E2723]/10 bg-[#FFFDF9] p-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8B5E2E]" />
                <input
                  type="text"
                  value={staffDirSearch}
                  onChange={(e) => setStaffDirSearch(e.target.value)}
                  placeholder="Search by name, Staff ID, department, outlet…"
                  className="w-full rounded-xl border border-[#3E2723]/15 bg-[#FBF6EE] pl-9 pr-3 py-2 text-xs text-[#2C160C] focus:outline-none focus:ring-2 focus:ring-[#C98E40]"
                />
              </div>
              <select
                value={staffDirOutletFilter}
                onChange={(e) => setStaffDirOutletFilter(e.target.value)}
                className="rounded-xl border border-[#3E2723]/15 bg-[#FBF6EE] px-3 py-2 text-xs text-[#2C160C]"
                aria-label="Filter by outlet"
              >
                <option value="ALL">All Outlets ({employees.length})</option>
                {Array.from(new Set([...outlets.map((o) => o.name), ...employees.map((e) => e.outletName)])).map(
                  (name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  )
                )}
              </select>
            </div>
          )}

          {employees.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[#3E2723]/20 bg-[#FFFDF9] p-10 text-center space-y-3">
              <Users className="mx-auto h-10 w-10 text-[#C98E40]" />
              <p className="text-sm font-semibold text-[#2C160C]">No staff enrolled for attendance yet</p>
              <p className="text-xs text-[#6D4C41] max-w-md mx-auto">
                Click “Add Staff Member” to pick from your existing {omsStaff.length} store staff member(s) or create a new profile with an auto-generated Unique Staff ID.
              </p>
              <button
                type="button"
                onClick={() => openAddStaffModal('store')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2C160C] px-4 py-2 text-xs font-semibold text-[#FBF6EE] hover:bg-[#3E2723] cursor-pointer"
              >
                <UserPlus className="h-4 w-4 text-[#D4A359]" />
                Add / Import Staff Member
              </button>
            </div>
          ) : filteredDirectoryEmployees.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[#3E2723]/20 bg-[#FFFDF9] p-8 text-center text-xs text-[#6D4C41]">
              No staff members match your current search or outlet filter.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredDirectoryEmployees.map((emp) => {
                const sched = (statusData?.schedules || []).find((s) => s.id === emp.scheduleId);
                return (
                <div
                  key={emp.id}
                  className="rounded-3xl border border-[#3E2723]/10 bg-[#FFFDF9] p-5 shadow-sm flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#8B5E2E] bg-[#FBF6EE] border border-[#C98E40]/30 rounded-md px-1.5 py-0.5">
                            {emp.employeeCode}
                          </span>
                          {emp.linkedStaffId && (
                            <span className="rounded-md bg-sky-50 border border-sky-200 px-1.5 py-0.5 text-[9px] font-bold text-sky-800 uppercase">
                              Linked
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1 text-base font-bold text-[#2C160C] truncate">{emp.name}</h3>
                        <p className="text-xs text-[#6D4C41]">
                          {emp.designation} · {emp.department}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                          emp.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {emp.active ? 'Active' : 'Inactive'}
                      </span>
                    </div>

                    <div className="mt-3 space-y-1 text-[11px] text-[#5D4037] rounded-2xl bg-[#FBF6EE]/70 border border-[#3E2723]/8 px-3 py-2">
                      <div className="flex items-center gap-1.5 truncate">
                        <Building2 className="h-3.5 w-3.5 shrink-0 text-[#C98E40]" />
                        <span className="truncate font-medium">{emp.outletName}</span>
                      </div>
                      {sched && (
                        <div className="flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 shrink-0 text-[#C98E40]" />
                          <span>
                            {sched.name} ({sched.shiftStartIst}–{sched.shiftEndIst})
                          </span>
                        </div>
                      )}
                      {(emp.whatsappPhone || emp.email) && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-[#6D4C41] pt-0.5">
                          {emp.whatsappPhone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3 w-3" /> {emp.whatsappPhone}
                            </span>
                          )}
                          {emp.email && (
                            <span className="inline-flex items-center gap-1 truncate max-w-full">
                              <Mail className="h-3 w-3" /> {emp.email}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                      <span
                        className={`rounded-lg px-2.5 py-1 font-semibold ${
                          emp.faceEnrolled
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {emp.faceEnrolled
                          ? `Face Enrolled (${emp.enrolledSampleCount} samples)`
                          : 'Face Not Enrolled'}
                      </span>
                      <span
                        className={`rounded-lg px-2.5 py-1 font-semibold ${
                          emp.biometricConsentGranted
                            ? 'bg-[#FBF6EE] text-[#2C160C] border border-[#C98E40]/30'
                            : 'bg-rose-50 text-rose-800 border border-rose-200'
                        }`}
                      >
                        {emp.biometricConsentGranted ? 'Consent Granted' : 'Consent Pending'}
                      </span>
                      {emp.baseMonthlySalary > 0 && (
                        <span className="rounded-lg bg-[#EFE5D8]/60 px-2 py-1 text-[10px] font-semibold text-[#4E342E]">
                          ₹{emp.baseMonthlySalary.toLocaleString('en-IN')}/mo
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 pt-3 border-t border-[#3E2723]/10">
                    {(() => {
                      const needsConsent = Boolean(
                        statusData?.policy.requireBiometricConsent && !emp.biometricConsentGranted
                      );
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            if (!emp.active) {
                              notify('warn', 'Enable this staff member before enrolling their face.');
                              return;
                            }
                            if (needsConsent) {
                              setConsentTarget(emp);
                              setAutoEnrollAfterConsent(true);
                              setConsentForm({
                                consentGranted: true,
                                alternativeProcedureRequested: false,
                                signedByName: emp.name,
                                notes: '',
                              });
                              return;
                            }
                            if (emp.faceEnrolled) {
                              runWithAdminLock(
                                `Re-Enroll Face (${emp.name})`,
                                emp.employeeCode,
                                () => setEnrollTarget(emp)
                              );
                              return;
                            }
                            setEnrollTarget(emp);
                          }}
                          className={`w-full inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition cursor-pointer ${
                            needsConsent
                              ? 'bg-[#C98E40] text-[#2C160C] hover:bg-[#D4A359]'
                              : 'bg-[#2C160C] text-[#FBF6EE] hover:bg-[#3E2723]'
                          }`}
                          title={
                            needsConsent
                              ? 'Save consent & immediately launch animated face scanner'
                              : emp.faceEnrolled
                              ? 'Protected by Admin Password + Face lock'
                              : 'Start automatic 6-pose AI face enrollment'
                          }
                        >
                          <ScanFace className={`h-3.5 w-3.5 shrink-0 ${needsConsent ? 'text-[#2C160C]' : 'text-[#D4A359]'}`} />
                          <span className="truncate">
                            {emp.faceEnrolled
                              ? 'Re-Enroll Face'
                              : needsConsent
                              ? 'CONSENT & ENROLL FACE'
                              : 'START FACE ENROLLMENT'}
                          </span>
                        </button>
                      );
                    })()}

                    <div className="flex flex-wrap items-center gap-2 w-full">
                      <button
                        type="button"
                        onClick={() =>
                          runWithAdminLock(
                            `Edit Staff Details (${emp.name})`,
                            emp.employeeCode,
                            () => setEditTarget(emp)
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-[#C98E40]/50 bg-[#FBF6EE] px-2.5 py-2 text-xs font-semibold text-[#6B3E1E] hover:bg-[#F3E7D4] transition cursor-pointer"
                        title={
                          adminSecurity?.configured && !adminSecurity.unlocked
                            ? 'Locked — requires Admin Password (+ Face) to edit'
                            : 'Edit staff details'
                        }
                      >
                        {adminSecurity?.configured && !adminSecurity.unlocked ? (
                          <Lock className="h-3 w-3 shrink-0" />
                        ) : (
                          <Pencil className="h-3 w-3 shrink-0" />
                        )}
                        Edit
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setAutoEnrollAfterConsent(false);
                          setConsentTarget(emp);
                          setConsentForm({
                            consentGranted: emp.biometricConsentGranted,
                            alternativeProcedureRequested: emp.alternativeVerificationAllowed,
                            signedByName: emp.name,
                            notes: '',
                          });
                        }}
                        className="rounded-xl border border-[#3E2723]/20 px-2.5 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#F5ECE0] transition cursor-pointer"
                      >
                        Consent
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleToggleActive(emp)}
                        className="rounded-xl border border-[#3E2723]/20 px-2.5 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#F5ECE0] transition cursor-pointer"
                      >
                        {emp.active ? 'Disable' : 'Enable'}
                      </button>

                      {statusData?.isOwner && emp.faceEnrolled && (
                        <button
                          type="button"
                          onClick={() =>
                            runWithAdminLock(
                              `Delete Biometrics (${emp.name})`,
                              emp.employeeCode,
                              () => setDeleteBioTarget(emp)
                            )
                          }
                          className="rounded-xl border border-rose-200 bg-rose-50 p-2 text-rose-700 hover:bg-rose-100 transition cursor-pointer ml-auto"
                          title="Delete biometric embeddings (Admin lock protected)"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ---------------- TAB 3: MANUAL VERIFICATION QUEUE ---------------- */}
      {!loading && tab === 'review' && (
        <div className="order-3 sm:order-4 grid gap-6 lg:grid-cols-12 min-w-0">
          <div className="lg:col-span-7 space-y-4">
            <div>
              <h2 className="text-base font-bold text-[#2C160C]">
                Pending Verification Queue ({pendingReviews.length})
              </h2>
              <p className="mt-0.5 text-[11px] text-[#6D4C41]">
                Server par sirf 1 latest snapshot per staff/shift save hota hai (auto-replace). Approve ya Reject karte hi extra pending photos automatically delete ho jati hain.
              </p>
            </div>
            {pendingReviews.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-[#3E2723]/20 bg-[#FFFDF9] p-10 text-center text-xs text-[#6D4C41]">
                No scans currently waiting for manual review.
              </div>
            ) : (
              pendingReviews.map((item) => (
                <div
                  key={item.id}
                  className="rounded-3xl border border-amber-300/70 bg-[#FFFDF9] p-5 shadow-sm space-y-3"
                >
                  <div className="flex items-start gap-4">
                    <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-[#EFE5D8] border border-[#3E2723]/10">
                      {item.snapshotDataUrl ? (
                        <img
                          src={item.snapshotDataUrl}
                          alt="Review snapshot"
                          className="h-full w-full object-cover scale-x-[-1]"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[#8B5E2E]">
                          <ShieldAlert className="h-6 w-6" />
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <span className="rounded-lg bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                        {(item.reasonCode || 'MANUAL_REVIEW').replace(/_/g, ' ')}
                      </span>
                      <h3 className="mt-1 text-sm font-bold text-[#2C160C]">
                        {item.candidateEmployeeName || 'Unknown'} ({item.candidateEmployeeCode || '—'}) ·{' '}
                        {item.attendanceType}
                      </h3>
                      <p className="text-xs text-[#6D4C41]">{item.reasonMessage}</p>
                      <p className="mt-1 text-[11px] font-mono text-[#8B5E2E]">
                        {item.createdAtIst} · Dist: {item.matchDistance?.toFixed(3) ?? '—'} · Runner-up:{' '}
                        {item.runnerUpDistance?.toFixed(3) ?? '—'}
                      </p>
                    </div>
                  </div>
                  <input
                    type="text"
                    placeholder="Optional note for Approve • Mandatory reason for Reject (e.g. Photo not clear)…"
                    value={reviewNotes[item.id] || ''}
                    onChange={(e) => setReviewNotes((prev) => ({ ...prev, [item.id]: e.target.value }))}
                    className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#C98E40]"
                  />
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-[#8B5E2E] mr-0.5">
                      Reject reason:
                    </span>
                    {[
                      'Photo not clear',
                      'Wrong person',
                      'Blurry / Low light',
                      'Fake / Screen replay',
                      'Late / Invalid shift',
                    ].map((preset) => {
                      const selected = reviewNotes[item.id] === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() =>
                            setReviewNotes((prev) => ({
                              ...prev,
                              [item.id]: preset,
                            }))
                          }
                          className={`rounded-lg px-2 py-1 text-[10px] font-semibold border transition cursor-pointer ${
                            selected
                              ? 'bg-rose-700 text-white border-rose-700'
                              : 'bg-[#FBF6EE] text-[#4E342E] border-[#3E2723]/15 hover:bg-rose-50 hover:text-rose-800 hover:border-rose-300'
                          }`}
                        >
                          {preset}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => void handleResolveReview(item, 'REJECTED')}
                      className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100 cursor-pointer"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleResolveReview(item, 'APPROVED')}
                      className="rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                    >
                      Approve Attendance
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-3xl border border-[#3E2723]/10 bg-[#FFFDF9] p-5 shadow-sm space-y-4">
              <div>
                <h2 className="text-base font-bold text-[#2C160C]">
                  Manual Override / Alternative Verification
                </h2>
                <p className="text-xs text-[#6D4C41]">
                  Strictly uses trusted server IST time (no backdating). Supports non-consenting staff via alternative Admin-verified procedure.
                </p>
              </div>
              <div className="space-y-3 text-xs">
                <div>
                  <label className="font-semibold text-[#2C160C] block mb-1">Staff Member</label>
                  <select
                    value={manualForm.employeeId}
                    onChange={(e) => setManualForm({ ...manualForm, employeeId: e.target.value })}
                    className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3 py-2"
                  >
                    <option value="">Select active staff…</option>
                    {employees
                      .filter((e) => e.active)
                      .map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.name} ({e.employeeCode})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-[#2C160C] block mb-1">Type</label>
                  <select
                    value={manualForm.attendanceType}
                    onChange={(e) =>
                      setManualForm({ ...manualForm, attendanceType: e.target.value as AttendanceType })
                    }
                    className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3 py-2"
                  >
                    <option value="CHECK_IN">CHECK_IN</option>
                    <option value="CHECK_OUT">CHECK_OUT</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 text-[#4E342E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={manualForm.alternativeNonBiometric}
                    onChange={(e) =>
                      setManualForm({ ...manualForm, alternativeNonBiometric: e.target.checked })
                    }
                  />
                  Mark as Alternative Non-Biometric Verification (for non-consenting staff)
                </label>
                <div>
                  <label className="font-semibold text-[#2C160C] block mb-1">
                    Mandatory Reason (min 10 chars)
                  </label>
                  <textarea
                    rows={3}
                    value={manualForm.reason}
                    onChange={(e) => setManualForm({ ...manualForm, reason: e.target.value })}
                    placeholder="e.g. Verified in person — webcam lighting issue / employee declined biometric consent."
                    className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#C98E40]"
                  />
                </div>
                <button
                  type="button"
                  disabled={manualBusy}
                  onClick={() => void handleManualOverride()}
                  className="w-full rounded-xl bg-[#6B1D3B] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#52152C] disabled:opacity-50 transition cursor-pointer"
                >
                  {manualBusy ? 'Recording…' : 'Record with Server Timestamp & Audit Log'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- TAB 4: REPORTS, PERFORMANCE, PAYROLL & PDF/EXCEL EXPORT ---------------- */}
      {!loading && tab === 'reports' && (
        <div className="order-3 sm:order-4 space-y-5 min-w-0">
          <div className="rounded-3xl border border-[#3E2723]/10 bg-[#FFFDF9] p-5 flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap items-end gap-3 text-xs">
              <div>
                <label className="block font-semibold text-[#2C160C] mb-1">Payroll Month</label>
                <input
                  type="month"
                  value={payrollMonth}
                  onChange={(e) => {
                    const m = e.target.value;
                    setPayrollMonth(m);
                    if (m) void loadPayroll(m);
                  }}
                  className="rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3 py-2 font-semibold"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#2C160C] mb-1">Log From (IST)</label>
                <input
                  type="date"
                  value={reportFrom}
                  onChange={(e) => setReportFrom(e.target.value)}
                  className="rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#2C160C] mb-1">Log To (IST)</label>
                <input
                  type="date"
                  value={reportTo}
                  onChange={(e) => setReportTo(e.target.value)}
                  className="rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3 py-2"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  void loadReports();
                  void loadPayroll();
                }}
                className="rounded-xl border border-[#3E2723]/20 px-4 py-2 font-semibold text-[#2C160C] hover:bg-[#F5ECE0] cursor-pointer"
              >
                Apply Filter
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleExport('csv')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#3E2723]/20 px-3.5 py-2 text-xs font-semibold text-[#2C160C] hover:bg-[#F5ECE0] disabled:opacity-50 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" /> CSV
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleExport('xlsx')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                {exporting ? 'Exporting…' : 'Export Excel (.xlsx)'}
              </button>
              <button
                type="button"
                disabled={exportingPdf}
                onClick={() => void handleExportPdf()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2C160C] px-4 py-2 text-xs font-semibold text-[#FBF6EE] hover:bg-[#3E2723] disabled:opacity-50 cursor-pointer shadow-xs"
              >
                <FileText className="h-3.5 w-3.5 text-[#D4A359]" />
                {exportingPdf ? 'Generating PDF…' : 'Complete PDF Report'}
              </button>
            </div>
          </div>

          {/* Automatic Performance Grade, Leave & Salary Payroll Engine */}
          <div className="rounded-3xl border border-[#3E2723]/10 bg-[#FFFDF9] p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#2C160C] flex items-center gap-2">
                  <Award className="h-4 w-4 text-[#C98E40]" />
                  Auto Performance Grade, Leave Count &amp; Salary Payroll ({payrollReport?.monthKey || payrollMonth})
                </h3>
                <p className="text-xs text-[#6D4C41]">
                  Zero sub-admin needed — leaves auto-count for unmarked working days, grades compute from presence/punctuality/completion/OT, and salary, bonus &amp; cuts update live.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {payrollReport && (
                  <span className="rounded-xl bg-[#FBF6EE] border border-[#C98E40]/30 px-3 py-1.5 text-[11px] font-semibold text-[#6B3E1E]">
                    Working Days: {payrollReport.elapsedWorkingDays}/{payrollReport.workingDaysInMonth}
                  </span>
                )}
                {(statusData?.isOwner || isStoreOwner) && bonusDraft && (
                  <button
                    type="button"
                    onClick={() => setShowBonusRules((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#3E2723]/20 px-3 py-1.5 text-[11px] font-semibold text-[#2C160C] hover:bg-[#F5ECE0] cursor-pointer"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    {showBonusRules ? 'Hide Rules' : 'Bonus & Cut Rules'}
                  </button>
                )}
              </div>
            </div>

            {/* Owner-only Bonus & Deduction Rules Editor */}
            {showBonusRules && bonusDraft && (statusData?.isOwner || isStoreOwner) && (
              <div className="rounded-2xl border border-[#C98E40]/40 bg-[#FBF6EE] p-4 space-y-3 text-xs">
                <p className="font-bold text-[#2C160C]">Automated Salary, Bonus &amp; Leave Deduction Rules (Owner Only)</p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                  <label className="space-y-1">
                    <span className="text-[10px] font-semibold text-[#6D4C41] block">Perfect Bonus (₹)</span>
                    <input
                      type="number"
                      min={0}
                      value={bonusDraft.perfectAttendanceBonus}
                      onChange={(e) => setBonusDraft({ ...bonusDraft, perfectAttendanceBonus: Number(e.target.value || 0) })}
                      className="w-full rounded-lg border border-[#3E2723]/20 bg-white px-2.5 py-1.5 font-mono"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-semibold text-[#6D4C41] block">Max Late Days</span>
                    <input
                      type="number"
                      min={0}
                      value={bonusDraft.maxLateDaysForBonus}
                      onChange={(e) => setBonusDraft({ ...bonusDraft, maxLateDaysForBonus: Number(e.target.value || 0) })}
                      className="w-full rounded-lg border border-[#3E2723]/20 bg-white px-2.5 py-1.5 font-mono"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-semibold text-[#6D4C41] block">Late Penalty (₹)</span>
                    <input
                      type="number"
                      min={0}
                      value={bonusDraft.latePenaltyPerIncident}
                      onChange={(e) => setBonusDraft({ ...bonusDraft, latePenaltyPerIncident: Number(e.target.value || 0) })}
                      className="w-full rounded-lg border border-[#3E2723]/20 bg-white px-2.5 py-1.5 font-mono"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-semibold text-[#6D4C41] block">Absent Cut Factor</span>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      value={bonusDraft.absentDeductionPerDayFactor}
                      onChange={(e) => setBonusDraft({ ...bonusDraft, absentDeductionPerDayFactor: Number(e.target.value || 0) })}
                      className="w-full rounded-lg border border-[#3E2723]/20 bg-white px-2.5 py-1.5 font-mono"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-semibold text-[#6D4C41] block">Half-Day Cut Factor</span>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      value={bonusDraft.halfDayDeductionFactor}
                      onChange={(e) => setBonusDraft({ ...bonusDraft, halfDayDeductionFactor: Number(e.target.value || 0) })}
                      className="w-full rounded-lg border border-[#3E2723]/20 bg-white px-2.5 py-1.5 font-mono"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-semibold text-[#6D4C41] block">OT Multiplier (×)</span>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      value={bonusDraft.overtimeHourlyRateMultiplier}
                      onChange={(e) => setBonusDraft({ ...bonusDraft, overtimeHourlyRateMultiplier: Number(e.target.value || 0) })}
                      className="w-full rounded-lg border border-[#3E2723]/20 bg-white px-2.5 py-1.5 font-mono"
                    />
                  </label>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={savingBonus}
                    onClick={() => void handleSaveBonusPolicy()}
                    className="rounded-xl bg-[#2C160C] px-4 py-2 text-xs font-bold text-[#FBF6EE] hover:bg-[#3E2723] disabled:opacity-50 cursor-pointer"
                  >
                    {savingBonus ? 'Saving…' : 'Save Rules & Recalculate'}
                  </button>
                </div>
              </div>
            )}

            {/* Payroll KPI Strip */}
            {payrollReport && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                <div className="rounded-2xl border border-[#3E2723]/10 bg-[#FBF6EE]/70 p-3.5">
                  <p className="text-[10px] font-semibold uppercase text-[#6D4C41]">Active Staff</p>
                  <p className="mt-1 text-xl font-bold text-[#2C160C]">{payrollReport.summary.totalStaff}</p>
                </div>
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                  <p className="text-[10px] font-semibold uppercase text-emerald-800">Avg Score</p>
                  <p className="mt-1 text-xl font-bold text-emerald-700">{payrollReport.summary.avgScore}%</p>
                </div>
                <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5">
                  <p className="text-[10px] font-semibold uppercase text-rose-800">Auto-Leave Days</p>
                  <p className="mt-1 text-xl font-bold text-rose-700">{payrollReport.summary.totalAutoLeaveDays}</p>
                </div>
                <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
                  <p className="text-[10px] font-semibold uppercase text-amber-800">Bonus + OT Pay</p>
                  <p className="mt-1 text-xl font-bold text-amber-800">
                    ₹{Math.round(payrollReport.summary.totalBonusAndOt).toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#2C160C]/20 bg-[#2C160C] p-3.5 text-[#FBF6EE]">
                  <p className="text-[10px] font-semibold uppercase text-[#D4A359]">Net Payable Payroll</p>
                  <p className="mt-1 text-xl font-bold">
                    ₹{Math.round(payrollReport.summary.totalNetPay).toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
            )}

            {/* Performance & Payroll Table */}
            <div className="overflow-x-auto rounded-2xl border border-[#3E2723]/10">
              <table className="min-w-full text-left text-xs">
                <thead className="bg-[#FBF6EE] text-[#4E342E] uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="px-3.5 py-2.5">Staff</th>
                    <th className="px-3.5 py-2.5">Present / Both</th>
                    <th className="px-3.5 py-2.5">Auto Leave</th>
                    <th className="px-3.5 py-2.5">Late / OT</th>
                    <th className="px-3.5 py-2.5">Grade</th>
                    <th className="px-3.5 py-2.5 text-right">Base Salary</th>
                    <th className="px-3.5 py-2.5 text-right">Bonus + OT</th>
                    <th className="px-3.5 py-2.5 text-right">Deductions</th>
                    <th className="px-3.5 py-2.5 text-right">Net Pay</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#3E2723]/10">
                  {!payrollReport || payrollReport.rows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-[#6D4C41]">
                        {payrollReport
                          ? 'No active staff found for payroll calculation.'
                          : 'Loading automated performance & payroll summary…'}
                      </td>
                    </tr>
                  ) : (
                    payrollReport.rows.map((row) => (
                      <tr key={row.employeeId} className="hover:bg-[#FBF6EE]/60">
                        <td className="px-3.5 py-2.5">
                          <div className="font-semibold text-[#2C160C]">{row.name}</div>
                          <div className="font-mono text-[10px] text-[#6D4C41]">
                            {row.employeeCode} · {row.outletName}
                          </div>
                        </td>
                        <td className="px-3.5 py-2.5 whitespace-nowrap">
                          <span className="font-bold text-emerald-700">{row.presentDays}d</span>
                          <span className="text-[#6D4C41]"> / {row.completedBothDays} full</span>
                        </td>
                        <td className="px-3.5 py-2.5 whitespace-nowrap">
                          <span className={`font-bold ${row.autoAbsentLeaveDays > 0 ? 'text-rose-700' : 'text-[#6D4C41]'}`}>
                            {row.autoAbsentLeaveDays}d
                          </span>
                          {row.approvedLeaveDays > 0 && (
                            <span className="text-[10px] text-[#6D4C41]"> (+{row.approvedLeaveDays} appr.)</span>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 whitespace-nowrap text-[11px]">
                          {row.lateDays > 0 && <span className="text-amber-700 mr-1.5">{row.lateDays} late</span>}
                          {row.overtimeMinutes > 0 && <span className="text-emerald-700">{row.overtimeMinutes}m OT</span>}
                          {row.lateDays === 0 && row.overtimeMinutes === 0 && 'On Time'}
                        </td>
                        <td className="px-3.5 py-2.5 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold ${gradeBadgeClass(row.grade)}`}>
                            {row.grade}
                          </span>
                          <span className="ml-1.5 font-mono text-[10px] text-[#6D4C41]">{row.performanceScore}%</span>
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono">
                          ₹{Math.round(row.baseMonthlySalary).toLocaleString('en-IN')}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono text-emerald-700">
                          +₹{Math.round(row.attendanceBonus + row.overtimePay + row.extraIncentives).toLocaleString('en-IN')}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono text-rose-700">
                          -₹{Math.round(row.totalDeductions).toLocaleString('en-IN')}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono font-bold text-[#2C160C]">
                          ₹{Math.round(row.netPay).toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="text-xs font-bold text-[#2C160C] px-1">
            Detailed Attendance Verification Logs ({records.length})
          </div>

          <div className="overflow-x-auto rounded-3xl border border-[#3E2723]/10 bg-[#FFFDF9] shadow-sm">
            <table className="min-w-full text-left text-xs">
              <thead className="bg-[#FBF6EE] text-[#4E342E] uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="px-4 py-3">Date / Time (IST)</th>
                  <th className="px-4 py-3">Staff</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Method &amp; Status</th>
                  <th className="px-4 py-3">Confidence</th>
                  <th className="px-4 py-3">Late / Early / OT</th>
                  <th className="px-4 py-3">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#3E2723]/10">
                {records.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-[#6D4C41]">
                      No attendance records found for this date range.
                    </td>
                  </tr>
                ) : (
                  records.map((r) => (
                    <tr key={r.id} className="hover:bg-[#FBF6EE]/60">
                      <td className="px-4 py-3 font-mono whitespace-nowrap">
                        <div className="font-semibold text-[#2C160C]">{r.dateKeyIst}</div>
                        <div className="text-[10px] text-[#6D4C41]">{r.serverTimestampIst}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#2C160C]">{r.employeeName}</div>
                        <div className="text-[10px] text-[#6D4C41]">
                          {r.employeeCode} · {r.department}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-semibold">{(r.attendanceType || 'CHECK_IN').replace('_', '-')}</td>
                      <td className="px-4 py-3">
                        {r.isLegacyRecord ? (
                          <span className="inline-block rounded-lg bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-800">
                            LEGACY WHATSAPP VERIFIED ATTENDANCE
                          </span>
                        ) : (
                          <span
                            className={`inline-block rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                              r.verificationMethod === 'FACE_RECOGNITION'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {r.verificationMethod} · {r.status}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {r.confidencePct !== null ? `${r.confidencePct}%` : '—'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-[11px]">
                        {r.lateMinutes > 0 && <span className="text-amber-700 mr-2">Late {r.lateMinutes}m</span>}
                        {r.earlyDepartureMinutes > 0 && (
                          <span className="text-rose-700 mr-2">Early {r.earlyDepartureMinutes}m</span>
                        )}
                        {r.overtimeMinutes > 0 && (
                          <span className="text-emerald-700">OT {r.overtimeMinutes}m</span>
                        )}
                        {!r.lateMinutes && !r.earlyDepartureMinutes && !r.overtimeMinutes && 'On Time'}
                      </td>
                      <td className="px-4 py-3 text-[11px] text-[#6D4C41] max-w-xs truncate">
                        {r.reason || '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ---------------- TAB 5: REGISTERED PC ---------------- */}
      {!loading && tab === 'device' && (
        <div className="order-3 sm:order-4 space-y-4 min-w-0">
          <div className="rounded-3xl border border-[#3E2723]/10 bg-[#FFFDF9] p-5 space-y-4">
            <div>
              <h2 className="text-base font-bold text-[#2C160C]">Authorized Attendance Admin PC</h2>
              <p className="text-xs text-[#6D4C41]">
                Bind face recognition attendance operations strictly to this official in-store PC using a server-issued cryptographic token.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="text"
                value={newDeviceLabel}
                onChange={(e) => setNewDeviceLabel(e.target.value)}
                placeholder="PC label (e.g. Main Counter Admin PC)"
                className="flex-1 min-w-[220px] rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={() => void handleRegisterDevice()}
                className="rounded-xl bg-[#2C160C] px-4 py-2 text-xs font-semibold text-[#FBF6EE] hover:bg-[#3E2723] cursor-pointer"
              >
                Register &amp; Pair This PC
              </button>
            </div>

            <div className="space-y-2 pt-2">
              {pcDevices.length === 0 ? (
                <p className="text-xs text-[#6D4C41]">
                  No PC registered yet. (Until one is registered, Admin browser access is allowed; once registered, only paired PC tokens may submit scans.)
                </p>
              ) : (
                pcDevices.map((d) => (
                  <div
                    key={d.deviceId}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#3E2723]/10 bg-[#FBF6EE]/70 px-4 py-3 text-xs"
                  >
                    <div>
                      <p className="font-bold text-[#2C160C]">
                        {d.label}{' '}
                        {localPairing?.deviceId === d.deviceId && (
                          <span className="ml-2 rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] text-emerald-800">
                            This PC
                          </span>
                        )}
                      </p>
                      <p className="font-mono text-[11px] text-[#6D4C41]">
                        {d.deviceId} · Token prefix {d.tokenPrefix}… · {d.status}
                      </p>
                    </div>
                    {statusData?.isOwner && (
                      <div className="flex items-center gap-2">
                        {d.status !== 'ACTIVE' && (
                          <button
                            type="button"
                            onClick={() => void handleDeviceStatus(d.deviceId, 'ACTIVE')}
                            className="rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                          >
                            Activate
                          </button>
                        )}
                        {d.status === 'ACTIVE' && (
                          <button
                            type="button"
                            onClick={() => void handleDeviceStatus(d.deviceId, 'SUSPENDED')}
                            className="rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                          >
                            Suspend
                          </button>
                        )}
                        {d.status !== 'REVOKED' && (
                          <button
                            type="button"
                            onClick={() => void handleDeviceStatus(d.deviceId, 'REVOKED')}
                            className="rounded-lg bg-rose-700 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                          >
                            Revoke
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ---------------- TAB 6: BIOMETRIC SETTINGS & SHIFTS ---------------- */}
      {!loading && tab === 'settings' && policyDraft && (
        <div className="order-3 sm:order-4 grid gap-6 lg:grid-cols-2 min-w-0">
          <div className="rounded-3xl border border-[#3E2723]/10 bg-[#FFFDF9] p-5 space-y-4">
            <h2 className="text-base font-bold text-[#2C160C]">Recognition &amp; Liveness Policy</h2>
            <p className="text-[11px] text-[#6D4C41]">
              Model: <strong>{FACE_MODEL_NAME}</strong> ({FACE_MODEL_LICENSE})
            </p>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label>
                <span className="font-semibold block mb-1">Max Match Distance (auto-confirm)</span>
                <input
                  type="number"
                  step="0.01"
                  value={policyDraft.matchDistanceThreshold}
                  onChange={(e) =>
                    setPolicyDraft({ ...policyDraft, matchDistanceThreshold: Number(e.target.value) })
                  }
                  className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3 py-2"
                />
              </label>
              <label>
                <span className="font-semibold block mb-1">Review Distance Limit</span>
                <input
                  type="number"
                  step="0.01"
                  value={policyDraft.reviewDistanceThreshold}
                  onChange={(e) =>
                    setPolicyDraft({ ...policyDraft, reviewDistanceThreshold: Number(e.target.value) })
                  }
                  className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3 py-2"
                />
              </label>
              <label>
                <span className="font-semibold block mb-1">Ambiguity Margin (similar faces)</span>
                <input
                  type="number"
                  step="0.01"
                  value={policyDraft.ambiguityMargin}
                  onChange={(e) =>
                    setPolicyDraft({ ...policyDraft, ambiguityMargin: Number(e.target.value) })
                  }
                  className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3 py-2"
                />
              </label>
              <label>
                <span className="font-semibold block mb-1">Cooldown Seconds</span>
                <input
                  type="number"
                  value={policyDraft.recognitionCooldownSeconds}
                  onChange={(e) =>
                    setPolicyDraft({ ...policyDraft, recognitionCooldownSeconds: Number(e.target.value) })
                  }
                  className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3 py-2"
                />
              </label>
              <label>
                <span className="font-semibold block mb-1">Retention Days</span>
                <input
                  type="number"
                  value={policyDraft.biometricRetentionDays}
                  onChange={(e) =>
                    setPolicyDraft({ ...policyDraft, biometricRetentionDays: Number(e.target.value) })
                  }
                  className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3 py-2"
                />
              </label>
              <label>
                <span className="font-semibold block mb-1">Min Cosine Similarity</span>
                <input
                  type="number"
                  step="0.01"
                  value={policyDraft.minCosineSimilarity}
                  onChange={(e) =>
                    setPolicyDraft({ ...policyDraft, minCosineSimilarity: Number(e.target.value) })
                  }
                  className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3 py-2"
                />
              </label>
            </div>
            <div className="space-y-2 text-xs text-[#3E2723]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={policyDraft.requireLivenessBlinkOrMotion}
                  onChange={(e) =>
                    setPolicyDraft({ ...policyDraft, requireLivenessBlinkOrMotion: e.target.checked })
                  }
                />
                Require eye blink or head movement before auto-confirmation
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={policyDraft.requireBiometricConsent}
                  onChange={(e) =>
                    setPolicyDraft({ ...policyDraft, requireBiometricConsent: e.target.checked })
                  }
                />
                Require documented biometric consent prior to face enrollment
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={policyDraft.allowAlternativeNonBiometric}
                  onChange={(e) =>
                    setPolicyDraft({ ...policyDraft, allowAlternativeNonBiometric: e.target.checked })
                  }
                />
                Allow alternative Admin-verified attendance for non-consenting employees
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={policyDraft.enableOfflineQueue}
                  onChange={(e) =>
                    setPolicyDraft({ ...policyDraft, enableOfflineQueue: e.target.checked })
                  }
                />
                Enable local offline queue (marked unconfirmed until server sync)
              </label>
            </div>
            <button
              type="button"
              disabled={savingPolicy || !statusData?.isOwner}
              onClick={() => void handleSavePolicy()}
              className="rounded-xl bg-[#2C160C] px-4 py-2.5 text-xs font-semibold text-[#FBF6EE] hover:bg-[#3E2723] disabled:opacity-50 cursor-pointer"
            >
              {savingPolicy ? 'Saving…' : 'Save Biometric Policy'}
            </button>
          </div>

          <div className="space-y-4">
            {(statusData?.schedules || []).map((sched) => (
              <div
                key={sched.id}
                className="rounded-3xl border border-[#3E2723]/10 bg-[#FFFDF9] p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#2C160C]">{sched.name}</h3>
                  <span className="text-[11px] font-mono text-[#8B5E2E]">
                    {sched.shiftStartIst} – {sched.shiftEndIst} IST
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs text-[#4E342E]">
                  <div>Late grace: {sched.lateGraceMinutes} min</div>
                  <div>Early leave grace: {sched.earlyDepartureGraceMinutes} min</div>
                  <div>Half-day after: {sched.halfDayThresholdMinutes} min</div>
                  <div>OT trigger: {sched.overtimeStartsAfterMinutes} min</div>
                </div>
                {statusData?.isOwner && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleSaveSchedule({
                        ...sched,
                        lateGraceMinutes: sched.lateGraceMinutes === 10 ? 15 : 10,
                      })
                    }
                    className="rounded-xl border border-[#3E2723]/20 px-3 py-1.5 text-[11px] font-semibold text-[#2C160C] hover:bg-[#F5ECE0] cursor-pointer"
                  >
                    Toggle Late Grace (10m / 15m)
                  </button>
                )}
              </div>
            ))}

            <div className="rounded-3xl border border-[#C98E40]/35 bg-[#FBF6EE] p-5 text-xs text-[#4E342E] space-y-2">
              <h3 className="text-sm font-bold text-[#2C160C]">Privacy &amp; Data Governance Notice</h3>
              <p>
                Facial embeddings (128-D numeric vectors) are encrypted at rest with AES-256-GCM and used
                solely for workplace attendance verification. Raw enrollment photos are NOT permanently stored.
                Staff may withdraw consent at any time — withdrawal deletes stored biometric vectors immediately
                and enables the alternative Admin-verified attendance procedure.
              </p>
              <p className="text-[11px] text-[#6D4C41]">
                {statusData?.environmentNote}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- TAB 7: AUDIT LOGS & SECURITY ALERTS ---------------- */}
      {!loading && tab === 'audit' && (
        <div className="order-3 sm:order-4 space-y-6 min-w-0">
          {/* Intrusion & Failed Admin Access Evidence Panel */}
          <div className="rounded-3xl border border-rose-200 bg-[#FFFDF9] p-5 space-y-3 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-rose-900 flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-rose-600" />
                  Security Alerts &amp; Forced-Access Records ({securityIncidents.length})
                </h2>
                <p className="text-[11px] text-[#6D4C41]">
                  Every wrong password, Admin Face mismatch, lockout, and blocked edit is automatically recorded with exact IST time and live webcam photo (when active).
                </p>
              </div>
              <div className="flex items-center gap-2">
                {(adminSecurity?.unreadAlertCount || 0) > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleAcknowledgeSecurityAlerts()}
                    className="rounded-xl bg-rose-700 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-rose-800 cursor-pointer"
                  >
                    Mark All Reviewed
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    pendingProtectedActionRef.current = null;
                    setSecurityModalAction('Manage Admin Security Vault');
                    setSecurityModalTarget(undefined);
                    setSecurityModalOpen(true);
                  }}
                  className="rounded-xl border border-[#3E2723]/20 px-3 py-1.5 text-[11px] font-semibold text-[#2C160C] hover:bg-[#F5ECE0] cursor-pointer"
                >
                  {adminSecurity?.configured ? 'Manage Lock / Admin Face' : 'Setup Admin Lock'}
                </button>
              </div>
            </div>

            {securityIncidents.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-[#3E2723]/20 bg-[#FBF6EE]/60 py-6 text-center text-xs text-[#6D4C41]">
                No security events recorded yet. All unauthorized attempts will appear here automatically with photo evidence.
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2 max-h-[420px] overflow-y-auto pr-1">
                {securityIncidents.map((inc) => (
                  <div
                    key={inc.id}
                    className={`rounded-2xl border p-3.5 text-xs flex gap-3 ${
                      inc.severity === 'CRITICAL'
                        ? 'border-rose-300 bg-rose-50/70'
                        : inc.severity === 'WARNING'
                        ? 'border-amber-300 bg-amber-50/70'
                        : 'border-emerald-200 bg-emerald-50/40'
                    }`}
                  >
                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#3E2723]/15 bg-[#1F120C] flex items-center justify-center">
                      {inc.snapshotDataUrl ? (
                        <img
                          src={inc.snapshotDataUrl}
                          alt="Security capture"
                          className="h-full w-full object-cover scale-x-[-1]"
                        />
                      ) : (
                        <ShieldAlert
                          className={`h-6 w-6 ${
                            inc.severity === 'CRITICAL'
                              ? 'text-rose-400'
                              : inc.severity === 'WARNING'
                              ? 'text-amber-300'
                              : 'text-emerald-300'
                          }`}
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                            inc.severity === 'CRITICAL'
                              ? 'bg-rose-700 text-white'
                              : inc.severity === 'WARNING'
                              ? 'bg-amber-600 text-white'
                              : 'bg-emerald-700 text-white'
                          }`}
                        >
                          {(inc.incidentType || 'SECURITY_EVENT').replace(/_/g, ' ')}
                        </span>
                        <span className="font-mono text-[10px] text-[#5D4037]">
                          {inc.serverTimestampIst}
                        </span>
                      </div>
                      <p className="font-semibold text-[#2C160C] leading-snug">{inc.message}</p>
                      <p className="text-[10px] text-[#6D4C41] truncate">
                        Action: {inc.attemptedAction} · Actor: {inc.actorEmail}
                        {inc.faceConfidencePct !== null && inc.faceConfidencePct !== undefined
                          ? ` · Face Conf: ${inc.faceConfidencePct}%`
                          : ''}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border border-[#3E2723]/10 bg-[#FFFDF9] p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#2C160C]">Immutable Audit Trail</h2>
            <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
              {auditLogs.map((a) => (
                <div key={a.id} className="rounded-xl bg-[#FBF6EE] border border-[#3E2723]/10 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#6B1D3B]">{a.action}</span>
                    <span className="font-mono text-[10px] text-[#6D4C41]">
                      {new Date(a.serverTimestampIso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                    </span>
                  </div>
                  <p className="mt-1 text-[#2C160C]">{a.summary}</p>
                  <p className="mt-0.5 text-[10px] text-[#6D4C41]">Actor: {a.actorEmail} ({a.actorRole})</p>
                </div>
              ))}
              {auditLogs.length === 0 && (
                <p className="text-xs text-[#6D4C41] py-6 text-center">No audit entries yet.</p>
              )}
            </div>
          </div>

          <div className="rounded-3xl border border-[#3E2723]/10 bg-[#FFFDF9] p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#2C160C]">Face Verification &amp; Consent Logs</h2>
            <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
              {logs.map((l) => (
                <div key={l.id} className="rounded-xl bg-[#FBF6EE] border border-[#3E2723]/10 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-bold ${
                        l.result === 'SUCCESS'
                          ? 'text-emerald-700'
                          : l.result === 'REVIEW'
                          ? 'text-amber-700'
                          : 'text-rose-700'
                      }`}
                    >
                      {l.step}
                    </span>
                    <span className="font-mono text-[10px] text-[#6D4C41]">
                      {new Date(l.createdAtIso).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })}
                    </span>
                  </div>
                  <p className="mt-1 text-[#2C160C]">{l.message}</p>
                </div>
              ))}
              {consents.length > 0 && (
                <div className="pt-2 border-t border-[#3E2723]/10">
                  <p className="text-[11px] font-bold text-[#2C160C] mb-1.5">
                    Consent History ({consents.length})
                  </p>
                  {consents.slice(0, 6).map((c) => (
                    <p key={c.id} className="text-[11px] text-[#4E342E]">
                      • {c.employeeName}: {c.consentGranted ? 'GRANTED' : 'REVOKED'} ({c.noticeVersion})
                    </p>
                  ))}
                </div>
              )}
            </div>
          </div>
          </div>
        </div>
      )}

      {/* ---------------- MODALS ---------------- */}
      {showAddStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
          <div className="w-full max-w-4xl max-h-[92vh] overflow-hidden rounded-3xl bg-[#FFFDF9] border border-[#3E2723]/15 shadow-2xl flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between bg-[#2C160C] px-6 py-4 text-[#FBF6EE] shrink-0">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#D4A359]">
                  Staff &amp; Outlet Onboarding
                </p>
                <h3 className="text-lg font-bold">Add Staff Member to Face Attendance</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddStaff(false)}
                className="rounded-xl p-2 text-[#FBF6EE]/75 hover:bg-white/10 hover:text-white transition cursor-pointer"
                aria-label="Close Add Staff modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Responsive 2-column body */}
            <div className="grid flex-1 overflow-y-auto lg:grid-cols-12">
              {/* LEFT: Existing Staff List (Store Staff + Already Added) */}
              <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-[#3E2723]/10 bg-[#FBF6EE]/75 p-5 flex flex-col gap-3">
                <div className="flex items-center gap-1.5 rounded-xl bg-[#EFE5D8]/80 p-1 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setStaffModalListTab('store')}
                    className={`flex-1 rounded-lg px-2.5 py-1.5 transition cursor-pointer ${
                      staffModalListTab === 'store'
                        ? 'bg-[#2C160C] text-[#FBF6EE]'
                        : 'text-[#4E342E] hover:bg-white/60'
                    }`}
                  >
                    Store Staff ({omsStaff.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStaffModalListTab('added')}
                    className={`flex-1 rounded-lg px-2.5 py-1.5 transition cursor-pointer ${
                      staffModalListTab === 'added'
                        ? 'bg-[#2C160C] text-[#FBF6EE]'
                        : 'text-[#4E342E] hover:bg-white/60'
                    }`}
                  >
                    Already Added ({employees.length})
                  </button>
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8B5E2E]" />
                  <input
                    type="text"
                    value={staffModalSearch}
                    onChange={(e) => setStaffModalSearch(e.target.value)}
                    placeholder={
                      staffModalListTab === 'store'
                        ? 'Search existing store staff…'
                        : 'Search attendance staff…'
                    }
                    className="w-full rounded-xl border border-[#3E2723]/15 bg-[#FFFDF9] pl-9 pr-3 py-2 text-xs text-[#2C160C] focus:outline-none focus:ring-2 focus:ring-[#C98E40]"
                  />
                </div>

                <p className="text-[11px] text-[#6D4C41]">
                  {staffModalListTab === 'store'
                    ? 'Tap any existing staff member below to auto-fill Name, Role, Outlet, Contact & Unique Staff ID.'
                    : 'These staff members already have attendance profiles.'}
                </p>

                <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                  {staffModalListTab === 'store' ? (
                    (() => {
                      const q = staffModalSearch.trim().toLowerCase();
                      const list = omsStaff.filter(
                        (m) =>
                          !q ||
                          m.name.toLowerCase().includes(q) ||
                          m.role.toLowerCase().includes(q) ||
                          m.outletName.toLowerCase().includes(q) ||
                          (m.email || '').toLowerCase().includes(q)
                      );
                      if (!list.length) {
                        return (
                          <div className="rounded-2xl border border-dashed border-[#3E2723]/20 bg-[#FFFDF9] p-5 text-center text-xs text-[#6D4C41]">
                            No store staff found matching your search. You can still type a new profile on the right.
                          </div>
                        );
                      }
                      return list.map((m) => {
                        const existing = isStoreStaffAdded(m);
                        const isSelected = newStaff.linkedStaffId === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            disabled={Boolean(existing)}
                            onClick={() => handleSelectExistingStaff(m)}
                            className={`w-full text-left rounded-2xl border p-3 transition ${
                              existing
                                ? 'border-emerald-200/80 bg-emerald-50/50 opacity-75 cursor-not-allowed'
                                : isSelected
                                ? 'border-[#C98E40] bg-[#FFFDF9] ring-2 ring-[#C98E40]/40 cursor-pointer'
                                : 'border-[#3E2723]/12 bg-[#FFFDF9] hover:border-[#C98E40]/70 hover:shadow-sm cursor-pointer'
                            }`}
                          >
                            <div className="flex items-start gap-2.5">
                              <div className="h-9 w-9 shrink-0 overflow-hidden rounded-xl bg-[#2C160C] text-[#D4A359] flex items-center justify-center text-xs font-bold">
                                {m.avatarUrl ? (
                                  <img src={m.avatarUrl} alt={m.name} className="h-full w-full object-cover" />
                                ) : (
                                  m.name
                                    .split(/\s+/)
                                    .slice(0, 2)
                                    .map((p) => p[0]?.toUpperCase() || '')
                                    .join('')
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-xs font-bold text-[#2C160C] truncate">{m.name}</p>
                                  <span
                                    className={`shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-bold ${
                                      existing
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : isSelected
                                        ? 'bg-[#2C160C] text-[#D4A359]'
                                        : 'bg-[#FBF6EE] text-[#8B5E2E] border border-[#C98E40]/30'
                                    }`}
                                  >
                                    {existing
                                      ? `Added · ${existing.employeeCode}`
                                      : isSelected
                                      ? 'Selected'
                                      : 'Use'}
                                  </span>
                                </div>
                                <p className="text-[11px] text-[#6D4C41] truncate">{m.role}</p>
                                <p className="text-[10px] text-[#8B5E2E] truncate flex items-center gap-1 mt-0.5">
                                  <Building2 className="h-3 w-3 shrink-0" />
                                  {m.outletName}
                                </p>
                              </div>
                            </div>
                          </button>
                        );
                      });
                    })()
                  ) : (
                    (() => {
                      const q = staffModalSearch.trim().toLowerCase();
                      const list = employees.filter(
                        (e) =>
                          !q ||
                          e.name.toLowerCase().includes(q) ||
                          e.employeeCode.toLowerCase().includes(q) ||
                          e.outletName.toLowerCase().includes(q) ||
                          e.department.toLowerCase().includes(q)
                      );
                      if (!list.length) {
                        return (
                          <div className="rounded-2xl border border-dashed border-[#3E2723]/20 bg-[#FFFDF9] p-5 text-center text-xs text-[#6D4C41]">
                            No attendance staff profiles added yet.
                          </div>
                        );
                      }
                      return list.map((e) => (
                        <div
                          key={e.id}
                          className="rounded-2xl border border-[#3E2723]/12 bg-[#FFFDF9] p-3 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-bold text-[#2C160C] truncate">{e.name}</p>
                            <span className="font-mono text-[10px] font-bold text-[#8B5E2E] shrink-0">
                              {e.employeeCode}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#6D4C41] truncate">
                            {e.designation} · {e.department}
                          </p>
                          <div className="mt-1 flex items-center justify-between text-[10px]">
                            <span className="text-[#8B5E2E] truncate">{e.outletName}</span>
                            <span
                              className={`shrink-0 font-bold ${
                                e.faceEnrolled ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {e.faceEnrolled ? `Enrolled (${e.enrolledSampleCount})` : 'Pending Face'}
                            </span>
                          </div>
                        </div>
                      ));
                    })()
                  )}
                </div>
              </div>

              {/* RIGHT: Smart Detailed Form */}
              <div className="lg:col-span-7 p-6 space-y-4">
                {newStaff.linkedStaffId && (
                  <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#C98E40]/40 bg-[#FBF6EE] px-3.5 py-2 text-[11px] text-[#2C160C]">
                    <span className="flex items-center gap-1.5 font-medium">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      Auto-filled from existing store staff profile
                    </span>
                    <button
                      type="button"
                      onClick={() => setNewStaff((p) => ({ ...p, linkedStaffId: '' }))}
                      className="font-semibold text-[#8B5E2E] hover:underline cursor-pointer"
                    >
                      Unlink
                    </button>
                  </div>
                )}

                <div className="grid gap-3.5 sm:grid-cols-2 text-xs">
                  {/* Full Name */}
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-[#2C160C] mb-1">
                      Full Name <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Mustafa Khan"
                      value={newStaff.name}
                      onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })}
                      className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3.5 py-2.5 text-[#2C160C] focus:outline-none focus:ring-2 focus:ring-[#C98E40]"
                    />
                  </div>

                  {/* Unique Staff ID (Auto-generated) */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-[#2C160C]">
                        Unique Staff ID <span className="text-rose-600">*</span>
                      </label>
                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800">
                        {codeManuallyEdited ? 'CUSTOM' : 'AUTO'}
                      </span>
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        placeholder="OMS-01-001"
                        value={newStaff.employeeCode}
                        onChange={(e) => {
                          setCodeManuallyEdited(true);
                          setNewStaff({
                            ...newStaff,
                            employeeCode: e.target.value.toUpperCase(),
                          });
                        }}
                        className={`flex-1 min-w-0 rounded-xl border px-3 py-2.5 font-mono font-semibold text-[#2C160C] focus:outline-none focus:ring-2 ${
                          duplicateIdMatch
                            ? 'border-rose-400 bg-rose-50 focus:ring-rose-300'
                            : 'border-[#3E2723]/20 bg-[#FBF6EE] focus:ring-[#C98E40]'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setCodeManuallyEdited(false);
                          setNewStaff((p) => ({
                            ...p,
                            employeeCode: generateUniqueStaffId(p.outletName),
                          }));
                        }}
                        title="Auto-generate next unique ID"
                        className="inline-flex items-center gap-1 rounded-xl border border-[#C98E40]/50 bg-[#FBF6EE] px-2.5 py-2 text-[11px] font-bold text-[#6B3E1E] hover:bg-[#F3E7D4] cursor-pointer shrink-0"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Auto
                      </button>
                    </div>
                    {duplicateIdMatch && (
                      <p className="mt-1 text-[10px] font-semibold text-rose-700">
                        Already assigned to {duplicateIdMatch.name}. Click Auto for a new ID.
                      </p>
                    )}
                  </div>

                  {/* Outlet Dropdown */}
                  <div>
                    <label className="block text-[11px] font-semibold text-[#2C160C] mb-1">
                      Outlet / Branch <span className="text-rose-600">*</span>
                    </label>
                    <select
                      value={newStaff.outletName}
                      onChange={(e) => {
                        const nextOutlet = e.target.value;
                        setNewStaff((prev) => ({
                          ...prev,
                          outletName: nextOutlet,
                          employeeCode: codeManuallyEdited
                            ? prev.employeeCode
                            : generateUniqueStaffId(nextOutlet),
                        }));
                      }}
                      className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3 py-2.5 text-[#2C160C] focus:outline-none focus:ring-2 focus:ring-[#C98E40]"
                    >
                      {outlets.length > 0 ? (
                        outlets.map((o) => (
                          <option key={o.id} value={o.name}>
                            {o.code ? `[${o.code}] ` : ''}
                            {o.name}
                          </option>
                        ))
                      ) : (
                        <option
                          value={
                            statusData?.businessSettings.outletName ||
                            'Renukoot Flagship (Hindalco Mall)'
                          }
                        >
                          {statusData?.businessSettings.outletName ||
                            'Renukoot Flagship (Hindalco Mall)'}
                        </option>
                      )}
                    </select>
                  </div>

                  {/* Department */}
                  <div>
                    <label className="block text-[11px] font-semibold text-[#2C160C] mb-1">
                      Department
                    </label>
                    <input
                      type="text"
                      list="oms-dept-presets"
                      value={newStaff.department}
                      onChange={(e) => setNewStaff({ ...newStaff, department: e.target.value })}
                      className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3 py-2.5 text-[#2C160C] focus:outline-none focus:ring-2 focus:ring-[#C98E40]"
                    />
                    <datalist id="oms-dept-presets">
                      {DEPARTMENT_PRESETS.map((d) => (
                        <option key={d} value={d} />
                      ))}
                    </datalist>
                  </div>

                  {/* Designation */}
                  <div>
                    <label className="block text-[11px] font-semibold text-[#2C160C] mb-1">
                      Designation / Role
                    </label>
                    <input
                      type="text"
                      list="oms-desig-presets"
                      value={newStaff.designation}
                      onChange={(e) => setNewStaff({ ...newStaff, designation: e.target.value })}
                      className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3 py-2.5 text-[#2C160C] focus:outline-none focus:ring-2 focus:ring-[#C98E40]"
                    />
                    <datalist id="oms-desig-presets">
                      {DESIGNATION_PRESETS.map((d) => (
                        <option key={d} value={d} />
                      ))}
                    </datalist>
                  </div>

                  {/* Shift Schedule */}
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-[#2C160C] mb-1">
                      Assigned Shift Schedule
                    </label>
                    <select
                      value={newStaff.scheduleId}
                      onChange={(e) => setNewStaff({ ...newStaff, scheduleId: e.target.value })}
                      className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3 py-2.5 text-[#2C160C] focus:outline-none focus:ring-2 focus:ring-[#C98E40]"
                    >
                      {(statusData?.schedules && statusData.schedules.length > 0
                        ? statusData.schedules
                        : [
                            {
                              id: 'shift_morning',
                              name: 'Morning Opening Shift',
                              shiftStartIst: '09:00',
                              shiftEndIst: '17:00',
                              lateGraceMinutes: 10,
                            },
                            {
                              id: 'shift_evening',
                              name: 'Evening Parlour Shift',
                              shiftStartIst: '14:00',
                              shiftEndIst: '22:30',
                              lateGraceMinutes: 10,
                            },
                          ]
                      ).map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.shiftStartIst}–{s.shiftEndIst} IST · Grace {s.lateGraceMinutes}m)
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Optional Contact Details */}
                  <div>
                    <label className="block text-[11px] font-semibold text-[#2C160C] mb-1">
                      Mobile Number <span className="font-normal text-[#8B5E2E]">(optional record)</span>
                    </label>
                    <input
                      type="tel"
                      placeholder="+91 98765 43210"
                      value={newStaff.whatsappPhone}
                      onChange={(e) => setNewStaff({ ...newStaff, whatsappPhone: e.target.value })}
                      className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3 py-2 text-[#2C160C] focus:outline-none focus:ring-2 focus:ring-[#C98E40]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#2C160C] mb-1">
                      Email <span className="font-normal text-[#8B5E2E]">(optional record)</span>
                    </label>
                    <input
                      type="email"
                      placeholder="staff@onemorescoop.in"
                      value={newStaff.email}
                      onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })}
                      className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3 py-2 text-[#2C160C] focus:outline-none focus:ring-2 focus:ring-[#C98E40]"
                    />
                  </div>

                  {/* Salary */}
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-[#2C160C] mb-1">
                      Monthly Base Salary <span className="font-normal text-[#8B5E2E]">(optional, ₹)</span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      placeholder="e.g. 15000"
                      value={newStaff.baseMonthlySalary}
                      onChange={(e) => setNewStaff({ ...newStaff, baseMonthlySalary: e.target.value })}
                      className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3 py-2 text-[#2C160C] focus:outline-none focus:ring-2 focus:ring-[#C98E40]"
                    />
                  </div>

                  {/* Non-biometric alternative */}
                  <label className="sm:col-span-2 flex items-start gap-2 rounded-xl border border-[#3E2723]/12 bg-[#FBF6EE]/70 px-3 py-2.5 text-[11px] text-[#4E342E] cursor-pointer">
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={newStaff.alternativeVerificationAllowed}
                      onChange={(e) =>
                        setNewStaff({
                          ...newStaff,
                          alternativeVerificationAllowed: e.target.checked,
                        })
                      }
                    />
                    <span>
                      Allow alternative Admin-verified attendance (for staff who prefer non-biometric verification).
                    </span>
                  </label>
                </div>

                {/* Live Summary Preview */}
                <div className="rounded-2xl border border-[#C98E40]/30 bg-[#FBF6EE] px-4 py-2.5 text-[11px] text-[#4E342E] flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong className="text-[#2C160C]">{newStaff.name.trim() || 'New Staff'}</strong> ·{' '}
                    <span className="font-mono font-bold text-[#8B5E2E]">
                      {newStaff.employeeCode || 'AUTO'}
                    </span>
                  </span>
                  <span className="text-[#6D4C41] truncate max-w-[260px]">
                    {newStaff.outletName || 'Outlet'} · {newStaff.department}
                  </span>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowAddStaff(false)}
                    className="rounded-xl border border-[#3E2723]/20 px-4 py-2.5 text-xs font-semibold text-[#3E2723] hover:bg-[#F5ECE0] transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!newStaff.name.trim() || Boolean(duplicateIdMatch)}
                    onClick={() => void handleCreateStaff()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#2C160C] px-5 py-2.5 text-xs font-bold text-[#FBF6EE] hover:bg-[#3E2723] disabled:opacity-45 disabled:cursor-not-allowed transition cursor-pointer"
                  >
                    <UserPlus className="h-3.5 w-3.5 text-[#D4A359]" />
                    Create Staff Profile
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {consentTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#FFFDF9] border border-[#3E2723]/15 p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-[#2C160C]">
              Biometric Consent — {consentTarget.name}
            </h3>
            <p className="text-xs text-[#4E342E] leading-relaxed rounded-2xl bg-[#FBF6EE] p-3 border border-[#C98E40]/30">
              By granting consent, {consentTarget.name} authorizes One More Scoop to store encrypted 128-D
              numeric facial embeddings exclusively for automatic workplace attendance verification (retained
              up to {statusData?.policy.biometricRetentionDays ?? 365} days). Raw photos are not retained.
              Consent may be withdrawn anytime with immediate biometric deletion.
            </p>
            <div className="space-y-2.5 text-xs">
              <label className="flex items-center gap-2 cursor-pointer font-semibold text-[#2C160C]">
                <input
                  type="checkbox"
                  checked={consentForm.consentGranted}
                  onChange={(e) => setConsentForm({ ...consentForm, consentGranted: e.target.checked })}
                />
                Employee grants informed biometric consent
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-[#4E342E]">
                <input
                  type="checkbox"
                  checked={consentForm.alternativeProcedureRequested}
                  onChange={(e) =>
                    setConsentForm({ ...consentForm, alternativeProcedureRequested: e.target.checked })
                  }
                />
                Request alternative non-biometric Admin-verified attendance
              </label>
              <input
                type="text"
                placeholder="Employee confirmation / signature name"
                value={consentForm.signedByName}
                onChange={(e) => setConsentForm({ ...consentForm, signedByName: e.target.value })}
                className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3 py-2"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setConsentTarget(null);
                  setAutoEnrollAfterConsent(false);
                }}
                className="rounded-xl border border-[#3E2723]/20 px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSaveConsent()}
                className="rounded-xl bg-[#2C160C] px-4 py-2 text-xs font-semibold text-[#FBF6EE] cursor-pointer"
              >
                {autoEnrollAfterConsent && consentForm.consentGranted
                  ? 'Save Consent & Start Face Scan'
                  : 'Save Consent Record'}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteBioTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#FFFDF9] border border-rose-200 p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-rose-800">Delete Biometric Data?</h3>
            <p className="text-xs text-[#4E342E]">
              This will permanently erase the encrypted facial embeddings for{' '}
              <strong>{deleteBioTarget.name}</strong> ({deleteBioTarget.employeeCode}). Historical attendance
              records will remain intact.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteBioTarget(null)}
                className="rounded-xl border border-[#3E2723]/20 px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeleteBiometrics()}
                className="rounded-xl bg-rose-700 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}

      {enrollTarget && (
        <FaceEnrollmentModal
          employee={enrollTarget}
          targetSamples={6}
          minSharpness={statusData?.policy.minSharpnessScore}
          minBrightness={statusData?.policy.minBrightness}
          maxBrightness={statusData?.policy.maxBrightness}
          duplicateMaxCosine={statusData?.policy.duplicateSampleMaxCosine}
          onClose={() => setEnrollTarget(null)}
          onCloudWarning={(msg) => notify('err', msg)}
          onEnrolled={(updated) => {
            setEmployees((prev) =>
              prev.map((e) => (e.id === updated.id ? { ...e, ...updated } : e))
            );
            void loadAll();
          }}
        />
      )}

      {enrollingAdminFace && (
        <FaceEnrollmentModal
          employee={{
            id: 'admin-face-owner',
            employeeCode: 'ADMIN-LOCK',
            name: 'Store Admin Face Lock',
            department: 'Administration',
            designation: 'Authorized Owner',
            role: 'Store Owner',
            outletName: activeOutlet?.name || 'Main Outlet',
            scheduleId: 'shift_morning',
            baseMonthlySalary: 0,
            active: true,
            faceEnrolled: Boolean(adminSecurity?.adminFaceEnrolled),
            enrolledSampleCount: adminSecurity?.adminFaceSampleCount || 0,
            biometricConsentGranted: true,
            alternativeVerificationAllowed: false,
            createdAtIso: new Date().toISOString(),
            updatedAtIso: new Date().toISOString(),
          }}
          headerLabel="Admin 2-Factor Face Lock Enrollment"
          targetSamples={5}
          minSharpness={statusData?.policy.minSharpnessScore}
          minBrightness={statusData?.policy.minBrightness}
          maxBrightness={statusData?.policy.maxBrightness}
          duplicateMaxCosine={statusData?.policy.duplicateSampleMaxCosine}
          customSubmit={async (samples) => {
            const res = await attendanceFetch<{
              ok: boolean;
              status?: AdminSecurityStatus;
              error?: string;
            }>('/admin-security/enroll-face', {
              method: 'POST',
              body: { samples },
            });
            if (res.ok && res.data.status) {
              setAdminSecurity(res.data.status);
              notify('ok', 'Admin Face enrolled! Password + Live Face double lock is now active.');
              return { ok: true };
            }
            return { ok: false, error: res.data.error || 'Admin Face enrollment failed.' };
          }}
          onClose={() => setEnrollingAdminFace(false)}
          onEnrolled={() => {
            void loadAll();
          }}
        />
      )}

      {editTarget && (
        <EditStaffModal
          employee={editTarget}
          allEmployees={employees}
          outletNames={outlets.map((o) => o.name)}
          schedules={statusData?.schedules || []}
          departmentPresets={DEPARTMENT_PRESETS}
          designationPresets={DESIGNATION_PRESETS}
          generateUniqueStaffId={generateUniqueStaffId}
          onClose={() => setEditTarget(null)}
          onCloudWarning={(msg) => notify('err', msg)}
          onSaved={(updated) => {
            setEditTarget(null);
            setEmployees((prev) =>
              prev.map((e) => (e.id === updated.id ? { ...e, ...updated } : e))
            );
            notify('ok', `Updated details for ${updated.name} (${updated.employeeCode}).`);
            void loadAll();
          }}
          onRequireUnlock={() => {
            const target = editTarget;
            setEditTarget(null);
            pendingProtectedActionRef.current = () => setEditTarget(target);
            setSecurityModalAction(`Edit Staff Details (${target.name})`);
            setSecurityModalTarget(target.employeeCode);
            setSecurityModalOpen(true);
          }}
        />
      )}

      {securityModalOpen && (
        <AdminSecurityModal
          securityStatus={adminSecurity}
          attemptedAction={securityModalAction}
          targetEntity={securityModalTarget}
          isOwner={isStoreOwner || Boolean(statusData?.isOwner)}
          onClose={() => {
            pendingProtectedActionRef.current = null;
            setSecurityModalOpen(false);
          }}
          onStatusChanged={(next) => {
            setAdminSecurity(next);
            if (next.configured && !next.unlocked) {
              pendingProtectedActionRef.current = null;
              clearSensitiveData();
              notify('ok', 'Face Attendance page locked. Password & Face required to re-open.');
              return;
            }
            if (tab === 'audit') void loadAudit();
          }}
          onUnlocked={(next) => {
            setAdminSecurity(next);
            setSecurityModalOpen(false);
            notify(
              'ok',
              `Admin verified via ${next.unlockedMode === 'PASSWORD_AND_FACE' ? 'Password + Face' : 'Password'} (valid 15 min).`
            );
            const pending = pendingProtectedActionRef.current;
            pendingProtectedActionRef.current = null;
            if (pending) pending();
          }}
          onRequestAdminFaceEnroll={() => {
            setSecurityModalOpen(false);
            setEnrollingAdminFace(true);
          }}
        />
      )}
    </div>
  );
}

export function AttendanceScreen() {
  return (
    <CameraProvider>
      <AttendanceDashboardInner />
    </CameraProvider>
  );
}
