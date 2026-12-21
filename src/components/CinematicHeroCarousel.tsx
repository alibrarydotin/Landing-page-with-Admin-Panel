import React, { useEffect, useMemo, useRef, useState } from 'react';
import { HeroBannerSlide, HeroOverlayPreset, LandingThemeSettings } from '../types/oms';
import { formatScheduleStamp, getSlideScheduleStatus } from '../utils/imageUpload';
import { getHeroImageMotionClass } from '../utils/themeEffects';

export const HERO_OVERLAY_PRESETS: Array<{
  id: HeroOverlayPreset;
  label: string;
  description: string;
  swatch: string;
}> = [
  {
    id: 'chocolate-vignette',
    label: 'Warm Chocolate Vignette',
    description: 'Deep artisanal cocoa gradient with rich gold warmth',
    swatch: 'linear-gradient(135deg, #281003, #5C2E14)',
  },
  {
    id: 'berry-sunset',
    label: 'Berry Sunset Glow',
    description: 'Patisserie rose-crimson editorial tint with warm vignette',
    swatch: 'linear-gradient(135deg, #3A0E1E, #A5374F)',
  },
  {
    id: 'midnight-cinema',
    label: 'Midnight Cinema',
    description: 'High-contrast luxury dark film overlay for vibrant photos',
    swatch: 'linear-gradient(135deg, #0D1117, #2A211B)',
  },
  {
    id: 'champagne-glow',
    label: 'Soft Champagne Glass',
    description: 'Warm caramel editorial sheen keeping bright photography airy',
    swatch: 'linear-gradient(135deg, #4A2C16, #8C5C38)',
  },
];

export function buildOverlayGradient(
  preset: HeroOverlayPreset,
  opacityPercent: number,
  primaryColor: string,
  secondaryColor: string
): string {
  const alpha = Math.max(0.25, Math.min(0.92, opacityPercent / 100));
  const midAlpha = Math.max(0.18, alpha * 0.72);
  const edgeAlpha = Math.max(0.1, alpha * 0.36);

  switch (preset) {
    case 'berry-sunset':
      return `linear-gradient(110deg, rgba(46, 9, 23, ${alpha.toFixed(2)}) 0%, rgba(120, 28, 54, ${midAlpha.toFixed(2)}) 48%, rgba(28, 12, 18, ${edgeAlpha.toFixed(2)}) 100%)`;
    case 'midnight-cinema':
      return `linear-gradient(108deg, rgba(12, 11, 14, ${Math.min(0.94, alpha + 0.06).toFixed(2)}) 0%, rgba(24, 18, 15, ${midAlpha.toFixed(2)}) 52%, rgba(12, 11, 14, ${(edgeAlpha + 0.08).toFixed(2)}) 100%)`;
    case 'champagne-glow':
      return `linear-gradient(115deg, rgba(65, 29, 8, ${alpha.toFixed(2)}) 0%, rgba(114, 68, 34, ${(midAlpha * 0.85).toFixed(2)}) 50%, rgba(45, 22, 10, ${(edgeAlpha * 0.7).toFixed(2)}) 100%)`;
    case 'chocolate-vignette':
    default:
      return `linear-gradient(112deg, color-mix(in srgb, ${primaryColor} ${Math.round(alpha * 100)}%, transparent) 0%, color-mix(in srgb, ${primaryColor} ${Math.round(midAlpha * 100)}%, transparent) 46%, color-mix(in srgb, ${secondaryColor} ${Math.round(edgeAlpha * 100)}%, transparent) 100%)`;
  }
}

interface CinematicHeroCarouselProps {
  theme: LandingThemeSettings;
  headline: string;
  compact?: boolean;
  fullBleed?: boolean;
  borderRadius?: string;
  beforeHeadline?: React.ReactNode;
  children?: React.ReactNode;
}

