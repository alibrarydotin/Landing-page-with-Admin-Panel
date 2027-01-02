export type ModuleId =
  | 'overview'
  | 'orders'
  | 'products'
  | 'pos'
  | 'bulk-events'
  | 'bhojan-menu'
  | 'food-exhibition'
  | 'top-picks-reviews'
  | 'customers'
  | 'inventory'
  | 'marketing'
  | 'reports'
  | 'branches'
  | 'planner-chat'
  | 'api-vault'
  | 'certifications'
  | 'settings'
  | 'cake-studio'
  | 'services'
  | 'page-builder'
  | 'custom-page'
  | 'vendors-venues'
  | 'quotations-payments'
  | 'media-library'
  | 'brochures'
  | 'company-profile'
  | 'attendance'
  | 'storefront-preview';

export type OrderChannel = 'Android App' | 'Website' | 'Walk-in POS';

export type OrderStatus =
  | 'Queued'
  | 'Preparing'
  | 'Ready'
  | 'Delivering'
  | 'Completed'
  | 'Cancelled';

export interface OrderEditEntry {
  atIso: string;
  by: string;
  summary: string;
  prevTotal: number;
  nextTotal: number;
}

export type FulfillmentMode = 'delivery' | 'pickup';

export type MenuCategory = string;

export type DietaryTag = string;

export interface OutletScheduledClosure {
  enabled: boolean;
  reason: string;
  customMessage?: string;
  closedFromIso: string; // YYYY-MM-DDTHH:mm
  reopenAtIso: string; // YYYY-MM-DDTHH:mm
}

export interface Outlet {
  id: string;
  code: string;
  name: string;
  address: string;
  manager: string;
  phone: string;
  hours: string;
  coordinates?: { lat: number; lng: number };
  mapsUrl?: string;
  landmark?: string;
  showOnMap?: boolean;
  onlineOrderingOpen: boolean;
  scheduledClosure?: OutletScheduledClosure;
  staffOnDuty: number;
  dailyTarget: number;
  baseSales: number;
  baseOrders: number;
  channelSplit: {
    app: number;
    web: number;
    pos: number;
  };
  avgPrepMins: number;
  weeklyRevenue: { day: string; revenue: number; orders: number }[];
}

export interface ServiceArea {
  id: string;
  name: string;
  active: boolean;
  deliveryEtaMins: number;
}

export interface OrderItem {
  menuItemId: string;
  name: string;
  qty: number;
  unitPrice: number;
  notes?: string;
  customCakeLockCode?: string;
  customCakeSpec?: LockedCakeDesign;
}

export interface Order {
  id: string;
  outletId: string;
  channel: OrderChannel;
  fulfillment: FulfillmentMode;
  customerName: string;
  customerPhone?: string;
  address?: string;
  itemsSummary: string;
  items: OrderItem[];
  promoCode?: string;
  pointsRedeemed?: number;
  loyaltyDiscount?: number;
  total: number;
  status: OrderStatus;
  createdAt: string;
  prepMinutesElapsed: number;
  paymentMethod: 'UPI' | 'Card' | 'Cash' | 'Online Paid';
  cancelledAtIso?: string;
  cancelledBy?: string;
  cancelReason?: string;
  lastEditedAtIso?: string;
  lastEditedBy?: string;
  reprintCount?: number;
  editHistory?: OrderEditEntry[];
  modifyWindowMinutes?: number;
  modifyDeadlineIso?: string;
  modifyLocked?: boolean;
  modifyLockedAtIso?: string;
  isMorningPreOrder?: boolean;
  preOrderOpenAtIso?: string;
  preOrderConfirmedAtIso?: string;
  preOrderConfirmedBy?: string;
}

export interface MenuItem {
  id: string;
  barcode?: string;
  name: string;
  category: MenuCategory;
  price: number;
  unitLabel: string;
  description: string;
  image?: string;
  artworkColor?: { from: string; to: string; accent: string; note: string };
  dietary: DietaryTag[];
  available: boolean;
  prepMins: number;
  popular: boolean;
  promoYoutubeUrl?: string;
  addons?: { name: string; price: number }[];
}

export interface MaterialSellerQuote {
  id: string;
  sellerName: string;
  sellerPhone?: string;
  pricePerUnit: number;
  rating: number; // 1.0 - 5.0
  lastUpdated: string; // YYYY-MM-DD
  notes?: string;
  isPreferred?: boolean;
}

export interface Ingredient {
  id: string;
  name: string;
  brandName?: string;
  imageUrl?: string;
  category: string;
  stockQty: number;
  outletStocks?: Record<string, number>;
  unit: string;
  reorderLevel: number;
  supplier: string;
  unitPriceInr?: number;
  sellerRating?: number;
  vendorQuotes?: MaterialSellerQuote[];
  lastRestocked: string;
  expiryDate: string; // YYYY-MM-DD
  batchCode?: string;
  storageTemp?: 'Frozen (-18°C)' | 'Chilled (4°C)' | 'Dry Pantry';
  usedIn: string[];
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
  locality: string;
  avatarUrl?: string;
  birthday?: string; // YYYY-MM-DD
  whatsappOptIn?: boolean;
  lastBirthdayWishYear?: number;
  tier: 'Gold Scoop' | 'Silver Cone' | 'Regular';
  points: number;
  visits: number;
  lifetimeSpend: number;
  favoriteItem: string;
  lastVisit: string;
  source?: 'Registered Account' | 'POS Walk-in' | 'Website Order';
  accountUid?: string;
}

export interface BirthdayWishConfig {
  enabled: boolean;
  autoSendTime: string;
  offerCode: string;
  offerText: string;
  quotes: string[];
}

export interface BirthdayWishLog {
  id: string;
  customerId: string;
  customerName: string;
  phone: string;
  quote: string;
  themeName: string;
  sentAt: string;
  mode: 'WhatsApp Auto' | 'WhatsApp Direct';
  deliveryFormat?: 'PNG + Text Shared' | 'Text Only';
}

export interface Campaign {
  id: string;
  title: string;
  channel: 'WhatsApp' | 'App Push' | 'Email & SMS';
  audience: string;
  offerCode: string;
  discountText: string;
  minSubtotal?: number;
  categoryScope?: string;
  status: 'Active' | 'Scheduled' | 'Paused';
  sentCount: number;
  redemptions: number;
  revenueGenerated: number;
  scheduledDate: string;
}

export interface BulkPackage {
  id: string;
  title: string;
  audience: string;
  savingsBadge: string;
  startingPrice: number;
  includes: string[];
  active: boolean;
}

export interface CateringOccasionInclusion {
  id: string;
  category: string;
  title: string;
  detail?: string;
}

export interface CateringRateBreakdownItem {
  label: string;
  amount: number;
  note?: string;
}

export interface CateringOccasionRate {
  id: string;
  label: string;
  basePerPlate: number;
  desc: string;
  active: boolean;
  badge?: string;
  imageUrl?: string;
  idealGuests?: string;
  minGuests?: number;
  serviceDuration?: string;
  setupLeadTime?: string;
  overview?: string;
  dietaryNote?: string;
  inclusions?: CateringOccasionInclusion[];
  sampleMenu?: string[];
  exclusions?: string[];
  rateBreakdown?: CateringRateBreakdownItem[];
  recommendedAddons?: string[];
}

export interface CateringTraditionConfig {
  id: CateringTradition;
  label: string;
  setupNote: string;
  tagline?: string;
  colorPalette?: string[];
  gateDecor?: string[];
  stageMandap?: string[];
  seatingAndFlow?: string[];
  dietaryProtocol?: string;
  active?: boolean;
}

