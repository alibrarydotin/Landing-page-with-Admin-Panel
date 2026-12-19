import React from 'react';
import {
  CustomBuiltPage,
  CustomIconGroup,
  CustomPageItem,
  CustomPageTilePattern,
  CustomUploadedIcon,
  StoreSettings,
} from '../types/oms';

export interface CustomPageIconEntry {
  id: string;
  label: string;
  group: Exclude<CustomIconGroup, 'Custom Uploaded'> | 'Custom Uploaded';
  kind?: 'image' | 'symbol';
  defaultSizePx?: number;
  isUserCustom?: boolean;
  customRecordId?: string;
}

export const ICON_SIZE_PRESETS: Array<{ label: string; px: number }> = [
  { label: 'XS', px: 14 },
  { label: 'SM', px: 16 },
  { label: 'MD', px: 18 },
  { label: 'LG', px: 22 },
  { label: 'XL', px: 26 },
  { label: 'XXL', px: 32 },
];

export const CUSTOM_PAGE_ICON_LIBRARY: CustomPageIconEntry[] = [
  // 1. Desserts & Café (10)
  { id: 'icecream', label: 'Gelato & Scoops', group: 'Desserts & Café' },
  { id: 'cake', label: 'Designer Cakes', group: 'Desserts & Café' },
  { id: 'bakery_dining', label: 'Artisan Bakery', group: 'Desserts & Café' },
  { id: 'coffee', label: 'Cold Brew', group: 'Desserts & Café' },
  { id: 'local_cafe', label: 'Dessert Café', group: 'Desserts & Café' },
  { id: 'cookie', label: 'Cookies & Fudge', group: 'Desserts & Café' },
  { id: 'restaurant_menu', label: 'Banquet Menu', group: 'Desserts & Café' },
  { id: 'local_dining', label: 'Live Counters', group: 'Desserts & Café' },
  { id: 'brunch_dining', label: 'High Tea & Platter', group: 'Desserts & Café' },
  { id: 'liquor', label: 'Mocktail Bar', group: 'Desserts & Café' },

  // 2. Catering & Events (10)
  { id: 'celebration', label: 'Celebration', group: 'Catering & Events' },
  { id: 'groups', label: 'Handling Crew', group: 'Catering & Events' },
  { id: 'event', label: 'Booking Dates', group: 'Catering & Events' },
  { id: 'event_available', label: 'Slot Available', group: 'Catering & Events' },
  { id: 'festival', label: 'Royal Tent & Pandal', group: 'Catering & Events' },
  { id: 'deck', label: 'Lawn & Gazebo', group: 'Catering & Events' },
  { id: 'table_restaurant', label: 'Buffet Table', group: 'Catering & Events' },
  { id: 'delivery_dining', label: 'Van Dispatch', group: 'Catering & Events' },
  { id: 'soup_kitchen', label: 'Chafing & Hot Buffet', group: 'Catering & Events' },
  { id: 'flatware', label: 'Luxury Cutlery', group: 'Catering & Events' },

  // 3. Decor & Lighting (10)
  { id: 'auto_awesome', label: 'Sparkles FX', group: 'Decor & Lighting' },
  { id: 'local_florist', label: 'Floral Gate', group: 'Decor & Lighting' },
  { id: 'lightbulb', label: 'Warm Lighting', group: 'Decor & Lighting' },
  { id: 'flare', label: 'Cold Pyro Glow', group: 'Decor & Lighting' },
  { id: 'chair', label: 'Couple Sofa', group: 'Decor & Lighting' },
  { id: 'weekend', label: 'VIP Lounge Sofa', group: 'Decor & Lighting' },
  { id: 'palette', label: 'Interior Design', group: 'Decor & Lighting' },
  { id: 'layers', label: 'Kaleen Carpet', group: 'Decor & Lighting' },
  { id: 'music_note', label: 'Sound & Stage', group: 'Decor & Lighting' },
  { id: 'diamond', label: 'Royal Suite', group: 'Decor & Lighting' },

  // 4. Infra & Utilities (10)
  { id: 'ac_unit', label: 'AC & Dry-Ice', group: 'Infra & Utilities' },
  { id: 'air', label: 'Mist Cooler Air', group: 'Infra & Utilities' },
  { id: 'local_fire_department', label: 'Heater & Flame', group: 'Infra & Utilities' },
  { id: 'bolt', label: 'Silent DG Power', group: 'Infra & Utilities' },
  { id: 'water_drop', label: 'Mineral Water', group: 'Infra & Utilities' },
  { id: 'cleaning_services', label: 'Mobile Toilet', group: 'Infra & Utilities' },
  { id: 'photo_camera', label: 'Photography', group: 'Infra & Utilities' },
  { id: 'videocam', label: 'Event Cinema', group: 'Infra & Utilities' },
  { id: 'kitchen', label: 'Cold-Chain Box', group: 'Infra & Utilities' },
  { id: 'verified_user', label: 'Site Operator', group: 'Infra & Utilities' },

  // 5. Gifts & VIP (10)
  { id: 'card_giftcard', label: 'Gift Hampers', group: 'Gifts & VIP' },
  { id: 'redeem', label: 'Return Gift Box', group: 'Gifts & VIP' },
  { id: 'storefront', label: 'Boutique Stall', group: 'Gifts & VIP' },
  { id: 'workspace_premium', label: 'VIP Grade A++', group: 'Gifts & VIP' },
  { id: 'verified', label: 'Certified Quality', group: 'Gifts & VIP' },
  { id: 'shield', label: 'Policy & Safety', group: 'Gifts & VIP' },
  { id: 'payments', label: 'Advance Lock', group: 'Gifts & VIP' },
  { id: 'loyalty', label: 'Scoop Club', group: 'Gifts & VIP' },
  { id: 'local_offer', label: 'Festive Deal', group: 'Gifts & VIP' },
  { id: 'star', label: 'Top Signature', group: 'Gifts & VIP' },
];

