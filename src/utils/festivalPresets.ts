import {
  OccasionalFestivalBannerConfig,
  OccasionalFestivalTargetRoute,
  OccasionalFestivalThemeId,
} from '../types/oms';

export interface FestivalPresetDefinition {
  id: OccasionalFestivalThemeId;
  label: string;
  eyebrow: string;
  defaultTitle: string;
  defaultSubtitle: string;
  defaultPromoCode: string;
  defaultCtaLabel: string;
  defaultTargetRoute: OccasionalFestivalTargetRoute;
  bgGradient: string;
  borderColor: string;
  accentColor: string;
  badgeBg: string;
  badgeText: string;
  glowColor: string;
  animationKind: 'fireworks' | 'peacock' | 'diya' | 'holi' | 'crescent' | 'snow' | 'hearts' | 'tricolour';
}

export const FESTIVAL_PRESETS: FestivalPresetDefinition[] = [
  {
    id: 'new-year',
    label: 'Happy New Year',
    eyebrow: 'NEW YEAR SPECIAL',
    defaultTitle: 'Happy New Year 2027!',
    defaultSubtitle: 'Ring in the celebration with Royal Cakes & Gelato Tubs',
    defaultPromoCode: 'NEWYEAR15',
    defaultCtaLabel: 'Order Festive Specials',
    defaultTargetRoute: 'menu',
    bgGradient: 'linear-gradient(135deg, #161026 0%, #311728 52%, #1C1222 100%)',
    borderColor: 'rgba(243, 215, 155, 0.72)',
    accentColor: '#F5D88A',
    badgeBg: 'rgba(243, 215, 155, 0.2)',
    badgeText: '#FFF3CC',
    glowColor: 'rgba(245, 216, 138, 0.28)',
    animationKind: 'fireworks',
  },
  {
    id: 'janmashtami',
    label: 'Happy Janmashtami',
    eyebrow: 'JANMASHTAMI UTSAV',
    defaultTitle: 'Happy Janmashtami',
    defaultSubtitle: 'Pure Veg Malai Gelato, Kesar Tubs & Prasad Sweet Boxes',
    defaultPromoCode: 'KANHA15',
    defaultCtaLabel: 'Explore Festive Treats',
    defaultTargetRoute: 'menu',
    bgGradient: 'linear-gradient(135deg, #0D223D 0%, #16385B 55%, #1E2E4A 100%)',
    borderColor: 'rgba(242, 204, 122, 0.72)',
    accentColor: '#F2CC7A',
    badgeBg: 'rgba(42, 168, 163, 0.24)',
    badgeText: '#DDFBF8',
    glowColor: 'rgba(42, 198, 192, 0.26)',
    animationKind: 'peacock',
  },
  {
    id: 'diwali',
    label: 'Happy Diwali',
    eyebrow: 'DIWALI CELEBRATION',
    defaultTitle: 'Happy Diwali',
    defaultSubtitle: 'Luxury Mithai Hampers, Kesar Gelato & Gift Boxes',
    defaultPromoCode: 'DIWALI20',
    defaultCtaLabel: 'Shop Diwali Specials',
    defaultTargetRoute: 'menu',
    bgGradient: 'linear-gradient(135deg, #3A0E12 0%, #6A240E 55%, #2D0B10 100%)',
    borderColor: 'rgba(255, 209, 102, 0.78)',
    accentColor: '#FFD166',
    badgeBg: 'rgba(255, 190, 68, 0.22)',
    badgeText: '#FFF1C2',
    glowColor: 'rgba(255, 180, 50, 0.3)',
    animationKind: 'diya',
  },
  {
    id: 'holi',
    label: 'Happy Holi',
    eyebrow: 'FESTIVAL OF COLOURS',
    defaultTitle: 'Happy Holi!',
    defaultSubtitle: 'Chilled Thandai Gelato, Rose Kulfi & Party Packs',
    defaultPromoCode: 'HOLI15',
    defaultCtaLabel: 'Order Holi Coolers',
    defaultTargetRoute: 'menu',
    bgGradient: 'linear-gradient(135deg, #3B103B 0%, #7C1D4B 48%, #2E1A47 100%)',
    borderColor: 'rgba(249, 205, 128, 0.72)',
    accentColor: '#FBC55B',
    badgeBg: 'rgba(232, 106, 130, 0.28)',
    badgeText: '#FFE4EC',
    glowColor: 'rgba(232, 106, 178, 0.3)',
    animationKind: 'holi',
  },
  {
    id: 'eid',
    label: 'Eid Mubarak',
    eyebrow: 'EID MUBARAK',
    defaultTitle: 'Eid Mubarak',
    defaultSubtitle: 'Pistachio Baklava Gelato, Royal Cakes & Family Platters',
    defaultPromoCode: 'EID15',
    defaultCtaLabel: 'Order Eid Specials',
    defaultTargetRoute: 'menu',
    bgGradient: 'linear-gradient(135deg, #0D2D23 0%, #154A3A 55%, #0B241D 100%)',
    borderColor: 'rgba(235, 202, 125, 0.74)',
    accentColor: '#EBCA7D',
    badgeBg: 'rgba(235, 202, 125, 0.2)',
    badgeText: '#FBF0CF',
    glowColor: 'rgba(235, 202, 125, 0.26)',
    animationKind: 'crescent',
  },
  {
    id: 'christmas',
    label: 'Merry Christmas',
    eyebrow: 'WINTER GALA SPECIAL',
    defaultTitle: 'Merry Christmas',
    defaultSubtitle: 'Plum Truffle Cakes, Hot Chocolate & Festive Party Boxes',
    defaultPromoCode: 'XMAS15',
    defaultCtaLabel: 'Explore Winter Cakes',
    defaultTargetRoute: 'cake-studio',
    bgGradient: 'linear-gradient(135deg, #3C0D12 0%, #1D3A2B 60%, #2B0A0F 100%)',
    borderColor: 'rgba(243, 215, 155, 0.72)',
    accentColor: '#F5DCA0',
    badgeBg: 'rgba(255, 255, 255, 0.16)',
    badgeText: '#FFF8EB',
    glowColor: 'rgba(220, 72, 72, 0.25)',
    animationKind: 'snow',
  },
  {
    id: 'valentines',
    label: "Valentine's Day",
    eyebrow: 'SEASON OF LOVE',
    defaultTitle: "Valentine's Specials",
    defaultSubtitle: 'Heart-Shaped Velvet Cakes & Berry Gelato Duos',
    defaultPromoCode: 'LOVE15',
    defaultCtaLabel: 'Design Heart Cake',
    defaultTargetRoute: 'cake-studio',
    bgGradient: 'linear-gradient(135deg, #3B0B1B 0%, #711732 54%, #2B0813 100%)',
    borderColor: 'rgba(251, 182, 206, 0.7)',
    accentColor: '#FFD0DF',
    badgeBg: 'rgba(255, 160, 190, 0.22)',
    badgeText: '#FFE8F0',
    glowColor: 'rgba(244, 114, 182, 0.28)',
    animationKind: 'hearts',
  },
  {
    id: 'independence-day',
    label: 'Independence Day',
    eyebrow: '15 AUGUST SPECIAL',
    defaultTitle: 'Happy Independence Day',
    defaultSubtitle: 'Tricolour Artisanal Scoops & Celebration Event Catering',
    defaultPromoCode: 'AZADI15',
    defaultCtaLabel: 'Order Tricolour Specials',
    defaultTargetRoute: 'menu',
    bgGradient: 'linear-gradient(135deg, #5C280B 0%, #1A2B4C 52%, #134029 100%)',
    borderColor: 'rgba(250, 224, 168, 0.72)',
    accentColor: '#FFE09E',
    badgeBg: 'rgba(255, 255, 255, 0.18)',
    badgeText: '#FFFFFF',
    glowColor: 'rgba(255, 153, 51, 0.26)',
    animationKind: 'tricolour',
  },
];

