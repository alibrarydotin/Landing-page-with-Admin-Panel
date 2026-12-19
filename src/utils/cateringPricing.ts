import imgAnniversaryTier from '../assets/images/cake_example_anniversary_tier_1797497187559.jpg';
import imgBirthdayTheme from '../assets/images/cake_example_kids_theme_1797497187583.jpg';
import imgRoyalBanquet from '../assets/images/catering_royal_banquet_1797269102431.jpg';
import imgCorporateGala from '../assets/images/exhibition_gala_hero_1797269100860.jpg';
import imgBabyShower from '../assets/images/occasion_baby_shower_1797680300112.jpg';
import imgEngagement from '../assets/images/occasion_engagement_ring_1797680301630.jpg';
import imgHousewarming from '../assets/images/occasion_housewarming_festival_1797680300474.jpg';
import imgReceptionSangeet from '../assets/images/occasion_reception_sangeet_1797680299821.jpg';
import imgWeddingShaadi from '../assets/images/occasion_wedding_shaadi_1797680299654.jpg';
import {
  BulkInquiry,
  BulkPackage,
  CateringFoodMenuCategory,
  CateringFoodMenuItem,
  CateringInfraCategory,
  CateringInfraOption,
  CateringOccasionInclusion,
  CateringOccasionRate,
  CateringPricingConfig,
  CateringRateBreakdownItem,
  CateringTradition,
  CateringTraditionConfig,
} from '../types/oms';

export const CATERING_FOOD_MENU_CATEGORY_META: {
  id: CateringFoodMenuCategory;
  label: string;
  shortLabel: string;
  subtitle: string;
}[] = [
  {
    id: 'welcome-drinks',
    label: 'Welcome Drinks & Mocktails',
    shortLabel: 'Welcome Drinks',
    subtitle: 'Refreshing arrival pours served chilled to greeting guests',
  },
  {
    id: 'chaat-snacks',
    label: 'Chaat & Live Street Snacks',
    shortLabel: 'Chaat & Snacks',
    subtitle: 'Crisp live-assembled Indian chaat favourites',
  },
  {
    id: 'starters',
    label: 'Starters & Tandoori Appetizers',
    shortLabel: 'Starters',
    subtitle: 'Warm passed snacks & tandoor skewers before dinner',
  },
  {
    id: 'main-course',
    label: 'Main Course (Paneer & Veg)',
    shortLabel: 'Main Course',
    subtitle: 'Rich banquet sabzis, paneer gravies & seasonal specials',
  },
  {
    id: 'dal-curries',
    label: 'Dal & Comfort Curries',
    shortLabel: 'Dal & Curries',
    subtitle: 'Slow-simmered lentils finished with desi ghee & tadka',
  },
  {
    id: 'breads',
    label: 'Breads, Roti & Naan',
    shortLabel: 'Breads & Naan',
    subtitle: 'Fresh tandoor breads, pooris & flaky parathas',
  },
  {
    id: 'rice-biryani',
    label: 'Rice, Pulao & Veg Biryani',
    shortLabel: 'Rice & Biryani',
    subtitle: 'Aromatic long-grain basmati preparations',
  },
  {
    id: 'raita-sides',
    label: 'Raita, Salad & Sides',
    shortLabel: 'Raita & Sides',
    subtitle: 'Cooling accompaniments, papad, chutney & pickles',
  },
  {
    id: 'sweets-mithai',
    label: 'Traditional Sweets & Mithai',
    shortLabel: 'Sweets & Mithai',
    subtitle: 'Warm Indian classics paired alongside artisanal gelato',
  },
];