export function isImageIconValue(icon?: string): boolean {
  if (!icon) return false;
  return (
    icon.startsWith('data:image/') ||
    icon.startsWith('http://') ||
    icon.startsWith('https://') ||
    icon.startsWith('/')
  );
}

export function clampIconSizePx(size?: number, fallback = 18): number {
  const n = Number(size);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.max(12, Math.min(36, Math.round(n)));
}

export function resolveAllIcons(
  customLibrary?: CustomUploadedIcon[]
): CustomPageIconEntry[] {
  const userEntries: CustomPageIconEntry[] = Array.isArray(customLibrary)
    ? customLibrary.map((c) => ({
        id: c.value,
        label: c.label,
        group: c.group || 'Custom Uploaded',
        kind: c.kind,
        defaultSizePx: clampIconSizePx(c.defaultSizePx, 18),
        isUserCustom: true,
        customRecordId: c.id,
      }))
    : [];
  return [...userEntries, ...CUSTOM_PAGE_ICON_LIBRARY];
}

export const CUSTOM_PAGE_IMAGE_PRESETS: { label: string; url: string }[] = [
  {
    label: 'Royal Banquet Setup',
    url: '/src/assets/images/catering_royal_banquet_1797269102431.jpg',
  },
  {
    label: 'Luxury Stage Arch Backdrop',
    url: '/src/assets/images/decor_luxury_arch_backdrop_1797497188673.jpg',
  },
  {
    label: 'Table Decor & Toppers',
    url: '/src/assets/images/decor_table_topper_kit_1797497187039.jpg',
  },
  {
    label: 'Live Gelato Cart',
    url: '/src/assets/images/event_gelato_cart_1797092463947.jpg',
  },
  {
    label: 'Celebration Decor Kit',
    url: '/src/assets/images/event_party_decor_kit_1797146816747.jpg',
  },
  {
    label: 'Culinary Gala Hall',
    url: '/src/assets/images/exhibition_gala_hero_1797269100860.jpg',
  },
  {
    label: 'Royal Signature Feast',
    url: '/src/assets/images/hero_signature_feast_1797193560650.jpg',
  },
];

