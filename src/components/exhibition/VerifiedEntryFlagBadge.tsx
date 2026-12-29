import React, { useEffect, useState } from 'react';
import { Flag, ShieldCheck } from 'lucide-react';
import { format24hCountdown, isPassVerifiedFlagActive } from '../../services/exhibitionPassService';
import { ExhibitionPassDoc } from '../../types/oms';

interface VerifiedEntryFlagBadgeProps {
  pass: Pick<ExhibitionPassDoc, 'verifiedFlagActive' | 'verifiedExpiresAt'>;
  compact?: boolean;
  onExpired?: () => void;
}

export function VerifiedEntryFlagBadge({
  pass,
  compact = false,
  onExpired,
}: VerifiedEntryFlagBadgeProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const active = isPassVerifiedFlagActive(pass, nowMs);

  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => {
      const next = Date.now();
      setNowMs(next);
      if (!isPassVerifiedFlagActive(pass, next)) {
        onExpired?.();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [active, pass.verifiedExpiresAt, pass.verifiedFlagActive, onExpired]);

  if (!active || !pass.verifiedExpiresAt) return null;

  const countdown = format24hCountdown(pass.verifiedExpiresAt, nowMs);
  if (countdown.expired) return null;

  if (compact) {
    return (
      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#1E6B43] text-white text-[10.5px] font-semibold shadow-sm max-w-full">
        <Flag className="w-3 h-3 text-[#F5D8A8] shrink-0 animate-pulse" />
        <span className="truncate">Authentic Entry Verified</span>
        <span className="font-mono text-[10px] text-[#D3F4E0] tabular-nums shrink-0">
          · {countdown.label}
        </span>
      </div>
    );
  }

  return (
    <div className="w-full rounded-xl bg-gradient-to-r from-[#134E2E] via-[#1E6B43] to-[#134E2E] text-white px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-sm border border-[#A7F3D0]/30">
      <div className="flex items-center gap-2 min-w-0">
        <div className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center shrink-0">
          <ShieldCheck className="w-4 h-4 text-[#F5D8A8]" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold leading-tight flex items-center gap-1.5">
            <span>Authentic Entry Verified</span>
            <Flag className="w-3.5 h-3.5 text-[#F5D8A8] shrink-0" />
          </p>
          <p className="text-[11px] text-[#D3F4E0] leading-tight mt-0.5">
            Valid for 24 Hours · Gate OTP Authenticated
          </p>
        </div>
      </div>
      <span className="font-mono text-xs font-bold text-[#F5D8A8] tabular-nums whitespace-nowrap bg-black/20 px-2.5 py-1 rounded-lg">
        {countdown.label}
      </span>
    </div>
  );
}
