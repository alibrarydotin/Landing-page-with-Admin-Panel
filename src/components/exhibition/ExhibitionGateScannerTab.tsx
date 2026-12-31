import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  KeyRound,
  QrCode,
  Search,
  Send,
  ShieldCheck,
  SwitchCamera,
  Users,
  ZoomIn,
} from 'lucide-react';
import {
  expirePassOtpInCloud,
  extractPassIdFromScanText,
  fetchExhibitionPassById,
  getPassOtpRemainingSeconds,
  isPassOtpActive,
  isPassStatusCheckedIn,
  isPassStatusConfirmed,
  isPassVerifiedFlagActive,
  requestPassOtpAtGate,
  resetPassOtpRequest,
  subscribeAllExhibitionPasses,
  verifyPassOtpAtGate,
} from '../../services/exhibitionPassService';
import { ExhibitionPassDoc } from '../../types/oms';
import { VerifiedEntryFlagBadge } from './VerifiedEntryFlagBadge';

interface ExhibitionGateScannerTabProps {
  verifiedBy: string;
  outletName: string;
  onNotify: (msg: string) => void;
  cloudPasses?: ExhibitionPassDoc[];
  cloudLoadError?: string | null;
  onPassMutated?: (updated: ExhibitionPassDoc) => void;
}

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

