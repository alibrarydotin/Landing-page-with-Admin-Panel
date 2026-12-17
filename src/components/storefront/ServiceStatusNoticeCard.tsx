import { CalendarClock, MessageCircle, PauseCircle, Phone, Sparkles } from 'lucide-react';
import { LandingThemeSettings, StorefrontServiceConfig } from '../../types/oms';
import { STORE_LOCATION } from '../../types/storefront';
import { formatServiceResumeDisplay } from '../../utils/serviceControls';

interface ServiceStatusNoticeCardProps {
  service: StorefrontServiceConfig;
  theme?: LandingThemeSettings;
  compact?: boolean;
  onBrowseActive?: () => void;
}

export function ServiceStatusNoticeCard({
  service,
  theme,
  compact = false,
  onBrowseActive,
}: ServiceStatusNoticeCardProps) {
  const resumeDisplay = formatServiceResumeDisplay(service);
  const rawDigits = (theme?.footerWhatsappNumber || STORE_LOCATION.phone || '918417990890').replace(
    /[^\d]/g,
    ''
  );
  const whatsappDigits = rawDigits.length === 10 ? `91${rawDigits}` : rawDigits;
  const telHref = `tel:${STORE_LOCATION.phone.replace(/\s+/g, '')}`;
  const whatsappMsg = encodeURIComponent(
    `Hello One More Scoop, I checked the status of ${service.name}. Could you share when it will resume?`
  );

  return (
    <section
      role="status"
      aria-live="polite"
      className={`rounded-2xl border border-[#E5B8C0] bg-gradient-to-br from-[#FFF9F6] via-[#FFFFFF] to-[#FFF2F4] text-[#1D1B17] shadow-xs ${
        compact ? 'p-4' : 'p-6 sm:p-7'
      }`}
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-start gap-3.5 max-w-2xl">
          <div className="w-11 h-11 rounded-xl bg-[#9F1239]/10 text-[#9F1239] flex items-center justify-center shrink-0 mt-0.5">
            <PauseCircle className="w-6 h-6" />
          </div>
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold uppercase tracking-[0.14em] text-[#9F1239]">
                Service Temporarily Paused
              </span>
              <span className="text-[#D7C2B9]">·</span>
              <span className="font-semibold text-[#411902]">{service.name}</span>
            </div>

            <h3
              className="font-display text-lg sm:text-xl font-bold text-[#1D1B17] leading-snug"
              style={
                theme?.displayFont
                  ? { fontFamily: `"${theme.displayFont}", Georgia, serif` }
                  : undefined
              }
            >
              {service.suspendReason?.trim() ||
                'This service is undergoing a brief scheduled maintenance check.'}
            </h3>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#52443D] pt-0.5">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#411902] tabular-nums">
                <CalendarClock className="w-3.5 h-3.5 text-[#A5374F]" />
                <span>Next Start Time: {resumeDisplay}</span>
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <a
            href={telHref}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border border-[#D7C2B9] bg-white hover:bg-[#FAF2E6] text-xs font-semibold text-[#411902] transition-colors"
          >
            <Phone className="w-3.5 h-3.5 text-[#A5374F]" />
            <span>Call Store Desk</span>
          </a>

          <a
            href={`https://wa.me/${whatsappDigits}?text=${whatsappMsg}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#1E6B43] hover:bg-[#185736] text-white text-xs font-semibold transition-colors"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>WhatsApp Update</span>
          </a>

          {onBrowseActive && (
            <button
              type="button"
              onClick={onBrowseActive}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-[#FCE6B8] text-xs font-semibold transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Explore Active Services</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