export interface CateringCounterOption {
  id: string;
  name: string;
  price: number;
  note: string;
  active: boolean;
}

export interface CateringDecorAddonOption {
  id: string;
  name: string;
  price: number;
  active: boolean;
}

export interface CateringServingStyleOption {
  style: 'Live Counter Service' | 'Table Plated Dessert Bar' | 'Pre-Packed Luxury Boxes';
  perGuestDelta: number;
  note: string;
  active: boolean;
}

export interface CateringDiscountTier {
  id: string;
  minGuests: number;
  label: string;
  discountPct: number;
}

export type CateringTeamIcon = 'crown' | 'flame' | 'sparkles' | 'chef' | 'truck' | 'award';

export interface CateringTeam {
  id: string;
  name: string;
  captainName: string;
  strengthCount: number;
  maxGuestCapacity: number;
  specialty: string;
  icon: CateringTeamIcon;
  active: boolean;
}

export type CateringTradition =
  | 'Hindu Tradition'
  | 'Muslim Tradition'
  | 'Christian Tradition'
  | 'Sikh / Punjabi'
  | 'Secular / Contemporary'
  | 'Other Custom Tradition';

export type CateringInfraCategory =
  | 'entry-gate'
  | 'hall-carpet'
  | 'couple-stage'
  | 'lighting-fx'
  | 'climate-power'
  | 'hydration-media';

export interface CateringInfraOption {
  id: string;
  category: CateringInfraCategory;
  name: string;
  designStyle: string;
  price: number;
  unitLabel: string;
  materialSpec?: string;
  icon?: string;
  active: boolean;
}

export type CateringFoodMenuCategory =
  | 'welcome-drinks'
  | 'soups-broths'
  | 'raita-sides'
  | 'chaat-street'
  | 'veg-starters'
  | 'non-veg-starters'
  | 'breads'
  | 'rice-biryani'
  | 'dal-lentils'
  | 'north-veg-curries'
  | 'north-non-veg-curries'
  | 'south-indian'
  | 'east-northeast'
  | 'west-central'
  | 'indo-chinese'
  | 'live-global'
  | 'breakfast-brunch'
  | 'milk-chhena-sweets'
  | 'halwa-kheer'
  | 'dryfruit-regional'
  | 'south-festival-sweets'
  | 'international-desserts'
  | (string & {});

export interface CateringFoodCategoryMeta {
  id: CateringFoodMenuCategory;
  order: number;
  label: string;
  shortLabel: string;
  description?: string;
  defaultVeg: boolean;
  isCustom?: boolean;
}

export interface CateringFoodMenuItem {
  id: string;
  category: CateringFoodMenuCategory;
  name: string;
  desc?: string;
  extraPerGuest: number; // 0 = Included in base rate
  isVeg?: boolean; // undefined treated as true unless category is non-veg
  isJainFriendly?: boolean;
  isSignature?: boolean;
  active: boolean;
}

export interface CateringPricingConfig {
  occasions: CateringOccasionRate[];
  traditions?: CateringTraditionConfig[];
  foodMenu?: CateringFoodMenuItem[];
  customFoodCategories?: CateringFoodCategoryMeta[];
  liveCounters: CateringCounterOption[];
  decorAddons: CateringDecorAddonOption[];
  infraCatalog: CateringInfraOption[];
  servingStyles: CateringServingStyleOption[];
  discountTiers: CateringDiscountTier[];
  staffBatchSize: number;
  staffPerBatchRate: number;
  staffMinCharge: number;
  dryIceCharge: number;
  advancePercent: number;
  minQuoteFloor: number;
  discountAppliesToFixedAddons: boolean;
  includedDishesCount: number;
  extraDishPerGuestFee: number;
  autoPauseWhenTeamsFull: boolean;
  teamsFullPauseMessage: string;
  teamsFullResumeHint: string;
  bookingPolicyTitle: string;
  advanceLockNote: string;
  damageResponsibilityClause: string;
  requirePolicyAcceptance: boolean;
  serviceAreas?: string[];
  venueTypes?: string[];
  guestPresets?: number[];
  dietaryOptions?: string[];
  advancePaymentModes?: string[];
}

export interface BulkInquiry {
  id: string;
  contactName: string;
  contactPhone: string;
  customerEmail?: string;
  eventType: string;
  guestTier: string;
  eventDate: string;
  eventTime?: string;
  venue: string;
  venueType?: 'Home / Terrace' | 'Banquet Hall' | 'Lawn / Outdoor' | 'Office / Campus' | (string & {});
  menuMix: string[];
  selectedDishes?: string[];
  selectedFoodMenu?: string[];
  foodMenuExtraCost?: number;
  liveCounters?: string[];
  decorAddons?: string[];
  dietaryPrefs?: string[];
  servingStyle?: 'Live Counter Service' | 'Pre-Packed Luxury Boxes' | 'Table Plated Dessert Bar';
  cakeTier?: string;
  staffRequired?: boolean;
  dryIceBackup?: boolean;
  guestCountNumber?: number;
  cityArea?: string;
  selectedPartnerBrand?: string;
  selectedMasterChef?: string;
  selectedEventOrganiser?: string;
  partnerBrandFee?: number;
  masterChefFee?: number;
  eventOrganiserFee?: number;
  specialistsFeeCost?: number;
  assignedTeamId?: string;
  assignedTeamName?: string;
  assignedTeamStrength?: number;
  appliedPackageId?: string;
  appliedPackageTitle?: string;
  perGuestBaseRate?: number;
  effectivePerGuest?: number;
  plateSubtotal?: number;
  countersCost?: number;
  decorCost?: number;
  staffCost?: number;
  dryIceCost?: number;
  discountPct?: number;
  discountSavings?: number;
  advancePercent?: number;
  advanceAmount?: number;
  religionTradition?: CateringTradition;
  customTraditionNote?: string;
  selectedInfraIds?: string[];
  selectedInfraItems?: {
    id: string;
    category: CateringInfraCategory;
    name: string;
    designStyle: string;
    price: number;
  }[];
  infraCost?: number;
  advancePaymentMode?: 'UPI Advance Lock' | 'Card / NetBanking' | 'Cash Token at Outlet' | (string & {});
  policyAccepted?: boolean;
  policyAcceptedAtIso?: string;
  policyTitleSnapshot?: string;
  notes: string;
  estimatedQuote: number;
  status: 'New Inquiry' | 'Quoted' | 'Confirmed' | 'Completed';
  createdAt: string;
}

export type ExhibitionCategory =
  | 'Artisanal Desserts'
  | 'Royal Indian & Fusion'
  | 'Gourmet Live Counters'
  | 'Specialty Brews & Mixology';

export interface FoodExhibitionConfig {
  editionTitle: string;
  subtitle: string;
  eventDate: string;
  eventTiming: string;
  venueName: string;
  entryPolicy: string;
  heroImage: string;
  cateringHeroImage: string;
  vipPassLimit: number;
  allowExhibitorApplications: boolean;
  showPartnerBrands: boolean;
  showMasterChefs: boolean;
  showEventOrganisers: boolean;
  whatsNewHighlights?: string;
  entryMode?: 'free' | 'paid';
  ticketPriceInr?: number;
  paymentInstructions?: string;
}

export interface ExhibitionPresenter {
  id: string;
  pavilionNo: string;
  presenterName: string;
  culinaryHouse: string;
  signatureDish: string;
  category: ExhibitionCategory;
  tastingSlot: string;
  tastingNotes: string;
  dietaryTag: string;
  image: string;
  votes: number;
  featured: boolean;
  approved: boolean;
}

