import React, { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';

/** Subtle drifting golden stardust & translucent rose-petal atmosphere (respects prefers-reduced-motion) */
export const VelvetAtmosphere: React.FC<{
  variant?: 'cover' | 'ivory';
  accent: string;
}> = ({ variant = 'ivory', accent }) => {
  const prefersReduced = useReducedMotion();

  const particles = useMemo(
    () => [
      { id: 'p1', left: '8%', size: 5, delay: 0, dur: 14, kind: 'dust' as const },
      { id: 'p2', left: '22%', size: 11, delay: 2.1, dur: 18, kind: 'petal' as const },
      { id: 'p3', left: '36%', size: 4, delay: 4.3, dur: 13, kind: 'dust' as const },
      { id: 'p4', left: '51%', size: 13, delay: 1.4, dur: 21, kind: 'petal' as const },
      { id: 'p5', left: '66%', size: 5, delay: 3.2, dur: 15, kind: 'dust' as const },
      { id: 'p6', left: '78%', size: 10, delay: 5.5, dur: 19, kind: 'petal' as const },
      { id: 'p7', left: '89%', size: 4, delay: 2.8, dur: 16, kind: 'dust' as const },
      { id: 'p8', left: '14%', size: 3.5, delay: 6.1, dur: 12, kind: 'dust' as const },
      { id: 'p9', left: '60%', size: 4, delay: 7.4, dur: 17, kind: 'dust' as const },
      { id: 'p10', left: '43%', size: 9, delay: 4.8, dur: 20, kind: 'petal' as const },
    ],
    []
  );

  if (prefersReduced) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden z-0"
    >
      {particles.map((p) => {
        const isPetal = p.kind === 'petal';
        return (
          <motion.span
            key={p.id}
            initial={{ y: '-8%', x: 0, opacity: 0, rotate: 0 }}
            animate={{
              y: ['-8%', '108%'],
              x: isPetal ? [0, 18, -14, 10] : [0, -8, 8, 0],
              opacity: isPetal
                ? [0, variant === 'cover' ? 0.36 : 0.24, variant === 'cover' ? 0.28 : 0.18, 0]
                : [0, variant === 'cover' ? 0.72 : 0.42, variant === 'cover' ? 0.48 : 0.25, 0],
              rotate: isPetal ? [0, 120, 260, 360] : [0, 0, 0, 0],
            }}
            transition={{
              duration: p.dur,
              delay: p.delay,
              repeat: Infinity,
              ease: 'linear',
            }}
            style={{
              position: 'absolute',
              left: p.left,
              top: 0,
              width: p.size,
              height: isPetal ? p.size * 0.72 : p.size,
              borderRadius: isPetal ? '60% 40% 70% 30% / 50% 60% 40% 50%' : '9999px',
              background: isPetal
                ? variant === 'cover'
                  ? 'linear-gradient(135deg, rgba(226,154,166,0.85), rgba(162,74,92,0.55))'
                  : 'linear-gradient(135deg, rgba(215,134,148,0.65), rgba(173,88,104,0.35))'
                : accent,
              boxShadow: isPetal ? 'none' : `0 0 8px ${accent}`,
            }}
          />
        );
      })}
    </div>
  );
};

