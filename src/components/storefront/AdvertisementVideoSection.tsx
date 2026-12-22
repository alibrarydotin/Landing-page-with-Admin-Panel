import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Film,
  Maximize2,
  Pause,
  Play,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AdvertisementVideoItem, StoreSettings } from '../../types/oms';
import { StorefrontRoute } from '../../types/storefront';

interface AdvertisementVideoSectionProps {
  ads: AdvertisementVideoItem[];
  settings: StoreSettings;
  variant?: 'dark' | 'warm';
  onNavigate?: (route: StorefrontRoute) => void;
}

const KNOWN_INTERNAL_ROUTES: ReadonlySet<StorefrontRoute> = new Set([
  'home',
  'menu',
  'cake-studio',
  'gifts-decor',
  'top-picks',
  'catering',
  'food-exhibition',
  'events',
  'offers',
  'reviews',
  'about',
  'contact',
  'tracking',
  'certifications',
  'catalogue-hub',
]);

function resolveSafeCta(
  rawHref?: string
): { kind: 'external'; url: string } | { kind: 'internal'; route: StorefrontRoute } | null {
  const trimmed = (rawHref ?? '').trim();
  if (!trimmed) return null;

  const normalizedSlug = trimmed.replace(/^\/+/, '').toLowerCase() as StorefrontRoute;
  if (KNOWN_INTERNAL_ROUTES.has(normalizedSlug)) {
    return { kind: 'internal', route: normalizedSlug };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return { kind: 'external', url: parsed.toString() };
    }
    return null;
  } catch {
    return null;
  }
}

