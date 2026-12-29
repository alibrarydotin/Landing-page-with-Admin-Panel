import {
  CateringPartnerBrand,
  EventOrganiserProfile,
  ExhibitionPresenter,
  ExhibitionRegistration,
  FoodExhibitionConfig,
  MasterChefProfile,
} from '../types/oms';

export const IMG_EXHIBITION_HERO =
  '/src/assets/images/exhibition_gala_hero_1797269100860.jpg';
export const IMG_CATERING_BANQUET =
  '/src/assets/images/catering_royal_banquet_1797269102431.jpg';
export const IMG_CHEF_VIKRAM =
  '/src/assets/images/master_chef_aarav_1797269102837.jpg';
export const IMG_CHEF_MEERA =
  '/src/assets/images/master_chef_meera_1797269102894.jpg';
export const IMG_ORGANISER_ROHAN =
  '/src/assets/images/event_organiser_rohan_1797269104893.jpg';

export const INITIAL_FOOD_EXHIBITION_CONFIG: FoodExhibitionConfig = {
  editionTitle: 'The Grand Artisanal Food Exhibition',
  subtitle:
    'An invitation-led culinary showcase where master chefs, regional catering houses, and passionate taste creators present signature creations side by side in Renukoot.',
  eventDate: '28 DEC, 2026',
  eventTiming: '05:00 PM – 10:30 PM',
  venueName: 'Hindalco Grand Lawn & Pavilion, Renukoot',
  entryPolicy: 'Free / Nisulk Entry with QR Pass · Prior Registration',
  heroImage: IMG_EXHIBITION_HERO,
  cateringHeroImage: IMG_CATERING_BANQUET,
  vipPassLimit: 250,
  allowExhibitorApplications: true,
  showPartnerBrands: true,
  showMasterChefs: true,
  showEventOrganisers: true,
  whatsNewHighlights:
    'Live nitrogen gelato theatre, 12+ tasting pavilions, bespoke wedding cake display, and celebrity chef demo every hour.',
  entryMode: 'free',
  ticketPriceInr: 199,
  paymentInstructions:
    'Pay at gate counter via UPI / Cash or transfer via UPI before arrival and keep your transaction reference handy.',
};

export const INITIAL_EXHIBITION_PRESENTERS: ExhibitionPresenter[] = [
  {
    id: 'pres-oms-truffle',
    pavilionNo: 'Pavilion 01',
    presenterName: 'One More Scoop Atelier',
    culinaryHouse: 'Flagship Host · Renukoot',
    signatureDish: '70% Belgian Dark Truffle Gelato & Warm Saffron Brioche',
    category: 'Artisanal Desserts',
    tastingSlot: '05:30 PM – 07:30 PM',
    tastingNotes:
      'Small-batch 18-hour churned couverture gelato paired with toasted pistachio praline and warm saffron butter brioche.',
    dietaryTag: '100% Pure Veg · Eggless',
    image: '/src/assets/images/product_dark_truffle_scoop_1797087065268.jpg',
    votes: 148,
    featured: true,
    approved: true,
  },
  {
    id: 'pres-shahi-fusion',
    pavilionNo: 'Pavilion 02',
    presenterName: 'Shahi Dastarkhwan Kitchens',
    culinaryHouse: 'Royal Banquet Partner · Varanasi & Sonbhadra',
    signatureDish: 'Saffron Malai Rabri Tartlets with Roasted Pistachio Dust',
    category: 'Royal Indian & Fusion',
    tastingSlot: '06:00 PM – 08:30 PM',
    tastingNotes:
      'Slow-reduced Banarasi malai folded into crisp cardamom pastry shells finished with Kashmiri kesar strands.',
    dietaryTag: '100% Pure Veg · Jain Option',
    image: '/src/assets/images/product_pistachio_mango_gelato_1797146815096.jpg',
    votes: 124,
    featured: true,
    approved: true,
  },
  {
    id: 'pres-trattoria-live',
    pavilionNo: 'Pavilion 03',
    presenterName: 'Chef Meera Live Pasta Atelier',
    culinaryHouse: 'Artisan Live Counter Collective',
    signatureDish: 'Truffle-Infused Creamy Alfredo & Roasted Garlic Arrabbiata Duo',
    category: 'Gourmet Live Counters',
    tastingSlot: '06:30 PM – 09:30 PM',
    tastingNotes:
      'Al-dente durum wheat pasta tossed live inside an aged vegetarian parmesan wheel with fresh basil oil.',
    dietaryTag: '100% Pure Veg · Fresh Live',
    image: '/src/assets/images/product_creamy_alfredo_pasta_1797092462818.jpg',
    votes: 112,
    featured: true,
    approved: true,
  },
  {
    id: 'pres-velvet-brew',
    pavilionNo: 'Pavilion 04',
    presenterName: 'Roast & Velvet Cold Brew Bar',
    culinaryHouse: 'Specialty Beverage Collaborator',
    signatureDish: 'Roasted Hazelnut Nitro Cold Coffee & Biscoff Cream Float',
    category: 'Specialty Brews & Mixology',
    tastingSlot: '05:15 PM – 09:45 PM',
    tastingNotes:
      'Chikmagalur single-estate Arabica cold-steeped for 16 hours, topped with caramelized Biscoff cold foam.',
    dietaryTag: '100% Pure Veg · Dairy / Oat',
    image: '/src/assets/images/product_mocha_biscoff_coffee_1797146812951.jpg',
    votes: 96,
    featured: false,
    approved: true,
  },
  {
    id: 'pres-waffle-hearth',
    pavilionNo: 'Pavilion 05',
    presenterName: 'Golden Waffle & Brownie Hearth',
    culinaryHouse: 'Independent Tasting Exhibitor',
    signatureDish: 'Triple-Belgian Walnut Brownie Waffle with Hot Espresso Fudge',
    category: 'Artisanal Desserts',
    tastingSlot: '07:00 PM – 10:00 PM',
    tastingNotes:
      'Cast-iron crisp Brussels waffles layered with warm fudgy eggless walnut brownie and Madagascar vanilla bean scoop.',
    dietaryTag: '100% Pure Veg · Eggless',
    image: '/src/assets/images/product_waffle_brownie_sundae_1797087067336.jpg',
    votes: 131,
    featured: false,
    approved: true,
  },
  {
    id: 'pres-berry-patisserie',
    pavilionNo: 'Pavilion 06',
    presenterName: 'Maison Berry & Ganache Studio',
    culinaryHouse: 'Celebration Cake Exhibitor',
    signatureDish: 'Wild Berry Mascarpone Entremet & Red Velvet Biscoff Crown',
    category: 'Artisanal Desserts',
    tastingSlot: '06:15 PM – 09:00 PM',
    tastingNotes:
      'Layered wedding-tasting petit gateaux crafted for luxury engagement tables and private anniversary dinners.',
    dietaryTag: '100% Pure Veg · Eggless',
    image: '/src/assets/images/product_berry_ganache_cake_1797087066044.jpg',
    votes: 89,
    featured: false,
    approved: true,
  },
];

