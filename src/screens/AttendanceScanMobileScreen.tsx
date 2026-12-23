import { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck,
  Clock,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  MessageSquare,
} from 'lucide-react';
import type { PublicQrSessionStatus } from '../types/attendance';

function getSessionIdFromHash(): string {
  const hash = window.location.hash || '';
  const qIndex = hash.indexOf('?');
  if (qIndex < 0) return '';
  const params = new URLSearchParams(hash.slice(qIndex + 1));
  return (params.get('sid') || '').trim();
}

export function AttendanceScanMobileScreen() {
  const [sessionId] = useState<string>(() => getSessionIdFromHash());
  const [session, setSession] = useState<PublicQrSessionStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [identifier, setIdentifier] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error' | 'warning'; text: string } | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [offsetMs, setOffsetMs] = useState(0);

  const loadSession = useCallback(async () => {
    if (!sessionId) {
      setLoading(false);
      return;
    }
    const res = await fetch(`/api/attendance/qr/${encodeURIComponent(sessionId)}/public`);
    const data = (await res.json().catch(() => null)) as PublicQrSessionStatus | null;
    if (data) {
      setSession(data);
      if (data.serverNowMs) setOffsetMs(data.serverNowMs - Date.now());
    }
    setLoading(false);
  }, [sessionId]);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  useEffect(() => {
    if (!session) return;
    const tick = () => {
      const target =
        session.otpSent && session.otpExpiresAtMs
          ? session.otpExpiresAtMs
          : session.expiresAtMs || 0;
      setSecondsLeft(Math.max(0, Math.ceil((target - (Date.now() + offsetMs)) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [session, offsetMs]);

  const handleRequestOtp = async () => {
    if (!identifier.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/attendance/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, identifier: identifier.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        status?: string;
        configured?: boolean;
        maskedPhone?: string;
        otpExpiresAtMs?: number;
        resendCooldownSec?: number;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setFeedback({
          kind: data.status === 'NOT_CONFIGURED' ? 'warning' : 'error',
          text: data.error || 'Could not send OTP to WhatsApp.',
        });
        return;
      }
      setFeedback({
        kind: 'success',
        text: data.message || `OTP sent to ${data.maskedPhone}. Enter it on the shop Admin PC.`,
      });
      await loadSession();
    } catch {
      setFeedback({ kind: 'error', text: 'Network error. Check shop Wi-Fi/mobile data.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF6F1] text-[#2B1408] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md rounded-[18px] bg-white border border-[#E5D7C5] shadow-lg p-6 flex flex-col gap-5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-[12px] bg-[#411902] text-[#FFF8F0] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-headline text-lg font-bold leading-tight">
              {session?.businessName || 'One More Scoop'}
            </h1>
            <p className="text-xs text-[#6F5340]">
              Secure Staff Attendance Verification
            </p>
          </div>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-[#6F5340]">
            Validating QR session with server…
          </div>
        ) : !sessionId || !session || !session.valid ? (
          <div className="rounded-[12px] bg-[#FDECEB] border border-[#8F1D18]/25 p-4 flex flex-col items-center text-center gap-2 text-[#8F1D18]">
            <XCircle className="w-9 h-9" />
            <p className="text-sm font-bold">QR Session Expired or Invalid</p>
            <p className="text-xs">
              {session?.error ||
                'Attendance QR codes expire after 30 seconds and work only once. Ask the Admin to generate a fresh QR on the shop PC.'}
            </p>
          </div>
        ) : (
          <>
            <div className="rounded-[12px] bg-[#FAF6F1] border border-[#E5D7C5] px-4 py-3 flex items-center justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-wider font-semibold text-[#6F5340]">
                  Session Type
                </p>
                <p className="text-sm font-bold text-[#411902]">
                  {session.attendanceType === 'CHECK_OUT' ? 'CHECK-OUT' : 'CHECK-IN'}
                </p>
              </div>
              <div className="flex items-center gap-1.5 font-mono text-sm font-bold text-[#175938]">
                <Clock className="w-4 h-4" />
                {secondsLeft}s
              </div>
            </div>

            {!session.whatsappConfigured && (
              <div className="rounded-[12px] bg-[#FFF3E0] border border-[#8A4B08]/30 p-3.5 text-xs text-[#8A4B08] flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">WhatsApp OTP: Not Configured</p>
                  <p className="mt-0.5">
                    This server does not have WhatsApp Business Cloud API credentials configured yet. No OTP can be sent or simulated. Inform the Store Owner.
                  </p>
                </div>
              </div>
            )}

            {session.otpSent ? (
              <div className="rounded-[12px] bg-[#E6F4EC] border border-[#175938]/25 p-4 flex flex-col gap-2 text-[#175938]">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <CheckCircle2 className="w-5 h-5" />
                  OTP Sent to {session.maskedPhone}
                </div>
                <p className="text-xs leading-relaxed">
                  <strong>Next Step:</strong> Walk to the shop Admin PC, enter the 6-digit OTP from your WhatsApp, and stand in front of the Admin PC webcam for live verification and Admin approval.
                </p>
                <p className="text-[11px] font-medium">
                  Employees cannot submit attendance independently from mobile.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <label className="text-xs font-semibold text-[#411902]">
                  Enter your Employee ID or Registered WhatsApp Number
                </label>
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  onKeyDown={(e) => {
                    if (
                      e.key === 'Enter' &&
                      !submitting &&
                      identifier.trim() &&
                      session.whatsappConfigured &&
                      secondsLeft > 0
                    ) {
                      void handleRequestOtp();
                    }
                  }}
                  placeholder="e.g. EMP-01 or 9876543210"
                  className="px-4 py-3 rounded-[10px] border border-[#D4C2AE] bg-[#FFFDF9] text-sm focus:outline-none focus:ring-2 focus:ring-[#411902]/25"
                />
                <button
                  type="button"
                  disabled={
                    submitting ||
                    !identifier.trim() ||
                    !session.whatsappConfigured ||
                    secondsLeft === 0
                  }
                  onClick={() => void handleRequestOtp()}
                  className="w-full py-3 rounded-[10px] bg-[#411902] text-[#FFF8F0] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
                >
                  <MessageSquare className="w-4 h-4" />
                  {secondsLeft === 0
                    ? 'Session Expired — Request New QR'
                    : submitting
                      ? 'Sending WhatsApp OTP…'
                      : 'Send 6-Digit WhatsApp OTP'}
                </button>
              </div>
            )}

            {feedback && (
              <div
                className={`rounded-[10px] p-3 text-xs font-medium border ${
                  feedback.kind === 'success'
                    ? 'bg-[#E6F4EC] text-[#175938] border-[#175938]/25'
                    : feedback.kind === 'warning'
                      ? 'bg-[#FFF3E0] text-[#8A4B08] border-[#8A4B08]/25'
                      : 'bg-[#FDECEB] text-[#8F1D18] border-[#8F1D18]/25'
                }`}
              >
                {feedback.text}
              </div>
            )}

            <p className="text-[11px] text-[#6F5340] leading-relaxed border-t border-[#E5D7C5] pt-3">
              Privacy Notice ({session.privacyNoticeVersion}): Final attendance requires OTP entry, live webcam verification, and Admin approval on the authorized shop PC. Alternative non-biometric verification is available upon request to Admin.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