export function AdvertisementVideoSection({
  ads,
  settings,
  variant = 'dark',
  onNavigate,
}: AdvertisementVideoSectionProps) {
  const publishedAds = useMemo(
    () => ads.filter((a) => a.published && Boolean(a.videoUrl?.trim())),
    [ads]
  );

  const [activeIdx, setActiveIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stripRef = useRef<HTMLDivElement | null>(null);
  const thumbRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const errorFallbackTimerRef = useRef<number | null>(null);

  const safeIdx = publishedAds.length > 0 ? activeIdx % publishedAds.length : 0;
  const activeAd = publishedAds[safeIdx];

  const advanceAd = useCallback(() => {
    if (publishedAds.length <= 1) return;
    setActiveIdx((prev) => (prev + 1) % publishedAds.length);
  }, [publishedAds.length]);

  const prevAd = useCallback(() => {
    if (publishedAds.length <= 1) return;
    setActiveIdx((prev) => (prev - 1 + publishedAds.length) % publishedAds.length);
  }, [publishedAds.length]);

  useEffect(() => {
    return () => {
      if (errorFallbackTimerRef.current !== null) {
        window.clearTimeout(errorFallbackTimerRef.current);
        errorFallbackTimerRef.current = null;
      }
    };
  }, [safeIdx]);

  // Synchronize normal 1.0x playback, mute state & pause state whenever slide or toggle changes
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !activeAd) return;
    vid.playbackRate = 1.0;
    vid.muted = isMuted;
    if (!isPlaying || lightboxOpen) {
      vid.pause();
      return;
    }
    const playPromise = vid.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Fallback: browsers may require muted autoplay if unmuted before gesture
        if (!vid.muted) {
          vid.muted = true;
          setIsMuted(true);
          vid.play().catch(() => {});
        }
      });
    }
  }, [activeAd?.id, activeAd?.videoUrl, isPlaying, isMuted, lightboxOpen]);

  // Smoothly scroll the bottom ad reel strip to keep active card centered
  useEffect(() => {
    const strip = stripRef.current;
    const thumb = thumbRefs.current[safeIdx];
    if (!strip || !thumb) return;
    const targetLeft = thumb.offsetLeft - strip.clientWidth / 2 + thumb.clientWidth / 2;
    strip.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
  }, [safeIdx, publishedAds.length]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
      else if (e.key === 'ArrowRight' && publishedAds.length > 1) advanceAd();
      else if (e.key === 'ArrowLeft' && publishedAds.length > 1) prevAd();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen, publishedAds.length, advanceAd, prevAd]);

  if (!activeAd) return null;

  const isDark = variant === 'dark';
  const headingStyle = settings.theme.displayFont
    ? { fontFamily: `"${settings.theme.displayFont}", serif` }
    : undefined;
  const ctaTarget = resolveSafeCta(activeAd.ctaHref);

  const renderCta = (compact = false) => {
    const label = activeAd.ctaLabel?.trim() || 'Explore Offer';
    if (!ctaTarget) return null;

    const btnClass = compact
      ? 'inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#FEB693] text-[#3B1805] text-xs font-bold hover:brightness-105 transition cursor-pointer'
      : 'inline-flex items-center gap-2 px-6 py-3 rounded-full text-xs sm:text-sm font-bold transition-all hover:-translate-y-0.5 cursor-pointer shadow-sm';

    const btnStyle = compact
      ? undefined
      : isDark
        ? { backgroundColor: '#FEB693', color: '#3B1805' }
        : { backgroundColor: '#411902', color: '#FCE6B8' };

    if (ctaTarget.kind === 'external') {
      return (
        <a
          href={ctaTarget.url}
          target="_blank"
          rel="noopener noreferrer"
          className={btnClass}
          style={btnStyle}
        >
          <span>{label}</span>
          <ArrowUpRight className="w-4 h-4 shrink-0" />
        </a>
      );
    }

    return (
      <button
        type="button"
        onClick={() => {
          setLightboxOpen(false);
          onNavigate?.(ctaTarget.route);
        }}
        className={btnClass}
        style={btnStyle}
      >
        <span>{label}</span>
        <ArrowUpRight className="w-4 h-4 shrink-0" />
      </button>
    );
  };

  return (
    <section
      aria-label="Featured Video Advertisements"
      className={
        isDark
          ? 'relative overflow-hidden bg-[#15130F] text-white py-14 sm:py-18 border-y border-[#F2C978]/20'
          : 'relative overflow-hidden bg-[#F7EFE5] text-[#1D1B17] py-14 sm:py-18 border-b border-[#D7C2B9]/60'
      }
    >
      {/* Subtle architectural accents */}
      <div
        aria-hidden="true"
        className={
          isDark
            ? 'pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#F2C978]/70 to-transparent'
            : 'pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#A5374F]/45 to-transparent'
        }
      />
      {isDark && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 left-1/4 w-[420px] h-[420px] rounded-full bg-[#A5374F]/15 blur-3xl"
        />
      )}

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-7">
        {/* Section Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <p
              className={`inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] ${
                isDark ? 'text-[#FEB693]' : 'text-[#A5374F]'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              <span>Spotlight Films &amp; Featured Promotions</span>
            </p>
            <h2
              className="font-display text-2xl sm:text-4xl font-bold leading-tight"
              style={headingStyle}
            >
              Watch What&apos;s New at One More Scoop
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {publishedAds.length > 1 && (
              <span
                className={`font-mono text-xs tabular-nums mr-1 ${
                  isDark ? 'text-white/60' : 'text-[#6E5C53]'
                }`}
              >
                {String(safeIdx + 1).padStart(2, '0')} / {String(publishedAds.length).padStart(2, '0')}
              </span>
            )}
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              aria-label={isPlaying ? 'Pause advertisement video' : 'Play advertisement video'}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                isDark
                  ? 'bg-white/10 hover:bg-white/20 text-white border border-white/15'
                  : 'bg-white hover:bg-[#FFF8F0] text-[#1D1B17] border border-[#D7C2B9]'
              }`}
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                isDark
                  ? 'bg-white/10 hover:bg-white/20 text-white border border-white/15'
                  : 'bg-white hover:bg-[#FFF8F0] text-[#1D1B17] border border-[#D7C2B9]'
              }`}
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Full View</span>
            </button>
          </div>
        </div>

        {/* Split Cinema Stage: Video Left + Editorial Story Panel Right */}
        <div
          className={`grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden border shadow-[0_24px_60px_-32px_rgba(21,19,15,0.5)] ${
            isDark
              ? 'border-white/12 bg-[#1D1914]'
              : 'border-[#D7C2B9] bg-white'
          }`}
        >
          {/* Dedicated 16:9 Cinema Video Frame */}
          <div className="lg:col-span-8 relative bg-[#0B0907] aspect-[16/9] overflow-hidden">
            <video
              ref={videoRef}
              key={`${activeAd.id}-${activeAd.videoUrl}`}
              src={activeAd.videoUrl}
              poster={activeAd.posterUrl?.trim() || undefined}
              autoPlay
              muted={isMuted}
              loop={publishedAds.length <= 1}
              playsInline
              preload="auto"
              onEnded={() => {
                if (isPlaying && publishedAds.length > 1 && !lightboxOpen) {
                  advanceAd();
                }
              }}
              onError={() => {
                if (!isPlaying || publishedAds.length <= 1 || lightboxOpen) return;
                if (errorFallbackTimerRef.current !== null) {
                  window.clearTimeout(errorFallbackTimerRef.current);
                }
                errorFallbackTimerRef.current = window.setTimeout(advanceAd, 4000);
              }}
              onClick={() => setIsPlaying((p) => !p)}
              className="w-full h-full object-cover cursor-pointer"
            />

            {/* Top-left subtle ad badge */}
            {activeAd.badge?.trim() && (
              <span className="pointer-events-none absolute top-4 left-4 px-3 py-1 rounded-full bg-black/65 backdrop-blur-sm border border-white/20 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F2C978]">
                {activeAd.badge}
              </span>
            )}

            {/* Bottom-right audio & playback controls */}
            <div className="absolute bottom-4 right-4 flex items-center gap-2 z-10">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsMuted((m) => !m);
                }}
                aria-label={isMuted ? 'Unmute video' : 'Mute video'}
                className="w-10 h-10 rounded-full bg-black/65 hover:bg-black/85 backdrop-blur-sm border border-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxOpen(true);
                }}
                aria-label="Open full view"
                className="w-10 h-10 rounded-full bg-black/65 hover:bg-black/85 backdrop-blur-sm border border-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Right Editorial Details Column */}
          <div className="lg:col-span-4 p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-[11px] font-semibold uppercase tracking-[0.16em] ${
                    isDark ? 'text-[#F2C978]' : 'text-[#A5374F]'
                  }`}
                >
                  {activeAd.badge?.trim() || 'Featured Film'}
                </span>
                <span
                  className={`font-mono text-[10.5px] ${
                    isDark ? 'text-white/50' : 'text-[#85746C]'
                  }`}
                >
                  HD · Normal Speed
                </span>
              </div>

              <h3
                className={`font-display text-2xl sm:text-[26px] font-bold leading-snug ${
                  isDark ? 'text-white' : 'text-[#1D1B17]'
                }`}
                style={headingStyle}
              >
                {activeAd.title}
              </h3>

              {activeAd.description?.trim() && (
                <p
                  className={`text-sm leading-relaxed ${
                    isDark ? 'text-white/75' : 'text-[#52443D]'
                  }`}
                >
                  {activeAd.description}
                </p>
              )}
            </div>

            <div
              className={`pt-5 border-t flex flex-wrap items-center justify-between gap-3 ${
                isDark ? 'border-white/12' : 'border-[#E6D6C8]'
              }`}
            >
              {renderCta()}

              {publishedAds.length > 1 && (
                <div className="flex items-center gap-1.5 ml-auto">
                  <button
                    type="button"
                    onClick={prevAd}
                    aria-label="Previous advertisement"
                    className={`w-9 h-9 rounded-full flex items-center justify-center border transition-colors cursor-pointer ${
                      isDark
                        ? 'border-white/20 text-white hover:bg-white/10'
                        : 'border-[#D7C2B9] text-[#411902] hover:bg-[#F7EFE5]'
                    }`}
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={advanceAd}
                    aria-label="Next advertisement"
                    className={`w-9 h-9 rounded-full flex items-center justify-center border transition-colors cursor-pointer ${
                      isDark
                        ? 'border-white/20 text-white hover:bg-white/10'
                        : 'border-[#D7C2B9] text-[#411902] hover:bg-[#F7EFE5]'
                    }`}
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Horizontally Sliding Reel Strip (when multiple advertisements exist) */}
        {publishedAds.length > 1 && (
          <div className="relative flex items-center gap-2.5">
            <button
              type="button"
              onClick={prevAd}
              aria-label="Slide advertisements left"
              className={`shrink-0 w-9 h-9 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                isDark
                  ? 'bg-white/10 border-white/15 text-white hover:bg-white/20'
                  : 'bg-white border-[#D7C2B9] text-[#411902] hover:bg-[#FFF8F0]'
              }`}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div
              ref={stripRef}
              className="flex-1 flex gap-3.5 overflow-x-auto scroll-smooth pb-1"
              style={{ scrollbarWidth: 'none' }}
            >
              {publishedAds.map((ad, idx) => {
                const selected = idx === safeIdx;
                return (
                  <button
                    key={ad.id}
                    ref={(el) => {
                      thumbRefs.current[idx] = el;
                    }}
                    type="button"
                    onClick={() => setActiveIdx(idx)}
                    className={`group shrink-0 w-[210px] sm:w-[240px] rounded-2xl overflow-hidden border text-left transition-all cursor-pointer ${
                      selected
                        ? isDark
                          ? 'border-[#FEB693] ring-2 ring-[#FEB693]/50 bg-[#25201A]'
                          : 'border-[#A5374F] ring-2 ring-[#A5374F]/30 bg-white shadow-sm'
                        : isDark
                          ? 'border-white/12 bg-[#1B1814] opacity-75 hover:opacity-100'
                          : 'border-[#D7C2B9]/80 bg-white/80 opacity-85 hover:opacity-100'
                    }`}
                  >
                    <div className="relative aspect-[16/9] bg-black overflow-hidden">
                      {ad.posterUrl?.trim() ? (
                        <img
                          src={ad.posterUrl}
                          alt={ad.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <video
                          src={ad.videoUrl}
                          muted
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-cover"
                        />
                      )}
                      <span className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                      <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/70 border border-white/25 text-white text-[9.5px] font-semibold">
                        <Play className="w-2.5 h-2.5 fill-current" />
                        <span>{selected ? 'Now Playing' : 'Watch'}</span>
                      </span>
                    </div>
                    <div className="p-3">
                      <p
                        className={`text-[10px] font-semibold uppercase tracking-wider truncate ${
                          isDark ? 'text-[#F2C978]' : 'text-[#A5374F]'
                        }`}
                      >
                        {ad.badge?.trim() || 'Featured Ad'}
                      </p>
                      <p
                        className={`text-xs font-bold truncate mt-0.5 ${
                          isDark ? 'text-white' : 'text-[#1D1B17]'
                        }`}
                      >
                        {ad.title}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={advanceAd}
              aria-label="Slide advertisements right"
              className={`shrink-0 w-9 h-9 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                isDark
                  ? 'bg-white/10 border-white/15 text-white hover:bg-white/20'
                  : 'bg-white border-[#D7C2B9] text-[#411902] hover:bg-[#FFF8F0]'
              }`}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Full-Screen Cinema Lightbox Modal */}
      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeAd.title}
          className="fixed inset-0 z-50 bg-black/94 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Close advertisement video"
            className="absolute top-5 right-5 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          {publishedAds.length > 1 && (
            <>
              <button
                type="button"
                onClick={prevAd}
                aria-label="Previous advertisement video"
                className="absolute left-4 sm:left-6 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                type="button"
                onClick={advanceAd}
                aria-label="Next advertisement video"
                className="absolute right-4 sm:right-6 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </>
          )}

          <div className="max-w-5xl w-full flex flex-col gap-4">
            <div className="rounded-2xl overflow-hidden bg-black aspect-[16/9] border border-white/15">
              <video
                key={`lightbox-${activeAd.id}-${activeAd.videoUrl}`}
                src={activeAd.videoUrl}
                poster={activeAd.posterUrl?.trim() || undefined}
                controls
                autoPlay
                playsInline
                className="w-full h-full object-contain"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 text-white px-1">
              <div className="max-w-2xl">
                {activeAd.badge?.trim() && (
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#FEB693]">
                    {activeAd.badge}
                  </p>
                )}
                <h3 className="font-display text-2xl font-bold mt-0.5" style={headingStyle}>
                  {activeAd.title}
                </h3>
                {activeAd.description?.trim() && (
                  <p className="text-sm text-white/80 mt-1">{activeAd.description}</p>
                )}
              </div>
              {renderCta(true)}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