export function CinematicHeroCarousel({
  theme,
  headline,
  compact = false,
  fullBleed = false,
  borderRadius = '24px',
  beforeHeadline,
  children,
}: CinematicHeroCarouselProps) {
  const [now, setNow] = useState<Date>(() => new Date());
  const [currentIdx, setCurrentIdx] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  // Live schedule ticker: checks every 5s so scheduled slides auto-switch on exact date & time
  useEffect(() => {
    const ticker = setInterval(() => setNow(new Date()), 5000);
    return () => clearInterval(ticker);
  }, []);

  const slides: HeroBannerSlide[] = theme.heroSlides ?? [];
  const liveSlides = useMemo(
    () => slides.filter((s) => getSlideScheduleStatus(s, now) === 'live'),
    [slides, now]
  );

  const scheduledUpcomingCount = useMemo(
    () => slides.filter((s) => getSlideScheduleStatus(s, now) === 'scheduled').length,
    [slides, now]
  );

  const safeIdx = liveSlides.length > 0 ? currentIdx % liveSlides.length : 0;
  const activeSlide = liveSlides[safeIdx] ?? null;

  const intervalMs = Math.max(3, Math.min(15, theme.heroAutoplaySeconds ?? 6)) * 1000;

  useEffect(() => {
    if (isPaused || liveSlides.length <= 1) return;
    const timer = setInterval(() => {
      setCurrentIdx((prev) => (prev + 1) % liveSlides.length);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [isPaused, liveSlides.length, intervalMs]);

  const overlayPreset: HeroOverlayPreset = theme.heroOverlayPreset ?? 'chocolate-vignette';
  const overlayOpacity = theme.heroOverlayOpacity ?? 68;
  const overlayGradient = buildOverlayGradient(
    overlayPreset,
    overlayOpacity,
    theme.primaryColor,
    theme.secondaryColor
  );

  const handlePrev = () => {
    if (liveSlides.length <= 1) return;
    setCurrentIdx((prev) => (prev - 1 + liveSlides.length) % liveSlides.length);
  };

  const handleNext = () => {
    if (liveSlides.length <= 1) return;
    setCurrentIdx((prev) => (prev + 1) % liveSlides.length);
  };

  const displayTitle = activeSlide?.title?.trim() || headline;
  const displaySubheadline = activeSlide?.subtitle?.trim() || theme.heroSubheadline;
  const displayBadge = activeSlide?.badgeText?.trim() || theme.heroTagline;

  return (
    <section
      className={`relative overflow-hidden text-white shadow-sm select-none flex flex-col ${
        compact
          ? 'min-h-[210px] p-4'
          : fullBleed
            ? 'w-full min-h-[470px] sm:min-h-[540px] lg:min-h-[590px]'
            : 'min-h-[340px] sm:min-h-[400px] p-6 sm:p-10'
      }`}
      style={{
        borderRadius,
        background: `linear-gradient(135deg, ${theme.primaryColor} 0%, ${theme.secondaryColor} 100%)`,
      }}
      onMouseEnter={() => {
        if (!compact) setIsPaused(true);
      }}
      onMouseLeave={() => {
        if (!compact) setIsPaused(false);
      }}
    >
      {/* Background Cinematic Crossfade + Ken Burns Layers */}
      {liveSlides.map((slide, idx) => {
        const isCurrent = idx === safeIdx;
        return (
          <div
            key={slide.id}
            aria-hidden={!isCurrent}
            className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${
              isCurrent ? 'opacity-100 z-0' : 'opacity-0 z-0 pointer-events-none'
            }`}
          >
            {slide.imageUrl ? (
              <img
                key={`${slide.id}-${isCurrent ? 'active' : 'idle'}`}
                src={slide.imageUrl}
                alt={slide.title || 'One More Scoop Hero Banner'}
                referrerPolicy="no-referrer"
                className={`w-full h-full object-cover ${getHeroImageMotionClass(theme, isCurrent)}`}
              />
            ) : null}
          </div>
        );
      })}

      {/* Professional Luxury Gradient + Radial Vignette Overlay */}
      <div
        className="absolute inset-0 z-[1] pointer-events-none transition-all duration-700"
        style={{ background: overlayGradient }}
      />
      <div
        className="absolute inset-0 z-[1] pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(26,17,11,0.52) 0%, rgba(26,17,11,0.24) 55%, rgba(26,17,11,0.06) 100%), linear-gradient(0deg, rgba(26,17,11,0.55) 0%, transparent 48%)',
        }}
      />

      {/* Foreground Editorial Content */}
      <div
        className={`relative z-10 flex-1 flex flex-col justify-between ${
          fullBleed ? 'w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12' : 'h-full'
        }`}
      >
        {/* Top Bar: Badge + Live Auto-Schedule Status */}
        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span
              className={`inline-flex items-center gap-1.5 backdrop-blur-md bg-white/15 border border-white/25 font-semibold tracking-wider uppercase max-w-full ${
                compact ? 'px-2 py-0.5 text-[9px]' : 'px-2.5 py-1 sm:px-3 text-[10px] sm:text-[11px]'
              }`}
              style={{ borderRadius: compact ? '6px' : '999px' }}
            >
              <span className={`material-symbols-outlined shrink-0 ${compact ? 'text-[12px]' : 'text-[13px] sm:text-[14px]'}`}>
                auto_awesome
              </span>
              <span className="truncate">{displayBadge}</span>
            </span>

            {activeSlide?.scheduleEnabled && (
              <span
                className={`inline-flex items-center gap-1 backdrop-blur-md bg-emerald-500/25 border border-emerald-200/40 text-emerald-100 font-semibold whitespace-nowrap ${
                  compact ? 'px-1.5 py-0.5 text-[9px]' : 'px-2.5 py-1 text-[10px]'
                }`}
                style={{ borderRadius: '999px' }}
                title={`Scheduled window: ${formatScheduleStamp(activeSlide.scheduleStart)} → ${formatScheduleStamp(activeSlide.scheduleEnd)}`}
              >
                <span className="material-symbols-outlined text-[12px] shrink-0">schedule</span>
                Scheduled Live
              </span>
            )}
          </div>

          {liveSlides.length > 0 && (
            <div className="flex items-center gap-1.5 shrink-0">
              {scheduledUpcomingCount > 0 && compact && (
                <span className="px-2 py-0.5 rounded-full bg-amber-500/25 border border-amber-200/40 text-amber-100 text-[9px] font-semibold">
                  +{scheduledUpcomingCount} Scheduled
                </span>
              )}
              <span
                className={`font-mono backdrop-blur-md bg-black/30 border border-white/20 text-white/90 whitespace-nowrap ${
                  compact ? 'px-1.5 py-0.5 text-[9px]' : 'px-2.5 py-1 text-[10.5px] sm:text-[11px]'
                }`}
                style={{ borderRadius: '999px' }}
              >
                {String(safeIdx + 1).padStart(2, '0')} / {String(liveSlides.length).padStart(2, '0')}
              </span>
            </div>
          )}
        </div>

        {/* Center Headline & Subheadline */}
        <div className={compact ? 'my-3 max-w-full' : 'my-5 sm:my-8 w-full max-w-2xl min-w-0'}>
          {beforeHeadline && <div className="mb-3.5 sm:mb-4 max-w-full">{beforeHeadline}</div>}
          <h1
            className="font-bold leading-[1.12] text-white drop-shadow-sm transition-all duration-500 break-words"
            style={{
              fontFamily: `"${theme.displayFont}", Georgia, serif`,
              fontSize: compact ? '17px' : 'clamp(1.75rem, 6.2vw, 3.5rem)',
            }}
          >
            {displayTitle}
          </h1>
          <p
            className={`drop-shadow-sm ${
              compact ? 'text-white/90 text-[11px] mt-1.5 line-clamp-2' : 'text-[#FFE6D8] text-sm sm:text-base mt-3 max-w-lg'
            }`}
            style={{ fontFamily: `"${theme.bodyFont}", Raleway, sans-serif` }}
          >
            {displaySubheadline}
          </p>

          {children && <div className={compact ? 'mt-3' : 'mt-5 sm:mt-6'}>{children}</div>}
        </div>

        {/* Bottom Controls: Progress Bars + Prev/Next + Play/Pause */}
        {liveSlides.length > 1 && (
          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-1.5 flex-1 max-w-[240px]">
              {liveSlides.map((s, idx) => {
                const isCurrent = idx === safeIdx;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    aria-label={`View slide ${idx + 1}: ${s.title}`}
                    className={`h-1.5 rounded-full transition-all duration-500 cursor-pointer ${
                      isCurrent ? 'bg-white flex-[2.2]' : 'bg-white/35 hover:bg-white/60 flex-1'
                    }`}
                  />
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsPaused((p) => !p)}
                title={isPaused ? 'Resume cinematic slideshow' : 'Pause slideshow'}
                className={`backdrop-blur-md bg-black/30 hover:bg-black/50 border border-white/25 text-white flex items-center justify-center rounded-full transition-colors ${
                  compact ? 'w-6 h-6' : 'w-8 h-8'
                }`}
              >
                <span className={`material-symbols-outlined ${compact ? 'text-[14px]' : 'text-[16px]'}`}>
                  {isPaused ? 'play_arrow' : 'pause'}
                </span>
              </button>
              <button
                type="button"
                onClick={handlePrev}
                title="Previous slide"
                className={`backdrop-blur-md bg-black/30 hover:bg-black/50 border border-white/25 text-white flex items-center justify-center rounded-full transition-colors ${
                  compact ? 'w-6 h-6' : 'w-8 h-8'
                }`}
              >
                <span className={`material-symbols-outlined ${compact ? 'text-[14px]' : 'text-[18px]'}`}>
                  chevron_left
                </span>
              </button>
              <button
                type="button"
                onClick={handleNext}
                title="Next slide"
                className={`backdrop-blur-md bg-black/30 hover:bg-black/50 border border-white/25 text-white flex items-center justify-center rounded-full transition-colors ${
                  compact ? 'w-6 h-6' : 'w-8 h-8'
                }`}
              >
                <span className={`material-symbols-outlined ${compact ? 'text-[14px]' : 'text-[18px]'}`}>
                  chevron_right
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

interface SlowMoVideoPlayerProps {
  src: string;
  poster?: string;
  playbackRate?: number;
  className?: string;
  compact?: boolean;
}

export function SlowMoVideoPlayer({
  src,
  poster,
  playbackRate = 0.65,
  className = 'h-48 w-full',
  compact = false,
}: SlowMoVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [rate, setRate] = useState<number>(playbackRate);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    setRate(playbackRate);
  }, [playbackRate]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = rate;
    }
  }, [rate, src]);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      setPaused(false);
    } else {
      v.pause();
      setPaused(true);
    }
  };

  const cycleRate = () => {
    const speeds = [0.5, 0.65, 0.75, 1.0];
    const next = speeds[(speeds.indexOf(rate) + 1) % speeds.length];
    setRate(next);
  };

  const cleanSrc = src?.trim() || '';
  if (!cleanSrc) return null;

  return (
    <div className={`relative overflow-hidden bg-black ${className}`}>
      <video
        ref={videoRef}
        src={cleanSrc}
        poster={poster?.trim() || undefined}
        autoPlay
        muted
        loop
        playsInline
        onLoadedMetadata={() => {
          if (videoRef.current) {
            videoRef.current.playbackRate = rate;
          }
        }}
        className="w-full h-full object-cover"
      />
      {/* Subtle cinematic vignette overlay */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(20,10,5,0.22) 0%, transparent 40%, rgba(20,10,5,0.68) 100%)',
        }}
      />
      {/* Slow-motion badge + quick controls */}
      <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 z-10">
        <span
          className={`inline-flex items-center gap-1 rounded-full backdrop-blur-md bg-black/55 border border-white/25 text-white font-semibold ${
            compact ? 'px-2 py-0.5 text-[9px]' : 'px-2.5 py-0.5 text-[10px]'
          }`}
        >
          <span className="material-symbols-outlined text-[13px] text-amber-300">slow_motion_video</span>
          {rate < 1 ? `Slow-Mo ${rate}×` : 'Reel 1.0×'}
        </span>
      </div>

      <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5 z-10">
        <button
          type="button"
          onClick={cycleRate}
          title="Change slow-motion playback speed"
          className="px-2 py-0.5 rounded-full backdrop-blur-md bg-black/55 hover:bg-black/75 border border-white/25 text-white text-[10px] font-mono font-semibold transition-colors"
        >
          {rate}×
        </button>
        <button
          type="button"
          onClick={togglePlay}
          title={paused ? 'Play clip' : 'Pause clip'}
          className="w-7 h-7 rounded-full backdrop-blur-md bg-black/55 hover:bg-black/75 border border-white/25 text-white flex items-center justify-center transition-colors"
        >
          <span className="material-symbols-outlined text-[15px]">
            {paused ? 'play_arrow' : 'pause'}
          </span>
        </button>
      </div>
    </div>
  );
}