export interface CateringPartnerBrand {
  id: string;
  brandName: string;
  proprietorName: string;
  partnershipTier:
    | 'Co-Host Partner'
    | 'Royal Catering Partner'
    | 'Luxury Decor & Hospitality'
    | 'Artisanal Beverage Ally';
  city: string;
  specialty: string;
  yearsActive: number;
  eventsServed: string;
  logoUrl?: string;
  monogram: string;
  accentColor: string;
  tagline: string;
  bookingFee?: number; // 0 or undefined = Complimentary / Included
  feeNote?: string;
  active: boolean;
}

export interface MasterChefProfile {
  id: string;
  name: string;
  title: string;
  experienceYears: number;
  specialty: string;
  signatureCreation: string;
  demoSlot: string;
  honours: string;
  bio: string;
  photoUrl: string;
  availableForCatering: boolean;
  bookingFee?: number; // 0 or undefined = Complimentary / Included
  feeNote?: string;
  active: boolean;
}

export interface EventOrganiserProfile {
  id: string;
  name: string;
  agencyTitle: string;
  specialty: string;
  eventsManaged: number;
  phone: string;
  city: string;
  highlights: string;
  photoUrl: string;
  availabilityStatus: 'Available for Booking' | 'Limited Dates' | 'Exhibition Lead';
  bookingFee?: number; // 0 or undefined = Complimentary / Included
  feeNote?: string;
  active: boolean;
}

export interface ExhibitionRegistration {
  id: string;
  kind: 'VIP Visitor Pass' | 'Taste Presenter Application';
  fullName: string;
  phone: string;
  email?: string;
  brandOrHouse?: string;
  dishToPresent?: string;
  guestCount: number;
  preferredSlot?: string;
  notes?: string;
  status: 'Pending' | 'Confirmed' | 'Checked In';
  createdAt: string;
  confirmedAt?: string;
  userId?: string;
  linkedPassId?: string;
  qrDataUrl?: string;
}

export type ExhibitionEntryMode = 'free' | 'paid';
export type ExhibitionPassScanStatus = 'registered' | 'otp_requested' | 'verified';

export interface ExhibitionPassEntryLog {
  scannedAt: string;
  verifiedBy: string;
  outlet: string;
}

export interface ExhibitionPassDoc {
  passId: string;
  editionTitle: string;
  venueName: string;
  eventDate: string;
  eventTiming: string;
  userId?: string;
  uid?: string;
  registrationId?: string;
  status?: 'pending' | 'confirmed' | 'checked_in' | 'Pending' | 'Confirmed' | 'Checked In';
  confirmedAt?: string;
  qrDataUrl?: string;
  fullName: string;
  phone: string;
  phoneNormalized: string;
  email?: string;
  city: string;
  guestCount: number;
  visitorType: string;
  preferredSlot: string;
  entryMode: ExhibitionEntryMode;
  ticketPriceInr: number;
  paymentConfirmed: boolean;
  paymentReference?: string;
  notes?: string;
  scanStatus: ExhibitionPassScanStatus;
  activeOtp?: string | null;
  gateOtp?: string | null;
  otpGeneratedAtMs?: number;
  otpExpiresAt?: number | null;
  gateVerificationStatus?: 'requested' | 'verified' | 'expired' | 'cancelled';
  entries: ExhibitionPassEntryLog[];
  entryHistory?: Array<{ timestamp: string; verifiedBy: string }>;
  verifiedFlagActive: boolean;
  verifiedExpiresAt?: number;
  checkedInAt?: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface OrganizedEvent {
  id: string;
  title: string;
  subtitle: string;
  venue: string;
  guestCount: string;
  setupHighlights: string;
  image: string;
  videoUrl?: string;
  videoSlowMoRate?: number;
  videoMeta?: string;
  galleryImages?: string[];
  categoryTag: string;
  clientName?: string;
  clientFeedback?: string;
  rating?: number;
  published: boolean;
}

export type DecorCategory =
  | 'Balloon & Arch Setups'
  | 'Backdrops & Neon'
  | 'Cake Toppers & Candles'
  | 'Table Styling & Props'
  | 'Complete Theme Kits';

export interface CatalogVariantOption {
  label: string;
  priceDelta: number;
}

export interface EventDecorItem {
  id: string;
  name: string;
  category?: DecorCategory;
  occasion: string;
  mrp?: number;
  price: number;
  stockQty: number;
  unit: string;
  description: string;
  includesList?: string[];
  variants?: CatalogVariantOption[];
  image?: string;
  galleryImages?: string[];
  featured?: boolean;
  available: boolean;
}

export type GiftOccasion =
  | 'Birthday'
  | 'Student & Academic'
  | 'Anniversary'
  | 'Wedding & Engagement'
  | 'Baby Shower'
  | 'Housewarming'
  | 'Corporate & Return Gift';

export type GiftAgeGroup =
  | 'Kids (1-5 yrs)'
  | 'Junior (6-10 yrs)'
  | 'Tweens & Teens (11-17 yrs)'
  | 'Young Adults (18-25 yrs)'
  | 'Adults & Parents (26-50 yrs)'
  | 'Seniors (50+ yrs)'
  | 'All Ages';

export type GiftCategory =
  | 'Educational & STEM Kits'
  | 'Student Study & Stationery'
  | 'Art & Creative Kits'
  | 'Gourmet Choco & Gelato Hampers'
  | 'Personalized Keepsakes'
  | 'Return Gift Packs';

export interface GiftCatalogItem {
  id: string;
  name: string;
  category: GiftCategory;
  occasions: GiftOccasion[];
  ageGroups: GiftAgeGroup[];
  isEducationalSpecial?: boolean;
  isStudentRecommended?: boolean;
  mrp?: number;
  price: number;
  stockQty: number;
  unit: string;
  description: string;
  highlights?: string[];
  variants?: CatalogVariantOption[];
  image?: string;
  featured: boolean;
  available: boolean;
}

export interface LovedProductRank {
  rank: number;
  itemId: string;
  crownTitle: string;
  ordersThisMonth: number;
  reorderRate: string;
  rating: string;
  whyCustomersLoveIt: string;
  bestPairNote: string;
  popularityTag: string;
}

export interface LovedCombo {
  id: string;
  title: string;
  subtitle: string;
  itemIds: string[];
  comboTag: string;
  active: boolean;
}

export type ReviewTopic =
  | 'Ice Cream & Waffles'
  | 'Pasta & Cold Coffee'
  | 'Events & Bulk Orders'
  | 'Cakes & Gifting';

export interface CustomerReview {
  id: string;
  customerName: string;
  customerAvatarUrl?: string;
  locality: string;
  occasionOrOrder: string;
  topic: ReviewTopic;
  rating: 5 | 4 | 3 | 2 | 1;
  quote: string;
  visitDate: string;
  featured: boolean;
  approved: boolean;
  ownerReply?: string;
  source?: 'Storefront' | 'Admin' | 'Google';
}

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: string;
  outletName: string;
  active: boolean;
  avatarUrl?: string;
}

export type DisplayFontOption =
  | 'Playfair Display'
  | 'Fraunces'
  | 'Cormorant Garamond'
  | 'Bodoni Moda'
  | 'Outfit'
  | 'Bricolage Grotesque';

export type BodyFontOption =
  | 'Raleway'
  | 'Plus Jakarta Sans'
  | 'DM Sans'
  | 'Manrope'
  | 'Lora'
  | 'Source Serif 4';

export type HeroOverlayPreset =
  | 'chocolate-vignette'
  | 'berry-sunset'
  | 'midnight-cinema'
  | 'champagne-glow';

