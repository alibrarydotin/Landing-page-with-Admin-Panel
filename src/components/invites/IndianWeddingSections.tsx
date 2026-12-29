import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  WeddingBalManuharSection,
  WeddingFamilyWelcomeSection,
  WeddingInviteThemePreset,
  WeddingLovingMemorySection,
} from '../../types/weddingInvite';

/** Removes Devanagari glyphs (e.g. from legacy saved docs) and tidies leading separators. */
function cleanEnglishLabel(raw: string | undefined, fallback: string): string {
  const cleaned = (raw || '')
    .replace(/[\u0900-\u097F]+/g, '')
    .replace(/^[\s·•—–\-:]+|[\s·•—–\-:]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned || fallback;
}

/** Serene animated brass Diya & lotus aura icon for In Loving Memory */
const AnimatedDiyaLotusIcon: React.FC<{ accent: string; primary: string }> = ({
  accent,
  primary,
}) => {
  const prefersReduced = useReducedMotion();

  return (
    <div className="relative w-16 h-16 mx-auto flex items-center justify-center">
      {!prefersReduced && (
        <motion.span
          aria-hidden="true"
          animate={{ scale: [0.92, 1.18, 0.92], opacity: [0.22, 0.48, 0.22] }}
          transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute inset-0 rounded-full blur-md"
          style={{
            background: `radial-gradient(circle, #F9DC82 0%, ${accent}88 48%, transparent 72%)`,
          }}
        />
      )}
      <svg
        viewBox="0 0 64 64"
        className="relative w-14 h-14"
        fill="none"
        aria-hidden="true"
      >
        {/* Subtle lotus halo petals */}
        <path
          d="M32 50 C20 50 12 43 10 35 C18 37 25 40 32 45 C39 40 46 37 54 35 C52 43 44 50 32 50 Z"
          stroke={accent}
          strokeWidth="1.2"
          fill={accent}
          fillOpacity="0.16"
        />
        {/* Brass Diya lamp bowl */}
        <path
          d="M16 37 H48 C46 46 39 50 32 50 C25 50 18 46 16 37 Z"
          stroke={primary}
          strokeWidth="1.4"
          fill={accent}
          fillOpacity="0.34"
        />
        <path
          d="M14 37 H50"
          stroke={accent}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        {/* Warm flickering flame */}
        <motion.path
          d="M32 14 C37 22 40 27 37 33 C35 36 29 36 27 33 C24 27 27 22 32 14 Z"
          fill="#F6C853"
          stroke="#C97E18"
          strokeWidth="1.1"
          style={{ transformOrigin: '32px 35px' }}
          animate={
            prefersReduced
              ? undefined
              : { scaleY: [1, 1.12, 0.96, 1.08, 1], scaleX: [1, 0.94, 1.04, 0.98, 1] }
          }
          transition={
            prefersReduced
              ? undefined
              : { duration: 2.2, repeat: Infinity, ease: 'easeInOut' }
          }
        />
        <path
          d="M32 21 C34.5 26 35 29.5 32 32.5 C29 29.5 29.5 26 32 21 Z"
          fill="#FFF7D8"
        />
      </svg>
    </div>
  );
};

/** Cute playful animated illustration for Bal-Manuhar (garland swing & confetti hearts) */
const CuteBalManuharIllustration: React.FC<{ accent: string; primary: string }> = ({
  accent,
  primary,
}) => {
  const prefersReduced = useReducedMotion();

  return (
    <div className="relative w-20 h-16 mx-auto flex items-center justify-center">
      <svg
        viewBox="0 0 88 68"
        className="w-20 h-16"
        fill="none"
        aria-hidden="true"
      >
        {/* Soft floral bunting arch */}
        <path
          d="M10 18 Q44 38 78 18"
          stroke={accent}
          strokeWidth="1.5"
          strokeDasharray="3 3"
          strokeLinecap="round"
        />
        {/* Marigold tassels along arch */}
        <circle cx="24" cy="24" r="3.2" fill="#F2B84B" fillOpacity="0.8" />
        <circle cx="64" cy="24" r="3.2" fill="#E397A4" fillOpacity="0.8" />
        <circle cx="44" cy="29" r="3.6" fill={accent} fillOpacity="0.9" />

        {/* Central bouncing heart */}
        <motion.path
          d="M44 58 C44 58 26 46 26 35 C26 29.8 30.2 26 35.2 26 C38.8 26 42 28.1 44 31 C46 28.1 49.2 26 52.8 26 C57.8 26 62 29.8 62 35 C62 46 44 58 44 58 Z"
          fill={primary}
          fillOpacity="0.14"
          stroke={primary}
          strokeWidth="1.6"
          strokeLinejoin="round"
          style={{ transformOrigin: '44px 42px' }}
          animate={prefersReduced ? undefined : { scale: [1, 1.07, 1], y: [0, -2, 0] }}
          transition={
            prefersReduced
              ? undefined
              : { duration: 2.6, repeat: Infinity, ease: 'easeInOut' }
          }
        />

        {/* Little inner gold heart */}
        <motion.path
          d="M44 49 C44 49 35 43 35 37.5 C35 34.8 37.1 33 39.5 33 C41.4 33 43.1 34.1 44 35.6 C44.9 34.1 46.6 33 48.5 33 C50.9 33 53 34.8 53 37.5 C53 43 44 49 44 49 Z"
          fill={accent}
          fillOpacity="0.82"
          style={{ transformOrigin: '44px 41px' }}
          animate={prefersReduced ? undefined : { scale: [0.95, 1.08, 0.95] }}
          transition={
            prefersReduced
              ? undefined
              : { duration: 2.6, repeat: Infinity, ease: 'easeInOut', delay: 0.25 }
          }
        />

        {/* Twinkling confetti sparkles */}
        <motion.circle
          cx="18"
          cy="44"
          r="2.2"
          fill="#E5A323"
          animate={prefersReduced ? undefined : { opacity: [0.4, 1, 0.4], y: [0, -3, 0] }}
          transition={prefersReduced ? undefined : { duration: 2.1, repeat: Infinity }}
        />
        <motion.circle
          cx="70"
          cy="41"
          r="2.5"
          fill="#C97888"
          animate={prefersReduced ? undefined : { opacity: [0.4, 1, 0.4], y: [0, -4, 0] }}
          transition={
            prefersReduced ? undefined : { duration: 2.4, repeat: Infinity, delay: 0.5 }
          }
        />
        <motion.path
          d="M15 30 L17 34 L21 35 L17 36 L15 40 L13 36 L9 35 L13 34 Z"
          fill={accent}
          fillOpacity="0.7"
          animate={prefersReduced ? undefined : { scale: [0.85, 1.15, 0.85] }}
          transition={prefersReduced ? undefined : { duration: 2.8, repeat: Infinity }}
          style={{ transformOrigin: '15px 35px' }}
        />
        <motion.path
          d="M73 28 L74.6 31.4 L78 32.5 L74.6 33.6 L73 37 L71.4 33.6 L68 32.5 L71.4 31.4 Z"
          fill={accent}
          fillOpacity="0.75"
          animate={prefersReduced ? undefined : { scale: [1.1, 0.85, 1.1] }}
          transition={prefersReduced ? undefined : { duration: 3, repeat: Infinity }}
          style={{ transformOrigin: '73px 32.5px' }}
        />
      </svg>
    </div>
  );
};

/** 1. In Loving Memory Card (Hidden automatically when disabled or blank) */
export const InLovingMemoryCard: React.FC<{
  section?: WeddingLovingMemorySection;
  theme: WeddingInviteThemePreset;
}> = ({ section, theme }) => {
  if (!section || !section.enabled || !section.eldersText.trim()) return null;

  const lines = section.eldersText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  return (
    <section className="px-4 sm:px-6 py-6">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.25 }}
        transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        className="max-w-lg mx-auto rounded-[28px] p-7 sm:p-8 text-center border relative overflow-hidden shadow-[0_18px_46px_-24px_rgba(36,18,12,0.28)] transition-[background-color,border-color,color] duration-[1200ms] ease-in-out"
        style={{
          backgroundColor: '#FFFDF8',
          borderColor: `${theme.accent}AA`,
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2.5 rounded-[20px] border transition-colors duration-[1200ms] ease-in-out"
          style={{ borderColor: `${theme.accent}44` }}
        />

        <div className="relative space-y-3">
          <AnimatedDiyaLotusIcon accent={theme.accent} primary={theme.coverBg} />

          <div className="space-y-1">
            <p
              className="text-[10px] font-semibold uppercase tracking-[0.28em] transition-colors duration-[1200ms] ease-in-out"
              style={{ color: theme.coverBg }}
            >
              {section.subheading || 'With Eternal Blessings From Above'}
            </p>
            <h3
              className="text-2xl sm:text-[26px] font-bold"
              style={{
                fontFamily: '"Playfair Display", Georgia, serif',
                color: theme.ink,
              }}
            >
              {section.heading || 'In Loving Memory'}
            </h3>
          </div>

          <div
            className="w-16 h-px mx-auto opacity-70"
            style={{ backgroundColor: theme.accent }}
          />

          <div className="space-y-1.5 pt-1">
            {lines.map((line, idx) => (
              <p
                key={idx}
                className="text-sm sm:text-base italic leading-relaxed"
                style={{
                  fontFamily: '"Playfair Display", Georgia, serif',
                  color: theme.ink,
                }}
              >
                {line}
              </p>
            ))}
          </div>

          <p className="text-[11px] pt-1 opacity-75" style={{ color: theme.inkMuted }}>
            IN LOVING MEMORY · WITH ETERNAL BLESSINGS FROM ABOVE
          </p>
        </div>
      </motion.div>
    </section>
  );
};

/** 2. Warm Family Welcome Two-Column Royal Crest Card */
export const FamilyWelcomeCard: React.FC<{
  section?: WeddingFamilyWelcomeSection;
  theme: WeddingInviteThemePreset;
}> = ({ section, theme }) => {
  if (!section || !section.enabled) return null;
  const groomLines = (section.groomSideRelatives || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const brideLines = (section.brideSideRelatives || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (groomLines.length === 0 && brideLines.length === 0) return null;

  return (
    <section className="px-4 sm:px-6 py-6">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        className="max-w-2xl mx-auto rounded-[28px] p-6 sm:p-8 border shadow-[0_20px_50px_-28px_rgba(36,18,12,0.3)] relative overflow-hidden transition-[background-color,border-color,color] duration-[1200ms] ease-in-out"
        style={{
          backgroundColor: '#FFFDF9',
          borderColor: `${theme.accent}99`,
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2.5 rounded-[20px] border transition-colors duration-[1200ms] ease-in-out"
          style={{ borderColor: `${theme.accent}3D` }}
        />

        <div className="relative text-center space-y-1.5 mb-6">
          <p
            className="text-[10px] font-semibold uppercase tracking-[0.28em] transition-colors duration-[1200ms] ease-in-out"
            style={{ color: theme.coverBg }}
          >
            WITH WARMEST REGARDS &amp; HOSPITALITY
          </p>
          <h3
            className="text-2xl sm:text-3xl font-bold"
            style={{
              fontFamily: '"Playfair Display", Georgia, serif',
              color: theme.ink,
              textWrap: 'balance',
            }}
          >
            {cleanEnglishLabel(section.heading, 'Warm Family Welcome')}
          </h3>
        </div>

        <div className="relative grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-0 items-start">
          {/* Groom's Side */}
          <div className="sm:pr-7 text-center sm:text-right space-y-2">
            <h4
              className="text-sm font-bold uppercase tracking-[0.12em] transition-colors duration-[1200ms] ease-in-out"
              style={{ color: theme.coverBg }}
            >
              {section.groomSideLabel || "Groom's Family & Relatives"}
            </h4>
            <div className="space-y-1.5">
              {groomLines.map((line, i) => (
                <p
                  key={i}
                  className="text-xs sm:text-[13px] leading-relaxed"
                  style={{ color: theme.inkMuted }}
                >
                  {line}
                </p>
              ))}
            </div>
          </div>

          {/* Centered vertical gold divider on tablet/desktop */}
          <div
            aria-hidden="true"
            className="hidden sm:block absolute top-1 bottom-1 left-1/2 -translate-x-1/2 w-px transition-colors duration-[1200ms] ease-in-out"
            style={{ backgroundColor: `${theme.accent}66` }}
          />
          <span
            aria-hidden="true"
            className="hidden sm:block absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rotate-45 border transition-colors duration-[1200ms] ease-in-out"
            style={{
              backgroundColor: '#FFFDF9',
              borderColor: theme.accent,
            }}
          />

          {/* Mobile hairline divider */}
          <div
            aria-hidden="true"
            className="sm:hidden h-px w-24 mx-auto opacity-60"
            style={{ backgroundColor: theme.accent }}
          />

          {/* Bride's Side */}
          <div className="sm:pl-7 text-center sm:text-left space-y-2">
            <h4
              className="text-sm font-bold uppercase tracking-[0.12em] transition-colors duration-[1200ms] ease-in-out"
              style={{ color: theme.coverBg }}
            >
              {section.brideSideLabel || "Bride's Family & Relatives"}
            </h4>
            <div className="space-y-1.5">
              {brideLines.map((line, i) => (
                <p
                  key={i}
                  className="text-xs sm:text-[13px] leading-relaxed"
                  style={{ color: theme.inkMuted }}
                >
                  {line}
                </p>
              ))}
            </div>
          </div>
        </div>
      </motion.div>
    </section>
  );
};

/** 3. Cute Kids' Invitation (Little Hearts Invite Card) */
export const BalManuharCard: React.FC<{
  section?: WeddingBalManuharSection;
  theme: WeddingInviteThemePreset;
}> = ({ section, theme }) => {
  if (!section || !section.enabled) return null;
  if (!section.quote.trim() && !section.kidsNames.trim()) return null;

  return (
    <section className="px-4 sm:px-6 py-6">
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        whileInView={{ opacity: 1, y: 0, scale: 1 }}
        viewport={{ once: true, amount: 0.25 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="max-w-lg mx-auto rounded-[28px] p-7 sm:p-8 text-center border relative overflow-hidden shadow-[0_20px_48px_-26px_rgba(122,62,72,0.28)] transition-[background-color,border-color,color] duration-[1200ms] ease-in-out"
        style={{
          background: `linear-gradient(155deg, #FFF9F3 0%, ${theme.surfaceAlt} 100%)`,
          borderColor: `${theme.accent}BB`,
        }}
      >
        {/* Soft dashed boutique inner frame */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2.5 rounded-[20px] border border-dashed transition-colors duration-[1200ms] ease-in-out"
          style={{ borderColor: `${theme.accent}88` }}
        />

        <div className="relative space-y-3">
          <CuteBalManuharIllustration accent={theme.accent} primary={theme.coverBg} />

          <div className="space-y-1">
            <p
              className="text-[10px] font-semibold uppercase tracking-[0.28em] transition-colors duration-[1200ms] ease-in-out"
              style={{ color: theme.coverBg }}
            >
              {cleanEnglishLabel(section.heading, 'LITTLE HEARTS INVITE')}
            </p>
          </div>

          {section.quote.trim() && (
            <blockquote
              className="text-xl sm:text-2xl italic font-semibold leading-snug max-w-sm mx-auto"
              style={{
                fontFamily: '"Playfair Display", Georgia, serif',
                color: theme.ink,
                textWrap: 'balance',
              }}
            >
              “{section.quote.trim()}”
            </blockquote>
          )}

          {section.kidsNames.trim() && (
            <div className="pt-2 space-y-0.5">
              <p
                className="text-[10px] uppercase tracking-[0.24em] font-semibold"
                style={{ color: theme.inkMuted }}
              >
                With lots of love from
              </p>
              <p
                className="text-sm sm:text-base font-bold transition-colors duration-[1200ms] ease-in-out"
                style={{
                  color: theme.coverBg,
                  fontFamily: '"Playfair Display", Georgia, serif',
                }}
              >
                {section.kidsNames.trim()}
              </p>
            </div>
          )}
        </div>
      </motion.div>
    </section>
  );
};
