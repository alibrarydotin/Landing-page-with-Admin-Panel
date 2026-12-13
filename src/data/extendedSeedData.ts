import {
  BirthdayWishConfig,
  BirthdayWishLog,
  EventDecorItem,
  HeroBannerSlide,
  LandingThemeSettings,
  ModuleId,
  SeoSocialConfig,
  TrustCredential,
} from '../types/oms';

export const IMG_PISTACHIO_MANGO =
  '/src/assets/images/product_pistachio_mango_gelato_1797146815096.jpg';
export const IMG_MOCHA_BISCOFF =
  '/src/assets/images/product_mocha_biscoff_coffee_1797146812951.jpg';
export const IMG_ARRABBIATA_PASTA =
  '/src/assets/images/product_arrabbiata_pesto_pasta_1797146815082.jpg';
export const IMG_REDVELVET_BISCOFF =
  '/src/assets/images/product_redvelvet_biscoff_cake_1797146817034.jpg';
export const IMG_WALNUT_WAFFLE =
  '/src/assets/images/product_walnut_brownie_waffle_1797146816946.jpg';
export const IMG_DECOR_KIT = '/src/assets/images/event_party_decor_kit_1797146816747.jpg';

export const INITIAL_HERO_SLIDES: HeroBannerSlide[] = [
  {
    id: 'slide-truffle-gelato',
    imageUrl: '/src/assets/images/product_dark_truffle_scoop_1797087065268.jpg',
    title: 'Small-Batch Belgian Dark Truffle & Pure Veg Gelato',
    subtitle:
      'Hand-churned daily in Renukoot with roasted nuts, single-origin cocoa & zero artificial colour.',
    badgeText: 'Signature Artisanal Scoop',
    metaInfo: 'JPEG · 1280×720px · Default Studio Banner',
    active: true,
    scheduleEnabled: false,
  },
  {
    id: 'slide-live-catering-cart',
    imageUrl: '/src/assets/images/event_gelato_cart_1797092463947.jpg',
    title: 'Illuminated Live Gelato Carts & Celebration Catering',
    subtitle:
      'Turn weddings, anniversaries & corporate galas into unforgettable dessert experiences across Sonbhadra.',
    badgeText: 'Events & Live Counters',
    metaInfo: 'JPEG · 1280×720px · Event Showcase Banner',
    active: true,
    scheduleEnabled: false,
  },
  {
    id: 'slide-waffle-sundae',
    imageUrl: '/src/assets/images/product_waffle_brownie_sundae_1797087067336.jpg',
    title: 'Warm Belgian Waffles, Eggless Cakes & Party Decor',
    subtitle:
      'Order fresh celebration cakes, luxury balloon arches & café favourites delivered from Hindalco Mall.',
    badgeText: '100% Eggless Patisserie',
    metaInfo: 'JPEG · 1280×720px · Café Hero Banner',
    active: true,
    scheduleEnabled: false,
  },
];

export const INITIAL_MENU_CATEGORIES: string[] = [
  'Ice Cream',
  'Cold Coffee',
  'Pasta',
  'Cakes & Pastries',
  'Waffles & Brownies',
];

export const INITIAL_DIETARY_TAGS: string[] = [
  'Pure Veg',
  'Eggless',
  'Nut-Free',
  'Vegan',
  'Sugar-Free',
  'Gluten-Free',
];