export const DEFAULT_CATERING_FOOD_MENU: CateringFoodMenuItem[] = [
  // Welcome Drinks
  { id: 'fm-drink-rose', category: 'welcome-drinks', name: 'Royal Rose & Saffron Sharbat', desc: 'Chilled fragrant welcome drink with basil seeds', extraPerGuest: 0, isJainFriendly: true, active: true },
  { id: 'fm-drink-aam', category: 'welcome-drinks', name: 'Mint Masala Shikanji / Aam Panna', desc: 'Classic refreshing summer cooler with roasted cumin', extraPerGuest: 0, isJainFriendly: true, active: true },
  { id: 'fm-drink-mocktail', category: 'welcome-drinks', name: 'Virgin Mojito & Blue Lagoon Mocktails', desc: 'Live bartender-poured sparkling coolers', extraPerGuest: 25, isJainFriendly: true, isSignature: true, active: true },
  // Chaat & Live Snacks
  { id: 'fm-chaat-pani', category: 'chaat-snacks', name: 'Mineral Water Golgappa / Pani Puri', desc: '5-flavour chilled tangy waters with crisp puris', extraPerGuest: 0, isJainFriendly: true, isSignature: true, active: true },
  { id: 'fm-chaat-tikki', category: 'chaat-snacks', name: 'Desi Ghee Aloo Tikki Chaat', desc: 'Crisp tikkis with sweet curd, saunth & pomegranate', extraPerGuest: 0, active: true },
  { id: 'fm-chaat-papdi', category: 'chaat-snacks', name: 'Dahi Bhalla & Raj Kachori', desc: 'Soft lentil dumplings & stuffed kachori delight', extraPerGuest: 20, isJainFriendly: true, active: true },
  // Starters
  { id: 'fm-st-paneer', category: 'starters', name: 'Smoky Paneer Tikka Skewers', desc: 'Char-grilled cottage cheese with mint chutney', extraPerGuest: 0, isJainFriendly: true, isSignature: true, active: true },
  { id: 'fm-st-harabhara', category: 'starters', name: 'Hara Bhara Kebab & Crispy Corn', desc: 'Golden spinach-pea patties & spiced sweet corn', extraPerGuest: 0, active: true },
  { id: 'fm-st-momos', category: 'starters', name: 'Veg Spring Rolls & Chilli Paneer Dry', desc: 'Indo-Chinese hot passed appetizer tray', extraPerGuest: 20, active: true },
  { id: 'fm-st-dahi', category: 'starters', name: 'Royal Dahi ke Sholay / Malai Chaap', desc: 'Crisp hung-curd rolls & creamy soya malai chaap', extraPerGuest: 30, isSignature: true, active: true },
  // Main Course
  { id: 'fm-mc-kadhai', category: 'main-course', name: 'Paneer Butter Masala / Kadhai Paneer', desc: 'Velvety tomato-cashew gravy with soft paneer', extraPerGuest: 0, isJainFriendly: true, isSignature: true, active: true },
  { id: 'fm-mc-shahi', category: 'main-course', name: 'Shahi Malai Kofta (Cashew Gravy)', desc: 'Rich saffron-cream kofta curry for royal feasts', extraPerGuest: 25, isJainFriendly: true, active: true },
  { id: 'fm-mc-mixveg', category: 'main-course', name: 'Seasonal Mix Veg / Veg Jalfrezi', desc: 'Garden-fresh vegetables tossed in aromatic masala', extraPerGuest: 0, isJainFriendly: true, active: true },
  { id: 'fm-mc-palak', category: 'main-course', name: 'Lahsooni Palak Paneer / Matar Paneer', desc: 'Classic North Indian spinach or green-pea paneer', extraPerGuest: 0, active: true },
  { id: 'fm-mc-gobhi', category: 'main-course', name: 'Banarasi Aloo Gobhi / Dum Aloo', desc: 'Traditional festive dry potato-cauliflower curry', extraPerGuest: 0, active: true },
  { id: 'fm-mc-mushroom', category: 'main-course', name: 'Kadhai Mushroom Masala', desc: 'Button mushrooms in spiced onion-bell pepper masala', extraPerGuest: 20, active: true },
  // Dal & Curries
  { id: 'fm-dal-makhani', category: 'dal-curries', name: 'Slow-Cooked Dal Makhani (12 Hr)', desc: 'Whole black urad simmered overnight with butter & cream', extraPerGuest: 0, isSignature: true, active: true },
  { id: 'fm-dal-tadka', category: 'dal-curries', name: 'Yellow Dal Tadka (Desi Ghee Hing)', desc: 'Comforting arhar dal finished with cumin-ghee tadka', extraPerGuest: 0, isJainFriendly: true, active: true },
  { id: 'fm-dal-chhole', category: 'dal-curries', name: 'Pindi Chhole / Amritsari Chana', desc: 'Slow-braised spiced chickpeas with ginger juliennes', extraPerGuest: 0, active: true },
  // Breads
  { id: 'fm-br-naan', category: 'breads', name: 'Butter Naan & Garlic Naan', desc: 'Live clay-tandoor soft blistered breads', extraPerGuest: 0, active: true },
  { id: 'fm-br-roti', category: 'breads', name: 'Tandoori Roti & Missi Roti', desc: 'Whole-wheat & gram-flour herb-crusted breads', extraPerGuest: 0, isJainFriendly: true, active: true },
  { id: 'fm-br-laccha', category: 'breads', name: 'Laccha Paratha & Stuffed Kulcha', desc: 'Flaky layered bread brushed with cultured butter', extraPerGuest: 15, isSignature: true, active: true },
  { id: 'fm-br-poori', category: 'breads', name: 'Bedmi / Festive Ajwain Poori', desc: 'Golden puffed pooris ideal for pujas & weddings', extraPerGuest: 0, isJainFriendly: true, active: true },
  // Rice & Biryani
  { id: 'fm-rc-jeera', category: 'rice-biryani', name: 'Steamed Basmati / Jeera Rice', desc: 'Fragrant long-grain rice tempered with royal cumin', extraPerGuest: 0, isJainFriendly: true, active: true },
  { id: 'fm-rc-pulao', category: 'rice-biryani', name: 'Kashmiri / Matar Paneer Pulao', desc: 'Mild saffron rice dotted with peas, nuts & raisins', extraPerGuest: 0, isJainFriendly: true, active: true },
  { id: 'fm-rc-biryani', category: 'rice-biryani', name: 'Awadhi Subz Dum Biryani + Mirchi Salan', desc: 'Slow-sealed aromatic vegetable biryani with mint & saffron', extraPerGuest: 30, isSignature: true, active: true },
  // Raita & Sides
  { id: 'fm-sd-raita', category: 'raita-sides', name: 'Boondi / Mix Veg Curd Raita', desc: 'Chilled spiced yoghurt topped with roasted jeera', extraPerGuest: 0, isJainFriendly: true, active: true },
  { id: 'fm-sd-salad', category: 'raita-sides', name: 'Fresh Green Salad, Papad & Pickle Bar', desc: 'Crisp cucumber, lemon, roasted papad & chutneys', extraPerGuest: 0, isJainFriendly: true, active: true },
  // Sweets & Mithai
  { id: 'fm-sw-gj', category: 'sweets-mithai', name: 'Hot Khoya Gulab Jamun', desc: 'Warm melt-in-mouth dumplings in cardamom syrup', extraPerGuest: 0, isJainFriendly: true, isSignature: true, active: true },
  { id: 'fm-sw-halwa', category: 'sweets-mithai', name: 'Desi Ghee Moong Dal / Gajar Halwa', desc: 'Seasonal slow-roasted halwa garnished with dry fruits', extraPerGuest: 25, isJainFriendly: true, isSignature: true, active: true },
  { id: 'fm-sw-rabdi', category: 'sweets-mithai', name: 'Kesariya Rasmalai / Malai Rabdi', desc: 'Chilled saffron-pistachio cottage cheese discs', extraPerGuest: 30, isJainFriendly: true, active: true },
  { id: 'fm-sw-jalebi', category: 'sweets-mithai', name: 'Live Crispy Desi Ghee Jalebi + Rabdi', desc: 'Hot spiral jalebis dipped fresh in saffron syrup', extraPerGuest: 35, isJainFriendly: true, isSignature: true, active: true },
];

export const OCCASION_IMAGE_PRESETS: { id: string; label: string; url: string }[] = [
  { id: 'preset-wedding', label: 'Royal Wedding Courtyard', url: imgWeddingShaadi },
  { id: 'preset-reception', label: 'Reception & Sangeet Bar', url: imgReceptionSangeet },
  { id: 'preset-engagement', label: 'Engagement Floral Arch', url: imgEngagement },
  { id: 'preset-birthday', label: 'Birthday Theme Table', url: imgBirthdayTheme },
  { id: 'preset-anniversary', label: 'Anniversary Tiered Patisserie', url: imgAnniversaryTier },
  { id: 'preset-corporate', label: 'Corporate Gala Buffet', url: imgCorporateGala },
  { id: 'preset-baby-shower', label: 'Pastel Baby Shower', url: imgBabyShower },
  { id: 'preset-housewarming', label: 'Griha Pravesh Festive Spread', url: imgHousewarming },
  { id: 'preset-banquet', label: 'Grand Royal Banquet', url: imgRoyalBanquet },
];

