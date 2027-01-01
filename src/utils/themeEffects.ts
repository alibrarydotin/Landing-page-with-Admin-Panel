import React from 'react';
import {
  BackdropEffect,
  ButtonStyleEffect,
  CardElevationEffect,
  CardHoverEffect,
  HeaderStyleEffect,
  HeroMotionEffect,
  LandingThemeSettings,
  SavedThemePreset,
  ScrollRevealEffect,
} from '../types/oms';

export function normalizeHex(raw: string, fallback = '#411902'): string {
  const clean = raw.trim().replace(/^#+/, '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `#${clean.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return `#${clean
      .split('')
      .map((ch) => ch + ch)
      .join('')
      .toUpperCase()}`;
  }
  return fallback.toUpperCase();
}

export function isValidHexInput(raw: string): boolean {
  return /^#?[0-9a-fA-F]{6}$/.test(raw.trim());
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const safe = normalizeHex(hex, '#411902').slice(1);
  return {
    r: parseInt(safe.slice(0, 2), 16),
    g: parseInt(safe.slice(2, 4), 16),
    b: parseInt(safe.slice(4, 6), 16),
  };
}

function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const channels = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function getContrastBadge(ratio: number): {
  grade: 'AAA' | 'AA' | 'Low';
  colorClass: string;
} {
  if (ratio >= 7) {
    return { grade: 'AAA', colorClass: 'text-emerald-700 bg-emerald-50 border-emerald-200' };
  }
  if (ratio >= 4.5) {
    return { grade: 'AA', colorClass: 'text-amber-700 bg-amber-50 border-amber-200' };
  }
  return { grade: 'Low', colorClass: 'text-rose-700 bg-rose-50 border-rose-200' };
}

function hslToHex(h: number, s: number, l: number): string {
  const sNorm = s / 100;
  const lNorm = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sNorm * Math.min(lNorm, 1 - lNorm);
  const f = (n: number) =>
    lNorm - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const toHex = (x: number) =>
    Math.round(x * 255)
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`;
}

export function generateHarmoniousPalette(): {
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  surfaceColor: string;
  ctaColor: string;
} {
  const hue = Math.floor(Math.random() * 360);
  const accentHue = (hue + 28 + Math.floor(Math.random() * 44)) % 360;
  const primaryColor = hslToHex(hue, 58 + Math.floor(Math.random() * 24), 16 + Math.floor(Math.random() * 12));
  const secondaryColor = hslToHex(accentHue, 52 + Math.floor(Math.random() * 25), 36 + Math.floor(Math.random() * 14));
  const backgroundColor = hslToHex(hue, 32, 97);
  const ctaColor = hslToHex(accentHue, 82, 78);
  return {
    primaryColor,
    secondaryColor,
    backgroundColor,
    surfaceColor: '#FFFFFF',
    ctaColor,
  };
}

export function getCardRadiusPx(theme: LandingThemeSettings): number {
  if (typeof theme.customRadiusPx === 'number' && Number.isFinite(theme.customRadiusPx)) {
    return Math.max(0, Math.min(36, Math.round(theme.customRadiusPx)));
  }
  switch (theme.cornerStyle) {
    case 'sharp':
      return 6;
    case 'pill':
      return 26;
    case 'balanced':
    default:
      return 16;
  }
}

export function getButtonRadiusCss(theme: LandingThemeSettings): string {
  if (typeof theme.customRadiusPx === 'number' && Number.isFinite(theme.customRadiusPx)) {
    if (theme.customRadiusPx >= 24) return '9999px';
    return `${Math.max(4, Math.min(28, Math.round(theme.customRadiusPx)))}px`;
  }
  switch (theme.cornerStyle) {
    case 'sharp':
      return '6px';
    case 'balanced':
      return '14px';
    case 'pill':
    default:
      return '9999px';
  }
}

export function getStorefrontCssVars(theme: LandingThemeSettings): React.CSSProperties {
  const cardRadius = getCardRadiusPx(theme);
  const btnRadius = getButtonRadiusCss(theme);
  return {
    '--oms-primary': theme.primaryColor || '#411902',
    '--oms-secondary': theme.secondaryColor || '#A5374F',
    '--oms-bg': theme.backgroundColor || '#FFF8F0',
    '--oms-surface': theme.surfaceColor || '#FFFFFF',
    '--oms-cta': theme.ctaColor || '#FEB693',
    '--oms-card-radius': `${cardRadius}px`,
    '--oms-btn-radius': btnRadius,
    '--oms-display-font': `"${theme.displayFont}", Georgia, serif`,
    '--oms-body-font': `"${theme.bodyFont}", Raleway, sans-serif`,
  } as React.CSSProperties;
}

