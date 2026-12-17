import {
  BulkInquiry,
  BulkPackage,
  CateringPricingConfig,
} from '../types/oms';

export const DEFAULT_CATERING_PRICING_CONFIG: CateringPricingConfig = {
  occasions: [
    {
      id: 'occ-wedding',
      label: 'Wedding / Shaadi',
      basePerPlate: 260,
      desc: 'Grand live dessert & gourmet counters',
      active: true,
    },
    {
      id: 'occ-reception',
      label: 'Reception / Sangeet',
      basePerPlate: 240,
      desc: 'Evening banquet & cold brew bars',
      active: true,
    },
    {
      id: 'occ-birthday',
      label: 'Birthday Party',
      basePerPlate: 185,
      desc: 'Gelato, waffles, cakes & decor',
      active: true,
    },
    {
      id: 'occ-engagement',
      label: 'Engagement / Ring Ceremony',
      basePerPlate: 225,
      desc: 'Artisanal plated sweet bar',
      active: true,
    },
    {
      id: 'occ-anniversary',
      label: 'Anniversary Celebration',
      basePerPlate: 210,
      desc: 'Intimate luxury dessert service',
      active: true,
    },
    {
      id: 'occ-corporate',
      label: 'Corporate & Office Gala',
      basePerPlate: 200,
      desc: 'Zero-queue executive counters',
      active: true,
    },
    {
      id: 'occ-baby-shower',
      label: 'Baby Shower / Naming',
      basePerPlate: 180,
      desc: 'Pastel theme scoops & patisserie',
      active: true,
    },
    {
      id: 'occ-housewarming',
      label: 'Housewarming / Festival',
      basePerPlate: 175,
      desc: '100% pure-veg family catering',
      active: true,
    },
  ],
  liveCounters: [
    {
      id: 'ctr-gelato',
      name: 'Live Artisanal Gelato Cart',
      price: 4500,
      note: '6 handcrafted flavours + waffle cones',
      active: true,
    },
    {
      id: 'ctr-waffle',
      name: 'Fresh Belgian Waffle Station',
      price: 3800,
      note: 'Crisp cast-iron waffles & dark fudge',
      active: true,
    },
    {
      id: 'ctr-pasta',
      name: 'Hot Gourmet Pasta Bar',
      price: 4200,
      note: 'Live Alfredo, Arrabbiata & Pesto toss',
      active: true,
    },
    {
      id: 'ctr-coffee',
      name: 'Chilled Cold Coffee & Frappe Bar',
      price: 3200,
      note: 'Hazelnut, Biscoff & Mocha shakes',
      active: true,
    },
    {
      id: 'ctr-fountain',
      name: 'Dual Belgian Chocolate Fountain',
      price: 3500,
      note: 'Fresh fruits, brownie bites & marshmallows',
      active: true,
    },
    {
      id: 'ctr-cake-table',
      name: 'Celebration Cake & Patisserie Table',
      price: 4000,
      note: 'Tiered eggless cake + petit pastries',
      active: true,
    },
  ],
  decorAddons: [
    { id: 'dec-arch', name: 'Branded Logo Balloon Arch', price: 1800, active: true },
    {
      id: 'dec-pavilion',
      name: 'Candlelit & Floral Pavilion Backdrop',
      price: 3600,
      active: true,
    },
    { id: 'dec-cake-floral', name: 'Cake Table Floral Styling', price: 2200, active: true },
    { id: 'dec-neon', name: 'Warm Fairy-Light & Neon Signage', price: 2400, active: true },
    { id: 'dec-pyro', name: 'Sparkler & Cold Pyro Entry Pack', price: 3000, active: true },
  ],
  servingStyles: [
    {
      style: 'Live Counter Service',
      perGuestDelta: 0,
      note: 'Chef-tended live stations & illuminated cart setup',
      active: true,
    },
    {
      style: 'Table Plated Dessert Bar',
      perGuestDelta: 0,
      note: 'Curated ceramic service directly to VIP guest tables',
      active: true,
    },
    {
      style: 'Pre-Packed Luxury Boxes',
      perGuestDelta: 0,
      note: 'Individually sealed insulated signature takeaway boxes',
      active: true,
    },
  ],
  discountTiers: [
    { id: 'tier-100', minGuests: 100, label: 'Family Tier', discountPct: 10 },
    { id: 'tier-250', minGuests: 250, label: 'Celebration Tier', discountPct: 15 },
    { id: 'tier-500', minGuests: 500, label: 'Royal Banquet', discountPct: 20 },
    { id: 'tier-1000', minGuests: 1000, label: 'Grand Shaadi', discountPct: 25 },
  ],
  staffBatchSize: 60,
  staffPerBatchRate: 1400,
  staffMinCharge: 2500,
  dryIceCharge: 1500,
  advancePercent: 25,
  minQuoteFloor: 3500,
  discountAppliesToFixedAddons: true,
  includedDishesCount: 4,
  extraDishPerGuestFee: 0,
};