export const CATERING_TRADITIONS: CateringTraditionConfig[] = [
  {
    id: 'Hindu Tradition',
    label: 'Hindu Tradition',
    setupNote: 'Kalash gate, marigold/mogra toran, pure-veg mandap & satvik counters',
    tagline: 'Auspicious marigold warmth, brass accents & pure-veg hospitality',
    colorPalette: ['#C2410C', '#D97706', '#FEF3C7', '#451A03'],
    gateDecor: [
      'Traditional brass kalash & mango-leaf toran entrance frame',
      'Fresh marigold & mogra floral garlands with rose-petal welcome',
      'Hand-drawn rangoli mat & warm diya welcome podium',
    ],
    stageMandap: [
      '4-pillar floral mandap / varmala backdrop dressed in saffron & ivory',
      'Carved antique brass urli bowls with floating jasmine petals',
      'Subtle warm amber uplighting honouring sacred ritual hours',
    ],
    seatingAndFlow: [
      'Separated pure-veg & Jain/Satvik live dessert lane signage',
      'Comfort family seating near the mandap for elders & pundit ji',
      'Dedicated prasad & mithai distribution counter near exit',
    ],
    dietaryProtocol: '100% Pure Veg · Eggless kitchen · Zero-onion-garlic Jain/Satvik station ready',
    active: true,
  },
  {
    id: 'Muslim Tradition',
    label: 'Muslim Tradition',
    setupNote: 'Nikkah emerald-gold curtain, rose attar mist, dastarkhwan & halal service',
    tagline: 'Regal emerald poise, rose attar welcome & gracious dastarkhwan service',
    colorPalette: ['#065F46', '#B45309', '#F5F0E6', '#1C1917'],
    gateDecor: [
      'Emerald velvet & brushed-gold crescent arch welcome drapery',
      'Subtle rose attar mist diffusers greeting guests at entry',
      'Warm lantern walkway lining the guest arrival corridor',
    ],
    stageMandap: [
      'Sheer ivory & emerald Nikkah veil curtain with crystal chandelier glow',
      'Symmetrical floral bolsters & low seating for formal ceremony elegance',
      'Calligraphy-inspired neutral monogram frame behind couple sofa',
    ],
    seatingAndFlow: [
      'Dedicated family-separated lounge clusters upon host preference',
      'Dastarkhwan-style generous banquet table flow with attentive servers',
      'Chilled rose sherbet & dates welcome tray service',
    ],
    dietaryProtocol: '100% Halal-compliant & pure-veg dessert lanes · Zero alcohol · Rose & saffron accents',
    active: true,
  },
  {
    id: 'Christian Tradition',
    label: 'Christian Tradition',
    setupNote: 'White ivory floral aisle arch, choir podium, glass-service dessert bar',
    tagline: 'Timeless ivory botanicals, candlelight & refined glass-plated service',
    colorPalette: ['#F8F6F2', '#9CA3AF', '#854D0E', '#292524'],
    gateDecor: [
      'Sculptural white hydrangea & blush rose entrance arch',
      'Clean ivory runner lined with glass hurricane candle pillars',
      'Subtle eucalyptus & olive-leaf welcome easel signage',
    ],
    stageMandap: [
      'Altar-inspired white floral crescent arch & sheer organza drape',
      'Elevated tiered cake & champagne-style mocktail toast podium',
      'Soft pearl fairy-light canopy behind choir / acoustic trio area',
    ],
    seatingAndFlow: [
      'Formal aisle seating with ribboned Chiavari chairs & name cards',
      'Glassware & porcelain-plated dessert bar with zero-plastic finish',
      'Smooth transition space between vow ceremony and evening toast',
    ],
    dietaryProtocol: 'Eggless & classic patisserie lanes · Clearly labelled allergen & nut-free cards',
    active: true,
  },
  {
    id: 'Sikh / Punjabi',
    label: 'Sikh / Punjabi',
    setupNote: 'Phulkari & saffron gate canopy, grand langar-style VIP seating & cold brew bar',
    tagline: 'Vibrant phulkari heritage, generous abundance & warm celebratory spirit',
    colorPalette: ['#B45309', '#9F1239', '#FEF08A', '#3B1F0F'],
    gateDecor: [
      'Phulkari tapestry canopy with saffron & rose floral tassels',
      'Brass dhol welcome bay & chilled lassi / cold-brew greeting bar',
      'Festive warm string-light courtyard arch',
    ],
    stageMandap: [
      'Grand royal stage with velvet gold drapes & abundant fresh roses',
      'Dedicated serene seating zone tailored for Anand Karaj guests',
      'Warm bronze backdrop highlighting family portraits & celebration vibe',
    ],
    seatingAndFlow: [
      'Wide generous buffet lanes preventing queues during peak dinner',
      'Inclusive langar-inspired community seating comfort for elders',
      'High-volume live gelato, waffle & cold-coffee stations',
    ],
    dietaryProtocol: '100% Pure Veg · Rich ghee & dry-fruit mithai pairings · Zero-egg bakery standard',
    active: true,
  },
  {
    id: 'Secular / Contemporary',
    label: 'Secular / Contemporary',
    setupNote: 'Minimalist champagne & neutral palette stage, LED monogram & lounge setup',
    tagline: 'Editorial minimalism, sculptural travertine tones & modern lounge luxury',
    colorPalette: ['#D6C7B2', '#57534E', '#A8A29E', '#1C1917'],
    gateDecor: [
      'Clean architectural arch with dried pampas, orchids & warm LED halo',
      'Monochrome matte welcome signage on brushed brass easel',
      'Refined travertine-toned carpet runner with uplight bollards',
    ],
    stageMandap: [
      'Asymmetrical champagne-silk draped backdrop with subtle monogram',
      'Sculptural low lounge seating with travertine coffee tables',
      'Warm 2700K architectural lighting with zero garish strobe wash',
    ],
    seatingAndFlow: [
      'Cocktail-style standing highboys mixed with intimate sofa clusters',
      'Curated grazing dessert bar & artisanal single-origin cold brew cart',
      'Clear acoustic spacing for speeches, live band or DJ sets',
    ],
    dietaryProtocol: 'Fully custom dietary cards · Pure Veg, Vegan, Gluten-Free & Sugar-Free lanes available',
    active: true,
  },
  {
    id: 'Other Custom Tradition',
    label: 'Other / Custom Tradition',
    setupNote: 'Bespoke regional / family theme curated directly with your event organiser',
    tagline: 'Tailored to your family customs, regional heritage & personal vision',
    colorPalette: ['#7C2D12', '#78716C', '#E7E5E4', '#1F2937'],
    gateDecor: [
      'Custom gate frame styled from your family moodboard & references',
      'Region-specific blooms, drapes, or ceremonial welcome symbols',
      'Personalized welcome signage crafted in your preferred language/script',
    ],
    stageMandap: [
      'Bespoke altar, dais, or lounge layout mapped with our styling lead',
      'Custom colour story & lighting temperature matched to attire theme',
      'Dedicated ritual prop & seating coordination table on site',
    ],
    seatingAndFlow: [
      'Flexible seating map co-designed during pre-event walkthrough call',
      'Custom serving sequence matched to your ceremony timetable',
      'Dedicated floor captain coordinating smoothly with family elders',
    ],
    dietaryProtocol: 'Fully bespoke regional menu & strict religious/dietary compliance confirmed in writing',
    active: true,
  },
];