export const CUSTOM_PAGE_TILE_OPTIONS: {
  id: CustomPageTilePattern;
  label: string;
}[] = [
  { id: 'none', label: 'Clean Surface (No Tile)' },
  { id: 'subtle-grid', label: 'Fine Architectural Grid' },
  { id: 'diamond-tile', label: 'Royal Diamond Lattice' },
  { id: 'marble-dots', label: 'Artisanal Mosaic Dots' },
  { id: 'linen-weave', label: 'Warm Linen Weave' },
  { id: 'floral-jaali', label: 'Mandap Jaali Diagonal' },
];

export function getCustomPageBackgroundStyle(
  page: CustomBuiltPage
): React.CSSProperties {
  const style: React.CSSProperties = {
    color: page.textColor || '#1D1B17',
    fontFamily: `"${page.bodyFont}", Raleway, sans-serif`,
  };

  if (page.bgMode === 'gradient') {
    style.background = `linear-gradient(155deg, ${page.bgColor} 0%, ${page.bgGradientEnd} 100%)`;
  } else {
    style.backgroundColor = page.bgColor || '#FFF8F0';
  }

  if (page.bgMode === 'pattern-tile' && page.tilePattern !== 'none') {
    const rawAlpha = Math.max(0.02, Math.min(0.18, (page.tileOpacity || 6) / 100));
    const ink = page.primaryColor || '#411902';
    const r = parseInt(ink.slice(1, 3), 16) || 65;
    const g = parseInt(ink.slice(3, 5), 16) || 25;
    const b = parseInt(ink.slice(5, 7), 16) || 2;
    const softStroke = `rgba(${r}, ${g}, ${b}, ${(rawAlpha * 0.45).toFixed(3)})`;
    const dotStroke = `rgba(${r}, ${g}, ${b}, ${(rawAlpha * 0.72).toFixed(3)})`;

    if (page.tilePattern === 'subtle-grid') {
      style.backgroundImage = `radial-gradient(circle at 50% 0%, rgba(255,255,255,0.55) 0%, transparent 72%), linear-gradient(${softStroke} 1px, transparent 1px), linear-gradient(90deg, ${softStroke} 1px, transparent 1px)`;
      style.backgroundSize = '100% 100%, 40px 40px, 40px 40px';
      style.backgroundPosition = '0 0, -1px -1px, -1px -1px';
    } else if (page.tilePattern === 'diamond-tile') {
      style.backgroundImage = `linear-gradient(45deg, ${softStroke} 1px, transparent 1px), linear-gradient(-45deg, ${softStroke} 1px, transparent 1px)`;
      style.backgroundSize = '32px 32px';
    } else if (page.tilePattern === 'marble-dots') {
      style.backgroundImage = `radial-gradient(${dotStroke} 1.25px, transparent 1.25px)`;
      style.backgroundSize = '22px 22px';
    } else if (page.tilePattern === 'linen-weave') {
      style.backgroundImage = `repeating-linear-gradient(0deg, ${softStroke} 0, ${softStroke} 1px, transparent 1px, transparent 12px), repeating-linear-gradient(90deg, ${softStroke} 0, ${softStroke} 1px, transparent 1px, transparent 12px)`;
    } else if (page.tilePattern === 'floral-jaali') {
      style.backgroundImage = `repeating-linear-gradient(135deg, ${softStroke} 0px, ${softStroke} 1px, transparent 1px, transparent 22px)`;
    }
  }

  return style;
}