/** Animated SVG mandala/filigree corner flourish using stroke-dashoffset line-draw */
export const MandalaCornerFiligree: React.FC<{
  position: 'tl' | 'tr' | 'bl' | 'br';
  accent: string;
  className?: string;
}> = ({ position, accent, className = '' }) => {
  const prefersReduced = useReducedMotion();
  const transformClass =
    position === 'tl'
      ? ''
      : position === 'tr'
      ? 'scale-x-[-1]'
      : position === 'bl'
      ? 'scale-y-[-1]'
      : 'scale-[-1]';

  const posClass =
    position === 'tl'
      ? 'top-3 left-3 sm:top-5 sm:left-5'
      : position === 'tr'
      ? 'top-3 right-3 sm:top-5 sm:right-5'
      : position === 'bl'
      ? 'bottom-3 left-3 sm:bottom-5 sm:left-5'
      : 'bottom-3 right-3 sm:bottom-5 sm:right-5';

  const pathAnim = prefersReduced
    ? {}
    : {
        initial: { pathLength: 0, opacity: 0.2 },
        animate: { pathLength: 1, opacity: 0.9 },
        transition: { duration: 1.8, ease: [0.22, 1, 0.36, 1] as const },
      };

  return (
    <svg
      viewBox="0 0 110 110"
      aria-hidden="true"
      className={`pointer-events-none fixed ${posClass} ${transformClass} w-20 h-20 sm:w-28 sm:h-28 ${className}`}
      fill="none"
    >
      <motion.path
        d="M6 104 V20 C6 12 12 6 20 6 H104"
        stroke={accent}
        strokeWidth="1.4"
        strokeOpacity="0.82"
        {...pathAnim}
      />
      <motion.path
        d="M14 82 V28 C14 20 20 14 28 14 H82"
        stroke={accent}
        strokeWidth="0.9"
        strokeOpacity="0.58"
        {...pathAnim}
      />
      <motion.path
        d="M6 48 C22 48 34 38 38 22 C40 14 44 10 48 6"
        stroke={accent}
        strokeWidth="1"
        strokeOpacity="0.72"
        {...pathAnim}
      />
      <motion.path
        d="M18 32 C26 30 30 26 32 18 C24 20 20 24 18 32 Z"
        stroke={accent}
        strokeWidth="0.9"
        fill={accent}
        fillOpacity="0.16"
        {...pathAnim}
      />
      <motion.path
        d="M28 52 C38 42 46 34 56 26 C42 26 32 34 28 52 Z"
        stroke={accent}
        strokeWidth="0.8"
        strokeOpacity="0.6"
        {...pathAnim}
      />
      <circle cx="24" cy="24" r="3" fill={accent} fillOpacity="0.9" />
      <circle cx="48" cy="14" r="1.8" fill={accent} fillOpacity="0.7" />
      <circle cx="14" cy="48" r="1.8" fill={accent} fillOpacity="0.7" />
    </svg>
  );
};

/** Embossed metallic gold-foil couple monogram crest with diagonal shimmer light-sweep */
export const GoldFoilMonogramCrest: React.FC<{
  monogram: string;
  accent: string;
  accentSoft: string;
}> = ({ monogram, accent, accentSoft }) => {
  const prefersReduced = useReducedMotion();

  return (
    <div className="relative flex items-center justify-center w-40 h-40 sm:w-48 sm:h-48 mx-auto">
      {/* Subtle outer slow-rotating scalloped mandala halo */}
      <motion.svg
        viewBox="0 0 220 220"
        className="absolute inset-0 w-full h-full"
        aria-hidden="true"
        animate={prefersReduced ? undefined : { rotate: 360 }}
        transition={prefersReduced ? undefined : { duration: 48, repeat: Infinity, ease: 'linear' }}
      >
        <defs>
          <linearGradient id="oms-foil-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={accentSoft} />
            <stop offset="48%" stopColor={accent} />
            <stop offset="100%" stopColor="#9E7328" />
          </linearGradient>
        </defs>
        <circle
          cx="110"
          cy="110"
          r="102"
          fill="none"
          stroke="url(#oms-foil-grad)"
          strokeWidth="0.9"
          strokeOpacity="0.48"
        />
        <circle
          cx="110"
          cy="110"
          r="94"
          fill="none"
          stroke="url(#oms-foil-grad)"
          strokeWidth="1.2"
          strokeDasharray="2 7"
          strokeOpacity="0.75"
        />
        {/* 12 lotus diamond rays */}
        {Array.from({ length: 12 }).map((_, i) => (
          <g key={i} transform={`rotate(${i * 30} 110 110)`}>
            <path
              d="M110 10 L114 20 L110 26 L106 20 Z"
              fill={accent}
              fillOpacity={i % 3 === 0 ? '0.92' : '0.45'}
            />
          </g>
        ))}
      </motion.svg>

      {/* Static diamond royal frame */}
      <svg
        viewBox="0 0 200 200"
        className="absolute inset-2 w-[calc(100%-16px)] h-[calc(100%-16px)]"
        aria-hidden="true"
      >
        <rect
          x="44"
          y="44"
          width="112"
          height="112"
          rx="3"
          transform="rotate(45 100 100)"
          fill="none"
          stroke={accent}
          strokeWidth="1.1"
          strokeOpacity="0.65"
        />
        <rect
          x="52"
          y="52"
          width="96"
          height="96"
          rx="2"
          transform="rotate(45 100 100)"
          fill="rgba(255,245,224,0.03)"
          stroke={accent}
          strokeWidth="0.7"
          strokeOpacity="0.45"
        />
        <circle
          cx="100"
          cy="100"
          r="62"
          fill="rgba(20,8,6,0.32)"
          stroke={accent}
          strokeWidth="1"
          strokeOpacity="0.7"
        />
      </svg>

      {/* Diagonal metallic foil shimmer sweep */}
      {!prefersReduced && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-6 rounded-full overflow-hidden"
        >
          <motion.div
            initial={{ x: '-140%' }}
            animate={{ x: ['-140%', '140%'] }}
            transition={{
              duration: 3.2,
              repeat: Infinity,
              repeatDelay: 2.4,
              ease: 'easeInOut',
            }}
            className="w-full h-full"
            style={{
              background:
                'linear-gradient(115deg, transparent 30%, rgba(255,242,204,0.28) 50%, transparent 70%)',
            }}
          />
        </div>
      )}

      {/* Embossed Gold-Foil Monogram */}
      <span
        className="relative font-display text-3xl sm:text-4xl font-bold tracking-[0.06em] px-2 text-center leading-none select-none"
        style={{
          fontFamily: '"Playfair Display", Georgia, serif',
          backgroundImage: `linear-gradient(160deg, #FFF7E2 0%, ${accentSoft} 35%, ${accent} 68%, #9C6F23 100%)`,
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          filter: 'drop-shadow(0 2px 10px rgba(0,0,0,0.55))',
        }}
      >
        {monogram}
      </span>
    </div>
  );
};

