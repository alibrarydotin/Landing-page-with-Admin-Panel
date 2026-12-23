import type { LockedCakeDesign, OrderItem } from '../types/oms';

export const MY_SUBMITTED_CAKES_KEY = 'oms_customer_cake_designs_v1';
export const MAX_SAVED_CUSTOMER_CAKES = 15;

export const DRIP_PLACEMENT_OPTIONS = [
  'None',
  'Top Tier Only',
  'Bottom Tier Only',
  'All Tiers',
] as const;

export const DRIP_STYLE_OPTIONS = [
  'Classic Glossy',
  'Thick Ganache',
  'Metallic Ribbon',
] as const;

export const TOP_BORDER_OPTIONS = [
  'None',
  'Pearls',
  'Swirl Rosettes',
  'Gold Leaf Flakes',
  'Fresh Berries',
  'Macaron Crown',
] as const;

export const BOTTOM_BORDER_OPTIONS = [
  'None',
  'Pearl Beading',
  'Shell Border',
  'Ruffle Trim',
  'Ribbon Band',
] as const;

export const SIDE_TEXTURE_OPTIONS = [
  'Smooth Velvet',
  'Horizontal Combs',
  'Rustic Palette',
  'Quilted Diamond',
  'Ombre Fade',
] as const;

export const SURFACE_FINISH_OPTIONS = [
  'Matte Satin',
  'Pearl Lustre',
  'Edible Gold Dust',
] as const;

export const GARNISH_SCATTER_OPTIONS = [
  'None',
  'Gold Sugar Pearls',
  'Edible Petals',
  'Confetti Mix',
] as const;

export type CakeDripPlacement = (typeof DRIP_PLACEMENT_OPTIONS)[number];
export type CakeDripStyle = (typeof DRIP_STYLE_OPTIONS)[number];
export type CakeTopBorderStyle = (typeof TOP_BORDER_OPTIONS)[number];
export type CakeBottomBorderStyle = (typeof BOTTOM_BORDER_OPTIONS)[number];
export type CakeSideTexture = (typeof SIDE_TEXTURE_OPTIONS)[number];
export type CakeSurfaceFinish = (typeof SURFACE_FINISH_OPTIONS)[number];
export type CakeGarnishScatter = (typeof GARNISH_SCATTER_OPTIONS)[number];

export function readSavedCustomerCakeDesigns(): LockedCakeDesign[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(MY_SUBMITTED_CAKES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? (parsed as LockedCakeDesign[]).slice(0, MAX_SAVED_CUSTOMER_CAKES)
      : [];
  } catch {
    return [];
  }
}

export function writeSavedCustomerCakeDesigns(items: LockedCakeDesign[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      MY_SUBMITTED_CAKES_KEY,
      JSON.stringify(items.slice(0, MAX_SAVED_CUSTOMER_CAKES))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function upsertSavedCustomerCakeDesign(design: LockedCakeDesign): LockedCakeDesign[] {
  const existing = readSavedCustomerCakeDesigns();
  const next = [
    design,
    ...existing.filter((d) => d.id !== design.id && d.lockCode !== design.lockCode),
  ].slice(0, MAX_SAVED_CUSTOMER_CAKES);
  writeSavedCustomerCakeDesigns(next);
  return next;
}

export function deleteSavedCustomerCakeDesign(idOrCode: string): LockedCakeDesign[] {
  const existing = readSavedCustomerCakeDesigns();
  const next = existing.filter((d) => d.id !== idOrCode && d.lockCode !== idOrCode);
  writeSavedCustomerCakeDesigns(next);
  return next;
}

/**
 * Resolves the full LockedCakeDesign blueprint for an OrderItem in Admin/Kitchen.
 * Checks embedded item.customCakeSpec first, then falls back to matching by
 * customCakeLockCode or [#OMS-CAKE-xxxx] tag in item.name against lockedCakeDesigns.
 */
export function resolveOrderItemCakeSpec(
  item: OrderItem,
  lockedCakeDesigns: LockedCakeDesign[] = []
): LockedCakeDesign | undefined {
  if (item.customCakeSpec) {
    return item.customCakeSpec;
  }
  const directCode = item.customCakeLockCode?.trim().toUpperCase();
  const regexMatch = item.name.match(/#OMS-CAKE-[A-Z0-9]+/i);
  const resolvedCode = directCode || regexMatch?.[0]?.toUpperCase();
  if (resolvedCode) {
    const matched = lockedCakeDesigns.find(
      (d) => d.lockCode.trim().toUpperCase() === resolvedCode
    );
    if (matched) return matched;
  }
  if (item.menuItemId.startsWith('cake-')) {
    const idCode = item.menuItemId.slice(5).trim().toUpperCase();
    return lockedCakeDesigns.find(
      (d) => d.lockCode.trim().toUpperCase() === idCode
    );
  }
  return undefined;
}
