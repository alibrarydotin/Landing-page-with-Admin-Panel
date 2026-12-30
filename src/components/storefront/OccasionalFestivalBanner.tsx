import { useEffect, useState } from 'react';
import { ArrowRight, Check, Copy, Sparkles, Tag, X } from 'lucide-react';
import { OccasionalFestivalBannerConfig } from '../../types/oms';
import { StorefrontRoute } from '../../types/storefront';
import {
  FestivalPresetDefinition,
  getFestivalPreset,
  isOccasionalBannerLive,
} from '../../utils/festivalPresets';

export interface ActiveOfferSnippet {
  title: string;
  subtitle: string;
  promoCode: string;
  route: StorefrontRoute;
}

const DEFAULT_ACTIVE_OFFER: ActiveOfferSnippet = {
  title: 'Flat ₹100 Off First App Order',
  subtitle: 'Fresh artisanal gelato, cakes & café treats delivered in Renukoot',
  promoCode: 'SCOOP100',
  route: 'menu',
};

function FestivalMotifOverlay({ kind, accent }: { kind: FestivalPresetDefinition['animationKind']; accent: string }) {
  if (kind === 'diya') {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <svg viewBox="0 0 120 70" className="w-full h-full opacity-90">
          <circle cx="96" cy="18" r="16" fill={accent} fillOpacity="0.16" className="oms-festive-sparkle" />
          <path
            d="M96 10c3 4 4 6.5 4 8.5a4 4 0 1 1-8 0c0-2 1-4.5 4-8.5Z"
            fill="#FFD166"
            className="oms-wx-float"
          />
          <path d="M86 24q10 8 20 0-3 9-10 9t-10-9Z" fill="#C9742E" />
          <circle cx="24" cy="14" r="1.8" fill={accent} className="oms-festive-sparkle" />
          <circle cx="62" cy="10" r="1.4" fill="#FFF3C4" className="oms-festive-sparkle" style={{ animationDelay: '0.8s' }} />
        </svg>
      </div>
    );
  }
  if (kind === 'snow') {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <span className="oms-snow-fall absolute top-0 left-[18%] w-1.5 h-1.5 rounded-full bg-white/80" />
        <span className="oms-snow-fall absolute top-0 left-[52%] w-1 h-1 rounded-full bg-white/70" style={{ animationDelay: '1s' }} />
        <span className="oms-snow-fall absolute top-0 left-[82%] w-1.5 h-1.5 rounded-full bg-[#F5DCA0]/85" style={{ animationDelay: '1.8s' }} />
      </div>
    );
  }
  if (kind === 'peacock') {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-8 -right-6 w-28 h-28 rounded-full bg-[#2AB3AD]/25 blur-2xl" />
        <svg viewBox="0 0 64 64" className="absolute -right-1 top-1 w-14 h-14 opacity-70">
          <ellipse cx="34" cy="30" rx="14" ry="20" fill="#1F9D96" fillOpacity="0.45" transform="rotate(-18 34 30)" />
          <ellipse cx="35" cy="27" rx="8" ry="11" fill="#F2CC7A" fillOpacity="0.65" transform="rotate(-18 35 27)" />
          <circle cx="35" cy="25" r="4" fill="#0F2A56" className="oms-festive-sparkle" />
        </svg>
      </div>
    );
  }
  if (kind === 'crescent') {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <svg viewBox="0 0 64 64" className="absolute right-2 top-1 w-12 h-12 opacity-85 oms-wx-float">
          <path d="M38 42A13 13 0 0 1 24 21a12.8 12.8 0 1 0 17.8 18 13 13 0 0 1-3.8 3Z" fill={accent} />
          <circle cx="44" cy="18" r="2.2" fill="#FFF2CC" className="oms-festive-sparkle" />
        </svg>
      </div>
    );
  }
  if (kind === 'hearts') {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <span className="oms-wx-float absolute right-4 top-2 text-[#FFD0DF]/45 text-lg select-none">♥</span>
        <span className="oms-festive-sparkle absolute right-12 bottom-2 text-[#FBCFE8]/40 text-sm select-none">♥</span>
      </div>
    );
  }
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <svg viewBox="0 0 100 60" className="absolute right-0 top-0 w-24 h-16 opacity-90">
        <path d="M78 6l2 6 6 2-6 2-2 6-2-6-6-2 6-2 2-6Z" fill={accent} className="oms-festive-sparkle" />
        <path
          d="M54 14l1.4 3.5 3.6 1.4-3.6 1.4L54 24l-1.4-3.7-3.6-1.4 3.6-1.4L54 14Z"
          fill="#FFFFFF"
          fillOpacity="0.8"
          className="oms-festive-sparkle"
          style={{ animationDelay: '0.9s' }}
        />
        <circle cx="88" cy="34" r="1.8" fill={accent} className="oms-festive-sparkle" style={{ animationDelay: '1.4s' }} />
      </svg>
    </div>
  );
}