/** Celebratory golden confetti & sparkle burst triggered on tassel pull */
export const GoldSparkleBurst: React.FC<{ active: boolean; accent: string }> = ({
  active,
  accent,
}) => {
  const prefersReduced = useReducedMotion();
  const sparks = useMemo(
    () =>
      Array.from({ length: 18 }).map((_, i) => {
        const angle = (i / 18) * Math.PI * 2;
        const dist = 54 + (i % 3) * 28;
        return {
          id: i,
          x: Math.cos(angle) * dist,
          y: Math.sin(angle) * dist - 14,
          size: i % 2 === 0 ? 7 : 4.5,
          rotate: i * 40,
          color: i % 3 === 0 ? '#FFF3CF' : i % 3 === 1 ? accent : '#C87886',
        };
      }),
    [accent]
  );

  if (!active || prefersReduced) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center justify-center z-20 overflow-hidden"
    >
      {sparks.map((s) => (
        <motion.span
          key={s.id}
          initial={{ x: 0, y: 0, scale: 0, opacity: 1, rotate: 0 }}
          animate={{ x: s.x, y: s.y, scale: [0, 1.25, 0.3], opacity: [1, 1, 0], rotate: s.rotate }}
          transition={{ duration: 1.05, ease: [0.16, 1, 0.3, 1] }}
          style={{
            position: 'absolute',
            width: s.size,
            height: s.size,
            backgroundColor: s.color,
            borderRadius: s.id % 2 === 0 ? '2px' : '9999px',
            boxShadow: `0 0 8px ${accent}`,
          }}
        />
      ))}
    </div>
  );
};

