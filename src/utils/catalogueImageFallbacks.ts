import type { CatalogueItemDoc, MasterCataloguePageDoc } from '../types/oms';

/**
 * The 7 original seed images that were previously reused across all 21 collections.
 * Any custom uploaded cloud URL (ImageKit, Cloudinary, R2, etc.) is NEVER in this set
 * and is always preserved untouched.
 */
export const LEGACY_REPEATED_SEED_IMAGES = new Set<string>([
  '/src/assets/images/catering_royal_banquet_1797269102431.jpg',
  '/src/assets/images/decor_luxury_arch_backdrop_1797497188673.jpg',
  '/src/assets/images/decor_table_topper_kit_1797497187039.jpg',
  '/src/assets/images/event_gelato_cart_1797092463947.jpg',
  '/src/assets/images/event_party_decor_kit_1797146816747.jpg',
  '/src/assets/images/exhibition_gala_hero_1797269100860.jpg',
  '/src/assets/images/hero_signature_feast_1797193560650.jpg',
]);

/**
 * 21 distinct, category-relevant image URLs — one unique image per collection (A–U).
 * Every file exists in /src/assets/images/ and is copied to dist/ by vite.config.ts.
 */
export const UNIQUE_PAGE_FALLBACK_BY_CODE: Record<string, string> = {
  A: '/src/assets/images/occasion_wedding_shaadi_1797680299654.jpg', // Wedding Planning
  B: '/src/assets/images/decor_luxury_arch_backdrop_1797497188673.jpg', // Wedding Decor
  C: '/src/assets/images/catering_royal_banquet_1797269102431.jpg', // Catering & Menus
  D: '/src/assets/images/event_party_decor_kit_1797146816747.jpg', // Birthday & Parties
  E: '/src/assets/images/exhibition_gala_hero_1797269100860.jpg', // Corporate Events
  F: '/src/assets/images/occasion_housewarming_festival_1797680300474.jpg', // Tent & Pandal
  G: '/src/assets/images/occasion_reception_sangeet_1797680299821.jpg', // Venues & Halls
  H: '/src/assets/images/wedding_invite_gallery_two_1798538487044.jpg', // Photo & Cinema
  I: '/src/assets/images/wedding_invite_sangeet_reception_1798538485971.jpg', // DJ & Artists
  J: '/src/assets/images/wedding_invite_couple_hero_1798538486422.jpg', // Makeup & Mehendi
  K: '/src/assets/images/occasion_engagement_ring_1797680301630.jpg', // Invites & Cards
  L: '/src/assets/images/event_organiser_rohan_1797269104893.jpg', // Hospitality & Fleet
  M: '/src/assets/images/event_gelato_cart_1797092463947.jpg', // Gelato & Cakes
  N: '/src/assets/images/occasion_baby_shower_1797680300112.jpg', // Party Supplies
  O: '/src/assets/images/gift_celebration_hamper_1797497190483.jpg', // Gift Hampers
  P: '/src/assets/images/master_chef_aarav_1797269102837.jpg', // Security & Valet / Ops Crew
  Q: '/src/assets/images/wedding_invite_haldi_mehendi_1798538485736.jpg', // Haldi & Mehendi
  R: '/src/assets/images/master_chef_meera_1797269102894.jpg', // Power & Climate / Production
  S: '/src/assets/images/gift_student_educational_hamper_1797497190541.jpg', // Signage & Print Kits
  T: '/src/assets/images/decor_table_topper_kit_1797497187039.jpg', // Tableware & Crockery
  U: '/src/assets/images/hero_signature_feast_1797193560650.jpg', // Combo Packages
};

export const UNIQUE_PAGE_FALLBACK_BY_SLUG: Record<string, string> = {
  'wedding-planning': UNIQUE_PAGE_FALLBACK_BY_CODE.A,
  'wedding-decoration': UNIQUE_PAGE_FALLBACK_BY_CODE.B,
  'catering-food-services': UNIQUE_PAGE_FALLBACK_BY_CODE.C,
  'birthday-private-party': UNIQUE_PAGE_FALLBACK_BY_CODE.D,
  'corporate-events': UNIQUE_PAGE_FALLBACK_BY_CODE.E,
  'tent-pandal-infrastructure': UNIQUE_PAGE_FALLBACK_BY_CODE.F,
  'venue-banquet-directory': UNIQUE_PAGE_FALLBACK_BY_CODE.G,
  'photography-videography': UNIQUE_PAGE_FALLBACK_BY_CODE.H,
  'entertainment-music': UNIQUE_PAGE_FALLBACK_BY_CODE.I,
  'makeup-bridal-styling': UNIQUE_PAGE_FALLBACK_BY_CODE.J,
  'invitations-stationery': UNIQUE_PAGE_FALLBACK_BY_CODE.K,
  'hospitality-logistics': UNIQUE_PAGE_FALLBACK_BY_CODE.L,
  'bakery-desserts-icecream': UNIQUE_PAGE_FALLBACK_BY_CODE.M,
  'party-decor-retail-kits': UNIQUE_PAGE_FALLBACK_BY_CODE.N,
  'festive-return-gifting': UNIQUE_PAGE_FALLBACK_BY_CODE.O,
  'security-crowd-management': UNIQUE_PAGE_FALLBACK_BY_CODE.P,
  'mehendi-haldi-ritual-themes': UNIQUE_PAGE_FALLBACK_BY_CODE.Q,
  'utility-power-climate-control': UNIQUE_PAGE_FALLBACK_BY_CODE.R,
  'signage-printing-stage-media': UNIQUE_PAGE_FALLBACK_BY_CODE.S,
  'catering-utilities-tableware': UNIQUE_PAGE_FALLBACK_BY_CODE.T,
  'combo-wedding-event-packages': UNIQUE_PAGE_FALLBACK_BY_CODE.U,
};