export const INITIAL_CATERING_PARTNER_BRANDS: CateringPartnerBrand[] = [
  {
    id: 'partner-shahi-dastarkhwan',
    brandName: 'Shahi Dastarkhwan Royal Caterers',
    proprietorName: 'Rajeshwar Prasad Tiwari',
    partnershipTier: 'Co-Host Partner',
    city: 'Renukoot & Varanasi',
    specialty: 'Grand Shaadi Banquets, Royal Thali & 2,000+ Guest Reception Dining',
    yearsActive: 18,
    eventsServed: '420+ Weddings & Galas',
    monogram: 'SD',
    accentColor: '#411902',
    tagline: 'Heritage Indian banquet hospitality seamlessly paired with One More Scoop live dessert bars.',
    active: true,
  },
  {
    id: 'partner-maharaja-feasts',
    brandName: 'Maharaja Hospitality & Banquets',
    proprietorName: 'Siddharth Agarwal',
    partnershipTier: 'Royal Catering Partner',
    city: 'Singrauli & Sonbhadra',
    specialty: 'Corporate Summits, Destination Lawns & Pure-Veg Multi-Cuisine Counters',
    yearsActive: 14,
    eventsServed: '310+ Corporate & Wedding Events',
    monogram: 'MH',
    accentColor: '#7C2D12',
    tagline: 'Precision large-scale culinary logistics and white-glove banquet counter execution.',
    active: true,
  },
  {
    id: 'partner-aurum-decor',
    brandName: 'Aurum Pavilions & Luxury Decor',
    proprietorName: 'Niharika Deshmukh',
    partnershipTier: 'Luxury Decor & Hospitality',
    city: 'Renukoot & Mirzapur',
    specialty: 'Architectural Floral Arches, Candlelit Food Pavilions & Stage Styling',
    yearsActive: 9,
    eventsServed: '190+ Luxury Setups',
    monogram: 'AP',
    accentColor: '#8C5200',
    tagline: 'Transforming celebration lawns and food exhibitions into gallery-grade dining spaces.',
    active: true,
  },
  {
    id: 'partner-velvet-brews',
    brandName: 'Velvet Bean Artisanal Beverages',
    proprietorName: 'Kabir Srivastava',
    partnershipTier: 'Artisanal Beverage Ally',
    city: 'Prayagraj & Renukoot',
    specialty: 'Specialty Nitro Coffee Bars, Botanical Mocktails & Tea Sommelier Tables',
    yearsActive: 7,
    eventsServed: '165+ Private & Gala Bars',
    monogram: 'VB',
    accentColor: '#1D5B79',
    tagline: 'Craft cold-brews and zero-proof botanical pairings curated for modern celebrations.',
    active: true,
  },
];