export type CardElevationEffect =
  | 'hairline'
  | 'soft-shadow'
  | 'frosted-glass'
  | 'layered-editorial';

export type CardHoverEffect =
  | 'gentle-lift'
  | 'zoom-tilt'
  | 'glow-border'
  | 'shine-sweep'
  | 'none';

export type ButtonStyleEffect =
  | 'solid'
  | 'gradient-luxe'
  | 'soft-pill-glow'
  | 'outline-editorial';

export type BackdropEffect = 'clean' | 'warm-aurora' | 'linen-grain' | 'mesh-silk';

export type HeroMotionEffect =
  | 'ken-burns'
  | 'silk-fade'
  | 'zoom-breathe'
  | 'parallax-pan';

export type HeaderStyleEffect = 'frosted' | 'solid' | 'floating' | 'brand-tint';

export type ScrollRevealEffect = 'fade-up' | 'blur-in' | 'instant';

export type EffectIntensity = 'subtle' | 'balanced' | 'rich';

export interface SavedThemePreset {
  id: string;
  name: string;
  createdAt: string;
  updatedAt?: string;
  isAutoSnapshot?: boolean;
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  surfaceColor: string;
  ctaColor?: string;
  displayFont: DisplayFontOption;
  bodyFont: BodyFontOption;
  iconStyle: 'outlined' | 'rounded' | 'filled';
  cornerStyle: 'sharp' | 'balanced' | 'pill';
  customRadiusPx?: number;
  cardElevation?: CardElevationEffect;
  cardHoverEffect?: CardHoverEffect;
  buttonStyle?: ButtonStyleEffect;
  backdropEffect?: BackdropEffect;
  heroMotionEffect?: HeroMotionEffect;
  headerStyle?: HeaderStyleEffect;
  scrollRevealEffect?: ScrollRevealEffect;
  effectIntensity?: EffectIntensity;
  heroOverlayPreset?: HeroOverlayPreset;
  heroOverlayOpacity?: number;
}

export interface HeroBannerSlide {
  id: string;
  imageUrl: string;
  title: string;
  subtitle?: string;
  badgeText?: string;
  metaInfo?: string;
  active: boolean;
  scheduleEnabled?: boolean;
  scheduleStart?: string; // YYYY-MM-DDTHH:mm
  scheduleEnd?: string; // YYYY-MM-DDTHH:mm
}

export type LogoSlotSource = 'admin' | 'circle';

export type LogoSlotKey =
  | 'landingHeader'
  | 'mobileSidebar'
  | 'landingHeroBadge'
  | 'landingFooter'
  | 'storeMapPin'
  | 'eventsPage'
  | 'adminSidebar'
  | 'adminLogin'
  | 'thermalBills'
  | 'pdfReports'
  | 'shareCards';

export interface LandingThemeSettings {
  presetName: string;
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  surfaceColor: string;
  ctaColor?: string;
  displayFont: DisplayFontOption;
  bodyFont: BodyFontOption;
  iconStyle: 'outlined' | 'rounded' | 'filled';
  cornerStyle: 'sharp' | 'balanced' | 'pill';
  customRadiusPx?: number;
  cardElevation?: CardElevationEffect;
  cardHoverEffect?: CardHoverEffect;
  buttonStyle?: ButtonStyleEffect;
  backdropEffect?: BackdropEffect;
  heroMotionEffect?: HeroMotionEffect;
  headerStyle?: HeaderStyleEffect;
  scrollRevealEffect?: ScrollRevealEffect;
  effectIntensity?: EffectIntensity;
  savedThemeHistory?: SavedThemePreset[];
  heroTagline: string;
  heroSubheadline: string;
  brandLogoUrl?: string;
  adminLogoUrl?: string;
  mapPinLogoUrl?: string;
  mobileSidebarLogoUrl?: string;
  adminLogoShape?: 'rounded' | 'circle' | 'square';
  adminBrandTitle?: string;
  adminBrandSubtitle?: string;
  adminShowLogo?: boolean;
  logoPlacements?: Partial<Record<LogoSlotKey, LogoSlotSource>>;
  applyToAdmin?: boolean;
  heroSlides?: HeroBannerSlide[];
  heroAutoplaySeconds?: number;
  heroOverlayPreset?: HeroOverlayPreset;
  heroOverlayOpacity?: number;
  footerBrandTitle?: string;
  footerTagline?: string;
  footerBadgeText?: string;
  footerBgStartColor?: string;
  footerBgEndColor?: string;
  footerAccentColor?: string;
  footerStoryHeading?: string;
  footerTopWhatsappLabel?: string;
  footerTopMapLabel?: string;
  footerServiceAreasText?: string;
  footerCopyrightRightText?: string;
  footerShowTopCtas?: boolean;
  footerShowFssaiBadge?: boolean;
  footerInstagramUrl?: string;
  footerFacebookUrl?: string;
  footerWhatsappNumber?: string;
  footerEmail?: string;
  footerShowSmallLogo?: boolean;
  footerShowMapSection?: boolean;
  googleMapEmbedUrl?: string;
}

export interface SeoKeyword {
  id: string;
  keyword: string;
  targetPage: string;
  currentRank: number;
  monthlySearches: number;
  status: 'Ranking Top 3' | 'Climbing' | 'Targeted';
}

export interface SocialChannel {
  id: string;
  platform: 'Instagram' | 'Facebook' | 'YouTube' | 'WhatsApp Channel' | 'Google Business';
  handle: string;
  url: string;
  followers: number;
  monthlyReach: number;
  connected: boolean;
}

export interface SocialPost {
  id: string;
  platform: string;
  title: string;
  caption: string;
  scheduledFor: string;
  status: 'Published' | 'Scheduled' | 'Draft';
  likes: number;
  clicks: number;
  image?: string;
}

export interface SeoSocialConfig {
  siteTitle: string;
  metaDescription: string;
  canonicalUrl: string;
  ogImage?: string;
  sitemapEnabled: boolean;
  indexingEnabled: boolean;
  localBusinessSchema: {
    businessName: string;
    city: string;
    phone: string;
    priceRange: string;
    openingHours: string;
  };
  keywords: SeoKeyword[];
  socialChannels: SocialChannel[];
  socialPosts: SocialPost[];
}

export type PrinterProfile = '80mm-tvs' | '58mm-compact' | 'a4-invoice';

export interface GoogleBucketConfig {
  enabled: boolean;
  bucketName: string;
  folder?: string;
}

export type NewOrderBellSound =
  | 'cafe-bell'
  | 'dual-chime'
  | 'counter-ping'
  | 'kitchen-ding';

export type StorefrontCraftPillarIcon =
  | 'sparkles'
  | 'coffee'
  | 'flame'
  | 'award'
  | 'heart'
  | 'leaf'
  | 'shield'
  | 'star';

export interface StorefrontReviewHighlight {
  label: string;
  snippet: string;
}

export interface StorefrontCraftPillar {
  icon: StorefrontCraftPillarIcon;
  title: string;
  text: string;
}

export interface AdvertisementVideoItem {
  id: string;
  title: string;
  badge?: string;
  description?: string;
  videoUrl: string;
  posterUrl?: string;
  ctaLabel?: string;
  ctaHref?: string;
  videoMeta?: string;
  published: boolean;
  createdAtIso: string;
}

