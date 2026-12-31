import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, ImagePlus, Layers } from 'lucide-react';
import { PageIconDisplay } from '../PageIconDisplay';
import { resolveVersionedImageUrl } from '../../utils/smartCloudDedupe';

export interface CollectionHeroBannerProps {
  pageKey?: string;
  updatedAtKey?: string | number;
  title: string;
  subtitle?: string;
  categoryLabel: string;
  icon: string;
  iconSizePx?: number;
  bannerImageUrl?: string;
  additionalBannerUrls?: string[];
  bannerHeight?: 'compact' | 'standard' | 'tall';
  bannerOverlayOpacity?: number;
  primaryColor: string;
  displayFont: string;
  bodyFont?: string;
  titleClassName?: string;
  subtitleClassName?: string;
  categoryCount?: number;
  serviceCount?: number;
  onChangeBannerClick?: () => void;
  className?: string;
}

export const CollectionHeroBanner: React.FC<CollectionHeroBannerProps> = ({
  pageKey,
  updatedAtKey,
  title,
  subtitle,
  categoryLabel,
  icon,
  iconSizePx = 15,
  bannerImageUrl,
  additionalBannerUrls,
  bannerHeight = 'standard',
  bannerOverlayOpacity,
  primaryColor,
  displayFont,
  bodyFont = 'Inter',
  titleClassName = 'text-3xl md:text-4xl',
  subtitleClassName = 'text-sm md:text-base',
  categoryCount,
  serviceCount,
  onChangeBannerClick,
  className = '',
}) => {
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);

  const slides = useMemo(() => {
    const extras = Array.isArray(additionalBannerUrls) ? additionalBannerUrls : [];
    const raw = [bannerImageUrl || '', ...extras]
      .map((u) => (u || '').trim())
      .filter(Boolean);
    return Array.from(new Set(raw));
  }, [bannerImageUrl, additionalBannerUrls]);

  useEffect(() => {
    setActiveSlideIdx(0);
  }, [pageKey, slides.length]);

  useEffect(() => {
    if (slides.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveSlideIdx((prev) => (prev + 1) % slides.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [slides.length]);

  const heightClass =
    bannerHeight === 'compact'
      ? 'min-h-[210px] md:min-h-[190px] pt-14 pb-6 md:py-8'
      : bannerHeight === 'tall'
        ? 'min-h-[280px] md:min-h-[340px] pt-16 pb-8 md:py-14'
        : 'min-h-[240px] md:min-h-[250px] pt-14 pb-7 md:py-11';

  const rawPct = Number.isFinite(Number(bannerOverlayOpacity))
    ? Number(bannerOverlayOpacity)
    : 42;
  const factor = Math.max(0.1, Math.min(0.9, rawPct / 100));

  const countLabelParts: string[] = [];
  if (typeof categoryCount === 'number' && categoryCount > 0) {
    countLabelParts.push(`${categoryCount} ${categoryCount === 1 ? 'Category' : 'Categories'}`);
  }
  if (typeof serviceCount === 'number' && serviceCount > 0) {
    countLabelParts.push(`${serviceCount} ${serviceCount === 1 ? 'Service' : 'Services'}`);
  }
  const countBadgeText = countLabelParts.join(' · ');

  return (
    <div
      className={`mx-0 mt-0 md:mx-6 md:mt-4 relative rounded-none rounded-b-2xl md:rounded-2xl overflow-hidden border-0 border-b border-b-[#D8B26E]/45 md:border md:border-[#D8B26E]/40 md:border-b-[#D8B26E]/50 shadow-md md:shadow-lg group px-4 sm:px-6 md:px-9 flex items-end ${heightClass} ${className}`}
    >
      {/* Ken Burns slow-motion slideshow layers */}
      {slides.length > 0 ? (
        slides.map((slideUrl, sIdx) => {
          const isCurrent = sIdx === activeSlideIdx % slides.length;
          const versionedSrc = resolveVersionedImageUrl(slideUrl, updatedAtKey);
          return (
            <img
              key={`${versionedSrc}-${sIdx}`}
              src={versionedSrc}
              alt={title}
              className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ease-in-out animate-[kenBurns_18s_ease-in-out_infinite_alternate] motion-reduce:animate-none will-change-transform ${
                isCurrent ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            />
          );
        })
      ) : (
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(135deg, ${primaryColor} 0%, #160A07 100%)`,
          }}
        />
      )}

      {/* Multi-layered directional espresso-velvet vignette directly driven by overlay slider */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `linear-gradient(90deg, rgba(22,10,7,${Math.min(0.92, factor * 1.18).toFixed(2)}) 0%, rgba(22,10,7,${(factor * 0.56).toFixed(2)}) 52%, rgba(22,10,7,${(factor * 0.14).toFixed(2)}) 100%)`,
        }}
        aria-hidden="true"
      />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `linear-gradient(0deg, rgba(22,10,7,${Math.min(0.88, Math.max(0.55, factor * 0.85)).toFixed(2)}) 0%, rgba(22,10,7,0.18) 58%, rgba(22,10,7,${(factor * 0.2).toFixed(2)}) 100%)`,
        }}
        aria-hidden="true"
      />

      {/* Soft champagne-gold ambient radial glow behind text */}
      <div
        className="absolute -left-16 -bottom-12 w-80 h-56 rounded-full bg-[#D8B26E]/15 blur-2xl pointer-events-none"
        aria-hidden="true"
      />

      {/* Delicate light-sweep shimmer */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
        <div className="oms-banner-shimmer motion-reduce:hidden absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-[#F3D79B]/18 to-transparent" />
      </div>

      {/* Delicate hairline bottom gold accent */}
      <div
        className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#D8B26E]/65 to-transparent pointer-events-none"
        aria-hidden="true"
      />

      {/* Single sleek frosted Admin Banner Action */}
      {onChangeBannerClick && (
        <button
          type="button"
          onClick={onChangeBannerClick}
          className="absolute top-3 right-3 md:top-3.5 md:right-4 z-20 inline-flex items-center gap-1.5 bg-black/55 hover:bg-black/72 backdrop-blur-md border border-[#D8B26E]/55 text-[#FAF3E8] px-3 min-h-[38px] md:min-h-0 md:px-3.5 md:py-1.5 rounded-xl text-xs font-semibold shadow-md transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F3D79B]"
        >
          <ImagePlus className="w-3.5 h-3.5 text-[#F3D79B] shrink-0" />
          <span className="hidden sm:inline">Change Banner Image</span>
          <span className="sm:hidden">Edit Banner</span>
        </button>
      )}

      {/* Multi-slide hover controls & champagne-gold dots */}
      {slides.length > 1 && (
        <>
          <button
            type="button"
            onClick={() =>
              setActiveSlideIdx((prev) => (prev - 1 + slides.length) % slides.length)
            }
            aria-label="Previous banner slide"
            className="hidden md:flex absolute left-3 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-black/40 hover:bg-black/65 backdrop-blur-xs border border-[#D8B26E]/45 text-[#FAF3E8] items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setActiveSlideIdx((prev) => (prev + 1) % slides.length)}
            aria-label="Next banner slide"
            className="hidden md:flex absolute right-3 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-black/40 hover:bg-black/65 backdrop-blur-xs border border-[#D8B26E]/45 text-[#FAF3E8] items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <div className="absolute bottom-3 right-4 md:bottom-3.5 md:right-5 z-20 flex items-center gap-1.5">
            {slides.map((_, dotIdx) => {
              const active = dotIdx === activeSlideIdx % slides.length;
              return (
                <button
                  key={dotIdx}
                  type="button"
                  onClick={() => setActiveSlideIdx(dotIdx)}
                  aria-label={`Show banner ${dotIdx + 1}`}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    active
                      ? 'w-6 bg-[#F3D79B] shadow'
                      : 'w-1.5 bg-white/50 hover:bg-white/80'
                  }`}
                />
              );
            })}
          </div>
        </>
      )}

      {/* Hero copy & badges */}
      <div className="relative z-10 max-w-3xl text-white w-full pr-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 mb-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 md:py-1 rounded-full bg-black/40 backdrop-blur-xs border border-[#D8B26E]/35 text-[10.5px] font-semibold uppercase tracking-[0.12em] md:tracking-[0.16em] text-[#F3D79B] drop-shadow-xs">
            <PageIconDisplay icon={icon} sizePx={Math.min(16, iconSizePx || 14)} />
            <span className="truncate max-w-[190px] sm:max-w-none">{categoryLabel}</span>
          </div>
          {countBadgeText && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 md:py-1 rounded-full bg-black/35 backdrop-blur-xs border border-white/20 text-[11px] md:text-[10.5px] font-medium tracking-wide text-[#FAF3E8]/95 tabular-nums">
              <Layers className="w-3 h-3 text-[#F3D79B] shrink-0" aria-hidden="true" />
              <span>{countBadgeText}</span>
            </div>
          )}
        </div>
        <h1
          className={`${titleClassName} text-[26px] sm:text-3xl md:text-4xl font-bold tracking-tight text-white leading-[1.15] text-balance drop-shadow-[0_2px_10px_rgba(0,0,0,0.6)]`}
          style={{ fontFamily: `"${displayFont}", serif` }}
        >
          {title}
        </h1>
        {subtitle && (
          <p
            className={`${subtitleClassName} text-[13.5px] sm:text-sm md:text-base text-[#FAF3E8]/92 mt-2 max-w-2xl leading-relaxed line-clamp-3 md:line-clamp-none drop-shadow-[0_1px_4px_rgba(0,0,0,0.55)]`}
            style={{ fontFamily: `"${bodyFont}", sans-serif` }}
          >
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
};