export function getCustomPageButtonInlineStyle(
  page: CustomBuiltPage
): React.CSSProperties {
  const radius =
    page.buttonShape === 'pill'
      ? '9999px'
      : page.buttonShape === 'sharp'
        ? '4px'
        : '10px';
  const borderWidth = `${page.buttonBorderPx || 1.5}px`;

  if (page.buttonStyle === 'outline') {
    return {
      borderRadius: radius,
      borderWidth,
      borderStyle: 'solid',
      borderColor: page.buttonBgColor || page.primaryColor,
      color: page.buttonBgColor || page.primaryColor,
      backgroundColor: 'transparent',
    };
  }
  if (page.buttonStyle === 'soft') {
    return {
      borderRadius: radius,
      borderWidth,
      borderStyle: 'solid',
      borderColor: page.buttonBgColor || page.primaryColor,
      color: page.textColor || '#1D1B17',
      backgroundColor: page.cardBgColor || '#FAF4EC',
    };
  }
  if (page.buttonStyle === 'gradient') {
    return {
      borderRadius: radius,
      borderWidth: 0,
      color: page.buttonTextColor || '#FFFFFF',
      background: `linear-gradient(135deg, ${page.buttonBgColor || page.primaryColor} 0%, ${page.primaryColor} 100%)`,
    };
  }
  return {
    borderRadius: radius,
    borderWidth,
    borderStyle: 'solid',
    borderColor: page.buttonBgColor || page.primaryColor,
    color: page.buttonTextColor || '#FFFFFF',
    backgroundColor: page.buttonBgColor || page.primaryColor,
  };
}

export const DEFAULT_CUSTOM_PAGES: CustomBuiltPage[] = [
  {
    id: 'cp-royal-decor-infra',
    slug: 'royal-stage-decor',
    title: 'Royal Stage, Floral Gate & Event Utilities',
    subtitle:
      'Complete turnkey event infrastructure — from fresh aromatic flower entry gates and Dulha-Dulhan Maharaja sofas to silent DG power, AC cooling & luxury restrooms.',
    categoryLabel: 'Event Infrastructure Studio',
    icon: 'local_florist',
    iconSizePx: 18,
    published: true,
    showInAdminSidebar: true,
    showInStorefrontNav: false,
    showBrandLogo: true,
    customHeaderNote: 'Custom Built Showcase · Price & Quality Verified',
    buttonLabel: 'Stage & Utility Catalogue',
    buttonStyle: 'solid',
    buttonShape: 'rounded',
    buttonBorderPx: 1.5,
    buttonBgColor: '#411902',
    buttonTextColor: '#FFF8F0',
    showIconOnButton: true,
    primaryColor: '#411902',
    textColor: '#1D1B17',
    cardBgColor: '#FFFFFF',
    bgMode: 'pattern-tile',
    bgColor: '#FFF9F3',
    bgGradientEnd: '#F6E8D8',
    tilePattern: 'diamond-tile',
    tileOpacity: 7,
    showBanner: true,
    bannerImageUrl: '/src/assets/images/decor_luxury_arch_backdrop_1797497188673.jpg',
    bannerHeight: 'standard',
    bannerOverlayOpacity: 55,
    displayFont: 'Playfair Display',
    bodyFont: 'Plus Jakarta Sans',
    fontSizeScale: 'standard',
    categories: ['Gate & Flowers', 'Couple Stage', 'Climate & Power'],
    items: [
      {
        id: 'cpi-1',
        title: 'Fresh Aromatic Mogra & Dutch Rose Entry Gate',
        category: 'Gate & Flowers',
        imageUrl: '/src/assets/images/decor_luxury_arch_backdrop_1797497188673.jpg',
        price: 6500,
        unitLabel: 'per grand gate',
        qualityGrade: 'A++ Farm Fresh Fragrance',
        description:
          'Hand-tied original marigolds, roses, and fresh mogra garlands misted for full-evening fragrance.',
        ctaLabel: 'Book Setup',
        active: true,
      },
      {
        id: 'cpi-2',
        title: 'Maharaja Dulha-Dulhan Velvet Sofa & Chandelier Stage',
        category: 'Couple Stage',
        imageUrl: '/src/assets/images/catering_royal_banquet_1797269102431.jpg',
        price: 18500,
        unitLabel: '24ft stage + couple chairs',
        qualityGrade: 'Royal Carved Teak & Velvet',
        description:
          'Tufted ivory couple seating with golden wingback chairs, crystal chandelier wall, and low-fog walk.',
        ctaLabel: 'Reserve Stage',
        active: true,
      },
      {
        id: 'cpi-3',
        title: '5-Ton Event AC + Silent Acoustic DG Set',
        category: 'Climate & Power',
        imageUrl: '/src/assets/images/exhibition_gala_hero_1797269100860.jpg',
        price: 22500,
        unitLabel: 'combo power & cooling',
        qualityGrade: 'CPCB-IV Silent Certified',
        description:
          'Uninterrupted hall cooling and silent power generation with dedicated on-site electrical operator.',
        ctaLabel: 'Add Power Combo',
        active: true,
      },
    ],
    updatedAtIso: new Date().toISOString(),
  },
];

