import {
  CatalogueCategoryDoc,
  CatalogueItemDoc,
  CatalogueSubcategoryDoc,
  EquipmentAssetDoc,
  MasterCataloguePageDoc,
  MasterInteractionMode,
  MasterPageType,
  MasterPricingType,
  VendorProfileDoc,
  VenueProfileDoc,
} from '../types/oms';
import {
  resolveUniqueItemImageUrl,
  UNIQUE_PAGE_FALLBACK_BY_CODE,
} from '../utils/catalogueImageFallbacks';

export interface DomainBlueprintItemInput {
  title: string;
  shortDescription: string;
  detailedDescription: string;
  basePrice: number;
  compareAtPrice?: number;
  pricingType: MasterPricingType;
  unitLabel: string;
  qualityGrade: string;
  minQty?: number;
  maxQty?: number;
  gstPercent?: 0 | 5 | 12 | 18 | 28;
  featuredPopular?: boolean;
  ctaLabel?: string;
  mainImageUrl: string;
  variants?: Array<{ label: string; priceDelta: number; isDefault?: boolean }>;
  addons?: Array<{ title: string; price: number; pricingType: MasterPricingType }>;
  specifications?: Array<{ label: string; value: string }>;
}

export interface DomainBlueprintDefinition {
  code: string;
  slug: string;
  title: string;
  subtitle: string;
  categoryLabel: string;
  pageType: MasterPageType;
  defaultInteractionMode: MasterInteractionMode;
  icon: string;
  buttonLabel: string;
  bannerImageUrl: string;
  primaryColor?: string;
  categories: Array<{
    name: string;
    description: string;
    subcategories: Array<{
      name: string;
      description: string;
      items: DomainBlueprintItemInput[];
    }>;
  }>;
}

const IMG_BANQUET = '/src/assets/images/catering_royal_banquet_1797269102431.jpg';
const IMG_ARCH = '/src/assets/images/decor_luxury_arch_backdrop_1797497188673.jpg';
const IMG_TABLE_DECOR = '/src/assets/images/decor_table_topper_kit_1797497187039.jpg';
const IMG_GELATO_CART = '/src/assets/images/event_gelato_cart_1797092463947.jpg';
const IMG_PARTY_KIT = '/src/assets/images/event_party_decor_kit_1797146816747.jpg';
const IMG_GALA = '/src/assets/images/exhibition_gala_hero_1797269100860.jpg';
const IMG_FEAST = '/src/assets/images/hero_signature_feast_1797193560650.jpg';

