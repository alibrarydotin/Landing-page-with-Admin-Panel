import {
  CatalogueHeroEffect,
  CatalogueHeroHeight,
  CatalogueHubHeroConfig,
} from '../types/oms';

export interface CatalogueHeroThemePreset {
  id: string;
  name: string;
  tagline: string;
  gradientStart: string;
  gradientMid: string;
  gradientEnd: string;
  accentColor: string;
  textColor: string;
  recommendedBanner?: string;
  effectStyle: CatalogueHeroEffect;
}

export const CATALOGUE_HERO_THEME_PRESETS: CatalogueHeroThemePreset[] = [
  {
    id: 'royal_espresso',
    name: 'Royal Espresso & Berry',
    tagline: 'Signature warm luxury',
    gradientStart: '#240D02',
    gradientMid: '#4A1B06',
    gradientEnd: '#6E1F34',
    accentColor: '#F5D8A8',
    textColor: '#FFF9F2',
    recommendedBanner: '/src/assets/images/catering_royal_banquet_1797269102431.jpg',
    effectStyle: 'gold_shimmer',
  },
  {
    id: 'midnight_gold',
    name: 'Midnight Obsidian & Gold',
    tagline: 'Black-tie gala finish',
    gradientStart: '#0D0E12',
    gradientMid: '#1C1814',
    gradientEnd: '#3E2E19',
    accentColor: '#E9C57B',
    textColor: '#FFFFFF',
    recommendedBanner: '/src/assets/images/exhibition_gala_hero_1797269100860.jpg',
    effectStyle: 'gold_shimmer',
  },
  {
    id: 'emerald_palace',
    name: 'Emerald Palace & Ivory',
    tagline: 'Heritage royal banquet',
    gradientStart: '#081E18',
    gradientMid: '#123A30',
    gradientEnd: '#2B331F',
    accentColor: '#F0D9A8',
    textColor: '#FAFBF7',
    recommendedBanner: '/src/assets/images/decor_luxury_arch_backdrop_1797497188673.jpg',
    effectStyle: 'editorial_vignette',
  },
  {
    id: 'velvet_plum',
    name: 'Velvet Plum & Rose Gold',
    tagline: 'Romantic wedding mood',
    gradientStart: '#230A18',
    gradientMid: '#49142E',
    gradientEnd: '#6E2638',
    accentColor: '#F8D0BE',
    textColor: '#FFF6F4',
    recommendedBanner: '/src/assets/images/decor_table_topper_kit_1797497187039.jpg',
    effectStyle: 'silk_glow',
  },
  {
    id: 'sapphire_gala',
    name: 'Sapphire Gala & Silver',
    tagline: 'Executive evening suite',
    gradientStart: '#0B1628',
    gradientMid: '#162D50',
    gradientEnd: '#2D2444',
    accentColor: '#DCE6F9',
    textColor: '#F7FAFF',
    recommendedBanner: '/src/assets/images/hero_signature_feast_1797193560650.jpg',
    effectStyle: 'silk_glow',
  },
  {
    id: 'terracotta_heritage',
    name: 'Saffron Heritage & Copper',
    tagline: 'Festive Indian grandeur',
    gradientStart: '#361204',
    gradientMid: '#68260E',
    gradientEnd: '#8E3C1C',
    accentColor: '#FBE0A8',
    textColor: '#FFF8F0',
    recommendedBanner: '/src/assets/images/event_gelato_cart_1797092463947.jpg',
    effectStyle: 'editorial_vignette',
  },
];

export const CATALOGUE_HERO_EFFECT_OPTIONS: Array<{
  id: CatalogueHeroEffect;
  label: string;
  hint: string;
}> = [
  { id: 'gold_shimmer', label: 'Gold Shimmer', hint: 'Inner hairline frame + warm champagne sheen' },
  { id: 'silk_glow', label: 'Silk Glow', hint: 'Soft dual ambient luxury lighting' },
  { id: 'editorial_vignette', label: 'Editorial Vignette', hint: 'Deep cinematic frame around photo' },
  { id: 'minimal_velvet', label: 'Minimal Velvet', hint: 'Clean matte gradient with calm depth' },
];