/** Live editorial Wedding Countdown Clock (Days · Hours · Mins · Secs) in tabular-nums */
export const WeddingCountdownClock: React.FC<{
  targetIso: string;
  accent: string;
  ink: string;
  inkMuted: string;
}> = ({ targetIso, accent, ink, inkMuted }) => {
  const computeRemaining = () => {
    const targetMs = new Date(targetIso).getTime();
    if (Number.isNaN(targetMs)) return null;
    const diff = targetMs - Date.now();
    if (diff <= 0) return { done: true, days: 0, hours: 0, mins: 0, secs: 0 };
    const totalSecs = Math.floor(diff / 1000);
    return {
      done: false,
      days: Math.floor(totalSecs / 86400),
      hours: Math.floor((totalSecs % 86400) / 3600),
      mins: Math.floor((totalSecs % 3600) / 60),
      secs: totalSecs % 60,
    };
  };

  const [timeLeft, setTimeLeft] = useState(computeRemaining);

  useEffect(() => {
    setTimeLeft(computeRemaining());
    const id = window.setInterval(() => setTimeLeft(computeRemaining()), 1000);
    return () => window.clearInterval(id);
  }, [targetIso]);

  if (!timeLeft) return null;

  if (timeLeft.done) {
    return (
      <p
        className="text-xs italic font-medium mt-2"
        style={{ color: inkMuted, fontFamily: '"Playfair Display", Georgia, serif' }}
      >
        The celebrations have begun — thank you for blessing us!
      </p>
    );
  }

  const units = [
    { label: 'Days', value: String(timeLeft.days).padStart(2, '0') },
    { label: 'Hours', value: String(timeLeft.hours).padStart(2, '0') },
    { label: 'Mins', value: String(timeLeft.mins).padStart(2, '0') },
    { label: 'Secs', value: String(timeLeft.secs).padStart(2, '0') },
  ];

  return (
    <div
      className="flex items-center justify-center gap-3 sm:gap-5 pt-3 mt-1 border-t w-full max-w-xs"
      style={{ borderColor: `${accent}44` }}
      aria-label="Wedding countdown"
    >
      {units.map((u, idx) => (
        <React.Fragment key={u.label}>
          <div className="flex flex-col items-center">
            <span
              className="text-xl sm:text-2xl font-bold tabular-nums leading-none"
              style={{ color: ink, fontFamily: '"Playfair Display", Georgia, serif' }}
            >
              {u.value}
            </span>
            <span
              className="text-[11px] sm:text-[10px] uppercase tracking-[0.2em] mt-1 font-semibold"
              style={{ color: inkMuted }}
            >
              {u.label}
            </span>
          </div>
          {idx < units.length - 1 && (
            <span
              aria-hidden="true"
              className="text-sm font-normal opacity-50 -mt-3"
              style={{ color: accent }}
            >
              ·
            </span>
          )}
        </React.Fragment>
      ))}
    </div>
  );
};

