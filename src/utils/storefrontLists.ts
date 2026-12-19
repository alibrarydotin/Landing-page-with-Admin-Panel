import {
  StorefrontCraftPillar,
  StorefrontCraftPillarIcon,
  StorefrontReviewHighlight,
  StoreSettings,
} from '../types/oms';

export const DEFAULT_PICKUP_SLOTS: string[] = [
  'Ready in 20 mins',
  'Today · 6:00 PM',
  'Today · 7:30 PM',
  'Today · 9:00 PM',
];

export const DEFAULT_REVIEW_HIGHLIGHTS: StorefrontReviewHighlight[] = [
  {
    label: 'Rich Artisanal Flavour',
    snippet: 'Rich, creamy artisanal flavours that stood out immediately.',
  },
  {
    label: 'Warm Hospitality',
    snippet: 'Warm, attentive hospitality from the Renukoot parlour team.',
  },
  {
    label: 'Celebration Setup',
    snippet: 'Thoughtful celebration presentation that every guest loved.',
  },
  {
    label: 'Fresh & Hygienic',
    snippet: 'Immaculate freshness, hygiene, and beautifully plated servings.',
  },
];

export const DEFAULT_CRAFT_PILLARS: StorefrontCraftPillar[] = [
  {
    icon: 'sparkles',
    title: 'Pure A2 Dairy & Single-Origin Cocoa',
    text: 'Every gelato batch is slow-churned in small tubs with 70% Belgian couverture chocolate, real saffron, and fresh dairy cream—never synthetic premixes.',
  },
  {
    icon: 'coffee',
    title: 'Chikmagalur Estate Arabica',
    text: 'Our cold brews and hazelnut frappes are extracted fresh from medium-dark Chikmagalur estate beans for rich crema without bitterness.',
  },
  {
    icon: 'flame',
    title: '100% Pure Veg & Eggless Celebrations',
    text: 'From warm Belgian waffles and durum wheat pastas to custom 2-tier celebration cakes, every kitchen counter is strictly Pure Veg & Eggless-friendly.',
  },
];

export const CRAFT_PILLAR_ICON_OPTIONS: {
  id: StorefrontCraftPillarIcon;
  label: string;
}[] = [
  { id: 'sparkles', label: 'Sparkles / Purity' },
  { id: 'coffee', label: 'Coffee / Craft' },
  { id: 'flame', label: 'Kitchen / Fresh' },
  { id: 'award', label: 'Award / Quality' },
  { id: 'heart', label: 'Hospitality' },
  { id: 'leaf', label: 'Pure Veg / Natural' },
  { id: 'shield', label: 'Hygiene / Safety' },
  { id: 'star', label: 'Signature' },
];

export function resolvePickupSlots(settings?: Partial<StoreSettings> | null): string[] {
  const raw = settings?.pickupSlots;
  if (!Array.isArray(raw)) return DEFAULT_PICKUP_SLOTS;
  const cleaned = raw.map((s) => String(s || '').trim()).filter(Boolean);
  return cleaned.length > 0 ? cleaned : DEFAULT_PICKUP_SLOTS;
}

export function resolveReviewHighlights(
  settings?: Partial<StoreSettings> | null
): StorefrontReviewHighlight[] {
  const raw = settings?.reviewHighlights;
  if (!Array.isArray(raw)) return DEFAULT_REVIEW_HIGHLIGHTS;
  const cleaned = raw
    .map((h) => ({
      label: String(h?.label || '').trim(),
      snippet: String(h?.snippet || '').trim(),
    }))
    .filter((h) => h.label && h.snippet);
  return cleaned.length > 0 ? cleaned : DEFAULT_REVIEW_HIGHLIGHTS;
}

export function resolveCraftPillars(
  settings?: Partial<StoreSettings> | null
): StorefrontCraftPillar[] {
  const raw = settings?.craftPillars;
  if (!Array.isArray(raw)) return DEFAULT_CRAFT_PILLARS;
  const validIcons = new Set<StorefrontCraftPillarIcon>(
    CRAFT_PILLAR_ICON_OPTIONS.map((o) => o.id)
  );
  const cleaned = raw
    .map((p) => {
      const iconCandidate = String(p?.icon || 'sparkles') as StorefrontCraftPillarIcon;
      return {
        icon: validIcons.has(iconCandidate) ? iconCandidate : 'sparkles',
        title: String(p?.title || '').trim(),
        text: String(p?.text || '').trim(),
      };
    })
    .filter((p) => p.title && p.text);
  return cleaned.length > 0 ? cleaned : DEFAULT_CRAFT_PILLARS;
}