export const ALL_UNIQUE_FALLBACK_IMAGES: string[] = [
  ...Object.values(UNIQUE_PAGE_FALLBACK_BY_CODE),
  '/src/assets/images/cake_example_anniversary_tier_1797497187559.jpg',
  '/src/assets/images/cake_example_kids_theme_1797497187583.jpg',
  '/src/assets/images/product_berry_ganache_cake_1797087066044.jpg',
  '/src/assets/images/product_redvelvet_biscoff_cake_1797146817034.jpg',
  '/src/assets/images/product_pistachio_mango_gelato_1797146815096.jpg',
  '/src/assets/images/product_dark_truffle_scoop_1797087065268.jpg',
  '/src/assets/images/product_waffle_brownie_sundae_1797087067336.jpg',
  '/src/assets/images/product_walnut_brownie_waffle_1797146816946.jpg',
  '/src/assets/images/product_creamy_alfredo_pasta_1797092462818.jpg',
  '/src/assets/images/product_arrabbiata_pesto_pasta_1797146815082.jpg',
  '/src/assets/images/product_hazelnut_cold_coffee_1797087069799.jpg',
  '/src/assets/images/product_mocha_biscoff_coffee_1797146812951.jpg',
];

const ITEM_FALLBACKS_BY_CODE: Record<string, string[]> = {
  A: [
    UNIQUE_PAGE_FALLBACK_BY_CODE.A,
    '/src/assets/images/wedding_invite_couple_hero_1798538486422.jpg',
    '/src/assets/images/occasion_reception_sangeet_1797680299821.jpg',
  ],
  B: [
    UNIQUE_PAGE_FALLBACK_BY_CODE.B,
    '/src/assets/images/decor_table_topper_kit_1797497187039.jpg',
    '/src/assets/images/wedding_invite_haldi_mehendi_1798538485736.jpg',
  ],
  C: [
    UNIQUE_PAGE_FALLBACK_BY_CODE.C,
    '/src/assets/images/product_creamy_alfredo_pasta_1797092462818.jpg',
    '/src/assets/images/product_arrabbiata_pesto_pasta_1797146815082.jpg',
    '/src/assets/images/hero_signature_feast_1797193560650.jpg',
  ],
  D: [
    UNIQUE_PAGE_FALLBACK_BY_CODE.D,
    '/src/assets/images/cake_example_kids_theme_1797497187583.jpg',
    '/src/assets/images/occasion_baby_shower_1797680300112.jpg',
  ],
  M: [
    UNIQUE_PAGE_FALLBACK_BY_CODE.M,
    '/src/assets/images/product_pistachio_mango_gelato_1797146815096.jpg',
    '/src/assets/images/product_berry_ganache_cake_1797087066044.jpg',
    '/src/assets/images/product_dark_truffle_scoop_1797087065268.jpg',
    '/src/assets/images/cake_example_anniversary_tier_1797497187559.jpg',
    '/src/assets/images/product_redvelvet_biscoff_cake_1797146817034.jpg',
    '/src/assets/images/product_waffle_brownie_sundae_1797087067336.jpg',
    '/src/assets/images/product_hazelnut_cold_coffee_1797087069799.jpg',
  ],
};

function stableHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function isCustomCloudImageUrl(url?: string | null): boolean {
  const clean = (url || '').trim();
  if (!clean) return false;
  if (
    clean.startsWith('https://') ||
    clean.startsWith('http://') ||
    clean.startsWith('data:image/') ||
    clean.startsWith('blob:')
  ) {
    return true;
  }
  return !LEGACY_REPEATED_SEED_IMAGES.has(clean);
}

