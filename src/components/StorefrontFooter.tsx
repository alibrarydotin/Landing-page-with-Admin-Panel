import { useEffect, useState } from 'react';
import {
  Clock,
  Globe,
  Instagram,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Youtube,
} from 'lucide-react';
import {
  Outlet,
  SeoSocialConfig,
  SocialChannel,
  StoreSettings,
  StorefrontSection,
} from '../types/oms';
import { STORE_LOCATION, StorefrontRoute } from '../types/storefront';
import { resolveSlotLogoSrc } from '../utils/logoResolver';
import { getOutletOperatingStatus } from '../utils/outletHours';
import { normalizeSocialUrl } from '../utils/socialLinks';
import { buildDirectionsUrl } from './StoreLocationMap';

interface StorefrontFooterProps {
  settings: StoreSettings;
  outlets: Outlet[];
  seoSocial?: SeoSocialConfig;
  iconCls?: string;
  onNavigateSection?: (section: StorefrontSection) => void;
  onNavigateRoute?: (route: StorefrontRoute) => void;
  onJumpToMap?: () => void;
  onOpenAccount?: () => void;
  onBrandCopyrightTap?: () => void;
}

function FacebookGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className="w-3.5 h-3.5 shrink-0"
      aria-hidden="true"
    >
      <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
    </svg>
  );
}

