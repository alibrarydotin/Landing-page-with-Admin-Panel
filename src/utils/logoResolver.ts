import { STITCH_LOGO_URL } from '../data/seedData';
import type { LandingThemeSettings, LogoSlotKey, LogoSlotSource } from '../types/oms';

export const CLOUDINARY_STORE_PIN_LOGO_URL =
  'https://res.cloudinary.com/zdwypvsx/image/upload/f_auto/q_auto/OMS_Logo_Circle.jpg';

export const DEFAULT_LOGO_PLACEMENTS: Record<LogoSlotKey, LogoSlotSource> = {
  landingHeader: 'admin',
  mobileSidebar: 'circle',
  landingHeroBadge: 'admin',
  landingFooter: 'circle',
  storeMapPin: 'circle',
  eventsPage: 'circle',
  adminSidebar: 'admin',
  adminLogin: 'admin',
  thermalBills: 'circle',
  pdfReports: 'circle',
  shareCards: 'circle',
};

export interface LogoSlotDescriptor {
  key: LogoSlotKey;
  label: string;
  area: 'Website' | 'Admin' | 'Bills & PDF';
  description: string;
}

export const LOGO_SLOT_DESCRIPTORS: LogoSlotDescriptor[] = [
  {
    key: 'landingHeader',
    label: 'Landing Page Top Navbar',
    area: 'Website',
    description: 'Main header bar logo beside One More Scoop brand title',
  },
  {
    key: 'mobileSidebar',
    label: 'Mobile Sidebar Drawer',
    area: 'Website',
    description: 'Logo inside the mobile slide-out navigation menu',
  },
  {
    key: 'landingHeroBadge',
    label: 'Hero Flagship Location Pill',
    area: 'Website',
    description: 'Floating pill above the homepage hero headline',
  },
  {
    key: 'landingFooter',
    label: 'Landing Page Bottom Footer',
    area: 'Website',
    description: 'Bottom footer brand logo (circle seal)',
  },
  {
    key: 'storeMapPin',
    label: 'Store Map Pin & Details Strip',
    area: 'Website',
    description: 'Google Map marker pin & store details emblem beneath the map',
  },
  {
    key: 'eventsPage',
    label: 'Events & Celebrations Page',
    area: 'Website',
    description: 'Celebrations & Live Catering Showcase header badge',
  },
  {
    key: 'adminSidebar',
    label: 'OMS Admin Left Sidebar',
    area: 'Admin',
    description: 'Admin dashboard sidebar header beside OMS Admin',
  },
  {
    key: 'adminLogin',
    label: 'Admin Login Screen',
    area: 'Admin',
    description: 'Owner & staff sign-in portal header logo',
  },
  {
    key: 'thermalBills',
    label: 'POS Thermal Bills & KOT',
    area: 'Bills & PDF',
    description: '80mm / 58mm walk-in thermal invoices & kitchen tickets',
  },
  {
    key: 'pdfReports',
    label: 'Branded A4 PDF Reports',
    area: 'Bills & PDF',
    description: 'A4 revenue, ledger, GST, inventory & invoice PDFs',
  },
  {
    key: 'shareCards',
    label: 'Brochure Snip & Share Cards',
    area: 'Bills & PDF',
    description: 'Circular logo emblem on clipped WhatsApp/Instagram reader poster cards',
  },
];

export function resolveLogoSlotSource(
  theme: LandingThemeSettings | undefined,
  slot: LogoSlotKey
): LogoSlotSource {
  const configured = theme?.logoPlacements?.[slot];
  if (configured === 'admin' || configured === 'circle') {
    return configured;
  }
  return DEFAULT_LOGO_PLACEMENTS[slot];
}

export function resolveSlotLogoSrc(
  theme: LandingThemeSettings | undefined,
  slot: LogoSlotKey
): string {
  const source = resolveLogoSlotSource(theme, slot);
  const adminUrl = theme?.adminLogoUrl?.trim();
  const circleUrl = theme?.brandLogoUrl?.trim();
  const mapPinCustomUrl = theme?.mapPinLogoUrl?.trim();
  const mobileSidebarCustomUrl = theme?.mobileSidebarLogoUrl?.trim();

  if (source === 'admin') {
    return adminUrl || STITCH_LOGO_URL;
  }
  if (slot === 'storeMapPin') {
    return mapPinCustomUrl || circleUrl || CLOUDINARY_STORE_PIN_LOGO_URL;
  }
  if (slot === 'mobileSidebar') {
    return mobileSidebarCustomUrl || circleUrl || STITCH_LOGO_URL;
  }
  if (slot === 'shareCards') {
    return circleUrl || CLOUDINARY_STORE_PIN_LOGO_URL;
  }
  return circleUrl || STITCH_LOGO_URL;
}

export function resolveSlotLogoInfo(
  theme: LandingThemeSettings | undefined,
  slot: LogoSlotKey
): {
  src: string;
  source: LogoSlotSource;
  shape: 'circle' | 'rounded' | 'square';
} {
  const source = resolveLogoSlotSource(theme, slot);
  const src = resolveSlotLogoSrc(theme, slot);
  // Bottom footer always stays circular per design requirement; other circle-assigned slots also use circle frame
  const shape: 'circle' | 'rounded' | 'square' =
    slot === 'landingFooter' || source === 'circle'
      ? 'circle'
      : theme?.adminLogoShape ?? 'rounded';

  return { src, source, shape };
}