export const INITIAL_THEME: LandingThemeSettings = {
  presetName: 'Artisanal Chocolate & Cream',
  primaryColor: '#411902',
  secondaryColor: '#A5374F',
  backgroundColor: '#FFF8F0',
  surfaceColor: '#FFFFFF',
  displayFont: 'Playfair Display',
  bodyFont: 'Raleway',
  iconStyle: 'outlined',
  cornerStyle: 'balanced',
  heroTagline: 'Renukoot’s Artisanal Gelato, Café & Celebration House',
  heroSubheadline:
    'Small-batch 100% pure veg & eggless gelato, handcrafted celebration cakes, party decoration kits, and full-service live catering counters across Sonbhadra.',
  applyToAdmin: false,
  heroSlides: INITIAL_HERO_SLIDES,
  heroAutoplaySeconds: 6,
  heroOverlayPreset: 'chocolate-vignette',
  heroOverlayOpacity: 68,
  footerTagline:
    'Hand-churned 100% pure veg gelato, warm Belgian waffles, handcrafted eggless cakes & live event catering crafted daily in Renukoot.',
  footerBadgeText: '100% Pure Veg · Eggless Artisanal Patisserie',
  footerInstagramUrl: 'https://instagram.com/onemorescooprenukoot',
  footerFacebookUrl: 'https://facebook.com/onemorescooprenukoot',
  footerWhatsappNumber: '+91 8417990890',
  footerEmail: 'hello@onemorescoop.in',
  footerShowSmallLogo: true,
  footerShowMapSection: true,
};

export const THEME_PRESETS: Array<Omit<LandingThemeSettings, 'heroTagline' | 'heroSubheadline'>> = [
  {
    presetName: 'Artisanal Chocolate & Cream',
    primaryColor: '#411902',
    secondaryColor: '#A5374F',
    backgroundColor: '#FFF8F0',
    surfaceColor: '#FFFFFF',
    displayFont: 'Playfair Display',
    bodyFont: 'Raleway',
    iconStyle: 'outlined',
    cornerStyle: 'balanced',
  },
  {
    presetName: 'Royal Berry Patisserie',
    primaryColor: '#6D1D3A',
    secondaryColor: '#C96F3B',
    backgroundColor: '#FFF6F8',
    surfaceColor: '#FFFFFF',
    displayFont: 'Cormorant Garamond',
    bodyFont: 'Plus Jakarta Sans',
    iconStyle: 'rounded',
    cornerStyle: 'pill',
  },
  {
    presetName: 'Pistachio Botanical Café',
    primaryColor: '#1E4A35',
    secondaryColor: '#B85C38',
    backgroundColor: '#F6FAF5',
    surfaceColor: '#FFFFFF',
    displayFont: 'Fraunces',
    bodyFont: 'DM Sans',
    iconStyle: 'rounded',
    cornerStyle: 'balanced',
  },
  {
    presetName: 'Modern Espresso Editorial',
    primaryColor: '#1F2937',
    secondaryColor: '#B45309',
    backgroundColor: '#FAF9F6',
    surfaceColor: '#FFFFFF',
    displayFont: 'Bricolage Grotesque',
    bodyFont: 'Manrope',
    iconStyle: 'filled',
    cornerStyle: 'sharp',
  },
];

export const ALL_MODULE_IDS: ModuleId[] = [
  'overview',
  'orders',
  'products',
  'pos',
  'bulk-events',
  'top-picks-reviews',
  'customers',
  'inventory',
  'marketing',
  'reports',
  'branches',
  'planner-chat',
  'api-vault',
  'certifications',
  'settings',
  'storefront-preview',
];

export const INITIAL_ROLE_PERMISSIONS: Record<string, ModuleId[]> = {
  'Store Owner': ALL_MODULE_IDS,
  'Outlet Manager': [
    'overview',
    'orders',
    'products',
    'pos',
    'bulk-events',
    'top-picks-reviews',
    'customers',
    'inventory',
    'marketing',
    'reports',
    'branches',
    'planner-chat',
    'certifications',
    'storefront-preview',
  ],
  'Kitchen Lead': [
    'overview',
    'orders',
    'products',
    'inventory',
    'bulk-events',
    'planner-chat',
  ],
  'POS Cashier': [
    'overview',
    'orders',
    'pos',
    'customers',
    'planner-chat',
    'storefront-preview',
  ],
};