export function getCardEffectClasses(theme: LandingThemeSettings): string {
  const elevation: CardElevationEffect = theme.cardElevation ?? 'soft-shadow';
  const hover: CardHoverEffect = theme.cardHoverEffect ?? 'gentle-lift';
  const reveal: ScrollRevealEffect = theme.scrollRevealEffect ?? 'fade-up';
  const intensity = theme.effectIntensity ?? 'balanced';

  const elevationCls =
    elevation === 'hairline'
      ? 'border border-[#D7C2B9]/85 shadow-none'
      : elevation === 'frosted-glass'
        ? 'border border-white/60 backdrop-blur-md shadow-[0_8px_28px_-10px_rgba(65,25,2,0.12)]'
        : elevation === 'layered-editorial'
          ? 'border border-[#D7C2B9]/70 shadow-[0_12px_32px_-12px_rgba(65,25,2,0.16),0_2px_6px_-1px_rgba(65,25,2,0.06)]'
          : 'border border-[#D7C2B9]/75 shadow-sm';

  const liftDistance =
    intensity === 'rich' ? 'hover:-translate-y-1.5' : intensity === 'subtle' ? 'hover:-translate-y-0.5' : 'hover:-translate-y-1';

  const hoverCls =
    hover === 'none'
      ? ''
      : hover === 'zoom-tilt'
        ? `oms-hover-zoom-tilt ${liftDistance} hover:shadow-lg`
        : hover === 'glow-border'
          ? `oms-hover-glow ${liftDistance}`
          : hover === 'shine-sweep'
            ? `oms-hover-shine ${liftDistance} hover:shadow-lg`
            : `${liftDistance} hover:shadow-md`;

  const revealCls =
    reveal === 'instant'
      ? ''
      : reveal === 'blur-in'
        ? 'oms-reveal-blur-in'
        : 'oms-reveal-fade-up';

  return `transition-all duration-300 ${elevationCls} ${hoverCls} ${revealCls}`.trim();
}

export function getCardInlineStyle(theme: LandingThemeSettings): React.CSSProperties {
  const elevation: CardElevationEffect = theme.cardElevation ?? 'soft-shadow';
  const radius = `${getCardRadiusPx(theme)}px`;
  if (elevation === 'frosted-glass') {
    return {
      backgroundColor: 'color-mix(in srgb, var(--oms-surface, #FFFFFF) 82%, transparent)',
      borderRadius: radius,
    };
  }
  return {
    backgroundColor: theme.surfaceColor || '#FFFFFF',
    borderRadius: radius,
  };
}

export function getButtonInlineStyle(
  theme: LandingThemeSettings,
  variant: 'primary' | 'cta' | 'secondary' = 'primary'
): React.CSSProperties {
  const buttonStyle: ButtonStyleEffect = theme.buttonStyle ?? 'solid';
  const radius = getButtonRadiusCss(theme);
  const primary = theme.primaryColor || '#411902';
  const secondary = theme.secondaryColor || '#A5374F';
  const cta = theme.ctaColor || '#FEB693';

  if (variant === 'cta') {
    if (buttonStyle === 'gradient-luxe') {
      return {
        background: `linear-gradient(135deg, ${cta} 0%, #FFE4D1 100%)`,
        color: primary,
        borderRadius: radius,
      };
    }
    if (buttonStyle === 'soft-pill-glow') {
      return {
        backgroundColor: cta,
        color: primary,
        borderRadius: radius,
        boxShadow: `0 8px 22px -6px ${cta}`,
      };
    }
    return {
      backgroundColor: cta,
      color: primary,
      borderRadius: radius,
    };
  }

  const baseColor = variant === 'secondary' ? secondary : primary;

  if (buttonStyle === 'gradient-luxe') {
    return {
      background: `linear-gradient(135deg, ${primary} 0%, ${secondary} 100%)`,
      color: '#FFFFFF',
      borderRadius: radius,
    };
  }
  if (buttonStyle === 'soft-pill-glow') {
    return {
      backgroundColor: baseColor,
      color: '#FFFFFF',
      borderRadius: radius,
      boxShadow: `0 8px 20px -6px ${baseColor}`,
    };
  }
  if (buttonStyle === 'outline-editorial') {
    return {
      backgroundColor: 'transparent',
      color: baseColor,
      border: `1.5px solid ${baseColor}`,
      borderRadius: radius,
    };
  }
  return {
    backgroundColor: baseColor,
    color: '#FFFFFF',
    borderRadius: radius,
  };
}

