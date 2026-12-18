export type ModuleId =
  | 'overview'
  | 'orders'
  | 'products'
  | 'pos'
  | 'bulk-events'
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

export interface CateringOccasionRate {
  id: string;
  label: string;
  basePerPlate: number;
  desc: string;
  active: boolean;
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

export interface CateringPricingConfig {
  occasions: CateringOccasionRate[];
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
  venueType?: 'Home / Terrace' | 'Banquet Hall' | 'Lawn / Outdoor' | 'Office / Campus';
  menuMix: string[];
  selectedDishes?: string[];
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
  advancePaymentMode?: 'UPI Advance Lock' | 'Card / NetBanking' | 'Cash Token at Outlet';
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
  | 'landingHeroBadge'
  | 'landingFooter'
  | 'storeMapPin'
  | 'eventsPage'
  | 'adminSidebar'
  | 'adminLogin'
  | 'thermalBills'
  | 'pdfReports';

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
  storefrontServices?: StorefrontServiceConfig[];
  customPages?: CustomBuiltPage[];
  customIconLibrary?: CustomUploadedIcon[];
  theme: LandingThemeSettings;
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
  pdfDataUrl?: string; // data:application/pdf;base64,...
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
  inscriptionText: string;
  inscriptionStyle: 'Royal Script' | 'Classic Serif' | 'Modern Clean';
  referenceImageUrl?: string;
  referenceImageName?: string;
  dietaryPreference: string;
  eventDate: string;
  eventSlot: string;
  chefNotes: string;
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