export const INITIAL_DECOR_ITEMS: EventDecorItem[] = [
  {
    id: 'decor-birthday-arch',
    name: 'Luxury Pastel Balloon Arch & Banner Kit',
    occasion: 'Birthday',
    price: 799,
    stockQty: 24,
    unit: '1 Complete Kit (65 pcs)',
    description:
      'Matte cream, dusty rose & metallic gold balloons, linen Happy Birthday banner, hand pump, glue dots & warm fairy lights.',
    image: IMG_DECOR_KIT,
    available: true,
  },
  {
    id: 'decor-anniversary-glow',
    name: 'Romantic Anniversary Fairy Light & Foil Combo',
    occasion: 'Anniversary',
    price: 949,
    stockQty: 16,
    unit: '1 Complete Set',
    description:
      'Rose-gold Happy Anniversary foil balloons, 10m warm copper curtain lights, acrylic cake topper & scented pillar candles.',
    image: IMG_DECOR_KIT,
    available: true,
  },
  {
    id: 'decor-wedding-backdrop',
    name: 'Shaadi & Engagement Floral Drape & Confetti Pack',
    occasion: 'Wedding / Engagement',
    price: 1850,
    stockQty: 9,
    unit: '1 Venue Pack',
    description:
      'Ivory & marigold satin backdrop drapes, pearl balloon garlands, gold confetti poppers & welcome easel signage.',
    available: true,
  },
  {
    id: 'decor-sparkler-candles',
    name: 'Golden Sparkler Candles & Acrylic Cake Topper Set',
    occasion: 'All Parties',
    price: 249,
    stockQty: 62,
    unit: '12 Sparklers + Topper',
    description:
      'Smokeless 45-second champagne gold fountain candles paired with reusable laser-cut Happy Birthday / Anniversary topper.',
    available: true,
  },
  {
    id: 'decor-kids-theme',
    name: 'Kids Theme Party Tableware & Cap Bundle (25 Guests)',
    occasion: 'Birthday',
    price: 599,
    stockQty: 18,
    unit: '25-Guest Pack',
    description:
      'Matching dessert plates, ice cream cups, party hats, metallic confetti & photo-booth props for hassle-free home celebrations.',
    available: true,
  },
  {
    id: 'decor-baby-shower',
    name: 'Pastel Welcome Baby & Naming Ceremony Decor Box',
    occasion: 'Baby Shower',
    price: 1199,
    stockQty: 11,
    unit: '1 Complete Box',
    description:
      'Soft sage, ivory & blush balloon garland, wooden Oh Baby banner, paper lanterns & cake table runner.',
    available: true,
  },
];

export const INITIAL_BIRTHDAY_CONFIG: BirthdayWishConfig = {
  enabled: true,
  autoSendTime: '09:00',
  offerCode: 'BDAYSCOOP25',
  offerText: '25% OFF your Birthday Cake + 1 Complimentary Artisanal Gelato Scoop!',
  quotes: [
    'May your year ahead be as sweet, rich, and joyful as a double scoop of Belgian Dark Truffle!',
    'Wishing you warm waffles, cold brews, and endless reasons to celebrate today and every day!',
    'Another trip around the sun deserves extra sprinkles, heartfelt laughter, and your favourite cake!',
    'Here is to sweet memories, golden moments, and celebrations that stay delicious all year long!',
    'May today melt away every worry and scoop up pure happiness with family and friends!',
    'Celebrate big today—life is sweeter when shared over handcrafted gelato and warm smiles!',
  ],
};

export const INITIAL_BIRTHDAY_LOGS: BirthdayWishLog[] = [
  {
    id: 'bw-1',
    customerId: 'cust-2',
    customerName: 'Raghavendra Singh',
    phone: '+91 98390 55412',
    quote:
      'Wishing you warm waffles, cold brews, and endless reasons to celebrate today and every day!',
    themeName: 'Belgian Chocolate & Gold',
    sentAt: '2 days ago · 09:00 AM',
    mode: 'WhatsApp Auto',
  },
];

