import React from 'react';
import { WeddingSpiritualEmblemId } from '../../types/weddingInvite';

export interface SacredEmblemOption {
  id: WeddingSpiritualEmblemId;
  label: string;
  primaryLine: string;
  secondaryLine: string;
}

export const SACRED_EMBLEM_OPTIONS: SacredEmblemOption[] = [
  {
    id: 'ganesha',
    label: 'Hindu · Ganesha',
    primaryLine: '|| श्री गणेशाय नमः ||',
    secondaryLine: 'With Divine Blessings of Lord Ganesha',
  },
  {
    id: 'bismillah',
    label: 'Islamic · Bismillah',
    primaryLine: 'Bismillah-ir-Rahman-ir-Rahim',
    secondaryLine: 'In the Name of Allah, the Most Gracious, the Most Merciful',
  },
  {
    id: 'ik-onkar',
    label: 'Sikh · Ik Onkar',
    primaryLine: 'Ik Onkar · Satnam Sri Waheguru',
    secondaryLine: "Ik Onkar · With Waheguru's Grace",
  },
  {
    id: 'cross',
    label: 'Christian · Cross',
    primaryLine: 'Two Souls, One Blessing',
    secondaryLine: 'Joined in Love, Grace & Eternal Faith',
  },
  {
    id: 'jain',
    label: 'Jain · Lotus & Pratik',
    primaryLine: 'Jai Jinendra',
    secondaryLine: 'Ahimsa Parmo Dharmah · Blessed in Serenity',
  },
  {
    id: 'none',
    label: 'None / Minimal',
    primaryLine: '',
    secondaryLine: '',
  },
];

