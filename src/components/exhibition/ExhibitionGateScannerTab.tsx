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
  Users,
} from 'lucide-react';
import {
  extractPassIdFromScanText,
  fetchExhibitionPassById,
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
}: ExhibitionGateScannerTabProps) {
  const [passes, setPasses] = useState<ExhibitionPassDoc[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [manualPassId, setManualPassId] = useState('');
  const [selectedPassId, setSelectedPassId] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [busyAction, setBusyAction] = useState<'lookup' | 'send-otp' | 'verify-otp' | null>(null);
  const [gateMessage, setGateMessage] = useState<{ kind: 'success' | 'error' | 'info'; text: string } | null>(null);

  // Camera scanner state
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const unsub = subscribeAllExhibitionPasses(
      (list) => {
        setPasses(list);
        setLoadError(null);
      },
      (err) => {
        const msg = err instanceof Error ? err.message : 'Unable to load exhibition passes from Firestore.';
        setLoadError(msg);
      }
    );
    return () => unsub();
  }, []);

  const selectedPass = useMemo(
    () => (selectedPassId ? passes.find((p) => p.passId === selectedPassId) ?? null : null),
    [passes, selectedPassId]
  );

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const handleSelectByRawCode = useCallback(
    async (raw: string) => {
      const parsedId = extractPassIdFromScanText(raw) || raw.trim().toUpperCase();
      if (!parsedId) return;
      setManualPassId(parsedId);
      setOtpInput('');
      setBusyAction('lookup');
      setGateMessage(null);
      try {
        const fromList = passes.find((p) => p.passId === parsedId);
        const found = fromList ?? (await fetchExhibitionPassById(parsedId));
        if (!found) {
          setGateMessage({
            kind: 'error',
            text: `No exhibition pass found for "${parsedId}". Check the Pass ID and try again.`,
          });
          setSelectedPassId(null);
          return;
        }
        setSelectedPassId(found.passId);
        setPasses((prev) =>
          prev.some((p) => p.passId === found.passId) ? prev : [found, ...prev]
        );
        setGateMessage({
          kind: 'info',
          text: `Loaded pass ${found.passId} for ${found.fullName}. Tap "Scan & Send 6-Digit OTP" to authenticate.`,
        });
      } catch (err) {
        setGateMessage({
          kind: 'error',
          text: err instanceof Error ? err.message : 'Unable to look up pass.',
        });
      } finally {
        setBusyAction(null);
      }
    },
    [passes]
  );

  const startCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera is not supported in this browser. Use manual Pass ID lookup below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 640 }, height: { ideal: 640 } },
        audio: false,
      });
      streamRef.current = stream;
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
          detector
            .detect(video)
            .then((barcodes) => {
              const rawValue = barcodes[0]?.rawValue;
              if (rawValue) {
                const passId = extractPassIdFromScanText(rawValue);
                if (passId) {
                  stopCamera();
                  void handleSelectByRawCode(passId);
                  onNotify(`QR scanned: ${passId}`);
                }
              }
            })
            .catch(() => {});
        }, 500);
      } else {
        setCameraError(
          'Live QR auto-decode is unavailable in this browser. Camera preview is active — enter the OMS-EXH code shown below the visitor QR manually.'
        );
      }
    } catch {
      setCameraError('Camera permission denied or unavailable. Enter the Pass ID manually below.');
      setCameraActive(false);
    }
  };

  const handleSendOtp = async () => {
    if (!selectedPass) return;
    setBusyAction('send-otp');
    setGateMessage(null);
    setOtpInput('');
    try {
      await requestPassOtpAtGate(selectedPass.passId);
      setGateMessage({
        kind: 'success',
        text: `Unique 6-digit OTP pushed live to ${selectedPass.fullName}'s phone below their QR code. Ask the visitor to read it out.`,
      });
      onNotify(`6-digit OTP sent to ${selectedPass.passId}`);
    } catch (err) {
      setGateMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to send OTP to pass.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPass) return;
    setBusyAction('verify-otp');
    setGateMessage(null);
    try {
      await verifyPassOtpAtGate({
        passId: selectedPass.passId,
        enteredOtp: otpInput,
        verifiedBy,
        outlet: outletName,
      });
      setOtpInput('');
      setGateMessage({
        kind: 'success',
        text: `Entry Verified! ${selectedPass.fullName} (${selectedPass.guestCount} guest(s)) checked in. Authentic Entry Verified flag is now live for 24 hours.`,
      });
      onNotify(`Verified entry for ${selectedPass.fullName}`);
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
  const otpPendingCount = passes.filter((p) => p.scanStatus === 'otp_requested').length;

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
              <span>{cameraActive ? 'Stop Camera' : 'Open Scanner'}</span>
            </button>
          </div>

          <div className="w-full max-w-sm mx-auto aspect-square rounded-2xl overflow-hidden bg-[#17120E] relative border border-light-outline-variant/60 flex items-center justify-center">
            {cameraActive ? (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className="w-full h-full object-cover"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none w-[62%] aspect-square rounded-2xl border-2 border-[#E6B980] shadow-[0_0_0_9999px_rgba(0,0,0,0.42)] absolute"
                />
                <p className="absolute bottom-3 inset-x-3 text-center text-[11px] font-semibold text-white bg-black/55 rounded-full py-1 px-3">
                  Point camera at visitor Exhibition QR Code
                </p>
              </>
            ) : (
              <div className="text-center px-6 text-white/75 flex flex-col items-center gap-2">
                <QrCode className="w-10 h-10 text-[#E6B980]" />
                <p className="text-xs leading-relaxed">
                  Tap <strong>Open Scanner</strong> to use your mobile or webcam, or type the Pass ID
                  below to verify manually.
                </p>
              </div>
            )}
          </div>

          {cameraError && (
            <p className="text-xs text-[#92400E] bg-[#FFF8E1] border border-[#FFE082] rounded-lg px-3 py-2">
              {cameraError}
            </p>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSelectByRawCode(manualPassId);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={manualPassId}
              onChange={(e) => setManualPassId(e.target.value.toUpperCase())}
              placeholder="OMS-EXH-XXXXXX"
              className="flex-1 px-3.5 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-bright font-mono text-sm uppercase"
            />
            <button
              type="submit"
              disabled={busyAction === 'lookup' || !manualPassId.trim()}
              className="px-4 py-2.5 rounded-lg bg-light-primary text-light-on-primary text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {busyAction === 'lookup' ? 'Finding...' : 'Find Pass'}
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
                  <p className="text-[#85746C] uppercase text-[10px] font-semibold">Pass ID</p>
                  <p className="font-mono text-sm font-bold text-[#411902]">{selectedPass.passId}</p>
                </div>
                <div>
                  <p className="text-[#85746C] uppercase text-[10px] font-semibold">Visitor Name</p>
                  <p className="text-sm font-bold text-[#1D1B17]">{selectedPass.fullName}</p>
                </div>
                <div>
                  <p className="text-[#85746C] uppercase text-[10px] font-semibold">Phone &amp; City</p>
                  <p className="font-mono text-[#1D1B17]">
                    {selectedPass.phone} · <span className="font-sans">{selectedPass.city}</span>
                  </p>
                </div>
                <div>
                  <p className="text-[#85746C] uppercase text-[10px] font-semibold">Guests &amp; Type</p>
                  <p className="text-[#1D1B17] font-medium">
                    <span className="font-mono font-bold">{selectedPass.guestCount}</span> guest(s) ·{' '}
                    {selectedPass.visitorType}
                  </p>
                </div>
                <div>
                  <p className="text-[#85746C] uppercase text-[10px] font-semibold">Entry Mode</p>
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
                  <p className="text-[#85746C] uppercase text-[10px] font-semibold">Current Status</p>
                  <p className="font-semibold text-[#411902] capitalize">
                    {selectedPass.scanStatus === 'otp_requested'
                      ? 'OTP Requested (Live on Visitor Phone)'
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
                      : selectedPass.scanStatus === 'otp_requested'
                        ? 'Regenerate & Resend 6-Digit OTP'
                        : 'Scan & Send 6-Digit OTP'}
                  </span>
                </button>

                {selectedPass.scanStatus === 'otp_requested' && (
                  <button
                    type="button"
                    onClick={() => void resetPassOtpRequest(selectedPass.passId)}
                    className="px-4 py-2.5 rounded-full border border-light-outline-variant text-xs font-semibold text-light-on-surface-variant hover:bg-light-surface-container cursor-pointer"
                  >
                    Cancel OTP Request
                  </button>
                )}
              </div>

              {/* Step 2: Confirm OTP from Visitor's Phone */}
              <form
                onSubmit={(e) => void handleVerifyOtp(e)}
                className="rounded-xl border border-[#D7C2B9] bg-white p-4 flex flex-col sm:flex-row sm:items-end gap-3"
              >
                <div className="flex-1">
                  <label className="block text-xs font-semibold text-[#411902] mb-1.5 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-[#A5374F]" />
                    <span>Enter 6-Digit OTP Shown on Visitor&apos;s Phone</span>
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpInput}
                    onChange={(e) => setOtpInput(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
                    placeholder="• • • • • •"
                    className="w-full h-11 px-4 rounded-xl border border-[#D7C2B9] bg-[#FAF6F0] font-mono text-lg tracking-[0.35em] text-center font-bold text-[#411902] focus:outline-none focus:ring-2 focus:ring-[#1E6B43]/30"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busyAction !== null || otpInput.length !== 6}
                  className="h-11 px-6 rounded-full bg-[#1E6B43] hover:bg-[#14532D] text-white text-xs font-bold cursor-pointer disabled:opacity-45 whitespace-nowrap"
                >
                  {busyAction === 'verify-otp' ? 'Verifying...' : 'Verify OTP & Check In'}
                </button>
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
              return (
                <div
                  key={p.passId}
                  className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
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
                      {!flagLive && p.scanStatus === 'otp_requested' && (
                        <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] text-[10.5px] font-bold">
                          OTP Live on Phone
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
                    onClick={() => {
                      setSelectedPassId(p.passId);
                      setManualPassId(p.passId);
                      setOtpInput('');
                      setGateMessage(null);
                    }}
                    className="px-4 py-2 rounded-full bg-light-primary text-light-on-primary text-xs font-semibold hover:bg-light-primary-container cursor-pointer whitespace-nowrap self-start sm:self-auto"
                  >
                    Open in Gate Desk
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