function sanitizeNonNegInt(val: unknown, fallback: number, max = 1000000): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(max, Math.round(num)));
}

export function resolveCateringPricingConfig(
  raw?: Partial<CateringPricingConfig> | null
): CateringPricingConfig {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_CATERING_PRICING_CONFIG;
  }

  const occasions =
    Array.isArray(raw.occasions) && raw.occasions.length > 0
      ? raw.occasions.map((o, idx) => ({
          id: o.id || `occ-${idx}`,
          label: String(o.label || 'Custom Occasion').trim(),
          basePerPlate: Math.max(25, sanitizeNonNegInt(o.basePerPlate, 200, 10000)),
          desc: String(o.desc || 'Custom catering service').trim(),
          active: o.active !== false,
        }))
      : DEFAULT_CATERING_PRICING_CONFIG.occasions;

  const liveCounters =
    Array.isArray(raw.liveCounters) && raw.liveCounters.length > 0
      ? raw.liveCounters.map((c, idx) => ({
          id: c.id || `ctr-${idx}`,
          name: String(c.name || 'Live Counter').trim(),
          price: sanitizeNonNegInt(c.price, 3500, 250000),
          note: String(c.note || '').trim(),
          active: c.active !== false,
        }))
      : DEFAULT_CATERING_PRICING_CONFIG.liveCounters;

  const decorAddons =
    Array.isArray(raw.decorAddons) && raw.decorAddons.length > 0
      ? raw.decorAddons.map((d, idx) => ({
          id: d.id || `dec-${idx}`,
          name: String(d.name || 'Decor Enhancement').trim(),
          price: sanitizeNonNegInt(d.price, 2000, 250000),
          active: d.active !== false,
        }))
      : DEFAULT_CATERING_PRICING_CONFIG.decorAddons;

  const servingStyles =
    Array.isArray(raw.servingStyles) && raw.servingStyles.length > 0
      ? raw.servingStyles.map((s) => ({
          style: s.style,
          perGuestDelta: sanitizeNonNegInt(s.perGuestDelta, 0, 1000),
          note: String(s.note || '').trim(),
          active: s.active !== false,
        }))
      : DEFAULT_CATERING_PRICING_CONFIG.servingStyles;

  const discountTiers =
    Array.isArray(raw.discountTiers) && raw.discountTiers.length > 0
      ? [...raw.discountTiers]
          .map((t, idx) => ({
            id: t.id || `tier-${idx}`,
            minGuests: Math.max(10, sanitizeNonNegInt(t.minGuests, 100, 50000)),
            label: String(t.label || 'Volume Tier').trim(),
            discountPct: Math.min(60, sanitizeNonNegInt(t.discountPct, 10, 60)),
          }))
          .sort((a, b) => a.minGuests - b.minGuests)
      : DEFAULT_CATERING_PRICING_CONFIG.discountTiers;

  return {
    occasions,
    liveCounters,
    decorAddons,
    servingStyles,
    discountTiers,
    staffBatchSize: Math.max(10, sanitizeNonNegInt(raw.staffBatchSize, 60, 500)),
    staffPerBatchRate: sanitizeNonNegInt(raw.staffPerBatchRate, 1400, 50000),
    staffMinCharge: sanitizeNonNegInt(raw.staffMinCharge, 2500, 100000),
    dryIceCharge: sanitizeNonNegInt(raw.dryIceCharge, 1500, 50000),
    advancePercent: Math.max(5, Math.min(100, sanitizeNonNegInt(raw.advancePercent, 25, 100))),
    minQuoteFloor: sanitizeNonNegInt(raw.minQuoteFloor, 3500, 500000),
    discountAppliesToFixedAddons:
      typeof raw.discountAppliesToFixedAddons === 'boolean'
        ? raw.discountAppliesToFixedAddons
        : true,
    includedDishesCount: Math.max(1, sanitizeNonNegInt(raw.includedDishesCount, 4, 30)),
    extraDishPerGuestFee: sanitizeNonNegInt(raw.extraDishPerGuestFee, 0, 500),
  };
}