export const MASTER_DOMAIN_BLUEPRINTS_A_TO_U: DomainBlueprintDefinition[] = [
  {
    code: 'A',
    slug: 'wedding-planning',
    title: 'Wedding Planning & Management',
    subtitle: 'Full-service Shaadi orchestration, ritual timelines, vendor supervision & hospitality desk.',
    categoryLabel: 'Weddings & Turnkey Events',
    pageType: 'event_service',
    defaultInteractionMode: 'event_enquiry',
    icon: 'celebration',
    buttonLabel: 'Wedding Planning',
    bannerImageUrl: IMG_GALA,
    categories: [
      {
        name: 'Complete Wedding Turnkey',
        description: 'End-to-end 2 to 3 day celebration planning & on-site execution.',
        subcategories: [
          {
            name: 'Destination & Royal Weddings',
            description: 'Dedicated planners, hospitality crew & ritual scheduling.',
            items: [
              {
                title: 'Royal Bespoke 2-Day Wedding Turnkey Suite',
                shortDescription: 'Dedicated lead planner, 6-member execution crew, Haldi-Mehendi-Sangeet-Shaadi coordination.',
                detailedDescription: 'Covers vendor alignment, timeline scripting, guest check-in hospitality, Baraat procession logistics, varmala cueing, and vidai wrap-up.',
                basePrice: 125000,
                compareAtPrice: 145000,
                pricingType: 'starting_from',
                unitLabel: 'per wedding project',
                qualityGrade: 'A++ Boutique Standard',
                minQty: 1,
                maxQty: 5,
                gstPercent: 18,
                featuredPopular: true,
                ctaLabel: 'Add to Event Plan',
                mainImageUrl: IMG_GALA,
                variants: [
                  { label: 'Intimate (Up to 250 Guests)', priceDelta: 0, isDefault: true },
                  { label: 'Grand Royal (Up to 600 Guests)', priceDelta: 65000 },
                ],
                addons: [
                  { title: 'Extra Day Ceremony Coordinator Pair', price: 18000, pricingType: 'per_day' },
                  { title: 'Drone & Walkie-Talkie Comms Pack', price: 6500, pricingType: 'fixed_price' },
                ],
                specifications: [
                  { label: 'Crew On-Site', value: '6 Uniformed Coordinators' },
                  { label: 'Coverage', value: 'Haldi, Mehendi, Sangeet & Pheras' },
                ],
              },
            ],
          },
          {
            name: 'Single Function Supervision',
            description: 'Focused day-of floor management for Reception or Engagement.',
            items: [
              {
                title: 'Day-Of Function Coordinator & Show Caller',
                shortDescription: '3 coordinators managing stage cues, caterer timing, and VIP family table service.',
                detailedDescription: 'Ideal for families managing individual vendors who want stress-free show execution on function day.',
                basePrice: 24500,
                pricingType: 'per_day',
                unitLabel: 'per function day',
                qualityGrade: 'Executive Crew',
                gstPercent: 18,
                mainImageUrl: IMG_BANQUET,
              },
            ],
          },
        ],
      },
      {
        name: 'Pre-Wedding & Engagement',
        description: 'Ring ceremony, Roka & Tilak stage choreography and guest welcome.',
        subcategories: [
          {
            name: 'Ring Ceremony & Roka',
            description: 'Curated ring exchange props, champagne popper cues & seating plan.',
            items: [
              {
                title: 'Signature Roka & Ring Exchange Coordination',
                shortDescription: 'Platter styling, ring tray reveal, spotlight audio cueing & family photo flow.',
                detailedDescription: 'Includes ring platter styling, entry sparklers coordination, and timed cake/dessert reveal.',
                basePrice: 14999,
                pricingType: 'fixed_price',
                unitLabel: 'per event setup',
                qualityGrade: 'Premium Studio',
                gstPercent: 18,
                mainImageUrl: IMG_ARCH,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    code: 'B',
    slug: 'wedding-decoration',
    title: 'Wedding Decoration & Stage Design',
    subtitle: 'Architectural Mandaps, fresh floral gateways, Crystal stages & Haldi/Mehendi themes.',
    categoryLabel: 'Weddings & Turnkey Events',
    pageType: 'event_service',
    defaultInteractionMode: 'event_enquiry',
    icon: 'local_florist',
    buttonLabel: 'Wedding Decor',
    bannerImageUrl: IMG_ARCH,
    categories: [
      {
        name: 'Stage Decoration',
        description: 'Reception stages, Varmala platforms & couple seating lounges.',
        subcategories: [
          {
            name: 'Royal & Crystal Stages',
            description: 'Double-height crystal chandelier arches and velvet paneling.',
            items: [
              {
                title: 'Crystal Palace Wedding Stage (36ft)',
                shortDescription: '36ft wide arched truss backdrop, dual chandeliers, velvet Chesterfield couple sofa & floral runners.',
                detailedDescription: 'Custom fabricated stage backdrop with warm architectural uplights, floral border wings, brass side urns, and non-slip stage carpeting.',
                basePrice: 85000,
                compareAtPrice: 98000,
                pricingType: 'fixed_price',
                unitLabel: 'per setup',
                qualityGrade: 'Royal Heritage',
                gstPercent: 18,
                featuredPopular: true,
                mainImageUrl: IMG_ARCH,
                variants: [
                  { label: 'Classic Ivory & Gold', priceDelta: 0, isDefault: true },
                  { label: 'Blush Rose & Fresh Rajnigandha Upgrade', priceDelta: 22000 },
                ],
                addons: [
                  { title: '12ft LED Kinetic Ring Halo', price: 16000, pricingType: 'fixed_price' },
                  { title: 'Fresh Orchid Stage Drapes', price: 14500, pricingType: 'fixed_price' },
                ],
              },
            ],
          },
          {
            name: 'Floral & Minimal Stages',
            description: 'Pastel English blooms, pampas grass & acoustic wood textures.',
            items: [
              {
                title: 'Pastel Peach & Mogra Minimalist Stage (24ft)',
                shortDescription: 'Handwoven cane panels, pastel roses, warm fairy waterfall curtains & ivory sofa.',
                detailedDescription: 'Designed for daytime weddings, intimate receptions, and garden boutique venues.',
                basePrice: 44000,
                pricingType: 'fixed_price',
                unitLabel: 'per setup',
                qualityGrade: 'Artisan Studio',
                gstPercent: 18,
                mainImageUrl: IMG_TABLE_DECOR,
              },
            ],
          },
        ],
      },
      {
        name: 'Mandap & Entrance Decor',
        description: '4-pillar ritual Mandaps, pheras seating & grand floral tunnels.',
        subcategories: [
          {
            name: 'Mandap & Phera Setups',
            description: 'Weather-ready dome and open courtyard mandap designs.',
            items: [
              {
                title: 'Four-Pillar Brass Bells & Marigold Mandap',
                shortDescription: 'Traditional carved pillars, suspended brass bells, havan kund pit & 40 covered family chairs.',
                detailedDescription: 'Includes sacred aisle runner, floral toran drapes, and dedicated acoustic mic stand for Panditji.',
                basePrice: 52000,
                pricingType: 'fixed_price',
                unitLabel: 'per mandap',
                qualityGrade: 'Heritage Ritual',
                gstPercent: 18,
                mainImageUrl: IMG_ARCH,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    code: 'C',
    slug: 'catering-food-services',
    title: 'Wedding & Event Catering',
    subtitle: 'Signature multi-cuisine banquets, Shahi vegetarian thalis, chaat streets & live chef stations.',
    categoryLabel: 'Catering & Hospitality',
    pageType: 'hybrid_showcase',
    defaultInteractionMode: 'both',
    icon: 'restaurant_menu',
    buttonLabel: 'Catering & Menus',
    bannerImageUrl: IMG_BANQUET,
    categories: [
      {
        name: 'Wedding Banquet Packages',
        description: 'Per-plate curated menus cooked with pure ghee & FSSAI-certified hygiene.',
        subcategories: [
          {
            name: 'Royal Shahi Vegetarian',
            description: 'Multi-course signature spreads with starters, main course & desserts.',
            items: [
              {
                title: 'Royal Shahi Wedding Banquet Thali / Buffet',
                shortDescription: '3 Welcome Drinks, 6 Starters, 5 Main Course curries, Assorted Tandoor, Biryani, 4 Desserts + Live Gelato.',
                detailedDescription: 'Complete uniformed service staff, brass chafing dishes, bone-china tableware, RO mineral water dispenser & waste clearing crew included.',
                basePrice: 950,
                compareAtPrice: 1120,
                pricingType: 'per_plate',
                unitLabel: 'per plate (min 100)',
                qualityGrade: 'FSSAI Gold Kitchen',
                minQty: 100,
                maxQty: 5000,
                gstPercent: 5,
                featuredPopular: true,
                ctaLabel: 'Shortlist Menu',
                mainImageUrl: IMG_BANQUET,
                variants: [
                  { label: 'Silver Spread (850/plate)', priceDelta: -100 },
                  { label: 'Royal Gold Spread (950/plate)', priceDelta: 0, isDefault: true },
                  { label: 'Maharaja Platinum Spread (1250/plate)', priceDelta: 300 },
                ],
                addons: [
                  { title: 'Artisanal Banarasi Paan & Mukhwas Counter', price: 8500, pricingType: 'fixed_price' },
                  { title: 'Midnight Dal Makhani & Kullad Chai Station', price: 14000, pricingType: 'fixed_price' },
                ],
              },
            ],
          },
          {
            name: 'Regional & Corporate High Tea',
            description: 'Compact executive spreads and traditional regional lunches.',
            items: [
              {
                title: 'Executive Cocktail & High-Tea Platter Menu',
                shortDescription: 'Gourmet sliders, dim sums, cold brew carafe, warm brownies & single-origin coffee.',
                detailedDescription: 'Tailored for corporate seminars, Roka mornings, and intimate terrace soirées.',
                basePrice: 550,
                pricingType: 'per_person',
                unitLabel: 'per guest (min 40)',
                qualityGrade: 'Executive Bistro',
                minQty: 40,
                maxQty: 2000,
                gstPercent: 5,
                mainImageUrl: IMG_FEAST,
              },
            ],
          },
        ],
      },
      {
        name: 'Chaat & Starters Counters',
        description: 'Live Delhi Chaat gali, tandoori platters & artisanal mocktails.',
        subcategories: [
          {
            name: 'Chaat Gali & Street Kitchens',
            description: 'Hygienic copper-handi chaat stations.',
            items: [
              {
                title: 'Old Delhi 7-Item Chaat Gali Counter',
                shortDescription: 'Aloo Tikki, Palak Patta Chaat, Golgappa Bar (4 waters), Raj Kachori, Papdi, Chilla & Kulhad Doodh.',
                detailedDescription: 'Uses chilled RO mineral water, gloved chefs, and eco-friendly sal-leaf / porcelain bowls.',
                basePrice: 220,
                pricingType: 'per_person',
                unitLabel: 'per guest (min 100)',
                qualityGrade: 'Street Heritage',
                minQty: 100,
                maxQty: 4000,
                gstPercent: 5,
                mainImageUrl: IMG_FEAST,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    code: 'D',
    slug: 'birthday-private-party',
    title: 'Birthday & Private Party Studio',
    subtitle: 'Kids theme birthdays, milestone anniversaries, neon lounges & magic entertainers.',
    categoryLabel: 'Celebrations & Retail',
    pageType: 'hybrid_showcase',
    defaultInteractionMode: 'both',
    icon: 'cake',
    buttonLabel: 'Birthday & Parties',
    bannerImageUrl: IMG_PARTY_KIT,
    categories: [
      {
        name: 'Theme Birthday Packages',
        description: 'All-in-one balloon organic arch, cake table, kids games & return favours.',
        subcategories: [
          {
            name: 'Kids & Milestone Themes',
            description: 'Custom name boards, 3D cutouts & photo backdrop.',
            items: [
              {
                title: 'All-In-One Milestone Balloon & Cake Table Suite',
                shortDescription: '16ft pastel balloon garland, shimmer backdrop, LED neon age number, pedestal tables & floor lights.',
                detailedDescription: 'Includes 2kg theme designer cake allowance credit, game host setup, and teardown after party.',
                basePrice: 18500,
                pricingType: 'fixed_price',
                unitLabel: 'per party setup',
                qualityGrade: 'Studio Signature',
                gstPercent: 18,
                featuredPopular: true,
                mainImageUrl: IMG_PARTY_KIT,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    code: 'E',
    slug: 'corporate-events',
    title: 'Corporate Events & Galas',
    subtitle: 'Annual towns, plant safety celebrations, product launches & executive gala dinners.',
    categoryLabel: 'Corporate & Institutional',
    pageType: 'event_service',
    defaultInteractionMode: 'event_enquiry',
    icon: 'storefront',
    buttonLabel: 'Corporate Events',
    bannerImageUrl: IMG_GALA,
    categories: [
      {
        name: 'Conferences & Town Halls',
        description: 'Audio-visual stage, branded podiums, badge desks & buffet lunches.',
        subcategories: [
          {
            name: 'Turnkey Townhall & Launch',
            description: 'LED wall stage + sound + formal seating + catering.',
            items: [
              {
                title: 'Corporate Townhall Stage & AV Production',
                shortDescription: '16x10ft P3 LED wall, branded podium, wireless lapel mics, stage riser & 200 conference chairs.',
                detailedDescription: 'Complete GST tax invoice billing supported for Hindalco, NTPC, and Renukoot industrial partners.',
                basePrice: 68000,
                pricingType: 'per_day',
                unitLabel: 'per day',
                qualityGrade: 'Corporate Pro AV',
                gstPercent: 18,
                mainImageUrl: IMG_GALA,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    code: 'F',
    slug: 'tent-pandal-infrastructure',
    title: 'Tent, Pandal & Event Infrastructure',
    subtitle: 'German Hanger waterproof domes, Shamiyana pandals, carpeted flooring & VIP lounge seating.',
    categoryLabel: 'Infrastructure & Logistics',
    pageType: 'event_service',
    defaultInteractionMode: 'event_enquiry',
    icon: 'festival',
    buttonLabel: 'Tent & Pandal',
    bannerImageUrl: IMG_GALA,
    categories: [
      {
        name: 'German Hangers & Domes',
        description: 'Clear-span weatherproof aluminum structures for large gatherings.',
        subcategories: [
          {
            name: 'Waterproof German Hanger',
            description: '30m/40m clear-span AC-ready structures with ceiling draping.',
            items: [
              {
                title: 'Waterproof German Hanger Structure (Per Sq.Ft)',
                shortDescription: 'Heavy-duty clear-span hanger with ceiling pleated cloth, wooden platform & kaleen red/cream carpet.',
                detailedDescription: 'Engineered for zero center-pillar obstruction, monsoons, and multi-day wedding feasts.',
                basePrice: 48,
                pricingType: 'per_sqft',
                unitLabel: 'per sq.ft (min 2500 sq.ft)',
                qualityGrade: 'Industrial Heavy Duty',
                minQty: 2500,
                maxQty: 50000,
                gstPercent: 18,
                featuredPopular: true,
                mainImageUrl: IMG_GALA,
                addons: [
                  { title: 'Glass Wall Side Enclosure Upgrade', price: 35, pricingType: 'per_sqft' },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
  {
    code: 'G',
    slug: 'venue-banquet-directory',
    title: 'Venue & Banquet Directory',
    subtitle: 'Verified lawns, AC banquet halls, hotel ballrooms & destination properties with capacities.',
    categoryLabel: 'Venues & Spaces',
    pageType: 'venue_directory',
    defaultInteractionMode: 'event_enquiry',
    icon: 'deck',
    buttonLabel: 'Venues & Halls',
    bannerImageUrl: IMG_BANQUET,
    categories: [
      {
        name: 'AC Banquet Halls & Resorts',
        description: 'Climate-controlled ballrooms with attached bridal suites & valet.',
        subcategories: [
          {
            name: 'Grand Wedding Lawns & Banquets',
            description: '400 to 1,500 guest capacity properties.',
            items: [
              {
                title: 'Royal Heritage Lawn & AC Ballroom Package',
                shortDescription: '32,000 sq.ft manicured lawn + 12,000 sq.ft pillarless AC hall + 12 guest rooms + ample parking.',
                detailedDescription: 'Flexible in-house & curated panel catering options. Full backup DG power and bridal vanity suite included.',
                basePrice: 115000,
                pricingType: 'per_day',
                unitLabel: 'per 24-hr slot',
                qualityGrade: 'Luxury Landmark',
                gstPercent: 18,
                featuredPopular: true,
                mainImageUrl: IMG_BANQUET,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    code: 'H',
    slug: 'photography-videography',
    title: 'Photography & Event Cinema',
    subtitle: 'Candid photographers, 4K drone cinema, pre-wedding reels & instant album printing.',
    categoryLabel: 'Creative & Media',
    pageType: 'event_service',
    defaultInteractionMode: 'event_enquiry',
    icon: 'photo_camera',
    buttonLabel: 'Photo & Cinema',
    bannerImageUrl: IMG_ARCH,
    categories: [
      {
        name: 'Wedding Photo & Film Crews',
        description: 'Candid + traditional still + 4K gimbal cinema + drone crews.',
        subcategories: [
          {
            name: 'Full Wedding Media Suite',
            description: '4-member specialist crew with edited film & hardcover photobook.',
            items: [
              {
                title: '4K Candid, Traditional & Drone Cinema Package',
                shortDescription: '1 Candid + 1 Traditional Photographer, 2 Cinematographers, DJI Drone, 35-sheet Karizma Album & Same-Day Reel.',
                detailedDescription: 'Includes cloud photo gallery delivery within 10 days and color-graded wedding trailer.',
                basePrice: 65000,
                pricingType: 'per_day',
                unitLabel: 'per event day',
                qualityGrade: 'Cinema 4K Studio',
                gstPercent: 18,
                featuredPopular: true,
                mainImageUrl: IMG_ARCH,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    code: 'I',
    slug: 'entertainment-music',
    title: 'Entertainment, DJ & Live Artists',
    subtitle: 'Pro JBL line-array DJ console, Sufi/Ghazal bands, Dhol walas, anchors & kids magicians.',
    categoryLabel: 'Creative & Media',
    pageType: 'event_service',
    defaultInteractionMode: 'event_enquiry',
    icon: 'music_note',
    buttonLabel: 'DJ & Artists',
    bannerImageUrl: IMG_GALA,
    categories: [
      {
        name: 'DJ Console, Sound & Truss',
        description: 'Concert-grade sound rigs and programmable intelligent beam lighting.',
        subcategories: [
          {
            name: 'Sangeet & Baraat DJ Rigs',
            description: 'High-headroom line array + LED dance floor + DJ & Emcee.',
            items: [
              {
                title: 'Pro Sangeet Line-Array DJ & 20x20 LED Dance Floor',
                shortDescription: 'Dual 18-inch subwoofers, 8 Sharpy beams, smoke hazer, glass LED floor & pro Bollywood/Punjabi DJ.',
                detailedDescription: 'Includes wireless artist mics and generator power distribution box.',
                basePrice: 32000,
                pricingType: 'per_day',
                unitLabel: 'per evening (up to 5 hrs)',
                qualityGrade: 'Concert Spec',
                gstPercent: 18,
                mainImageUrl: IMG_GALA,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    code: 'J',
    slug: 'makeup-bridal-styling',
    title: 'Bridal Makeup, Mehendi & Styling',
    subtitle: 'HD & Airbrush Bridal MUA, Groom grooming, organic Rajasthani Mehendi artists & draping.',
    categoryLabel: 'Personal & Cultural',
    pageType: 'event_service',
    defaultInteractionMode: 'event_enquiry',
    icon: 'auto_awesome',
    buttonLabel: 'Makeup & Mehendi',
    bannerImageUrl: IMG_ARCH,
    categories: [
      {
        name: 'Bridal & Family MUA',
        description: 'International studio cosmetics for long-wear camera finish.',
        subcategories: [
          {
            name: 'Signature Bridal HD & Airbrush',
            description: 'Includes saree/lehenga draping, hairstyling & faux lashes.',
            items: [
              {
                title: 'Signature HD Bridal Makeup & Draping Suite',
                shortDescription: 'Full venue-visit HD bridal glam using MAC/Huda/NARS products, hair extensions & lehenga double-drape.',
                detailedDescription: 'Senior artist travels directly to bridal green room 3 hours prior to varmala.',
                basePrice: 22000,
                pricingType: 'fixed_price',
                unitLabel: 'per bridal sitting',
                qualityGrade: 'Celebrity Studio',
                gstPercent: 18,
                mainImageUrl: IMG_ARCH,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    code: 'K',
    slug: 'invitations-stationery',
    title: 'Invitations, E-Cards & Wedding Stationery',
    subtitle: 'WhatsApp 4K animated invite videos, luxury boxed wedding cards, luggage tags & welcome signage.',
    categoryLabel: 'Creative & Media',
    pageType: 'hybrid_showcase',
    defaultInteractionMode: 'both',
    icon: 'loyalty',
    buttonLabel: 'Invites & Cards',
    bannerImageUrl: IMG_TABLE_DECOR,
    categories: [
      {
        name: 'Digital & Boxed Invitations',
        description: 'Fast turnaround Save-the-Date animations & royal mithai card hampers.',
        subcategories: [
          {
            name: '4K Caricature & Royal E-Invites',
            description: 'Ready to share on WhatsApp with interactive map pin.',
            items: [
              {
                title: 'Custom 4K Royal Motion Wedding E-Invite + PDF Itinerary',
                shortDescription: '60-sec orchestral motion invite with custom couple monogram & 4-page printable WhatsApp schedule.',
                detailedDescription: 'Includes 2 revision rounds within 48 hours of detail submission.',
                basePrice: 4500,
                pricingType: 'fixed_price',
                unitLabel: 'per complete suite',
                qualityGrade: 'Boutique Design',
                gstPercent: 18,
                mainImageUrl: IMG_TABLE_DECOR,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    code: 'L',
    slug: 'hospitality-logistics',
    title: 'Guest Hospitality & Transport Logistics',
    subtitle: 'Airport/Railway Innova pickups, luxury Baraat vintage cars, hotel check-in desk & uniformed stewards.',
    categoryLabel: 'Infrastructure & Logistics',
    pageType: 'event_service',
    defaultInteractionMode: 'event_enquiry',
    icon: 'delivery_dining',
    buttonLabel: 'Hospitality & Fleet',
    bannerImageUrl: IMG_GALA,
    categories: [
      {
        name: 'Fleet & Vintage Groom Cars',
        description: 'Chauffeur-driven sedans, Innova Crysta & decorated baraat buggies.',
        subcategories: [
          {
            name: 'Guest Shuttle & Vintage Entry',
            description: 'Timed station pickups and ribbon-decorated baraat cars.',
            items: [
              {
                title: 'Innova Crysta VIP Guest Fleet + Hospitality Desk',
                shortDescription: '12-hour AC Innova Crysta fleet plus 2 uniformed welcome desk stewards managing room keys & kits.',
                detailedDescription: 'Covers Varanasi/Renukoot station & airport transfers with live driver coordination.',
                basePrice: 6800,
                pricingType: 'per_day',
                unitLabel: 'per vehicle day',
                qualityGrade: 'VIP Fleet',
                gstPercent: 5,
                mainImageUrl: IMG_GALA,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    code: 'M',
    slug: 'bakery-desserts-icecream',
    title: 'Artisan Gelato, Cakes & Live Dessert Bars',
    subtitle: 'One More Scoop signature live nitrogen/gelato carts, multi-tier wedding cakes & brownie fondue.',
    categoryLabel: 'Celebrations & Retail',
    pageType: 'hybrid_showcase',
    defaultInteractionMode: 'both',
    icon: 'icecream',
    buttonLabel: 'Gelato & Cakes',
    bannerImageUrl: IMG_GELATO_CART,
    categories: [
      {
        name: 'Live Event Gelato & Waffle Carts',
        description: 'Custom-branded carts with 6–12 artisanal flavors & waffle cones.',
        subcategories: [
          {
            name: 'Signature Wedding Gelato Cart',
            description: 'Belgian Dark Chocolate, Kesar Pista, Biscoff, Mango & Sugar-Free Vanilla.',
            items: [
              {
                title: 'One More Scoop Royal Live Gelato & Sundae Cart',
                shortDescription: '6 artisanal gelato tubs, freshly baked waffle cones, Nutella/Biscoff warm taps & 2 scoop artisans.',
                detailedDescription: 'Our signature crowd-favourite dessert theatre. Served for 4 hours with custom couple/brand cart fascia.',
                basePrice: 18500,
                compareAtPrice: 22000,
                pricingType: 'fixed_price',
                unitLabel: 'per event (200 scoops)',
                qualityGrade: 'One More Scoop Flagship',
                gstPercent: 5,
                featuredPopular: true,
                ctaLabel: 'Book Live Cart',
                mainImageUrl: IMG_GELATO_CART,
                addons: [
                  { title: 'Additional 100 Artisanal Scoops Refill', price: 6500, pricingType: 'fixed_price' },
                  { title: 'Hot Belgian Waffle & Fondue Add-On', price: 7500, pricingType: 'fixed_price' },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
  {
    code: 'N',
    slug: 'party-decor-retail-kits',
    title: 'Party Decor Kits & Balloon Supplies',
    subtitle: 'Ready DIY celebration boxes, helium balloons, cold pyro sticks, neon signs & cake toppers.',
    categoryLabel: 'Celebrations & Retail',
    pageType: 'retail_menu',
    defaultInteractionMode: 'direct_purchase',
    icon: 'flare',
    buttonLabel: 'Party Supplies',
    bannerImageUrl: IMG_PARTY_KIT,
    categories: [
      {
        name: 'DIY Decor Boxes & Props',
        description: 'Express pickup or home delivery party kits.',
        subcategories: [
          {
            name: 'Balloon Arch & Prop Kits',
            description: 'Curated color themes with electric pump & glue dots.',
            items: [
              {
                title: 'Rose Gold & Champagne Deluxe 85-Pc Balloon Arch Box',
                shortDescription: 'Metallic chrome & confetti balloons, foil curtains, Happy Birthday banner, arch strip & ribbons.',
                detailedDescription: 'Packaged cleanly for instant car trunk pickup or same-day delivery.',
                basePrice: 1299,
                compareAtPrice: 1699,
                pricingType: 'per_unit',
                unitLabel: 'per kit box',
                qualityGrade: 'Retail Studio Kit',
                gstPercent: 18,
                mainImageUrl: IMG_PARTY_KIT,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    code: 'O',
    slug: 'festive-return-gifting',
    title: 'Wedding Favours & Luxury Return Gifting',
    subtitle: 'Custom brass hampers, dry-fruit mithai boxes, corporate Diwali trunks & room welcome baskets.',
    categoryLabel: 'Celebrations & Retail',
    pageType: 'hybrid_showcase',
    defaultInteractionMode: 'both',
    icon: 'card_giftcard',
    buttonLabel: 'Gift Hampers',
    bannerImageUrl: IMG_TABLE_DECOR,
    categories: [
      {
        name: 'Shagun & Guest Welcome Hampers',
        description: 'Bulk customized boxes with ribbon branding & personalized cards.',
        subcategories: [
          {
            name: 'Dry-Fruit & Artisanal Trunks',
            description: 'Assorted roasted nuts, artisanal fudge & brass keepsakes.',
            items: [
              {
                title: 'Royal Velvet 4-Jar Dry Fruit & Artisanal Fudge Box',
                shortDescription: 'Premium velvet rigid box with 4 airtight glass jars (Almonds, Cashews, Pistachio, Artisanal Fudge).',
                detailedDescription: 'Custom gold-foil couple monogram sleeve included on orders of 50+ boxes.',
                basePrice: 1150,
                pricingType: 'per_unit',
                unitLabel: 'per box (min 25)',
                qualityGrade: 'VIP Gifting',
                minQty: 25,
                maxQty: 5000,
                gstPercent: 12,
                featuredPopular: true,
                mainImageUrl: IMG_TABLE_DECOR,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    code: 'P',
    slug: 'security-crowd-management',
    title: 'Event Security, Bouncers & Valet',
    subtitle: 'Uniformed VIP bouncers, female lady guards, entry QR scanners, fire safety & valet marshals.',
    categoryLabel: 'Infrastructure & Logistics',
    pageType: 'event_service',
    defaultInteractionMode: 'event_enquiry',
    icon: 'verified_user',
    buttonLabel: 'Security & Valet',
    bannerImageUrl: IMG_GALA,
    categories: [
      {
        name: 'VIP Protection & Entry Control',
        description: 'Trained personnel in black suits with walkie-talkie radios.',
        subcategories: [
          {
            name: 'Bouncers & Valet Teams',
            description: 'Gate discipline, celebrity escort & parking flow.',
            items: [
              {
                title: '4-Guard Black-Suit Event Security + Lady Marshal',
                shortDescription: '4 licensed male bouncers + 1 female security marshal with walkie radios for 8-hour shift.',
                detailedDescription: 'Manages VIP barricade, jewellery room watch, and parking traffic coordination.',
                basePrice: 11500,
                pricingType: 'per_day',
                unitLabel: 'per 8-hr team shift',
                qualityGrade: 'Licensed Security',
                gstPercent: 18,
                mainImageUrl: IMG_GALA,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    code: 'Q',
    slug: 'mehendi-haldi-ritual-themes',
    title: 'Mehendi, Haldi & Ritual Themes',
    subtitle: 'Marigold & brass urli haldi courtyards, Rajasthani umbrella lounges, bangle bars & dhol.',
    categoryLabel: 'Personal & Cultural',
    pageType: 'event_service',
    defaultInteractionMode: 'event_enquiry',
    icon: 'palette',
    buttonLabel: 'Haldi & Mehendi',
    bannerImageUrl: IMG_ARCH,
    categories: [
      {
        name: 'Yellow Marigold Haldi Courtyards',
        description: 'Urlis, brass gagar stacks, floral showers & bolster diwans.',
        subcategories: [
          {
            name: 'Signature Courtyard Setup',
            description: 'Complete seating, yellow drapes & flower shower baskets.',
            items: [
              {
                title: 'Genda Phool & Brass Urli Haldi Courtyard Theme',
                shortDescription: 'Marigold floral swing canopy, 2 large brass urlis, gadda bolster lounge & 20 rose-petal toss baskets.',
                detailedDescription: 'Photo-first daytime courtyard styling with protective floor matting.',
                basePrice: 28000,
                pricingType: 'fixed_price',
                unitLabel: 'per courtyard theme',
                qualityGrade: 'Artisan Rituals',
                gstPercent: 18,
                featuredPopular: true,
                mainImageUrl: IMG_ARCH,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    code: 'R',
    slug: 'utility-power-climate-control',
    title: 'Silent DG Power, Mist Coolers & Climate',
    subtitle: '62.5/125 kVA silent DG sets, outdoor mist fans, patio mushroom heaters & mobile VIP restrooms.',
    categoryLabel: 'Infrastructure & Logistics',
    pageType: 'event_service',
    defaultInteractionMode: 'event_enquiry',
    icon: 'bolt',
    buttonLabel: 'Power & Climate',
    bannerImageUrl: IMG_GALA,
    categories: [
      {
        name: 'Silent Generators & Cooling',
        description: 'Acoustic-enclosure CPCB silent power & tower AC units.',
        subcategories: [
          {
            name: 'Silent DG & Tower ACs',
            description: 'Includes armored cabling, changeover panel & operator.',
            items: [
              {
                title: '62.5 kVA Silent DG Generator + Full Event Cabling',
                shortDescription: 'Acoustic silent DG with 12-hr operator shift, distribution board & earthing (fuel billed on meter).',
                detailedDescription: 'Ensures uninterrupted power for lighting truss, catering warmers, and AC towers.',
                basePrice: 12500,
                pricingType: 'per_day',
                unitLabel: 'per 12-hr shift',
                qualityGrade: 'CPCB Certified',
                gstPercent: 18,
                mainImageUrl: IMG_GALA,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    code: 'S',
    slug: 'signage-printing-stage-media',
    title: 'Signage, Printing & Stage LED Media',
    subtitle: '3D acrylic monograms, welcome easels, table tent menus, photo-booth frames & stage LEDs.',
    categoryLabel: 'Creative & Media',
    pageType: 'event_service',
    defaultInteractionMode: 'both',
    icon: 'auto_awesome',
    buttonLabel: 'Signage & LED',
    bannerImageUrl: IMG_TABLE_DECOR,
    categories: [
      {
        name: 'Welcome Signage & LED Walls',
        description: 'Mirror acrylic welcome boards and high-res P3 indoor LEDs.',
        subcategories: [
          {
            name: 'Custom Monogram Easels',
            description: 'Gold mirror acrylic lettering with floral easel mount.',
            items: [
              {
                title: 'Gold Mirror Acrylic Welcome Sign + Wooden Easel',
                shortDescription: '3x4ft custom calligraphy welcome standee with fresh floral corner spray & warm spot focus.',
                detailedDescription: 'Custom-made for couple names, engagement hashtag, or corporate welcome.',
                basePrice: 4800,
                pricingType: 'per_unit',
                unitLabel: 'per standee set',
                qualityGrade: 'Boutique Print',
                gstPercent: 18,
                mainImageUrl: IMG_TABLE_DECOR,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    code: 'T',
    slug: 'catering-utilities-tableware',
    title: 'Catering Utilities & Luxury Tableware',
    subtitle: 'Brass chafing warmers, fine bone-china crockery, Chiavari chairs, spandex tables & linens.',
    categoryLabel: 'Catering & Hospitality',
    pageType: 'event_service',
    defaultInteractionMode: 'event_enquiry',
    icon: 'flatware',
    buttonLabel: 'Tableware & Crockery',
    bannerImageUrl: IMG_BANQUET,
    categories: [
      {
        name: 'Banquet Furniture & Crockery',
        description: 'Gold Chiavari chairs, round dining tables & stainless chafers.',
        subcategories: [
          {
            name: 'VIP Round Table & Chiavari Sets',
            description: 'Seated family dining sets for 8 guests per table.',
            items: [
              {
                title: 'Gold Chiavari Chairs & Dressed Round Dining Set (8 Pax)',
                shortDescription: '1 6ft round table with satin runner, 8 cushioned Gold Chiavari chairs & linen napkins.',
                detailedDescription: 'Sanitized, scratch-free banquet chairs with custom color ribbon tie-backs.',
                basePrice: 2400,
                pricingType: 'per_day',
                unitLabel: 'per table set (8 pax)',
                qualityGrade: 'Banquet Royal',
                gstPercent: 18,
                mainImageUrl: IMG_BANQUET,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    code: 'U',
    slug: 'combo-wedding-event-packages',
    title: 'Ready Combo Wedding & Event Packages',
    subtitle: 'Transparent all-in-one Silver, Gold & Maharaja bundles combining venue, decor, food & DJ.',
    categoryLabel: 'Weddings & Turnkey Events',
    pageType: 'event_service',
    defaultInteractionMode: 'event_enquiry',
    icon: 'workspace_premium',
    buttonLabel: 'Combo Packages',
    bannerImageUrl: IMG_FEAST,
    categories: [
      {
        name: 'All-Inclusive Celebration Combos',
        description: 'Locked bundled pricing for hassle-free family budgeting.',
        subcategories: [
          {
            name: '250-Guest & 500-Guest Bundles',
            description: 'Covers Stage + Mandap + Shahi Catering + DJ + Photography.',
            items: [
              {
                title: 'Maharaja Complete Wedding Combo (300 Guests)',
                shortDescription: 'Crystal Stage, Mandap, Entrance Tunnel, Royal Buffet (300 Pax), DJ Sound, Lighting & Live Gelato Cart.',
                detailedDescription: 'Saves ~14% compared to individual bookings with single-window planner accountability and milestone billing.',
                basePrice: 445000,
                compareAtPrice: 515000,
                pricingType: 'fixed_price',
                unitLabel: 'all-inclusive package',
                qualityGrade: 'A++ Flagship Bundle',
                gstPercent: 18,
                featuredPopular: true,
                ctaLabel: 'Request Combo Proposal',
                mainImageUrl: IMG_FEAST,
                variants: [
                  { label: '200 Guests Complete Bundle', priceDelta: -115000 },
                  { label: '300 Guests Complete Bundle', priceDelta: 0, isDefault: true },
                  { label: '500 Guests Royal Grand Bundle', priceDelta: 240000 },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
];

export function buildInitialSeedEntities(uid: string, nowIso: string): {
  pages: MasterCataloguePageDoc[];
  categories: CatalogueCategoryDoc[];
  subcategories: CatalogueSubcategoryDoc[];
  items: CatalogueItemDoc[];
} {
  const pages: MasterCataloguePageDoc[] = [];
  const categories: CatalogueCategoryDoc[] = [];
  const subcategories: CatalogueSubcategoryDoc[] = [];
  const items: CatalogueItemDoc[] = [];

  MASTER_DOMAIN_BLUEPRINTS_A_TO_U.forEach((bp, pageIdx) => {
    const pageId = `mpg_${bp.code.toLowerCase()}_${bp.slug.replace(/[^a-z0-9]/g, '_').slice(0, 32)}`;
    const showInTopNav = ['A', 'B', 'C', 'D', 'G', 'M', 'U'].includes(bp.code);

    pages.push({
      id: pageId,
      slug: bp.slug,
      pageCode: bp.code,
      title: bp.title,
      subtitle: bp.subtitle,
      categoryLabel: bp.categoryLabel,
      pageType: bp.pageType,
      defaultInteractionMode: bp.defaultInteractionMode,
      status: 'published',
      sortOrder: (pageIdx + 1) * 10,
      showInAdminSidebar: ['A', 'B', 'C', 'F', 'G', 'M', 'U'].includes(bp.code),
      showInStorefrontNav: showInTopNav,
      showInCatalogueHub: true,
      showBrandLogo: true,
      customHeaderNote: `${bp.code} • MASTER CATALOGUE`,
      icon: bp.icon,
      iconSizePx: 18,
      buttonLabel: bp.buttonLabel,
      buttonStyle: 'outline',
      buttonShape: 'pill',
      buttonBorderPx: 1.5,
      buttonBgColor: '#411902',
      buttonTextColor: '#411902',
      showIconOnButton: true,
      primaryColor: bp.primaryColor || '#411902',
      textColor: '#1D1B17',
      cardBgColor: '#FFFFFF',
      bgMode: 'pattern-tile',
      bgColor: '#FFF8F0',
      bgGradientEnd: '#F3E5D5',
      tilePattern: 'subtle-grid',
      tileOpacity: 6,
      showBanner: true,
      bannerImageUrl: UNIQUE_PAGE_FALLBACK_BY_CODE[bp.code] || bp.bannerImageUrl,
      bannerHeight: 'compact',
      bannerOverlayOpacity: 54,
      displayFont: 'Playfair Display',
      bodyFont: 'Plus Jakarta Sans',
      fontSizeScale: 'standard',
      createdByUid: uid,
      updatedByUid: uid,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    });

    bp.categories.forEach((catBp, catIdx) => {
      const catId = `mcat_${bp.code.toLowerCase()}_${catIdx + 1}`;
      const catSlug = `${bp.slug}-${catBp.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}`;
      categories.push({
        id: catId,
        pageId,
        name: catBp.name,
        slug: catSlug,
        description: catBp.description,
        icon: bp.icon,
        sortOrder: (catIdx + 1) * 10,
        active: true,
        createdByUid: uid,
        updatedByUid: uid,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      });

      catBp.subcategories.forEach((subBp, subIdx) => {
        const subId = `msub_${bp.code.toLowerCase()}_${catIdx + 1}_${subIdx + 1}`;
        const subSlug = `${catSlug}-${subBp.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}`;
        subcategories.push({
          id: subId,
          pageId,
          categoryId: catId,
          name: subBp.name,
          slug: subSlug,
          description: subBp.description,
          sortOrder: (subIdx + 1) * 10,
          active: true,
          createdByUid: uid,
          updatedByUid: uid,
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
        });

        const usedItemUrls = new Set<string>();
        subBp.items.forEach((itemBp, itemIdx) => {
          const itemId = `mitem_${bp.code.toLowerCase()}_${catIdx + 1}_${subIdx + 1}_${itemIdx + 1}`;
          const resolvedMainImg = resolveUniqueItemImageUrl(
            {
              id: itemId,
              skuCode: `OMS-${bp.code}-${String(catIdx + 1)}${String(subIdx + 1)}${String(itemIdx + 1)}`,
              mainImageUrl: itemBp.mainImageUrl,
              pageId,
              title: itemBp.title,
            },
            {
              id: pageId,
              slug: bp.slug,
              pageCode: bp.code,
              bannerImageUrl: UNIQUE_PAGE_FALLBACK_BY_CODE[bp.code] || bp.bannerImageUrl,
            },
            usedItemUrls
          );
          items.push({
            id: itemId,
            skuCode: `OMS-${bp.code}-${String(catIdx + 1)}${String(subIdx + 1)}${String(itemIdx + 1)}`,
            pageId,
            categoryId: catId,
            subcategoryId: subId,
            title: itemBp.title,
            shortDescription: itemBp.shortDescription,
            detailedDescription: itemBp.detailedDescription,
            mainImageUrl: resolvedMainImg,
            galleryImages: [resolvedMainImg],
            basePrice: itemBp.basePrice,
            ...(itemBp.compareAtPrice ? { compareAtPrice: itemBp.compareAtPrice } : {}),
            pricingType: itemBp.pricingType,
            unitLabel: itemBp.unitLabel,
            qualityGrade: itemBp.qualityGrade,
            interactionMode: 'inherit_page',
            minQty: itemBp.minQty ?? 1,
            maxQty: itemBp.maxQty ?? 100,
            gstConfig: {
              applicable: true,
              gstRatePercent: itemBp.gstPercent ?? 18,
              taxMode: 'exclusive',
            },
            variants: (itemBp.variants || []).map((v, vIdx) => ({
              id: `${itemId}_var_${vIdx + 1}`,
              label: v.label,
              priceDelta: v.priceDelta,
              pricingMode: 'delta',
              isDefault: Boolean(v.isDefault),
              active: true,
            })),
            addons: (itemBp.addons || []).map((a, aIdx) => ({
              id: `${itemId}_add_${aIdx + 1}`,
              title: a.title,
              price: a.price,
              pricingType: a.pricingType,
              maxQty: 10,
              active: true,
            })),
            customerVisibleInfo: itemBp.detailedDescription,
            ...(itemBp.specifications ? { specifications: itemBp.specifications } : {}),
            tags: [bp.code, bp.categoryLabel],
            availabilityStatus: 'available',
            featuredPopular: Boolean(itemBp.featuredPopular),
            sortOrder: (itemIdx + 1) * 10,
            status: 'published',
            ctaLabel: itemBp.ctaLabel || (bp.defaultInteractionMode === 'direct_purchase' ? 'Add to Cart' : 'Add to Event Plan'),
            defaultVendorIds: [],
            eligibleOutletIds: ['all'],
            createdByUid: uid,
            updatedByUid: uid,
            createdAtIso: nowIso,
            updatedAtIso: nowIso,
          });
        });
      });
    });
  });

  return { pages, categories, subcategories, items };
}

export function buildInitialMasterVendors(uid: string, nowIso: string): VendorProfileDoc[] {
  return [
    {
      id: 'vnd_sharma_florals',
      businessName: 'Sharma Royal Florals & Stage Craft',
      contactPerson: 'Rajeshwar Sharma',
      phone: '+91 98390 11220',
      city: 'Renukoot / Varanasi',
      serviceAreas: ['Renukoot', 'Shaktinagar', 'Robertsganj', 'Varanasi'],
      vendorCategory: 'Decoration & Florals',
      linkedCataloguePageIds: ['mpg_b_wedding_decoration', 'mpg_q_mehendi_haldi_ritual_themes'],
      linkedCatalogueItemIds: [],
      rateCardNotes: 'Fresh marigold + English rose truss work, full stage fabrication & overnight strike.',
      defaultRateInr: 45000,
      rating: 4.9,
      kycVerified: true,
      blockedDates: [],
      payoutSummaryNote: '50% advance 7 days before event, 50% upon stage handover.',
      active: true,
      createdByUid: uid,
      updatedByUid: uid,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    },
    {
      id: 'vnd_sonbhadra_hangers',
      businessName: 'Sonbhadra German Hangers & DG Power',
      contactPerson: 'Vikram Singh Chauhan',
      phone: '+91 94152 66441',
      city: 'Renukoot',
      serviceAreas: ['Renukoot', 'Anpara', 'Pipri', 'Singrauli'],
      vendorCategory: 'Tent, Pandal & Silent DG',
      linkedCataloguePageIds: ['mpg_f_tent_pandal_infrastructure', 'mpg_r_utility_power_climate_control'],
      linkedCatalogueItemIds: [],
      rateCardNotes: 'Owns 30,000 sq.ft aluminum clear-span hangers and 3 CPCB silent DG units.',
      defaultRateInr: 62000,
      rating: 4.8,
      kycVerified: true,
      blockedDates: [],
      payoutSummaryNote: '40% booking deposit, 60% pre-dispatch.',
      active: true,
      createdByUid: uid,
      updatedByUid: uid,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    },
    {
      id: 'vnd_kashi_cinema',
      businessName: 'Kashi Velvet Cinema & Drone Studio',
      contactPerson: 'Anirudh Mishra',
      phone: '+91 99180 44319',
      city: 'Varanasi / Renukoot',
      serviceAreas: ['Renukoot', 'Varanasi', 'Mirzapur', 'Prayagraj'],
      vendorCategory: 'Photography & Drone',
      linkedCataloguePageIds: ['mpg_h_photography_videography'],
      linkedCatalogueItemIds: [],
      rateCardNotes: 'Sony FX3 + Ronin RS4 gimbal rigs, Mavic 3 Pro drone, 48-hr teaser edits.',
      defaultRateInr: 55000,
      rating: 4.9,
      kycVerified: true,
      blockedDates: [],
      payoutSummaryNote: '30% retainer, 50% on function day, 20% on album delivery.',
      active: true,
      createdByUid: uid,
      updatedByUid: uid,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    },
  ];
}

export function buildInitialMasterVenues(uid: string, nowIso: string): VenueProfileDoc[] {
  return [
    {
      id: 'ven_hindalco_heritage_lawn',
      name: 'One More Scoop Partner Heritage Lawn & AC Banquet',
      venueType: 'Wedding Lawn',
      city: 'Renukoot',
      address: 'Main Station Road, Near Hindalco Colony Gate, Renukoot, Sonbhadra UP 231217',
      spaces: [
        {
          id: 'sp_grand_lawn',
          name: 'Royal Emerald Lawn',
          indoorOutdoor: 'Open Lawn',
          capacitySeating: 750,
          capacityFloating: 1400,
          areaSqFt: 32000,
          baseRentalInr: 85000,
        },
        {
          id: 'sp_pillarless_hall',
          name: 'Darbar Pillarless AC Hall',
          indoorOutdoor: 'Indoor AC',
          capacitySeating: 320,
          capacityFloating: 550,
          areaSqFt: 11500,
          baseRentalInr: 55000,
        },
      ],
      parkingCapacityCars: 180,
      roomsAvailableCount: 16,
      cateringPolicy: 'outside_allowed',
      decorPolicy: 'Approved panel and custom floral rigging permitted with zero wall-nailing.',
      photos: [IMG_BANQUET, IMG_GALA],
      contactManagerName: 'Prashant Tiwari',
      contactPhone: '+91 98399 21004',
      published: true,
      active: true,
      createdByUid: uid,
      updatedByUid: uid,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    },
    {
      id: 'ven_pipri_palace_resort',
      name: 'Pipri Lakefront Palace Resort & Courtyard',
      venueType: 'Resort',
      city: 'Pipri / Renukoot',
      address: 'Rihand Dam View Drive, Pipri, Sonbhadra UP 231221',
      spaces: [
        {
          id: 'sp_pool_deck',
          name: 'Rihand Sunset Poolside Deck',
          indoorOutdoor: 'Poolside / Terrace',
          capacitySeating: 200,
          capacityFloating: 350,
          areaSqFt: 9000,
          baseRentalInr: 48000,
        },
        {
          id: 'sp_courtyard',
          name: 'Amber Courtyard Lawn',
          indoorOutdoor: 'Open Lawn',
          capacitySeating: 500,
          capacityFloating: 900,
          areaSqFt: 24000,
          baseRentalInr: 72000,
        },
      ],
      parkingCapacityCars: 110,
      roomsAvailableCount: 28,
      cateringPolicy: 'panel_royalty',
      decorPolicy: 'Floating lotus candles & cold pyros allowed on poolside perimeter.',
      photos: [IMG_ARCH, IMG_FEAST],
      contactManagerName: 'Deepak Upadhyay',
      contactPhone: '+91 94501 77890',
      published: true,
      active: true,
      createdByUid: uid,
      updatedByUid: uid,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    },
  ];
}

export function buildInitialEquipmentAssets(uid: string, nowIso: string): EquipmentAssetDoc[] {
  return [
    {
      id: 'eq_gelato_carts',
      name: 'One More Scoop Signature Live Gelato Carts (Chilled -18°C)',
      category: 'Live Food Counters',
      totalUnitsOwned: 4,
      unitLabel: 'Carts',
      dailyRentalRateInr: 6500,
      linkedCatalogueItemId: 'mitem_m_1_1_1',
      notes: 'Self-contained glycol freezer carts with custom floral/monogram wrap fascia.',
      active: true,
      createdByUid: uid,
      updatedByUid: uid,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    },
    {
      id: 'eq_chiavari_gold',
      name: 'Gold Chiavari Banquet Chairs with Ivory Cushion',
      category: 'Furniture & Seating',
      totalUnitsOwned: 450,
      unitLabel: 'Chairs',
      dailyRentalRateInr: 140,
      linkedCatalogueItemId: 'mitem_t_1_1_1',
      notes: 'Stored in protective stacks of 10 in Renukoot warehouse.',
      active: true,
      createdByUid: uid,
      updatedByUid: uid,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    },
    {
      id: 'eq_mist_coolers',
      name: 'Commercial Outdoor Mist Air Coolers (High-Flow)',
      category: 'Power & Climate Control',
      totalUnitsOwned: 18,
      unitLabel: 'Cooler Units',
      dailyRentalRateInr: 950,
      notes: 'Low-noise pump with 60L integrated reservoir.',
      active: true,
      createdByUid: uid,
      updatedByUid: uid,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    },
  ];
}