export function StorefrontFooter({
  settings,
  outlets,
  seoSocial,
  onNavigateSection,
  onNavigateRoute,
  onJumpToMap,
  onOpenAccount,
  onBrandCopyrightTap,
}: StorefrontFooterProps) {
  const theme = settings.theme;
  const flagship = outlets[0];
  const logoSrc = resolveSlotLogoSrc(theme, 'landingFooter');

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const flagshipStatus = getOutletOperatingStatus(
    flagship ?? { hours: STORE_LOCATION.hours, onlineOrderingOpen: true },
    nowMs
  );

  const baseBgStart = (theme.footerBgStartColor || theme.primaryColor || '#4A182B').trim();
  const baseBgEnd = (theme.footerBgEndColor || '').trim();
  const footerBgGradient = baseBgEnd
    ? `linear-gradient(180deg, ${baseBgStart} 0%, ${baseBgEnd} 100%)`
    : `linear-gradient(180deg, ${baseBgStart} 0%, color-mix(in srgb, ${baseBgStart} 78%, #090406) 100%)`;
  const accentGold = theme.footerAccentColor || '#D99B52';
  const mapCtaColor = theme.footerAccentColor || theme.secondaryColor || '#C97A40';

  const channels = seoSocial?.socialChannels ?? [];
  const igChannel = channels.find((c) => c.platform === 'Instagram');
  const fbChannel = channels.find((c) => c.platform === 'Facebook');
  const ytChannel = channels.find((c) => c.platform === 'YouTube');
  const gmbChannel = channels.find((c) => c.platform === 'Google Business');
  const waChannel = channels.find((c) => c.platform === 'WhatsApp Channel');

  const whatsappRaw = (theme.footerWhatsappNumber || flagship?.phone || STORE_LOCATION.phone).trim();
  const rawDigits = whatsappRaw.replace(/[^\d]/g, '');
  const whatsappDigits = rawDigits.length === 10 ? `91${rawDigits}` : rawDigits;
  const contactEmail = (theme.footerEmail || STORE_LOCATION.email).trim();

  // Resolve normalized live URLs from connected Social Hub channels OR footer theme settings
  const rawIgSource = igChannel
    ? igChannel.connected
      ? igChannel.url
      : ''
    : theme.footerInstagramUrl;
  const instagramUrl = normalizeSocialUrl(rawIgSource, 'Instagram', igChannel?.handle);

  const rawFbSource = fbChannel
    ? fbChannel.connected
      ? fbChannel.url
      : ''
    : theme.footerFacebookUrl;
  const facebookUrl = normalizeSocialUrl(rawFbSource, 'Facebook', fbChannel?.handle);

  const youtubeUrl =
    ytChannel && ytChannel.connected
      ? normalizeSocialUrl(ytChannel.url, 'YouTube', ytChannel.handle)
      : '';

  const googleBusinessUrl =
    gmbChannel && gmbChannel.connected
      ? normalizeSocialUrl(gmbChannel.url, 'Google Business', gmbChannel.handle)
      : '';

  const extraWaHref =
    waChannel && waChannel.connected
      ? normalizeSocialUrl(waChannel.url, 'WhatsApp Channel', waChannel.handle)
      : '';
  const whatsappHref = whatsappDigits
    ? `https://wa.me/${whatsappDigits}`
    : extraWaHref;

  const showTopCtas = theme.footerShowTopCtas !== false;
  const showFssaiBadge = theme.footerShowFssaiBadge !== false;
  const topWhatsappLabel = (theme.footerTopWhatsappLabel || 'Order on WhatsApp').trim();
  const topMapLabel = (theme.footerTopMapLabel || 'Find Store on Map').trim();
  const storyHeading = (theme.footerStoryHeading || 'OUR DESSERT HOUSE').trim();
  const serviceAreasText = (
    theme.footerServiceAreasText ||
    'Serving Renukoot · Hindalco Colony · Pipri · Anpara · Shaktinagar · Obra & Singrauli'
  ).trim();
  const rightCopyrightNote = (
    theme.footerCopyrightRightText || 'Freshly Churned Daily · 100% Pure Vegetarian'
  ).trim();

  const go = (route: StorefrontRoute, legacySection: StorefrontSection) => {
    if (onNavigateRoute) {
      onNavigateRoute(route);
    } else if (onNavigateSection) {
      onNavigateSection(legacySection);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFindMap = () => {
    if (theme.footerShowMapSection !== false && onJumpToMap) {
      onJumpToMap();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const targetUrl = flagship ? buildDirectionsUrl(flagship) : STORE_LOCATION.mapsUrl;
    const anchor = document.createElement('a');
    anchor.href = targetUrl;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  };

  const exploreLinks: Array<{
    label: string;
    onClick: () => void;
  }> = [
    { label: 'Menu & Desserts', onClick: () => go('menu', 'menu') },
    { label: 'Custom Cake Studio', onClick: () => go('cake-studio', 'menu') },
    { label: 'Gifts & Party Decor', onClick: () => go('gifts-decor', 'decor') },
    { label: 'Event Catering Booking', onClick: () => go('catering', 'catering') },
    { label: 'Food Exhibition', onClick: () => go('food-exhibition', 'food-exhibition') },
    { label: 'Customer Feedback', onClick: () => go('reviews', 'reviews') },
    { label: 'Licences & Awards', onClick: () => go('certifications', 'certifications') },
    {
      label: 'Scoop Club Account',
      onClick: () => {
        if (onOpenAccount) {
          onOpenAccount();
        } else {
          go('tracking', 'account');
        }
      },
    },
  ];

  const directionsHref = flagship ? buildDirectionsUrl(flagship) : STORE_LOCATION.mapsUrl;

  const customOtherChannels: SocialChannel[] = channels.filter(
    (c) =>
      c.connected &&
      c.platform !== 'Instagram' &&
      c.platform !== 'Facebook' &&
      c.platform !== 'YouTube' &&
      c.platform !== 'Google Business' &&
      c.platform !== 'WhatsApp Channel'
  );

  return (
    <footer
      className="mt-auto text-white relative z-[1]"
      style={{
        background: footerBgGradient,
        fontFamily: `"${theme.bodyFont}", Raleway, sans-serif`,
      }}
    >
      {/* Top Golden / Brand Accent Border Line */}
      <div
        className="h-[3px] w-full"
        style={{
          background: `linear-gradient(90deg, ${accentGold} 0%, ${theme.secondaryColor || accentGold} 60%, ${accentGold} 100%)`,
        }}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-8 flex flex-col gap-8">
        {/* ROW 1: Brand Circle Logo + Title & Top Action Buttons */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 pb-8 border-b border-white/12">
          <div className="flex items-center gap-3.5">
            {theme.footerShowSmallLogo !== false && (
              <div className="w-12 h-12 rounded-full bg-white p-0 shrink-0 overflow-hidden shadow-md ring-1 ring-white/25 flex items-center justify-center">
                <img
                  src={logoSrc}
                  alt={theme.footerBrandTitle?.trim() || 'One More Scoop'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover scale-[1.08] rounded-full"
                />
              </div>
            )}
            <div>
              <p
                className="text-2xl sm:text-[26px] font-bold tracking-tight leading-none text-white"
                style={{ fontFamily: `"${theme.displayFont}", Georgia, serif` }}
              >
                {theme.footerBrandTitle?.trim() || 'One More Scoop'}
              </p>
              <p
                className="text-xs sm:text-[13px] mt-1 font-medium"
                style={{ color: accentGold }}
              >
                {theme.footerBadgeText || '100% Pure Veg · Eggless Artisanal Patisserie'}
              </p>
            </div>
          </div>

          {showTopCtas && (
            <div className="flex flex-wrap items-center gap-2.5">
              {whatsappHref && topWhatsappLabel && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/18 border border-white/15 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>{topWhatsappLabel}</span>
                </a>
              )}
              {topMapLabel && (
                <button
                  type="button"
                  onClick={handleFindMap}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold text-white shadow-sm hover:opacity-95 transition-opacity whitespace-nowrap cursor-pointer"
                  style={{ backgroundColor: mapCtaColor }}
                >
                  <MapPin className="w-4 h-4 shrink-0" />
                  <span>{topMapLabel}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* ROW 2: 4-Column Structured Footer Content */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 pb-8 border-b border-white/12">
          {/* Column 1: Story & FSSAI Badge */}
          <div className="lg:col-span-4 flex flex-col gap-4">
            <h4
              className="text-xs font-semibold uppercase tracking-[0.16em]"
              style={{ color: accentGold }}
            >
              {storyHeading}
            </h4>
            <p className="text-sm text-white/80 leading-relaxed">
              {theme.footerTagline ||
                'Hand-churned 100% pure veg gelato, warm Belgian waffles, handcrafted eggless cakes & live event catering crafted daily in Renukoot.'}
            </p>
            {showFssaiBadge && settings.fssaiNo && (
              <div className="inline-flex items-center gap-2 self-start px-3.5 py-2 rounded-xl bg-black/20 border border-white/12 font-mono text-xs text-white/90 tabular-nums">
                <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: accentGold }} />
                <span>FSSAI Lic: {settings.fssaiNo}</span>
              </div>
            )}
          </div>

          {/* Column 2: Explore Navigation */}
          <div className="lg:col-span-2 flex flex-col gap-3">
            <h4
              className="text-xs font-semibold uppercase tracking-[0.16em]"
              style={{ color: accentGold }}
            >
              EXPLORE
            </h4>
            <ul className="flex flex-col gap-2 text-sm text-white/85">
              {exploreLinks.map((item) => (
                <li key={item.label}>
                  <button
                    type="button"
                    onClick={item.onClick}
                    className="hover:text-white hover:translate-x-0.5 hover:underline underline-offset-4 transition-all cursor-pointer text-left"
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Visit Our Parlour */}
          <div className="lg:col-span-3 flex flex-col gap-3">
            <h4
              className="text-xs font-semibold uppercase tracking-[0.16em]"
              style={{ color: accentGold }}
            >
              VISIT OUR PARLOUR
            </h4>
            <div className="flex flex-col gap-2.5 text-sm text-white/85">
              <p className="font-semibold text-white">
                {flagship?.name ?? STORE_LOCATION.name}
              </p>
              <p className="flex items-start gap-2 text-white/80 leading-relaxed text-[13px]">
                <MapPin className="w-4 h-4 shrink-0 mt-0.5" style={{ color: accentGold }} />
                <span>{flagship?.address ?? STORE_LOCATION.address}</span>
              </p>
              <div className="flex flex-col gap-1">
                <p className="flex items-center gap-2 font-mono text-xs text-white/80 tabular-nums">
                  <Clock className="w-4 h-4 shrink-0" style={{ color: accentGold }} />
                  <span>{flagship?.hours ?? STORE_LOCATION.hours}</span>
                </p>
                <div className="flex items-center gap-2 pl-6 text-[11px] font-medium">
                  <span
                    className={`inline-block w-2 h-2 rounded-full ${
                      flagshipStatus.isOpen
                        ? 'bg-emerald-400'
                        : flagshipStatus.state === 'closed'
                          ? 'bg-rose-400'
                          : 'bg-amber-400'
                    }`}
                  />
                  <span
                    className={
                      flagshipStatus.isOpen
                        ? 'text-emerald-300'
                        : flagshipStatus.state === 'closed'
                          ? 'text-rose-200'
                          : 'text-amber-200'
                    }
                  >
                    {flagshipStatus.statusText}
                    {flagshipStatus.nextChangeText ? ` · ${flagshipStatus.nextChangeText}` : ''}
                  </span>
                </div>
              </div>
              <p className="flex items-center gap-2 font-mono text-xs text-white tabular-nums">
                <Phone className="w-4 h-4 shrink-0" style={{ color: accentGold }} />
                <a
                  href={`tel:${(flagship?.phone ?? STORE_LOCATION.phone).replace(/\s+/g, '')}`}
                  className="hover:underline"
                >
                  {flagship?.phone ?? STORE_LOCATION.phone}
                </a>
              </p>
              <a
                href={directionsHref}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold hover:underline underline-offset-2 pt-0.5 inline-flex items-center gap-1"
                style={{ color: accentGold }}
              >
                <span>Open Directions in Google Maps →</span>
              </a>
            </div>
          </div>

          {/* Column 4: Connect With Us */}
          <div className="lg:col-span-3 flex flex-col gap-3">
            <h4
              className="text-xs font-semibold uppercase tracking-[0.16em]"
              style={{ color: accentGold }}
            >
              CONNECT WITH US
            </h4>

            <div className="flex flex-wrap items-center gap-2">
              {instagramUrl && (
                <a
                  href={instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/18 border border-white/12 text-xs font-semibold text-white transition-colors"
                >
                  <Instagram className="w-3.5 h-3.5 shrink-0" />
                  <span>Instagram</span>
                </a>
              )}
              {facebookUrl && (
                <a
                  href={facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/18 border border-white/12 text-xs font-semibold text-white transition-colors"
                >
                  <FacebookGlyph />
                  <span>Facebook</span>
                </a>
              )}
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/18 border border-white/12 text-xs font-semibold text-white transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>WhatsApp</span>
                </a>
              )}
              {youtubeUrl && (
                <a
                  href={youtubeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/18 border border-white/12 text-xs font-semibold text-white transition-colors"
                >
                  <Youtube className="w-3.5 h-3.5 shrink-0" />
                  <span>YouTube</span>
                </a>
              )}
              {googleBusinessUrl && (
                <a
                  href={googleBusinessUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/18 border border-white/12 text-xs font-semibold text-white transition-colors"
                >
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>Google Profile</span>
                </a>
              )}
              {customOtherChannels.map((ch) => {
                const href = normalizeSocialUrl(ch.url, ch.platform, ch.handle);
                if (!href) return null;
                return (
                  <a
                    key={ch.id}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/18 border border-white/12 text-xs font-semibold text-white transition-colors"
                  >
                    <Globe className="w-3.5 h-3.5 shrink-0" />
                    <span>{ch.platform}</span>
                  </a>
                );
              })}
            </div>

            {contactEmail && (
              <a
                href={`mailto:${contactEmail}`}
                className="inline-flex items-center gap-2 text-xs text-white/85 hover:text-white transition-colors pt-1"
              >
                <Mail className="w-4 h-4 shrink-0" style={{ color: accentGold }} />
                <span>{contactEmail}</span>
              </a>
            )}

            {serviceAreasText && (
              <p className="text-[11px] text-white/60 leading-relaxed pt-1">
                {serviceAreasText}
              </p>
            )}
          </div>
        </div>

        {/* ROW 3: Bottom Copyright & Freshness Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-white/65">
          <button
            type="button"
            onClick={onBrandCopyrightTap}
            className="text-left text-white/70 select-none bg-transparent border-0 p-0 cursor-default"
          >
            © {new Date().getFullYear()} One More Scoop · Handcrafted in Renukoot, Sonbhadra
          </button>
          {rightCopyrightNote && (
            <span className="text-white/65">{rightCopyrightNote}</span>
          )}
        </div>
      </div>
    </footer>
  );
}