export interface StoreSettings {
  gstRatePercent: number;
  kdsAlertMinutes: number;
  billModifyTimerMinutes?: number;
  posCashierName?: string;
  posCashierPhone?: string;
  newOrderBellSound?: NewOrderBellSound;
  newOrderBellVolume?: number;
  autoPrintPosReceipt: boolean;
  loyaltyPointsPer100: number;
  loyaltyRedeemPointsPerRupee?: number;
  loyaltyMinRedeemPoints?: number;
  loyaltyMaxBillRedeemPercent?: number;
  loyaltyWelcomeBonusPoints?: number;
  packagingFeeInr: number;
  heroHeadline: string;
  heroBannerActive: boolean;
  receiptFooter: string;
  gstin?: string;
  fssaiNo?: string;
  upiId?: string;
  upiPayeeName?: string;
  printerProfile?: PrinterProfile;
  defaultPrinterName?: string;
  kotPrinterName?: string;
  autoApproveCustomerReviews?: boolean;
  autoOccasionQuoteEnabled?: boolean;
  customOccasionQuote?: string;
  showOccasionQuoteOnBill?: boolean;
  showFeedbackQrOnBill?: boolean;
  feedbackQrUrl?: string;
  googleBucketConfig?: GoogleBucketConfig;
  defaultMediaProvider?: CloudStorageProviderId;
  storefrontServices?: StorefrontServiceConfig[];
  customPages?: CustomBuiltPage[];
  customIconLibrary?: CustomUploadedIcon[];
  retiredPageNotices?: RetiredPageNotice[];
  catalogueHubHero?: CatalogueHubHeroConfig;
  pickupSlots?: string[];
  reviewHighlights?: StorefrontReviewHighlight[];
  craftPillars?: StorefrontCraftPillar[];
  advertisementVideos?: AdvertisementVideoItem[];
  appBranding?: AppBrandingConfig;
  occasionalBanner?: OccasionalFestivalBannerConfig;
  cakeTierWeightRules?: CakeTierWeightRules;
  cakePricingConfig?: CakePricingConfig;
  theme: LandingThemeSettings;
}

export interface CakeTierWeightRules {
  minWeight2TierKg: number;
  minWeight3TierKg: number;
}

export interface CakeFlavorRate {
  id: string;
  name: string;
  ratePerKg: number;
  active?: boolean;
}

export interface CakePriceBreakdownLine {
  id: string;
  label: string;
  detail?: string;
  amount: number;
}

export interface CakePricingConfig {
  flavors: CakeFlavorRate[];
  tier2Fee: number;
  tier3Fee: number;
  customShapeFee: number;
  finishFees: Record<string, number>;
  dripFees: Record<string, number>;
  toppingUnitRates: Record<string, number>;
  crownTopperFees: Record<string, number>;
  namePlaqueFee: number;
  ediblePhotoFee: number;
}

export type OccasionalFestivalThemeId =
  | 'new-year'
  | 'janmashtami'
  | 'diwali'
  | 'holi'
  | 'eid'
  | 'christmas'
  | 'valentines'
  | 'independence-day';

export type OccasionalFestivalTargetRoute =
  | 'menu'
  | 'cake-studio'
  | 'catering'
  | 'food-exhibition';

export interface OccasionalFestivalBannerConfig {
  enabled: boolean;
  themeId: OccasionalFestivalThemeId;
  title: string;
  subtitle: string;
  promoCode?: string;
  ctaLabel?: string;
  targetRoute: OccasionalFestivalTargetRoute;
  /** Optional YYYY-MM-DD expiry date; banner hides automatically after this date */
  expiryDate?: string;
  updatedAtIso?: string;
}

export interface AppBrandingConfig {
  appName: string;
  appTagline: string;
  /** External HTTPS icon URL (never Base64) or default /icons/icon-512.png */
  appIconUrl: string;
  /** Dedicated custom iOS Squircle preview & primary icon source URL (HTTPS) */
  iosSquircleIconUrl?: string;
  /** Dedicated custom Android Circle preview & maskable icon source URL (HTTPS) */
  androidCircleIconUrl?: string;
  /** Optional custom generated icon URLs for exact PWA manifest slots */
  icon192Url?: string;
  icon512Url?: string;
  iconMaskable512Url?: string;
  appleTouchIconUrl?: string;
  showHomeDownloadBanner: boolean;
  updatedAtIso?: string;
}

export type CatalogueHeroEffect =
  | 'gold_shimmer'
  | 'silk_glow'
  | 'editorial_vignette'
  | 'minimal_velvet';

export type CatalogueHeroHeight = 'compact' | 'standard' | 'grand';

export interface CatalogueHubHeroConfig {
  eyebrow: string;
  headline: string;
  subtitle: string;
  searchPlaceholder: string;
  themePresetId: string;
  gradientStart: string;
  gradientMid: string;
  gradientEnd: string;
  accentColor: string;
  textColor: string;
  showBannerImage: boolean;
  bannerImageUrl: string;
  overlayOpacity: number;
  bannerHeight: CatalogueHeroHeight;
  effectStyle: CatalogueHeroEffect;
}

export type RecycleBinEntityType =
  | 'page'
  | 'category'
  | 'subcategory'
  | 'item'
  | 'image'
  | 'package'
  | 'decor'
  | 'gift';

export interface RetiredPageNotice {
  pageId: string;
  slug: string;
  title: string;
  buttonLabel: string;
  categoryLabel: string;
  pageCode?: string;
  icon: string;
  iconSizePx?: number;
  bannerImageUrl?: string;
  deletedAtIso: string;
  expiresAtIso: string;
  showInStorefrontNav: boolean;
  showInCatalogueHub: boolean;
}

export interface RecycleBinEntryDoc {
  id: string;
  entityType: RecycleBinEntityType;
  entityId: string;
  title: string;
  subtitle?: string;
  categoryLabel?: string;
  thumbnailUrl?: string;
  icon?: string;
  wasPublished?: boolean;
  deletedAtIso: string;
  deletedByName?: string;
  deletedByUid?: string;
  /** Only set for previously published pages: 48-hour sunset grace window */
  expiresAtIso?: string;
  /** Origin reference for restoring nested items or images */
  parentPageId?: string;
  parentPageTitle?: string;
  parentCategoryId?: string;
  parentSubcategoryId?: string;
  imageParentKind?: 'page_banner' | 'item_gallery' | 'item_main' | 'custom_icon';
  /** Full serializable snapshot for exact one-click restore */
  payload: Record<string, unknown>;
}

export type CustomIconGroup =
  | 'Desserts & Café'
  | 'Catering & Events'
  | 'Decor & Lighting'
  | 'Infra & Utilities'
  | 'Gifts & VIP'
  | 'Custom Uploaded';

export interface CustomUploadedIcon {
  id: string;
  label: string;
  group: CustomIconGroup;
  kind: 'image' | 'symbol';
  value: string;
  defaultSizePx: number;
  createdAtIso?: string;
}

export type CustomPageBgMode = 'solid' | 'gradient' | 'pattern-tile';

export type CustomPageTilePattern =
  | 'none'
  | 'subtle-grid'
  | 'diamond-tile'
  | 'marble-dots'
  | 'linen-weave'
  | 'floral-jaali';

export type CustomPageButtonStyle = 'solid' | 'gradient' | 'outline' | 'soft';

export interface CustomPageItem {
  id: string;
  title: string;
  category: string;
  imageUrl?: string;
  price: number;
  unitLabel: string;
  qualityGrade: string;
  description: string;
  ctaLabel: string;
  active: boolean;
}

