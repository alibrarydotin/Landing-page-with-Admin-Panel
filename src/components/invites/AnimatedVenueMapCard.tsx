import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { MapPin, Navigation } from 'lucide-react';
import { WeddingInviteThemePreset } from '../../types/weddingInvite';

interface AnimatedVenueMapCardProps {
  venueName: string;
  venueAddress: string;
  googleMapsUrl: string;
  contactLine?: string;
  theme: WeddingInviteThemePreset;
}

export const AnimatedVenueMapCard: React.FC<AnimatedVenueMapCardProps> = ({
  venueName,
  venueAddress,
  googleMapsUrl,
  contactLine,
  theme,
}) => {
  const prefersReduced = useReducedMotion();
  const safeMapsUrl =
    (googleMapsUrl || '').trim() ||
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      `${venueName} ${venueAddress}`.trim()
    )}`;

  return (
    <section className="px-4 sm:px-6 py-8">
      <div
        className="max-w-lg mx-auto rounded-[28px] overflow-hidden border shadow-[0_26px_64px_-26px_rgba(43,9,18,0.52)]"
        style={{
          background: `radial-gradient(circle at 50% 0%, ${theme.coverBg} 0%, ${theme.coverBgDeep} 100%)`,
          borderColor: `${theme.accent}AA`,
        }}
      >
        {/* Grand Animated Architectural Map Illustration Canvas */}
        <div
          className="relative h-44 sm:h-52 w-full overflow-hidden border-b"
          style={{
            background:
              'linear-gradient(145deg, #F8EFE0 0%, #EFE1CA 52%, #E5D1B3 100%)',
            borderColor: `${theme.accent}77`,
          }}
        >
          <svg
            viewBox="0 0 420 210"
            className="w-full h-full"
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
          >
            {/* Subtle parchment map grid & lakefront shape */}
            <path
              d="M0 155 C60 132 108 168 175 152 C245 135 288 182 420 148 L420 210 L0 210 Z"
              fill="#D6E2DF"
              fillOpacity="0.65"
            />
            <path d="M0 54 L420 42" stroke="#D5C3A5" strokeWidth="10" strokeLinecap="round" />
            <path d="M0 112 L420 124" stroke="#DCCBB0" strokeWidth="6" />
            <path d="M84 0 L108 210" stroke="#D5C3A5" strokeWidth="8" />
            <path d="M312 0 L288 210" stroke="#DAC8AA" strokeWidth="6" />
            <path d="M188 0 L214 210" stroke="#E2D3BC" strokeWidth="4" />

            {/* Soft topographic rings around the venue */}
            <circle cx="212" cy="96" r="68" stroke={theme.accent} strokeWidth="0.7" strokeDasharray="3 4" fill="none" strokeOpacity="0.55" />
            <circle cx="212" cy="96" r="46" stroke={theme.accent} strokeWidth="0.8" fill="none" strokeOpacity="0.65" />

            {/* Animated golden dotted route path approaching the venue */}
            <motion.path
              d="M42 158 C95 142 115 92 162 108 C186 116 196 104 212 96"
              stroke={theme.coverBg}
              strokeWidth="3"
              strokeDasharray="6 6"
              strokeLinecap="round"
              fill="none"
              initial={prefersReduced ? undefined : { pathLength: 0.25 }}
              animate={prefersReduced ? undefined : { pathLength: [0.25, 1, 1] }}
              transition={
                prefersReduced
                  ? undefined
                  : { duration: 3.4, repeat: Infinity, repeatDelay: 1.2, ease: 'easeInOut' }
              }
            />
            <circle cx="42" cy="158" r="5" fill={theme.accent} stroke={theme.coverBg} strokeWidth="2" />

            {/* Concentric expanding radar wave rings under venue pin */}
            {!prefersReduced && (
              <>
                <motion.circle
                  cx="212"
                  cy="96"
                  r="10"
                  stroke={theme.coverBg}
                  strokeWidth="2"
                  fill="none"
                  animate={{ r: [10, 38], opacity: [0.7, 0] }}
                  transition={{ duration: 2.4, repeat: Infinity, ease: 'easeOut' }}
                />
                <motion.circle
                  cx="212"
                  cy="96"
                  r="10"
                  stroke={theme.accent}
                  strokeWidth="1.8"
                  fill="none"
                  animate={{ r: [10, 38], opacity: [0.65, 0] }}
                  transition={{ duration: 2.4, delay: 1.2, repeat: Infinity, ease: 'easeOut' }}
                />
              </>
            )}

            {/* Venue shadow oval */}
            <ellipse cx="212" cy="98" rx="9" ry="4" fill="#2A0B14" fillOpacity="0.28" />
          </svg>

          {/* Pulsing 3D Gold Location Pin centered above radar beacon */}
          <motion.div
            animate={prefersReduced ? undefined : { y: [0, -6, 0] }}
            transition={
              prefersReduced
                ? undefined
                : { duration: 2.1, repeat: Infinity, ease: 'easeInOut' }
            }
            className="pointer-events-none absolute top-[44%] left-1/2 -translate-x-1/2 -translate-y-full flex flex-col items-center"
          >
            <div
              className="w-12 h-12 rounded-full flex items-center justify-center border-2 shadow-[0_10px_22px_rgba(42,11,20,0.45)]"
              style={{
                background: `linear-gradient(145deg, #FFF3D1 0%, ${theme.accent} 55%, #9B6E22 100%)`,
                borderColor: '#FFFDF8',
              }}
            >
              <MapPin className="w-6 h-6" style={{ color: theme.coverBgDeep }} />
            </div>
            <div
              className="w-2.5 h-2.5 rotate-45 -mt-1.5 border-r border-b"
              style={{
                backgroundColor: '#9B6E22',
                borderColor: '#FFFDF8',
              }}
            />
          </motion.div>

          {/* Subtle corner map chip */}
          <span
            className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-[0.16em] backdrop-blur-xs border shadow-xs"
            style={{
              backgroundColor: 'rgba(255,253,248,0.88)',
              borderColor: `${theme.accent}88`,
              color: theme.coverBgDeep,
            }}
          >
            <Navigation className="w-3 h-3" style={{ color: theme.coverBg }} />
            <span>Royal Venue Map</span>
          </span>
        </div>

        {/* Venue Details & Prominent Full-Width Navigation CTA */}
        <div className="p-6 sm:p-7 text-center space-y-4 text-[#FFF9F0]">
          <div className="space-y-1.5">
            <p
              className="text-[10px] font-semibold uppercase tracking-[0.28em]"
              style={{ color: theme.accentSoft }}
            >
              The Wedding Venue
            </p>
            <h3
              className="text-2xl sm:text-3xl font-bold leading-snug"
              style={{ fontFamily: '"Playfair Display", Georgia, serif', textWrap: 'balance' }}
            >
              {venueName}
            </h3>
            <p className="text-xs opacity-85 max-w-sm mx-auto leading-relaxed">
              {venueAddress}
            </p>
          </div>

          <a
            href={safeMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full text-xs sm:text-sm font-bold uppercase tracking-[0.16em] transition-transform active:scale-[0.98] hover:opacity-95 shadow-lg"
            style={{
              background: `linear-gradient(135deg, #FFF2CF 0%, ${theme.accent} 58%, #B28233 100%)`,
              color: theme.coverBgDeep,
            }}
          >
            <Navigation className="w-4 h-4 shrink-0" />
            <span>Navigate via Google Maps</span>
          </a>

          {contactLine && (
            <p className="text-[11px] opacity-80 pt-0.5">{contactLine}</p>
          )}
        </div>
      </div>
    </section>
  );
};