export const INITIAL_SEO_SOCIAL: SeoSocialConfig = {
  siteTitle: 'One More Scoop Renukoot — Artisanal Gelato, Eggless Cakes, Pasta & Live Catering',
  metaDescription:
    'Visit One More Scoop at Hindalco Shopping Mall, Renukoot for 100% pure veg Italian gelato, eggless celebration cakes, party decoration kits, and live event catering across Sonbhadra.',
  canonicalUrl: 'https://onemorescoop.in',
  sitemapEnabled: true,
  indexingEnabled: true,
  localBusinessSchema: {
    businessName: 'One More Scoop',
    city: 'Renukoot, Sonbhadra, Uttar Pradesh 231217',
    phone: '+91 8417990890',
    priceRange: '₹₹',
    openingHours: 'Mo-Su 10:30-22:30',
  },
  keywords: [
    {
      id: 'kw-1',
      keyword: 'best ice cream parlor in renukoot',
      targetPage: '/#menu',
      currentRank: 1,
      monthlySearches: 1480,
      status: 'Ranking Top 3',
    },
    {
      id: 'kw-2',
      keyword: 'eggless birthday cake delivery sonbhadra',
      targetPage: '/#cakes',
      currentRank: 2,
      monthlySearches: 920,
      status: 'Ranking Top 3',
    },
    {
      id: 'kw-3',
      keyword: 'live gelato catering wedding singrauli renukoot',
      targetPage: '/#catering',
      currentRank: 5,
      monthlySearches: 640,
      status: 'Climbing',
    },
    {
      id: 'kw-4',
      keyword: 'birthday decoration kit shop hindalco mall',
      targetPage: '/#party-decor',
      currentRank: 9,
      monthlySearches: 410,
      status: 'Targeted',
    },
  ],
  socialChannels: [
    {
      id: 'soc-ig',
      platform: 'Instagram',
      handle: '@onemorescoop.renukoot',
      url: 'https://instagram.com/onemorescoop.renukoot',
      followers: 4820,
      monthlyReach: 38400,
      connected: true,
    },
    {
      id: 'soc-fb',
      platform: 'Facebook',
      handle: 'One More Scoop — Renukoot',
      url: 'https://facebook.com/onemorescooprenukoot',
      followers: 3150,
      monthlyReach: 19200,
      connected: true,
    },
    {
      id: 'soc-gmb',
      platform: 'Google Business',
      handle: 'One More Scoop, Hindalco Mall',
      url: 'https://www.google.com/maps/place/One+more+scoop/@24.2145649,83.0364827,17z',
      followers: 1290,
      monthlyReach: 52600,
      connected: true,
    },
    {
      id: 'soc-wa',
      platform: 'WhatsApp Channel',
      handle: 'OMS Scoop Club VIP Updates',
      url: 'https://wa.me/918417990890',
      followers: 1640,
      monthlyReach: 14900,
      connected: true,
    },
    {
      id: 'soc-yt',
      platform: 'YouTube',
      handle: '@OneMoreScoopEvents',
      url: 'https://youtube.com/@OneMoreScoopEvents',
      followers: 860,
      monthlyReach: 11200,
      connected: false,
    },
  ],
  socialPosts: [
    {
      id: 'post-1',
      platform: 'Instagram',
      title: 'Weekend Belgian Waffle & Brownie Sundae Reel',
      caption:
        'Crisp golden Belgian waffle meets warm 70% dark fudge brownie & Madagascar vanilla at Hindalco Mall, Renukoot. Tag your weekend dessert partner!',
      scheduledFor: '2026-12-13 18:00',
      status: 'Scheduled',
      likes: 0,
      clicks: 0,
      image: IMG_WALNUT_WAFFLE,
    },
    {
      id: 'post-2',
      platform: 'Google Business',
      title: 'New Birthday & Anniversary Decoration Kits Now In Store',
      caption:
        'Skip running across town! Order your 100% eggless celebration cake and luxury balloon arch kit together from One More Scoop.',
      scheduledFor: '2026-12-12 11:30',
      status: 'Published',
      likes: 148,
      clicks: 312,
      image: IMG_DECOR_KIT,
    },
    {
      id: 'post-3',
      platform: 'Facebook',
      title: 'Wedding & Corporate Live Gelato Cart Bookings Open',
      caption:
        'Make your Sonbhadra & Singrauli reception unforgettable with our illuminated live gelato, waffle & pasta counters.',
      scheduledFor: '2026-12-11 19:00',
      status: 'Published',
      likes: 214,
      clicks: 428,
    },
  ],
};