export interface CustomBuiltPage {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  categoryLabel: string;
  icon: string;
  iconSizePx?: number;
  published: boolean;
  showInAdminSidebar: boolean;
  showInStorefrontNav: boolean;
  showBrandLogo: boolean;
  customHeaderNote?: string;
  buttonLabel: string;
  buttonStyle: CustomPageButtonStyle;
  buttonShape: 'pill' | 'rounded' | 'sharp';
  buttonBorderPx: 1 | 1.5 | 2;
  buttonBgColor: string;
  buttonTextColor: string;
  showIconOnButton: boolean;
  primaryColor: string;
  textColor: string;
  cardBgColor: string;
  bgMode: CustomPageBgMode;
  bgColor: string;
  bgGradientEnd: string;
  tilePattern: CustomPageTilePattern;
  tileOpacity: number;
  showBanner: boolean;
  bannerImageUrl?: string;
  additionalBannerUrls?: string[];
  bannerHeight: 'compact' | 'standard' | 'tall';
  bannerOverlayOpacity: number;
  displayFont: DisplayFontOption;
  bodyFont: BodyFontOption;
  fontSizeScale: 'compact' | 'standard' | 'large';
  categories: string[];
  items: CustomPageItem[];
  updatedAtIso: string;
}

export type StorefrontServiceStatus = 'active' | 'inactive' | 'coming-soon';

export type StorefrontServiceCategory =
  | 'Core Storefront'
  | 'Celebration & Events'
  | 'Upcoming Live Studio';

export type StorefrontServiceRouteKey =
  | 'menu'
  | 'cake-studio'
  | 'gifts-decor'
  | 'catering'
  | 'food-exhibition'
  | 'events'
  | 'offers'
  | 'custom';

export interface StorefrontServiceConfig {
  id: string;
  name: string;
  tagline: string;
  category: StorefrontServiceCategory;
  routeKey: StorefrontServiceRouteKey;
  status: StorefrontServiceStatus;
  suspendReason?: string;
  resumeAtIso?: string;
  resumeLabel?: string;
  youtubeUrl?: string;
  posterImageUrl?: string;
  preBookEnabled?: boolean;
  batchPriceInr?: number;
  preBookUnitLabel?: string;
  highlightNote?: string;
  isBuiltIn?: boolean;
  updatedAtIso?: string;
}

export type StorefrontSection =
  | 'home'
  | 'menu'
  | 'decor'
  | 'catering'
  | 'food-exhibition'
  | 'reviews'
  | 'certifications'
  | 'about'
  | 'account';

export type TrustCredentialCategory =
  | 'Food Licence'
  | 'Quality Certification'
  | 'Business Registration'
  | 'Award & Recognition';

export interface TrustCredential {
  id: string;
  title: string;
  category: TrustCredentialCategory;
  registrationNo: string;
  issuingAuthority: string;
  issueDate: string; // YYYY-MM-DD
  validUntil: string; // YYYY-MM-DD or 'Lifetime'
  description: string;
  verified: boolean;
  showOnLandingPage: boolean;
  featuredOnHome?: boolean;
  pdfDataUrl?: string; // Cloudinary HTTPS PDF URL (preferred) or legacy data:application/pdf;base64,...
  pdfFileName?: string;
  pdfSizeKb?: number;
  uploadedAt?: string;
}

export interface StorefrontCustomerAccount {
  id: string;
  name: string;
  phone: string;
  email: string;
  birthday: string;
  locality: string;
  avatarUrl?: string;
  createdAt: string;
}

export type CakeMaterialCategory = 'base' | 'filling' | 'frosting' | 'decor' | 'topper';

export interface CakeMaterialItem {
  id: string;
  category: CakeMaterialCategory;
  name: string;
  brandName: string;
  originNote: string;
  gradeLabel: string;
  purityTag: string;
  priceDelta: number;
  swatchColor: string;
  description: string;
  available: boolean;
}

export type CakeDesignStatus =
  | 'Locked by Guest'
  | 'Chef Approved'
  | 'In Baking'
  | 'Ready'
  | 'Pushed to Order';

export interface LockedCakeDesign {
  id: string;
  lockCode: string;
  title: string;
  occasion: string;
  weightKg: number;
  shape: 'Round' | 'Heart' | 'Square' | 'Hexagon';
  tiers: 1 | 2 | 3;
  baseMaterialId: string;
  fillingMaterialId: string;
  frostingMaterialId: string;
  decorMaterialIds: string[];
  topperMaterialId?: string;
  materialsSnapshot: CakeMaterialItem[];
  frostingColorHex: string;
  accentColorHex: string;
  topAccentColorHex?: string;
  bottomAccentColorHex?: string;
  dripPlacement?: 'None' | 'Top Tier Only' | 'Bottom Tier Only' | 'All Tiers';
  dripStyle?: 'Classic Glossy' | 'Thick Ganache' | 'Metallic Ribbon';
  topBorderStyle?:
    | 'None'
    | 'Pearls'
    | 'Swirl Rosettes'
    | 'Gold Leaf Flakes'
    | 'Fresh Berries'
    | 'Macaron Crown';
  bottomBorderStyle?:
    | 'None'
    | 'Pearl Beading'
    | 'Shell Border'
    | 'Ruffle Trim'
    | 'Ribbon Band';
  sideTexture?:
    | 'Smooth Velvet'
    | 'Horizontal Combs'
    | 'Rustic Palette'
    | 'Quilted Diamond'
    | 'Ombre Fade';
  surfaceFinish?: 'Matte Satin' | 'Pearl Lustre' | 'Edible Gold Dust';
  garnishScatter?: 'None' | 'Gold Sugar Pearls' | 'Edible Petals' | 'Confetti Mix';
  inscriptionText: string;
  inscriptionStyle: 'Royal Script' | 'Classic Serif' | 'Modern Clean';
  referenceImageUrl?: string;
  referenceImageName?: string;
  snapshotDataUrl?: string;
  aiPhotoUrl?: string;
  toppings3D?: Array<{
    id: string;
    label: string;
    tierIndex: number;
    sizePreset?: 'S' | 'M' | 'L';
    angle?: number;
    radiusFrac?: number;
    localPos?: [number, number, number];
    normal?: [number, number, number];
    isSideWall?: boolean;
  }>;
  pipingColorHex?: string;
  surfaceFinishPro?: string;
  topBorderPro?: string;
  bottomBorderPro?: string;
  sideWrapStyle?: string;
  crownTopperKind?: string;
  candleNumber?: number;
  ediblePhotoUrl?: string;
  ediblePhotoPlacement?: 'none' | 'top-circle' | 'top-rect' | 'front-plaque';
  dietaryPreference: string;
  eventDate: string;
  eventSlot: string;
  chefNotes: string;
  flavorId?: string;
  flavorName?: string;
  signatureSourceMenuItemId?: string;
  signatureBaseTitle?: string;
  signatureBasePrice?: number;
  signatureExtrasTotal?: number;
  priceBreakdown?: CakePriceBreakdownLine[];
  estimatedTotal: number;
  locked: boolean;
  lockedAtIso: string;
  status: CakeDesignStatus;
  source: 'Website' | 'Admin Studio';
  customerName?: string;
  customerPhone?: string;
  linkedOrderId?: string;
}

export interface CakeDesignExample {
  id: string;
  title: string;
  tagline: string;
  occasion: string;
  imageUrl: string;
  weightKg: number;
  tiers: 1 | 2 | 3;
  shape: 'Round' | 'Heart' | 'Square' | 'Hexagon';
  frostingColorHex: string;
  accentColorHex: string;
  recommendedBaseId?: string;
  recommendedFillingId?: string;
  recommendedFrostingId?: string;
  recommendedDecorIds?: string[];
  defaultInscription: string;
  chefBadge?: string;
  baseEstimateInr: number;
  featuredByAdmin: boolean;
  active: boolean;
}

// ============================================================================
// MASTER DYNAMIC CATALOGUE, MULTI-FUNCTION EVENTS, VENDORS, VENUES & QUOTES
// ============================================================================