export function getBackdropInlineStyle(theme: LandingThemeSettings): React.CSSProperties {
  const effect: BackdropEffect = theme.backdropEffect ?? 'clean';
  const bg = theme.backgroundColor || '#FFF8F0';
  const primary = theme.primaryColor || '#411902';
  const secondary = theme.secondaryColor || '#A5374F';

  if (effect === 'warm-aurora') {
    return {
      backgroundColor: bg,
      backgroundImage: `radial-gradient(900px circle at 12% 10%, color-mix(in srgb, ${secondary} 9%, transparent), transparent 60%), radial-gradient(800px circle at 88% 28%, color-mix(in srgb, ${primary} 7%, transparent), transparent 58%)`,
    };
  }
  if (effect === 'mesh-silk') {
    return {
      backgroundColor: bg,
      backgroundImage: `radial-gradient(at 18% 15%, color-mix(in srgb, ${secondary} 12%, transparent) 0px, transparent 52%), radial-gradient(at 82% 18%, color-mix(in srgb, ${theme.ctaColor || '#FEB693'} 20%, transparent) 0px, transparent 48%), radial-gradient(at 52% 88%, color-mix(in srgb, ${primary} 8%, transparent) 0px, transparent 55%)`,
    };
  }
  return { backgroundColor: bg };
}

export function getBackdropClass(theme: LandingThemeSettings): string {
  return theme.backdropEffect === 'linen-grain' ? 'oms-backdrop-grain' : '';
}

export function getHeaderStyles(theme: LandingThemeSettings): {
  wrapperClass: string;
  inlineStyle: React.CSSProperties;
} {
  const headerStyle: HeaderStyleEffect = theme.headerStyle ?? 'frosted';
  const primary = theme.primaryColor || '#411902';
  const bg = theme.backgroundColor || '#FFF8F0';

  if (headerStyle === 'solid') {
    return {
      wrapperClass: 'sticky top-0 z-40 w-full oms-safe-top border-b border-[#D7C2B9]/65 transition-shadow duration-200',
      inlineStyle: { backgroundColor: theme.surfaceColor || '#FFFFFF' },
    };
  }
  if (headerStyle === 'floating') {
    return {
      wrapperClass:
        'sticky z-40 mx-auto w-[calc(100%-1.5rem)] max-w-7xl rounded-2xl border border-[#D7C2B9]/70 shadow-lg backdrop-blur-md transition-shadow duration-200',
      inlineStyle: {
        top: 'calc(0.5rem + env(safe-area-inset-top, 0px) + 12px)',
        backgroundColor: 'color-mix(in srgb, var(--oms-surface, #FFFFFF) 88%, transparent)',
      },
    };
  }
  if (headerStyle === 'brand-tint') {
    return {
      wrapperClass: 'sticky top-0 z-40 w-full oms-safe-top border-b backdrop-blur-md transition-shadow duration-200',
      inlineStyle: {
        backgroundColor: `color-mix(in srgb, ${bg} 86%, ${primary} 6%)`,
        borderColor: `color-mix(in srgb, ${primary} 18%, transparent)`,
      },
    };
  }
  return {
    wrapperClass: 'sticky top-0 z-40 w-full oms-safe-top bg-white/95 backdrop-blur-md border-b border-[#D7C2B9]/55 transition-shadow duration-200',
    inlineStyle: {},
  };
}

export function getHeroImageMotionClass(theme: LandingThemeSettings, isCurrent: boolean): string {
  if (!isCurrent) return '';
  const motion: HeroMotionEffect = theme.heroMotionEffect ?? 'ken-burns';
  switch (motion) {
    case 'silk-fade':
      return 'oms-hero-silk-fade';
    case 'zoom-breathe':
      return 'oms-hero-breathe';
    case 'parallax-pan':
      return 'oms-hero-pan';
    case 'ken-burns':
    default:
      return 'animate-oms-ken-burns';
  }
}