export function getUniquePageFallbackImage(page?: {
  pageCode?: string;
  slug?: string;
  id?: string;
}): string {
  const code = (page?.pageCode || '').trim().toUpperCase();
  if (code && UNIQUE_PAGE_FALLBACK_BY_CODE[code]) {
    return UNIQUE_PAGE_FALLBACK_BY_CODE[code];
  }
  const slug = (page?.slug || '').trim().toLowerCase();
  if (slug && UNIQUE_PAGE_FALLBACK_BY_SLUG[slug]) {
    return UNIQUE_PAGE_FALLBACK_BY_SLUG[slug];
  }
  const key = page?.id || slug || code || 'default';
  const pool = Object.values(UNIQUE_PAGE_FALLBACK_BY_CODE);
  return pool[stableHash(key) % pool.length];
}

/**
 * Returns the set of legacy seed image URLs that appear on more than one page
 * so we only upgrade duplicated legacy defaults and NEVER touch custom uploads
 * or intentionally unique photos.
 */
export function buildDuplicateLegacyBannerSet(
  pages: Array<{ bannerImageUrl?: string }>
): Set<string> {
  const counts = new Map<string, number>();
  pages.forEach((p) => {
    const url = (p.bannerImageUrl || '').trim();
    if (!url || !LEGACY_REPEATED_SEED_IMAGES.has(url)) return;
    counts.set(url, (counts.get(url) || 0) + 1);
  });
  const dupes = new Set<string>();
  counts.forEach((count, url) => {
    if (count > 1) dupes.add(url);
  });
  return dupes;
}

/**
 * Resolves a collection's banner image so that:
 * 1. Custom uploaded cloud URLs (ImageKit / Cloudinary / R2 / etc.) always win.
 * 2. Empty or duplicated legacy seed URLs resolve to that collection's unique,
 *    category-relevant photo so no unrelated collections repeat the same cover.
 */
export function resolveUniquePageBannerUrl(
  page: Pick<MasterCataloguePageDoc, 'id' | 'slug' | 'pageCode' | 'bannerImageUrl'> | undefined,
  duplicateLegacySet?: Set<string>
): string {
  if (!page) return '';
  const raw = (page.bannerImageUrl || '').trim();
  if (raw && isCustomCloudImageUrl(raw)) {
    return raw;
  }
  if (raw && LEGACY_REPEATED_SEED_IMAGES.has(raw)) {
    const canonicalForPage = getUniquePageFallbackImage(page);
    if (!duplicateLegacySet || duplicateLegacySet.has(raw) || raw !== canonicalForPage) {
      return canonicalForPage;
    }
    return raw;
  }
  if (raw) return raw;
  return getUniquePageFallbackImage(page);
}

/**
 * Resolves a service/item thumbnail so that custom cloud URLs always win, while
 * empty or repeated legacy seed defaults pick a unique, category-relevant image
 * within the currently rendered card list.
 */
export function resolveUniqueItemImageUrl(
  item: Pick<CatalogueItemDoc, 'id' | 'skuCode' | 'mainImageUrl' | 'pageId'> & {
    title?: string;
  },
  page?: Pick<MasterCataloguePageDoc, 'id' | 'slug' | 'pageCode' | 'bannerImageUrl'>,
  usedUrlsInGrid?: Set<string>
): string {
  const raw = (item.mainImageUrl || '').trim();
  if (raw && isCustomCloudImageUrl(raw)) {
    usedUrlsInGrid?.add(raw);
    return raw;
  }

  // Keep raw legacy image if it hasn't been used yet in this visible grid
  if (raw && !usedUrlsInGrid?.has(raw) && !LEGACY_REPEATED_SEED_IMAGES.has(raw)) {
    usedUrlsInGrid?.add(raw);
    return raw;
  }

  const pageCode = (page?.pageCode || '').trim().toUpperCase();
  const preferredPool = [
    ...(ITEM_FALLBACKS_BY_CODE[pageCode] || []),
    getUniquePageFallbackImage(page),
    ...ALL_UNIQUE_FALLBACK_IMAGES,
  ];
  const dedupedPool = Array.from(new Set(preferredPool.filter(Boolean)));
  const startIdx = stableHash(`${item.id || ''}:${item.skuCode || ''}:${item.title || ''}`) % dedupedPool.length;

  for (let offset = 0; offset < dedupedPool.length; offset++) {
    const candidate = dedupedPool[(startIdx + offset) % dedupedPool.length];
    if (!usedUrlsInGrid || !usedUrlsInGrid.has(candidate)) {
      usedUrlsInGrid?.add(candidate);
      return candidate;
    }
  }

  const fallback = raw || getUniquePageFallbackImage(page);
  usedUrlsInGrid?.add(fallback);
  return fallback;
}