export type MasterPageType =
  | 'retail_menu'
  | 'event_service'
  | 'hybrid_showcase'
  | 'venue_directory';

export type MasterInteractionMode = 'direct_purchase' | 'event_enquiry' | 'both';

export type MasterPublishStatus = 'draft' | 'published' | 'archived';

export type MasterPricingType =
  | 'fixed_price'
  | 'per_person'
  | 'per_plate'
  | 'per_hour'
  | 'per_day'
  | 'per_unit'
  | 'per_sqft'
  | 'starting_from'
  | 'custom_quotation';

export type MasterAvailabilityStatus =
  | 'available'
  | 'seasonal'
  | 'booked_out'
  | 'on_request';

export interface CatalogueItemVariant {
  id: string;
  label: string;
  priceDelta: number;
  pricingMode?: 'delta' | 'override';
  unitLabelOverride?: string;
  isDefault?: boolean;
  active: boolean;
}

export interface CatalogueItemAddon {
  id: string;
  title: string;
  price: number;
  pricingType: MasterPricingType;
  maxQty: number;
  active: boolean;
}

export interface CatalogueGstConfig {
  applicable: boolean;
  gstRatePercent: 0 | 5 | 12 | 18 | 28;
  taxMode: 'exclusive' | 'inclusive';
  hsnSacCode?: string;
}

export interface CatalogueSpecItem {
  label: string;
  value: string;
}