export const DEFAULT_CATERING_TRADITIONS_CONFIG = CATERING_TRADITIONS;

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
  foodMenu: DEFAULT_CATERING_FOOD_MENU,
  occasions: [
    {
      id: 'occ-wedding',
      label: 'Wedding / Shaadi',
      basePerPlate: 260,
      desc: 'Grand live dessert & gourmet counters',
      active: true,
      badge: 'Signature Royal',
      imageUrl: imgWeddingShaadi,
      idealGuests: '100 – 1,500 Guests',
      minGuests: 100,
      serviceDuration: '6 hrs live service',
      setupLeadTime: 'Setup 3 hrs prior',
      overview:
        'Our flagship wedding hospitality tier crafted for grand shaadi feasts. Every guest enjoys freshly churned artisanal gelato, warm gourmet selections, brass-trimmed buffet styling, and gracious uniformed crew service throughout the ceremony.',
      dietaryNote: '100% Pure Veg & Eggless kitchen · Dedicated Jain / No-Onion-Garlic counter available on request',
      rateBreakdown: [
        { label: 'Culinary Menu & Premium Ingredients', amount: 140, note: '4 included signature menu selections with dairy-rich craft bases' },
        { label: 'Live Station Equipment & Fuel', amount: 48, note: 'Insulated carts, cast-iron griddles, warmers & gas/electrical rigs' },
        { label: 'Uniformed Crew & Brass Serveware', amount: 42, note: 'Trained servers, counter chefs, porcelain/eco bowls & napkins' },
        { label: 'Hygiene, Cold-Chain & Backup Buffer', amount: 30, note: 'Temp-locked transport, gloves/hairnets & 10% extra scoop buffer' },
      ],
      inclusions: [
        { id: 'w1', category: 'Culinary & Menu', title: '4 Signature Menu Selections per Guest', detail: 'Mix of artisanal gelato, warm waffles, gourmet bites or patisserie' },
        { id: 'w2', category: 'Culinary & Menu', title: 'Unlimited Toppings & Artisan Sauces Bar', detail: 'Roasted pistachios, dark Belgian fudge, saffron syrup & crunch crumbs' },
        { id: 'w3', category: 'Counters & Setup', title: 'Carved Ivory & Brass Buffet Counter Styling', detail: 'Warm ambient table lights, satin linens & acrylic menu nameplates' },
        { id: 'w4', category: 'Counters & Setup', title: 'Waffle Cones, Chilled Bowls & Wooden Cutlery', detail: 'Food-grade, sturdy serveware matched to wedding aesthetics' },
        { id: 'w5', category: 'Hospitality & Crew', title: 'Dedicated Event Floor Captain', detail: 'On-site supervisor coordinating refills, pacing & VIP family service' },
        { id: 'w6', category: 'Hygiene & Safety', title: 'FSSAI Cold-Chain & 10% Buffer Stock', detail: 'Zero-melt deep-freeze backup ensuring late guests get identical quality' },
      ],
      sampleMenu: [
        'Kesar Pista & Malai Rabdi Artisanal Gelato',
        'Dark Belgian Truffle & Roasted Hazelnut Scoops',
        'Hot Cast-Iron Belgian Waffle Bites with Fudge',
        'Signature Chilled Rose & Saffron Thandai Pour',
        'Assorted Eggless Mini Brownies & Tartlets',
      ],
      exclusions: [
        'Full stage, mandap, entry gate flowers & tent infrastructure (selectable separately in Step 03)',
        'Additional menu selections beyond the first 4 included items',
        'Extra handling crew batches for oversized venues or multi-floor split service',
        'Outstation transport charges outside city limits & applicable GST',
      ],
      recommendedAddons: ['Live Artisanal Gelato Cart', 'Candlelit & Floral Pavilion Backdrop', 'Cold Pyro Sparkler Guns'],
    },
    {
      id: 'occ-reception',
      label: 'Reception / Sangeet',
      basePerPlate: 240,
      desc: 'Evening banquet & cold brew bars',
      active: true,
      badge: 'Most Popular',
      imageUrl: imgReceptionSangeet,
      idealGuests: '80 – 1,000 Guests',
      minGuests: 80,
      serviceDuration: '5 hrs evening service',
      setupLeadTime: 'Setup 2.5 hrs prior',
      overview:
        'Designed for sparkling evening receptions and high-energy sangeet nights. Combines velvet-toned cocktail dessert counters, chilled espresso & frappe pours, and fast zero-queue service between dance performances.',
      dietaryNote: '100% Pure Veg & Alcohol-Free craft bar · Sugar-free options available',
      rateBreakdown: [
        { label: 'Evening Menu & Beverage Craft', amount: 128, note: '4 included dessert & mocktail/cold-brew selections per guest' },
        { label: 'Bar Counter Lighting & Equipment', amount: 44, note: 'Backlit serving bar, blenders, espresso froth & freezer pods' },
        { label: 'Bartenders, Servers & Glassware', amount: 40, note: 'Uniformed evening crew, dessert cups & custom stirrers' },
        { label: 'Cold-Chain & Spill-Safe Logistics', amount: 28, note: 'Chilled ice-bath backup & clean late-night packdown' },
      ],
      inclusions: [
        { id: 'r1', category: 'Culinary & Menu', title: '4 Evening Dessert & Drink Selections', detail: 'Balance of chilled scoops, warm bites & café-style cold beverages' },
        { id: 'r2', category: 'Culinary & Menu', title: 'Zero-Queue Quick Pour Service Format', detail: 'Pre-chilled bases & twin scooping wells for dance-break rush hours' },
        { id: 'r3', category: 'Counters & Setup', title: 'Warm Illuminated Cocktail Bar Facade', detail: 'Bronze/espresso styling with understated menu boards' },
        { id: 'r4', category: 'Counters & Setup', title: 'Premium Cupware, Coasters & Napkins', detail: 'Smudge-free cocktail serving supplies designed for standing guests' },
        { id: 'r5', category: 'Hospitality & Crew', title: 'Dedicated Beverage & Dessert Attendants', detail: 'Polite uniformed staff maintaining sparkling clean counters' },
        { id: 'r6', category: 'Hygiene & Safety', title: 'Ice-Core Cooling & Late-Night Refresh', detail: 'Keeps drinks & gelato crisp through midnight celebrations' },
      ],
      sampleMenu: [
        'Hazelnut & Lotus Biscoff Chilled Cold Coffee',
        'Mocha Fudge & Salted Caramel Gelato Scoops',
        'Mini Cheesecake Shots & Macaron Bites',
        'Warm Belgian Waffle Sticks with Dark Dip',
        'Spiced Berry & Mint Sparkling Cooler',
      ],
      exclusions: [
        'DJ, sound console, cold pyro entry & stage chandelier rigs (add in Step 03)',
        'Additional specialty live stations beyond the base menu tier',
        'Glass crystalware breakage caused by guest mishandling',
        'Applicable GST & outstation mileage',
      ],
      recommendedAddons: ['Chilled Cold Coffee & Frappe Bar', 'Dual Belgian Chocolate Fountain'],
    },
    {
      id: 'occ-birthday',
      label: 'Birthday Party',
      basePerPlate: 185,
      desc: 'Gelato, waffles, cakes & decor',
      active: true,
      badge: 'Family Favourite',
      imageUrl: imgBirthdayTheme,
      idealGuests: '25 – 300 Guests',
      minGuests: 25,
      serviceDuration: '3.5 hrs service',
      setupLeadTime: 'Setup 1.5 hrs prior',
      overview:
        'A joyful, crowd-pleasing celebration spread loved by kids, teens, and parents alike. Features scoop-to-order artisanal gelato, hot waffles, cheerful topping bars, and clean mess-free portioning for indoor homes or banquet lawns.',
      dietaryNote: '100% Eggless & Kid-Friendly · Low-sugar fruit sorbets available',
      rateBreakdown: [
        { label: 'Kid-Loved Menu & Fresh Toppings', amount: 100, note: '4 included gelato, waffle & treat selections with sprinkles/fudge' },
        { label: 'Compact Cart & Heating Setup', amount: 32, note: 'Portable freezer cart & waffle maker fitting home/terrace spaces' },
        { label: 'Friendly Crew & Party Cups', amount: 31, note: 'Uniformed scoopers, waffle cones, spoons & party napkins' },
        { label: 'Cold-Chain Pack & Hygiene Kit', amount: 22, note: 'Food-safe insulated tubs, sanitizer & spotless cleanup' },
      ],
      inclusions: [
        { id: 'b1', category: 'Culinary & Menu', title: '4 Crowd-Pleasing Menu Selections', detail: 'Mix of creamy scoops, warm waffles & mini dessert treats' },
        { id: 'b2', category: 'Culinary & Menu', title: 'Fun DIY Sundae & Waffle Topping Bar', detail: 'Choco chips, Oreo crumbs, rainbow sprinklers, caramel & fudge' },
        { id: 'b3', category: 'Counters & Setup', title: 'Compact Theme-Matched Serving Table', detail: 'Fits effortlessly on home terraces, clubhouses or banquet wings' },
        { id: 'b4', category: 'Counters & Setup', title: 'Crisp Waffle Cones & Sturdy Sundae Cups', detail: 'No-drip serving formats ideal for young guests' },
        { id: 'b5', category: 'Hospitality & Crew', title: 'Patient, Cheerful Service Team', detail: 'Fast serving during cake-cut rush so no child waits long' },
        { id: 'b6', category: 'Hygiene & Safety', title: '100% Eggless & Sanitized Prep', detail: 'All ingredients nut-labelled with spotless post-party wipe-down' },
      ],
      sampleMenu: [
        'Belgian Dark Chocolate & Strawberry Cream Gelato',
        'Crisp Nutella & Biscoff Waffle Squares',
        'Butterscotch Crunch & Vanilla Bean Scoops',
        'Mini Brownie Sundae Cups with Hot Fudge',
      ],
      exclusions: [
        'Custom multi-tier themed birthday cake (can be ordered via Cake Studio)',
        'Balloon arch, neon backdrop & magic-show entertainment',
        'Additional live food carts or savory pasta counters',
        'Applicable GST & outside-city delivery charges',
      ],
      recommendedAddons: ['Branded Logo Balloon Arch', 'Fresh Belgian Waffle Station'],
    },
    {
      id: 'occ-engagement',
      label: 'Engagement / Ring Ceremony',
      basePerPlate: 225,
      desc: 'Artisanal plated sweet bar',
      active: true,
      badge: 'Boutique Chic',
      imageUrl: imgEngagement,
      idealGuests: '50 – 600 Guests',
      minGuests: 50,
      serviceDuration: '4.5 hrs service',
      setupLeadTime: 'Setup 2 hrs prior',
      overview:
        'An elevated, photogenic dessert & refreshment experience for ring ceremonies and intimate sagan evenings. Emphasizes delicate pastel plating, brass tiered risers, and refined single-bite patisserie pairings.',
      dietaryNote: '100% Pure Veg & Eggless · Nut-free & Jain menu cards on request',
      rateBreakdown: [
        { label: 'Patisserie & Gelato Base Menu', amount: 122, note: '4 included artisanal sweet & chilled beverage selections' },
        { label: 'Tiered Display Risers & Gear', amount: 40, note: 'Brushed brass stands, domes, insulated chillers & linen drapes' },
        { label: 'White-Glove Service & Crockery', amount: 38, note: 'Neat plated service crew, ceramic/kraft plates & tasting spoons' },
        { label: 'Hygiene, Transport & Refill Buffer', amount: 25, note: 'Climate-locked vans keeping delicate garnishes picture-perfect' },
      ],
      inclusions: [
        { id: 'e1', category: 'Culinary & Menu', title: '4 Boutique Plated Dessert Selections', detail: 'Refined bite-sized pastries paired with smooth gelato scoops' },
        { id: 'e2', category: 'Culinary & Menu', title: 'Custom Printed Table Menu Cards', detail: 'Tasteful cream-and-gold cards displaying flavours & allergens' },
        { id: 'e3', category: 'Counters & Setup', title: 'Brushed Brass Tiered Display Architecture', detail: 'Photogenic multi-height presentation built for ring-ceremony frames' },
        { id: 'e4', category: 'Counters & Setup', title: 'Subtle Neutral Linen & Floral Accent Trim', detail: 'Blends gracefully with pastel, ivory or marigold venues' },
        { id: 'e5', category: 'Hospitality & Crew', title: 'Passed Tray Welcome Assistance', detail: 'Optional butler-style tray service right after ring exchange' },
        { id: 'e6', category: 'Hygiene & Safety', title: 'Humidity-Locked Patisserie Care', detail: 'Protects ganache, glazes & creams during outdoor golden hours' },
      ],
      sampleMenu: [
        'Pistachio Rose & Alphonso Mango Gelato',
        'Red Velvet & Biscoff Petit Cake Bites',
        'Dark Truffle Tartlets & Assorted Macarons',
        'Chilled Hazelnut Café Pour',
      ],
      exclusions: [
        'Floral ring-ceremony arch, couple sofa & photography crew',
        'Full dinner catering & external alcohol service',
        'Extra custom monogram printing on porcelain',
        'Applicable GST & outstation freight',
      ],
      recommendedAddons: ['Cake Table Floral Styling', 'Celebration Cake & Patisserie Table'],
    },
    {
      id: 'occ-anniversary',
      label: 'Anniversary Celebration',
      basePerPlate: 210,
      desc: 'Intimate luxury dessert service',
      active: true,
      badge: 'Candlelit Edit',
      imageUrl: imgAnniversaryTier,
      idealGuests: '20 – 300 Guests',
      minGuests: 20,
      serviceDuration: '4 hrs service',
      setupLeadTime: 'Setup 2 hrs prior',
      overview:
        'Tailored for silver, golden, and intimate milestone anniversaries. Warm candlelit presentation, nostalgic classic flavours alongside modern Belgian chocolates, and gracious seated table service for elder family guests.',
      dietaryNote: '100% Pure Veg & Eggless · Diabetic / Sugar-Free scoop pairing included on request',
      rateBreakdown: [
        { label: 'Classic & Signature Menu Craft', amount: 114, note: '4 curated flavours including sugar-free friendly option' },
        { label: 'Candlelit Tableware & Warmers', amount: 36, note: 'Brass candle stands, insulated bowls & crisp dessert warmers' },
        { label: 'Table-Side Service & Crew', amount: 35, note: 'Attentive servers caring especially for senior family members' },
        { label: 'Hygiene, Cold-Chain & Packaging', amount: 25, note: 'Freshly sealed tubs, clean utensils & tidy packdown' },
      ],
      inclusions: [
        { id: 'a1', category: 'Culinary & Menu', title: '4 Milestone Menu Selections per Guest', detail: 'Blend of classic heritage & modern artisanal desserts' },
        { id: 'a2', category: 'Culinary & Menu', title: 'Sugar-Free Option Allocation', detail: 'Reserved zero-added-sugar servings for health-conscious elders' },
        { id: 'a3', category: 'Counters & Setup', title: 'Warm Amber & Gold Linen Styling', detail: 'Refined understated setup complementing home or banquet dining' },
        { id: 'a4', category: 'Hospitality & Crew', title: 'Seated Table-Friendly Service Flow', detail: 'Staff gladly serve grandparents & VIP tables directly' },
        { id: 'a5', category: 'Hygiene & Safety', title: 'Dedicated Clean Utensils per Flavour', detail: 'Strict allergen separation for nut-sensitive guests' },
      ],
      sampleMenu: [
        'Royal Kesar Badam & Roasted Anjeer Gelato',
        'Classic Black Forest & Dark Truffle Slice Bites',
        'Sugar-Free Madagascar Vanilla & Berry Cup',
        'Warm Chocolate Fudge Pour over Waffle Bites',
      ],
      exclusions: [
        'Custom anniversary tiered cake (orderable separately via Cake Studio)',
        'Live musicians, floral stage walls & photography packages',
        'Additional dishes beyond the 4 base selections',
        'Applicable GST',
      ],
      recommendedAddons: ['Warm Fairy-Light & Neon Signage', 'Cake Table Floral Styling'],
    },
    {
      id: 'occ-corporate',
      label: 'Corporate & Office Gala',
      basePerPlate: 200,
      desc: 'Zero-queue executive counters',
      active: true,
      badge: 'Executive Ready',
      imageUrl: imgCorporateGala,
      idealGuests: '40 – 1,200 Guests',
      minGuests: 40,
      serviceDuration: '4 hrs service',
      setupLeadTime: 'Setup 2 hrs prior',
      overview:
        'Built for annual galas, product launches, townhalls, and client appreciation mixers. Engineered around crisp brand-neutral styling, rapid high-throughput serving, clean GST-ready invoicing, and punctual load-in/load-out.',
      dietaryNote: '100% Pure Veg · Allergen-tagged cards · Pre-packed individual box option',
      rateBreakdown: [
        { label: 'Executive Menu & Beverage Mix', amount: 108, note: '4 standardized high-appeal desserts & café beverages' },
        { label: 'Minimalist Station & Equipment', amount: 34, note: 'Brushed steel/matte counters compliant with office buildings' },
        { label: 'Uniformed Crew & Eco Serveware', amount: 36, note: 'Badge-ready staff, biodegradable cups & napkins' },
        { label: 'On-Time SLA & Food-Safety Pack', amount: 22, note: 'FSSAI batch logs, cold-chain sealed & zero-mess teardown' },
      ],
      inclusions: [
        { id: 'c1', category: 'Culinary & Menu', title: '4 Executive-Grade Menu Selections', detail: 'Easy-to-hold, spill-free bites & chilled coffee pours' },
        { id: 'c2', category: 'Counters & Setup', title: 'Lobby-Friendly Matte Service Setup', detail: 'Low-noise, smoke-free electric equipment cleared for office floors' },
        { id: 'c3', category: 'Counters & Setup', title: 'Optional Co-Branded Cup Sleeves / Cards', detail: 'Clean space for company event name & allergen disclosures' },
        { id: 'c4', category: 'Hospitality & Crew', title: 'High-Throughput Peak Break Crew', detail: 'Clears 100+ guests smoothly during tight 30-min tea/lunch breaks' },
        { id: 'c5', category: 'Hygiene & Safety', title: 'Punctual Load-In & GST Tax Invoice', detail: 'Complete corporate paperwork, vendor pass & FSSAI compliance' },
      ],
      sampleMenu: [
        'Single-Origin Style Cold Coffee & Mocha Frappe',
        'Dark Belgian Chocolate & Pistachio Gelato Cups',
        'Individually Wrapped Brownie & Cookie Squares',
        'Crisp Mini Waffle Bites with Dipping Pots',
      ],
      exclusions: [
        'Custom printed corporate merchandise or stage AV/LED screens',
        'Late-night after-hours overtime past agreed 4-hour window',
        'Parking/security gate permits charged by business parks',
        'Applicable GST (18% / standard invoice)',
      ],
      recommendedAddons: ['Chilled Cold Coffee & Frappe Bar', 'Hot Gourmet Pasta Bar'],
    },
    {
      id: 'occ-baby-shower',
      label: 'Baby Shower / Naming',
      basePerPlate: 180,
      desc: 'Pastel theme scoops & patisserie',
      active: true,
      badge: 'Pastel Edit',
      imageUrl: imgBabyShower,
      idealGuests: '25 – 250 Guests',
      minGuests: 25,
      serviceDuration: '3.5 hrs daytime service',
      setupLeadTime: 'Setup 1.5 hrs prior',
      overview:
        'Soft, airy, and picture-ready hospitality for Godh Bharai, baby showers, and naming ceremonies. Gentle cream & pastel styling with silky eggless patisserie, refreshing fruit scoops, and thoughtful seating-friendly service.',
      dietaryNote: '100% Pure Veg & Eggless · Caffeine-free & pasteurised dairy guarantee',
      rateBreakdown: [
        { label: 'Gentle Pastel Menu & Fruit Scoops', amount: 96, note: '4 mild, fresh-milk & fruit-forward dessert selections' },
        { label: 'Ceramic Stands & Soft Draping', amount: 32, note: 'Clean ivory pedestals, cooling tubs & pastel table runners' },
        { label: 'Attentive Family Crew & Cups', amount: 30, note: 'Courteous daytime staff, sturdy paper cups & wooden spoons' },
        { label: 'Hygiene & Cold-Chain Assurance', amount: 22, note: 'Strictly pasteurised sealed dairy & spotless home cleanup' },
      ],
      inclusions: [
        { id: 'bs1', category: 'Culinary & Menu', title: '4 Light, Refreshing Dessert Selections', detail: 'Delicate fruit gelatos, vanilla bean & soft eggless bakes' },
        { id: 'bs2', category: 'Counters & Setup', title: 'Ivory & Pastel Pedestal Table Layout', detail: 'Daylight-friendly aesthetic perfect for family portraits' },
        { id: 'bs3', category: 'Hospitality & Crew', title: 'Quiet, Gracious Daytime Hospitality', detail: 'Thoughtful table service for expecting mothers & elders' },
        { id: 'bs4', category: 'Hygiene & Safety', title: 'Mother-Safe Pasteurised Dairy Only', detail: 'Zero raw eggs, zero artificial colours in fruit sorbet bases' },
      ],
      sampleMenu: [
        'Alphonso Mango & Tender Coconut Gelato',
        'Strawberry Blush Cream & Vanilla Bean Scoops',
        'Mini Cupcake & Macaron Tasting Platter',
        'Chilled Rose & Almond Milk Refreshment',
      ],
      exclusions: [
        'Pastel balloon arch, gender-neutral reveal props & floral backdrop',
        'Full lunch thali & external photography',
        'Custom printed baby-name return hampers (available in Gifts section)',
        'Applicable GST',
      ],
      recommendedAddons: ['Branded Logo Balloon Arch', 'Cake Table Floral Styling'],
    },
    {
      id: 'occ-housewarming',
      label: 'Housewarming / Festival',
      basePerPlate: 175,
      desc: '100% pure-veg family catering',
      active: true,
      badge: 'Pure-Veg Value',
      imageUrl: imgHousewarming,
      idealGuests: '25 – 350 Guests',
      minGuests: 25,
      serviceDuration: '4 hrs service',
      setupLeadTime: 'Setup 1.5 hrs prior',
      overview:
        'A warm, auspicious hospitality spread crafted for Griha Pravesh, Satyanarayan puja, Diwali get-togethers, and family milestones. Easy to set up on balconies, terraces, or living spaces with traditional Indian flavours and zero kitchen clutter.',
      dietaryNote: '100% Pure Veg · Satvik & No-Onion-Garlic kitchen compliant',
      rateBreakdown: [
        { label: 'Pure-Veg Festive Menu Craft', amount: 95, note: '4 classic Indian festive sweets, saffron scoops & warm bites' },
        { label: 'Compact Home-Fit Equipment', amount: 30, note: 'Zero-smoke insulated carts & brass-toned serving bowls' },
        { label: 'Family-Friendly Crew & Serveware', amount: 28, note: 'Neat traditional servers, eco bowls & tissue kits' },
        { label: 'Hygiene & Clean Teardown', amount: 22, note: 'Protective floor mats ensuring zero stain on new marble/tiles' },
      ],
      inclusions: [
        { id: 'h1', category: 'Culinary & Menu', title: '4 Auspicious Festive Selections', detail: 'Saffron-forward Indian flavours paired with creamy gelato' },
        { id: 'h2', category: 'Counters & Setup', title: 'Floor-Safe New-Home Setup Mats', detail: 'Protects fresh marble, granite or wooden flooring cleanly' },
        { id: 'h3', category: 'Counters & Setup', title: 'Warm Festive Table Presentation', detail: 'Clean cream linen with subtle brass serving accents' },
        { id: 'h4', category: 'Hospitality & Crew', title: 'Respectful Puja-Friendly Crew', detail: 'Calm, quiet service respecting sacred prayer timings' },
        { id: 'h5', category: 'Hygiene & Safety', title: 'Strict Satvik / Pure-Veg Compliance', detail: 'Zero eggs, zero onion-garlic options kept fully separate' },
      ],
      sampleMenu: [
        'Kesar Pista, Malai Kulfi & Paan Gelato Scoops',
        'Warm Crispy Waffle Bites with Rabdi Drizzle',
        'Classic Chilled Masala Cold Coffee / Badam Milk',
        'Bite-Sized Gulab Jamun Sundae Cups',
      ],
      exclusions: [
        'Full lunch/dinner sabzi-roti buffet & pandit samagri',
        'Entry toran flowers, rangoli decor & extra lighting rigs',
        'Return gift sweet boxes (explore Gift Hampers tab)',
        'Applicable GST',
      ],
      recommendedAddons: ['Live Artisanal Gelato Cart', 'Royal Fragrance Aroma Diffuser Towers'],
    },
  ],
  traditions: DEFAULT_CATERING_TRADITIONS_CONFIG,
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

  const defaultOccById = new Map<string, CateringOccasionRate>(
    DEFAULT_CATERING_PRICING_CONFIG.occasions.map((o) => [o.id, o])
  );

  const occasions: CateringOccasionRate[] =
    Array.isArray(raw.occasions) && raw.occasions.length > 0
      ? raw.occasions.map((o, idx) => {
          const fallback =
            defaultOccById.get(o.id) ||
            DEFAULT_CATERING_PRICING_CONFIG.occasions.find(
              (d) => d.label.toLowerCase() === String(o.label || '').toLowerCase()
            );
          const inclusions: CateringOccasionInclusion[] | undefined = Array.isArray(o.inclusions)
            ? o.inclusions
                .filter((inc) => inc && String(inc.title || '').trim())
                .map((inc, iIdx) => ({
                  id: inc.id || `inc-${idx}-${iIdx}`,
                  category: String(inc.category || 'Included').trim(),
                  title: String(inc.title || '').trim(),
                  detail: inc.detail ? String(inc.detail).trim() : undefined,
                }))
            : fallback?.inclusions;
          const rateBreakdown: CateringRateBreakdownItem[] | undefined = Array.isArray(
            o.rateBreakdown
          )
            ? o.rateBreakdown
                .filter((b) => b && String(b.label || '').trim())
                .map((b) => ({
                  label: String(b.label || '').trim(),
                  amount: sanitizeNonNegInt(b.amount, 0, 10000),
                  note: b.note ? String(b.note).trim() : undefined,
                }))
            : fallback?.rateBreakdown;

          return {
            id: o.id || `occ-${idx}`,
            label: String(o.label || 'Custom Occasion').trim(),
            basePerPlate: Math.max(25, sanitizeNonNegInt(o.basePerPlate, 200, 10000)),
            desc: String(o.desc || 'Custom catering service').trim(),
            active: o.active !== false,
            badge:
              o.badge !== undefined ? String(o.badge).trim() || undefined : fallback?.badge,
            imageUrl:
              o.imageUrl !== undefined
                ? String(o.imageUrl).trim() || fallback?.imageUrl
                : fallback?.imageUrl,
            idealGuests:
              o.idealGuests !== undefined
                ? String(o.idealGuests).trim() || undefined
                : fallback?.idealGuests,
            minGuests:
              o.minGuests !== undefined
                ? Math.max(10, sanitizeNonNegInt(o.minGuests, 25, 5000))
                : fallback?.minGuests,
            serviceDuration:
              o.serviceDuration !== undefined
                ? String(o.serviceDuration).trim() || undefined
                : fallback?.serviceDuration,
            setupLeadTime:
              o.setupLeadTime !== undefined
                ? String(o.setupLeadTime).trim() || undefined
                : fallback?.setupLeadTime,
            overview:
              o.overview !== undefined
                ? String(o.overview).trim() || undefined
                : fallback?.overview,
            dietaryNote:
              o.dietaryNote !== undefined
                ? String(o.dietaryNote).trim() || undefined
                : fallback?.dietaryNote,
            inclusions,
            sampleMenu: Array.isArray(o.sampleMenu)
              ? o.sampleMenu.map((s) => String(s || '').trim()).filter(Boolean)
              : fallback?.sampleMenu,
            exclusions: Array.isArray(o.exclusions)
              ? o.exclusions.map((s) => String(s || '').trim()).filter(Boolean)
              : fallback?.exclusions,
            rateBreakdown,
            recommendedAddons: Array.isArray(o.recommendedAddons)
              ? o.recommendedAddons.map((s) => String(s || '').trim()).filter(Boolean)
              : fallback?.recommendedAddons,
          };
        })
      : DEFAULT_CATERING_PRICING_CONFIG.occasions;

  const defaultTradById = new Map<CateringTradition, CateringTraditionConfig>(
    DEFAULT_CATERING_TRADITIONS_CONFIG.map((t) => [t.id, t])
  );
  const traditions: CateringTraditionConfig[] =
    Array.isArray(raw.traditions) && raw.traditions.length > 0
      ? raw.traditions.map((t) => {
          const fallback = defaultTradById.get(t.id);
          return {
            id: t.id,
            label: String(t.label || fallback?.label || t.id).trim(),
            setupNote: String(t.setupNote || fallback?.setupNote || '').trim(),
            tagline:
              t.tagline !== undefined
                ? String(t.tagline).trim() || undefined
                : fallback?.tagline,
            colorPalette:
              Array.isArray(t.colorPalette) && t.colorPalette.length > 0
                ? t.colorPalette.map((c) => String(c || '').trim()).filter(Boolean)
                : fallback?.colorPalette,
            gateDecor: Array.isArray(t.gateDecor)
              ? t.gateDecor.map((s) => String(s || '').trim()).filter(Boolean)
              : fallback?.gateDecor,
            stageMandap: Array.isArray(t.stageMandap)
              ? t.stageMandap.map((s) => String(s || '').trim()).filter(Boolean)
              : fallback?.stageMandap,
            seatingAndFlow: Array.isArray(t.seatingAndFlow)
              ? t.seatingAndFlow.map((s) => String(s || '').trim()).filter(Boolean)
              : fallback?.seatingAndFlow,
            dietaryProtocol:
              t.dietaryProtocol !== undefined
                ? String(t.dietaryProtocol).trim() || undefined
                : fallback?.dietaryProtocol,
            active: t.active !== false,
          };
        })
      : DEFAULT_CATERING_TRADITIONS_CONFIG;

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

  const foodMenu: CateringFoodMenuItem[] =
    Array.isArray(raw.foodMenu) && raw.foodMenu.length > 0
      ? raw.foodMenu
          .filter((f) => f && String(f.name || '').trim())
          .map((f, idx) => ({
            id: f.id || `fm-${idx}`,
            category: f.category || 'main-course',
            name: String(f.name || 'Dish').trim(),
            desc: f.desc ? String(f.desc).trim() : undefined,
            extraPerGuest: sanitizeNonNegInt(f.extraPerGuest, 0, 2000),
            isJainFriendly: Boolean(f.isJainFriendly),
            isSignature: Boolean(f.isSignature),
            active: f.active !== false,
          }))
      : DEFAULT_CATERING_FOOD_MENU;

  return {
    occasions,
    traditions,
    foodMenu,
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
  selectedFoodMenuNames?: string[];
  specialistsFeeCost?: number;
  staffRequired: boolean;
  dryIceBackup: boolean;
}