export function dedupeCustomPages(pages: CustomBuiltPage[]): CustomBuiltPage[] {
  const seenIds = new Set<string>();
  const seenSlugs = new Set<string>();
  const seenLabels = new Set<string>();

  // Prefer canonical master-catalogue IDs (avoiding accidental mpg_mpg_* double prefixes) and newer entries
  const prioritized = [...pages].sort((a, b) => {
    const aDouble = a.id.startsWith('mpg_mpg_') ? 1 : 0;
    const bDouble = b.id.startsWith('mpg_mpg_') ? 1 : 0;
    if (aDouble !== bDouble) return aDouble - bDouble;
    const aMaster = a.id.startsWith('mpg_') ? 0 : 1;
    const bMaster = b.id.startsWith('mpg_') ? 0 : 1;
    if (aMaster !== bMaster) return aMaster - bMaster;
    return String(b.updatedAtIso || '').localeCompare(String(a.updatedAtIso || ''));
  });

  const keptIds = new Set<string>();
  for (const p of prioritized) {
    const idKey = String(p.id || '').trim().toLowerCase();
    const slugKey = String(p.slug || '').trim().toLowerCase();
    const labelKey = String(p.buttonLabel || p.title || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');
    if (!idKey || seenIds.has(idKey)) continue;
    if (slugKey && seenSlugs.has(slugKey)) continue;
    if (labelKey && seenLabels.has(labelKey)) continue;
    seenIds.add(idKey);
    if (slugKey) seenSlugs.add(slugKey);
    if (labelKey) seenLabels.add(labelKey);
    keptIds.add(p.id);
  }

  return pages.filter((p) => keptIds.has(p.id));
}

export function resolveCustomPages(
  settings?: Pick<StoreSettings, 'customPages'> | null
): CustomBuiltPage[] {
  const saved = settings?.customPages;
  if (!Array.isArray(saved)) {
    return DEFAULT_CUSTOM_PAGES.map((p) => ({
      ...p,
      categories: [...p.categories],
      items: p.items.map((it) => ({ ...it })),
    }));
  }
  const normalized = saved.map((p, idx) => ({
    ...p,
    id: String(p.id || `cp-${idx}`),
    slug: String(p.slug || `custom-page-${idx}`)
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-'),
    title: String(p.title || 'Untitled Custom Page').trim(),
    subtitle:
      String(p.subtitle || '').trim() ===
      'Curated showcase created with Zero-Code Page & Button Studio.'
        ? 'Curated showcase created with Create Page & Button Studio.'
        : String(p.subtitle || '').trim(),
    categoryLabel: String(p.categoryLabel || 'Custom Module').trim(),
    icon: String(p.icon || 'auto_awesome'),
    iconSizePx: clampIconSizePx(p.iconSizePx, 18),
    published: p.published !== false,
    showInAdminSidebar: p.showInAdminSidebar !== false,
    showInStorefrontNav: Boolean(p.showInStorefrontNav),
    showBrandLogo: p.showBrandLogo !== false,
    buttonLabel: String(p.buttonLabel || p.title || 'Custom Page').trim(),
    buttonStyle: p.buttonStyle || 'outline',
    buttonShape: p.buttonShape || 'rounded',
    buttonBorderPx: p.buttonBorderPx || 1.5,
    buttonBgColor: p.buttonBgColor || '#411902',
    buttonTextColor: p.buttonTextColor || '#FFF8F0',
    showIconOnButton: p.showIconOnButton !== false,
    primaryColor: p.primaryColor || '#411902',
    textColor: p.textColor || '#1D1B17',
    cardBgColor: p.cardBgColor || '#FFFFFF',
    bgMode: p.bgMode || 'solid',
    bgColor: p.bgColor || '#FFF8F0',
    bgGradientEnd: p.bgGradientEnd || '#F4E5D2',
    tilePattern: p.tilePattern || 'none',
    tileOpacity: Number.isFinite(Number(p.tileOpacity)) ? Number(p.tileOpacity) : 8,
    showBanner: p.showBanner !== false,
    bannerHeight: p.bannerHeight || 'standard',
    bannerOverlayOpacity: Number.isFinite(Number(p.bannerOverlayOpacity))
      ? Number(p.bannerOverlayOpacity)
      : 55,
    displayFont: p.displayFont || 'Playfair Display',
    bodyFont: p.bodyFont || 'Plus Jakarta Sans',
    fontSizeScale: p.fontSizeScale || 'standard',
    categories: Array.isArray(p.categories) ? p.categories : ['Featured'],
    items: Array.isArray(p.items)
      ? p.items.map((it: CustomPageItem, iIdx: number) => ({
          id: String(it.id || `cpi-${idx}-${iIdx}`),
          title: String(it.title || 'New Item').trim(),
          category: String(it.category || p.categories?.[0] || 'Featured').trim(),
          imageUrl: it.imageUrl,
          price: Math.max(0, Math.round(Number(it.price) || 0)),
          unitLabel: String(it.unitLabel || 'per unit').trim(),
          qualityGrade: String(it.qualityGrade || 'Premium Quality').trim(),
          description: String(it.description || '').trim(),
          ctaLabel: String(it.ctaLabel || 'Book / Inquire').trim(),
          active: it.active !== false,
        }))
      : [],
    updatedAtIso: String(p.updatedAtIso || new Date().toISOString()),
  }));

  return dedupeCustomPages(normalized);
}

export function createBlankCustomPage(index: number): CustomBuiltPage {
  const ts = Date.now();
  return {
    id: `cp-${ts}`,
    slug: `custom-studio-${index + 1}`,
    title: `New Studio Page ${index + 1}`,
    subtitle: 'Curated showcase created with Create Page & Button Studio.',
    categoryLabel: 'Bespoke Showcase',
    icon: 'auto_awesome',
    iconSizePx: 18,
    published: true,
    showInAdminSidebar: true,
    showInStorefrontNav: true,
    showBrandLogo: true,
    customHeaderNote: 'One More Scoop · Quality & Price Verified',
    buttonLabel: `Custom Page ${index + 1}`,
    buttonStyle: 'solid',
    buttonShape: 'rounded',
    buttonBorderPx: 1.5,
    buttonBgColor: '#411902',
    buttonTextColor: '#FFF8F0',
    showIconOnButton: true,
    primaryColor: '#411902',
    textColor: '#1D1B17',
    cardBgColor: '#FFFFFF',
    bgMode: 'gradient',
    bgColor: '#FFFDF9',
    bgGradientEnd: '#F7EDE2',
    tilePattern: 'none',
    tileOpacity: 5,
    showBanner: true,
    bannerImageUrl: '/src/assets/images/catering_royal_banquet_1797269102431.jpg',
    bannerHeight: 'standard',
    bannerOverlayOpacity: 50,
    displayFont: 'Playfair Display',
    bodyFont: 'Plus Jakarta Sans',
    fontSizeScale: 'standard',
    categories: ['Signature Setup', 'Add-On Services'],
    items: [
      {
        id: `cpi-${ts}-1`,
        title: 'Royal Bespoke Showcase Package',
        category: 'Signature Setup',
        imageUrl: '/src/assets/images/catering_royal_banquet_1797269102431.jpg',
        price: 4999,
        unitLabel: 'per event setup',
        qualityGrade: 'A++ Boutique Standard',
        description:
          'Edit title, quality grade, price, category and upload any photo from the studio panel.',
        ctaLabel: 'Request Quote',
        active: true,
      },
    ],
    updatedAtIso: new Date().toISOString(),
  };
}
