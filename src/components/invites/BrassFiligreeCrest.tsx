import React, { useId } from 'react';
import { motion, useReducedMotion } from 'motion/react';

/**
 * Museum-grade Antiqued Brass Metal Medallion & Filigree Arch Artwork.
 * Renders a symmetrical 16-petal sacred lotus + royal kalash centerpiece
 * inside a concentric hammered-brass ring, flanked by Mughal scroll vines,
 * delicate paisleys, and tapered ornamental finials with a gentle metallic
 * light-sweep shimmer across the relief.
 */
export const BrassFiligreeCrest: React.FC<{ className?: string }> = ({
  className = '',
}) => {
  const prefersReduced = useReducedMotion();
  const uid = useId().replace(/:/g, '');
  const brassMainId = `brass-main-${uid}`;
  const brassDarkId = `brass-dark-${uid}`;
  const brassLightId = `brass-light-${uid}`;
  const brassSheenId = `brass-sheen-${uid}`;
  const medallionClipId = `brass-clip-${uid}`;

  const outerPetals = Array.from({ length: 16 }, (_, i) => i * 22.5);
  const innerPetals = Array.from({ length: 8 }, (_, i) => i * 45 + 22.5);
  const beadedDots = Array.from({ length: 32 }, (_, i) => {
    const angle = (i * Math.PI * 2) / 32;
    return {
      x: 200 + Math.cos(angle) * 44.5,
      y: 64 + Math.sin(angle) * 44.5,
    };
  });

  return (
    <div
      aria-hidden="true"
      className={`relative w-full max-w-[280px] sm:max-w-[340px] mx-auto pt-6 pb-4 px-2 select-none ${className}`}
    >
      <svg
        viewBox="0 0 400 128"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-auto drop-shadow-[0_4px_10px_rgba(140,98,38,0.22)]"
      >
        <defs>
          {/* Primary antiqued brass metallic gradient */}
          <linearGradient id={brassMainId} x1="0" y1="0" x2="400" y2="128" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#8C6226" />
            <stop offset="22%" stopColor="#D4AF37" />
            <stop offset="44%" stopColor="#F5E0A3" />
            <stop offset="68%" stopColor="#C49A3A" />
            <stop offset="86%" stopColor="#9A6E28" />
            <stop offset="100%" stopColor="#7C541C" />
          </linearGradient>

          {/* Deeper engraved bevel brass gradient */}
          <linearGradient id={brassDarkId} x1="0" y1="0" x2="0" y2="128" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#A67A30" />
            <stop offset="50%" stopColor="#7A521B" />
            <stop offset="100%" stopColor="#B88E38" />
          </linearGradient>

          {/* Highlight rim gradient for lotus & finial relief */}
          <linearGradient id={brassLightId} x1="150" y1="18" x2="250" y2="112" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F8E7B5" />
            <stop offset="42%" stopColor="#D8B24C" />
            <stop offset="100%" stopColor="#8C6226" />
          </linearGradient>

          {/* Animated metallic sheen sweep */}
          <linearGradient id={brassSheenId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#F5E0A3" stopOpacity="0" />
            <stop offset="48%" stopColor="#FFF7DC" stopOpacity="0.65" />
            <stop offset="56%" stopColor="#F5E0A3" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#F5E0A3" stopOpacity="0" />
          </linearGradient>

          <clipPath id={medallionClipId}>
            <circle cx="200" cy="64" r="49" />
          </clipPath>
        </defs>

        {/* Subtle arched antique filigree crown behind centerpiece */}
        <path
          d="M126 64 C144 26, 174 10, 200 6 C226 10, 256 26, 274 64"
          stroke={`url(#${brassDarkId})`}
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeOpacity="0.72"
        />
        <path
          d="M136 64 C152 31, 176 16, 200 12 C224 16, 248 31, 264 64"
          stroke={`url(#${brassMainId})`}
          strokeWidth="0.9"
          strokeDasharray="2.5 2.5"
          strokeLinecap="round"
        />
        {/* Crown apex lotus bud finial */}
        <path
          d="M200 2 C202.5 5.5, 204 8.5, 200 11.5 C196 8.5, 197.5 5.5, 200 2 Z"
          fill={`url(#${brassLightId})`}
          stroke="#7A521B"
          strokeWidth="0.6"
        />

        {/* Lower complementary filigree crescent cradle */}
        <path
          d="M132 70 C152 104, 178 118, 200 121 C222 118, 248 104, 268 70"
          stroke={`url(#${brassDarkId})`}
          strokeWidth="1.05"
          strokeLinecap="round"
          strokeOpacity="0.65"
        />
        <circle cx="200" cy="122" r="2.2" fill={`url(#${brassLightId})`} stroke="#7A521B" strokeWidth="0.5" />

        {/* =====================================================
            SYMMETRICAL LEFT & RIGHT MUGHAL VINE FILIGREE WINGS
            ===================================================== */}
        {[false, true].map((mirrored) => (
          <g
            key={mirrored ? 'right' : 'left'}
            transform={mirrored ? 'translate(400,0) scale(-1,1)' : undefined}
          >
            {/* Primary graceful tapering vine spine */}
            <path
              d="M150 64 C132 64, 118 46, 94 52 C72 57, 60 72, 40 65 C28 61, 20 62, 12 64"
              stroke={`url(#${brassMainId})`}
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            {/* Engraved inner hairline echo */}
            <path
              d="M148 64 C130 64, 117 48.5, 95 54 C74 59, 62 73, 42 66.5 C30 62.5, 21 63.2, 14 64"
              stroke="#FFF2C7"
              strokeWidth="0.55"
              strokeOpacity="0.62"
              strokeLinecap="round"
            />

            {/* Upper sweeping scroll curl */}
            <path
              d="M136 53 C122 33, 98 28, 86 41 C80 47.5, 86 54, 92 50 C96 47.5, 94 42.5, 90 43.5"
              stroke={`url(#${brassMainId})`}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            {/* Lower sweeping scroll curl */}
            <path
              d="M136 75 C122 95, 98 100, 86 87 C80 80.5, 86 74, 92 78 C96 80.5, 94 85.5, 90 84.5"
              stroke={`url(#${brassMainId})`}
              strokeWidth="1.5"
              strokeLinecap="round"
            />

            {/* Inner secondary vine tendril */}
            <path
              d="M78 58 C68 42, 52 40, 44 49 C39 54.5, 44 60, 49 56.5"
              stroke={`url(#${brassDarkId})`}
              strokeWidth="1.15"
              strokeLinecap="round"
            />
            <path
              d="M76 70 C67 84, 52 86, 44 78 C39.5 73.5, 44 69, 49 71.5"
              stroke={`url(#${brassDarkId})`}
              strokeWidth="1.15"
              strokeLinecap="round"
            />

            {/* Paisley / Mango leaf ornament nestled near medallion */}
            <path
              d="M144 64 C132 54, 118 55, 112 64 C118 73, 132 74, 144 64 Z"
              fill={`url(#${brassLightId})`}
              fillOpacity="0.88"
              stroke="#7A521B"
              strokeWidth="0.7"
            />
            <path
              d="M138 64 C130 59, 122 60, 118 64 C122 68, 130 69, 138 64 Z"
              fill="none"
              stroke="#7A521B"
              strokeWidth="0.55"
              strokeOpacity="0.7"
            />

            {/* Floral accent buds */}
            <path
              d="M110 38 C105 32, 99 31, 95 36 C100 39, 105 40, 110 38 Z"
              fill={`url(#${brassMainId})`}
              stroke="#7A521B"
              strokeWidth="0.45"
            />
            <path
              d="M110 90 C105 96, 99 97, 95 92 C100 89, 105 88, 110 90 Z"
              fill={`url(#${brassMainId})`}
              stroke="#7A521B"
              strokeWidth="0.45"
            />
            <path
              d="M66 50 C62 44, 56 44, 53 49 C57 52, 62 52, 66 50 Z"
              fill={`url(#${brassLightId})`}
              stroke="#7A521B"
              strokeWidth="0.45"
            />
            <path
              d="M66 78 C62 84, 56 84, 53 79 C57 76, 62 76, 66 78 Z"
              fill={`url(#${brassLightId})`}
              stroke="#7A521B"
              strokeWidth="0.45"
            />

            {/* Delicate dotted brass pearl accents */}
            <circle cx="101" cy="64" r="2.1" fill={`url(#${brassLightId})`} stroke="#7A521B" strokeWidth="0.5" />
            <circle cx="71" cy="64" r="1.75" fill={`url(#${brassLightId})`} stroke="#7A521B" strokeWidth="0.45" />
            <circle cx="34" cy="57" r="1.35" fill={`url(#${brassMainId})`} />
            <circle cx="34" cy="71" r="1.35" fill={`url(#${brassMainId})`} />

            {/* Tapered lotus-spear ornamental outer finial */}
            <path
              d="M27 64 C21 58.5, 13 59, 6 64 C13 69, 21 69.5, 27 64 Z"
              fill={`url(#${brassLightId})`}
              stroke="#7A521B"
              strokeWidth="0.65"
            />
            <circle cx="3.5" cy="64" r="1.7" fill={`url(#${brassMainId})`} stroke="#7A521B" strokeWidth="0.4" />
          </g>
        ))}

        {/* =====================================================
            CENTERPIECE: CONCENTRIC HAMMERED-BRASS MEDALLION
            ===================================================== */}
        <circle
          cx="200"
          cy="64"
          r="49"
          fill="#FAF3E8"
          stroke={`url(#${brassMainId})`}
          strokeWidth="2.8"
        />
        <circle
          cx="200"
          cy="64"
          r="47.5"
          stroke="#7A521B"
          strokeWidth="0.65"
          strokeOpacity="0.6"
        />
        <circle
          cx="200"
          cy="64"
          r="41.5"
          stroke={`url(#${brassDarkId})`}
          strokeWidth="1.2"
        />
        {/* 32 Hammered-brass beaded rim studs */}
        {beadedDots.map((pt, i) => (
          <circle
            key={i}
            cx={pt.x}
            cy={pt.y}
            r={i % 2 === 0 ? 1.15 : 0.78}
            fill={`url(#${brassLightId})`}
            stroke="#7A521B"
            strokeWidth="0.28"
          />
        ))}

        {/* 16-Petal Sacred Lotus Mandala */}
        <g transform="translate(200, 64)">
          {outerPetals.map((deg) => (
            <g key={`op-${deg}`} transform={`rotate(${deg})`}>
              <path
                d="M0 -39.5 C4.2 -32, 4.6 -23, 0 -17.5 C-4.6 -23, -4.2 -32, 0 -39.5 Z"
                fill={`url(#${brassLightId})`}
                fillOpacity="0.88"
                stroke="#7A521B"
                strokeWidth="0.6"
                strokeLinejoin="round"
              />
              <path
                d="M0 -35 L0 -21"
                stroke="#FFF3CA"
                strokeWidth="0.45"
                strokeOpacity="0.65"
              />
            </g>
          ))}

          {/* 8-Petal Inner Paisley Relief Ring */}
          {innerPetals.map((deg) => (
            <g key={`ip-${deg}`} transform={`rotate(${deg})`}>
              <path
                d="M0 -28 C3.4 -23, 3.2 -17.5, 0 -14 C-3.2 -17.5, -3.4 -23, 0 -28 Z"
                fill={`url(#${brassMainId})`}
                stroke="#7A521B"
                strokeWidth="0.55"
              />
            </g>
          ))}
        </g>

        {/* Central Engraved Ring & Royal Kalash Vessel */}
        <circle
          cx="200"
          cy="64"
          r="19.5"
          fill="#FAF3E8"
          stroke={`url(#${brassMainId})`}
          strokeWidth="1.9"
        />
        <circle
          cx="200"
          cy="64"
          r="16.5"
          stroke="#8C6226"
          strokeWidth="0.6"
          strokeDasharray="1.8 2"
        />

        {/* Sacred Royal Kalash & Coconut with Mango Leaves */}
        <g>
          {/* Side mango leaves */}
          <path
            d="M200 58 C194 55, 190 52, 189 48.5 C193 49, 197 52, 200 58 Z"
            fill={`url(#${brassMainId})`}
            stroke="#7A521B"
            strokeWidth="0.55"
          />
          <path
            d="M200 58 C206 55, 210 52, 211 48.5 C207 49, 203 52, 200 58 Z"
            fill={`url(#${brassMainId})`}
            stroke="#7A521B"
            strokeWidth="0.55"
          />
          {/* Sacred coconut crown */}
          <path
            d="M200 48.5 C203.2 50.5, 204.2 54.5, 200 57.5 C195.8 54.5, 196.8 50.5, 200 48.5 Z"
            fill={`url(#${brassLightId})`}
            stroke="#7A521B"
            strokeWidth="0.65"
          />
          {/* Kalash rim neck */}
          <path
            d="M194 58 H206 C206 59.5, 204.8 60.5, 203.6 60.8 H196.4 C195.2 60.5, 194 59.5, 194 58 Z"
            fill={`url(#${brassDarkId})`}
            stroke="#7A521B"
            strokeWidth="0.55"
          />
          {/* Kalash rounded brass body */}
          <path
            d="M196.4 60.8 C190.5 63.5, 189.2 71.5, 194.2 75.8 C197.2 78.2, 202.8 78.2, 205.8 75.8 C210.8 71.5, 209.5 63.5, 203.6 60.8 Z"
            fill={`url(#${brassLightId})`}
            stroke="#7A521B"
            strokeWidth="0.7"
          />
          {/* Engraved center motif dot & decorative band */}
          <path
            d="M191.8 68.2 Q200 71.2 208.2 68.2"
            stroke="#7A521B"
            strokeWidth="0.65"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="200" cy="65.2" r="1.4" fill="#7A521B" />
          {/* Pedestal base */}
          <path
            d="M195 77.2 H205 L206 79.4 H194 L195 77.2 Z"
            fill={`url(#${brassDarkId})`}
            stroke="#7A521B"
            strokeWidth="0.45"
          />
        </g>

        {/* Subtle slow ambient metallic sheen sweep across the brass medallion */}
        {!prefersReduced && (
          <g clipPath={`url(#${medallionClipId})`}>
            <motion.rect
              x="120"
              y="10"
              width="52"
              height="108"
              fill={`url(#${brassSheenId})`}
              initial={{ x: -70 }}
              animate={{ x: 180 }}
              transition={{
                duration: 3.4,
                repeat: Infinity,
                repeatDelay: 2.8,
                ease: 'easeInOut',
              }}
              style={{ mixBlendMode: 'soft-light' }}
            />
          </g>
        )}
      </svg>
    </div>
  );
};