export interface CateringEstimateInput {
  eventType: string;
  guestCount: number;
  servingStyle?: NonNullable<BulkInquiry['servingStyle']>;
  selectedCounters: string[];
  selectedDecor: string[];
  selectedDishesCount?: number;
  staffRequired: boolean;
  dryIceBackup: boolean;
}

export interface CateringEstimateResult {
  safeGuestCount: number;
  basePerPlate: number;
  servingStyleDelta: number;
  extraDishesCount: number;
  extraDishPerGuest: number;
  effectiveMenuPerGuest: number;
  plateSubtotal: number;
  countersCost: number;
  decorCost: number;
  staffUnits: number;
  staffCost: number;
  dryIceCost: number;
  grossTotal: number;
  discountPct: number;
  discountTierLabel: string;
  discountSavings: number;
  netBeforeFloor: number;
  floorApplied: boolean;
  estimatedQuote: number;
  advancePercent: number;
  advanceAmount: number;
  balanceAmount: number;
  effectivePerGuest: number;
  exactPerGuest: number;
}

export function getMatchingDiscountTier(
  guestCount: number,
  config: CateringPricingConfig
): { discountPct: number; label: string } {
  const safeCount = Math.max(1, Math.round(guestCount));
  const sortedDesc = [...config.discountTiers].sort((a, b) => b.minGuests - a.minGuests);
  const matched = sortedDesc.find((t) => safeCount >= t.minGuests);
  if (!matched) {
    return { discountPct: 0, label: 'Boutique Gathering' };
  }
  return { discountPct: matched.discountPct, label: matched.label };
}

export function getGuestTierLabel(count: number, config: CateringPricingConfig): string {
  const safeCount = Math.max(1, Math.round(count));
  const tier = getMatchingDiscountTier(safeCount, config);
  if (tier.discountPct > 0) {
    return `${safeCount >= 1000 ? `${safeCount}+` : safeCount} Guests (${tier.label} · ${tier.discountPct}% Savings)`;
  }
  return `${safeCount} Guests (${tier.label})`;
}

export function calculateCateringEstimate(
  input: CateringEstimateInput,
  config: CateringPricingConfig
): CateringEstimateResult {
  const safeGuestCount = Math.max(10, Math.min(10000, Math.round(Number(input.guestCount) || 50)));
  const activeOccasions = config.occasions.filter((o) => o.active);
  const occasionMeta =
    activeOccasions.find((o) => o.label === input.eventType) ??
    config.occasions.find((o) => o.label === input.eventType) ??
    activeOccasions[0] ??
    config.occasions[0] ??
    DEFAULT_CATERING_PRICING_CONFIG.occasions[0];

  const basePerPlate = Math.max(1, Math.round(occasionMeta.basePerPlate));

  const styleMeta = input.servingStyle
    ? config.servingStyles.find((s) => s.style === input.servingStyle)
    : undefined;
  const servingStyleDelta = styleMeta ? Math.max(0, Math.round(styleMeta.perGuestDelta)) : 0;

  const dishesSelected = Math.max(0, Math.round(input.selectedDishesCount ?? 0));
  const extraDishesCount = Math.max(0, dishesSelected - config.includedDishesCount);
  const extraDishPerGuest = extraDishesCount * Math.max(0, Math.round(config.extraDishPerGuestFee));

  const effectiveMenuPerGuest = basePerPlate + servingStyleDelta + extraDishPerGuest;
  const plateSubtotal = safeGuestCount * effectiveMenuPerGuest;

  const countersCost = input.selectedCounters.reduce((sum, name) => {
    const found = config.liveCounters.find((c) => c.name === name && c.active);
    return sum + (found ? Math.max(0, Math.round(found.price)) : 0);
  }, 0);

  const decorCost = input.selectedDecor.reduce((sum, name) => {
    const found = config.decorAddons.find((d) => d.name === name && d.active);
    return sum + (found ? Math.max(0, Math.round(found.price)) : 0);
  }, 0);

  const staffUnits = input.staffRequired
    ? Math.max(1, Math.ceil(safeGuestCount / Math.max(10, config.staffBatchSize)))
    : 0;
  const staffCost = input.staffRequired
    ? Math.max(config.staffMinCharge, staffUnits * config.staffPerBatchRate)
    : 0;

  const dryIceCost = input.dryIceBackup ? config.dryIceCharge : 0;

  const grossTotal = plateSubtotal + countersCost + decorCost + staffCost + dryIceCost;

  const tier = getMatchingDiscountTier(safeGuestCount, config);
  const discountPct = tier.discountPct;
  const discountBase = config.discountAppliesToFixedAddons ? grossTotal : plateSubtotal;
  const discountSavings = Math.round((discountBase * discountPct) / 100);

  const netBeforeFloor = Math.max(0, grossTotal - discountSavings);
  const floorApplied = netBeforeFloor < config.minQuoteFloor;
  const estimatedQuote = Math.max(config.minQuoteFloor, netBeforeFloor);

  const advancePercent = Math.max(5, Math.min(100, config.advancePercent));
  const advanceAmount = Math.round((estimatedQuote * advancePercent) / 100);
  const balanceAmount = Math.max(0, estimatedQuote - advanceAmount);

  const exactPerGuest = Number((estimatedQuote / safeGuestCount).toFixed(2));
  const effectivePerGuest = Math.round(estimatedQuote / safeGuestCount);

  return {
    safeGuestCount,
    basePerPlate,
    servingStyleDelta,
    extraDishesCount,
    extraDishPerGuest,
    effectiveMenuPerGuest,
    plateSubtotal,
    countersCost,
    decorCost,
    staffUnits,
    staffCost,
    dryIceCost,
    grossTotal,
    discountPct,
    discountTierLabel: tier.label,
    discountSavings,
    netBeforeFloor,
    floorApplied,
    estimatedQuote,
    advancePercent,
    advanceAmount,
    balanceAmount,
    effectivePerGuest,
    exactPerGuest,
  };
}