export const SacredEmblemIcon: React.FC<{
  emblemId: WeddingSpiritualEmblemId;
  color: string;
  sizeClass?: string;
}> = ({ emblemId, color, sizeClass = 'w-11 h-11' }) => {
  if (emblemId === 'none') return null;

  if (emblemId === 'ganesha') {
    // Intricate fine-line gold-foil Lord Ganesha crest inside delicate aura arc
    return (
      <svg viewBox="0 0 72 72" fill="none" className={sizeClass} aria-hidden="true">
        <circle cx="36" cy="36" r="31" stroke={color} strokeWidth="0.9" strokeOpacity="0.45" />
        <circle cx="36" cy="36" r="27" stroke={color} strokeWidth="0.7" strokeDasharray="2 3" strokeOpacity="0.6" />
        {/* Crown (Mukut) */}
        <path
          d="M28 21 L32 14 L36 17 L40 14 L44 21 Z"
          stroke={color}
          strokeWidth="1.4"
          strokeLinejoin="round"
          fill={color}
          fillOpacity="0.14"
        />
        <circle cx="36" cy="11.5" r="1.4" fill={color} />
        {/* Forehead tilak & gentle ears */}
        <path
          d="M25 26 C18 24 14 29 16 36 C17 40 21 41 25 38"
          stroke={color}
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <path
          d="M47 26 C54 24 58 29 56 36 C55 40 51 41 47 38"
          stroke={color}
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        {/* Brow & serene eyes */}
        <path d="M27 25 C31 22 41 22 45 25" stroke={color} strokeWidth="1.25" strokeLinecap="round" />
        <path d="M36 23.5 V28.5" stroke={color} strokeWidth="1.3" strokeLinecap="round" />
        <path d="M34 26 H38" stroke={color} strokeWidth="1" strokeLinecap="round" />
        <path d="M28 31 C29.5 32.2 31.5 32.2 33 31" stroke={color} strokeWidth="1.2" strokeLinecap="round" />
        <path d="M39 31 C40.5 32.2 42.5 32.2 44 31" stroke={color} strokeWidth="1.2" strokeLinecap="round" />
        {/* Graceful curved trunk */}
        <path
          d="M36 29 C35.5 36 33 41 34 47 C35 51.5 40.5 52 42.5 48 C44 45 41.5 42.5 39.5 43.8"
          stroke={color}
          strokeWidth="1.65"
          strokeLinecap="round"
        />
        {/* Tusks */}
        <path d="M31.5 39 L28 42.5" stroke={color} strokeWidth="1.25" strokeLinecap="round" />
        <path d="M40.5 39 L43.2 41.2" stroke={color} strokeWidth="1.25" strokeLinecap="round" />
        {/* Base lotus arc */}
        <path
          d="M22 54 C28 58 44 58 50 54"
          stroke={color}
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeOpacity="0.8"
        />
        <circle cx="36" cy="59" r="1.3" fill={color} />
      </svg>
    );
  }

  if (emblemId === 'bismillah') {
    // Islamic Geometric Crescent, 8-Point Star & Medallion
    return (
      <svg viewBox="0 0 72 72" fill="none" className={sizeClass} aria-hidden="true">
        {/* 8-point rub-el-hizb outer geometry */}
        <rect x="17" y="17" width="38" height="38" stroke={color} strokeWidth="0.9" strokeOpacity="0.45" />
        <rect
          x="17"
          y="17"
          width="38"
          height="38"
          transform="rotate(45 36 36)"
          stroke={color}
          strokeWidth="0.9"
          strokeOpacity="0.45"
        />
        {/* Crescent moon */}
        <path
          d="M42 20 C31 20 23 28 23 38 C23 48 31 55 41 55 C45 55 49 53.5 52 51 C44.5 51.8 36 46.2 36 37.5 C36 29.2 41.8 22.8 48.5 21.3 C46.5 20.5 44.3 20 42 20 Z"
          stroke={color}
          strokeWidth="1.5"
          fill={color}
          fillOpacity="0.18"
          strokeLinejoin="round"
        />
        {/* Guiding star */}
        <path
          d="M48 26 L49.8 30.6 L54.6 31.2 L50.9 34.4 L52 39.2 L48 36.6 L44 39.2 L45.1 34.4 L41.4 31.2 L46.2 30.6 Z"
          stroke={color}
          strokeWidth="1.1"
          fill={color}
          fillOpacity="0.28"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (emblemId === 'ik-onkar') {
    // Ornate Sikh Khanda Royal Medallion
    return (
      <svg viewBox="0 0 72 72" fill="none" className={sizeClass} aria-hidden="true">
        <circle cx="36" cy="36" r="30" stroke={color} strokeWidth="0.9" strokeOpacity="0.48" />
        {/* Central Chakkar ring */}
        <circle cx="36" cy="36" r="10.5" stroke={color} strokeWidth="1.8" />
        {/* Double-edged central Khanda */}
        <path
          d="M36 12 L39 20 L37.6 54 L36 60 L34.4 54 L33 20 Z"
          stroke={color}
          strokeWidth="1.4"
          fill={color}
          fillOpacity="0.2"
          strokeLinejoin="round"
        />
        <path d="M31.5 52 H40.5" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
        {/* Left & Right curved Kirpans */}
        <path
          d="M27 50 C17 44 16 28 26 20 C21 30 22 41 30 47"
          stroke={color}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M45 50 C55 44 56 28 46 20 C51 30 50 41 42 47"
          stroke={color}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (emblemId === 'cross') {
    // Refined Gold Cross & Olive Branch Crest
    return (
      <svg viewBox="0 0 72 72" fill="none" className={sizeClass} aria-hidden="true">
        <circle cx="36" cy="36" r="30" stroke={color} strokeWidth="0.9" strokeOpacity="0.45" />
        {/* Fine gold cross */}
        <path d="M36 13 V56" stroke={color} strokeWidth="2.1" strokeLinecap="round" />
        <path d="M22 28 H50" stroke={color} strokeWidth="2.1" strokeLinecap="round" />
        <circle cx="36" cy="28" r="2.2" fill={color} />
        {/* Symmetrical olive leaves */}
        <path d="M21 48 C25 53 31 56 36 56 C41 56 47 53 51 48" stroke={color} strokeWidth="1.15" strokeLinecap="round" />
        <path d="M23 44 C19 42 18 38 19 35 C22 36 24 40 23 44 Z" stroke={color} strokeWidth="1" fill={color} fillOpacity="0.18" />
        <path d="M49 44 C53 42 54 38 53 35 C50 36 48 40 49 44 Z" stroke={color} strokeWidth="1" fill={color} fillOpacity="0.18" />
      </svg>
    );
  }

  // Jain: Sacred Lotus & Ahimsa Pratik motif
  return (
    <svg viewBox="0 0 72 72" fill="none" className={sizeClass} aria-hidden="true">
      <circle cx="36" cy="36" r="30" stroke={color} strokeWidth="0.9" strokeOpacity="0.48" />
      {/* Three dots & crescent atop (Siddhashila) */}
      <path d="M26 20 C31 24 41 24 46 20" stroke={color} strokeWidth="1.35" strokeLinecap="round" />
      <circle cx="36" cy="14" r="1.4" fill={color} />
      <circle cx="30.5" cy="17" r="1.2" fill={color} />
      <circle cx="41.5" cy="17" r="1.2" fill={color} />
      {/* Balanced symmetric swastika/pratik arms (traditional Jain) */}
      <path d="M36 26 V44 M27 35 H45" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
      <path d="M36 26 H43 M45 35 V42 M36 44 H29 M27 35 V28" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
      {/* Lotus base */}
      <path
        d="M19 49 C24 48 29 50 36 55 C43 50 48 48 53 49 C49 56 43 58 36 58 C29 58 23 56 19 49 Z"
        stroke={color}
        strokeWidth="1.25"
        fill={color}
        fillOpacity="0.18"
      />
    </svg>
  );
};

export const SacredSpiritualEmblem: React.FC<{
  emblemId?: WeddingSpiritualEmblemId;
  customLine?: string;
  color: string;
  secondaryColor: string;
  variant?: 'cover' | 'page';
}> = ({ emblemId = 'ganesha', customLine, color, secondaryColor, variant = 'cover' }) => {
  if (emblemId === 'none') return null;

  const option =
    SACRED_EMBLEM_OPTIONS.find((opt) => opt.id === emblemId) || SACRED_EMBLEM_OPTIONS[0];
  const topLine = (customLine || '').trim() || option.primaryLine;

  return (
    <div className="flex flex-col items-center text-center gap-1.5 select-none">
      <SacredEmblemIcon
        emblemId={emblemId}
        color={color}
        sizeClass={variant === 'cover' ? 'w-12 h-12 sm:w-14 sm:h-14' : 'w-11 h-11 sm:w-12 sm:h-12'}
      />
      {topLine && (
        <p
          className="text-[11px] sm:text-xs font-semibold tracking-[0.22em] uppercase"
          style={{
            color,
            fontFamily: '"Playfair Display", Georgia, serif',
          }}
        >
          {topLine}
        </p>
      )}
      {option.secondaryLine && !customLine && (
        <p
          className="text-[10px] sm:text-[11px] italic opacity-85 max-w-xs"
          style={{
            color: secondaryColor,
            fontFamily: '"Playfair Display", Georgia, serif',
          }}
        >
          {option.secondaryLine}
        </p>
      )}
    </div>
  );
};