export function createThemeSnapshotEntry(
  theme: LandingThemeSettings,
  name: string,
  options?: { isAutoSnapshot?: boolean }
): SavedThemePreset {
  const nowIso = new Date().toISOString();
  return {
    id: `theme-hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim() || 'Custom Theme Set',
    createdAt: nowIso,
    updatedAt: nowIso,
    isAutoSnapshot: options?.isAutoSnapshot,
    primaryColor: theme.primaryColor,
    secondaryColor: theme.secondaryColor,
    backgroundColor: theme.backgroundColor,
    surfaceColor: theme.surfaceColor,
    ctaColor: theme.ctaColor || '#FEB693',
    displayFont: theme.displayFont,
    bodyFont: theme.bodyFont,
    iconStyle: theme.iconStyle,
    cornerStyle: theme.cornerStyle,
    customRadiusPx: theme.customRadiusPx,
    cardElevation: theme.cardElevation ?? 'soft-shadow',
    cardHoverEffect: theme.cardHoverEffect ?? 'gentle-lift',
    buttonStyle: theme.buttonStyle ?? 'solid',
    backdropEffect: theme.backdropEffect ?? 'clean',
    heroMotionEffect: theme.heroMotionEffect ?? 'ken-burns',
    headerStyle: theme.headerStyle ?? 'frosted',
    scrollRevealEffect: theme.scrollRevealEffect ?? 'fade-up',
    effectIntensity: theme.effectIntensity ?? 'balanced',
    heroOverlayPreset: theme.heroOverlayPreset ?? 'chocolate-vignette',
    heroOverlayOpacity: theme.heroOverlayOpacity ?? 68,
  };
}

export function isSameThemeVisualSignature(
  a: Pick<
    LandingThemeSettings,
    | 'primaryColor'
    | 'secondaryColor'
    | 'backgroundColor'
    | 'surfaceColor'
    | 'ctaColor'
    | 'displayFont'
    | 'bodyFont'
    | 'iconStyle'
    | 'cornerStyle'
    | 'customRadiusPx'
    | 'cardElevation'
    | 'cardHoverEffect'
    | 'buttonStyle'
    | 'backdropEffect'
    | 'heroMotionEffect'
    | 'headerStyle'
    | 'scrollRevealEffect'
    | 'effectIntensity'
  >,
  b: Pick<
    LandingThemeSettings,
    | 'primaryColor'
    | 'secondaryColor'
    | 'backgroundColor'
    | 'surfaceColor'
    | 'ctaColor'
    | 'displayFont'
    | 'bodyFont'
    | 'iconStyle'
    | 'cornerStyle'
    | 'customRadiusPx'
    | 'cardElevation'
    | 'cardHoverEffect'
    | 'buttonStyle'
    | 'backdropEffect'
    | 'heroMotionEffect'
    | 'headerStyle'
    | 'scrollRevealEffect'
    | 'effectIntensity'
  >
): boolean {
  return (
    normalizeHex(a.primaryColor) === normalizeHex(b.primaryColor) &&
    normalizeHex(a.secondaryColor) === normalizeHex(b.secondaryColor) &&
    normalizeHex(a.backgroundColor) === normalizeHex(b.backgroundColor) &&
    normalizeHex(a.surfaceColor) === normalizeHex(b.surfaceColor) &&
    normalizeHex(a.ctaColor || '#FEB693', '#FEB693') === normalizeHex(b.ctaColor || '#FEB693', '#FEB693') &&
    a.displayFont === b.displayFont &&
    a.bodyFont === b.bodyFont &&
    a.iconStyle === b.iconStyle &&
    a.cornerStyle === b.cornerStyle &&
    (a.customRadiusPx ?? -1) === (b.customRadiusPx ?? -1) &&
    (a.cardElevation ?? 'soft-shadow') === (b.cardElevation ?? 'soft-shadow') &&
    (a.cardHoverEffect ?? 'gentle-lift') === (b.cardHoverEffect ?? 'gentle-lift') &&
    (a.buttonStyle ?? 'solid') === (b.buttonStyle ?? 'solid') &&
    (a.backdropEffect ?? 'clean') === (b.backdropEffect ?? 'clean') &&
    (a.heroMotionEffect ?? 'ken-burns') === (b.heroMotionEffect ?? 'ken-burns') &&
    (a.headerStyle ?? 'frosted') === (b.headerStyle ?? 'frosted') &&
    (a.scrollRevealEffect ?? 'fade-up') === (b.scrollRevealEffect ?? 'fade-up') &&
    (a.effectIntensity ?? 'balanced') === (b.effectIntensity ?? 'balanced')
  );
}
