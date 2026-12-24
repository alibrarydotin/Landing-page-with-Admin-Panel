import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  ScanFace,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  X,
} from 'lucide-react';
import { AttendanceWebcamCapture } from './AttendanceWebcamCapture';
import { useCamera } from '../context/CameraContext';
import {
  attendanceFetch,
  clearAdminUnlockToken,
  saveAdminUnlockToken,
} from '../utils/attendanceApi';
import { detectAndExtractFace, type FaceBox, loadFaceModels } from '../utils/faceEngine';
import type { AdminSecurityStatus } from '../types/attendance';

interface AdminSecurityModalProps {
  securityStatus: AdminSecurityStatus | null;
  attemptedAction?: string;
  targetEntity?: string;
  isOwner: boolean;
  fullPageGate?: boolean;
  onClose: () => void;
  onUnlocked: (nextStatus: AdminSecurityStatus) => void;
  onStatusChanged: (nextStatus: AdminSecurityStatus) => void;
  onRequestAdminFaceEnroll: () => void;
}

export function AdminSecurityModal({
  securityStatus,
  attemptedAction = 'Protected Admin Action',
  targetEntity,
  isOwner,
  fullPageGate = false,
  onClose,
  onUnlocked,
  onStatusChanged,
  onRequestAdminFaceEnroll,
}: AdminSecurityModalProps) {
  const { captureThumbnail, isActive } = useCamera();
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const isConfigured = Boolean(securityStatus?.configured);
  const isUnlocked = Boolean(securityStatus?.unlocked);
  const mustVerifyFace = Boolean(
    isConfigured &&
      securityStatus?.adminFaceEnrolled &&
      securityStatus?.requireBothPasswordAndFace
  );

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [requireBoth, setRequireBoth] = useState(
    securityStatus?.requireBothPasswordAndFace !== false
  );

  const [modelsReady, setModelsReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [overlayBox, setOverlayBox] = useState<FaceBox | null>(null);
  const [overlayLandmarks, setOverlayLandmarks] = useState<Array<{ x: number; y: number }> | null>(null);
  const [overlayTone, setOverlayTone] = useState<'ok' | 'warn' | 'error' | 'idle'>('idle');
  const [lockoutSec, setLockoutSec] = useState(securityStatus?.lockoutRemainingSeconds || 0);

  useEffect(() => {
    setLockoutSec(securityStatus?.lockoutRemainingSeconds || 0);
  }, [securityStatus?.lockoutRemainingSeconds]);

  useEffect(() => {
    if (lockoutSec <= 0) return;
    const t = setInterval(() => {
      setLockoutSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [lockoutSec]);

  useEffect(() => {
    if (!mustVerifyFace) return;
    let cancelled = false;
    loadFaceModels()
      .then(() => {
        if (!cancelled) setModelsReady(true);
      })
      .catch(() => {
        if (!cancelled) setErrorMsg('Could not load local face verification models.');
      });
    return () => {
      cancelled = true;
    };
  }, [mustVerifyFace]);

  const handleVideoReady = useCallback((el: HTMLVideoElement | null) => {
    videoRef.current = el;
  }, []);

  const grabSnapshotSafely = useCallback((): string | undefined => {
    try {
      if (videoRef.current && videoRef.current.readyState >= 2) {
        return captureThumbnail(videoRef.current, 240, 0.72);
      }
    } catch {
      // Ignore snapshot failures when camera is off
    }
    return undefined;
  }, [captureThumbnail]);

  // Initial Setup (Owner creates Admin Password + optional Admin Face)
  const handleSetup = async () => {
    setErrorMsg('');
    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await attendanceFetch<{
        ok: boolean;
        unlockToken?: string;
        expiresAtMs?: number;
        status?: AdminSecurityStatus;
        error?: string;
      }>('/admin-security/setup', {
        method: 'POST',
        body: { password, requireBothPasswordAndFace: requireBoth },
      });
      if (!res.ok || !res.data.ok || !res.data.status) {
        setErrorMsg(res.data.error || 'Failed to save Admin Security Password.');
        return;
      }
      if (res.data.unlockToken && res.data.expiresAtMs) {
        saveAdminUnlockToken(res.data.unlockToken, res.data.expiresAtMs);
      }
      onStatusChanged(res.data.status);
      setInfoMsg('Admin Password saved! You can now enroll your Admin Face for 2-factor protection.');
    } finally {
      setBusy(false);
    }
  };

  // Unlock with Password (+ live Admin Face when enrolled & required)
  const handleUnlock = async () => {
    setErrorMsg('');
    setInfoMsg('');
    if (!password) {
      setErrorMsg('Please enter the Admin Security Password.');
      return;
    }

    setBusy(true);
    try {
      let faceDescriptor: number[] | undefined;
      let snapshotDataUrl = grabSnapshotSafely();

      if (mustVerifyFace) {
        if (!videoRef.current || !isActive) {
          setErrorMsg('Webcam must be active for Admin Face verification. Start camera above.');
          setOverlayTone('warn');
          return;
        }
        if (!modelsReady) {
          setErrorMsg('Face AI engine is still loading… please wait a moment.');
          return;
        }
        const det = await detectAndExtractFace(videoRef.current, {
          useAccurateDetector: true,
          extractDescriptor: true,
        });
        snapshotDataUrl = grabSnapshotSafely();
        if (!det) {
          setOverlayBox(null);
          setOverlayLandmarks(null);
          setOverlayTone('warn');
          setErrorMsg('No face detected. Look directly at the webcam and try again.');
          return;
        }
        if ('multipleFaces' in det) {
          setOverlayBox(null);
          setOverlayLandmarks(null);
          setOverlayTone('error');
          setErrorMsg('Multiple faces detected. Only the Admin should be visible.');
          return;
        }
        setOverlayBox(det.bbox);
        setOverlayLandmarks(det.landmarks);
        faceDescriptor = det.descriptor;
      }

      const res = await attendanceFetch<{
        ok: boolean;
        unlockToken?: string;
        expiresAtMs?: number;
        lockedOut?: boolean;
        lockoutRemainingSeconds?: number;
        faceMismatch?: boolean;
        status?: AdminSecurityStatus;
        error?: string;
      }>('/admin-security/unlock', {
        method: 'POST',
        body: {
          password,
          faceDescriptor,
          snapshotDataUrl,
          attemptedAction,
          targetEntity,
        },
      });

      if (!res.ok || !res.data.ok || !res.data.unlockToken || !res.data.status) {
        if (res.data.lockoutRemainingSeconds) {
          setLockoutSec(res.data.lockoutRemainingSeconds);
        }
        setOverlayTone(res.data.faceMismatch ? 'error' : 'warn');
        setErrorMsg(
          res.data.error || 'Verification failed. Unauthorized attempt has been recorded.'
        );
        // Refresh status so failedAttemptsCount & unreadAlertCount update immediately
        const stRes = await attendanceFetch<{ ok: boolean; status?: AdminSecurityStatus }>(
          '/admin-security/status'
        );
        if (stRes.ok && stRes.data.status) onStatusChanged(stRes.data.status);
        return;
      }

      setOverlayTone('ok');
      saveAdminUnlockToken(res.data.unlockToken, res.data.expiresAtMs || Date.now() + 15 * 60 * 1000);
      onStatusChanged(res.data.status);
      onUnlocked(res.data.status);
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async () => {
    setErrorMsg('');
    setInfoMsg('');
    if (newPassword.length < 6) {
      setErrorMsg('New password must be at least 6 characters.');
      return;
    }
    setBusy(true);
    try {
      const res = await attendanceFetch<{ ok: boolean; status?: AdminSecurityStatus; error?: string }>(
        '/admin-security/change-password',
        { method: 'POST', body: { newPassword } }
      );
      if (!res.ok || !res.data.ok || !res.data.status) {
        setErrorMsg(res.data.error || 'Could not change password.');
        return;
      }
      setNewPassword('');
      onStatusChanged(res.data.status);
      setInfoMsg('Admin Security Password updated successfully.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleRequireBoth = async (next: boolean) => {
    setBusy(true);
    try {
      const res = await attendanceFetch<{ ok: boolean; status?: AdminSecurityStatus; error?: string }>(
        '/admin-security/settings',
        { method: 'PATCH', body: { requireBothPasswordAndFace: next } }
      );
      if (res.ok && res.data.status) {
        setRequireBoth(next);
        onStatusChanged(res.data.status);
        setInfoMsg(
          next
            ? 'Both Admin Password AND Live Admin Face are now required.'
            : 'Password-only unlock enabled (Admin Face optional).'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleLockNow = async () => {
    setBusy(true);
    try {
      const res = await attendanceFetch<{ ok: boolean; status?: AdminSecurityStatus }>(
        '/admin-security/lock',
        { method: 'POST' }
      );
      clearAdminUnlockToken();
      if (res.ok && res.data.status) onStatusChanged(res.data.status);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const formatMmSs = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div
      className={
        fullPageGate
          ? 'min-h-[76vh] flex items-center justify-center py-6 px-2 sm:px-4'
          : 'fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4'
      }
    >
      <div
        className={
          fullPageGate
            ? 'w-full max-w-xl overflow-hidden rounded-3xl bg-[#FFFDF9] border border-[#3E2723]/15 shadow-2xl'
            : 'w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-3xl bg-[#FFFDF9] border border-[#3E2723]/15 shadow-2xl'
        }
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between bg-[#2C160C] px-6 py-4 text-[#FBF6EE]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#D4A359]/20 border border-[#D4A359]/40">
              {isUnlocked ? (
                <Unlock className="h-4.5 w-4.5 text-emerald-300" />
              ) : (
                <Lock className="h-4.5 w-4.5 text-[#D4A359]" />
              )}
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#D4A359]">
                {fullPageGate ? 'Face Attendance Page Locked' : 'Admin Security Vault'}
              </p>
              <h3 className="text-base font-bold">
                {!isConfigured
                  ? 'Set Up Admin Lock'
                  : isUnlocked
                  ? 'Security Active (Unlocked)'
                  : 'Admin Verification Required'}
              </h3>
            </div>
          </div>
          {!fullPageGate && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-2 text-[#FBF6EE]/75 hover:bg-white/10 hover:text-white transition cursor-pointer"
              aria-label="Close security modal"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <div className="p-6 space-y-4 text-xs">
          {/* Context Banner */}
          {!isUnlocked && (
            <div className="rounded-2xl border border-[#C98E40]/35 bg-[#FBF6EE] px-4 py-3 text-[#4E342E]">
              <p className="font-semibold text-[#2C160C] flex items-center gap-1.5">
                <ShieldAlert className="h-4 w-4 text-[#A5374F]" />
                {isConfigured ? attemptedAction : 'Protect Staff Edits & Biometrics'}
              </p>
              <p className="mt-1 text-[11px] leading-relaxed">
                {isConfigured
                  ? fullPageGate
                    ? mustVerifyFace
                      ? 'This Attendance page is strictly locked. Nobody can view attendance, staff records, reports, or live camera without the Admin Password AND live Admin Face scan. Unauthorized attempts are recorded with photo & IST time.'
                      : 'This Attendance page is strictly locked. Enter the Admin Password to open the page. Unauthorized attempts are recorded with photo & IST time.'
                    : mustVerifyFace
                    ? 'Enter the Admin Password AND verify your live face. Wrong password or unrecognized face attempts are automatically recorded with photo & IST time.'
                    : 'Enter the Admin Password to unlock editing for 15 minutes. Failed attempts are recorded with photo & IST time.'
                  : 'Set a strong Admin Password so only the authorized Store Owner can edit staff details, re-enroll faces, or delete biometrics. Wrong attempts are automatically logged.'}
              </p>
            </div>
          )}

          {/* Active Lockout Alert */}
          {lockoutSec > 0 && (
            <div className="rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-rose-900 flex items-center gap-2.5">
              <AlertTriangle className="h-5 w-5 shrink-0 text-rose-600" />
              <div>
                <p className="font-bold">Security Lockout Active ({formatMmSs(lockoutSec)})</p>
                <p className="text-[11px]">
                  Repeated failed attempts detected. Intrusion photo &amp; timestamp have been recorded in Security Alerts.
                </p>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-2xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-rose-900 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
              <span className="font-medium">{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="rounded-2xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-emerald-900 flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
              <span className="font-medium">{infoMsg}</span>
            </div>
          )}

          {/* MODE 1: INITIAL SETUP */}
          {!isConfigured && (
            <div className="space-y-3.5">
              {!isOwner ? (
                <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-900">
                  Only the Store Owner can create the initial Admin Security Password.
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#2C160C] mb-1">
                      Create Admin Security Password (min 6 chars)
                    </label>
                    <div className="relative">
                      <input
                        type={showPwd ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter strong Admin password"
                        className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3.5 py-2.5 pr-10 text-[#2C160C] focus:outline-none focus:ring-2 focus:ring-[#C98E40]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPwd((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6D4C41] hover:text-[#2C160C] cursor-pointer"
                        aria-label="Toggle password visibility"
                      >
                        {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#2C160C] mb-1">
                      Confirm Password
                    </label>
                    <input
                      type={showPwd ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter Admin password"
                      className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3.5 py-2.5 text-[#2C160C] focus:outline-none focus:ring-2 focus:ring-[#C98E40]"
                    />
                  </div>
                  <label className="flex items-start gap-2 rounded-xl border border-[#3E2723]/12 bg-[#FBF6EE]/70 px-3 py-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={requireBoth}
                      onChange={(e) => setRequireBoth(e.target.checked)}
                    />
                    <span className="text-[11px] text-[#4E342E]">
                      Require <strong>both Password AND Live Admin Face</strong> once Admin Face is enrolled (recommended).
                    </span>
                  </label>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSetup()}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#2C160C] px-4 py-3 text-xs font-bold text-[#FBF6EE] hover:bg-[#3E2723] disabled:opacity-50 cursor-pointer"
                  >
                    {busy ? <Loader2 className="h-4 w-4 animate-spin text-[#D4A359]" /> : <KeyRound className="h-4 w-4 text-[#D4A359]" />}
                    Save Admin Password &amp; Activate Lock
                  </button>
                </>
              )}
            </div>
          )}

          {/* MODE 2: LOCKED — REQUIRE PASSWORD (+ LIVE ADMIN FACE) */}
          {isConfigured && !isUnlocked && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleUnlock();
              }}
              className="space-y-4"
            >
              {mustVerifyFace && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[#2C160C]">
                    <span className="flex items-center gap-1.5">
                      <Camera className="h-3.5 w-3.5 text-[#C98E40]" />
                      Live Admin Face Check (Required)
                    </span>
                    <span className={modelsReady ? 'text-emerald-700' : 'text-amber-700'}>
                      {modelsReady ? 'Ready' : 'Loading AI…'}
                    </span>
                  </div>
                  {(securityStatus?.authorizedAdminFaceNames?.length || 0) > 0 && (
                    <p className="text-[10px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1">
                      Authorized faces: Primary Admin
                      {securityStatus?.authorizedAdminFaceNames?.length
                        ? ` + ${securityStatus.authorizedAdminFaceNames.join(', ')}`
                        : ''}
                    </p>
                  )}
                  <AttendanceWebcamCapture
                    onVideoReady={handleVideoReady}
                    overlayBox={overlayBox}
                    overlayLandmarks={overlayLandmarks}
                    overlayTone={overlayTone}
                    aspectClass="aspect-[16/9]"
                    scanning={isActive && modelsReady}
                    guideText="Admin: look directly at the webcam while unlocking."
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-[#2C160C] mb-1">
                  Admin Security Password
                </label>
                <div className="relative">
                  <input
                    type={showPwd ? 'text' : 'password'}
                    autoFocus
                    disabled={lockoutSec > 0}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter Admin password"
                    className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3.5 py-2.5 pr-10 text-[#2C160C] focus:outline-none focus:ring-2 focus:ring-[#C98E40] disabled:opacity-50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6D4C41] hover:text-[#2C160C] cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                {!fullPageGate && (
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl border border-[#3E2723]/20 px-4 py-2.5 text-xs font-semibold text-[#3E2723] hover:bg-[#F5ECE0] cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  disabled={busy || lockoutSec > 0}
                  className={`${fullPageGate ? 'w-full justify-center ' : ''}inline-flex items-center gap-2 rounded-xl bg-[#2C160C] px-5 py-2.5 text-xs font-bold text-[#FBF6EE] hover:bg-[#3E2723] disabled:opacity-50 cursor-pointer`}
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[#D4A359]" />
                  ) : mustVerifyFace ? (
                    <ScanFace className="h-4 w-4 text-[#D4A359]" />
                  ) : (
                    <Unlock className="h-4 w-4 text-[#D4A359]" />
                  )}
                  {mustVerifyFace ? 'Verify Password & Face' : 'Unlock Admin Panel'}
                </button>
              </div>
            </form>
          )}

          {/* MODE 3: ALREADY UNLOCKED — MANAGE ADMIN FACE & PASSWORD */}
          {isConfigured && isUnlocked && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-3.5 text-emerald-900 flex items-center justify-between gap-2">
                <div>
                  <p className="font-bold flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    Admin Session Unlocked
                  </p>
                  <p className="text-[11px] mt-0.5">
                    Verified via{' '}
                    {securityStatus?.unlockedMode === 'PASSWORD_AND_FACE'
                      ? 'Password + Admin Face'
                      : 'Password'}{' '}
                    · Auto-locks at {securityStatus?.unlockExpiresAtIst?.split(',')[1]?.trim() || '15 min'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleLockNow()}
                  className="shrink-0 rounded-xl bg-emerald-800 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-900 cursor-pointer"
                >
                  Lock Now
                </button>
              </div>

              {/* Admin Face Enrollment Card */}
              <div className="rounded-2xl border border-[#3E2723]/12 bg-[#FBF6EE] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-[#2C160C]">Admin Face Recognition</p>
                    <p className="text-[11px] text-[#6D4C41]">
                      {securityStatus?.adminFaceEnrolled
                        ? `Enrolled (${securityStatus.adminFaceSampleCount} encrypted samples)`
                        : 'Not enrolled yet — enroll now for Password + Face double lock.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onRequestAdminFaceEnroll}
                    className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[#2C160C] px-3 py-2 text-[11px] font-bold text-[#FBF6EE] hover:bg-[#3E2723] cursor-pointer"
                  >
                    <ScanFace className="h-3.5 w-3.5 text-[#D4A359]" />
                    {securityStatus?.adminFaceEnrolled ? 'Re-Enroll Face' : 'Enroll Admin Face'}
                  </button>
                </div>
                {securityStatus?.adminFaceEnrolled && isOwner && (
                  <label className="flex items-center gap-2 pt-2 border-t border-[#3E2723]/10 text-[11px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(securityStatus.requireBothPasswordAndFace)}
                      onChange={(e) => void handleToggleRequireBoth(e.target.checked)}
                    />
                    Strictly require <strong>BOTH Password &amp; Live Admin Face</strong> to unlock
                  </label>
                )}
              </div>

              {/* Change Password */}
              {isOwner && (
                <div className="rounded-2xl border border-[#3E2723]/12 bg-[#FBF6EE] p-4 space-y-2">
                  <p className="font-bold text-[#2C160C]">Change Admin Password</p>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="New password (min 6 chars)"
                      className="flex-1 rounded-xl border border-[#3E2723]/20 bg-white px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      disabled={busy || newPassword.length < 6}
                      onClick={() => void handleChangePassword()}
                      className="rounded-xl bg-[#C98E40] px-4 py-2 text-xs font-bold text-[#2C160C] hover:bg-[#D4A359] disabled:opacity-50 cursor-pointer"
                    >
                      Update
                    </button>
                  </div>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-[#3E2723]/20 px-4 py-2 text-xs font-semibold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
