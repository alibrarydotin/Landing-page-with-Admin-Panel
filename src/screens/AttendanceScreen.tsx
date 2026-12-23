import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ShieldCheck,
  QrCode,
  MonitorCheck,
  Users,
  ClipboardList,
  Sliders,
  Wallet,
  BarChart3,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Camera,
  RefreshCw,
  Clock,
  Lock,
  UserPlus,
  FileCheck2,
  Eye,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import { AttendanceQrCode } from '../components/AttendanceQrCode';
import { AttendanceWebcamCapture } from '../components/AttendanceWebcamCapture';
import {
  attendanceFetch,
  clearLocalDevicePairing,
  fetchAuthenticatedCaptureBlobUrl,
  getLocalDevicePairing,
  saveLocalDevicePairing,
} from '../utils/attendanceApi';
import type {
  AttendanceAuditLog,
  AttendanceDashboardStats,
  AttendanceDevice,
  AttendanceEmployee,
  AttendancePolicy,
  AttendanceQrSessionSummary,
  AttendanceRecord,
  AttendanceSystemStatus,
  AttendanceType,
  AttendanceVerificationLog,
  BiometricConsentRecord,
  BonusPolicy,
  PayrollRecord,
  SalaryAdjustment,
  WorkSchedule,
} from '../types/attendance';

type AttendanceTab =
  | 'kiosk'
  | 'employees'
  | 'devices'
  | 'records'
  | 'policies'
  | 'payroll'
  | 'analytics';

const STATUS_BADGE: Record<string, string> = {
  CONFIGURED: 'bg-[#E6F4EC] text-[#175938] border-[#175938]/20',
  VERIFIED: 'bg-[#E6F4EC] text-[#175938] border-[#175938]/20',
  ACTIVE: 'bg-[#E6F4EC] text-[#175938] border-[#175938]/20',
  APPROVED_FINAL: 'bg-[#E6F4EC] text-[#175938] border-[#175938]/20',
  NOT_CONFIGURED: 'bg-[#FFF3E0] text-[#8A4B08] border-[#8A4B08]/25',
  MANUAL_REVIEW_REQUIRED: 'bg-[#FFF3E0] text-[#8A4B08] border-[#8A4B08]/25',
  MANUAL_REVIEW_APPROVED: 'bg-[#FFF3E0] text-[#8A4B08] border-[#8A4B08]/25',
  ALTERNATIVE_VERIFICATION: 'bg-[#EEF2FF] text-[#2D3A8C] border-[#2D3A8C]/25',
  ADMIN_MANUAL_ATTENDANCE: 'bg-[#FDECEB] text-[#8F1D18] border-[#8F1D18]/25',
  SUSPENDED: 'bg-[#FFF3E0] text-[#8A4B08] border-[#8A4B08]/25',
  DRAFT_PREVIEW: 'bg-[#F5EFE6] text-[#5C3A21] border-[#5C3A21]/20',
  CONSENT_REQUIRED: 'bg-[#FDECEB] text-[#8F1D18] border-[#8F1D18]/25',
  FAILED: 'bg-[#FDECEB] text-[#8F1D18] border-[#8F1D18]/25',
  REVOKED: 'bg-[#FDECEB] text-[#8F1D18] border-[#8F1D18]/25',
};

function badgeClass(status: string | undefined): string {
  return STATUS_BADGE[status || ''] || 'bg-[#F5EFE6] text-[#5C3A21] border-[#5C3A21]/20';
}

