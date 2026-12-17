import {
  BulkInquiry,
  BulkPackage,
  CateringInfraCategory,
  CateringInfraOption,
  CateringPricingConfig,
  CateringTradition,
} from '../types/oms';

export const CATERING_TRADITIONS: {
  id: CateringTradition;
  label: string;
  setupNote: string;
}[] = [
  {
    id: 'Hindu Tradition',
    label: 'Hindu Tradition',
    setupNote: 'Kalash gate, marigold/mogra toran, pure-veg mandap & satvik counters',
  },
  {
    id: 'Muslim Tradition',
    label: 'Muslim Tradition',
    setupNote: 'Nikkah emerald-gold curtain, rose attar mist, dastarkhwan & halal service',
  },
  {
    id: 'Christian Tradition',
    label: 'Christian Tradition',
    setupNote: 'White ivory floral aisle arch, choir podium, glass-service dessert bar',
  },
  {
    id: 'Sikh / Punjabi',
    label: 'Sikh / Punjabi',
    setupNote: 'Phulkari & saffron gate canopy, grand langar-style VIP seating & cold brew bar',
  },
  {
    id: 'Secular / Contemporary',
    label: 'Secular / Contemporary',
    setupNote: 'Minimalist champagne & neutral palette stage, LED monogram & lounge setup',
  },
  {
    id: 'Other Custom Tradition',
    label: 'Other / Custom Tradition',
    setupNote: 'Bespoke regional / family theme curated directly with your event organiser',
  },
];

export const CATERING_INFRA_CATEGORY_META: {
  id: CateringInfraCategory;
  label: string;
  shortLabel: string;
  subtitle: string;
}[] = [
  {
    id: 'entry-gate',
    label: 'Entry Gate & Flowers',
    shortLabel: 'Gate & Flowers',
    subtitle: 'Original fresh blooms, aromatic mogra garlands, silk arches & red carpet welcome',
  },
  {
    id: 'hall-carpet',
    label: 'Hall Chairs & Kaleen Carpet',
    shortLabel: 'Chairs & Carpet',
    subtitle: 'Wall-to-wall plush kaleen carpets, cushioned Chiavari chairs & VIP lounge clusters',
  },
  {
    id: 'couple-stage',
    label: 'Dulha-Dulhan Sofa & Stage',
    shortLabel: 'Couple Stage',
    subtitle: 'Maharaja carved couple sofas, chandelier floral stage backdrops & ceremony arches',
  },
  {
    id: 'lighting-fx',
    label: 'Lighting, Sparkling & Aroma',
    shortLabel: 'Lights & FX',
    subtitle: 'Fairy light canopies, cold pyro sparkler entries, dry-ice clouds & scent mist',
  },
  {
    id: 'climate-power',
    label: 'AC, Cooler, Heater, DG & Toilet',
    shortLabel: 'Climate, DG & Toilet',
    subtitle: 'Summer AC/coolers, winter brass heaters, silent DG backup & luxury mobile toilets',
  },
  {
    id: 'hydration-media',
    label: 'Water, Photography & Interior',
    shortLabel: 'Water, Photo & Decor',
    subtitle: 'Sealed mineral bottles, auto water dispensers, 4K camera crew & interior designers',
  },
];

