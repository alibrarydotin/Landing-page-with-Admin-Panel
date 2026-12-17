import { CalendarClock, Clock, MessageCircle, Phone } from 'lucide-react';
import { LandingThemeSettings, Outlet } from '../../types/oms';
import { STORE_LOCATION } from '../../types/storefront';
import { normalizeIndianPhoneForWhatsapp } from '../../utils/occasionCalendar';
import { OutletOperatingStatus } from '../../utils/outletHours';

interface StoreClosedNoticeCardProps {
  outlet?: Outlet | null;
  status: OutletOperatingStatus;
  theme?: LandingThemeSettings;
  compact?: boolean;
}

export function StoreClosedNoticeCard({
  outlet,
  status,
  theme,
  compact = false,
}: StoreClosedNoticeCardProps) {
  if (status.isOpen) return null;

  const primary = theme?.primaryColor || '#411902';
  const secondary = theme?.secondaryColor || '#A5374F';
  const displayFont = theme?.displayFont || 'Playfair Display';
  const phone = outlet?.phone || STORE_LOCATION.phone;
  const whatsappDigits = normalizeIndianPhoneForWhatsapp(phone);
  const reopenLabel = status.reopenDateTimeLabel || `Daily at ${status.openLabel}`;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`shrink-0 w-full rounded-2xl border shadow-xs ${
        compact ? 'p-4' : 'p-5 sm:p-6'
      }`}
      style={{
        backgroundColor: '#FFFBF5',
        borderColor: `${secondary}45`,
      }}
    >
      <div
        className={
          compact
            ? 'flex flex-col gap-3'
            : 'flex flex-col md:flex-row md:items-center justify-between gap-4'
        }
      >
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`${compact ? 'w-9 h-9' : 'w-11 h-11'} rounded-xl flex items-center justify-center shrink-0 border`}
            style={{
              backgroundColor: `${secondary}12`,
              borderColor: `${secondary}30`,
              color: secondary,
            }}
          >
            <CalendarClock className={compact ? 'w-4 h-4' : 'w-5 h-5'} />
          </div>

          <div className="min-w-0 flex-1">
            <p
              className="text-[11px] font-semibold uppercase tracking-[0.16em]"
              style={{ color: secondary }}
            >
              {status.state === 'scheduled-closed'
                ? 'Scheduled Holiday & Closure Notice'
                : 'Outlet Operating Hours Notice'}
            </p>
            <h3
              className="font-display text-lg sm:text-xl font-bold mt-0.5 leading-snug"
              style={{
                color: primary,
                fontFamily: `"${displayFont}", Georgia, serif`,
              }}
            >
              {status.closureTitle || 'Sorry for the inconvenience — We Are Currently Closed'}
            </h3>
            <p className="text-xs sm:text-sm text-[#52443D] leading-relaxed mt-1 max-w-2xl">
              {status.closureMessage ||
                'Thank you for visiting One More Scoop. Online ordering is currently closed and will resume promptly when we open.'}
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
              <div
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border bg-white font-semibold"
                style={{
                  borderColor: `${primary}30`,
                  color: primary,
                }}
              >
                <Clock className="w-4 h-4 shrink-0" style={{ color: secondary }} />
                <span>Reopens On:</span>
                <span className="font-mono font-bold tabular-nums">{reopenLabel}</span>
              </div>

              {outlet && (
                <span className="text-[#6E5C53] font-medium">
                  {outlet.name} · {outlet.hours}
                </span>
              )}
            </div>
          </div>
        </div>

        {!compact && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={`tel:${phone.replace(/\s+/g, '')}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#D7C2B9] bg-white hover:bg-[#F9F3EB] text-xs font-semibold text-[#411902]"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>{phone}</span>
            </a>
            {whatsappDigits && (
              <a
                href={`https://wa.me/${whatsappDigits}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold text-white"
                style={{ backgroundColor: '#1E6B43' }}
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp Desk</span>
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