export function AttendanceScreen() {
  const { isStoreOwner } = useAuth();
  const { staff, outlets, showToast } = useOms();

  const [tab, setTab] = useState<AttendanceTab>('kiosk');
  const [status, setStatus] = useState<AttendanceSystemStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [liveServerClock, setLiveServerClock] = useState('');
  const [banner, setBanner] = useState<{ kind: 'error' | 'warning' | 'info' | 'success'; text: string } | null>(null);

  // Kiosk flow state
  const [attendanceType, setAttendanceType] = useState<AttendanceType>('CHECK_IN');
  const [activeSession, setActiveSession] = useState<AttendanceQrSessionSummary | null>(null);
  const [qrSecondsLeft, setQrSecondsLeft] = useState(0);
  const [otpInput, setOtpInput] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [liveCapturePreview, setLiveCapturePreview] = useState<string | null>(null);
  const [captureBusy, setCaptureBusy] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [approveReason, setApproveReason] = useState('');
  const [approveBusy, setApproveBusy] = useState(false);
  const [lastApprovedRecord, setLastApprovedRecord] = useState<AttendanceRecord | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  // Manual Attendance modal (window closed / exception)
  const [manualOpen, setManualOpen] = useState(false);
  const [manualEmpId, setManualEmpId] = useState('');
  const [manualType, setManualType] = useState<AttendanceType>('CHECK_IN');
  const [manualReason, setManualReason] = useState('');
  const [manualCapturePreview, setManualCapturePreview] = useState<string | null>(null);
  const [manualCaptureId, setManualCaptureId] = useState<string | null>(null);
  const [manualBusy, setManualBusy] = useState(false);

  // Data sets
  const [devices, setDevices] = useState<AttendanceDevice[]>([]);
  const [employees, setEmployees] = useState<AttendanceEmployee[]>([]);
  const [consents, setConsents] = useState<BiometricConsentRecord[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [verLogs, setVerLogs] = useState<AttendanceVerificationLog[]>([]);
  const [auditLogs, setAuditLogs] = useState<AttendanceAuditLog[]>([]);
  const [dashboard, setDashboard] = useState<AttendanceDashboardStats | null>(null);

  // Photo inspector modal
  const [inspectRecord, setInspectRecord] = useState<AttendanceRecord | null>(null);
  const [inspectPhotoUrl, setInspectPhotoUrl] = useState<string | null>(null);

  // Device registration form
  const [newDeviceLabel, setNewDeviceLabel] = useState('Shop Counter Admin PC');
  const [newDeviceOutlet, setNewDeviceOutlet] = useState(outlets[0]?.name || 'Renukoot Flagship (Hindalco Mall)');
  const [issuedOneTimeToken, setIssuedOneTimeToken] = useState<{ deviceId: string; token: string } | null>(null);

  // Employee creation form
  const [empName, setEmpName] = useState('');
  const [empCode, setEmpCode] = useState('');
  const [empPhone, setEmpPhone] = useState('');
  const [empRole, setEmpRole] = useState('Staff');
  const [empOutlet, setEmpOutlet] = useState(outlets[0]?.name || 'Renukoot Flagship (Hindalco Mall)');
  const [empSalary, setEmpSalary] = useState('15000');
  const [empScheduleId, setEmpScheduleId] = useState('shift-flagship-main');
  const [empLinkedStaffId, setEmpLinkedStaffId] = useState('');

  // Consent modal
  const [consentTarget, setConsentTarget] = useState<AttendanceEmployee | null>(null);
  const [consentSignedName, setConsentSignedName] = useState('');
  const [consentGranted, setConsentGranted] = useState(true);
  const [consentAltRequested, setConsentAltRequested] = useState(false);
  const [consentNotes, setConsentNotes] = useState('');

  // Face enrollment modal
  const [enrollTarget, setEnrollTarget] = useState<AttendanceEmployee | null>(null);
  const [enrollPreview, setEnrollPreview] = useState<string | null>(null);

  // Policy draft
  const [policyDraft, setPolicyDraft] = useState<AttendancePolicy | null>(null);
  const [publicScanBaseUrlDraft, setPublicScanBaseUrlDraft] = useState('');
  const [scheduleDrafts, setScheduleDrafts] = useState<WorkSchedule[]>([]);
  const [copiedQrLink, setCopiedQrLink] = useState(false);

  // Payroll state
  const [payrollMonth, setPayrollMonth] = useState(() =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
    })
      .format(new Date())
      .slice(0, 7)
  );
  const [bonusPolicy, setBonusPolicy] = useState<BonusPolicy | null>(null);
  const [payrollRecords, setPayrollRecords] = useState<PayrollRecord[]>([]);
  const [adjustments, setAdjustments] = useState<SalaryAdjustment[]>([]);
  const [adjEmpId, setAdjEmpId] = useState('');
  const [adjType, setAdjType] = useState<'INCENTIVE' | 'PERFORMANCE_BONUS' | 'LAWFUL_DEDUCTION'>('INCENTIVE');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjReason, setAdjReason] = useState('');

  // Leave modal quick state
  const [leaveEmpId, setLeaveEmpId] = useState('');
  const [leaveDate, setLeaveDate] = useState('');
  const [leaveReason, setLeaveReason] = useState('');

  const pairing = getLocalDevicePairing();

  const loadStatus = useCallback(async () => {
    setLoadingStatus(true);
    const res = await attendanceFetch<AttendanceSystemStatus & { error?: string }>('/status');
    if (res.ok && res.data.ok) {
      setStatus(res.data);
      setServerOffsetMs(res.data.serverNowMs - Date.now());
      setPolicyDraft(res.data.policy);
      setPublicScanBaseUrlDraft(res.data.businessSettings?.publicScanBaseUrl || '');
      setScheduleDrafts(res.data.schedules || []);
      if (res.data.schedules?.[0]?.id && !empScheduleId) {
        setEmpScheduleId(res.data.schedules[0].id);
      }
    } else {
      setBanner({ kind: 'error', text: res.data.error || 'Failed to load attendance system status.' });
    }
    setLoadingStatus(false);
  }, [empScheduleId]);

  const loadDevices = useCallback(async () => {
    const res = await attendanceFetch<{ ok: boolean; devices: AttendanceDevice[] }>('/devices');
    if (res.ok) setDevices(res.data.devices || []);
  }, []);

  const loadEmployees = useCallback(async () => {
    const res = await attendanceFetch<{
      ok: boolean;
      employees: AttendanceEmployee[];
      consentRecords: BiometricConsentRecord[];
    }>('/employees');
    if (res.ok) {
      setEmployees(res.data.employees || []);
      setConsents(res.data.consentRecords || []);
      if (!manualEmpId && res.data.employees?.[0]?.id) {
        setManualEmpId(res.data.employees[0].id);
      }
    }
  }, [manualEmpId]);

  const loadRecordsAndAudit = useCallback(async () => {
    const [recRes, audRes] = await Promise.all([
      attendanceFetch<{
        ok: boolean;
        records: AttendanceRecord[];
        verificationLogs: AttendanceVerificationLog[];
      }>('/records'),
      attendanceFetch<{ ok: boolean; auditLogs: AttendanceAuditLog[] }>('/audit'),
    ]);
    if (recRes.ok) {
      setRecords(recRes.data.records || []);
      setVerLogs(recRes.data.verificationLogs || []);
    }
    if (audRes.ok) setAuditLogs(audRes.data.auditLogs || []);
  }, []);

  const loadPayroll = useCallback(async () => {
    const res = await attendanceFetch<{
      ok: boolean;
      bonusPolicy: BonusPolicy;
      payrollRecords: PayrollRecord[];
      adjustments: SalaryAdjustment[];
    }>(`/payroll?month=${encodeURIComponent(payrollMonth)}`);
    if (res.ok) {
      setBonusPolicy(res.data.bonusPolicy);
      setPayrollRecords(res.data.payrollRecords || []);
      setAdjustments(res.data.adjustments || []);
    }
  }, [payrollMonth]);

  const loadDashboard = useCallback(async () => {
    const res = await attendanceFetch<{ ok: boolean; stats: AttendanceDashboardStats }>('/dashboard');
    if (res.ok) setDashboard(res.data.stats);
  }, []);

  useEffect(() => {
    void loadStatus();
    void loadEmployees();
    void loadDevices();
  }, [loadStatus, loadEmployees, loadDevices]);

  useEffect(() => {
    if (tab === 'records') void loadRecordsAndAudit();
    if (tab === 'payroll') void loadPayroll();
    if (tab === 'analytics') void loadDashboard();
    if (tab === 'devices') void loadDevices();
    if (tab === 'employees') void loadEmployees();
  }, [tab, loadRecordsAndAudit, loadPayroll, loadDashboard, loadDevices, loadEmployees]);

  // Live ticking trusted server clock
  useEffect(() => {
    const fmt = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
    const tick = () => {
      setLiveServerClock(`${fmt.format(new Date(Date.now() + serverOffsetMs))} IST`);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [serverOffsetMs]);

  const activeSessionId = activeSession?.sessionId || '';
  const activeSessionStatus = activeSession?.status || '';
  const activeSessionExpiresAtMs = activeSession?.expiresAtMs || 0;
  const activeSessionGraceAtMs = activeSession?.formGraceExpiresAtMs || 0;
  const activeSessionOtpExpiresAtMs = activeSession?.otpExpiresAtMs || 0;

  // Countdown + polling for active QR session (keyed on primitives to prevent timer reset on each poll)
  useEffect(() => {
    if (pollTimerRef.current) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (!activeSessionId) {
      setQrSecondsLeft(0);
      return;
    }

    const updateTimer = () => {
      const targetMs =
        activeSessionStatus === 'OTP_SENT' && activeSessionOtpExpiresAtMs
          ? activeSessionOtpExpiresAtMs
          : Math.max(activeSessionExpiresAtMs, activeSessionGraceAtMs);
      const left = Math.max(0, Math.ceil((targetMs - (Date.now() + serverOffsetMs)) / 1000));
      setQrSecondsLeft(left);
    };
    updateTimer();

    const timerId = window.setInterval(updateTimer, 500);

    // Poll backend for QR scan & OTP status transitions
    if (['ACTIVE', 'OTP_SENT'].includes(activeSessionStatus)) {
      pollTimerRef.current = window.setInterval(async () => {
        const res = await attendanceFetch<{
          ok: boolean;
          session: AttendanceQrSessionSummary;
          serverNowMs: number;
        }>(`/qr/${encodeURIComponent(activeSessionId)}`);
        if (res.ok && res.data.session) {
          setActiveSession(res.data.session);
          if (res.data.serverNowMs) setServerOffsetMs(res.data.serverNowMs - Date.now());
        }
      }, 2000);
    }

    return () => {
      window.clearInterval(timerId);
      if (pollTimerRef.current) {
        window.clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [
    activeSessionId,
    activeSessionStatus,
    activeSessionExpiresAtMs,
    activeSessionGraceAtMs,
    activeSessionOtpExpiresAtMs,
    serverOffsetMs,
  ]);

  // Revoke blob URL on photo modal close
  useEffect(() => {
    return () => {
      if (inspectPhotoUrl) URL.revokeObjectURL(inspectPhotoUrl);
    };
  }, [inspectPhotoUrl]);

  const handleGenerateQr = async () => {
    setBanner(null);
    setOtpInput('');
    setLiveCapturePreview(null);
    setApproveReason('');
    setLastApprovedRecord(null);
    const res = await attendanceFetch<{
      ok: boolean;
      session?: AttendanceQrSessionSummary;
      serverNowMs?: number;
      code?: string;
      error?: string;
    }>('/qr/generate', { method: 'POST', body: { attendanceType } });

    if (!res.ok || !res.data.session) {
      setBanner({
        kind: res.data.code === 'WINDOW_CLOSED' ? 'warning' : 'error',
        text: res.data.error || 'Could not generate QR session.',
      });
      return;
    }
    setActiveSession(res.data.session);
    if (res.data.serverNowMs) setServerOffsetMs(res.data.serverNowMs - Date.now());
    showToast(`Dynamic ${attendanceType === 'CHECK_IN' ? 'Check-In' : 'Check-Out'} QR ready (30s expiry).`);
  };

  const handleCancelQr = async () => {
    if (!activeSession) return;
    await attendanceFetch(`/qr/${encodeURIComponent(activeSession.sessionId)}/cancel`, {
      method: 'POST',
    });
    setActiveSession(null);
    setLiveCapturePreview(null);
    setOtpInput('');
    setApproveReason('');
    showToast('QR session cancelled and invalidated.');
  };

  const handleVerifyOtp = async () => {
    if (!activeSession || otpInput.replace(/\D/g, '').length !== 6) return;
    setOtpBusy(true);
    setBanner(null);
    const res = await attendanceFetch<{
      ok: boolean;
      session?: AttendanceQrSessionSummary;
      error?: string;
      attemptsRemaining?: number;
    }>('/otp/verify', {
      method: 'POST',
      body: { sessionId: activeSession.sessionId, otp: otpInput.replace(/\D/g, '') },
    });
    setOtpBusy(false);
    if (!res.ok || !res.data.session) {
      setBanner({ kind: 'error', text: res.data.error || 'OTP verification failed.' });
      if (res.data.attemptsRemaining === 0) {
        setActiveSession(null);
      } else if (activeSession && typeof res.data.attemptsRemaining === 'number') {
        setActiveSession({ ...activeSession, otpAttemptsRemaining: res.data.attemptsRemaining });
      }
      return;
    }
    setOtpInput('');
    setActiveSession(res.data.session);
    showToast('WhatsApp OTP verified & invalidated. Opening live webcam.');
  };

  const handleLiveCapture = async (dataUrl: string) => {
    if (!activeSession) return;
    setCaptureBusy(true);
    setBanner(null);
    const res = await attendanceFetch<{
      ok: boolean;
      session?: AttendanceQrSessionSummary;
      error?: string;
    }>('/capture/live', {
      method: 'POST',
      body: { sessionId: activeSession.sessionId, imageDataUrl: dataUrl },
    });
    setCaptureBusy(false);
    if (!res.ok || !res.data.session) {
      setBanner({ kind: 'error', text: res.data.error || 'Live photo rejected.' });
      return;
    }
    setLiveCapturePreview(dataUrl);
    setActiveSession(res.data.session);
    showToast('Fresh live photo captured (replay-checked).');
  };

  const handleRunFaceVerify = async (useAlternative = false) => {
    if (!activeSession) return;
    setVerifyBusy(true);
    setBanner(null);
    const res = await attendanceFetch<{
      ok: boolean;
      session?: AttendanceQrSessionSummary;
      error?: string;
    }>('/face/verify', {
      method: 'POST',
      body: { sessionId: activeSession.sessionId, useAlternativeVerification: useAlternative },
    });
    setVerifyBusy(false);
    if (!res.ok || !res.data.session) {
      setBanner({ kind: 'error', text: res.data.error || 'Face verification failed.' });
      return;
    }
    setActiveSession(res.data.session);
  };

  const handleApproveAttendance = async () => {
    if (!activeSession) return;
    setApproveBusy(true);
    setBanner(null);
    const res = await attendanceFetch<{
      ok: boolean;
      record?: AttendanceRecord;
      session?: AttendanceQrSessionSummary;
      error?: string;
    }>('/approve', {
      method: 'POST',
      body: { sessionId: activeSession.sessionId, reason: approveReason.trim() },
    });
    setApproveBusy(false);
    if (!res.ok || !res.data.record) {
      setBanner({ kind: 'error', text: res.data.error || 'Approval failed.' });
      return;
    }
    setLastApprovedRecord(res.data.record);
    setActiveSession(null);
    setLiveCapturePreview(null);
    setApproveReason('');
    showToast(`Attendance approved for ${res.data.record.employeeName}.`);
  };

  const handleManualCapture = async (dataUrl: string) => {
    setManualBusy(true);
    const res = await attendanceFetch<{ ok: boolean; captureId?: string; error?: string }>(
      '/capture/live',
      { method: 'POST', body: { sessionId: 'MANUAL', imageDataUrl: dataUrl } }
    );
    setManualBusy(false);
    if (!res.ok || !res.data.captureId) {
      setBanner({ kind: 'error', text: res.data.error || 'Live photo rejected.' });
      return;
    }
    setManualCapturePreview(dataUrl);
    setManualCaptureId(res.data.captureId);
  };

  const handleSubmitManualAttendance = async () => {
    if (!manualEmpId || !manualCaptureId || manualReason.trim().length < 10) {
      setBanner({
        kind: 'error',
        text: 'Select employee, capture a fresh live photo, and enter a reason (min 10 chars).',
      });
      return;
    }
    setManualBusy(true);
    const res = await attendanceFetch<{ ok: boolean; record?: AttendanceRecord; error?: string }>(
      '/manual',
      {
        method: 'POST',
        body: {
          employeeId: manualEmpId,
          attendanceType: manualType,
          reason: manualReason.trim(),
          captureId: manualCaptureId,
        },
      }
    );
    setManualBusy(false);
    if (!res.ok || !res.data.record) {
      setBanner({ kind: 'error', text: res.data.error || 'Manual attendance failed.' });
      return;
    }
    setManualOpen(false);
    setManualReason('');
    setManualCapturePreview(null);
    setManualCaptureId(null);
    setLastApprovedRecord(res.data.record);
    showToast('ADMIN_MANUAL_ATTENDANCE recorded & Super Admin alerted.');
  };

  const handleRegisterDevice = async () => {
    setBanner(null);
    const res = await attendanceFetch<{
      ok: boolean;
      device?: AttendanceDevice;
      deviceToken?: string;
      error?: string;
    }>('/devices/register', {
      method: 'POST',
      body: { label: newDeviceLabel.trim(), outletName: newDeviceOutlet.trim() },
      includeDeviceHeaders: false,
    });
    if (!res.ok || !res.data.device || !res.data.deviceToken) {
      setBanner({ kind: 'error', text: res.data.error || 'Device registration failed.' });
      return;
    }
    // Pair THIS physical browser PC immediately with the server-issued one-time CSPRNG token
    saveLocalDevicePairing({ deviceId: res.data.device.deviceId, deviceToken: res.data.deviceToken });
    setIssuedOneTimeToken({ deviceId: res.data.device.deviceId, token: res.data.deviceToken });
    await Promise.all([loadDevices(), loadStatus()]);
    showToast(`Official PC ${res.data.device.deviceId} registered & paired to this browser.`);
  };

  const handleDeviceStatusChange = async (
    deviceId: string,
    nextStatus: 'ACTIVE' | 'SUSPENDED' | 'REVOKED'
  ) => {
    const res = await attendanceFetch<{ ok: boolean; error?: string }>(
      `/devices/${encodeURIComponent(deviceId)}`,
      { method: 'PATCH', body: { status: nextStatus, note: `Updated by admin console` } }
    );
    if (!res.ok) {
      setBanner({ kind: 'error', text: res.data.error || 'Failed to update device status.' });
      return;
    }
    if (nextStatus === 'REVOKED' && pairing?.deviceId === deviceId) {
      clearLocalDevicePairing();
    }
    await Promise.all([loadDevices(), loadStatus()]);
    showToast(`Device ${deviceId} set to ${nextStatus}.`);
  };

  const handleCreateEmployee = async () => {
    const res = await attendanceFetch<{ ok: boolean; employee?: AttendanceEmployee; error?: string }>(
      '/employees',
      {
        method: 'POST',
        body: {
          name: empName.trim(),
          employeeCode: empCode.trim().toUpperCase(),
          whatsappPhone: empPhone.trim(),
          role: empRole,
          outletName: empOutlet,
          scheduleId: empScheduleId,
          baseMonthlySalary: Number(empSalary) || 0,
          linkedStaffId: empLinkedStaffId || undefined,
          alternativeVerificationAllowed: true,
        },
      }
    );
    if (!res.ok) {
      setBanner({ kind: 'error', text: res.data.error || 'Could not enroll employee.' });
      return;
    }
    setEmpName('');
    setEmpCode('');
    setEmpPhone('');
    setEmpLinkedStaffId('');
    await loadEmployees();
    showToast('Employee enrolled for Smart QR attendance.');
  };

  const handleSaveConsent = async () => {
    if (!consentTarget) return;
    const res = await attendanceFetch<{ ok: boolean; error?: string }>(
      `/employees/${encodeURIComponent(consentTarget.id)}/consent`,
      {
        method: 'POST',
        body: {
          consentGranted,
          alternativeProcedureRequested: consentAltRequested,
          signedByName: consentSignedName.trim(),
          notes: consentNotes.trim(),
        },
      }
    );
    if (!res.ok) {
      setBanner({ kind: 'error', text: res.data.error || 'Failed to save biometric consent.' });
      return;
    }
    setConsentTarget(null);
    setConsentSignedName('');
    setConsentNotes('');
    await loadEmployees();
    showToast('Biometric consent decision recorded immutably.');
  };

  const handleSaveFaceEnrollment = async () => {
    if (!enrollTarget || !enrollPreview) return;
    const res = await attendanceFetch<{ ok: boolean; error?: string }>(
      `/employees/${encodeURIComponent(enrollTarget.id)}/enroll-face`,
      { method: 'POST', body: { imageDataUrl: enrollPreview } }
    );
    if (!res.ok) {
      setBanner({ kind: 'error', text: res.data.error || 'Reference face enrollment failed.' });
      return;
    }
    setEnrollTarget(null);
    setEnrollPreview(null);
    await loadEmployees();
    showToast('Reference photo enrolled securely.');
  };

  const handleInspectPhoto = async (rec: AttendanceRecord) => {
    setInspectRecord(rec);
    if (inspectPhotoUrl) {
      URL.revokeObjectURL(inspectPhotoUrl);
      setInspectPhotoUrl(null);
    }
    const url = await fetchAuthenticatedCaptureBlobUrl(rec.captureId);
    setInspectPhotoUrl(url);
  };

  const handleSavePolicy = async () => {
    if (!policyDraft) return;
    const res = await attendanceFetch<{ ok: boolean; policy?: AttendancePolicy; error?: string }>(
      '/policy',
      {
        method: 'PATCH',
        body: { ...policyDraft, publicScanBaseUrl: publicScanBaseUrlDraft.trim() },
      }
    );
    if (!res.ok) {
      setBanner({ kind: 'error', text: res.data.error || 'Policy update failed.' });
      return;
    }
    await loadStatus();
    showToast('Attendance security & retention policy saved.');
  };

  const handleSaveSchedule = async (sched: WorkSchedule) => {
    const res = await attendanceFetch<{ ok: boolean; error?: string }>(
      `/schedules/${encodeURIComponent(sched.id)}`,
      { method: 'PATCH', body: sched }
    );
    if (!res.ok) {
      setBanner({ kind: 'error', text: res.data.error || 'Schedule update failed.' });
      return;
    }
    await loadStatus();
    showToast(`Schedule "${sched.name}" updated.`);
  };

  const handlePreviewPayroll = async () => {
    const res = await attendanceFetch<{
      ok: boolean;
      payrollRecords?: PayrollRecord[];
      error?: string;
    }>('/payroll/preview', { method: 'POST', body: { monthKey: payrollMonth } });
    if (!res.ok) {
      setBanner({ kind: 'error', text: res.data.error || 'Could not compute payroll preview.' });
      return;
    }
    setPayrollRecords(res.data.payrollRecords || []);
    showToast(`Payroll draft preview generated for ${payrollMonth}.`);
  };

  const handleApprovePayroll = async (payrollId: string) => {
    const res = await attendanceFetch<{ ok: boolean; error?: string }>('/payroll/approve', {
      method: 'POST',
      body: { payrollId },
    });
    if (!res.ok) {
      setBanner({ kind: 'error', text: res.data.error || 'Could not finalize payroll.' });
      return;
    }
    await loadPayroll();
    showToast('Payroll record approved & finalized by Store Owner.');
  };

  const handleAddAdjustment = async () => {
    if (!adjEmpId || !adjAmount || !adjReason.trim()) return;
    const res = await attendanceFetch<{ ok: boolean; error?: string }>('/payroll/adjustments', {
      method: 'POST',
      body: {
        employeeId: adjEmpId,
        monthKey: payrollMonth,
        type: adjType,
        amount: Number(adjAmount) || 0,
        reason: adjReason.trim(),
      },
    });
    if (!res.ok) {
      setBanner({ kind: 'error', text: res.data.error || 'Adjustment failed.' });
      return;
    }
    setAdjAmount('');
    setAdjReason('');
    await loadPayroll();
    showToast('Salary adjustment added.');
  };

  const handleRecordLeave = async () => {
    if (!leaveEmpId || !leaveDate || !leaveReason.trim()) return;
    const res = await attendanceFetch<{ ok: boolean; error?: string }>('/leaves', {
      method: 'POST',
      body: { employeeId: leaveEmpId, dateKeyIst: leaveDate, reason: leaveReason.trim() },
    });
    if (!res.ok) {
      setBanner({ kind: 'error', text: res.data.error || 'Leave entry failed.' });
      return;
    }
    setLeaveDate('');
    setLeaveReason('');
    showToast('Approved leave recorded.');
  };

  const isFaceAutomatedPass =
    activeSession?.faceStatus === 'VERIFIED' && activeSession?.livenessStatus === 'VERIFIED';

  const navTabs = useMemo(
    () => [
      { id: 'kiosk' as const, label: 'Live Kiosk', icon: QrCode },
      { id: 'employees' as const, label: 'Employees & Consent', icon: Users },
      { id: 'devices' as const, label: 'Registered PC', icon: MonitorCheck },
      { id: 'records' as const, label: 'Records & Audit', icon: ClipboardList },
      { id: 'policies' as const, label: 'Policies & Setup', icon: Sliders },
      { id: 'payroll' as const, label: 'Payroll & Bonus', icon: Wallet },
      { id: 'analytics' as const, label: 'Analytics', icon: BarChart3 },
    ],
    []
  );

  return (
    <div className="flex flex-col gap-5 max-w-[1400px] w-full mx-auto">
      {/* Header & Real Readiness Strip */}
      <section className="rounded-[14px] bg-light-surface-container-lowest border border-light-outline-variant/60 p-5 shadow-sm flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-[12px] bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                Smart QR + WhatsApp OTP + Live Face Attendance
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                Device-bound shop Admin PC verification · Trusted server timestamps · Immutable audit trail
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="px-3 py-1.5 rounded-[10px] bg-light-surface-container-low border border-light-outline-variant/60 flex items-center gap-2 text-xs font-mono text-light-on-surface">
              <Clock className="w-3.5 h-3.5 text-light-primary" />
              <span>{liveServerClock || status?.serverNowIst || 'Syncing server time…'}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadStatus()}
              className="p-2 rounded-[10px] border border-light-outline-variant/60 bg-white hover:bg-light-surface-container-low text-light-on-surface cursor-pointer"
              aria-label="Refresh system status"
            >
              <RefreshCw className={`w-4 h-4 ${loadingStatus ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Honest Integration Status Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-[12px] border border-light-outline-variant/50 bg-[#FAF6F1] p-3 flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-light-on-surface-variant font-label">
                This Admin PC
              </p>
              <p className="text-xs font-semibold text-light-on-surface mt-0.5 truncate">
                {status?.registeredDevice ? status.registeredDevice.deviceId : 'Not Authorized'}
              </p>
            </div>
            <span
              className={`px-2 py-0.5 rounded-[6px] border text-[10px] font-bold uppercase ${badgeClass(
                status?.registeredDevice ? 'ACTIVE' : 'NOT_CONFIGURED'
              )}`}
            >
              {status?.registeredDevice ? 'Paired' : 'Unpaired'}
            </span>
          </div>

          <div className="rounded-[12px] border border-light-outline-variant/50 bg-[#FAF6F1] p-3 flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-light-on-surface-variant font-label">
                WhatsApp Cloud OTP
              </p>
              <p className="text-xs font-semibold text-light-on-surface mt-0.5">
                {status?.whatsappConfigured ? `Live (${status.whatsappTemplateMode})` : 'Server Keys Missing'}
              </p>
            </div>
            <span
              className={`px-2 py-0.5 rounded-[6px] border text-[10px] font-bold uppercase ${badgeClass(
                status?.whatsappStatus
              )}`}
            >
              {status?.whatsappConfigured ? 'Configured' : 'Not Configured'}
            </span>
          </div>

          <div className="rounded-[12px] border border-light-outline-variant/50 bg-[#FAF6F1] p-3 flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-light-on-surface-variant font-label">
                Face &amp; Liveness API
              </p>
              <p className="text-xs font-semibold text-light-on-surface mt-0.5">
                {status?.faceProviderConfigured ? status.faceProvider : 'Manual Review Mode'}
              </p>
            </div>
            <span
              className={`px-2 py-0.5 rounded-[6px] border text-[10px] font-bold uppercase ${badgeClass(
                status?.faceProviderStatus
              )}`}
            >
              {status?.faceProviderConfigured ? 'Configured' : 'Not Configured'}
            </span>
          </div>

          <div className="rounded-[12px] border border-light-outline-variant/50 bg-[#FAF6F1] p-3 flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-light-on-surface-variant font-label">
                Attendance Windows
              </p>
              <p className="text-xs font-semibold text-light-on-surface mt-0.5">
                In: {status?.checkInWindowOpen ? 'Open' : 'Closed'} · Out:{' '}
                {status?.checkOutWindowOpen ? 'Open' : 'Closed'}
              </p>
            </div>
            <Lock className="w-4 h-4 text-light-primary shrink-0" />
          </div>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-light-outline-variant/40">
          {navTabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-light-primary text-light-on-primary shadow-sm'
                    : 'bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </section>

      {banner && (
        <div
          role="alert"
          className={`rounded-[12px] px-4 py-3 border flex items-start justify-between gap-3 text-xs ${
            banner.kind === 'error'
              ? 'bg-[#FDECEB] border-[#8F1D18]/25 text-[#8F1D18]'
              : banner.kind === 'warning'
                ? 'bg-[#FFF3E0] border-[#8A4B08]/25 text-[#8A4B08]'
                : 'bg-[#E6F4EC] border-[#175938]/25 text-[#175938]'
          }`}
        >
          <span className="font-medium leading-relaxed">{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="cursor-pointer shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 1: LIVE KIOSK (QR -> WHATSAPP OTP -> LIVE FACE -> APPROVAL)   */}
      {/* ================================================================= */}
      {tab === 'kiosk' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Panel: Dynamic QR Control */}
          <div className="lg:col-span-5 rounded-[14px] bg-light-surface-container-lowest border border-light-outline-variant/60 p-5 shadow-sm flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="font-title text-title-md text-light-on-surface">
                1. Dynamic QR Session
              </h3>
              <button
                type="button"
                onClick={() => {
                  setBanner(null);
                  setManualOpen(true);
                }}
                className="text-[11px] font-semibold text-[#8F1D18] underline cursor-pointer"
              >
                Manual Override (No Backdating)
              </button>
            </div>

            {!status?.registeredDevice && (
              <div className="rounded-[12px] bg-[#FFF3E0] border border-[#8A4B08]/30 p-3.5 text-xs text-[#8A4B08] flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">This PC is not registered yet.</p>
                  <p className="mt-0.5">
                    Go to the <strong>Registered PC</strong> tab to authorize this physical shop computer before generating attendance QR codes.
                  </p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={Boolean(activeSession)}
                onClick={() => setAttendanceType('CHECK_IN')}
                className={`py-2.5 rounded-[10px] text-xs font-semibold border cursor-pointer disabled:opacity-60 ${
                  attendanceType === 'CHECK_IN'
                    ? 'bg-light-primary text-light-on-primary border-light-primary'
                    : 'bg-white text-light-on-surface border-light-outline-variant/60'
                }`}
              >
                Check-In Session
              </button>
              <button
                type="button"
                disabled={Boolean(activeSession)}
                onClick={() => setAttendanceType('CHECK_OUT')}
                className={`py-2.5 rounded-[10px] text-xs font-semibold border cursor-pointer disabled:opacity-60 ${
                  attendanceType === 'CHECK_OUT'
                    ? 'bg-light-primary text-light-on-primary border-light-primary'
                    : 'bg-white text-light-on-surface border-light-outline-variant/60'
                }`}
              >
                Check-Out Session
              </button>
            </div>

            {!activeSession ? (
              <div className="rounded-[12px] border border-dashed border-light-outline-variant bg-[#FAF6F1] py-10 px-4 flex flex-col items-center justify-center text-center gap-3">
                <QrCode className="w-12 h-12 text-light-primary/60" />
                <p className="text-xs text-light-on-surface-variant max-w-xs">
                  Generate a fresh single-use 30-second QR bound to this authorized PC. Zero employee data is embedded inside the QR.
                </p>
                <button
                  type="button"
                  disabled={!status?.registeredDevice}
                  onClick={() => void handleGenerateQr()}
                  className="px-5 py-2.5 rounded-[10px] bg-light-primary text-light-on-primary text-xs font-semibold shadow-sm hover:bg-light-primary-container cursor-pointer disabled:opacity-45"
                >
                  Generate {attendanceType === 'CHECK_IN' ? 'Check-In' : 'Check-Out'} QR
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3 rounded-[12px] border border-light-outline-variant/60 bg-[#FAF6F1] p-4">
                <div className="w-full flex items-center justify-between text-xs">
                  <span className="font-semibold text-light-primary">
                    {activeSession.attendanceType === 'CHECK_IN' ? 'CHECK-IN' : 'CHECK-OUT'} ·{' '}
                    {activeSession.status.replace(/_/g, ' ')}
                  </span>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      qrSecondsLeft <= 10 ? 'text-[#8F1D18]' : 'text-[#175938]'
                    }`}
                  >
                    {['ACTIVE', 'OTP_SENT'].includes(activeSession.status)
                      ? `${qrSecondsLeft}s left`
                      : activeSession.status === 'EXPIRED'
                        ? 'Expired'
                        : activeSession.status === 'CANCELLED'
                          ? 'Cancelled'
                          : 'Bound'}
                  </span>
                </div>

                {activeSession.status === 'ACTIVE' && (
                  <>
                    {activeSession.scannedAtMs && (
                      <div className="w-full rounded-[8px] bg-[#E6F4EC] border border-[#175938]/25 px-3 py-1.5 text-[11px] font-semibold text-[#175938] text-center">
                        Mobile phone opened this QR — waiting for employee to request OTP
                      </div>
                    )}
                    <AttendanceQrCode value={activeSession.scanUrl} size={220} />
                    <p className="text-[11px] text-center text-light-on-surface-variant max-w-xs">
                      Employee scans this QR using their mobile phone to request a 6-digit OTP on their registered WhatsApp.
                    </p>
                    <div className="flex items-center gap-1.5 w-full">
                      <div className="flex-1 min-w-0 text-[10px] font-mono text-light-on-surface-variant break-all bg-white border border-light-outline-variant/40 rounded px-2 py-1 text-center">
                        {activeSession.scanUrl}
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(activeSession.scanUrl);
                            setCopiedQrLink(true);
                            window.setTimeout(() => setCopiedQrLink(false), 1800);
                            showToast('QR scan URL copied.');
                          } catch {
                            // ignore
                          }
                        }}
                        className="px-2.5 py-1.5 rounded bg-white border border-light-outline-variant text-[10px] font-semibold text-light-primary shrink-0 cursor-pointer hover:bg-light-surface-container-low"
                      >
                        {copiedQrLink ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    {/ais-dev-|localhost|127\.0\.0\.1/i.test(activeSession.scanUrl) && (
                      <p className="text-[10px] text-[#8A4B08] bg-[#FFF3E0] border border-[#8A4B08]/25 rounded-[8px] px-2.5 py-1.5 text-center leading-relaxed">
                        <strong>Heads up:</strong> This QR currently uses a private preview/local URL ({/ais-dev-/i.test(activeSession.scanUrl) ? 'ais-dev requires Google developer login on phone' : 'localhost is unreachable from phone'}). Set your public/shared URL in <strong>Policies &amp; Setup</strong> so staff phones can open it.
                      </p>
                    )}
                  </>
                )}

                {activeSession.status === 'EXPIRED' && (
                  <div className="py-6 text-center flex flex-col items-center gap-2">
                    <XCircle className="w-10 h-10 text-[#8F1D18]" />
                    <p className="text-xs font-semibold text-[#8F1D18]">QR Session Expired</p>
                    <button
                      type="button"
                      onClick={() => void handleGenerateQr()}
                      className="px-4 py-2 rounded-[10px] bg-light-primary text-light-on-primary text-xs font-semibold cursor-pointer"
                    >
                      Generate New QR
                    </button>
                  </div>
                )}

                {activeSession.status !== 'ACTIVE' && activeSession.status !== 'EXPIRED' && (
                  <div className="w-full rounded-[10px] bg-white border border-light-outline-variant/50 p-3 text-xs flex flex-col gap-1">
                    <p className="font-semibold text-light-on-surface">
                      {activeSession.employeeName || 'Employee'} ({activeSession.employeeCode})
                    </p>
                    <p className="text-light-on-surface-variant">
                      WhatsApp: {activeSession.maskedPhone || '—'} · Session bound to {activeSession.deviceId}
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => void handleCancelQr()}
                  className="text-xs font-semibold text-[#8F1D18] hover:underline cursor-pointer"
                >
                  Cancel &amp; Invalidate Session
                </button>
              </div>
            )}

            {lastApprovedRecord && (
              <div className="rounded-[12px] bg-[#E6F4EC] border border-[#175938]/25 p-3.5 text-xs text-[#175938] flex flex-col gap-1">
                <div className="flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="w-4 h-4" />
                  Last Recorded: {lastApprovedRecord.employeeName} ({lastApprovedRecord.attendanceType})
                </div>
                <p>
                  Status: {lastApprovedRecord.status} · Server Time: {lastApprovedRecord.serverTimestampIst}
                </p>
              </div>
            )}
          </div>

          {/* Right Panel: Step 2 OTP -> Step 3 Live Photo -> Step 4 Verification & Admin Approval */}
          <div className="lg:col-span-7 rounded-[14px] bg-light-surface-container-lowest border border-light-outline-variant/60 p-5 shadow-sm flex flex-col gap-5">
            {/* Step 2: OTP Entry */}
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <h3 className="font-title text-title-md text-light-on-surface">
                  2. WhatsApp OTP Verification (Enter on Admin PC)
                </h3>
                {activeSession?.otpVerifiedAtMs && (
                  <span className="px-2 py-0.5 rounded-[6px] border text-[10px] font-bold uppercase bg-[#E6F4EC] text-[#175938] border-[#175938]/20">
                    OTP Verified
                  </span>
                )}
              </div>

              {activeSession?.status === 'OTP_SENT' ? (
                <div className="rounded-[12px] bg-[#FAF6F1] border border-light-outline-variant/50 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpInput}
                    onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Enter 6-digit OTP"
                    className="flex-1 px-4 py-2.5 rounded-[10px] border border-light-outline-variant bg-white font-mono text-lg tracking-[0.35em] text-center focus:outline-none focus:ring-2 focus:ring-light-primary/30"
                  />
                  <button
                    type="button"
                    disabled={otpBusy || otpInput.length !== 6}
                    onClick={() => void handleVerifyOtp()}
                    className="px-5 py-2.5 rounded-[10px] bg-light-primary text-light-on-primary text-xs font-semibold cursor-pointer disabled:opacity-45"
                  >
                    {otpBusy ? 'Verifying…' : 'Verify OTP'}
                  </button>
                  <span className="text-[11px] text-light-on-surface-variant shrink-0">
                    Attempts left: {activeSession.otpAttemptsRemaining ?? 3}
                  </span>
                </div>
              ) : activeSession?.otpVerifiedAtMs ? (
                <p className="text-xs text-[#175938] bg-[#E6F4EC]/70 rounded-[10px] px-3.5 py-2.5 border border-[#175938]/20">
                  WhatsApp OTP verified for <strong>{activeSession.employeeName}</strong> and immediately invalidated.
                </p>
              ) : (
                <p className="text-xs text-light-on-surface-variant bg-[#FAF6F1] rounded-[10px] px-3.5 py-2.5 border border-light-outline-variant/40">
                  {status?.whatsappConfigured
                    ? 'Waiting for employee to scan the active QR on their mobile phone and request OTP.'
                    : 'WhatsApp Business Cloud API is NOT CONFIGURED on the server. OTP delivery is disabled until WHATSAPP_CLOUD_TOKEN and WHATSAPP_PHONE_NUMBER_ID are set. You may use Manual Override below for testing/exceptions.'}
                </p>
              )}
            </div>

            {/* Step 3: Live Webcam Capture */}
            {activeSession?.otpVerifiedAtMs && (
              <div className="pt-4 border-t border-light-outline-variant/40 flex flex-col gap-3">
                <h3 className="font-title text-title-md text-light-on-surface">
                  3. Live Admin PC Webcam Capture &amp; Face Verification
                </h3>
                <AttendanceWebcamCapture
                  capturedPreview={liveCapturePreview}
                  disabled={captureBusy}
                  onCapture={(dataUrl) => void handleLiveCapture(dataUrl)}
                  onRetake={() => setLiveCapturePreview(null)}
                />

                {activeSession.captureId && !activeSession.faceStatus && (
                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                    <button
                      type="button"
                      disabled={verifyBusy}
                      onClick={() => void handleRunFaceVerify(false)}
                      className="px-4 py-2 rounded-[10px] bg-light-primary text-light-on-primary text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {verifyBusy ? 'Checking Provider…' : 'Run Face Match & Liveness Check'}
                    </button>
                    {status?.policy.allowAlternativeNonBiometric && (
                      <button
                        type="button"
                        disabled={verifyBusy}
                        onClick={() => void handleRunFaceVerify(true)}
                        className="px-4 py-2 rounded-[10px] border border-light-outline-variant bg-white text-light-on-surface text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Use Alternative Non-Biometric Verification
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Step 4: Admin Final Approval Panel */}
            {activeSession?.captureId && activeSession.faceStatus && (
              <div className="pt-4 border-t border-light-outline-variant/40 flex flex-col gap-3">
                <h3 className="font-title text-title-md text-light-on-surface">
                  4. Admin Final Review &amp; Approval
                </h3>

                <div className="rounded-[12px] border border-light-outline-variant/60 bg-[#FAF6F1] p-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="flex flex-col items-center gap-2">
                    {liveCapturePreview ? (
                      <img
                        src={liveCapturePreview}
                        alt="Live employee photo"
                        className="w-32 h-32 rounded-[12px] object-cover border border-light-outline-variant/60 shadow-sm"
                      />
                    ) : (
                      <div className="w-32 h-32 rounded-[12px] bg-[#E8DDD0] flex items-center justify-center text-xs text-light-on-surface-variant">
                        Captured
                      </div>
                    )}
                    <span className="text-[10px] font-mono text-light-on-surface-variant">
                      SHA: {activeSession.captureSha256?.slice(0, 12)}…
                    </span>
                  </div>

                  <div className="sm:col-span-2 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                    <div>
                      <span className="text-light-on-surface-variant block">Employee</span>
                      <strong>{activeSession.employeeName}</strong>
                    </div>
                    <div>
                      <span className="text-light-on-surface-variant block">Employee ID</span>
                      <strong className="font-mono">{activeSession.employeeCode}</strong>
                    </div>
                    <div>
                      <span className="text-light-on-surface-variant block">Attendance Type</span>
                      <strong>{activeSession.attendanceType}</strong>
                    </div>
                    <div>
                      <span className="text-light-on-surface-variant block">Device ID</span>
                      <strong className="font-mono">{activeSession.deviceId}</strong>
                    </div>
                    <div>
                      <span className="text-light-on-surface-variant block">WhatsApp OTP</span>
                      <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-[6px] border text-[10px] font-bold ${badgeClass('VERIFIED')}`}>
                        VERIFIED
                      </span>
                    </div>
                    <div>
                      <span className="text-light-on-surface-variant block">Face Match</span>
                      <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-[6px] border text-[10px] font-bold ${badgeClass(activeSession.faceStatus)}`}>
                        {activeSession.faceStatus}
                        {typeof activeSession.faceMatchScore === 'number'
                          ? ` (${(activeSession.faceMatchScore * 100).toFixed(1)}%)`
                          : ''}
                      </span>
                    </div>
                    <div>
                      <span className="text-light-on-surface-variant block">Liveness</span>
                      <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-[6px] border text-[10px] font-bold ${badgeClass(activeSession.livenessStatus)}`}>
                        {activeSession.livenessStatus}
                      </span>
                    </div>
                    <div>
                      <span className="text-light-on-surface-variant block">Server Time (IST)</span>
                      <strong className="font-mono text-[11px]">{liveServerClock}</strong>
                    </div>
                  </div>
                </div>

                {activeSession.faceMessage && (
                  <p className="text-xs text-[#8A4B08] bg-[#FFF3E0] border border-[#8A4B08]/25 rounded-[10px] px-3.5 py-2.5 leading-relaxed">
                    {activeSession.faceMessage}
                  </p>
                )}

                {!isFaceAutomatedPass && (
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-light-on-surface">
                      Mandatory Admin Exception / Visual Verification Reason *
                    </label>
                    <input
                      type="text"
                      value={approveReason}
                      onChange={(e) => setApproveReason(e.target.value)}
                      placeholder="e.g. Face API not configured; employee visually verified in person at counter with ID."
                      className="px-3.5 py-2.5 rounded-[10px] border border-light-outline-variant bg-white text-xs focus:outline-none focus:ring-2 focus:ring-light-primary/30"
                    />
                  </div>
                )}

                <button
                  type="button"
                  disabled={approveBusy || (!isFaceAutomatedPass && !approveReason.trim())}
                  onClick={() => void handleApproveAttendance()}
                  className="w-full py-3 rounded-[10px] bg-[#1E6B43] text-white text-sm font-semibold shadow-sm hover:opacity-95 cursor-pointer disabled:opacity-45"
                >
                  {approveBusy
                    ? 'Recording with Trusted Server Timestamp…'
                    : `Confirm ${activeSession.attendanceType === 'CHECK_IN' ? 'Check-In' : 'Check-Out'} Attendance`}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: EMPLOYEES, BIOMETRIC CONSENT & FACE ENROLLMENT             */}
      {/* ================================================================= */}
      {tab === 'employees' && (
        <div className="flex flex-col gap-5">
          {isStoreOwner && (
            <section className="rounded-[14px] bg-light-surface-container-lowest border border-light-outline-variant/60 p-5 shadow-sm flex flex-col gap-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h3 className="font-title text-title-md text-light-on-surface flex items-center gap-2">
                  <UserPlus className="w-5 h-5 text-light-primary" />
                  Enroll Employee for Smart QR Attendance
                </h3>
                {staff.length > 0 && (
                  <select
                    value={empLinkedStaffId}
                    onChange={(e) => {
                      const picked = staff.find((s) => s.id === e.target.value);
                      setEmpLinkedStaffId(e.target.value);
                      if (picked) {
                        setEmpName(picked.name);
                        setEmpPhone(picked.phone || '');
                        setEmpRole(picked.role);
                        setEmpOutlet(picked.outletName);
                        setEmpCode(`EMP-${picked.name.slice(0, 3).toUpperCase().replace(/[^A-Z]/g, 'X')}${String(employees.length + 1).padStart(2, '0')}`);
                      }
                    }}
                    className="px-3 py-1.5 rounded-[8px] border border-light-outline-variant bg-white text-xs"
                  >
                    <option value="">Quick-fill from OMS Staff…</option>
                    {staff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.role})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                <input
                  value={empName}
                  onChange={(e) => setEmpName(e.target.value)}
                  placeholder="Full Name *"
                  className="px-3 py-2 rounded-[8px] border border-light-outline-variant bg-white text-xs"
                />
                <input
                  value={empCode}
                  onChange={(e) => setEmpCode(e.target.value.toUpperCase())}
                  placeholder="Employee ID (e.g. EMP-01) *"
                  className="px-3 py-2 rounded-[8px] border border-light-outline-variant bg-white text-xs font-mono"
                />
                <input
                  value={empPhone}
                  onChange={(e) => setEmpPhone(e.target.value)}
                  placeholder="WhatsApp Phone (10 digits) *"
                  className="px-3 py-2 rounded-[8px] border border-light-outline-variant bg-white text-xs"
                />
                <input
                  value={empRole}
                  onChange={(e) => setEmpRole(e.target.value)}
                  placeholder="Role"
                  className="px-3 py-2 rounded-[8px] border border-light-outline-variant bg-white text-xs"
                />
                <input
                  type="number"
                  value={empSalary}
                  onChange={(e) => setEmpSalary(e.target.value)}
                  placeholder="Base Monthly Salary ₹"
                  className="px-3 py-2 rounded-[8px] border border-light-outline-variant bg-white text-xs"
                />
                <button
                  type="button"
                  onClick={() => void handleCreateEmployee()}
                  className="px-4 py-2 rounded-[8px] bg-light-primary text-light-on-primary text-xs font-semibold cursor-pointer"
                >
                  Enroll Employee
                </button>
              </div>
            </section>
          )}

          <section className="rounded-[14px] bg-light-surface-container-lowest border border-light-outline-variant/60 overflow-hidden shadow-sm">
            <div className="p-4 border-b border-light-outline-variant/40 flex items-center justify-between">
              <h3 className="font-title text-title-md text-light-on-surface">
                Enrolled Employees ({employees.length})
              </h3>
              <span className="text-[11px] text-light-on-surface-variant">
                Biometric consent is mandatory before enrolling face reference photos.
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#FAF6F1] text-light-on-surface-variant uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="p-3">Employee</th>
                    <th className="p-3">WhatsApp</th>
                    <th className="p-3">Role / Outlet</th>
                    <th className="p-3">Consent</th>
                    <th className="p-3">Face Enrolled</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant/30">
                  {employees.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-light-on-surface-variant">
                        No attendance employees enrolled yet. Add your first employee above.
                      </td>
                    </tr>
                  ) : (
                    employees.map((emp) => (
                      <tr key={emp.id} className="hover:bg-[#FAF6F1]/50">
                        <td className="p-3">
                          <p className="font-semibold text-light-on-surface">{emp.name}</p>
                          <p className="font-mono text-[10px] text-light-on-surface-variant">{emp.employeeCode}</p>
                        </td>
                        <td className="p-3 font-mono">{emp.whatsappPhone}</td>
                        <td className="p-3">
                          <p>{emp.role}</p>
                          <p className="text-[10px] text-light-on-surface-variant">{emp.outletName}</p>
                        </td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded-[6px] border text-[10px] font-bold ${badgeClass(emp.biometricConsentGranted ? 'VERIFIED' : 'CONSENT_REQUIRED')}`}>
                            {emp.biometricConsentGranted ? 'GRANTED' : 'REQUIRED'}
                          </span>
                        </td>
                        <td className="p-3">
                          {emp.enrolledFaceCaptureId ? (
                            <span className="text-[#175938] font-semibold">Yes</span>
                          ) : (
                            <span className="text-light-on-surface-variant">No</span>
                          )}
                        </td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded-[6px] border text-[10px] font-bold ${badgeClass(emp.active ? 'ACTIVE' : 'SUSPENDED')}`}>
                            {emp.active ? 'ACTIVE' : 'INACTIVE'}
                          </span>
                        </td>
                        <td className="p-3 text-right flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setConsentTarget(emp);
                              setConsentSignedName(emp.name);
                              setConsentGranted(emp.biometricConsentGranted);
                              setConsentAltRequested(!emp.biometricConsentGranted);
                            }}
                            className="px-2.5 py-1 rounded-[6px] border border-light-outline-variant bg-white text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1"
                          >
                            <FileCheck2 className="w-3 h-3" />
                            Consent
                          </button>
                          {isStoreOwner && (
                            <button
                              type="button"
                              disabled={!emp.biometricConsentGranted}
                              onClick={() => {
                                setEnrollTarget(emp);
                                setEnrollPreview(null);
                              }}
                              className="px-2.5 py-1 rounded-[6px] bg-light-primary text-light-on-primary text-[11px] font-semibold cursor-pointer disabled:opacity-40 inline-flex items-center gap-1"
                            >
                              <Camera className="w-3 h-3" />
                              Enroll Face
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {consents.length > 0 && (
            <section className="rounded-[14px] bg-light-surface-container-lowest border border-light-outline-variant/60 p-4 shadow-sm">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant mb-2">
                Recent Biometric Consent History (Immutable)
              </h4>
              <div className="flex flex-col gap-1.5 text-xs">
                {consents.slice(0, 8).map((c) => (
                  <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5 border-b border-light-outline-variant/30 last:border-0">
                    <span>
                      <strong>{c.employeeName}</strong> ({c.employeeCode}) —{' '}
                      {c.consentGranted ? 'Granted biometric consent' : 'Declined / opted for alternative verification'} ({c.noticeVersion})
                    </span>
                    <span className="font-mono text-[10px] text-light-on-surface-variant">
                      Signed: {c.signedByName} · {new Date(c.recordedAtIso).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: REGISTERED AUTHORIZED ADMIN PC DEVICES                     */}
      {/* ================================================================= */}
      {tab === 'devices' && (
        <div className="flex flex-col gap-5">
          {isStoreOwner && (
            <section className="rounded-[14px] bg-light-surface-container-lowest border border-light-outline-variant/60 p-5 shadow-sm flex flex-col gap-3">
              <h3 className="font-title text-title-md text-light-on-surface">
                Authorize Official Shop Admin PC
              </h3>
              <p className="text-xs text-light-on-surface-variant">
                Single-PC security mode allows only ONE active authorized desktop computer to generate attendance QR sessions. Server verifies a CSPRNG SHA-256 hashed device token — never IP address or browser fingerprint alone.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  value={newDeviceLabel}
                  onChange={(e) => setNewDeviceLabel(e.target.value)}
                  placeholder="Device Label (e.g. Shop Counter PC)"
                  className="px-3 py-2 rounded-[8px] border border-light-outline-variant bg-white text-xs"
                />
                <input
                  value={newDeviceOutlet}
                  onChange={(e) => setNewDeviceOutlet(e.target.value)}
                  placeholder="Outlet Location"
                  className="px-3 py-2 rounded-[8px] border border-light-outline-variant bg-white text-xs"
                />
                <button
                  type="button"
                  onClick={() => void handleRegisterDevice()}
                  className="px-4 py-2 rounded-[8px] bg-light-primary text-light-on-primary text-xs font-semibold cursor-pointer"
                >
                  Register &amp; Pair This PC
                </button>
              </div>

              {issuedOneTimeToken && (
                <div className="rounded-[10px] bg-[#E6F4EC] border border-[#175938]/25 p-3 text-xs text-[#175938]">
                  <strong>Device paired locally to this browser:</strong>{' '}
                  <span className="font-mono">{issuedOneTimeToken.deviceId}</span>. Token prefix:{' '}
                  <span className="font-mono">{issuedOneTimeToken.token.slice(0, 6)}••••</span> (full token stored securely on this PC only; hashed on server).
                </div>
              )}
            </section>
          )}

          <section className="rounded-[14px] bg-light-surface-container-lowest border border-light-outline-variant/60 overflow-hidden shadow-sm">
            <div className="p-4 border-b border-light-outline-variant/40 flex items-center justify-between">
              <h3 className="font-title text-title-md text-light-on-surface">
                Registered Devices ({devices.length})
              </h3>
              {pairing && (
                <button
                  type="button"
                  onClick={() => {
                    clearLocalDevicePairing();
                    void loadStatus();
                    showToast('Local PC pairing cleared from this browser.');
                  }}
                  className="text-xs font-semibold text-[#8F1D18] underline cursor-pointer"
                >
                  Unpair This Browser
                </button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#FAF6F1] text-light-on-surface-variant uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="p-3">Device ID</th>
                    <th className="p-3">Label / Outlet</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Registered By</th>
                    <th className="p-3">Token Prefix</th>
                    <th className="p-3 text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant/30">
                  {devices.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-light-on-surface-variant">
                        No official attendance PC registered yet.
                      </td>
                    </tr>
                  ) : (
                    devices.map((d) => (
                      <tr key={d.id}>
                        <td className="p-3 font-mono font-semibold">
                          {d.deviceId}
                          {pairing?.deviceId === d.deviceId && (
                            <span className="ml-2 text-[10px] text-[#175938]">(This PC)</span>
                          )}
                        </td>
                        <td className="p-3">
                          <p className="font-medium">{d.label}</p>
                          <p className="text-[10px] text-light-on-surface-variant">{d.outletName}</p>
                        </td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded-[6px] border text-[10px] font-bold ${badgeClass(d.status)}`}>
                            {d.status}
                          </span>
                        </td>
                        <td className="p-3">{d.registeredByEmail}</td>
                        <td className="p-3 font-mono">{d.tokenPrefix}••••</td>
                        <td className="p-3 text-right flex items-center justify-end gap-1.5">
                          {isStoreOwner && d.status === 'ACTIVE' && (
                            <button
                              type="button"
                              onClick={() => void handleDeviceStatusChange(d.deviceId, 'SUSPENDED')}
                              className="px-2.5 py-1 rounded-[6px] border border-[#8A4B08]/40 text-[#8A4B08] text-[11px] font-semibold cursor-pointer"
                            >
                              Suspend
                            </button>
                          )}
                          {isStoreOwner && d.status === 'SUSPENDED' && (
                            <button
                              type="button"
                              onClick={() => void handleDeviceStatusChange(d.deviceId, 'ACTIVE')}
                              className="px-2.5 py-1 rounded-[6px] border border-[#175938]/40 text-[#175938] text-[11px] font-semibold cursor-pointer"
                            >
                              Activate
                            </button>
                          )}
                          {isStoreOwner && d.status !== 'REVOKED' && (
                            <button
                              type="button"
                              onClick={() => void handleDeviceStatusChange(d.deviceId, 'REVOKED')}
                              className="px-2.5 py-1 rounded-[6px] bg-[#8F1D18] text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Revoke
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: ATTENDANCE RECORDS, LEAVES & IMMUTABLE AUDIT LOGS          */}
      {/* ================================================================= */}
      {tab === 'records' && (
        <div className="flex flex-col gap-5">
          {isStoreOwner && employees.length > 0 && (
            <section className="rounded-[14px] bg-light-surface-container-lowest border border-light-outline-variant/60 p-4 shadow-sm flex flex-wrap items-end gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-semibold uppercase text-light-on-surface-variant">
                  Record Approved Leave
                </label>
                <select
                  value={leaveEmpId}
                  onChange={(e) => setLeaveEmpId(e.target.value)}
                  className="px-3 py-2 rounded-[8px] border border-light-outline-variant bg-white text-xs"
                >
                  <option value="">Select Employee</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name} ({e.employeeCode})
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="date"
                value={leaveDate}
                onChange={(e) => setLeaveDate(e.target.value)}
                className="px-3 py-2 rounded-[8px] border border-light-outline-variant bg-white text-xs"
              />
              <input
                value={leaveReason}
                onChange={(e) => setLeaveReason(e.target.value)}
                placeholder="Approved Leave Reason"
                className="flex-1 min-w-[200px] px-3 py-2 rounded-[8px] border border-light-outline-variant bg-white text-xs"
              />
              <button
                type="button"
                onClick={() => void handleRecordLeave()}
                className="px-4 py-2 rounded-[8px] bg-light-primary text-light-on-primary text-xs font-semibold cursor-pointer"
              >
                Save Leave
              </button>
            </section>
          )}

          <section className="rounded-[14px] bg-light-surface-container-lowest border border-light-outline-variant/60 overflow-hidden shadow-sm">
            <div className="p-4 border-b border-light-outline-variant/40">
              <h3 className="font-title text-title-md text-light-on-surface">
                Verified Attendance Records ({records.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#FAF6F1] text-light-on-surface-variant uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="p-3">Employee</th>
                    <th className="p-3">Type</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Server Time (IST)</th>
                    <th className="p-3">Device / Approver</th>
                    <th className="p-3">Late / OT</th>
                    <th className="p-3 text-right">Evidence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant/30">
                  {records.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-light-on-surface-variant">
                        No attendance records captured yet.
                      </td>
                    </tr>
                  ) : (
                    records.map((r) => (
                      <tr key={r.id}>
                        <td className="p-3">
                          <p className="font-semibold">{r.employeeName}</p>
                          <p className="font-mono text-[10px] text-light-on-surface-variant">{r.employeeCode}</p>
                        </td>
                        <td className="p-3 font-semibold">{r.attendanceType}</td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded-[6px] border text-[10px] font-bold ${badgeClass(r.status)}`}>
                            {r.status}
                          </span>
                          {r.reason && (
                            <p className="text-[10px] text-light-on-surface-variant mt-1 max-w-[200px] truncate" title={r.reason}>
                              {r.reason}
                            </p>
                          )}
                        </td>
                        <td className="p-3 font-mono text-[11px]">{r.serverTimestampIst}</td>
                        <td className="p-3">
                          <p className="font-mono text-[10px]">{r.deviceId}</p>
                          <p className="text-[10px] text-light-on-surface-variant">{r.approvedByEmail}</p>
                        </td>
                        <td className="p-3 font-mono text-[11px]">
                          {r.lateMinutes > 0 ? `Late ${r.lateMinutes}m` : 'On time'}
                          {r.overtimeMinutes > 0 ? ` · OT ${r.overtimeMinutes}m` : ''}
                        </td>
                        <td className="p-3 text-right">
                          <button
                            type="button"
                            onClick={() => void handleInspectPhoto(r)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-light-outline-variant bg-white text-[11px] font-semibold cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            Photo
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Immutable Audit Logs */}
          <section className="rounded-[14px] bg-light-surface-container-lowest border border-light-outline-variant/60 p-4 shadow-sm flex flex-col gap-3">
            <h3 className="font-title text-title-md text-light-on-surface">
              Immutable Audit Trail ({auditLogs.length})
            </h3>
            <div className="max-h-96 overflow-y-auto divide-y divide-light-outline-variant/30 text-xs">
              {auditLogs.length === 0 ? (
                <p className="py-6 text-center text-light-on-surface-variant">No audit events recorded yet.</p>
              ) : (
                auditLogs.map((a) => (
                  <div key={a.id} className="py-2.5 flex flex-col gap-0.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-light-on-surface">
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#FAF6F1] border border-light-outline-variant/50 mr-1.5">
                          {a.action}
                        </span>
                        {a.summary}
                      </span>
                      <span className="font-mono text-[10px] text-light-on-surface-variant">
                        {new Date(a.serverTimestampIso).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <p className="text-[10px] text-light-on-surface-variant">
                      Actor: {a.actorEmail} ({a.actorRole}) {a.deviceId ? `· Device: ${a.deviceId}` : ''}
                    </p>
                  </div>
                ))
              )}
            </div>
          </section>

          {verLogs.length > 0 && (
            <section className="rounded-[14px] bg-light-surface-container-lowest border border-light-outline-variant/60 p-4 shadow-sm">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant mb-2">
                Verification Step Log (Recent)
              </h4>
              <div className="max-h-60 overflow-y-auto divide-y divide-light-outline-variant/25 text-[11px]">
                {verLogs.slice(0, 40).map((l) => (
                  <div key={l.id} className="py-1.5 flex items-center justify-between gap-3">
                    <span>
                      <strong className="font-mono">{l.step}</strong>: {l.message}
                    </span>
                    <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold shrink-0 ${badgeClass(l.result)}`}>
                      {l.result}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 5: POLICIES, SCHEDULES & PROVIDER SETUP GUIDE                 */}
      {/* ================================================================= */}
      {tab === 'policies' && policyDraft && (
        <div className="flex flex-col gap-5">
          <section className="rounded-[14px] bg-light-surface-container-lowest border border-light-outline-variant/60 p-5 shadow-sm flex flex-col gap-4">
            <h3 className="font-title text-title-md text-light-on-surface">
              Security, Expiry, Biometric &amp; Retention Policy
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <label className="flex flex-col gap-1">
                <span>QR Expiry (seconds)</span>
                <input
                  type="number"
                  value={policyDraft.qrExpirySeconds}
                  onChange={(e) => setPolicyDraft({ ...policyDraft, qrExpirySeconds: Number(e.target.value) })}
                  className="px-3 py-2 rounded-[8px] border border-light-outline-variant bg-white"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span>OTP Expiry (seconds)</span>
                <input
                  type="number"
                  value={policyDraft.otpExpirySeconds}
                  onChange={(e) => setPolicyDraft({ ...policyDraft, otpExpirySeconds: Number(e.target.value) })}
                  className="px-3 py-2 rounded-[8px] border border-light-outline-variant bg-white"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span>Face Match Threshold (0–1)</span>
                <input
                  type="number"
                  step="0.01"
                  value={policyDraft.faceMatchThreshold}
                  onChange={(e) => setPolicyDraft({ ...policyDraft, faceMatchThreshold: Number(e.target.value) })}
                  className="px-3 py-2 rounded-[8px] border border-light-outline-variant bg-white"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span>Biometric Retention (days)</span>
                <input
                  type="number"
                  value={policyDraft.biometricRetentionDays}
                  onChange={(e) => setPolicyDraft({ ...policyDraft, biometricRetentionDays: Number(e.target.value) })}
                  className="px-3 py-2 rounded-[8px] border border-light-outline-variant bg-white"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-5 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={policyDraft.enforceStrictAttendanceWindows}
                  onChange={(e) => setPolicyDraft({ ...policyDraft, enforceStrictAttendanceWindows: e.target.checked })}
                />
                Enforce Strict Attendance Windows
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={policyDraft.requireBiometricConsent}
                  onChange={(e) => setPolicyDraft({ ...policyDraft, requireBiometricConsent: e.target.checked })}
                />
                Require Biometric Consent Before Face Enrollment
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={policyDraft.allowAlternativeNonBiometric}
                  onChange={(e) => setPolicyDraft({ ...policyDraft, allowAlternativeNonBiometric: e.target.checked })}
                />
                Allow Alternative Non-Biometric Verification
              </label>
            </div>
            <div className="flex flex-col gap-1 text-xs">
              <label className="font-semibold text-light-on-surface">
                Public Mobile QR Scan Base URL (Optional — recommended for staff phones)
              </label>
              <input
                type="url"
                value={publicScanBaseUrlDraft}
                onChange={(e) => setPublicScanBaseUrlDraft(e.target.value)}
                placeholder="https://ais-pre-mtcl6rl4csisfqes3agpi3-856761532823.asia-east1.run.app"
                className="px-3 py-2 rounded-[8px] border border-light-outline-variant bg-white font-mono text-xs"
              />
              <span className="text-[11px] text-light-on-surface-variant">
                Leave empty to use the current browser origin. Use your live public domain or shared HTTPS URL so staff phones never hit a developer login gate.
              </span>
            </div>
            {isStoreOwner && (
              <div>
                <button
                  type="button"
                  onClick={() => void handleSavePolicy()}
                  className="px-5 py-2.5 rounded-[10px] bg-light-primary text-light-on-primary text-xs font-semibold cursor-pointer"
                >
                  Save Global Policy
                </button>
              </div>
            )}
          </section>

          <section className="rounded-[14px] bg-light-surface-container-lowest border border-light-outline-variant/60 p-5 shadow-sm flex flex-col gap-4">
            <h3 className="font-title text-title-md text-light-on-surface">
              Attendance Windows &amp; Shift Schedules (IST)
            </h3>
            <div className="flex flex-col gap-4">
              {scheduleDrafts.map((sched, idx) => (
                <div key={sched.id} className="rounded-[12px] border border-light-outline-variant/50 bg-[#FAF6F1] p-4 flex flex-col gap-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <strong>{sched.name}</strong>
                    {isStoreOwner && (
                      <button
                        type="button"
                        onClick={() => void handleSaveSchedule(sched)}
                        className="px-3 py-1.5 rounded-[8px] bg-light-primary text-light-on-primary text-[11px] font-semibold cursor-pointer"
                      >
                        Update Window
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                    {(
                      [
                        ['shiftStartIst', 'Shift Start'],
                        ['shiftEndIst', 'Shift End'],
                        ['checkInWindowStartIst', 'Check-In Open'],
                        ['checkInWindowEndIst', 'Check-In Close'],
                        ['checkOutWindowStartIst', 'Check-Out Open'],
                        ['checkOutWindowEndIst', 'Check-Out Close'],
                      ] as const
                    ).map(([field, label]) => (
                      <label key={field} className="flex flex-col gap-1">
                        <span className="text-[10px] text-light-on-surface-variant">{label}</span>
                        <input
                          value={sched[field]}
                          onChange={(e) => {
                            const next = [...scheduleDrafts];
                            next[idx] = { ...sched, [field]: e.target.value };
                            setScheduleDrafts(next);
                          }}
                          className="px-2 py-1.5 rounded border border-light-outline-variant bg-white font-mono"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-[14px] bg-light-surface-container-lowest border border-light-outline-variant/60 p-5 shadow-sm flex flex-col gap-2 text-xs text-light-on-surface-variant">
            <h3 className="font-title text-title-md text-light-on-surface">
              Real Provider Configuration (Server Environment Variables)
            </h3>
            <p>
              This system never simulates WhatsApp OTP delivery or fakes face/liveness scores. Configure these variables in your server environment:
            </p>
            <div className="rounded-[10px] bg-[#211510] text-[#F7E6CA] p-3.5 font-mono text-[11px] leading-relaxed overflow-x-auto">
              <div># WhatsApp Business Cloud API (Meta Graph API v21.0)</div>
              <div>WHATSAPP_CLOUD_TOKEN=your_system_user_token</div>
              <div>WHATSAPP_PHONE_NUMBER_ID=123456789012345</div>
              <div>WHATSAPP_OTP_TEMPLATE_NAME=your_approved_auth_template</div>
              <div className="mt-2"># Face Verification Provider (choose azure-face or facepp)</div>
              <div>FACE_PROVIDER=azure-face</div>
              <div>AZURE_FACE_ENDPOINT=https://your-resource.cognitiveservices.azure.com</div>
              <div>AZURE_FACE_KEY=your_azure_face_key</div>
              <div className="mt-2"># Cryptographic HMAC secret (32+ random chars)</div>
              <div>ATTENDANCE_SIGNING_SECRET=your_random_server_secret</div>
            </div>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 6: PAYROLL & BONUS ENGINE                                     */}
      {/* ================================================================= */}
      {tab === 'payroll' && (
        <div className="flex flex-col gap-5">
          <section className="rounded-[14px] bg-light-surface-container-lowest border border-light-outline-variant/60 p-5 shadow-sm flex flex-wrap items-end justify-between gap-3">
            <div className="flex items-end gap-3">
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-semibold">Payroll Month</span>
                <input
                  type="month"
                  value={payrollMonth}
                  onChange={(e) => setPayrollMonth(e.target.value)}
                  className="px-3 py-2 rounded-[8px] border border-light-outline-variant bg-white"
                />
              </label>
              <button
                type="button"
                onClick={() => void handlePreviewPayroll()}
                className="px-4 py-2 rounded-[8px] bg-light-primary text-light-on-primary text-xs font-semibold cursor-pointer"
              >
                Calculate Attendance Payroll Preview
              </button>
            </div>
            {bonusPolicy && (
              <div className="text-[11px] text-light-on-surface-variant">
                Bonus: ₹{bonusPolicy.perfectAttendanceBonus} (max {bonusPolicy.maxLateDaysForBonus} late) · OT: {bonusPolicy.overtimeHourlyRateMultiplier}x · Late Penalty: ₹{bonusPolicy.latePenaltyPerIncident}
              </div>
            )}
          </section>

          {isStoreOwner && employees.length > 0 && (
            <section className="rounded-[14px] bg-light-surface-container-lowest border border-light-outline-variant/60 p-4 shadow-sm flex flex-wrap items-end gap-2.5 text-xs">
              <select
                value={adjEmpId}
                onChange={(e) => setAdjEmpId(e.target.value)}
                className="px-3 py-2 rounded-[8px] border border-light-outline-variant bg-white"
              >
                <option value="">Adjustment Employee</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
              <select
                value={adjType}
                onChange={(e) => setAdjType(e.target.value as typeof adjType)}
                className="px-3 py-2 rounded-[8px] border border-light-outline-variant bg-white"
              >
                <option value="INCENTIVE">Incentive</option>
                <option value="PERFORMANCE_BONUS">Performance Bonus</option>
                <option value="LAWFUL_DEDUCTION">Lawful Deduction</option>
              </select>
              <input
                type="number"
                value={adjAmount}
                onChange={(e) => setAdjAmount(e.target.value)}
                placeholder="Amount ₹"
                className="w-28 px-3 py-2 rounded-[8px] border border-light-outline-variant bg-white"
              />
              <input
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                placeholder="Reason *"
                className="flex-1 min-w-[180px] px-3 py-2 rounded-[8px] border border-light-outline-variant bg-white"
              />
              <button
                type="button"
                onClick={() => void handleAddAdjustment()}
                className="px-3.5 py-2 rounded-[8px] bg-light-secondary text-light-on-secondary font-semibold cursor-pointer"
              >
                Add Adjustment
              </button>
            </section>
          )}

          <section className="rounded-[14px] bg-light-surface-container-lowest border border-light-outline-variant/60 overflow-hidden shadow-sm">
            <div className="p-4 border-b border-light-outline-variant/40">
              <h3 className="font-title text-title-md text-light-on-surface">
                Monthly Payroll Sheet ({payrollMonth}) — Never auto-finalized without Owner approval
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#FAF6F1] text-light-on-surface-variant uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="p-3">Employee</th>
                    <th className="p-3">P / L / HD / A / LV</th>
                    <th className="p-3">Base</th>
                    <th className="p-3">OT + Bonus + Inc</th>
                    <th className="p-3">Deductions</th>
                    <th className="p-3">Net Pay</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant/30">
                  {payrollRecords.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-light-on-surface-variant">
                        Click &ldquo;Calculate Attendance Payroll Preview&rdquo; to compute this month&rsquo;s sheet.
                      </td>
                    </tr>
                  ) : (
                    payrollRecords.map((p) => (
                      <tr key={p.id}>
                        <td className="p-3 font-semibold">{p.employeeName}</td>
                        <td className="p-3 font-mono">
                          {p.presentDays} / {p.lateDays} / {p.halfDays} / {p.absentDays} / {p.approvedLeaveDays}
                        </td>
                        <td className="p-3 font-mono">₹{p.baseMonthlySalary.toLocaleString('en-IN')}</td>
                        <td className="p-3 font-mono text-[#175938]">
                          +₹{(p.overtimePay + p.attendanceBonus + p.performanceBonus + p.incentives).toLocaleString('en-IN')}
                        </td>
                        <td className="p-3 font-mono text-[#8F1D18]">
                          -₹{p.lawfulDeductions.toLocaleString('en-IN')}
                        </td>
                        <td className="p-3 font-mono font-bold">₹{p.netPay.toLocaleString('en-IN')}</td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded-[6px] border text-[10px] font-bold ${badgeClass(p.status)}`}>
                            {p.status}
                          </span>
                        </td>
                        <td className="p-3 text-right">
                          {isStoreOwner && p.status === 'DRAFT_PREVIEW' && (
                            <button
                              type="button"
                              onClick={() => void handleApprovePayroll(p.id)}
                              className="px-3 py-1 rounded-[6px] bg-[#1E6B43] text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Approve Final
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {adjustments.length > 0 && (
            <section className="rounded-[14px] bg-light-surface-container-lowest border border-light-outline-variant/60 p-4 text-xs">
              <h4 className="font-semibold mb-2">Adjustments ({adjustments.length})</h4>
              {adjustments.map((a) => (
                <div key={a.id} className="flex justify-between py-1 border-b border-light-outline-variant/25 last:border-0">
                  <span>{a.type} — {a.reason}</span>
                  <span className="font-mono font-semibold">₹{a.amount}</span>
                </div>
              ))}
            </section>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 7: ANALYTICS DASHBOARD                                        */}
      {/* ================================================================= */}
      {tab === 'analytics' && dashboard && (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              ['Active Staff', dashboard.totalActiveEmployees, 'text-light-on-surface'],
              ['Checked In Today', dashboard.checkedInToday, 'text-[#175938]'],
              ['Late Today', dashboard.lateToday, 'text-[#8A4B08]'],
              ['Absent Today', dashboard.absentToday, 'text-[#8F1D18]'],
              ['Checked Out Today', dashboard.checkedOutToday, 'text-light-primary'],
              ['Failures (7d)', dashboard.verificationFailures7d, 'text-[#8F1D18]'],
              ['Replay Blocks (7d)', dashboard.replayBlocks7d, 'text-[#8F1D18]'],
              ['Manual Overrides (7d)', dashboard.manualAttendances7d, 'text-[#8A4B08]'],
            ].map(([label, val, color]) => (
              <div
                key={String(label)}
                className="rounded-[12px] bg-light-surface-container-lowest border border-light-outline-variant/60 p-4 shadow-sm"
              >
                <p className="text-[11px] uppercase tracking-wider text-light-on-surface-variant font-label">
                  {label}
                </p>
                <p className={`text-2xl font-bold font-mono mt-1 ${color}`}>{val}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="rounded-[14px] bg-light-surface-container-lowest border border-light-outline-variant/60 p-4 shadow-sm">
              <h3 className="font-title text-title-md text-light-on-surface mb-3">
                Recent Verification Failures (7 Days)
              </h3>
              {dashboard.recentFailures.length === 0 ? (
                <p className="text-xs text-light-on-surface-variant py-4">Zero failures logged.</p>
              ) : (
                <div className="divide-y divide-light-outline-variant/30 text-xs">
                  {dashboard.recentFailures.map((f) => (
                    <div key={f.id} className="py-2">
                      <p className="font-semibold text-[#8F1D18]">{f.step}</p>
                      <p className="text-light-on-surface-variant">{f.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-[14px] bg-light-surface-container-lowest border border-light-outline-variant/60 p-4 shadow-sm">
              <h3 className="font-title text-title-md text-light-on-surface mb-3">
                ADMIN_MANUAL_ATTENDANCE Reports (7 Days)
              </h3>
              {dashboard.manualReports.length === 0 ? (
                <p className="text-xs text-light-on-surface-variant py-4">No manual overrides recorded.</p>
              ) : (
                <div className="divide-y divide-light-outline-variant/30 text-xs">
                  {dashboard.manualReports.map((m) => (
                    <div key={m.id} className="py-2">
                      <p className="font-semibold">
                        {m.employeeName} ({m.attendanceType}) · {m.serverTimestampIst}
                      </p>
                      <p className="text-light-on-surface-variant">Reason: {m.reason}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODALS: MANUAL ATTENDANCE, CONSENT, ENROLL FACE, PHOTO INSPECT    */}
      {/* ================================================================= */}
      {manualOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-[16px] bg-light-surface-container-lowest border border-light-outline-variant p-5 shadow-2xl flex flex-col gap-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-title text-title-lg text-[#8F1D18]">
                  ADMIN_MANUAL_ATTENDANCE
                </h3>
                <p className="text-xs text-light-on-surface-variant mt-0.5">
                  Uses current trusted server time ONLY (zero backdating). Requires fresh live webcam photo &amp; mandatory reason. Super Admin is notified.
                </p>
              </div>
              <button type="button" onClick={() => setManualOpen(false)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <select
                value={manualEmpId}
                onChange={(e) => setManualEmpId(e.target.value)}
                className="px-3 py-2 rounded-[8px] border border-light-outline-variant bg-white"
              >
                <option value="">Select Employee *</option>
                {employees.filter((e) => e.active).map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} ({e.employeeCode})
                  </option>
                ))}
              </select>
              <select
                value={manualType}
                onChange={(e) => setManualType(e.target.value as AttendanceType)}
                className="px-3 py-2 rounded-[8px] border border-light-outline-variant bg-white"
              >
                <option value="CHECK_IN">CHECK_IN</option>
                <option value="CHECK_OUT">CHECK_OUT</option>
              </select>
            </div>

            <div className="text-[11px] font-mono bg-[#FAF6F1] border border-light-outline-variant/50 rounded-[8px] px-3 py-2">
              Locked Server Timestamp: {liveServerClock} (no backdating permitted)
            </div>

            <AttendanceWebcamCapture
              capturedPreview={manualCapturePreview}
              disabled={manualBusy}
              onCapture={(url) => void handleManualCapture(url)}
              onRetake={() => {
                setManualCapturePreview(null);
                setManualCaptureId(null);
              }}
              label="Mandatory Fresh Live Photo"
            />

            <div className="flex flex-col gap-1">
              <textarea
                rows={3}
                value={manualReason}
                onChange={(e) => setManualReason(e.target.value)}
                placeholder="Mandatory reason (min 10 chars, e.g. Attendance window closed / WhatsApp API outage — verified in person)"
                className="w-full min-h-[72px] shrink-0 px-3 py-2 rounded-[8px] border border-light-outline-variant bg-white text-xs leading-relaxed resize-y"
              />
              <span className={`text-[11px] ${manualReason.trim().length >= 10 ? 'text-[#175938]' : 'text-light-on-surface-variant'}`}>
                Reason length: {manualReason.trim().length} / 10 characters minimum
              </span>
            </div>

            <button
              type="button"
              disabled={manualBusy || !manualCaptureId || !manualEmpId || manualReason.trim().length < 10}
              onClick={() => void handleSubmitManualAttendance()}
              className="w-full py-2.5 rounded-[10px] bg-[#8F1D18] text-white text-xs font-semibold cursor-pointer disabled:opacity-45"
            >
              {manualBusy ? 'Saving…' : 'Record ADMIN_MANUAL_ATTENDANCE & Alert Super Admin'}
            </button>
          </div>
        </div>
      )}

      {consentTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-[16px] bg-light-surface-container-lowest p-5 shadow-2xl flex flex-col gap-3">
            <div className="flex justify-between items-center">
              <h3 className="font-title text-title-md">Biometric Consent — {consentTarget.name}</h3>
              <button type="button" onClick={() => setConsentTarget(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-light-on-surface-variant leading-relaxed">
              Notice {status?.policy.privacyNoticeVersion}: Live photos are used solely for shift attendance verification and retained for {status?.policy.biometricRetentionDays} days. Employees may decline biometric matching and request the alternative non-biometric procedure.
            </p>
            <label className="text-xs inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={consentGranted} onChange={(e) => setConsentGranted(e.target.checked)} />
              Employee GRANTS consent for biometric face verification
            </label>
            <label className="text-xs inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={consentAltRequested} onChange={(e) => setConsentAltRequested(e.target.checked)} />
              Enable Alternative Non-Biometric Verification
            </label>
            <input
              value={consentSignedName}
              onChange={(e) => setConsentSignedName(e.target.value)}
              placeholder="Employee Signed Name *"
              className="px-3 py-2 rounded-[8px] border border-light-outline-variant bg-white text-xs"
            />
            <input
              value={consentNotes}
              onChange={(e) => setConsentNotes(e.target.value)}
              placeholder="Optional witness/notes"
              className="px-3 py-2 rounded-[8px] border border-light-outline-variant bg-white text-xs"
            />
            <button
              type="button"
              onClick={() => void handleSaveConsent()}
              className="py-2.5 rounded-[10px] bg-light-primary text-light-on-primary text-xs font-semibold cursor-pointer"
            >
              Record Consent Decision
            </button>
          </div>
        </div>
      )}

      {enrollTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-[16px] bg-light-surface-container-lowest p-5 shadow-2xl flex flex-col gap-3">
            <div className="flex justify-between items-center">
              <h3 className="font-title text-title-md">Enroll Reference Face — {enrollTarget.name}</h3>
              <button type="button" onClick={() => setEnrollTarget(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <AttendanceWebcamCapture
              capturedPreview={enrollPreview}
              onCapture={setEnrollPreview}
              onRetake={() => setEnrollPreview(null)}
              label="Capture Clear Front-Facing Reference Photo"
            />
            <button
              type="button"
              disabled={!enrollPreview}
              onClick={() => void handleSaveFaceEnrollment()}
              className="py-2.5 rounded-[10px] bg-light-primary text-light-on-primary text-xs font-semibold cursor-pointer disabled:opacity-45"
            >
              Save Enrolled Reference Photo
            </button>
          </div>
        </div>
      )}

      {inspectRecord && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-[16px] bg-light-surface-container-lowest p-5 shadow-2xl flex flex-col gap-3">
            <div className="flex justify-between items-center">
              <h3 className="font-title text-title-md">
                Evidence — {inspectRecord.employeeName}
              </h3>
              <button type="button" onClick={() => setInspectRecord(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {inspectPhotoUrl ? (
              <img
                src={inspectPhotoUrl}
                alt="Authenticated attendance capture"
                className="w-full rounded-[12px] border border-light-outline-variant/60 object-cover"
              />
            ) : (
              <div className="h-48 rounded-[12px] bg-[#FAF6F1] flex items-center justify-center text-xs text-light-on-surface-variant">
                Loading private capture or expired per retention policy…
              </div>
            )}
            <div className="text-xs flex flex-col gap-1">
              <p><strong>{inspectRecord.attendanceType}</strong> · {inspectRecord.status}</p>
              <p className="font-mono text-[11px]">{inspectRecord.serverTimestampIst}</p>
              <p className="text-light-on-surface-variant">SHA-256: {inspectRecord.captureSha256}</p>
              {inspectRecord.reason && <p>Reason: {inspectRecord.reason}</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