export const DEFAULT_CATERING_INFRA_CATALOG: CateringInfraOption[] = [
  {
    id: 'inf-gate-fresh',
    category: 'entry-gate',
    name: 'Original Fresh Flower Entry Gate (Marigold, Rose & Jasmine)',
    designStyle: 'Hand-woven Dutch roses, marigold & aromatic misted mogra toran gate frame',
    price: 6500,
    unitLabel: 'per grand gate',
    materialSpec: '100% Real Farm Flowers + Moisture Spray',
    icon: 'flower',
    active: true,
  },
  {
    id: 'inf-gate-aroma',
    category: 'entry-gate',
    name: 'Aromatic Tuberose & Jasmine Canopy Passage',
    designStyle: 'Fragrant white rajnigandha & bela hanging strings along entry tunnel',
    price: 4200,
    unitLabel: 'per 20ft passage',
    materialSpec: 'Natural Aromatic Blooms',
    icon: 'sparkles',
    active: true,
  },
  {
    id: 'inf-gate-silk',
    category: 'entry-gate',
    name: 'Artificial Luxury Silk Peony & Pastel Arch Gate',
    designStyle: 'Reusable weather-proof pastel silk roses with brushed gold metalwork frame',
    price: 4800,
    unitLabel: 'per designer arch',
    materialSpec: 'Premium Velvet-Touch Silk Florals',
    icon: 'crown',
    active: true,
  },
  {
    id: 'inf-gate-carpet-kalash',
    category: 'entry-gate',
    name: 'Royal Welcome Carpet Runway & Brass Pillar Lamps',
    designStyle: 'Deep crimson non-slip walkway carpet with 6 antique brass/LED pillars',
    price: 3500,
    unitLabel: '40ft entry runway',
    materialSpec: 'Plush Velvet Runner + Brass Stands',
    icon: 'star',
    active: true,
  },
  {
    id: 'inf-hall-kaleen',
    category: 'hall-carpet',
    name: 'Wall-to-Wall Royal Kaleen Plush Hall Carpet',
    designStyle: 'Seamless crimson, emerald or ivory high-density banquet kaleen flooring',
    price: 5500,
    unitLabel: 'per hall zone (2000 sqft)',
    materialSpec: 'Heavy-GSM Woven Banquet Kaleen',
    icon: 'layers',
    active: true,
  },
  {
    id: 'inf-hall-chiavari',
    category: 'hall-carpet',
    name: 'Golden Chiavari Banquet Chairs & Velvet Covers (100 Set)',
    designStyle: 'Gold-frame cushioned guest chairs with satin/organza ribbon sash drape',
    price: 4500,
    unitLabel: 'per 100 cushioned chairs',
    materialSpec: 'Padded Velvet Seat + Satin Tie',
    icon: 'armchair',
    active: true,
  },
  {
    id: 'inf-hall-vip-lounge',
    category: 'hall-carpet',
    name: 'VIP Family Lounge Diwans & Marble Center Tables',
    designStyle: '4 tufted lounge sofas, round draped banquet tables & floral centerpieces',
    price: 6000,
    unitLabel: '4-cluster VIP zone',
    materialSpec: 'Suede Lounge + Brass Side Tables',
    icon: 'award',
    active: true,
  },
  {
    id: 'inf-stage-sofa',
    category: 'couple-stage',
    name: 'Dulha & Dulhan Maharaja Carved Sofa & Pair Chair Set',
    designStyle: 'Ivory quilted high-back royal loveseat with dual gold wingback side chairs',
    price: 8500,
    unitLabel: 'complete couple seating',
    materialSpec: 'Antique Teak Carving + Ivory Leatherette',
    icon: 'crown',
    active: true,
  },
  {
    id: 'inf-stage-backdrop',
    category: 'couple-stage',
    name: 'Grand Couple Stage Chandelier, Floral Wall & Monogram',
    designStyle: '24ft tiered crystal chandelier truss, floral crescent & custom couple initials LED',
    price: 14000,
    unitLabel: '24ft full stage setup',
    materialSpec: '3D Floral Grid + Crystal Chandeliers',
    icon: 'sparkles',
    active: true,
  },
  {
    id: 'inf-stage-ivory',
    category: 'couple-stage',
    name: 'Ceremony Ivory Curtain / Nikkah & Christian Altar Veil Frame',
    designStyle: 'Flowing sheer white/pastel silk backdrop tailored for Nikkah, Anand Karaj or Vows',
    price: 11500,
    unitLabel: 'custom ceremony frame',
    materialSpec: 'Georgette Draping + Gold Halo Ring',
    icon: 'heart',
    active: true,
  },
  {
    id: 'inf-fx-lighting',
    category: 'lighting-fx',
    name: 'Architectural Warm Amber Fairy Canopy & Uplighting Rig',
    designStyle: 'Suspended warm tungsten string canopy + RGBW DMX truss wash across hall & lawn',
    price: 6500,
    unitLabel: 'full hall/lawn rig',
    materialSpec: 'IP65 LED PAR + Copper String Canopy',
    icon: 'lightbulb',
    active: true,
  },
  {
    id: 'inf-fx-pyro',
    category: 'lighting-fx',
    name: 'Cold Pyro Sparkler Guns & Varmala Rotating Sparkle Trees',
    designStyle: 'Smokeless cold sparks safe for indoor halls during couple grand entry & cake cut',
    price: 4800,
    unitLabel: '8 cold pyro + 2 trees',
    materialSpec: 'Indoor-Safe Smokeless Titanium Pyro',
    icon: 'flame',
    active: true,
  },
  {
    id: 'inf-fx-dryice',
    category: 'lighting-fx',
    name: 'Dry-Ice Low Cloud Stage Fog & Mist Floor Walk FX',
    designStyle: 'Dense ankle-high white cloud carpet across couple stage & first-dance floor',
    price: 3800,
    unitLabel: '3-cue fog machine + ice',
    materialSpec: 'Food-Grade Solid CO2 Cloud Machine',
    icon: 'cloud',
    active: true,
  },
  {
    id: 'inf-fx-aroma',
    category: 'lighting-fx',
    name: 'Royal Fragrance Aroma Diffuser Towers (Mogra / Oud / Rose)',
    designStyle: 'Automated micro-mist scent machines perfuming entry gate, hall & dining wing',
    price: 2200,
    unitLabel: '3 mist towers all-event',
    materialSpec: 'Natural Attar & Essential Oil Mist',
    icon: 'wind',
    active: true,
  },
  {
    id: 'inf-clim-cooler',
    category: 'climate-power',
    name: 'Summer Heavy-Duty Jumbo Tent Air Coolers (Set of 4)',
    designStyle: 'High-throw honeycomb air coolers with water auto-feed for outdoor/semi-open pandals',
    price: 4200,
    unitLabel: '4 jumbo blowers',
    materialSpec: 'Low-Noise Copper Motor Blowers',
    icon: 'wind',
    active: true,
  },
  {
    id: 'inf-clim-ac',
    category: 'climate-power',
    name: 'Centralized Portable Split/Tower AC System (5 Ton)',
    designStyle: 'High-capacity banquet hall climate cooling units keeping indoor temps crisp at 22°C',
    price: 14500,
    unitLabel: '5 Ton centralized cooling',
    materialSpec: '3-Phase Industrial Tower AC',
    icon: 'snowflake',
    active: true,
  },
  {
    id: 'inf-clim-heater',
    category: 'climate-power',
    name: 'Winter Brass Mushroom Patio Heater Stands (Set of 4)',
    designStyle: 'Radiant LPG umbrella flame heaters warming outdoor dining & couple seating zones',
    price: 4600,
    unitLabel: '4 heaters + fuel cylinders',
    materialSpec: 'Hammered Brass Safety Shutoff',
    icon: 'flame',
    active: true,
  },
  {
    id: 'inf-clim-dg',
    category: 'climate-power',
    name: 'Silent Acoustic Mobile DG Power System (40 kVA)',
    designStyle: 'Soundproof mobile diesel generator with voltage stabilizer & dedicated electrician',
    price: 9500,
    unitLabel: 'full event uninterrupted power',
    materialSpec: 'CPCB-IV Silent Canopy + Operator',
    icon: 'zap',
    active: true,
  },
  {
    id: 'inf-clim-toilet',
    category: 'climate-power',
    name: 'Luxury AC Mobile Restroom / Executive Toilet Van',
    designStyle: 'Hygienic twin-cabin VIP washroom trailer with washbasins, mirror & full-time cleaner',
    price: 8000,
    unitLabel: 'dual cabin + attendant',
    materialSpec: 'Fresh Water Tank + Sanitized Linen',
    icon: 'shield',
    active: true,
  },
  {
    id: 'inf-hyd-bottles',
    category: 'hydration-media',
    name: 'Sealed Mineral Water Bottles (400 × 200ml) + Insulated Campers',
    designStyle: 'ISI-certified chilled 200ml celebration bottles served on tray & table clusters',
    price: 3400,
    unitLabel: '400 bottles + ice tubs',
    materialSpec: 'ISI Bisleri / Packaged Spring Water',
    icon: 'droplets',
    active: true,
  },
  {
    id: 'inf-hyd-dispenser',
    category: 'hydration-media',
    name: 'Automatic Touchless Sensor Water Dispenser Stations (Pair)',
    designStyle: 'Sleek stainless hot & chilled UV-RO dispenser kiosks with biodegradable cups',
    price: 2800,
    unitLabel: '2 automated water bars',
    materialSpec: 'SS-304 Food-Grade Sensor Spout',
    icon: 'droplets',
    active: true,
  },
  {
    id: 'inf-hyd-camera',
    category: 'hydration-media',
    name: 'Best Candid Photographer + 4K Cinematic Videographer & Drone',
    designStyle: '2-person senior wedding media crew delivering highlight reel + curated cloud gallery',
    price: 18500,
    unitLabel: 'full event shoot + edits',
    materialSpec: 'Sony Alpha Full-Frame + Gimbal + Drone',
    icon: 'camera',
    active: true,
  },
  {
    id: 'inf-hyd-interior',
    category: 'hydration-media',
    name: 'Dedicated Interior Designer + Full Party Decor Material Crew',
    designStyle: 'Custom spatial theme blueprint, drapes, signage, table props & on-site styling captain',
    price: 12500,
    unitLabel: 'turnkey design + materials',
    materialSpec: 'Custom Palette + Prop Inventory',
    icon: 'palette',
    active: true,
  },
];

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
  infraCatalog: DEFAULT_CATERING_INFRA_CATALOG,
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
  autoPauseWhenTeamsFull: true,
  teamsFullPauseMessage:
    'All One More Scoop catering handling teams are currently engaged on this date. No vacant team is available.',
  teamsFullResumeHint: 'Select our next open team date below or message our desk for custom coordination.',
  bookingPolicyTitle: 'Package Lock, Equipment Care & Damage Liability Policy',
  advanceLockNote:
    'Paying the Token Advance immediately locks your catering team crew, live counters, stage decor, climate units, and silent power equipment exclusively for your event date.',
  damageResponsibilityClause:
    'Equipment & Property Care Terms: Normal setup wear-and-tear is fully covered by One More Scoop. However, any physical breakage, fire/water mishandling by guests, unauthorized electrical load tampering from client-side mains, or missing accessories to rented Dulha-Dulhan sofas, chandeliers, LED signage, cold-pyro rigs, AC/coolers, brass heaters, silent DG sets, or mobile restrooms will be chargeable at actual repair or replacement cost to the Booking Host. Cancellation within 7 days of the event date forfeits the booking lock advance.',
  requirePolicyAcceptance: true,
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

  const infraCatalog =
    Array.isArray(raw.infraCatalog) && raw.infraCatalog.length > 0
      ? raw.infraCatalog.map((item, idx) => ({
          id: item.id || `inf-${idx}`,
          category: item.category || 'entry-gate',
          name: String(item.name || 'Event Setup Item').trim(),
          designStyle: String(item.designStyle || '').trim(),
          price: sanitizeNonNegInt(item.price, 2500, 500000),
          unitLabel: String(item.unitLabel || 'per setup').trim(),
          materialSpec: item.materialSpec ? String(item.materialSpec).trim() : undefined,
          icon: item.icon ? String(item.icon).trim() : undefined,
          active: item.active !== false,
        }))
      : DEFAULT_CATERING_INFRA_CATALOG;

  return {
    occasions,
    liveCounters,
    decorAddons,
    infraCatalog,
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
    autoPauseWhenTeamsFull:
      typeof raw.autoPauseWhenTeamsFull === 'boolean' ? raw.autoPauseWhenTeamsFull : true,
    teamsFullPauseMessage:
      String(raw.teamsFullPauseMessage || '').trim() ||
      DEFAULT_CATERING_PRICING_CONFIG.teamsFullPauseMessage,
    teamsFullResumeHint:
      String(raw.teamsFullResumeHint || '').trim() ||
      DEFAULT_CATERING_PRICING_CONFIG.teamsFullResumeHint,
    bookingPolicyTitle:
      String(raw.bookingPolicyTitle || '').trim() ||
      DEFAULT_CATERING_PRICING_CONFIG.bookingPolicyTitle,
    advanceLockNote:
      String(raw.advanceLockNote || '').trim() ||
      DEFAULT_CATERING_PRICING_CONFIG.advanceLockNote,
    damageResponsibilityClause:
      String(raw.damageResponsibilityClause || '').trim() ||
      DEFAULT_CATERING_PRICING_CONFIG.damageResponsibilityClause,
    requirePolicyAcceptance:
      typeof raw.requirePolicyAcceptance === 'boolean' ? raw.requirePolicyAcceptance : true,
  };
}

export interface CateringEstimateInput {
  eventType: string;
  guestCount: number;
  servingStyle?: NonNullable<BulkInquiry['servingStyle']>;
  selectedCounters: string[];
  selectedDecor: string[];
  selectedInfraIds?: string[];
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
  infraCost: number;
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

  const infraList = Array.isArray(config.infraCatalog) ? config.infraCatalog : DEFAULT_CATERING_INFRA_CATALOG;
  const infraCost = (input.selectedInfraIds ?? []).reduce((sum, id) => {
    const found = infraList.find((item) => item.id === id && item.active);
    return sum + (found ? Math.max(0, Math.round(found.price)) : 0);
  }, 0);

  const staffUnits = input.staffRequired
    ? Math.max(1, Math.ceil(safeGuestCount / Math.max(10, config.staffBatchSize)))
    : 0;
  const staffCost = input.staffRequired
    ? Math.max(config.staffMinCharge, staffUnits * config.staffPerBatchRate)
    : 0;

  const dryIceCost = input.dryIceBackup ? config.dryIceCharge : 0;

  const grossTotal = plateSubtotal + countersCost + decorCost + infraCost + staffCost + dryIceCost;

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
    infraCost,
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
