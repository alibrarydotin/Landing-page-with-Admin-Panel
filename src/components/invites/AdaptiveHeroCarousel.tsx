import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  WeddingHeroSlide,
  WeddingInviteThemePreset,
} from '../../types/weddingInvite';
import {
  resolveInviteTheme,
  resolveSafeInviteImageUrl,
} from '../../data/weddingInviteSeed';
import {
  parseYouTubeVideoId,
  sampleDominantAmbientPalette,
} from '../../utils/ambientPalette';

interface AdaptiveHeroCarouselProps {
  slides: WeddingHeroSlide[];
  baseTheme: WeddingInviteThemePreset;
  activeTheme: WeddingInviteThemePreset;
  coupleTitle: string;
  hashtag?: string;
  familyLine: string;
  coverOpened: boolean;
  onAmbientPaletteChange: (palette: WeddingInviteThemePreset, slideLabel?: string) => void;
}

const SLIDE_DURATION_MS = 7000;

export const AdaptiveHeroCarousel: React.FC<AdaptiveHeroCarouselProps> = ({
  slides,
  baseTheme,
  activeTheme,
  coupleTitle,
  hashtag,
  familyLine,
  coverOpened,
  onAmbientPaletteChange,
}) => {
  const prefersReduced = useReducedMotion();
  const safeSlides = useMemo<WeddingHeroSlide[]>(() => {
    if (slides.length > 0) return slides;
    return [
      {
        id: 'fallback-hero',
        url: '',
        mediaType: 'image',
        caption: coupleTitle,
        ambientThemeId: baseTheme.id,
      },
    ];
  }, [slides, coupleTitle, baseTheme.id]);

  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(true);
  const [mediaFailed, setMediaFailed] = useState<Record<string, boolean>>({});
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const clampedIndex = index % safeSlides.length;
  const activeSlide = safeSlides[clampedIndex];
  const isVideo = activeSlide.mediaType === 'video';
  const ytId = useMemo(
    () => (isVideo ? parseYouTubeVideoId(activeSlide.url) : null),
    [isVideo, activeSlide.url]
  );

  // Sync muted state on native HTML5 <video> element without reloading
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = muted;
    }
  }, [muted, activeSlide.id]);

  // Reset slide index if slides list changes length
  useEffect(() => {
    if (index >= safeSlides.length) setIndex(0);
  }, [safeSlides.length, index]);

  // Sample / resolve ambient theme palette whenever the active slide changes
  useEffect(() => {
    let cancelled = false;

    const explicitId = activeSlide.ambientThemeId;
    if (explicitId && explicitId !== 'auto') {
      const preset = resolveInviteTheme(explicitId);
      onAmbientPaletteChange(preset, preset.label.split('&')[0].trim());
      return;
    }

    if (activeSlide.mediaType === 'video') {
      if (activeSlide.posterUrl) {
        sampleDominantAmbientPalette(
          resolveSafeInviteImageUrl(activeSlide.posterUrl),
          baseTheme
        ).then((p) => {
          if (!cancelled) onAmbientPaletteChange(p, 'Cinema Reel');
        });
      } else {
        onAmbientPaletteChange(baseTheme, baseTheme.label.split('&')[0].trim());
      }
      return () => {
        cancelled = true;
      };
    }

    const safeImgUrl = resolveSafeInviteImageUrl(activeSlide.url);
    sampleDominantAmbientPalette(safeImgUrl, baseTheme).then((palette) => {
      if (!cancelled) {
        onAmbientPaletteChange(palette, activeSlide.caption ? undefined : baseTheme.label.split('&')[0].trim());
      }
    });

    return () => {
      cancelled = true;
    };
  }, [activeSlide, baseTheme, onAmbientPaletteChange]);

  // Auto-advance carousel (pause while user watches an unmuted video or hovers/pauses)
  useEffect(() => {
    if (!coverOpened || paused || safeSlides.length <= 1) return;
    if (isVideo && !muted) return;

    const id = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % safeSlides.length);
    }, SLIDE_DURATION_MS);

    return () => window.clearInterval(id);
  }, [coverOpened, paused, safeSlides.length, isVideo, muted]);

  const goPrev = () => setIndex((prev) => (prev - 1 + safeSlides.length) % safeSlides.length);
  const goNext = () => setIndex((prev) => (prev + 1) % safeSlides.length);

  // Subtle alternating Ken Burns vectors across image slides
  const kenBurnsMotion = useMemo(() => {
    if (prefersReduced) return undefined;
    const mod = clampedIndex % 3;
    if (mod === 0) return { initial: { scale: 1.0, x: 0, y: 0 }, animate: { scale: 1.08, x: '-1.5%', y: '-1%' } };
    if (mod === 1) return { initial: { scale: 1.0, x: '-1%', y: 0 }, animate: { scale: 1.08, x: '1.5%', y: '-1.2%' } };
    return { initial: { scale: 1.02, x: '1%', y: '-1%' }, animate: { scale: 1.09, x: '-1%', y: '1%' } };
  }, [clampedIndex, prefersReduced]);

  const resolvedSlideImg = !isVideo ? resolveSafeInviteImageUrl(activeSlide.url) : '';
  const failed = Boolean(mediaFailed[activeSlide.id]);

  return (
    <motion.div
      initial={prefersReduced ? undefined : { opacity: 0, y: 18 }}
      animate={coverOpened ? { opacity: 1, y: 0 } : undefined}
      transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative w-full aspect-[3/4] max-h-[560px] rounded-[28px] overflow-hidden border shadow-[0_26px_64px_-28px_rgba(36,18,12,0.52)] transition-[border-color,box-shadow] duration-[1200ms] ease-in-out bg-[#16070A]"
      style={{
        borderColor: `color-mix(in srgb, ${activeTheme.accent} 70%, transparent)`,
        boxShadow: `0 26px 64px -26px ${activeTheme.coverBg}88`,
      }}
    >
      {/* Crossfading Hero Media Viewport */}
      <AnimatePresence mode="sync">
        <motion.div
          key={activeSlide.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.05, ease: 'easeInOut' }}
          className="absolute inset-0"
        >
          {failed ? (
            <div
              className="w-full h-full flex flex-col items-center justify-center gap-2 px-6 text-center"
              style={{
                background: `radial-gradient(circle at 50% 35%, ${activeTheme.coverBg}, ${activeTheme.coverBgDeep})`,
              }}
            >
              <Sparkles className="w-8 h-8 opacity-75" style={{ color: activeTheme.accent }} />
              <p
                className="text-xs uppercase tracking-[0.24em]"
                style={{ color: activeTheme.accentSoft }}
              >
                {activeSlide.caption || coupleTitle}
              </p>
            </div>
          ) : isVideo && ytId ? (
            <iframe
              key={`${ytId}-${muted ? 'm' : 'u'}`}
              title={activeSlide.caption || `${coupleTitle} pre-wedding video`}
              src={`https://www.youtube.com/embed/${ytId}?autoplay=1&mute=${muted ? 1 : 0}&loop=1&playlist=${ytId}&controls=0&modestbranding=1&rel=0&playsinline=1`}
              allow="autoplay; encrypted-media; picture-in-picture"
              className="w-full h-full border-0 pointer-events-none scale-[1.22]"
            />
          ) : isVideo ? (
            <video
              ref={videoRef}
              src={activeSlide.url}
              poster={activeSlide.posterUrl ? resolveSafeInviteImageUrl(activeSlide.posterUrl) : undefined}
              autoPlay
              loop
              muted={muted}
              playsInline
              onError={() =>
                setMediaFailed((prev) => ({ ...prev, [activeSlide.id]: true }))
              }
              className="w-full h-full object-cover"
            />
          ) : (
            <motion.img
              src={resolvedSlideImg}
              alt={activeSlide.caption || coupleTitle}
              loading="eager"
              decoding="sync"
              referrerPolicy="no-referrer"
              onError={() =>
                setMediaFailed((prev) => ({ ...prev, [activeSlide.id]: true }))
              }
              initial={kenBurnsMotion?.initial}
              animate={kenBurnsMotion?.animate}
              transition={
                prefersReduced
                  ? undefined
                  : { duration: SLIDE_DURATION_MS / 1000, ease: 'linear' }
              }
              className="w-full h-full object-cover object-top will-change-transform"
            />
          )}
        </motion.div>
      </AnimatePresence>

      {/* Inner hairline gold border inside hero frame */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-2.5 rounded-[20px] border z-10 transition-colors duration-[1200ms] ease-in-out"
        style={{ borderColor: `${activeTheme.accentSoft}66` }}
      />

      {/* Cinematic vignette gradient */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-black/82 via-black/14 to-black/24"
      />

      {/* Top Subtle Media Controls (Video Mute + Play/Pause Auto-cycle) */}
      <div className="absolute top-4 right-4 z-20 flex items-center gap-1.5">
        {isVideo && !failed && (
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Unmute pre-wedding video' : 'Mute pre-wedding video'}
            className="w-8 h-8 rounded-full bg-black/50 text-[#FFF9F0] backdrop-blur-xs border border-white/20 flex items-center justify-center hover:bg-black/75 transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        )}
        {safeSlides.length > 1 && (
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? 'Resume hero slideshow' : 'Pause hero slideshow'}
            className="w-8 h-8 rounded-full bg-black/50 text-[#FFF9F0] backdrop-blur-xs border border-white/20 flex items-center justify-center hover:bg-black/75 transition-colors cursor-pointer"
          >
            {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
          </button>
        )}
      </div>

      {/* Left / Right Subtle Navigation Arrows */}
      {safeSlides.length > 1 && (
        <>
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous hero slide"
            className="absolute left-3.5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-black/40 text-[#FFF9F0] backdrop-blur-xs flex items-center justify-center hover:bg-black/70 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Next hero slide"
            className="absolute right-3.5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-black/40 text-[#FFF9F0] backdrop-blur-xs flex items-center justify-center hover:bg-black/70 transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </>
      )}

      {/* Editorial Caption Overlay + Slide Progress Dots */}
      <div className="absolute bottom-0 inset-x-0 z-20 px-6 pb-6 pt-16 text-center text-[#FFF9F0]">
        <p
          className="text-[10px] font-semibold uppercase tracking-[0.28em] mb-1.5 transition-colors duration-[1200ms] ease-in-out"
          style={{ color: activeTheme.accentSoft }}
        >
          {hashtag || 'Save The Celebration'}
        </p>
        <h2
          className="text-3xl sm:text-4xl font-bold leading-tight"
          style={{
            fontFamily: '"Playfair Display", Georgia, serif',
            textWrap: 'balance',
          }}
        >
          {coupleTitle}
        </h2>
        <p
          className="text-xs italic opacity-90 mt-1"
          style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
        >
          {activeSlide.caption || familyLine}
        </p>

        {safeSlides.length > 1 && (
          <div className="mt-4 flex items-center justify-center gap-1.5">
            {safeSlides.map((s, idx) => {
              const active = idx === clampedIndex;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setIndex(idx)}
                  aria-label={`Show hero slide ${idx + 1}${s.caption ? `: ${s.caption}` : ''}`}
                  className="h-1.5 rounded-full transition-all duration-500 cursor-pointer"
                  style={{
                    width: active ? '24px' : '7px',
                    backgroundColor: active
                      ? activeTheme.accentSoft
                      : 'rgba(255,249,240,0.42)',
                  }}
                />
              );
            })}
          </div>
        )}
      </div>
    </motion.div>
  );
};