interface OccasionalFestivalBannerProps {
  banner?: OccasionalFestivalBannerConfig | null;
  activeOffer?: ActiveOfferSnippet;
  variant: 'drawer' | 'ribbon' | 'preview';
  onNavigate: (route: StorefrontRoute) => void;
  onCopied?: (code: string) => void;
}

export function OccasionalFestivalBanner({
  banner,
  activeOffer = DEFAULT_ACTIVE_OFFER,
  variant,
  onNavigate,
  onCopied,
}: OccasionalFestivalBannerProps) {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [drawerSlide, setDrawerSlide] = useState<0 | 1>(0);
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  const liveBanner = isOccasionalBannerLive(banner) ? banner : null;
  const isPreview = variant === 'preview';
  const effectiveBanner = isPreview && banner ? banner : liveBanner;

  useEffect(() => {
    setDrawerSlide(0);
  }, [effectiveBanner?.themeId, effectiveBanner?.enabled]);

  const handleCopy = async (code: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    try {
      await navigator.clipboard.writeText(clean);
    } catch {
      // Fallback silent if clipboard blocked
    }
    setCopiedCode(clean);
    onCopied?.(clean);
    window.setTimeout(() => setCopiedCode((prev) => (prev === clean ? null : prev)), 2200);
  };

  // Dismissible top ribbon for HomeView (only when Admin enabled a live festival banner)
  if (variant === 'ribbon') {
    if (!liveBanner) return null;
    const key = `${liveBanner.themeId}:${liveBanner.title}:${liveBanner.promoCode || ''}`;
    if (dismissedKey === key) return null;
    const preset = getFestivalPreset(liveBanner.themeId);
    return (
      <div
        className="w-full relative overflow-hidden border-b px-3 sm:px-6 py-2.5 text-[#FFF9F0]"
        style={{ background: preset.bgGradient, borderColor: preset.borderColor }}
      >
        <FestivalMotifOverlay kind={preset.animationKind} accent={preset.accentColor} />
        <div className="relative z-10 max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider shrink-0"
              style={{ backgroundColor: preset.badgeBg, color: preset.badgeText }}
            >
              <Sparkles className="w-3 h-3 shrink-0" />
              <span>{preset.eyebrow}</span>
            </span>
            <span className="font-serif font-bold text-sm text-[#FFF9F0]">
              {liveBanner.title}
            </span>
            {liveBanner.subtitle && (
              <span className="text-xs text-[#FAF3E8]/85 hidden sm:inline">
                — {liveBanner.subtitle}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {liveBanner.promoCode && (
              <button
                type="button"
                onClick={() => void handleCopy(liveBanner.promoCode!)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/12 hover:bg-white/22 border border-[#F3D79B]/55 font-mono text-[11px] font-bold text-[#FFF3CC] cursor-pointer transition-colors"
              >
                {copiedCode === liveBanner.promoCode.toUpperCase() ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-300" />
                    <span>COPIED</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>{liveBanner.promoCode.toUpperCase()}</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate(liveBanner.targetRoute || 'menu')}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#F3D79B] hover:bg-[#FCE6B8] text-[#260D12] text-[11px] font-bold cursor-pointer transition-colors"
            >
              <span>{liveBanner.ctaLabel || 'Order Specials'}</span>
              <ArrowRight className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => setDismissedKey(key)}
              aria-label="Dismiss festival banner"
              className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 text-white/85 flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Compact Drawer / Preview Showcase Card
  const showFestival = Boolean(effectiveBanner && (drawerSlide === 0 || isPreview));
  const preset = getFestivalPreset(effectiveBanner?.themeId);

  if (showFestival && effectiveBanner) {
    const codeUpper = effectiveBanner.promoCode?.trim().toUpperCase() || '';
    return (
      <div className="mt-2.5 space-y-1.5">
        <div
          className="w-full rounded-2xl p-3 relative overflow-hidden border shadow-md text-[#FFF9F0]"
          style={{
            background: preset.bgGradient,
            borderColor: preset.borderColor,
            boxShadow: `0 8px 24px -10px ${preset.glowColor}`,
          }}
        >
          <FestivalMotifOverlay kind={preset.animationKind} accent={preset.accentColor} />
          <div className="relative z-10 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider"
                style={{ backgroundColor: preset.badgeBg, color: preset.badgeText }}
              >
                <Sparkles className="w-3 h-3 shrink-0" />
                <span>{preset.eyebrow}</span>
              </span>
              {!isPreview && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label="Show festival banner"
                    onClick={() => setDrawerSlide(0)}
                    className="w-4 h-1.5 rounded-full bg-[#F3D79B] cursor-pointer"
                  />
                  <button
                    type="button"
                    aria-label="Show active store offer"
                    onClick={() => setDrawerSlide(1)}
                    className="w-1.5 h-1.5 rounded-full bg-white/35 hover:bg-white/60 cursor-pointer"
                  />
                </div>
              )}
            </div>
            <p className="font-serif text-[15px] font-bold text-[#FFF9F0] leading-tight">
              {effectiveBanner.title}
            </p>
            {effectiveBanner.subtitle && (
              <p className="text-[11.5px] text-[#FAF3E8]/85 leading-snug whitespace-normal">
                {effectiveBanner.subtitle}
              </p>
            )}
            <div className="pt-1 flex flex-wrap items-center gap-2">
              {codeUpper && (
                <button
                  type="button"
                  onClick={() => void handleCopy(codeUpper)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/12 hover:bg-white/22 border border-[#F3D79B]/55 font-mono text-[11px] font-bold text-[#FFF3CC] cursor-pointer transition-colors"
                >
                  {copiedCode === codeUpper ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-300" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>{codeUpper}</span>
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate(effectiveBanner.targetRoute || 'menu')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F3D79B] hover:bg-[#FCE6B8] text-[#260D12] text-[11px] font-bold cursor-pointer transition-colors ml-auto"
              >
                <span>{effectiveBanner.ctaLabel || 'Order Festive Specials'}</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Active Storefront Offer Strip (when no festival banner is active, or toggled to slide 2)
  const offerCodeUpper = activeOffer.promoCode.trim().toUpperCase();
  return (
    <div className="mt-2.5 w-full rounded-2xl p-3 relative overflow-hidden border border-[#D8B26E]/45 bg-gradient-to-r from-[#311319] via-[#451A22] to-[#2B1015] shadow-md text-[#FFF9F0]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-6 -top-6 w-20 h-20 rounded-full bg-[#D8B26E]/18 blur-xl"
      />
      <div className="relative z-10 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#F3D79B]">
            <Tag className="w-3 h-3 shrink-0" />
            <span>Active Offer</span>
          </span>
          {effectiveBanner && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                aria-label="Show festival banner"
                onClick={() => setDrawerSlide(0)}
                className="w-1.5 h-1.5 rounded-full bg-white/35 hover:bg-white/60 cursor-pointer"
              />
              <button
                type="button"
                aria-label="Show active store offer"
                onClick={() => setDrawerSlide(1)}
                className="w-4 h-1.5 rounded-full bg-[#F3D79B] cursor-pointer"
              />
            </div>
          )}
        </div>
        <p className="text-xs font-bold text-[#FFF9F0] leading-snug">{activeOffer.title}</p>
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => void handleCopy(offerCodeUpper)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/12 hover:bg-white/22 border border-[#F3D79B]/50 font-mono text-[11px] font-bold text-[#FFF3CC] cursor-pointer transition-colors"
          >
            {copiedCode === offerCodeUpper ? (
              <>
                <Check className="w-3 h-3 text-emerald-300" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                <span>Code: {offerCodeUpper}</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => onNavigate(activeOffer.route)}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#F3D79B] hover:text-[#FFF3CC] cursor-pointer"
          >
            <span>Order Now</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>
    </div>
  );
}