export function ExhibitionGateScannerTab({
  verifiedBy,
  outletName,
  onNotify,
  cloudPasses,
  cloudLoadError,
  onPassMutated,
}: ExhibitionGateScannerTabProps) {
  const [localPasses, setLocalPasses] = useState<ExhibitionPassDoc[]>([]);
  const [localLoadError, setLocalLoadError] = useState<string | null>(null);
  const usingSharedPasses = Array.isArray(cloudPasses);
  const passes = usingSharedPasses ? cloudPasses : localPasses;
  const loadError = usingSharedPasses ? (cloudLoadError ?? null) : localLoadError;
  const [searchTerm, setSearchTerm] = useState('');
  const [manualPassId, setManualPassId] = useState('');
  const [selectedPassId, setSelectedPassId] = useState<string | null>(null);
  const [directSelectedPass, setDirectSelectedPass] = useState<ExhibitionPassDoc | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [busyAction, setBusyAction] = useState<'lookup' | 'send-otp' | 'verify-otp' | null>(null);
  const [gateMessage, setGateMessage] = useState<{ kind: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());
  const otpInputRef = useRef<HTMLInputElement | null>(null);
  const autoExpiredOtpKeysRef = useRef<Set<string>>(new Set());

  // Camera scanner state
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [zoomRange, setZoomRange] = useState<{ min: number; max: number; step: number }>({
    min: 1,
    max: 3,
    step: 0.1,
  });
  const [hardwareZoomSupported, setHardwareZoomSupported] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const decodeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const zoomLevelRef = useRef<number>(1);
  const hardwareZoomRef = useRef<boolean>(false);
  const mountedRef = useRef(true);
  const cameraRequestSeqRef = useRef(0);

  zoomLevelRef.current = zoomLevel;
  hardwareZoomRef.current = hardwareZoomSupported;

  useEffect(() => {
    if (usingSharedPasses) return;
    const unsub = subscribeAllExhibitionPasses(
      (list) => {
        setLocalPasses(list);
        setLocalLoadError(null);
      },
      (err) => {
        const msg = err instanceof Error ? err.message : 'Unable to load exhibition passes from Firestore.';
        setLocalLoadError(msg);
      }
    );
    return () => unsub();
  }, [usingSharedPasses]);

  const selectedPass = useMemo(() => {
    if (!selectedPassId) return null;
    return (
      passes.find((p) => p.passId.trim().toUpperCase() === selectedPassId.trim().toUpperCase()) ??
      (directSelectedPass?.passId.trim().toUpperCase() === selectedPassId.trim().toUpperCase()
        ? directSelectedPass
        : null)
    );
  }, [directSelectedPass, passes, selectedPassId]);

  const hasAnyRequestedOtp = useMemo(
    () =>
      passes.some((p) => p.scanStatus === 'otp_requested') ||
      selectedPass?.scanStatus === 'otp_requested',
    [passes, selectedPass]
  );

  useEffect(() => {
    if (!hasAnyRequestedOtp) return;
    setNowTickMs(Date.now());
    const id = window.setInterval(() => setNowTickMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasAnyRequestedOtp]);

  const selectedPassOtpActive = useMemo(
    () => (selectedPass ? isPassOtpActive(selectedPass, nowTickMs) : false),
    [selectedPass, nowTickMs]
  );
  const selectedPassOtpRemainingSec = useMemo(
    () => (selectedPass && selectedPassOtpActive ? getPassOtpRemainingSeconds(selectedPass, nowTickMs) : 0),
    [selectedPass, selectedPassOtpActive, nowTickMs]
  );

  useEffect(() => {
    if (!hasAnyRequestedOtp) return;
    const candidates = [...passes];
    if (
      selectedPass &&
      !candidates.some((p) => p.passId.trim().toUpperCase() === selectedPass.passId.trim().toUpperCase())
    ) {
      candidates.push(selectedPass);
    }
    candidates.forEach((p) => {
      if (p.scanStatus !== 'otp_requested') return;
      if (isPassOtpActive(p, nowTickMs)) return;
      const expiryKey = `${p.passId}:${p.otpExpiresAt ?? p.otpGeneratedAtMs ?? 'missing'}`;
      if (autoExpiredOtpKeysRef.current.has(expiryKey)) return;
      autoExpiredOtpKeysRef.current.add(expiryKey);
      void expirePassOtpInCloud(p.passId, passes);
      const expiredPass: ExhibitionPassDoc = {
        ...p,
        scanStatus: p.entries.length > 0 ? 'verified' : 'registered',
        activeOtp: null,
        gateOtp: null,
        otpExpiresAt: null,
        gateVerificationStatus: 'expired',
        updatedAtIso: new Date(nowTickMs).toISOString(),
      };
      if (selectedPass && selectedPass.passId.trim().toUpperCase() === p.passId.trim().toUpperCase()) {
        setDirectSelectedPass(expiredPass);
        setOtpInput('');
        setGateMessage({
          kind: 'error',
          text: 'OTP Expired — Ask visitor to request a fresh code',
        });
      }
      if (onPassMutated) {
        onPassMutated(expiredPass);
      } else {
        setLocalPasses((prev) =>
          prev.map((row) => (row.passId === expiredPass.passId ? expiredPass : row))
        );
      }
    });
  }, [hasAnyRequestedOtp, nowTickMs, onPassMutated, passes, selectedPass]);

  const stopCamera = useCallback(() => {
    cameraRequestSeqRef.current += 1;
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    trackRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (mountedRef.current) {
      setCameraActive(false);
      setHardwareZoomSupported(false);
      setZoomLevel(1);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopCamera();
    };
  }, [stopCamera]);

  const applyZoom = useCallback(
    async (nextRaw: number) => {
      const clamped = Math.max(zoomRange.min, Math.min(zoomRange.max, Number(nextRaw) || 1));
      setZoomLevel(clamped);
      const track = trackRef.current;
      if (track && hardwareZoomRef.current) {
        try {
          await track.applyConstraints({
            advanced: [{ zoom: clamped } as MediaTrackConstraintSet],
          });
        } catch {
          // Silently fall back to CSS software zoom if device rejects constraint
          setHardwareZoomSupported(false);
        }
      }
    },
    [zoomRange.max, zoomRange.min]
  );

  const handleSelectByRawCode = useCallback(
    async (raw: string, autoTriggerOtp = true) => {
      const parsedId = extractPassIdFromScanText(raw);
      if (!parsedId) {
        setGateMessage({
          kind: 'error',
          text: 'Could not read a Pass ID from the input. Paste JSON QR text or type OMS-EXH-XXXXXX.',
        });
        return;
      }
      setManualPassId(parsedId);
      setOtpInput('');
      setBusyAction('lookup');
      setGateMessage(null);
      try {
        // Always query Firestore directly (Steps A–D: doc ID -> field queries -> catering mirror -> in-memory)
        const found = await fetchExhibitionPassById(raw, passes);
        if (!found) {
          setGateMessage({
            kind: 'error',
            text: `No exhibition pass found for "${parsedId}". Check the Pass ID and try again.`,
          });
          setSelectedPassId(null);
          setDirectSelectedPass(null);
          return;
        }
        setSelectedPassId(found.passId);
        setDirectSelectedPass(found);
        if (onPassMutated) {
          onPassMutated(found);
        } else {
          setLocalPasses((prev) =>
            prev.some((p) => p.passId === found.passId)
              ? prev.map((p) => (p.passId === found.passId ? found : p))
              : [found, ...prev]
          );
        }
        if (autoTriggerOtp) {
          setBusyAction('send-otp');
          const { pass: otpUpdated } = await requestPassOtpAtGate(raw, passes);
          setDirectSelectedPass(otpUpdated);
          setSelectedPassId(otpUpdated.passId);
          if (onPassMutated) {
            onPassMutated(otpUpdated);
          } else {
            setLocalPasses((prev) =>
              prev.some((p) => p.passId === otpUpdated.passId)
                ? prev.map((p) => (p.passId === otpUpdated.passId ? otpUpdated : p))
                : [otpUpdated, ...prev]
            );
          }
          setGateMessage({
            kind: 'success',
            text: `QR Verified! Unique 6-digit OTP pushed live to ${otpUpdated.fullName}'s phone. Ask the guest for their 6-Digit OTP.`,
          });
          onNotify(`QR Verified · OTP sent to ${otpUpdated.passId}`);
          window.setTimeout(() => otpInputRef.current?.focus(), 80);
        } else {
          setGateMessage({
            kind: 'info',
            text: `Loaded pass ${found.passId} for ${found.fullName}. Tap "Scan & Send 6-Digit OTP" to authenticate.`,
          });
        }
      } catch (err) {
        setGateMessage({
          kind: 'error',
          text: err instanceof Error ? err.message : 'Unable to look up pass.',
        });
      } finally {
        setBusyAction(null);
      }
    },
    [onNotify, onPassMutated, passes]
  );

  const startCamera = async (overrideFacing?: 'environment' | 'user') => {
    const targetFacing = overrideFacing ?? facingMode;
    setCameraError(null);
    if (overrideFacing) {
      stopCamera();
      setFacingMode(overrideFacing);
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera is not supported in this browser. Use manual Pass ID lookup below.');
      return;
    }
    const requestSeq = ++cameraRequestSeqRef.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: targetFacing },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      if (!mountedRef.current || requestSeq !== cameraRequestSeqRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      streamRef.current = stream;
      const track = stream.getVideoTracks()[0] ?? null;
      trackRef.current = track;

      const caps = (track?.getCapabilities?.() ?? {}) as {
        zoom?: { min?: number; max?: number; step?: number };
      };
      if (caps.zoom && typeof caps.zoom.min === 'number' && typeof caps.zoom.max === 'number' && caps.zoom.max > caps.zoom.min) {
        const min = Math.max(1, caps.zoom.min);
        const max = Math.min(5, caps.zoom.max);
        const step = caps.zoom.step && caps.zoom.step > 0 ? caps.zoom.step : 0.1;
        setHardwareZoomSupported(true);
        setZoomRange({ min, max, step });
        setZoomLevel(min);
      } else {
        setHardwareZoomSupported(false);
        setZoomRange({ min: 1, max: 3, step: 0.1 });
        setZoomLevel(1);
      }

      setCameraActive(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      }, 60);

      if (typeof window.BarcodeDetector === 'function') {
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        scanTimerRef.current = window.setInterval(() => {
          const video = videoRef.current;
          if (!video || video.readyState < 2) return;

          // If software zoom > 1x is active, crop the center frame onto an offscreen canvas for accurate decoding
          let source: ImageBitmapSource = video;
          const z = zoomLevelRef.current;
          if (!hardwareZoomRef.current && z > 1.05 && video.videoWidth > 0 && video.videoHeight > 0) {
            let canvas = decodeCanvasRef.current;
            if (!canvas) {
              canvas = document.createElement('canvas');
              decodeCanvasRef.current = canvas;
            }
            const cw = Math.round(video.videoWidth / z);
            const ch = Math.round(video.videoHeight / z);
            const sx = Math.round((video.videoWidth - cw) / 2);
            const sy = Math.round((video.videoHeight - ch) / 2);
            canvas.width = cw;
            canvas.height = ch;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(video, sx, sy, cw, ch, 0, 0, cw, ch);
              source = canvas;
            }
          }

          detector
            .detect(source)
            .then((barcodes) => {
              const rawValue = barcodes[0]?.rawValue;
              if (rawValue) {
                const passId = extractPassIdFromScanText(rawValue);
                if (passId) {
                  stopCamera();
                  void handleSelectByRawCode(rawValue, true);
                }
              }
            })
            .catch(() => {});
        }, 420);
      } else {
        setCameraError(
          'Live QR auto-decode is unavailable in this browser. Camera preview is active — enter or paste the Pass ID / QR text below.'
        );
      }
    } catch {
      if (mountedRef.current && requestSeq === cameraRequestSeqRef.current) {
        setCameraError('Camera permission denied or unavailable. Enter the Pass ID manually below.');
        setCameraActive(false);
      }
    }
  };

  const handleSendOtp = async () => {
    if (!selectedPass) return;
    setBusyAction('send-otp');
    setGateMessage(null);
    setOtpInput('');
    try {
      const { pass: otpUpdated } = await requestPassOtpAtGate(selectedPass.passId, passes);
      setDirectSelectedPass(otpUpdated);
      if (onPassMutated) {
        onPassMutated(otpUpdated);
      } else {
        setLocalPasses((prev) => prev.map((p) => (p.passId === otpUpdated.passId ? otpUpdated : p)));
      }
      setGateMessage({
        kind: 'success',
        text: `Unique 6-digit OTP pushed live to ${selectedPass.fullName}'s phone. Ask the guest to read it out.`,
      });
      onNotify(`6-digit OTP sent to ${selectedPass.passId}`);
      window.setTimeout(() => otpInputRef.current?.focus(), 80);
    } catch (err) {
      setGateMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to send OTP to pass.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelOtp = async () => {
    if (!selectedPass) return;
    try {
      await resetPassOtpRequest(selectedPass.passId, passes);
      const next: ExhibitionPassDoc = {
        ...selectedPass,
        scanStatus: selectedPass.entries.length > 0 ? 'verified' : 'registered',
        activeOtp: null,
        gateOtp: null,
        otpExpiresAt: null,
        gateVerificationStatus: 'cancelled',
        updatedAtIso: new Date().toISOString(),
      };
      setDirectSelectedPass(next);
      if (onPassMutated) {
        onPassMutated(next);
      } else {
        setLocalPasses((prev) => prev.map((p) => (p.passId === next.passId ? next : p)));
      }
      setOtpInput('');
      setGateMessage({
        kind: 'info',
        text: `Cancelled active OTP request for ${selectedPass.passId}.`,
      });
    } catch (err) {
      setGateMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to cancel OTP request.',
      });
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPass) return;
    setBusyAction('verify-otp');
    setGateMessage(null);
    try {
      const verifiedPass = await verifyPassOtpAtGate(
        {
          passId: selectedPass.passId,
          enteredOtp: otpInput,
          verifiedBy,
          outlet: outletName,
        },
        passes
      );
      setDirectSelectedPass(verifiedPass);
      if (onPassMutated) {
        onPassMutated(verifiedPass);
      } else {
        setLocalPasses((prev) => prev.map((p) => (p.passId === verifiedPass.passId ? verifiedPass : p)));
      }
      setOtpInput('');
      setGateMessage({
        kind: 'success',
        text: `Entry Verified! ${selectedPass.fullName} (${selectedPass.guestCount} guest(s)) checked in. Authentic Entry Verified flag is now live for 24 hours.`,
      });
      onNotify(`Entry Verified for ${selectedPass.fullName} (${selectedPass.passId})`);
    } catch (err) {
      setGateMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'OTP verification failed.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const filteredPasses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return passes;
    return passes.filter(
      (p) =>
        p.passId.toLowerCase().includes(q) ||
        p.fullName.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q)
    );
  }, [passes, searchTerm]);

  const verifiedCount = passes.filter((p) => p.entries.length > 0).length;
  const otpPendingCount = passes.filter((p) => isPassOtpActive(p, nowTickMs)).length;

  return (
    <div className="flex flex-col gap-gutter-lg">
      {loadError && (
        <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-xs text-[#991B1B]">
          <strong>Firestore Sync Notice:</strong> {loadError}. Make sure the updated{' '}
          <code className="font-mono">firestore.rules</code> for{' '}
          <code className="font-mono">/exhibitionPasses</code> are published in Firebase Console.
        </div>
      )}

      {/* Top Gate Stats */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-4">
          <p className="font-label text-label-sm text-light-on-surface-variant">Registered Passes</p>
          <p className="font-mono text-2xl font-bold text-light-primary tabular-nums mt-1">
            {passes.length}
          </p>
        </div>
        <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-4">
          <p className="font-label text-label-sm text-light-on-surface-variant">OTP Pending</p>
          <p className="font-mono text-2xl font-bold text-[#B45309] tabular-nums mt-1">
            {otpPendingCount}
          </p>
        </div>
        <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-4">
          <p className="font-label text-label-sm text-light-on-surface-variant">Checked In</p>
          <p className="font-mono text-2xl font-bold text-[#1E6B43] tabular-nums mt-1">
            {verifiedCount}
          </p>
        </div>
      </div>

      {/* Scanner & Verification Console */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* LEFT: Camera QR Scanner + Manual Pass ID Lookup */}
        <div className="lg:col-span-5 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-title text-title-md text-light-on-surface flex items-center gap-2">
                <QrCode className="w-4 h-4 text-light-primary" />
                <span>Gate QR Scanner</span>
              </h3>
              <p className="text-xs text-light-on-surface-variant mt-0.5">
                Scan visitor QR code or enter Pass ID (<span className="font-mono">OMS-EXH-XXXXXX</span>)
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {cameraActive && (
                <button
                  type="button"
                  onClick={() => void startCamera(facingMode === 'environment' ? 'user' : 'environment')}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-full border border-light-outline-variant bg-light-surface-bright text-xs font-semibold text-light-on-surface hover:bg-light-surface-container cursor-pointer whitespace-nowrap"
                  aria-label="Switch front or back camera"
                  title="Switch front or back camera"
                >
                  <SwitchCamera className="w-3.5 h-3.5 text-light-primary" />
                  <span className="hidden sm:inline">{facingMode === 'environment' ? 'Back' : 'Front'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => (cameraActive ? stopCamera() : void startCamera())}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  cameraActive
                    ? 'bg-[#B91C1C] text-white'
                    : 'bg-light-primary text-light-on-primary'
                }`}
              >
                {cameraActive ? <CameraOff className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
                <span>{cameraActive ? 'Stop' : 'Open Scanner'}</span>
              </button>
            </div>
          </div>

          <div className="w-full max-w-sm mx-auto aspect-square rounded-2xl overflow-hidden bg-[#17120E] relative border border-light-outline-variant/60 flex items-center justify-center">
            {cameraActive ? (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className="w-full h-full object-cover transition-transform duration-150 origin-center"
                  style={
                    !hardwareZoomSupported && zoomLevel > 1
                      ? { transform: `scale(${zoomLevel})` }
                      : undefined
                  }
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none w-[62%] aspect-square rounded-2xl border-2 border-[#E6B980] shadow-[0_0_0_9999px_rgba(0,0,0,0.42)] absolute"
                />
                <div className="absolute top-2.5 right-2.5 rounded-full bg-black/65 backdrop-blur-xs px-2.5 py-1 text-[10.5px] font-mono font-bold text-[#F5D8A8]">
                  {zoomLevel.toFixed(1)}x {hardwareZoomSupported ? 'Optical' : 'Zoom'}
                </div>
                <p className="absolute bottom-3 inset-x-3 text-center text-[11px] font-semibold text-white bg-black/60 rounded-full py-1 px-3">
                  Point camera at visitor Exhibition QR Code
                </p>
              </>
            ) : (
              <div className="text-center px-6 text-white/75 flex flex-col items-center gap-2">
                <QrCode className="w-10 h-10 text-[#E6B980]" />
                <p className="text-xs leading-relaxed">
                  Tap <strong>Open Scanner</strong> to use your mobile or webcam, or type/paste the Pass ID
                  below to verify manually.
                </p>
              </div>
            )}
          </div>

          {/* Sleek Camera Zoom Control Bar (1x, 1.5x, 2x, 3x + Smooth Range Slider) */}
          {cameraActive && (
            <div className="rounded-xl bg-[#FAF6F0] border border-[#D7C2B9] px-3.5 py-2.5 flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#411902]">
                  <ZoomIn className="w-3.5 h-3.5 text-[#A5374F]" />
                  <span>Camera Zoom</span>
                  <span className="font-mono text-[#A5374F]">{zoomLevel.toFixed(1)}x</span>
                </span>
                <div className="flex items-center gap-1">
                  {[1, 1.5, 2, 3]
                    .filter((preset) => preset <= zoomRange.max + 0.05)
                    .map((preset) => {
                      const active = Math.abs(zoomLevel - preset) < 0.08;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => void applyZoom(preset)}
                          className={`px-2.5 py-1 rounded-full font-mono text-[11px] font-bold transition cursor-pointer ${
                            active
                              ? 'bg-[#411902] text-[#F5D8A8] shadow-xs'
                              : 'bg-white text-[#411902] border border-[#D7C2B9] hover:bg-[#EFE2D8]'
                          }`}
                        >
                          {preset}x
                        </button>
                      );
                    })}
                </div>
              </div>
              <input
                type="range"
                min={zoomRange.min}
                max={zoomRange.max}
                step={zoomRange.step}
                value={zoomLevel}
                onChange={(e) => void applyZoom(parseFloat(e.target.value))}
                aria-label="Camera zoom level"
                className="w-full accent-[#411902] cursor-pointer"
              />
            </div>
          )}

          {cameraError && (
            <p className="text-xs text-[#92400E] bg-[#FFF8E1] border border-[#FFE082] rounded-lg px-3 py-2">
              {cameraError}
            </p>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSelectByRawCode(manualPassId, true);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={manualPassId}
              onChange={(e) => setManualPassId(e.target.value)}
              placeholder="OMS-EXH-XXXXXX or paste QR text"
              className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-bright font-mono text-sm"
            />
            <button
              type="submit"
              disabled={busyAction !== null || !manualPassId.trim()}
              className="px-4 py-2.5 rounded-lg bg-light-primary text-light-on-primary text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {busyAction === 'lookup'
                ? 'Finding...'
                : busyAction === 'send-otp'
                  ? 'Sending OTP...'
                  : 'Find Pass'}
            </button>
          </form>
        </div>

        {/* RIGHT: Active Verification Card */}
        <div className="lg:col-span-7 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-5 flex flex-col gap-4">
          <h3 className="font-title text-title-md text-light-on-surface flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#1E6B43]" />
            <span>Gate OTP Entry Verification</span>
          </h3>

          {gateMessage && (
            <div
              className={`rounded-xl px-4 py-3 text-xs font-medium flex items-start gap-2 border ${
                gateMessage.kind === 'success'
                  ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#14532D]'
                  : gateMessage.kind === 'error'
                    ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                    : 'bg-[#FFF8F0] border-[#D7C2B9] text-[#411902]'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{gateMessage.text}</span>
            </div>
          )}

          {!selectedPass ? (
            <div className="rounded-xl border border-dashed border-light-outline-variant bg-light-surface-container-low/50 py-12 px-6 text-center text-sm text-light-on-surface-variant">
              Scan a QR code, enter a Pass ID, or click any visitor pass from the list below to
              send their unique 6-digit gate OTP.
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {isPassVerifiedFlagActive(selectedPass) && (
                <VerifiedEntryFlagBadge pass={selectedPass} />
              )}

              <div className="rounded-xl bg-[#FAF6F0] border border-[#D7C2B9] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-[#85746C] uppercase text-[11px] font-semibold">Pass ID</p>
                  <p className="font-mono text-sm font-bold text-[#411902]">{selectedPass.passId}</p>
                </div>
                <div>
                  <p className="text-[#85746C] uppercase text-[11px] font-semibold">Visitor Name</p>
                  <p className="text-sm font-bold text-[#1D1B17]">{selectedPass.fullName}</p>
                </div>
                <div>
                  <p className="text-[#85746C] uppercase text-[11px] font-semibold">Phone &amp; City</p>
                  <p className="font-mono text-[#1D1B17]">
                    {selectedPass.phone} · <span className="font-sans">{selectedPass.city}</span>
                  </p>
                </div>
                <div>
                  <p className="text-[#85746C] uppercase text-[11px] font-semibold">Guests &amp; Type</p>
                  <p className="text-[#1D1B17] font-medium">
                    <span className="font-mono font-bold">{selectedPass.guestCount}</span> guest(s) ·{' '}
                    {selectedPass.visitorType}
                  </p>
                </div>
                <div>
                  <p className="text-[#85746C] uppercase text-[11px] font-semibold">Entry Mode</p>
                  <p className="font-semibold text-[#1E6B43]">
                    {selectedPass.entryMode === 'paid'
                      ? `Paid (₹${selectedPass.ticketPriceInr}/pass) · ${
                          selectedPass.paymentConfirmed ? 'Confirmed' : 'Collect at Gate'
                        }`
                      : 'Free / Nisulk Entry'}
                    {selectedPass.paymentReference ? ` · Ref: ${selectedPass.paymentReference}` : ''}
                  </p>
                </div>
                <div>
                  <p className="text-[#85746C] uppercase text-[11px] font-semibold">Current Status</p>
                  <p className="font-semibold text-[#411902] capitalize">
                    {selectedPassOtpActive
                      ? `OTP Live (${selectedPassOtpRemainingSec}s left)`
                      : selectedPass.gateVerificationStatus === 'expired'
                        ? 'OTP Expired — Request Fresh Code'
                        : selectedPass.scanStatus === 'verified'
                          ? `Verified (${selectedPass.entries.length} check-in${selectedPass.entries.length === 1 ? '' : 's'})`
                          : 'Registered (Awaiting Scan)'}
                  </p>
                </div>
              </div>

              {/* Step 1: Push 6-Digit OTP */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleSendOtp()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-light-primary text-light-on-primary text-xs font-bold hover:bg-light-primary-container cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {busyAction === 'send-otp'
                      ? 'Sending OTP...'
                      : selectedPassOtpActive
                        ? 'Resend / New OTP'
                        : 'Scan & Send 6-Digit OTP'}
                  </span>
                </button>

                {selectedPassOtpActive && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleCancelOtp()}
                    className="px-4 py-2.5 rounded-full border border-light-outline-variant text-xs font-semibold text-light-on-surface-variant hover:bg-light-surface-container cursor-pointer disabled:opacity-50"
                  >
                    Cancel OTP Request
                  </button>
                )}
              </div>

              {/* Step 2: Unmissable Admin OTP Verification Box */}
              <form
                onSubmit={(e) => void handleVerifyOtp(e)}
                className={`rounded-2xl border-2 p-4 sm:p-5 flex flex-col gap-3.5 transition-all ${
                  selectedPassOtpActive
                    ? selectedPassOtpRemainingSec <= 5
                      ? 'border-red-400 bg-red-50/70 shadow-sm'
                      : 'border-emerald-400 bg-emerald-50/70 shadow-sm'
                    : 'border-[#D7C2B9] bg-white'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-black/10">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#2C160C] flex flex-wrap items-center gap-1.5">
                      <ShieldCheck
                        className={`w-4 h-4 shrink-0 ${
                          selectedPassOtpActive
                            ? selectedPassOtpRemainingSec <= 5
                              ? 'text-red-600'
                              : 'text-emerald-600'
                            : 'text-[#8B5E2E]'
                        }`}
                      />
                      <span>
                        {selectedPassOtpActive
                          ? 'QR Verified! Ask Guest for their 6-Digit OTP'
                          : 'Admin OTP Verification Box'}
                      </span>
                      {selectedPassOtpActive && (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-mono font-bold ${
                            selectedPassOtpRemainingSec <= 5
                              ? 'bg-red-100 text-red-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>Expires in {selectedPassOtpRemainingSec}s</span>
                        </span>
                      )}
                      {!selectedPassOtpActive && selectedPass.gateVerificationStatus === 'expired' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10.5px] font-bold">
                          OTP Expired
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-[#5D4037] mt-0.5 truncate">
                      Guest: <strong className="text-[#2C160C]">{selectedPass.fullName}</strong> ·{' '}
                      <span className="font-mono font-bold text-[#411902]">{selectedPass.passId}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleSendOtp()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#C98E40]/60 bg-white hover:bg-[#FAF6F0] text-[11px] font-bold text-[#411902] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <Send className="w-3 h-3" />
                    <span>{busyAction === 'send-otp' ? 'Sending...' : 'Resend / New OTP'}</span>
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                  <div className="flex-1 min-w-0">
                    <label className="block text-xs font-semibold text-[#411902] mb-1.5 flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-[#A5374F]" />
                      <span>Enter 6-Digit OTP Shown on Visitor&apos;s Phone</span>
                    </label>
                    <input
                      ref={otpInputRef}
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={otpInput}
                      onChange={(e) => setOtpInput(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
                      placeholder="• • • • • •"
                      className="w-full h-12 px-4 rounded-xl border-2 border-[#D7C2B9] bg-[#FAF6F0] font-mono text-xl sm:text-2xl tracking-[0.35em] text-center font-extrabold text-[#2C160C] focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busyAction !== null || otpInput.length !== 6}
                    className="h-12 px-6 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-sm cursor-pointer disabled:opacity-45 whitespace-nowrap inline-flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{busyAction === 'verify-otp' ? 'Verifying...' : 'Submit & Verify Entry'}</span>
                  </button>
                </div>
              </form>

              {/* Entry Log History */}
              {selectedPass.entries.length > 0 && (
                <div className="rounded-xl bg-light-surface-container-low/60 border border-light-outline-variant/50 p-3.5 space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Check-In History ({selectedPass.entries.length})</span>
                  </p>
                  <div className="divide-y divide-light-outline-variant/40">
                    {selectedPass.entries.map((entry, idx) => (
                      <div
                        key={`${entry.scannedAt}-${idx}`}
                        className="py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <span className="font-mono text-[#1E6B43] font-semibold">
                          {new Date(entry.scannedAt).toLocaleString('en-IN')}
                        </span>
                        <span className="text-light-on-surface-variant">
                          Verified by <strong>{entry.verifiedBy}</strong> · {entry.outlet}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Live Firestore Passes Directory */}
      <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 overflow-hidden">
        <div className="p-4 border-b border-light-outline-variant/50 flex flex-wrap items-center justify-between gap-3">
          <p className="font-title text-title-md text-light-on-surface flex items-center gap-2">
            <Users className="w-4 h-4 text-light-primary" />
            <span>Live Exhibition QR Passes ({filteredPasses.length})</span>
          </p>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search Pass ID, name, phone..."
              className="w-full pl-9 pr-3 py-2 rounded-full border border-light-outline-variant bg-light-surface-bright text-xs"
            />
          </div>
        </div>

        {filteredPasses.length === 0 ? (
          <div className="p-10 text-center text-sm text-light-on-surface-variant">
            No QR passes registered yet in Firestore.
          </div>
        ) : (
          <div className="divide-y divide-light-outline-variant/40 max-h-[420px] overflow-y-auto">
            {filteredPasses.map((p) => {
              const flagLive = isPassVerifiedFlagActive(p);
              const isSelected = selectedPassId === p.passId;
              const confirmed = isPassStatusConfirmed(p.status);
              const checkedIn = isPassStatusCheckedIn(p.status) || p.entries.length > 0;
              return (
                <div
                  key={p.passId}
                  role="button"
                  tabIndex={0}
                  onClick={() => void handleSelectByRawCode(p.passId, true)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      void handleSelectByRawCode(p.passId, true);
                    }
                  }}
                  className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors cursor-pointer ${
                    isSelected ? 'bg-[#FFF8F0]' : 'hover:bg-light-surface-bright'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-light-primary">
                        {p.passId}
                      </span>
                      <span className="text-xs font-semibold text-light-on-surface">
                        {p.fullName}
                      </span>
                      <span className="text-[11px] font-mono text-light-on-surface-variant">
                        ({p.guestCount} guest{p.guestCount === 1 ? '' : 's'})
                      </span>
                      {flagLive && <VerifiedEntryFlagBadge pass={p} compact />}
                      {!flagLive && isPassOtpActive(p, nowTickMs) && (
                        <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] text-[10.5px] font-bold">
                          OTP Live ({getPassOtpRemainingSeconds(p, nowTickMs)}s)
                        </span>
                      )}
                      {!flagLive && !isPassOtpActive(p, nowTickMs) && checkedIn && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-300 text-[10.5px] font-bold">
                          Checked In
                        </span>
                      )}
                      {!flagLive && !isPassOtpActive(p, nowTickMs) && !checkedIn && confirmed && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-300 text-[10.5px] font-bold">
                          Confirmed
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-light-on-surface-variant">
                      {p.phone} · {p.city} · {p.visitorType} ·{' '}
                      {p.entryMode === 'paid' ? `Paid ₹${p.ticketPriceInr}` : 'Free / Nisulk'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleSelectByRawCode(p.passId, true);
                    }}
                    className="px-4 py-2 rounded-full bg-light-primary text-light-on-primary text-xs font-semibold hover:bg-light-primary-container cursor-pointer disabled:opacity-50 whitespace-nowrap self-start sm:self-auto"
                  >
                    Send 6-Digit OTP
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