export interface CateringEstimateResult {
  safeGuestCount: number;
  basePerPlate: number;
  servingStyleDelta: number;
  extraDishesCount: number;
  extraDishPerGuest: number;
  foodMenuPerGuest: number;
  foodMenuExtraCost: number;
  effectiveMenuPerGuest: number;
  plateSubtotal: number;
  countersCost: number;
  decorCost: number;
  infraCost: number;
  specialistsFeeCost: number;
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

  const foodCatalog = Array.isArray(config.foodMenu) ? config.foodMenu : DEFAULT_CATERING_FOOD_MENU;
  const foodMenuPerGuest = (input.selectedFoodMenuNames ?? []).reduce((sum, name) => {
    const found = foodCatalog.find((f) => f.name === name && f.active);
    return sum + (found ? Math.max(0, Math.round(found.extraPerGuest || 0)) : 0);
  }, 0);
  const foodMenuExtraCost = safeGuestCount * foodMenuPerGuest;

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

  const specialistsFeeCost = Math.max(0, Math.round(Number(input.specialistsFeeCost) || 0));

  const staffUnits = input.staffRequired
    ? Math.max(1, Math.ceil(safeGuestCount / Math.max(10, config.staffBatchSize)))
    : 0;
  const staffCost = input.staffRequired
    ? Math.max(config.staffMinCharge, staffUnits * config.staffPerBatchRate)
    : 0;

  const dryIceCost = input.dryIceBackup ? config.dryIceCharge : 0;

  const grossTotal =
    plateSubtotal +
    foodMenuExtraCost +
    countersCost +
    decorCost +
    infraCost +
    specialistsFeeCost +
    staffCost +
    dryIceCost;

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
    foodMenuPerGuest,
    foodMenuExtraCost,
    effectiveMenuPerGuest,
    plateSubtotal,
    countersCost,
    decorCost,
    infraCost,
    specialistsFeeCost,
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
