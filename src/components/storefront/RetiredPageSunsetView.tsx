import React from 'react';
import { ArrowLeft, Clock, Compass, Lock, MessageSquare } from 'lucide-react';
import { PageIconDisplay } from '../PageIconDisplay';
import { formatRemainingCountdown } from '../../services/recycleBinService';
import { RetiredPageNotice } from '../../types/oms';

interface RetiredPageSunsetViewProps {
  notice: RetiredPageNotice;
  nowMs: number;
  wasPreviouslyVisited?: boolean;
  onExploreServices: () => void;
  onReturnHome: () => void;
  onContactSupport: () => void;
}

export const RetiredPageSunsetView: React.FC<RetiredPageSunsetViewProps> = ({
  notice,
  nowMs,
  wasPreviouslyVisited = false,
  onExploreServices,
  onReturnHome,
  onContactSupport,
}) => {
  const countdown = formatRemainingCountdown(notice.expiresAtIso, nowMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  const removalDateLabel = new Date(notice.expiresAtIso).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <section className="max-w-4xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-10 sm:py-16">
      <div className="bg-[#FFFDF9] border border-[#D7C2B9] rounded-3xl overflow-hidden shadow-[0_24px_60px_-32px_rgba(65,25,2,0.35)]">
        {/* Top Accent Banner */}
        <div className="relative bg-gradient-to-br from-[#2B170E] via-[#3A1E11] to-[#4F1E2A] text-[#FFFDF9] px-6 py-8 sm:px-10 sm:py-10">
          {notice.bannerImageUrl && (
            <img
              src={notice.bannerImageUrl}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover opacity-20 mix-blend-luminosity"
            />
          )}
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center gap-5">
            <div className="w-16 h-16 rounded-2xl bg-white/10 border border-[#E6B980]/40 flex items-center justify-center shrink-0">
              <Lock className="w-7 h-7 text-[#E6B980]" />
            </div>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold tracking-[0.12em] uppercase text-[#E6B980]">
                <span>{notice.categoryLabel}</span>
                {wasPreviouslyVisited && (
                  <>
                    <span aria-hidden="true" className="text-[#E6B980]/45">
                      ·
                    </span>
                    <span className="tracking-normal font-medium text-[#F5D8A8]">
                      Previously visited by you
                    </span>
                  </>
                )}
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight text-white">
                {notice.title}
              </h1>
              <p className="text-xs sm:text-sm text-[#EEDFD5]/90 flex items-center gap-2">
                <PageIconDisplay icon={notice.icon} sizePx={16} />
                <span>Access temporarily locked — scheduled for permanent removal</span>
              </p>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="px-6 py-8 sm:px-10 sm:py-10 space-y-8">
          <div className="space-y-3 max-w-2xl">
            <h2 className="font-headline text-xl sm:text-2xl font-bold text-[#411902]">
              This service page is being removed from our website
            </h2>
            <p className="text-sm text-[#52443D] leading-relaxed">
              Our team has retired <strong>{notice.title}</strong> and temporarily locked this
              page so returning guests are informed before it goes offline. No new orders or
              enquiries can be placed from this page. It will be permanently removed once the
              48-hour notice timer below reaches zero.
            </p>
          </div>

          {/* Live 48-Hour Countdown Clock */}
          <div className="rounded-2xl bg-[#FAF4EC] border border-[#D7C2B9]/90 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#411902]">
                <Clock className="w-4 h-4 text-[#A5374F]" />
                Time Remaining Until Removal
              </span>
              <span className="text-xs text-[#6E5B4F]">
                Scheduled removal: <strong className="text-[#411902]">{removalDateLabel}</strong>
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3 sm:gap-4 max-w-md">
              {[
                { label: 'Hours', value: pad(countdown.hours) },
                { label: 'Minutes', value: pad(countdown.minutes) },
                { label: 'Seconds', value: pad(countdown.seconds) },
              ].map((unit) => (
                <div
                  key={unit.label}
                  className="bg-white rounded-xl border border-[#D7C2B9] py-3.5 px-3 text-center"
                >
                  <span className="font-mono text-3xl sm:text-4xl font-bold text-[#411902] tabular-nums block leading-none">
                    {unit.value}
                  </span>
                  <span className="text-[11px] font-medium text-[#7A685F] mt-1.5 block">
                    {unit.label}
                  </span>
                </div>
              ))}
            </div>

            <div className="h-1.5 w-full rounded-full bg-[#E7D8CD] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#A5374F] transition-all duration-500"
                style={{ width: `${countdown.remainingPct}%` }}
              />
            </div>

            <p className="text-xs text-[#6E5B4F]">
              Already enquired about this service earlier? Contact our Renukoot desk and our team
              will be glad to assist you with alternatives or your existing plan.
            </p>
          </div>

          {/* Navigation Actions */}
          <div className="pt-2 border-t border-[#E7D8CD] flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onExploreServices}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#411902] hover:bg-[#5B2606] text-white text-xs sm:text-sm font-semibold transition cursor-pointer"
            >
              <Compass className="w-4 h-4" />
              Explore All Services
            </button>
            <button
              type="button"
              onClick={onContactSupport}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#D7C2B9] bg-white hover:bg-[#FFF8F0] text-[#411902] text-xs sm:text-sm font-semibold transition cursor-pointer"
            >
              <MessageSquare className="w-4 h-4 text-[#A5374F]" />
              Contact Our Team
            </button>
            <button
              type="button"
              onClick={onReturnHome}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#6E5B4F] hover:text-[#411902] transition cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Return Home
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