export const INITIAL_MASTER_CHEFS: MasterChefProfile[] = [
  {
    id: 'chef-vikram-singh',
    name: 'Chef Vikram Singh',
    title: 'Executive Pastry & Gelato Master Chef',
    experienceYears: 16,
    specialty: 'Artisanal Italian Gelato, Couverture Chocolate & Wedding Tiered Patisserie',
    signatureCreation: 'Smoked Sea-Salt Belgian Truffle Gelato on Warm Hazelnut Dacquoise',
    demoSlot: '06:30 PM · Live Tempering & Artisanal Gelato Craft',
    honours: 'Honoured at North India Patisserie Guild · 500+ Signature Wedding Menus',
    bio: 'Trained in European eggless patisserie and slow-churned gelato craft, Chef Vikram leads One More Scoop’s flagship tasting bar and bespoke wedding dessert architecture.',
    photoUrl: IMG_CHEF_VIKRAM,
    availableForCatering: true,
    active: true,
  },
  {
    id: 'chef-meera-kapoor',
    name: 'Chef Meera Kapoor',
    title: 'Culinary Director · Gourmet Live Counters & Fusion',
    experienceYears: 12,
    specialty: 'Live Italian Pasta Bars, Saffron Fusion Desserts & Tasting Menus',
    signatureCreation: 'Saffron Pistachio Mille-Feuille & Parmesan-Wheel Truffle Alfredo',
    demoSlot: '07:45 PM · Modern Pure-Veg Plated Tasting Presentation',
    honours: 'Featured Culinary Curator · 300+ VIP Private Dinners & Exhibitions',
    bio: 'Blending classical European plating with bold Indian aromatics, Chef Meera curates multi-presenter tasting journeys and live gourmet stations for weddings and corporate galas.',
    photoUrl: IMG_CHEF_MEERA,
    availableForCatering: true,
    active: true,
  },
];

export const INITIAL_EVENT_ORGANISERS: EventOrganiserProfile[] = [
  {
    id: 'org-rohan-malhotra',
    name: 'Rohan Malhotra',
    agencyTitle: 'Chief Event Organiser & Luxury Hospitality Director',
    specialty: 'Grand Weddings, Reception Flow, VIP Food Exhibitions & 1,000+ Guest Ops',
    eventsManaged: 280,
    phone: '+91 8417990890',
    city: 'Renukoot · Sonbhadra · Varanasi',
    highlights:
      'End-to-end guest hospitality, zero-queue counter engineering, vendor orchestration, and minute-by-minute wedding ceremony scheduling.',
    photoUrl: IMG_ORGANISER_ROHAN,
    availabilityStatus: 'Exhibition Lead',
    active: true,
  },
  {
    id: 'org-ananya-sharma',
    name: 'Ananya Sharma',
    agencyTitle: 'Lead Celebration Planner & Experience Manager',
    specialty: 'Milestone Birthdays, Anniversaries, Corporate Offsites & Decor Choreography',
    eventsManaged: 165,
    phone: '+91 96166 66733',
    city: 'Renukoot · Singrauli · Obra',
    highlights:
      'Point-to-point family celebration management, live theme coordination, kids & VIP seating flow, and seamless dessert reveal timing.',
    photoUrl: '/src/assets/images/event_party_decor_kit_1797146816747.jpg',
    availabilityStatus: 'Available for Booking',
    active: true,
  },
];

export const INITIAL_EXHIBITION_REGISTRATIONS: ExhibitionRegistration[] = [
  {
    id: 'EXH-1021',
    kind: 'VIP Visitor Pass',
    fullName: 'Dr. Vivek Mishra',
    phone: '+91 98391 22410',
    email: 'vivek.mishra@hindalco.org',
    guestCount: 4,
    preferredSlot: '06:00 PM – 08:00 PM',
    notes: 'Family tasting pass + wedding catering consultation for February.',
    status: 'Confirmed',
    createdAt: '2026-12-12T16:20:00.000Z',
  },
  {
    id: 'EXH-1022',
    kind: 'Taste Presenter Application',
    fullName: 'Chef Devansh Verma',
    phone: '+91 94152 88109',
    brandOrHouse: 'Banaras Heritage Mithai Craft',
    dishToPresent: 'Warm Malaiyo & Rose-Gulkand Croissant Bites',
    guestCount: 2,
    preferredSlot: '07:00 PM – 09:00 PM',
    notes: 'Requesting Pavilion slot with live induction & display table.',
    status: 'Pending',
    createdAt: '2026-12-13T11:45:00.000Z',
  },
];