export interface MasterCataloguePageDoc {
  id: string;
  slug: string;
  pageCode: string;
  title: string;
  subtitle: string;
  categoryLabel: string;
  pageType: MasterPageType;
  defaultInteractionMode: MasterInteractionMode;
  status: MasterPublishStatus;
  sortOrder: number;
  showInAdminSidebar: boolean;
  showInStorefrontNav: boolean;
  showInCatalogueHub: boolean;
  showBrandLogo: boolean;
  customHeaderNote?: string;
  icon: string;
  iconSizePx: number;
  buttonLabel: string;
  buttonStyle: CustomPageButtonStyle;
  buttonShape: 'pill' | 'rounded' | 'sharp';
  buttonBorderPx: 1 | 1.5 | 2;
  buttonBgColor: string;
  buttonTextColor: string;
  showIconOnButton: boolean;
  primaryColor: string;
  textColor: string;
  cardBgColor: string;
  bgMode: CustomPageBgMode;
  bgColor: string;
  bgGradientEnd: string;
  tilePattern: CustomPageTilePattern;
  tileOpacity: number;
  showBanner: boolean;
  bannerImageUrl?: string;
  additionalBannerUrls?: string[];
  bannerHeight: 'compact' | 'standard' | 'tall';
  bannerOverlayOpacity: number;
  displayFont: DisplayFontOption;
  bodyFont: BodyFontOption;
  fontSizeScale: 'compact' | 'standard' | 'large';
  legacyCustomPageId?: string;
  createdByUid: string;
  updatedByUid: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface CatalogueCategoryDoc {
  id: string;
  pageId: string;
  name: string;
  slug: string;
  description?: string;
  icon?: string;
  sortOrder: number;
  active: boolean;
  createdByUid: string;
  updatedByUid: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface CatalogueSubcategoryDoc {
  id: string;
  pageId: string;
  categoryId: string;
  name: string;
  slug: string;
  description?: string;
  sortOrder: number;
  active: boolean;
  createdByUid: string;
  updatedByUid: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface CatalogueItemDoc {
  id: string;
  skuCode: string;
  pageId: string;
  categoryId: string;
  subcategoryId: string;
  title: string;
  shortDescription: string;
  detailedDescription: string;
  mainImageUrl: string;
  galleryImages: string[];
  videoPreviewUrl?: string;
  basePrice: number;
  compareAtPrice?: number;
  pricingType: MasterPricingType;
  unitLabel: string;
  qualityGrade: string;
  interactionMode: 'inherit_page' | MasterInteractionMode;
  minQty: number;
  maxQty: number;
  gstConfig: CatalogueGstConfig;
  variants: CatalogueItemVariant[];
  addons: CatalogueItemAddon[];
  customerVisibleInfo: string;
  specifications?: CatalogueSpecItem[];
  tags: string[];
  availabilityStatus: MasterAvailabilityStatus;
  featuredPopular: boolean;
  sortOrder: number;
  status: MasterPublishStatus;
  ctaLabel: string;
  defaultVendorIds: string[];
  eligibleOutletIds: string[];
  createdByUid: string;
  updatedByUid: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface CatalogueItemPrivateMetaDoc {
  itemId: string;
  internalAdminNotes: string;
  costPriceInr: number;
  preferredVendorId?: string;
  updatedByUid: string;
  updatedAtIso: string;
}

export interface EnquiryLineItem {
  catalogueItemId: string;
  pageId: string;
  pageTitleSnapshot: string;
  categoryNameSnapshot: string;
  subcategoryNameSnapshot: string;
  titleSnapshot: string;
  mainImageUrl?: string;
  selectedVariantId?: string;
  selectedVariantLabel?: string;
  selectedAddons: Array<{ id: string; title: string; price: number; qty: number }>;
  qty: number;
  unitPriceSnapshot: number;
  pricingTypeSnapshot: MasterPricingType;
  unitLabelSnapshot: string;
  functionPreference?: string;
  specialInstructions?: string;
}

export type CustomerEnquiryStatus =
  | 'New'
  | 'Contacted'
  | 'Converted to Project'
  | 'Quoted'
  | 'Closed';

export interface CustomerEnquiryDoc {
  id: string;
  enquiryCode: string;
  source: 'storefront_basket' | 'quick_page_cta' | 'catering_wizard' | 'admin_walkin';
  customerUid: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  eventTitle: string;
  eventType: string;
  eventStartDate: string;
  eventEndDate?: string;
  venueText: string;
  venueId?: string;
  cityArea?: string;
  estimatedGuestCount: number;
  budgetRange?: string;
  items: EnquiryLineItem[];
  estimatedTotalInr: number;
  notes: string;
  status: CustomerEnquiryStatus;
  linkedEventProjectId?: string;
  linkedQuoteId?: string;
  assignedCoordinatorUid?: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export type EventProjectStatus =
  | 'Enquiry'
  | 'Planning'
  | 'Quoted'
  | 'Confirmed'
  | 'In Execution'
  | 'Completed'
  | 'Cancelled';

export interface EventProjectDoc {
  id: string;
  projectCode: string;
  title: string;
  eventType: string;
  clientUid: string;
  clientName: string;
  clientPhone: string;
  clientEmail?: string;
  startDate: string;
  endDate: string;
  primaryVenueId?: string;
  primaryVenueName: string;
  cityArea?: string;
  totalEstimatedGuests: number;
  targetBudgetInr: number;
  coordinatorUid: string;
  coordinatorName: string;
  status: EventProjectStatus;
  linkedEnquiryId?: string;
  activeQuoteId?: string;
  notes?: string;
  createdByUid: string;
  updatedByUid: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export type EventFunctionStatus =
  | 'Planned'
  | 'Confirmed'
  | 'In Progress'
  | 'Completed'
  | 'Cancelled';

export interface EventFunctionDoc {
  id: string;
  projectId: string;
  functionName: string;
  date: string;
  startTime: string;
  endTime: string;
  venueId?: string;
  venueHallName: string;
  guestCount: number;
  themeOrTradition: string;
  sortOrder: number;
  status: EventFunctionStatus;
  notes?: string;
  createdByUid: string;
  updatedByUid: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export type ServiceSelectionStatus =
  | 'Shortlisted'
  | 'Vendor Assigned'
  | 'Confirmed'
  | 'On-Site'
  | 'Completed';

export interface FunctionServiceSelectionDoc {
  id: string;
  projectId: string;
  functionId: string;
  cataloguePageId: string;
  catalogueCategoryId: string;
  catalogueItemId: string;
  titleSnapshot: string;
  pricingTypeSnapshot: MasterPricingType;
  unitLabelSnapshot: string;
  variantLabel?: string;
  addonsSummary?: string;
  qty: number;
  unitRateInr: number;
  gstRatePercent: number;
  lineTotalInr: number;
  assignedVendorId?: string;
  assignedVendorName?: string;
  vendorCostInr?: number;
  status: ServiceSelectionStatus;
  notes?: string;
  createdByUid: string;
  updatedByUid: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface EventChecklistTaskDoc {
  id: string;
  projectId: string;
  functionId?: string;
  title: string;
  dueDate: string;
  assigneeName: string;
  priority: 'High' | 'Medium' | 'Low';
  completed: boolean;
  notes?: string;
  createdByUid: string;
  updatedByUid: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface EventGuestDoc {
  id: string;
  projectId: string;
  guestName: string;
  phone?: string;
  side: 'Bride' | 'Groom' | 'VIP' | 'Corporate' | 'Host Family';
  rsvpStatus: 'Invited' | 'Confirmed' | 'Declined';
  paxCount: number;
  hotelRoomNo?: string;
  pickupDetails?: string;
  dietaryPreference?: string;
  createdByUid: string;
  updatedByUid: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface VendorProfileDoc {
  id: string;
  businessName: string;
  contactPerson: string;
  phone: string;
  email?: string;
  city: string;
  serviceAreas: string[];
  vendorCategory: string;
  linkedCataloguePageIds: string[];
  linkedCatalogueItemIds: string[];
  rateCardNotes: string;
  defaultRateInr: number;
  rating: number;
  gstin?: string;
  kycVerified: boolean;
  blockedDates: string[];
  payoutSummaryNote?: string;
  active: boolean;
  createdByUid: string;
  updatedByUid: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface VenueSpaceItem {
  id: string;
  name: string;
  indoorOutdoor: 'Indoor AC' | 'Open Lawn' | 'Semi-Covered' | 'Poolside / Terrace';
  capacitySeating: number;
  capacityFloating: number;
  areaSqFt: number;
  baseRentalInr: number;
  roomsAvailableCount?: number;
  parkingCapacityCars?: number;
  cateringPolicy?: 'in_house_only' | 'outside_allowed' | 'panel_royalty';
  description?: string;
  photos?: string[];
}

export interface VenueBookedRange {
  id: string;
  spaceId?: string;
  fromDate: string;
  toDate: string;
  status: 'booked' | 'hold' | 'maintenance';
  note?: string;
}

export interface VenueProfileDoc {
  id: string;
  name: string;
  venueType: 'Banquet Hall' | 'Wedding Lawn' | 'Resort' | 'Hotel' | 'Farmhouse' | 'Community Hall';
  city: string;
  address: string;
  googleMapsUrl?: string;
  spaces: VenueSpaceItem[];
  bookedRanges?: VenueBookedRange[];
  parkingCapacityCars: number;
  roomsAvailableCount: number;
  cateringPolicy: 'in_house_only' | 'outside_allowed' | 'panel_royalty';
  decorPolicy: string;
  photos: string[];
  floorplanUrl?: string;
  contactManagerName: string;
  contactPhone: string;
  published: boolean;
  active: boolean;
  createdByUid: string;
  updatedByUid: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface EquipmentAssetDoc {
  id: string;
  name: string;
  category: string;
  totalUnitsOwned: number;
  unitLabel: string;
  dailyRentalRateInr: number;
  linkedCatalogueItemId?: string;
  photos?: string[];
  youtubeUrl?: string;
  howItWorks?: string;
  showOnStorefront?: boolean;
  notes?: string;
  active: boolean;
  createdByUid: string;
  updatedByUid: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface QuotationLineItem {
  id: string;
  functionId: string;
  functionName: string;
  catalogueItemId?: string;
  title: string;
  description?: string;
  pricingType: MasterPricingType;
  unitLabel: string;
  qty: number;
  unitRateInr: number;
  gstRatePercent: number;
  taxMode: 'exclusive' | 'inclusive';
  isOptional: boolean;
  optionalSelectedByClient?: boolean;
  lineSubtotalInr: number;
  lineTaxInr: number;
  lineTotalInr: number;
}

export interface QuotationMilestone {
  id: string;
  label: string;
  percent: number;
  amountInr: number;
  dueWhen: string;
}

export type QuotationStatus =
  | 'Draft'
  | 'Sent to Client'
  | 'Revision Requested'
  | 'Approved by Client'
  | 'Expired'
  | 'Cancelled';

export interface QuotationDoc {
  id: string;
  quoteNumber: string;
  version: number;
  projectId: string;
  enquiryId?: string;
  clientUid: string;
  clientName: string;
  clientPhone: string;
  clientEmail?: string;
  eventTitle: string;
  eventDateRange: string;
  venueName: string;
  gstSupplyType: 'intra_state' | 'inter_state';
  items: QuotationLineItem[];
  additionalCharges: Array<{ id: string; label: string; amountInr: number }>;
  discountType: 'flat' | 'percent';
  discountValue: number;
  discountReason?: string;
  subtotalInr: number;
  discountAmountInr: number;
  additionalChargesTotalInr: number;
  taxableValueInr: number;
  cgstInr: number;
  sgstInr: number;
  igstInr: number;
  grandTotalInr: number;
  optionalItemsTotalInr: number;
  milestones: QuotationMilestone[];
  termsAndConditions: string;
  validUntilDate: string;
  status: QuotationStatus;
  clientApprovalStatus: 'Pending' | 'Approved' | 'Changes Requested';
  clientApprovalNote?: string;
  clientRespondedAtIso?: string;
  createdByUid: string;
  updatedByUid: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface PaymentLedgerEntryDoc {
  id: string;
  receiptCode: string;
  direction: 'client_receipt' | 'vendor_payout';
  projectId: string;
  projectTitle: string;
  quoteId?: string;
  vendorId?: string;
  vendorName?: string;
  clientUid: string;
  partyName: string;
  amountInr: number;
  paymentMode: 'UPI' | 'Bank Transfer' | 'Cash' | 'Card' | 'Cheque';
  referenceNo?: string;
  paymentDate: string;
  milestoneLabel?: string;
  status: 'Verified' | 'Pending Clearance' | 'Reversed';
  notes?: string;
  recordedByUid: string;
  recordedByName: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export type CloudStorageProviderId =
  | 'cloudinary'
  | 'cloudflare-r2'
  | 'imagekit'
  | 'google-bucket';

export type CloudMediaFileKind = 'image' | 'video' | 'document';

export interface CloudMediaRecord {
  id: string;
  fileName: string;
  publicUrl: string;
  provider: CloudStorageProviderId;
  providerFileId: string;
  resourceType?: 'image' | 'video' | 'raw';
  mimeType: string;
  fileKind: CloudMediaFileKind;
  category: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  altText?: string;
  tags?: string[];
  verified: boolean;
  uploadedByUid: string;
  uploadedByEmail: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface MediaUploadLogEntry {
  id: string;
  action: 'upload' | 'replace' | 'delete' | 'error';
  provider: CloudStorageProviderId;
  fileName: string;
  publicUrl?: string;
  status: 'success' | 'failed';
  errorMessage?: string;
  uploadedByUid: string;
  uploadedByEmail: string;
  createdAtIso: string;
}


