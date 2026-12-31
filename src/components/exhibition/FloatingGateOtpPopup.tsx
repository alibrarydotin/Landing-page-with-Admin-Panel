import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Clock, Flag, KeyRound, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  expirePassOtpInCloud,
  GATE_OTP_TTL_MS,
  getPassOtpRemainingMs,
  isPassOtpActive,
  isPassVerifiedFlagActive,
  markOtpKeyExpired,
  readExpiredOtpKeys,
  readStoredMyPassIds,
  subscribeUserExhibitionPasses,
} from '../../services/exhibitionPassService';
import { ExhibitionPassDoc } from '../../types/oms';
import { VerifiedEntryFlagBadge } from './VerifiedEntryFlagBadge';

function makeOtpKey(pass: ExhibitionPassDoc): string {
  return `${pass.passId}:${pass.activeOtp || pass.gateOtp || ''}:${pass.otpGeneratedAtMs || ''}:${pass.otpExpiresAt || ''}`;
}

export function FloatingGateOtpPopup() {
  const { authReady, firebaseUser, userProfile, isAuthorizedAdmin } = useAuth();
  const [passes, setPasses] = useState<ExhibitionPassDoc[]>([]);
  const [localPassIds, setLocalPassIds] = useState<string[]>(() => readStoredMyPassIds());
  const [activePopupPassId, setActivePopupPassId] = useState<string | null>(null);
  const [popupPhase, setPopupPhase] = useState<'otp' | 'verified' | 'expired' | null>(null);
  const [verifiedSnapshotPass, setVerifiedSnapshotPass] = useState<ExhibitionPassDoc | null>(null);
  const [expiredSnapshotPass, setExpiredSnapshotPass] = useState<ExhibitionPassDoc | null>(null);
  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());

  const dismissedOtpKeysRef = useRef<Set<string>>(readExpiredOtpKeys());
  const activeOtpKeyRef = useRef<string | null>(null);
  const expiredCleanupSentRef = useRef<Set<string>>(new Set());
  const closeTimerRef = useRef<number | null>(null);

  // Clean up auto-dismiss timer on unmount
  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  // Stay updated whenever a guest registers a pass in this browser
  useEffect(() => {
    const onSaved = () => setLocalPassIds(readStoredMyPassIds());
    window.addEventListener('oms:exhibition-pass-saved', onSaved);
    window.addEventListener('storage', onSaved);
    return () => {
      window.removeEventListener('oms:exhibition-pass-saved', onSaved);
      window.removeEventListener('storage', onSaved);
    };
  }, []);

  const localPassIdsKey = localPassIds.join(',');

  // Global real-time listener on /exhibitionPasses (UID + legacy uid + phone + email + guest localStorage passIds)
  useEffect(() => {
    const stablePassIds = localPassIdsKey ? localPassIdsKey.split(',') : [];
    if (!authReady && stablePassIds.length === 0) return;
    const resolvedPhone = userProfile?.phone || '';
    const resolvedEmail = firebaseUser?.email || userProfile?.email || '';
    if (!firebaseUser?.uid && !resolvedPhone && !resolvedEmail && stablePassIds.length === 0) {
      setPasses([]);
      return;
    }

    const unsub = subscribeUserExhibitionPasses(
      {
        uid: firebaseUser?.uid,
        phone: resolvedPhone,
        email: resolvedEmail,
        passIds: stablePassIds,
        isStaff: isAuthorizedAdmin,
      },
      (list) => setPasses(list)
    );
    return () => unsub();
  }, [
    authReady,
    firebaseUser?.uid,
    firebaseUser?.email,
    userProfile?.phone,
    userProfile?.email,
    localPassIdsKey,
    isAuthorizedAdmin,
  ]);

  // Silently clean up stale/expired OTP requests on load & open only truly active (<18s remaining) popups
  useEffect(() => {
    const currentNow = Date.now();

    // Sweep stale OTP records that already expired (or lack otpExpiresAt) so they never haunt reloads
    passes.forEach((p) => {
      if (p.scanStatus === 'otp_requested' && (p.activeOtp || p.gateOtp)) {
        if (!isPassOtpActive(p, currentNow)) {
          const staleKey = makeOtpKey(p);
          dismissedOtpKeysRef.current.add(staleKey);
          markOtpKeyExpired(staleKey);
          if (!expiredCleanupSentRef.current.has(staleKey)) {
            expiredCleanupSentRef.current.add(staleKey);
            void expirePassOtpInCloud(p.passId, passes);
          }
        }
      }
    });

    // 1. If a popup is already open for a specific pass, watch for transition to 'verified' or cancellation
    if (activePopupPassId && popupPhase === 'otp') {
      const tracked = passes.find((p) => p.passId === activePopupPassId);
      if (tracked) {
        if (
          tracked.scanStatus === 'verified' &&
          (tracked.verifiedFlagActive || isPassVerifiedFlagActive(tracked))
        ) {
          if (closeTimerRef.current !== null) {
            window.clearTimeout(closeTimerRef.current);
            closeTimerRef.current = null;
          }
          setVerifiedSnapshotPass(tracked);
          setPopupPhase('verified');
          if (activeOtpKeyRef.current) {
            dismissedOtpKeysRef.current.add(activeOtpKeyRef.current);
            markOtpKeyExpired(activeOtpKeyRef.current);
          }
          return;
        }
        // If Admin regenerated a NEW valid OTP, keep popup open with the fresh OTP key & expiry
        if (isPassOtpActive(tracked, currentNow)) {
          const nextKey = makeOtpKey(tracked);
          if (nextKey !== activeOtpKeyRef.current) {
            activeOtpKeyRef.current = nextKey;
            setNowTickMs(currentNow);
          }
          return;
        }
        // If Admin cancelled or cleared the OTP request, close cleanly
        if (tracked.scanStatus === 'registered' && !tracked.activeOtp && !tracked.gateOtp) {
          setActivePopupPassId(null);
          setPopupPhase(null);
          activeOtpKeyRef.current = null;
        }
      }
    }

    // 2. Otherwise, check if ANY pass has a currently valid (<18s) un-dismissed OTP request
    const pendingOtpPass = passes.find((p) => {
      if (!isPassOtpActive(p, currentNow)) return false;
      const key = makeOtpKey(p);
      return !dismissedOtpKeysRef.current.has(key);
    });

    if (pendingOtpPass && popupPhase !== 'verified' && popupPhase !== 'expired') {
      const key = makeOtpKey(pendingOtpPass);
      if (activePopupPassId !== pendingOtpPass.passId || activeOtpKeyRef.current !== key) {
        activeOtpKeyRef.current = key;
        setActivePopupPassId(pendingOtpPass.passId);
        setPopupPhase('otp');
        setVerifiedSnapshotPass(null);
        setExpiredSnapshotPass(null);
        setNowTickMs(currentNow);
      }
    }
  }, [passes, activePopupPassId, popupPhase]);

  const activePass = useMemo(() => {
    if (popupPhase === 'verified' && verifiedSnapshotPass) {
      return passes.find((p) => p.passId === verifiedSnapshotPass.passId) || verifiedSnapshotPass;
    }
    if (popupPhase === 'expired' && expiredSnapshotPass) {
      return expiredSnapshotPass;
    }
    if (!activePopupPassId) return null;
    return passes.find((p) => p.passId === activePopupPassId) ?? null;
  }, [activePopupPassId, passes, popupPhase, verifiedSnapshotPass, expiredSnapshotPass]);

  // Smooth live 18s countdown tick driven strictly by otpExpiresAt (never resets on reload)
  useEffect(() => {
    if (popupPhase !== 'otp' || !activePass) return;

    const checkTick = () => {
      const now = Date.now();
      setNowTickMs(now);
      const remainingMs = getPassOtpRemainingMs(activePass, now);
      if (remainingMs <= 0) {
        const key = makeOtpKey(activePass);
        dismissedOtpKeysRef.current.add(key);
        markOtpKeyExpired(key);
        if (!expiredCleanupSentRef.current.has(key)) {
          expiredCleanupSentRef.current.add(key);
          void expirePassOtpInCloud(activePass.passId, passes);
        }
        setExpiredSnapshotPass(activePass);
        setPopupPhase('expired');
        if (closeTimerRef.current !== null) {
          window.clearTimeout(closeTimerRef.current);
        }
        closeTimerRef.current = window.setTimeout(() => {
          setActivePopupPassId(null);
          setPopupPhase(null);
          setExpiredSnapshotPass(null);
          activeOtpKeyRef.current = null;
          closeTimerRef.current = null;
        }, 850);
      }
    };

    checkTick();
    const intervalId = window.setInterval(checkTick, 250);
    return () => window.clearInterval(intervalId);
  }, [popupPhase, activePass, passes]);

  if (!popupPhase || !activePass) return null;

  const handleClose = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if ((popupPhase === 'otp' || popupPhase === 'expired') && activeOtpKeyRef.current) {
      dismissedOtpKeysRef.current.add(activeOtpKeyRef.current);
      markOtpKeyExpired(activeOtpKeyRef.current);
    }
    setActivePopupPassId(null);
    setPopupPhase(null);
    setVerifiedSnapshotPass(null);
    setExpiredSnapshotPass(null);
    activeOtpKeyRef.current = null;
  };

  const remainingMs = popupPhase === 'expired' ? 0 : getPassOtpRemainingMs(activePass, nowTickMs);
  const remainingSec = remainingMs <= 0 ? 0 : Math.min(18, Math.ceil(remainingMs / 1000));
  const progressPct = Math.max(0, Math.min(100, (remainingMs / GATE_OTP_TTL_MS) * 100));
  const isUrgent = remainingSec <= 5;
  const isExpiredPhase = popupPhase === 'expired';

  const latestEntryIso =
    activePass.checkedInAt ||
    (activePass.entries.length > 0
      ? activePass.entries[activePass.entries.length - 1]?.scannedAt
      : undefined);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        popupPhase === 'verified'
          ? 'Entry Verified'
          : isExpiredPhase
            ? 'OTP Expired'
            : 'Gate Verification OTP'
      }
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-[#180B05]/75 backdrop-blur-sm p-4"
    >
      {popupPhase === 'verified' ? (
        <div className="relative w-full max-w-md rounded-3xl bg-[#FFFDF9] border-2 border-[#1E6B43]/40 shadow-[0_24px_80px_rgba(0,0,0,0.45)] overflow-hidden">
          <div className="bg-gradient-to-br from-[#0F3D24] via-[#1E6B43] to-[#134E2E] px-6 py-6 text-center text-white relative">
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close verification notice"
              className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="mx-auto mb-3 w-16 h-16 rounded-full bg-white/15 ring-4 ring-[#A7F3D0]/35 flex items-center justify-center">
              <ShieldCheck className="w-9 h-9 text-[#F5D8A8] animate-pulse" />
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-[#D3F4E0] text-[11px] font-bold uppercase tracking-wider mb-2">
              <Flag className="w-3.5 h-3.5 text-[#F5D8A8]" />
              <span>Gate Authenticated</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold leading-snug">
              Entry Verified!
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#D3F4E0]">
              Authentic Flag Active for 24 Hours
            </p>
          </div>

          <div className="p-5 sm:p-6 flex flex-col gap-4">
            <VerifiedEntryFlagBadge pass={activePass} />

            <div className="rounded-2xl bg-[#FAF6F0] border border-[#D7C2B9]/80 p-3.5 text-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#85746C] font-semibold">Visitor</span>
                <span className="font-bold text-[#2C160C] text-right truncate">
                  {activePass.fullName}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#85746C] font-semibold">Pass ID</span>
                <span className="font-mono font-bold text-[#411902]">{activePass.passId}</span>
              </div>
              {latestEntryIso && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#85746C] font-semibold">Verified At</span>
                  <span className="font-mono text-[#1E6B43] font-semibold text-right">
                    {new Date(latestEntryIso).toLocaleString('en-IN')}
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleClose}
              className="w-full py-3 rounded-full bg-[#1E6B43] hover:bg-[#14532D] text-white text-sm font-bold shadow-md transition cursor-pointer inline-flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Done</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="relative w-full max-w-md rounded-3xl bg-[#FFFDF9] border-2 border-[#D4A359]/70 shadow-[0_24px_80px_rgba(0,0,0,0.5)] overflow-hidden">
          <div className="bg-gradient-to-br from-[#2B1206] via-[#411902] to-[#230E04] px-6 py-5 text-white relative">
            <button
              type="button"
              onClick={handleClose}
              aria-label="Minimize Gate OTP popup"
              className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex flex-wrap items-center gap-2 mb-2.5 pr-8">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-200 text-[11px] font-bold uppercase tracking-wider">
                <span className="w-2 h-2 rounded-full bg-amber-300 animate-ping" />
                <span>Gate Verification Requested</span>
              </div>

              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-mono font-bold tabular-nums border transition-colors ${
                  isUrgent
                    ? 'bg-red-500/25 border-red-300/60 text-red-100'
                    : 'bg-white/10 border-[#D4A359]/50 text-[#F5D8A8]'
                }`}
              >
                <Clock className="w-3 h-3 shrink-0" />
                <span>{isExpiredPhase ? '0s' : `${remainingSec}s`}</span>
              </span>
            </div>

            <h2 className="text-lg sm:text-xl font-bold leading-tight">
              Your Live Exhibition Gate OTP
            </h2>
            <p className="mt-1 text-xs text-[#F5D8A8]/90 truncate">
              {activePass.editionTitle || 'The Grand Artisanal Food Exhibition'}
            </p>
          </div>

          <div className="p-5 sm:p-6 flex flex-col items-center gap-4 text-center">
            <div className="w-full rounded-2xl bg-[#FAF6F0] border border-[#D7C2B9]/80 px-4 py-3 flex items-center justify-between gap-3 text-left text-xs">
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-wider text-[#85746C] font-semibold">
                  Visitor Name
                </p>
                <p className="font-bold text-sm text-[#2C160C] truncate">
                  {activePass.fullName}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-[11px] uppercase tracking-wider text-[#85746C] font-semibold">
                  Pass ID
                </p>
                <p className="font-mono font-bold text-xs text-[#411902]">
                  {activePass.passId}
                </p>
              </div>
            </div>

            <div className="w-full rounded-2xl bg-gradient-to-b from-[#FFF9EE] to-[#F7E8CC] border-2 border-[#C98E40]/60 py-5 px-4 shadow-inner">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#8B5E2E] mb-2">
                <KeyRound className="w-3.5 h-3.5" />
                <span>6-Digit Gate OTP</span>
              </p>
              <div
                className={`text-3xl sm:text-4xl font-mono font-extrabold tracking-[0.35em] pl-[0.35em] tabular-nums select-all transition-colors ${
                  isExpiredPhase ? 'text-red-600/60 line-through' : 'text-[#2C160C]'
                }`}
              >
                {isExpiredPhase ? 'EXPIRED' : activePass.activeOtp || activePass.gateOtp}
              </div>

              {/* Subtle Live 18s Countdown Indicator + Shrinking Progress Bar */}
              <div className="mt-3.5 max-w-[220px] mx-auto space-y-1.5">
                <p
                  className={`text-[11px] font-semibold tabular-nums transition-colors ${
                    isUrgent ? 'text-red-600' : 'text-[#8B5E2E]'
                  }`}
                >
                  {isExpiredPhase ? 'OTP Expired' : `Expires in ${remainingSec}s`}
                </p>
                <div className="w-full h-1 rounded-full bg-[#C98E40]/20 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ease-linear ${
                      isUrgent ? 'bg-red-600' : 'bg-[#C98E40]'
                    }`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            </div>

            <p className="text-xs sm:text-sm font-medium text-[#5D4037] leading-relaxed max-w-xs">
              {isExpiredPhase
                ? 'This verification code has expired. Please ask the Gate Admin for a fresh OTP.'
                : 'Read this 6-digit OTP to the Gate Admin. This screen updates automatically the instant your entry is verified.'}
            </p>

            <button
              type="button"
              onClick={handleClose}
              className="px-5 py-2 rounded-full border border-[#D7C2B9] text-xs font-semibold text-[#5D4037] hover:bg-[#FAF6F0] transition cursor-pointer"
            >
              {isExpiredPhase ? 'Close' : 'Minimize'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