export function matchReadyPackagePreset(
  pkg: BulkPackage,
  config: CateringPricingConfig
): {
  eventType: string;
  guestCount: number;
  servingStyle: NonNullable<BulkInquiry['servingStyle']>;
  counters: string[];
  decor: string[];
} {
  const haystack = `${pkg.title} ${pkg.audience} ${pkg.includes.join(' ')}`.toLowerCase();
  const activeOccasions = config.occasions.filter((o) => o.active);
  const findOcc = (kw: string, fallback: string) =>
    activeOccasions.find((o) => o.label.toLowerCase().includes(kw))?.label ?? fallback;

  let eventType = activeOccasions[0]?.label ?? 'Wedding / Shaadi';
  let servingStyle: NonNullable<BulkInquiry['servingStyle']> = 'Live Counter Service';
  let guestCount = 150;

  if (haystack.includes('wedding') || haystack.includes('shaadi') || haystack.includes('mall')) {
    eventType = findOcc('wedding', eventType);
    guestCount = 250;
  } else if (haystack.includes('birthday')) {
    eventType = findOcc('birthday', eventType);
    guestCount = 50;
  } else if (
    haystack.includes('office') ||
    haystack.includes('corporate') ||
    haystack.includes('team lunch')
  ) {
    eventType = findOcc('corporate', eventType);
    servingStyle = haystack.includes('box') ? 'Pre-Packed Luxury Boxes' : 'Live Counter Service';
    guestCount = 60;
  }

  // Extract explicit guest number range if present in audience (e.g. "25 – 50 Guests")
  const nums = (pkg.audience.match(/\d+/g) ?? []).map(Number).filter((n) => n >= 15 && n <= 2000);
  if (nums.length >= 2) {
    guestCount = Math.round((nums[0] + nums[1]) / 2);
  } else if (nums.length === 1) {
    guestCount = nums[0];
  }

  const activeCounters = config.liveCounters.filter((c) => c.active);
  const counters: string[] = [];
  if (haystack.includes('gelato') || haystack.includes('ice cream')) {
    const c = activeCounters.find((x) => x.name.toLowerCase().includes('gelato'));
    if (c) counters.push(c.name);
  }
  if (haystack.includes('waffle')) {
    const c = activeCounters.find((x) => x.name.toLowerCase().includes('waffle'));
    if (c) counters.push(c.name);
  }
  if (haystack.includes('pasta')) {
    const c = activeCounters.find((x) => x.name.toLowerCase().includes('pasta'));
    if (c) counters.push(c.name);
  }
  if (haystack.includes('coffee')) {
    const c = activeCounters.find((x) => x.name.toLowerCase().includes('coffee'));
    if (c) counters.push(c.name);
  }
  if (haystack.includes('cake')) {
    const c = activeCounters.find((x) => x.name.toLowerCase().includes('cake'));
    if (c) counters.push(c.name);
  }

  const activeDecor = config.decorAddons.filter((d) => d.active);
  const decor: string[] = [];
  if (haystack.includes('balloon') || haystack.includes('arch')) {
    const d = activeDecor.find(
      (x) => x.name.toLowerCase().includes('balloon') || x.name.toLowerCase().includes('arch')
    );
    if (d) decor.push(d.name);
  }

  return { eventType, guestCount, servingStyle, counters, decor };
}