/** Custom animated ceremonial SVG line-art icons */
export const CeremonyMotifIcon: React.FC<{
  ceremonyName: string;
  accent: string;
  primary: string;
}> = ({ ceremonyName, accent, primary }) => {
  const prefersReduced = useReducedMotion();
  const key = ceremonyName.toLowerCase();

  // Haldi: Marigold blossom & antique brass urli bowl
  if (key.includes('haldi')) {
    return (
      <motion.svg
        viewBox="0 0 48 48"
        className="w-10 h-10 shrink-0"
        fill="none"
        aria-hidden="true"
        animate={prefersReduced ? undefined : { scale: [1, 1.04, 1] }}
        transition={prefersReduced ? undefined : { duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
      >
        <circle cx="24" cy="17" r="5" stroke="#D99B26" strokeWidth="1.5" fill="#F6D57A" fillOpacity="0.35" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
          <path
            key={deg}
            d="M24 8 C26 11 26 12 24 13 C22 12 22 11 24 8 Z"
            transform={`rotate(${deg} 24 17)`}
            stroke="#C98A1A"
            strokeWidth="1.1"
            fill="#F3C14B"
            fillOpacity="0.45"
          />
        ))}
        <path d="M11 29 H37 C37 37 31 41 24 41 C17 41 11 37 11 29 Z" stroke={accent} strokeWidth="1.5" fill={accent} fillOpacity="0.14" />
        <path d="M9 29 H39" stroke={primary} strokeWidth="1.4" strokeLinecap="round" />
      </motion.svg>
    );
  }

  // Mehendi: Henna paisley flourish
  if (key.includes('mehendi') || key.includes('mehndi')) {
    return (
      <motion.svg
        viewBox="0 0 48 48"
        className="w-10 h-10 shrink-0"
        fill="none"
        aria-hidden="true"
        animate={prefersReduced ? undefined : { rotate: [-2, 2, -2] }}
        transition={prefersReduced ? undefined : { duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
      >
        <path
          d="M26 7 C14 14 10 26 16 35 C22 43 35 40 36 30 C37 22 29 19 25 24 C22 28 26 32 29 30"
          stroke="#1F6349"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="M25 13 C18 18 16 25 19 31"
          stroke={accent}
          strokeWidth="1.1"
          strokeDasharray="2 3"
          strokeLinecap="round"
        />
        <circle cx="24" cy="36" r="1.6" fill="#1F6349" />
        <circle cx="17" cy="24" r="1.4" fill={accent} />
        <circle cx="31" cy="18" r="1.4" fill={accent} />
      </motion.svg>
    );
  }

  // Sangeet: Musical notes & gentle rhythmic pulse
  if (key.includes('sangeet') || key.includes('cocktail') || key.includes('music')) {
    return (
      <motion.svg
        viewBox="0 0 48 48"
        className="w-10 h-10 shrink-0"
        fill="none"
        aria-hidden="true"
        animate={prefersReduced ? undefined : { y: [0, -2, 0] }}
        transition={prefersReduced ? undefined : { duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
      >
        <circle cx="24" cy="24" r="18" stroke={accent} strokeWidth="1" strokeDasharray="3 4" strokeOpacity="0.65" />
        <path d="M21 31 V15 L33 12 V28" stroke={primary} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="18" cy="31" r="3.4" stroke={accent} strokeWidth="1.5" fill={accent} fillOpacity="0.25" />
        <circle cx="30" cy="28" r="3.4" stroke={accent} strokeWidth="1.5" fill={accent} fillOpacity="0.25" />
      </motion.svg>
    );
  }

  // Wedding / Baraat / Pheras: Sacred agni flame & interlocking garland rings
  if (
    key.includes('wedding') ||
    key.includes('phera') ||
    key.includes('baraat') ||
    key.includes('varmala') ||
    key.includes('shaadi')
  ) {
    return (
      <motion.svg
        viewBox="0 0 48 48"
        className="w-10 h-10 shrink-0"
        fill="none"
        aria-hidden="true"
        animate={prefersReduced ? undefined : { scale: [1, 1.06, 1] }}
        transition={prefersReduced ? undefined : { duration: 3, repeat: Infinity, ease: 'easeInOut' }}
      >
        <circle cx="19" cy="31" r="8" stroke={accent} strokeWidth="1.5" />
        <circle cx="29" cy="31" r="8" stroke={primary} strokeWidth="1.5" />
        <path
          d="M24 8 C28 14 31 17 29 22 C27 25 21 25 19 22 C17 17 20 14 24 8 Z"
          stroke="#C86D2D"
          strokeWidth="1.4"
          fill={accent}
          fillOpacity="0.42"
        />
        <path d="M24 14 C25.5 17 26 19 24 21 C22 19 22.5 17 24 14 Z" fill={primary} fillOpacity="0.65" />
      </motion.svg>
    );
  }

  // Reception / Dinner / Gala: Champagne coupes & chandelier sparkle
  return (
    <motion.svg
      viewBox="0 0 48 48"
      className="w-10 h-10 shrink-0"
      fill="none"
      aria-hidden="true"
      animate={prefersReduced ? undefined : { opacity: [0.88, 1, 0.88] }}
      transition={prefersReduced ? undefined : { duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
    >
      <path d="M13 18 H25 L23 26 C22 29 16 29 15 26 Z" stroke={primary} strokeWidth="1.4" fill={accent} fillOpacity="0.2" />
      <path d="M19 28 V38 M15 38 H23" stroke={accent} strokeWidth="1.4" strokeLinecap="round" />
      <path d="M23 18 H35 L33 26 C32 29 26 29 25 26 Z" stroke={primary} strokeWidth="1.4" fill={accent} fillOpacity="0.2" />
      <path d="M29 28 V38 M25 38 H33" stroke={accent} strokeWidth="1.4" strokeLinecap="round" />
      <path d="M24 7 V13 M21 10 H27" stroke={accent} strokeWidth="1.4" strokeLinecap="round" />
    </motion.svg>
  );
};
