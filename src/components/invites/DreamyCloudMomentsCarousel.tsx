import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Maximize2 } from 'lucide-react';
import {
  WeddingInviteGalleryPhoto,
  WeddingInviteThemePreset,
} from '../../types/weddingInvite';
import { resolveSafeInviteImageUrl } from '../../data/weddingInviteSeed';

interface DreamyCloudMomentsCarouselProps {
  photos: WeddingInviteGalleryPhoto[];
  coupleTitle: string;
  theme: WeddingInviteThemePreset;
  onSelectPhoto: (index: number) => void;
}

const STARDUST_DOTS = [
  { top: '10%', left: '10%', size: 4, delay: 0 },
  { top: '18%', left: '88%', size: 4.5, delay: 0.7 },
  { top: '38%', left: '4%', size: 3.5, delay: 1.4 },
  { top: '48%', left: '94%', size: 4, delay: 2.1 },
  { top: '76%', left: '6%', size: 3, delay: 0.4 },
  { top: '72%', left: '92%', size: 4, delay: 1.8 },
  { top: '6%', left: '50%', size: 3.5, delay: 2.5 },
];

export const DreamyCloudMomentsCarousel: React.FC<DreamyCloudMomentsCarouselProps> = ({
  photos,
  coupleTitle,
  theme,
  onSelectPhoto,
}) => {
  const prefersReduced = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [paused, setPaused] = useState(false);
  const touchStartXRef = useRef<number | null>(null);

  const safePhotos = useMemo(
    () =>
      photos
        .filter((p) => Boolean(p && p.url))
        .map((p) => ({
          ...p,
          resolvedUrl: resolveSafeInviteImageUrl(p.url),
        })),
    [photos]
  );

  useEffect(() => {
    if (safePhotos.length <= 1 || paused || prefersReduced) return;
    const timer = window.setInterval(() => {
      setDirection(1);
      setActiveIndex((prev) => (prev + 1) % safePhotos.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [safePhotos.length, paused, prefersReduced]);

  useEffect(() => {
    if (activeIndex >= safePhotos.length && safePhotos.length > 0) {
      setActiveIndex(0);
    }
  }, [activeIndex, safePhotos.length]);

  if (safePhotos.length === 0) return null;

  const current = safePhotos[Math.min(activeIndex, safePhotos.length - 1)];

  const handleSelectDot = (idx: number) => {
    setDirection(idx >= activeIndex ? 1 : -1);
    setActiveIndex(idx);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    setPaused(true);
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const startX = touchStartXRef.current;
    const endX = e.changedTouches[0]?.clientX ?? null;
    touchStartXRef.current = null;
    if (startX !== null && endX !== null && safePhotos.length > 1) {
      const dx = endX - startX;
      if (Math.abs(dx) > 40) {
        if (dx < 0) {
          setDirection(1);
          setActiveIndex((prev) => (prev + 1) % safePhotos.length);
        } else {
          setDirection(-1);
          setActiveIndex((prev) => (prev - 1 + safePhotos.length) % safePhotos.length);
        }
      }
    }
    window.setTimeout(() => setPaused(false), 1200);
  };

  return (
    <section
      className="px-4 sm:px-6 py-8 sm:py-10 relative overflow-hidden"
      aria-label="Cherished Moments — Royal Mughal Arch Showcase"
    >
      <div className="w-full max-w-[340px] sm:max-w-[380px] mx-auto flex flex-col items-center gap-5">
        {/* Couture Eyebrow & Serif Heading */}
        <div className="text-center space-y-1">
          <div className="flex items-center justify-center gap-2.5">
            <span
              aria-hidden="true"
              className="h-px w-8"
              style={{
                background: `linear-gradient(to right, transparent, ${theme.accent})`,
              }}
            />
            <p
              className="text-[10px] font-semibold uppercase tracking-[0.28em]"
              style={{ color: theme.coverBg }}
            >
              Cherished Moments
            </p>
            <span
              aria-hidden="true"
              className="h-px w-8"
              style={{
                background: `linear-gradient(to left, transparent, ${theme.accent})`,
              }}
            />
          </div>
          <h3
            className="text-2xl sm:text-[28px] font-bold leading-snug"
            style={{
              fontFamily: '"Playfair Display", Georgia, serif',
              color: theme.ink,
            }}
          >
            Our Favourite Frames
          </h3>
        </div>

        {/* Royal Mughal Arch Portrait Stage */}
        <div
          className="relative w-full py-2 select-none"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          style={{ perspective: '1100px' }}
        >
          {/* Soft Non-Intrusive Golden Radial Halo Behind Arch */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-4 rounded-t-[180px] rounded-b-[36px] blur-2xl bg-[#D8B26E]/15"
          />

          {/* Subtle Floating Golden Stardust Particles */}
          {STARDUST_DOTS.map((dot, idx) => (
            <motion.span
              key={idx}
              aria-hidden="true"
              animate={
                prefersReduced
                  ? undefined
                  : {
                      y: [0, -7, 0],
                      opacity: [0.22, 0.88, 0.22],
                      scale: [0.85, 1.25, 0.85],
                    }
              }
              transition={
                prefersReduced
                  ? undefined
                  : {
                      duration: 3.6 + (idx % 3) * 0.8,
                      delay: dot.delay,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }
              }
              className="pointer-events-none absolute rounded-full z-20"
              style={{
                top: dot.top,
                left: dot.left,
                width: `${dot.size}px`,
                height: `${dot.size}px`,
                background:
                  'radial-gradient(circle, #FFF8DC 0%, #D8B26E 65%, transparent 100%)',
                boxShadow: '0 0 8px rgba(216,178,110,0.8)',
              }}
            />
          ))}

          {/* Small Decorative Crown Diamond Finial at Arch Apex */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-2.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5"
          >
            <span className="h-px w-6 bg-gradient-to-r from-transparent to-[#D8B26E]" />
            <span className="w-2.5 h-2.5 rotate-45 bg-[#FAF3E8] border border-[#D8B26E] shadow-xs" />
            <span className="h-px w-6 bg-gradient-to-l from-transparent to-[#D8B26E]" />
          </div>

          {/* Symmetrical Royal Mughal Arch Frame (Tap -> Full-Res Lightbox) */}
          <button
            type="button"
            onClick={() => onSelectPhoto(activeIndex)}
            aria-label={`View ${current.caption || coupleTitle} full-screen`}
            className="group relative z-10 block w-full max-w-[340px] sm:max-w-[380px] aspect-[4/5] mx-auto rounded-t-[160px] rounded-b-3xl overflow-hidden border border-[#D8B26E]/70 ring-1 ring-[#D8B26E]/30 ring-offset-4 ring-offset-[#FAF3E8] shadow-[0_24px_52px_-20px_rgba(30,6,13,0.38)] cursor-pointer focus:outline-none focus-visible:ring-2"
            style={{
              backgroundColor: '#1E060D',
              transformStyle: 'preserve-3d',
            }}
          >
            {/* Delicate Inner Champagne-Gold Hairline Arch Frame */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[7px] z-20 rounded-t-[153px] rounded-b-[18px] border border-[#F3DFB4]/35"
            />

            {/* Subtle Bottom-Left & Bottom-Right Corner Floral Filigree Accents */}
            <svg
              viewBox="0 0 28 28"
              fill="none"
              aria-hidden="true"
              className="pointer-events-none absolute bottom-2 left-2 z-20 w-6 h-6 text-[#E8CE96]/80"
            >
              <path
                d="M2 26 V12 C2 7 5 4 9 4 M2 26 H16 C21 26 24 23 24 19"
                stroke="currentColor"
                strokeWidth="1"
                strokeLinecap="round"
              />
              <circle cx="5.5" cy="22.5" r="1.4" fill="currentColor" />
            </svg>
            <svg
              viewBox="0 0 28 28"
              fill="none"
              aria-hidden="true"
              className="pointer-events-none absolute bottom-2 right-2 z-20 w-6 h-6 -scale-x-100 text-[#E8CE96]/80"
            >
              <path
                d="M2 26 V12 C2 7 5 4 9 4 M2 26 H16 C21 26 24 23 24 19"
                stroke="currentColor"
                strokeWidth="1"
                strokeLinecap="round"
              />
              <circle cx="5.5" cy="22.5" r="1.4" fill="currentColor" />
            </svg>

            {/* 3D Crossfade + Subtle Ken Burns Zoom Slides */}
            <AnimatePresence initial={false} mode="sync">
              <motion.div
                key={current.id}
                initial={
                  prefersReduced
                    ? { opacity: 0 }
                    : {
                        opacity: 0,
                        rotateY: direction >= 0 ? 14 : -14,
                        z: -50,
                        scale: 1.0,
                      }
                }
                animate={
                  prefersReduced
                    ? { opacity: 1 }
                    : {
                        opacity: 1,
                        rotateY: 0,
                        z: 0,
                        scale: 1.06,
                      }
                }
                exit={
                  prefersReduced
                    ? { opacity: 0 }
                    : {
                        opacity: 0,
                        rotateY: direction >= 0 ? -12 : 12,
                        z: -40,
                        scale: 1.08,
                      }
                }
                transition={{
                  opacity: { duration: 0.85, ease: [0.22, 1, 0.36, 1] },
                  rotateY: { duration: 1.0, ease: [0.22, 1, 0.36, 1] },
                  z: { duration: 1.0, ease: [0.22, 1, 0.36, 1] },
                  scale: { duration: 4.5, ease: 'linear' },
                }}
                className="absolute inset-0 w-full h-full"
                style={{ transformStyle: 'preserve-3d' }}
              >
                <img
                  src={current.resolvedUrl}
                  alt={current.caption || coupleTitle}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                  onError={(e) => {
                    e.currentTarget.style.opacity = '0.25';
                  }}
                />
              </motion.div>
            </AnimatePresence>

            {/* High-Contrast Velvet Bottom-to-Top Gradient Scrim Inside Flat Base */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[42%] z-10 bg-gradient-to-t from-[#1E060D]/85 via-[#1E060D]/30 to-transparent"
            />

            {/* Subtle Top Expand Cue */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-9 right-10 z-20 w-7 h-7 rounded-full bg-[#1E060D]/45 backdrop-blur-xs border border-[#F3DFB4]/50 text-[#FAF3E8] flex items-center justify-center opacity-75 group-hover:opacity-100 transition-opacity"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </span>

            {/* Crisp Unclipped Caption Above Centered Pearl Pagination Space */}
            {current.caption && (
              <div className="pointer-events-none absolute inset-x-0 bottom-10 z-20">
                <p
                  className="text-sm italic text-[#FAF3E8] text-center px-6 leading-snug line-clamp-2 drop-shadow-[0_2px_6px_rgba(0,0,0,0.55)]"
                  style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
                >
                  {current.caption}
                </p>
              </div>
            )}
          </button>

          {/* Centered Pearl Pagination Dots Resting Cleanly Inside Arch Base */}
          {safePhotos.length > 1 && (
            <div
              className="relative z-30 -mt-7 flex items-center justify-center gap-2"
              role="tablist"
              aria-label="Couple moments slides"
            >
              {safePhotos.map((photo, idx) => {
                const active = idx === activeIndex;
                return (
                  <button
                    key={photo.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={`View moment ${idx + 1}`}
                    onClick={() => handleSelectDot(idx)}
                    className="rounded-full transition-all duration-300 cursor-pointer"
                    style={{
                      width: active ? '20px' : '7px',
                      height: '7px',
                      backgroundColor: active ? '#FAF3E8' : 'rgba(250,243,232,0.42)',
                      border: `1px solid ${active ? '#D8B26E' : 'rgba(250,243,232,0.65)'}`,
                      boxShadow: active
                        ? '0 0 10px rgba(216,178,110,0.9), 0 0 4px rgba(255,255,255,0.85)'
                        : '0 1px 4px rgba(0,0,0,0.35)',
                    }}
                  />
                );
              })}
            </div>
          )}
        </div>

        <p
          className="text-[10px] tracking-[0.2em] uppercase pt-2"
          style={{ color: theme.inkMuted }}
        >
          Tap arch frame to view full-res · {paused ? 'Paused' : 'Auto-play 4.5s'}
        </p>
      </div>
    </section>
  );
};