export function getFestivalPreset(themeId?: OccasionalFestivalThemeId): FestivalPresetDefinition {
  return FESTIVAL_PRESETS.find((p) => p.id === themeId) ?? FESTIVAL_PRESETS[0];
}

export function buildBannerFromPreset(
  preset: FestivalPresetDefinition,
  enabled = true
): OccasionalFestivalBannerConfig {
  return {
    enabled,
    themeId: preset.id,
    title: preset.defaultTitle,
    subtitle: preset.defaultSubtitle,
    promoCode: preset.defaultPromoCode,
    ctaLabel: preset.defaultCtaLabel,
    targetRoute: preset.defaultTargetRoute,
    expiryDate: '',
    updatedAtIso: new Date().toISOString(),
  };
}

export function isOccasionalBannerLive(
  banner?: OccasionalFestivalBannerConfig | null
): banner is OccasionalFestivalBannerConfig {
  if (!banner || !banner.enabled) return false;
  if (banner.expiryDate && /^\d{4}-\d{2}-\d{2}$/.test(banner.expiryDate.trim())) {
    const endOfDay = new Date(`${banner.expiryDate.trim()}T23:59:59+05:30`).getTime();
    if (Number.isFinite(endOfDay) && Date.now() > endOfDay) {
      return false;
    }
  }
  return Boolean(banner.title?.trim());
}