export const CATALOGUE_HERO_HEIGHT_OPTIONS: Array<{
  id: CatalogueHeroHeight;
  label: string;
  paddingClass: string;
}> = [
  { id: 'compact', label: 'Compact', paddingClass: 'p-6 sm:p-8 lg:p-9' },
  { id: 'standard', label: 'Standard', paddingClass: 'p-7 sm:p-10 lg:p-12' },
  { id: 'grand', label: 'Grand', paddingClass: 'p-9 sm:p-12 lg:p-16' },
];

export const DEFAULT_CATALOGUE_HUB_HERO: CatalogueHubHeroConfig = {
  eyebrow: 'One More Scoop · Master Catalogue',
  headline: 'Curated Event, Wedding & Luxury Catering Catalogue',
  subtitle:
    'Every celebration vertical organised in one serene gallery. Explore full details, categories, and transparent starting prices — then combine services into a single bespoke Event Plan.',
  searchPlaceholder: 'Search wedding stages, catering, cakes, venues, DJ...',
  themePresetId: 'royal_espresso',
  gradientStart: '#240D02',
  gradientMid: '#4A1B06',
  gradientEnd: '#6E1F34',
  accentColor: '#F5D8A8',
  textColor: '#FFF9F2',
  showBannerImage: true,
  bannerImageUrl: '/src/assets/images/catering_royal_banquet_1797269102431.jpg',
  overlayOpacity: 68,
  bannerHeight: 'standard',
  effectStyle: 'gold_shimmer',
};

export function resolveCatalogueHubHero(
  config?: Partial<CatalogueHubHeroConfig> | null
): CatalogueHubHeroConfig {
  if (!config) return { ...DEFAULT_CATALOGUE_HUB_HERO };
  const opacity = Number(config.overlayOpacity);
  return {
    eyebrow:
      typeof config.eyebrow === 'string' && config.eyebrow.trim()
        ? config.eyebrow
        : DEFAULT_CATALOGUE_HUB_HERO.eyebrow,
    headline:
      typeof config.headline === 'string' && config.headline.trim()
        ? config.headline
        : DEFAULT_CATALOGUE_HUB_HERO.headline,
    subtitle:
      typeof config.subtitle === 'string' && config.subtitle.trim()
        ? config.subtitle
        : DEFAULT_CATALOGUE_HUB_HERO.subtitle,
    searchPlaceholder:
      typeof config.searchPlaceholder === 'string' && config.searchPlaceholder.trim()
        ? config.searchPlaceholder
        : DEFAULT_CATALOGUE_HUB_HERO.searchPlaceholder,
    themePresetId: config.themePresetId || DEFAULT_CATALOGUE_HUB_HERO.themePresetId,
    gradientStart: config.gradientStart || DEFAULT_CATALOGUE_HUB_HERO.gradientStart,
    gradientMid: config.gradientMid || DEFAULT_CATALOGUE_HUB_HERO.gradientMid,
    gradientEnd: config.gradientEnd || DEFAULT_CATALOGUE_HUB_HERO.gradientEnd,
    accentColor: config.accentColor || DEFAULT_CATALOGUE_HUB_HERO.accentColor,
    textColor: config.textColor || DEFAULT_CATALOGUE_HUB_HERO.textColor,
    showBannerImage:
      typeof config.showBannerImage === 'boolean'
        ? config.showBannerImage
        : DEFAULT_CATALOGUE_HUB_HERO.showBannerImage,
    bannerImageUrl:
      typeof config.bannerImageUrl === 'string'
        ? config.bannerImageUrl
        : DEFAULT_CATALOGUE_HUB_HERO.bannerImageUrl,
    overlayOpacity: Number.isFinite(opacity)
      ? Math.max(25, Math.min(95, Math.round(opacity)))
      : DEFAULT_CATALOGUE_HUB_HERO.overlayOpacity,
    bannerHeight:
      config.bannerHeight === 'compact' ||
      config.bannerHeight === 'standard' ||
      config.bannerHeight === 'grand'
        ? config.bannerHeight
        : DEFAULT_CATALOGUE_HUB_HERO.bannerHeight,
    effectStyle:
      config.effectStyle === 'gold_shimmer' ||
      config.effectStyle === 'silk_glow' ||
      config.effectStyle === 'editorial_vignette' ||
      config.effectStyle === 'minimal_velvet'
        ? config.effectStyle
        : DEFAULT_CATALOGUE_HUB_HERO.effectStyle,
  };
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return `rgba(36, 13, 2, ${alpha})`;
  }
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}
