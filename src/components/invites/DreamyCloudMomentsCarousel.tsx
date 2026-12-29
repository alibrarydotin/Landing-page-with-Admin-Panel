import React, { useEffect, useMemo, useState } from 'react';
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
  { top: '12%', left: '14%', size: 4, delay: 0 },
  { top: '22%', left: '84%', size: 5, delay: 0.7 },
  { top: '38%', left: '8%', size: 3.5, delay: 1.4 },
  { top: '52%', left: '91%', size: 4, delay: 2.1 },
  { top: '70%', left: '16%', size: 3, delay: 0.4 },
  { top: '66%', left: '82%', size: 4.5, delay: 1.8 },
  { top: '16%', left: '52%', size: 3, delay: 2.5 },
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

  const safePhotos = useMemo(
    () =>
      photos.filter((p) => Boolean(p && p.url)).map((p) => ({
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

  return (
    <section
      className="px-4 sm:px-6 py-7 sm:py-9 relative overflow-hidden"
      aria-label="Cherished Moments — Dreamy Cloud Showcase"
    >
      <div className="max-w-[340px] sm:max-w-sm mx-auto flex flex-col items-center gap-4">
        {/* Compact Couture Eyebrow & Title */}
        <div className="text-center space-y-1">
          <div className="flex items-center justify-center gap-2">
            <span
              aria-hidden="true"
              className="h-px w-7"
              style={{ background: `linear-gradient(to right, transparent, ${theme.accent})` }}
            />
            <p
              className="text-[10px] font-semibold uppercase tracking-[0.26em]"
              style={{ color: theme.coverBg }}
            >
              Cherished Moments
            </p>
            <span
              aria-hidden="true"
              className="h-px w-7"
              style={{ background: `linear-gradient(to left, transparent, ${theme.accent})` }}
            />
          </div>
          <h3
            className="text-xl sm:text-2xl font-bold leading-snug"
            style={{
              fontFamily: '"Playfair Display", Georgia, serif',
              color: theme.ink,
            }}
          >
            Dreamy Cloud Showcase
          </h3>
        </div>

        {/* Ethereal Organic Cloud-Mask 3D Cine Stage */}
        <div
          className="relative w-full py-5 px-2 select-none"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onTouchStart={() => setPaused(true)}
          onTouchEnd={() => {
            window.setTimeout(() => setPaused(false), 1200);
          }}
          style={{ perspective: '1100px' }}
        >
          {/* Ambient warm ivory + gold aura behind cloud silhouette */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full blur-2xl opacity-75"
            style={{
              background:
                'radial-gradient(ellipse at 50% 54%, rgba(223,185,115,0.34) 0%, rgba(255,248,236,0.72) 48%, transparent 76%)',
            }}
          />

          {/* Floating Golden Stardust Sparkles */}
          {STARDUST_DOTS.map((dot, idx) => (
            <motion.span
              key={idx}
              aria-hidden="true"
              animate={
                prefersReduced
                  ? undefined
                  : {
                      y: [0, -7, 0],
                      opacity: [0.25, 0.92, 0.25],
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
                  'radial-gradient(circle, #FFF8DC 0%, #DFB973 65%, transparent 100%)',
                boxShadow: '0 0 8px rgba(223,185,115,0.85)',
              }}
            />
          ))}

          {/* Drifting Rear Ivory Cloud Mist Lobe Left */}
          <motion.div
            aria-hidden="true"
            animate={prefersReduced ? undefined : { x: [-6, 8, -6], y: [0, -4, 0] }}
            transition={
              prefersReduced
                ? undefined
                : { duration: 9, repeat: Infinity, ease: 'easeInOut' }
            }
            className="pointer-events-none absolute -left-4 top-6 w-28 h-28 rounded-full blur-xl opacity-80 z-0"
            style={{
              background:
                'radial-gradient(circle, rgba(255,252,245,0.95) 0%, rgba(244,232,208,0.55) 55%, transparent 78%)',
            }}
          />
          {/* Drifting Rear Ivory Cloud Mist Lobe Right */}
          <motion.div
            aria-hidden="true"
            animate={prefersReduced ? undefined : { x: [6, -8, 6], y: [0, 4, 0] }}
            transition={
              prefersReduced
                ? undefined
                : { duration: 10.5, repeat: Infinity, ease: 'easeInOut' }
            }
            className="pointer-events-none absolute -right-4 top-10 w-32 h-32 rounded-full blur-xl opacity-80 z-0"
            style={{
              background:
                'radial-gradient(circle, rgba(255,252,245,0.95) 0%, rgba(235,214,173,0.48) 55%, transparent 78%)',
            }}
          />

          {/* Main Organic Cloud-Mask Frame Button (Tap -> Full-Res Lightbox) */}
          <button
            type="button"
            onClick={() => onSelectPhoto(activeIndex)}
            aria-label={`View ${current.caption || coupleTitle} full-screen`}
            className="group relative z-10 block w-full aspect-[4/5] mx-auto cursor-pointer focus:outline-none focus-visible:ring-2"
            style={{
              borderRadius: '48% 52% 45% 55% / 38% 36% 64% 62%',
              boxShadow:
                '0 22px 48px -18px rgba(43,9,18,0.34), 0 0 0 1.5px rgba(223,185,115,0.55), 0 0 28px rgba(255,248,232,0.9)',
              backgroundColor: theme.coverBgDeep,
              overflow: 'hidden',
              transformStyle: 'preserve-3d',
            }}
          >
            {/* Inner Gold Hairline Cloud Rim */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[6px] z-20 transition-opacity duration-500"
              style={{
                borderRadius: '47% 53% 44% 56% / 37% 35% 65% 63%',
                border: '1px solid rgba(243,223,180,0.48)',
              }}
            />

            {/* 3D Cine Auto-Dissolve Photo Slide */}
            <AnimatePresence initial={false} mode="sync">
              <motion.div
                key={current.id}
                initial={
                  prefersReduced
                    ? { opacity: 0 }
                    : {
                        opacity: 0,
                        rotateY: direction >= 0 ? 18 : -18,
                        z: -65,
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
                        scale: 1.07,
                      }
                }
                exit={
                  prefersReduced
                    ? { opacity: 0 }
                    : {
                        opacity: 0,
                        rotateY: direction >= 0 ? -16 : 16,
                        z: -50,
                        scale: 1.09,
                      }
                }
                transition={{
                  opacity: { duration: 0.9, ease: [0.22, 1, 0.36, 1] },
                  rotateY: { duration: 1.05, ease: [0.22, 1, 0.36, 1] },
                  z: { duration: 1.05, ease: [0.22, 1, 0.36, 1] },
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

            {/* Ethereal Bottom Cloud Mist Fade Inside Frame */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[40%] z-10"
              style={{
                background:
                  'linear-gradient(to top, rgba(251,245,236,0.98) 0%, rgba(251,245,236,0.72) 34%, rgba(251,245,236,0.18) 68%, transparent 100%)',
              }}
            />

            {/* Soft Top Edge Pearl Mist */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[16%] z-10"
              style={{
                background:
                  'linear-gradient(to bottom, rgba(255,252,245,0.42) 0%, transparent 100%)',
              }}
            />

            {/* Expand Lightbox Cue on Hover */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-4 right-5 z-20 w-7 h-7 rounded-full bg-black/32 backdrop-blur-xs border border-[#F3DFB4]/50 text-[#FFF8EC] flex items-center justify-center opacity-70 group-hover:opacity-100 transition-opacity"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </span>

            {/* Soft Caption Inside Lower Cloud Mist */}
            {current.caption && (
              <div className="pointer-events-none absolute inset-x-6 bottom-8 z-20 text-center">
                <p
                  className="text-xs italic font-medium leading-snug line-clamp-2"
                  style={{
                    color: theme.ink,
                    fontFamily: '"Playfair Display", Georgia, serif',
                  }}
                >
                  {current.caption}
                </p>
              </div>
            )}
          </button>

          {/* Foreground Overlapping Cloud Mist Puffs Along Bottom Edge */}
          <motion.div
            aria-hidden="true"
            animate={prefersReduced ? undefined : { x: [-5, 5, -5] }}
            transition={
              prefersReduced
                ? undefined
                : { duration: 8, repeat: Infinity, ease: 'easeInOut' }
            }
            className="pointer-events-none absolute -bottom-1 left-2 right-2 h-16 z-20 flex items-end justify-center"
          >
            <span
              className="w-24 h-12 rounded-full blur-md -mr-6"
              style={{
                background:
                  'radial-gradient(circle, rgba(255,252,247,0.92) 0%, rgba(246,235,214,0.6) 60%, transparent 100%)',
              }}
            />
            <span
              className="w-36 h-14 rounded-full blur-md"
              style={{
                background:
                  'radial-gradient(circle, rgba(255,253,249,0.96) 0%, rgba(242,226,196,0.52) 64%, transparent 100%)',
              }}
            />
            <span
              className="w-24 h-12 rounded-full blur-md -ml-6"
              style={{
                background:
                  'radial-gradient(circle, rgba(255,252,247,0.92) 0%, rgba(246,235,214,0.6) 60%, transparent 100%)',
              }}
            />
          </motion.div>

          {/* Tiny Glowing Pearl Indicator Dots Tucked Into Lower Cloud Mist */}
          {safePhotos.length > 1 && (
            <div
              className="relative z-30 -mt-5 flex items-center justify-center gap-2"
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
                      width: active ? '18px' : '7px',
                      height: '7px',
                      backgroundColor: active ? '#FFF9EB' : 'rgba(197,154,75,0.48)',
                      border: `1px solid ${active ? '#DFB973' : 'rgba(255,248,232,0.75)'}`,
                      boxShadow: active
                        ? '0 0 10px rgba(223,185,115,0.95), 0 0 4px rgba(255,255,255,0.95)'
                        : '0 1px 4px rgba(43,9,18,0.18)',
                    }}
                  />
                );
              })}
            </div>
          )}
        </div>

        <p className="text-[10px] tracking-[0.2em] uppercase" style={{ color: theme.inkMuted }}>
          Tap cloud frame to view full-res · {paused ? 'Paused' : 'Auto-play 4.5s'}
        </p>
      </div>
    </section>
  );
};