export const INITIAL_TRUST_CREDENTIALS: TrustCredential[] = [
  {
    id: 'cred-fssai-food-licence',
    title: 'FSSAI Food Safety & Hygiene Registration Licence',
    category: 'Food Licence',
    registrationNo: '12724055000912',
    issuingAuthority: 'Food Safety & Standards Authority of India (Govt. of UP)',
    issueDate: '2024-04-01',
    validUntil: '2029-03-31',
    description:
      'Authorized food business registration covering small-batch artisanal ice cream manufacturing, eggless bakery, cafe kitchen & hygienic live catering service at Hindalco Shopping Mall, Renukoot.',
    verified: true,
    showOnLandingPage: true,
    featuredOnHome: true,
  },
  {
    id: 'cred-iso-hygiene',
    title: 'ISO 22000:2018 Cold-Chain & Kitchen Hygiene Certification',
    category: 'Quality Certification',
    registrationNo: 'ISO-22K-OMS-2025-884',
    issuingAuthority: 'Food Quality & Cold-Chain Assurance Council of India',
    issueDate: '2025-01-15',
    validUntil: '2028-01-14',
    description:
      'Certifies -18°C freezer cold-chain compliance, FIFO raw material batch rotation, sanitized gelato scoop handling, and daily dairy pasteurization temperature logging.',
    verified: true,
    showOnLandingPage: true,
    featuredOnHome: true,
  },
  {
    id: 'cred-pure-veg-eggless',
    title: '100% Pure Veg & Eggless Patisserie Compliance Certificate',
    category: 'Quality Certification',
    registrationNo: 'OMS-VEG-PURE-2026',
    issuingAuthority: 'One More Scoop Kitchen Quality & Ingredient Audit Board',
    issueDate: '2026-01-01',
    validUntil: 'Lifetime',
    description:
      'Guarantees zero-egg baking, 100% vegetarian kitchen preparation, certified branded couverture chocolate & dairy sourcing, and no synthetic food colour in our scoops and celebration cakes.',
    verified: true,
    showOnLandingPage: true,
    featuredOnHome: true,
  },
  {
    id: 'cred-gst-registration',
    title: 'GST Taxpayer Registration Certificate (Form GST REG-06)',
    category: 'Business Registration',
    registrationNo: '09AAACO1234M1Z5',
    issuingAuthority: 'Government of India — Ministry of Finance (CBIC)',
    issueDate: '2023-08-10',
    validUntil: 'Lifetime',
    description:
      'Official Goods & Services Tax registration enabling transparent GST-compliant billing for parlor walk-in orders, corporate bulk orders, and wedding catering invoices.',
    verified: true,
    showOnLandingPage: true,
    featuredOnHome: false,
  },
  {
    id: 'cred-sonbhadra-award-2025',
    title: 'Best Artisanal Gelato & Family Café Award — Sonbhadra 2025',
    category: 'Award & Recognition',
    registrationNo: 'SHC-AWD-2025-041',
    issuingAuthority: 'Sonbhadra Hospitality & Consumer Choice Forum',
    issueDate: '2025-11-20',
    validUntil: 'Lifetime',
    description:
      'Awarded for highest local customer satisfaction (4.9★ across 1,200+ reviews), signature Belgian Dark Truffle gelato craftsmanship, and standout wedding live-counter presentation.',
    verified: true,
    showOnLandingPage: true,
    featuredOnHome: true,
  },
  {
    id: 'cred-shop-establishment',
    title: 'UP Shop & Commercial Establishment Registration',
    category: 'Business Registration',
    registrationNo: 'UP-SBD-SHP-2024-119',
    issuingAuthority: 'Department of Labour, Government of Uttar Pradesh',
    issueDate: '2024-02-12',
    validUntil: '2029-02-11',
    description:
      'Verified commercial retail & dining establishment permit for Shop No. 2, Hindalco Shopping Mall, Renukoot, Sonbhadra (UP 231217).',
    verified: true,
    showOnLandingPage: true,
    featuredOnHome: false,
  },
];
