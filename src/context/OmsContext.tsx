import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteField,
  doc,
  getDocFromServer,
  limit,
  orderBy,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import {
  deleteDoc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
  updateDoc,
} from '../utils/trackedFirestore';
import { useAuth } from './AuthContext';
import { db, handleFirestoreError, isQuotaExceededError, OperationType } from '../firebase';
import { moveToRecycleBin } from '../services/recycleBinService';
import {
  ALL_WORKSPACE_MODULE_KEYS,
  fingerprintPayload,
  hydrateMediaAssetsFromCloud,
  offloadMediaAssetsForCloud,
  pruneLocalMediaCache,
  sanitizeForFirestore,
  STAFF_WRITABLE_MODULE_KEYS,
  type WorkspaceModuleKey,
} from '../utils/cloudSync';
import {
  countInlineMediaDataUrls,
  migrateObjectMediaToGoogleBucket,
  setRuntimeGoogleBucketConfig,
} from '../utils/googleBucketStorage';
import {
  buildBranchOrderId,
  computeTotalOutletStock,
  isIngredientLowForScope,
  normalizeAssignedOutletId,
  resolveOutletStocks,
  toFirestoreOrderDocId,
} from '../utils/branchInventory';
import {
  formatIndianPhoneDisplay,
  normalizeLegacyOrderTimestamp,
  normalizePhoneKey,
  phonesMatch,
} from '../utils/occasionCalendar';
import {
  DEFAULT_BILL_MODIFY_MINUTES,
  getBillModifyFloorMinutes,
  getEffectiveNowMs,
  getOrderLockState,
  hydrateOrderLockMetadata,
  lockBillModifyFloorMinutes,
  saveOrderLockSnapshot,
} from '../utils/orderLockTimer';
import { normalizeSocialUrl } from '../utils/socialLinks';
import {
  calculateEarnedPoints,
  resolveLoyaltyRules,
  resolveScoopTier,
} from '../utils/loyaltyRules';
import {
  DEFAULT_CATERING_PRICING_CONFIG,
  resolveCateringPricingConfig,
} from '../utils/cateringPricing';
import {
  DEFAULT_CATERING_TEAMS,
  pickBestTeamForBooking,
  resolveCateringTeams,
} from '../utils/cateringCapacity';
import { resolveCustomPages } from '../utils/customPages';
import {
  ALL_MODULE_IDS,
  FLAGSHIP_GOOGLE_MAPS_URL,
  INITIAL_BIRTHDAY_CONFIG,
  INITIAL_BIRTHDAY_LOGS,
  INITIAL_DECOR_ITEMS,
  INITIAL_DIETARY_TAGS,
  INITIAL_GIFT_ITEMS,
  INITIAL_HERO_SLIDES,
  INITIAL_MENU_CATEGORIES,
  INITIAL_ROLE_PERMISSIONS,
  INITIAL_SEO_SOCIAL,
  INITIAL_THEME,
  INITIAL_TRUST_CREDENTIALS,
  LEGACY_FLAGSHIP_GOOGLE_MAPS_URL,
} from '../data/extendedSeedData';
import {
  INITIAL_BULK_INQUIRIES,
  INITIAL_BULK_PACKAGES,
  INITIAL_CAMPAIGNS,
  INITIAL_CUSTOMERS,
  INITIAL_INGREDIENTS,
  INITIAL_LOVED_COMBOS,
  INITIAL_MENU_ITEMS,
  INITIAL_MOST_LOVED,
  INITIAL_ORDERS,
  INITIAL_ORGANIZED_EVENTS,
  INITIAL_OUTLETS,
  INITIAL_REVIEWS,
  INITIAL_SERVICE_AREAS,
  INITIAL_SETTINGS,
  INITIAL_STAFF,
} from '../data/seedData';
import {
  INITIAL_CATERING_PARTNER_BRANDS,
  INITIAL_EVENT_ORGANISERS,
  INITIAL_EXHIBITION_PRESENTERS,
  INITIAL_EXHIBITION_REGISTRATIONS,
  INITIAL_FOOD_EXHIBITION_CONFIG,
  INITIAL_MASTER_CHEFS,
} from '../data/foodExhibitionSeed';
import { syncExhibitionPassConfirmationToCloud } from '../services/exhibitionPassService';
import {
  INITIAL_CAKE_EXAMPLES,
  INITIAL_CAKE_MATERIALS,
  INITIAL_LOCKED_CAKE_DESIGNS,
} from '../data/cakeStudioSeed';
import {
  BirthdayWishConfig,
  BirthdayWishLog,
  BulkInquiry,
  BulkPackage,
  CakeDesignExample,
  CakeDesignStatus,
  CakeMaterialItem,
  Campaign,
  CateringPartnerBrand,
  CateringPricingConfig,
  CateringTeam,
  Customer,
  CustomerReview,
  DecorCategory,
  EventDecorItem,
  EventOrganiserProfile,
  ExhibitionPresenter,
  ExhibitionRegistration,
  FoodExhibitionConfig,
  FulfillmentMode,
  GiftCatalogItem,
  Ingredient,
  LockedCakeDesign,
  LovedCombo,
  LovedProductRank,
  MasterChefProfile,
  MenuItem,
  ModuleId,
  Order,
  OrderChannel,
  OrderEditEntry,
  OrderItem,
  OrderStatus,
  OrganizedEvent,
  Outlet,
  SeoSocialConfig,
  ServiceArea,
  StaffMember,
  StorefrontCustomerAccount,
  StorefrontSection,
  StoreSettings,
  TrustCredential,
} from '../types/oms';

interface PersistedData {
  outlets: Outlet[];
  serviceAreas: ServiceArea[];
  menuCategories: string[];
  dietaryTags: string[];
  menuItems: MenuItem[];
  orders: Order[];
  ingredients: Ingredient[];
  customers: Customer[];
  birthdayConfig: BirthdayWishConfig;
  birthdayLogs: BirthdayWishLog[];
  campaigns: Campaign[];
  bulkPackages: BulkPackage[];
  bulkInquiries: BulkInquiry[];
  cateringPricing: CateringPricingConfig;
  cateringTeams: CateringTeam[];
  organizedEvents: OrganizedEvent[];
  decorItems: EventDecorItem[];
  giftItems: GiftCatalogItem[];
  cakeExamples: CakeDesignExample[];
  cakeMaterials: CakeMaterialItem[];
  lockedCakeDesigns: LockedCakeDesign[];
  foodExhibitionConfig: FoodExhibitionConfig;
  exhibitionPresenters: ExhibitionPresenter[];
  cateringPartnerBrands: CateringPartnerBrand[];
  masterChefs: MasterChefProfile[];
  eventOrganisers: EventOrganiserProfile[];
  exhibitionRegistrations: ExhibitionRegistration[];
  mostLoved: LovedProductRank[];
  lovedCombos: LovedCombo[];
  reviews: CustomerReview[];
  staff: StaffMember[];
  rolePermissions: Record<string, ModuleId[]>;
  seoSocial: SeoSocialConfig;
  settings: StoreSettings;
  trustCredentials: TrustCredential[];
  storefrontAccount: StorefrontCustomerAccount | null;
  nextOrderSeq: number;
}

function inferDecorCategory(d: Partial<EventDecorItem>): DecorCategory {
  const haystack = `${d.name ?? ''} ${d.description ?? ''}`.toLowerCase();
  if (haystack.includes('arch') || haystack.includes('balloon')) return 'Balloon & Arch Setups';
  if (haystack.includes('neon') || haystack.includes('backdrop') || haystack.includes('fairy') || haystack.includes('curtain')) {
    return 'Backdrops & Neon';
  }
  if (haystack.includes('topper') || haystack.includes('candle') || haystack.includes('sparkler')) {
    return 'Cake Toppers & Candles';
  }
  if (haystack.includes('table') || haystack.includes('plate') || haystack.includes('hat') || haystack.includes('prop')) {
    return 'Table Styling & Props';
  }
  return 'Complete Theme Kits';
}

function hydrateDecorItemsList(items: EventDecorItem[]): EventDecorItem[] {
  return items.map((d) => {
    const seedD = INITIAL_DECOR_ITEMS.find((sd) => sd.id === d.id);
    const resolvedCategory = d.category ?? seedD?.category ?? inferDecorCategory(d);
    return {
      ...d,
      mrp: 'mrp' in d ? d.mrp : seedD?.mrp,
      category: resolvedCategory,
      includesList: d.includesList ?? seedD?.includesList,
      variants: d.variants ?? seedD?.variants,
      galleryImages: d.galleryImages ?? seedD?.galleryImages,
      featured: d.featured ?? seedD?.featured ?? false,
      image: d.image ?? seedD?.image,
    };
  });
}

function hydrateGiftItemsList(items: GiftCatalogItem[]): GiftCatalogItem[] {
  return items.map((g) => {
    const seedG = INITIAL_GIFT_ITEMS.find((sg) => sg.id === g.id);
    return {
      ...g,
      mrp: 'mrp' in g ? g.mrp : seedG?.mrp,
    };
  });
}

const STORAGE_KEY = 'oms_admin_state_v3';
const TRUST_CREDENTIALS_CACHE_TTL_MS = 10 * 60 * 1000;
const PUBLIC_STOREFRONT_CACHE_TTL_MS = 30 * 1000;

let adminTrustCredsCache: { creds: TrustCredential[]; fetchedAtMs: number } | null = null;
let publicStorefrontCache: { updates: Partial<PersistedData>; fetchedAtMs: number } | null = null;

function invalidateTrustCredsCache(): void {
  adminTrustCredsCache = null;
  publicStorefrontCache = null;
}
const LEGACY_STORAGE_KEY = 'oms_admin_state_v2';

function buildDefaultData(): PersistedData {
  return {
    outlets: INITIAL_OUTLETS,
    serviceAreas: INITIAL_SERVICE_AREAS,
    menuCategories: INITIAL_MENU_CATEGORIES,
    dietaryTags: INITIAL_DIETARY_TAGS,
    menuItems: INITIAL_MENU_ITEMS,
    orders: INITIAL_ORDERS,
    ingredients: INITIAL_INGREDIENTS,
    customers: INITIAL_CUSTOMERS,
    birthdayConfig: INITIAL_BIRTHDAY_CONFIG,
    birthdayLogs: INITIAL_BIRTHDAY_LOGS,
    campaigns: INITIAL_CAMPAIGNS,
    bulkPackages: INITIAL_BULK_PACKAGES,
    bulkInquiries: INITIAL_BULK_INQUIRIES,
    cateringPricing: DEFAULT_CATERING_PRICING_CONFIG,
    cateringTeams: DEFAULT_CATERING_TEAMS,
    organizedEvents: INITIAL_ORGANIZED_EVENTS,
    decorItems: INITIAL_DECOR_ITEMS,
    giftItems: INITIAL_GIFT_ITEMS,
    cakeExamples: INITIAL_CAKE_EXAMPLES,
    cakeMaterials: INITIAL_CAKE_MATERIALS,
    lockedCakeDesigns: INITIAL_LOCKED_CAKE_DESIGNS,
    foodExhibitionConfig: INITIAL_FOOD_EXHIBITION_CONFIG,
    exhibitionPresenters: INITIAL_EXHIBITION_PRESENTERS,
    cateringPartnerBrands: INITIAL_CATERING_PARTNER_BRANDS,
    masterChefs: INITIAL_MASTER_CHEFS,
    eventOrganisers: INITIAL_EVENT_ORGANISERS,
    exhibitionRegistrations: INITIAL_EXHIBITION_REGISTRATIONS,
    mostLoved: INITIAL_MOST_LOVED,
    lovedCombos: INITIAL_LOVED_COMBOS,
    reviews: INITIAL_REVIEWS,
    staff: INITIAL_STAFF,
    rolePermissions: INITIAL_ROLE_PERMISSIONS,
    seoSocial: INITIAL_SEO_SOCIAL,
    settings: INITIAL_SETTINGS,
    trustCredentials: INITIAL_TRUST_CREDENTIALS,
    storefrontAccount: null,
    nextOrderSeq: 4822,
  };
}

function loadInitialData(): PersistedData {
  const defaults = buildDefaultData();
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedData>;
      if (parsed.outlets && parsed.menuItems && parsed.orders) {
        // Hydrate newly added seed fields cleanly on legacy saved items
        const seedById = new Map(INITIAL_MENU_ITEMS.map((m) => [m.id, m]));
        const hydratedMenu = parsed.menuItems.map((m) => {
          const seedMatch = seedById.get(m.id);
          return {
            ...m,
            image: m.image ?? seedMatch?.image,
          };
        });

        const seedIngById = new Map(INITIAL_INGREDIENTS.map((ing) => [ing.id, ing]));
        const hydratedIngredients = (parsed.ingredients ?? defaults.ingredients).map((ing, idx) => {
          const seedIng = seedIngById.get(ing.id) ?? INITIAL_INGREDIENTS[idx];
          return {
            ...ing,
            brandName: ing.brandName ?? seedIng?.brandName,
            imageUrl: ing.imageUrl ?? seedIng?.imageUrl,
            unitPriceInr: ing.unitPriceInr ?? seedIng?.unitPriceInr,
            sellerRating: ing.sellerRating ?? seedIng?.sellerRating,
            vendorQuotes:
              ing.vendorQuotes && ing.vendorQuotes.length > 0
                ? ing.vendorQuotes
                : seedIng?.vendorQuotes,
            expiryDate: ing.expiryDate || seedIng?.expiryDate || '2027-03-15',
            storageTemp: ing.storageTemp || seedIng?.storageTemp || 'Dry Pantry',
          };
        });

        const hydratedCustomers = (parsed.customers ?? defaults.customers).map((c, idx) => ({
          ...c,
          birthday: c.birthday ?? INITIAL_CUSTOMERS[idx]?.birthday,
          whatsappOptIn: c.whatsappOptIn ?? true,
        }));

        const hydratedEvents = (parsed.organizedEvents ?? defaults.organizedEvents).map((e, idx) => ({
          ...e,
          clientName: e.clientName ?? INITIAL_ORGANIZED_EVENTS[idx]?.clientName,
          clientFeedback: e.clientFeedback ?? INITIAL_ORGANIZED_EVENTS[idx]?.clientFeedback,
          rating: e.rating ?? INITIAL_ORGANIZED_EVENTS[idx]?.rating ?? 5,
        }));

        const parsedTheme = parsed.settings?.theme;
        const mergedSettings: StoreSettings = {
          ...defaults.settings,
          ...(parsed.settings ?? {}),
          customPages: resolveCustomPages({ customPages: parsed.settings?.customPages }),
          theme: {
            ...INITIAL_THEME,
            ...(parsedTheme ?? {}),
            brandLogoUrl:
              parsedTheme?.brandLogoUrl?.trim() &&
              !parsedTheme.brandLogoUrl.includes('lh3.googleusercontent.com/aida/')
                ? parsedTheme.brandLogoUrl.trim()
                : undefined,
            adminLogoUrl:
              parsedTheme?.adminLogoUrl?.trim() &&
              !parsedTheme.adminLogoUrl.includes('lh3.googleusercontent.com/aida/')
                ? parsedTheme.adminLogoUrl.trim()
                : undefined,
            mapPinLogoUrl:
              parsedTheme?.mapPinLogoUrl?.trim() &&
              !parsedTheme.mapPinLogoUrl.includes('lh3.googleusercontent.com/aida/')
                ? parsedTheme.mapPinLogoUrl.trim()
                : undefined,
            heroSlides:
              parsedTheme?.heroSlides && parsedTheme.heroSlides.length > 0
                ? parsedTheme.heroSlides
                : INITIAL_HERO_SLIDES,
            heroAutoplaySeconds: parsedTheme?.heroAutoplaySeconds ?? INITIAL_THEME.heroAutoplaySeconds,
            heroOverlayPreset: parsedTheme?.heroOverlayPreset ?? INITIAL_THEME.heroOverlayPreset,
            heroOverlayOpacity: parsedTheme?.heroOverlayOpacity ?? INITIAL_THEME.heroOverlayOpacity,
            footerInstagramUrl:
              parsedTheme?.footerInstagramUrl === 'https://instagram.com/onemorescooprenukoot'
                ? INITIAL_THEME.footerInstagramUrl
                : parsedTheme?.footerInstagramUrl !== undefined
                  ? normalizeSocialUrl(parsedTheme.footerInstagramUrl, 'Instagram') ||
                    parsedTheme.footerInstagramUrl.trim()
                  : INITIAL_THEME.footerInstagramUrl,
            footerFacebookUrl:
              parsedTheme?.footerFacebookUrl !== undefined
                ? normalizeSocialUrl(parsedTheme.footerFacebookUrl, 'Facebook') ||
                  parsedTheme.footerFacebookUrl.trim()
                : INITIAL_THEME.footerFacebookUrl,
          },
        };

        const mergedRolePerms: Record<string, ModuleId[]> = {
          ...INITIAL_ROLE_PERMISSIONS,
          ...(parsed.rolePermissions ?? {}),
          'Store Owner': ALL_MODULE_IDS,
        };

        const hydratedOutlets = parsed.outlets.map((o) => {
          const seedO = INITIAL_OUTLETS.find((s) => s.id === o.id);
          const nextMapsUrl =
            o.id === 'outlet-01' && (!o.mapsUrl || o.mapsUrl === LEGACY_FLAGSHIP_GOOGLE_MAPS_URL)
              ? FLAGSHIP_GOOGLE_MAPS_URL
              : (o.mapsUrl ?? seedO?.mapsUrl);
          return {
            ...o,
            coordinates: o.coordinates ?? seedO?.coordinates,
            mapsUrl: nextMapsUrl,
            showOnMap: o.showOnMap ?? true,
          };
        });

        const rawSeoSocial = parsed.seoSocial ?? defaults.seoSocial;
        const hydratedSeoSocial: SeoSocialConfig = Array.isArray(rawSeoSocial.socialChannels)
          ? {
              ...rawSeoSocial,
              socialChannels: rawSeoSocial.socialChannels.map((ch) => {
                const baseUrl =
                  ch.id === 'soc-gmb' && ch.url === LEGACY_FLAGSHIP_GOOGLE_MAPS_URL
                    ? FLAGSHIP_GOOGLE_MAPS_URL
                    : ch.url;
                return {
                  ...ch,
                  url: normalizeSocialUrl(baseUrl, ch.platform, ch.handle) || baseUrl,
                };
              }),
            }
          : rawSeoSocial;

        return {
          outlets: hydratedOutlets,
          serviceAreas: parsed.serviceAreas ?? defaults.serviceAreas,
          menuCategories: parsed.menuCategories ?? defaults.menuCategories,
          dietaryTags: parsed.dietaryTags ?? defaults.dietaryTags,
          menuItems: hydratedMenu,
          orders: parsed.orders.map((ord) => ({
            ...ord,
            createdAt: normalizeLegacyOrderTimestamp(ord.createdAt, ord.id),
          })),
          ingredients: hydratedIngredients,
          customers: hydratedCustomers,
          birthdayConfig: parsed.birthdayConfig ?? defaults.birthdayConfig,
          birthdayLogs: parsed.birthdayLogs ?? defaults.birthdayLogs,
          campaigns: parsed.campaigns ?? defaults.campaigns,
          bulkPackages: parsed.bulkPackages ?? defaults.bulkPackages,
          bulkInquiries: (parsed.bulkInquiries ?? defaults.bulkInquiries).map((inq) => ({
            ...inq,
            createdAt: normalizeLegacyOrderTimestamp(inq.createdAt, inq.id),
          })),
          cateringPricing: resolveCateringPricingConfig(parsed.cateringPricing),
          cateringTeams: resolveCateringTeams(parsed.cateringTeams),
          organizedEvents: hydratedEvents,
          decorItems: hydrateDecorItemsList(parsed.decorItems ?? defaults.decorItems),
          giftItems:
            Array.isArray(parsed.giftItems) && parsed.giftItems.length > 0
              ? hydrateGiftItemsList(parsed.giftItems)
              : defaults.giftItems,
          cakeExamples:
            Array.isArray(parsed.cakeExamples) && parsed.cakeExamples.length > 0
              ? parsed.cakeExamples
              : defaults.cakeExamples,
          cakeMaterials:
            Array.isArray(parsed.cakeMaterials) && parsed.cakeMaterials.length > 0
              ? parsed.cakeMaterials
              : defaults.cakeMaterials,
          lockedCakeDesigns:
            Array.isArray(parsed.lockedCakeDesigns) && parsed.lockedCakeDesigns.length > 0
              ? parsed.lockedCakeDesigns
              : defaults.lockedCakeDesigns,
          foodExhibitionConfig: {
            ...defaults.foodExhibitionConfig,
            ...(parsed.foodExhibitionConfig ?? {}),
          },
          exhibitionPresenters:
            Array.isArray(parsed.exhibitionPresenters) && parsed.exhibitionPresenters.length > 0
              ? parsed.exhibitionPresenters
              : defaults.exhibitionPresenters,
          cateringPartnerBrands:
            Array.isArray(parsed.cateringPartnerBrands) && parsed.cateringPartnerBrands.length > 0
              ? parsed.cateringPartnerBrands
              : defaults.cateringPartnerBrands,
          masterChefs:
            Array.isArray(parsed.masterChefs) && parsed.masterChefs.length > 0
              ? parsed.masterChefs
              : defaults.masterChefs,
          eventOrganisers:
            Array.isArray(parsed.eventOrganisers) && parsed.eventOrganisers.length > 0
              ? parsed.eventOrganisers
              : defaults.eventOrganisers,
          exhibitionRegistrations:
            Array.isArray(parsed.exhibitionRegistrations)
              ? parsed.exhibitionRegistrations
              : defaults.exhibitionRegistrations,
          mostLoved: parsed.mostLoved ?? defaults.mostLoved,
          lovedCombos: parsed.lovedCombos ?? defaults.lovedCombos,
          reviews: parsed.reviews ?? defaults.reviews,
          staff: parsed.staff ?? defaults.staff,
          rolePermissions: mergedRolePerms,
          seoSocial: hydratedSeoSocial,
          settings: mergedSettings,
          trustCredentials:
            Array.isArray(parsed.trustCredentials) && parsed.trustCredentials.length > 0
              ? parsed.trustCredentials
              : defaults.trustCredentials,
          storefrontAccount: parsed.storefrontAccount ?? null,
          nextOrderSeq: parsed.nextOrderSeq ?? 4822,
        };
      }
    }
  } catch {
    // fallback to defaults
  }
  return defaults;
}

export type BulkEventsTab =
  | 'master-enquiries'
  | 'event-projects'
  | 'inquiries'
  | 'packages'
  | 'pricing'
  | 'teams'
  | 'decor'
  | 'gifts'
  | 'events'
  | 'e-invites';

interface OmsContextValue {
  activeModule: ModuleId;
  setActiveModule: (module: ModuleId) => void;
  selectedCustomPageId: string | null;
  setSelectedCustomPageId: (pageId: string | null) => void;
  openCustomPage: (pageId: string) => void;
  bulkEventsTab: BulkEventsTab;
  setBulkEventsTab: (tab: BulkEventsTab) => void;
  storefrontSection: StorefrontSection;
  storefrontNavNonce: number;
  setStorefrontSection: (section: StorefrontSection) => void;
  openStorefrontSection: (section: StorefrontSection) => void;
  activeRole: string;
  setActiveRole: (role: string, options?: { silent?: boolean }) => void;
  allowedModulesForActiveRole: ModuleId[];
  selectedOutletId: string;
  setSelectedOutletId: (id: string) => void;
  isOutletLocked: boolean;
  lockedOutletId: string | null;
  outlets: Outlet[];
  activeOutlet: Outlet | null;
  serviceAreas: ServiceArea[];
  menuCategories: string[];
  dietaryTags: string[];
  menuItems: MenuItem[];
  orders: Order[];
  ingredients: Ingredient[];
  customers: Customer[];
  birthdayConfig: BirthdayWishConfig;
  birthdayLogs: BirthdayWishLog[];
  campaigns: Campaign[];
  bulkPackages: BulkPackage[];
  bulkInquiries: BulkInquiry[];
  cateringPricing: CateringPricingConfig;
  cateringTeams: CateringTeam[];
  organizedEvents: OrganizedEvent[];
  decorItems: EventDecorItem[];
  giftItems: GiftCatalogItem[];
  cakeExamples: CakeDesignExample[];
  cakeMaterials: CakeMaterialItem[];
  lockedCakeDesigns: LockedCakeDesign[];
  foodExhibitionConfig: FoodExhibitionConfig;
  exhibitionPresenters: ExhibitionPresenter[];
  cateringPartnerBrands: CateringPartnerBrand[];
  masterChefs: MasterChefProfile[];
  eventOrganisers: EventOrganiserProfile[];
  exhibitionRegistrations: ExhibitionRegistration[];
  mostLoved: LovedProductRank[];
  lovedCombos: LovedCombo[];
  reviews: CustomerReview[];
  staff: StaffMember[];
  rolePermissions: Record<string, ModuleId[]>;
  seoSocial: SeoSocialConfig;
  settings: StoreSettings;
  trustCredentials: TrustCredential[];
  storefrontAccount: StorefrontCustomerAccount | null;
  pendingKitchenCount: number;
  pendingBulkCount: number;
  lowStockCount: number;
  isCampaignModalOpen: boolean;
  setIsCampaignModalOpen: (open: boolean) => void;
  selectedOrderId: string | null;
  setSelectedOrderId: (id: string | null) => void;
  posTargetOrderId: string | null;
  setPosTargetOrderId: (id: string | null) => void;
  posTargetMode: 'bill' | 'edit';
  setPosTargetMode: (mode: 'bill' | 'edit') => void;
  canCancelOrders: boolean;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  advanceOrderStatus: (orderId: string, targetStatus?: OrderStatus) => void;
  createPosOrder: (payload: {
    outletId: string;
    channel: OrderChannel;
    fulfillment?: FulfillmentMode;
    customerName: string;
    customerPhone?: string;
    address?: string;
    promoCode?: string;
    items: OrderItem[];
    total: number;
    paymentMethod: 'UPI' | 'Card' | 'Cash' | 'Online Paid';
    pointsRedeemed?: number;
    loyaltyDiscount?: number;
    startingGuestPoints?: number;
    isMorningPreOrder?: boolean;
    preOrderOpenAtIso?: string;
  }) => Order;
  updateExistingOrder: (payload: {
    orderId: string;
    customerName?: string;
    customerPhone?: string;
    items: OrderItem[];
    total: number;
    paymentMethod: 'UPI' | 'Card' | 'Cash' | 'Online Paid';
    pointsRedeemed?: number;
    loyaltyDiscount?: number;
    promoCode?: string;
    editedBy?: string;
  }) => Order | null;
  confirmMorningPreOrder: (orderId: string, confirmedBy?: string) => boolean;
  cancelOrder: (orderId: string, reason?: string) => boolean;
  recordOrderReprint: (orderId: string) => void;
  upsertPosCustomer: (payload: {
    name?: string;
    phone: string;
    email?: string;
    locality?: string;
    birthday?: string;
    avatarUrl?: string;
    favoriteItem?: string;
  }) => Customer | null;
  addMenuCategory: (cat: string) => void;
  deleteMenuCategory: (cat: string) => void;
  addDietaryTag: (tag: string) => void;
  deleteDietaryTag: (tag: string) => void;
  toggleMenuItemAvailability: (id: string) => void;
  toggleMenuItemBestSeller: (id: string) => void;
  updateMenuItem: (item: MenuItem) => void;
  updateMenuItemImage: (id: string, image: string | undefined) => void;
  addMenuItem: (item: Omit<MenuItem, 'id'>) => MenuItem;
  deleteMenuItem: (id: string) => void;
  replaceAllMenuItems: (items: MenuItem[]) => void;
  syncMenuToCloudNow: (overrideMenuItems?: MenuItem[]) => Promise<{
    ok: boolean;
    error?: string;
    requiresGoogleSignIn?: boolean;
  }>;
  restockIngredient: (id: string, addedQty: number, targetOutletId?: string) => void;
  setIngredientOutletStock: (id: string, outletId: string, nextQty: number) => void;
  addIngredient: (ing: Omit<Ingredient, 'id'>) => void;
  updateIngredient: (ing: Ingredient) => void;
  deleteIngredient: (id: string) => void;
  createCampaign: (
    campaign: Omit<Campaign, 'id' | 'sentCount' | 'redemptions' | 'revenueGenerated'>
  ) => void;
  updateCampaign: (campaign: Campaign) => void;
  deleteCampaign: (id: string) => void;
  toggleCampaignStatus: (id: string) => void;
  addCustomer: (cust: Omit<Customer, 'id'>) => void;
  updateCustomer: (cust: Customer) => void;
  deleteCustomer: (id: string) => void;
  adjustCustomerPoints: (id: string, delta: number) => void;
  updateBirthdayConfig: (cfg: BirthdayWishConfig) => void;
  logBirthdayWish: (entry: Omit<BirthdayWishLog, 'id' | 'sentAt'>) => void;
  toggleBranchOrdering: (outletId: string) => void;
  addOutlet: (outlet: Omit<Outlet, 'id' | 'weeklyRevenue' | 'channelSplit' | 'baseSales' | 'baseOrders'>) => void;
  updateOutlet: (outlet: Outlet) => void;
  deleteOutlet: (id: string) => void;
  toggleServiceArea: (areaId: string) => void;
  addServiceArea: (area: Omit<ServiceArea, 'id'>) => void;
  deleteServiceArea: (id: string) => void;
  updateBulkPackagePrice: (id: string, price: number) => void;
  toggleBulkPackageActive: (id: string) => void;
  addBulkPackage: (pkg: Omit<BulkPackage, 'id'>) => void;
  updateBulkPackage: (pkg: BulkPackage) => void;
  deleteBulkPackage: (id: string) => void;
  updateBulkInquiryStatus: (id: string, status: BulkInquiry['status'], quote?: number) => void;
  addBulkInquiry: (inquiry: Omit<BulkInquiry, 'id' | 'createdAt' | 'status'>) => string;
  deleteBulkInquiry: (id: string) => void;
  updateCateringPricing: (next: CateringPricingConfig) => void;
  resetCateringPricing: () => void;
  addCateringTeam: (team: Omit<CateringTeam, 'id'>) => void;
  updateCateringTeam: (team: CateringTeam) => void;
  toggleCateringTeamActive: (id: string) => void;
  deleteCateringTeam: (id: string) => void;
  assignTeamToBulkInquiry: (inquiryId: string, teamId: string) => void;
  toggleEventPublished: (id: string) => void;
  addOrganizedEvent: (evt: Omit<OrganizedEvent, 'id' | 'published'>) => void;
  updateOrganizedEvent: (evt: OrganizedEvent) => void;
  deleteOrganizedEvent: (id: string) => void;
  addDecorItem: (item: Omit<EventDecorItem, 'id'>) => void;
  updateDecorItem: (item: EventDecorItem) => void;
  deleteDecorItem: (id: string) => void;
  toggleDecorItemAvailable: (id: string) => void;
  toggleDecorItemFeatured: (id: string) => void;
  addGiftItem: (item: Omit<GiftCatalogItem, 'id'>) => void;
  updateGiftItem: (item: GiftCatalogItem) => void;
  deleteGiftItem: (id: string) => void;
  toggleGiftItemAvailable: (id: string) => void;
  toggleGiftItemFeatured: (id: string) => void;
  addCakeExample: (example: Omit<CakeDesignExample, 'id'>) => void;
  updateCakeExample: (example: CakeDesignExample) => void;
  deleteCakeExample: (id: string) => void;
  toggleCakeExampleFeatured: (id: string) => void;
  toggleCakeExampleActive: (id: string) => void;
  addCakeMaterial: (item: Omit<CakeMaterialItem, 'id'>) => void;
  updateCakeMaterial: (item: CakeMaterialItem) => void;
  deleteCakeMaterial: (id: string) => void;
  toggleCakeMaterialAvailable: (id: string) => void;
  saveLockedCakeDesign: (design: LockedCakeDesign) => void;
  updateLockedCakeDesignStatus: (id: string, status: CakeDesignStatus) => void;
  deleteLockedCakeDesign: (id: string) => void;
  pushLockedCakeToOrder: (designId: string) => Order | null;
  refreshSubmittedCakeDesigns: () => Promise<void>;
  updateLovedOrderCount: (itemId: string, ordersThisMonth: number) => void;
  toggleComboActive: (comboId: string) => void;
  addLovedCombo: (combo: Omit<LovedCombo, 'id'>) => void;
  deleteLovedCombo: (id: string) => void;
  toggleReviewApproved: (reviewId: string) => void;
  toggleReviewFeatured: (reviewId: string) => void;
  replyToReview: (reviewId: string, reply: string) => void;
  addReview: (rev: Omit<CustomerReview, 'id'>) => void;
  deleteReview: (id: string) => void;
  updateStaffRole: (staffId: string, role: string) => void;
  updateStaffOutlet: (staffId: string, outletName: string) => void;
  updateStaffPhone: (staffId: string, phone: string) => void;
  updateStaffAvatar: (staffId: string, avatarUrl: string | undefined) => void;
  toggleStaffActive: (staffId: string) => void;
  addStaffMember: (member: Omit<StaffMember, 'id'>) => void;
  deleteStaffMember: (id: string) => void;
  updateRolePermissions: (role: string, modules: ModuleId[]) => void;
  addCustomRole: (roleName: string, modules: ModuleId[]) => void;
  deleteCustomRole: (roleName: string) => void;
  updateSeoSocial: (next: SeoSocialConfig) => void;
  updateSettings: (next: StoreSettings) => void;
  addTrustCredential: (cred: Omit<TrustCredential, 'id'>) => void;
  updateTrustCredential: (cred: TrustCredential) => void;
  deleteTrustCredential: (id: string) => void;
  toggleTrustCredentialLanding: (id: string) => void;
  toggleTrustCredentialVerified: (id: string) => void;
  registerStorefrontAccount: (
    acc: Omit<StorefrontCustomerAccount, 'id' | 'createdAt'>,
    options?: { silent?: boolean }
  ) => void;
  updateStorefrontAccount: (patch: Partial<StorefrontCustomerAccount>) => void;
  previewCustomerAsStorefrontUser: (cust: Customer) => void;
  updateFoodExhibitionConfig: (next: FoodExhibitionConfig) => void;
  addExhibitionPresenter: (presenter: Omit<ExhibitionPresenter, 'id' | 'votes'>) => void;
  updateExhibitionPresenter: (presenter: ExhibitionPresenter) => void;
  deleteExhibitionPresenter: (id: string) => void;
  togglePresenterApproved: (id: string) => void;
  togglePresenterFeatured: (id: string) => void;
  voteExhibitionPresenter: (id: string) => void;
  addCateringPartnerBrand: (partner: Omit<CateringPartnerBrand, 'id'>) => void;
  updateCateringPartnerBrand: (partner: CateringPartnerBrand) => void;
  deleteCateringPartnerBrand: (id: string) => void;
  toggleCateringPartnerActive: (id: string) => void;
  addMasterChef: (chef: Omit<MasterChefProfile, 'id'>) => void;
  updateMasterChef: (chef: MasterChefProfile) => void;
  deleteMasterChef: (id: string) => void;
  toggleMasterChefActive: (id: string) => void;
  addEventOrganiser: (org: Omit<EventOrganiserProfile, 'id'>) => void;
  updateEventOrganiser: (org: EventOrganiserProfile) => void;
  deleteEventOrganiser: (id: string) => void;
  toggleEventOrganiserActive: (id: string) => void;
  addExhibitionRegistration: (
    reg: Omit<ExhibitionRegistration, 'id' | 'createdAt' | 'status'>
  ) => ExhibitionRegistration;
  updateExhibitionRegistrationStatus: (
    id: string,
    status: ExhibitionRegistration['status']
  ) => void;
  deleteExhibitionRegistration: (id: string) => void;
  logoutStorefrontAccount: () => void;
  localDataMediaCount: number;
  migrateLocalMediaToGoogleBucket: () => Promise<{
    uploadedCount: number;
    failedCount: number;
    lastError?: string;
  }>;
  resetDemoData: () => void;
}

const OmsContext = createContext<OmsContextValue | null>(null);

const STATUS_FLOW: Record<OrderStatus, OrderStatus> = {
  Queued: 'Preparing',
  Preparing: 'Ready',
  Ready: 'Delivering',
  Delivering: 'Completed',
  Completed: 'Completed',
  Cancelled: 'Cancelled',
};

export function OmsProvider({ children }: { children: React.ReactNode }) {
  const {
    authReady,
    firebaseUser,
    userProfile,
    isAuthorizedAdmin,
    isStoreOwner,
    syncStoreConfigToCloud,
  } = useAuth();
  const [data, setData] = useState<PersistedData>(loadInitialData);
  const [liveCloudOrders, setLiveCloudOrders] = useState<Order[]>([]);
  const [activeModule, setActiveModuleState] = useState<ModuleId>(() => {
    if (typeof window === 'undefined') return 'overview';
    const hash = window.location.hash.trim();
    const match = hash.match(/^#\/(?:admin|oms-console)(?:\?([^#]*))?/i);
    if (match && match[1]) {
      const tabParam = new URLSearchParams(match[1]).get('tab');
      if (tabParam && ALL_MODULE_IDS.includes(tabParam as ModuleId)) {
        return tabParam as ModuleId;
      }
    }
    return 'overview';
  });
  const [selectedCustomPageId, setSelectedCustomPageId] = useState<string | null>(null);
  const [bulkEventsTab, setBulkEventsTab] = useState<BulkEventsTab>('inquiries');
  const [storefrontSection, setStorefrontSection] = useState<StorefrontSection>('home');
  const [storefrontNavNonce, setStorefrontNavNonce] = useState<number>(0);
  const [activeRole, setActiveRoleState] = useState<string>('Store Owner');
  const [selectedOutletIdState, setSelectedOutletIdState] = useState<string>('outlet-01');
  const [isCampaignModalOpen, setIsCampaignModalOpen] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [posTargetOrderId, setPosTargetOrderId] = useState<string | null>(null);
  const [posTargetMode, setPosTargetMode] = useState<'bill' | 'edit'>('edit');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const canCancelOrders = Boolean(isStoreOwner && activeRole === 'Store Owner');

  // Branch Locking: non-owner staff assigned to a specific branch are automatically locked to that outlet
  const lockedOutletId = useMemo<string | null>(() => {
    if (!isAuthorizedAdmin || isStoreOwner || !userProfile) return null;
    const normalized = normalizeAssignedOutletId(userProfile.outletId, data.outlets);
    return normalized === 'all' ? null : normalized;
  }, [isAuthorizedAdmin, isStoreOwner, userProfile, data.outlets]);

  const isOutletLocked = lockedOutletId !== null;
  const selectedOutletId = lockedOutletId ?? selectedOutletIdState;

  useEffect(() => {
    if (lockedOutletId && selectedOutletIdState !== lockedOutletId) {
      setSelectedOutletIdState(lockedOutletId);
    }
  }, [lockedOutletId, selectedOutletIdState]);

  const setSelectedOutletId = (id: string) => {
    if (lockedOutletId && id !== lockedOutletId) {
      const lockedBranch = data.outlets.find((o) => o.id === lockedOutletId);
      setToastMessage(
        `Access locked to ${lockedBranch ? `${lockedBranch.code}: ${lockedBranch.name}` : 'your assigned branch'}`
      );
      return;
    }
    setSelectedOutletIdState(id);
  };

  const clientInstanceIdRef = useRef<string>(
    `cli_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`
  );
  const cloudHydratedRef = useRef(false);
  const quotaPausedRef = useRef(false);
  const snapshotSeqRef = useRef(0);
  const syncInFlightRef = useRef<Promise<void> | null>(null);
  const lastSyncedHashesRef = useRef<Partial<Record<WorkspaceModuleKey, string>>>({});
  const lastStoreConfigHashRef = useRef<string>('');
  const pendingLocalCredIdsRef = useRef<Set<string>>(new Set());
  const latestDataRef = useRef<PersistedData>(data);
  latestDataRef.current = data;

  const CRED_SEEDED_KEY = 'oms_seeded_baseline_creds_v2';
  const CRED_DELETED_KEY = 'oms_deleted_cred_ids_v1';

  const getDeletedCredentialIds = (): Set<string> => {
    try {
      const raw = localStorage.getItem(CRED_DELETED_KEY);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
    } catch {
      return new Set();
    }
  };

  const markCredentialDeleted = (id: string) => {
    try {
      const next = getDeletedCredentialIds();
      next.add(id);
      localStorage.setItem(CRED_DELETED_KEY, JSON.stringify(Array.from(next)));
    } catch {
      // ignore storage errors
    }
  };

  const syncCredentialDocToFirestore = (cred: TrustCredential) => {
    if (!firebaseUser || !isAuthorizedAdmin || quotaPausedRef.current) return;
    const safeIssueDate = cred.issueDate?.trim();
    const safeValidUntil = cred.validUntil?.trim();
    const payload: Record<string, unknown> = {
      title: (cred.title.trim() || 'Official Compliance Certificate').slice(0, 180),
      category: cred.category,
      registrationNo: (cred.registrationNo.trim() || 'N/A').slice(0, 100),
      issuingAuthority: (cred.issuingAuthority.trim() || 'Authorized Authority').slice(0, 180),
      issueDate: (safeIssueDate && safeIssueDate.length >= 4 ? safeIssueDate : '2026-01-01').slice(0, 30),
      validUntil: (safeValidUntil && safeValidUntil.length >= 4 ? safeValidUntil : 'Lifetime').slice(0, 30),
      description: (
        cred.description.trim() ||
        'Verified official compliance & customer trust record published by One More Scoop.'
      ).slice(0, 1000),
      verified: Boolean(cred.verified),
      showOnLandingPage: Boolean(cred.showOnLandingPage),
      featuredOnHome: Boolean(cred.featuredOnHome),
      updatedBy: firebaseUser.uid,
      updatedAt: serverTimestamp(),
    };
    // Only store HTTPS/HTTP URLs (Cloudinary) in Firestore — never raw Base64 PDFs
    if (
      cred.pdfDataUrl &&
      /^https?:\/\//i.test(cred.pdfDataUrl.trim()) &&
      cred.pdfDataUrl.length <= 2048
    ) {
      payload.pdfDataUrl = cred.pdfDataUrl.trim();
    }
    if (cred.pdfFileName) payload.pdfFileName = cred.pdfFileName.slice(0, 180);
    if (typeof cred.pdfSizeKb === 'number') {
      payload.pdfSizeKb = Math.min(700, Math.max(0, cred.pdfSizeKb));
    }
    if (cred.uploadedAt && cred.uploadedAt.trim().length > 0) {
      payload.uploadedAt = cred.uploadedAt.slice(0, 40);
    }

    void setDoc(doc(db, 'trustCredentials', cred.id), payload)
      .then(() => {
        pendingLocalCredIdsRef.current.delete(cred.id);
        invalidateTrustCredsCache();
      })
      .catch((err) => {
        if (isQuotaExceededError(err)) {
          quotaPausedRef.current = true;
          setToastMessage(
            'Daily Firestore free write limit reached — saved locally until quota resets.'
          );
          return;
        }
        console.error('Failed syncing trust credential to Firestore:', err);
        setToastMessage('Certificate saved locally; cloud sync will retry.');
      });
  };

  const syncCredRef = useRef(syncCredentialDocToFirestore);
  syncCredRef.current = syncCredentialDocToFirestore;

  const buildModulePayloads = (state: PersistedData): Record<WorkspaceModuleKey, Record<string, unknown>> => ({
    outlets: sanitizeForFirestore({
      outlets: state.outlets,
      serviceAreas: state.serviceAreas,
    }),
    menu: sanitizeForFirestore({
      menuCategories: state.menuCategories,
      dietaryTags: state.dietaryTags,
      menuItems: state.menuItems,
      mostLoved: state.mostLoved,
      lovedCombos: state.lovedCombos,
    }),
    orders: sanitizeForFirestore({
      orders: state.orders,
      nextOrderSeq: state.nextOrderSeq,
    }),
    inventory: sanitizeForFirestore({
      ingredients: state.ingredients,
    }),
    customers: sanitizeForFirestore({
      customers: state.customers,
    }),
    marketing: sanitizeForFirestore({
      campaigns: state.campaigns,
      birthdayConfig: state.birthdayConfig,
      birthdayLogs: state.birthdayLogs,
    }),
    catering: sanitizeForFirestore({
      bulkPackages: state.bulkPackages,
      bulkInquiries: state.bulkInquiries,
      cateringPricing: state.cateringPricing,
      cateringTeams: state.cateringTeams,
      organizedEvents: state.organizedEvents,
      decorItems: state.decorItems,
      giftItems: state.giftItems,
      cakeExamples: state.cakeExamples,
      cakeMaterials: state.cakeMaterials,
      lockedCakeDesigns: state.lockedCakeDesigns,
      foodExhibitionConfig: state.foodExhibitionConfig,
      exhibitionPresenters: state.exhibitionPresenters,
      cateringPartnerBrands: state.cateringPartnerBrands,
      masterChefs: state.masterChefs,
      eventOrganisers: state.eventOrganisers,
      exhibitionRegistrations: state.exhibitionRegistrations,
    }),
    reviews: sanitizeForFirestore({
      reviews: state.reviews,
    }),
    staffRoles: sanitizeForFirestore({
      staff: state.staff,
      rolePermissions: state.rolePermissions,
    }),
    seoSocial: sanitizeForFirestore({
      seoSocial: state.seoSocial,
    }),
    settings: sanitizeForFirestore({
      settings: state.settings,
    }),
  });

  const syncDirtyModulesNow = async () => {
    if (
      !authReady ||
      !firebaseUser ||
      !isAuthorizedAdmin ||
      !cloudHydratedRef.current ||
      quotaPausedRef.current
    ) {
      return;
    }

    const runSync = async () => {
      const currentState = latestDataRef.current;
      const payloads = buildModulePayloads(currentState);
      const writableKeys = isStoreOwner
        ? ALL_WORKSPACE_MODULE_KEYS
        : STAFF_WRITABLE_MODULE_KEYS;

      await Promise.all(
        writableKeys.map(async (key) => {
          if (quotaPausedRef.current) return;
          const payload = payloads[key];
          const nextHash = fingerprintPayload(payload);
          if (lastSyncedHashesRef.current[key] === nextHash) return;

          lastSyncedHashesRef.current[key] = nextHash;
          const revision = `${clientInstanceIdRef.current}:${Date.now()}`;
          const path = `workspaceModules/${key}`;

          try {
            const cloudPayload = await offloadMediaAssetsForCloud(payload, firebaseUser.uid);
            await setDoc(
              doc(db, 'workspaceModules', key),
              {
                moduleKey: key,
                payload: cloudPayload,
                revision,
                updatedBy: firebaseUser.uid,
                updatedAt: serverTimestamp(),
              },
              key === 'catering' ? { merge: true } : undefined
            );
          } catch (err) {
            if (isQuotaExceededError(err)) {
              if (!quotaPausedRef.current) {
                quotaPausedRef.current = true;
                setToastMessage(
                  'Daily Firestore free write limit reached — cloud sync paused until reset; changes stay saved locally.'
                );
              }
              return;
            }
            delete lastSyncedHashesRef.current[key];
            console.error(`Auto-sync failed for ${path}:`, err);
            setToastMessage('Cloud sync failed for recent edit — please check connection');
          }
        })
      );

      // Keep public /storeConfig/main automatically synced for Customer Website
      if (isStoreOwner && !quotaPausedRef.current) {
        const cfgPayload = {
          storeName: currentState.settings.upiPayeeName || 'One More Scoop',
          tagline:
            currentState.settings.theme.heroTagline ||
            currentState.settings.heroHeadline ||
            'One More Scoop Renukoot',
          primaryColor: currentState.settings.theme.primaryColor,
          secondaryColor: currentState.settings.theme.secondaryColor,
          heroOverlayPreset:
            currentState.settings.theme.heroOverlayPreset ?? 'chocolate-vignette',
          heroOverlayOpacity: currentState.settings.theme.heroOverlayOpacity ?? 68,
          heroAutoplaySeconds: currentState.settings.theme.heroAutoplaySeconds ?? 6,
          outletCount: currentState.outlets.length,
        };
        const cfgHash = fingerprintPayload(cfgPayload);
        if (lastStoreConfigHashRef.current !== cfgHash) {
          lastStoreConfigHashRef.current = cfgHash;
          try {
            await syncStoreConfigToCloud(cfgPayload);
          } catch (err) {
            if (isQuotaExceededError(err)) {
              quotaPausedRef.current = true;
              return;
            }
            lastStoreConfigHashRef.current = '';
          }
        }
      }
    };

    const chained = (syncInFlightRef.current ?? Promise.resolve()).then(runSync, runSync);
    syncInFlightRef.current = chained;
    try {
      await chained;
    } finally {
      if (syncInFlightRef.current === chained) {
        syncInFlightRef.current = null;
      }
    }
  };

  const syncDirtyRef = useRef(syncDirtyModulesNow);
  syncDirtyRef.current = syncDirtyModulesNow;

  const firebaseUid = firebaseUser?.uid ?? '';
  const firebaseEmailVerified = Boolean(firebaseUser?.emailVerified);

  // 1. Live Real-Time Firestore Listener across all workspace modules
  useEffect(() => {
    if (!authReady || !firebaseUid || !isAuthorizedAdmin) {
      cloudHydratedRef.current = false;
      lastSyncedHashesRef.current = {};
      lastStoreConfigHashRef.current = '';
      return;
    }

    let active = true;
    const q = query(collection(db, 'workspaceModules'), limit(20));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const seq = ++snapshotSeqRef.current;

        void (async () => {
          const isInitialSnapshot = !cloudHydratedRef.current;
          const docsToProcess = isInitialSnapshot
            ? snapshot.docs
            : snapshot
                .docChanges()
                .filter((change) => change.type === 'added' || change.type === 'modified')
                .map((change) => change.doc);

          const resolvedDocs = await Promise.all(
            docsToProcess.map(async (snapDoc) => {
              const docData = snapDoc.data() as {
                moduleKey?: WorkspaceModuleKey;
                payload?: Record<string, unknown>;
                revision?: string;
              };
              const key = (docData.moduleKey || snapDoc.id) as WorkspaceModuleKey;
              if (!ALL_WORKSPACE_MODULE_KEYS.includes(key) || !docData.payload) return null;
              if (docData.revision?.startsWith(`${clientInstanceIdRef.current}:`)) {
                return null;
              }
              const hydratedPayload = await hydrateMediaAssetsFromCloud(docData.payload);
              return { key, payload: hydratedPayload };
            })
          );

          if (!active || seq !== snapshotSeqRef.current) return;

          const entries = resolvedDocs.filter(
            (entry): entry is { key: WorkspaceModuleKey; payload: Record<string, unknown> } =>
              Boolean(entry)
          );

          setData((prev) => {
            const isInitialHydration = !cloudHydratedRef.current;
            const prevPayloads = buildModulePayloads(prev);
            const remoteUpdates: Partial<PersistedData> = {};
            const touchedRemoteKeys: WorkspaceModuleKey[] = [];
            let hasAnyRemoteChange = false;

            entries.forEach(({ key, payload: p }) => {
              // Never overwrite a module that has pending local edits waiting to sync
              if (!isInitialHydration) {
                const syncedHash = lastSyncedHashesRef.current[key];
                if (syncedHash && fingerprintPayload(prevPayloads[key]) !== syncedHash) {
                  return;
                }
              }

              hasAnyRemoteChange = true;
              touchedRemoteKeys.push(key);
              switch (key) {
              case 'outlets':
                if (Array.isArray(p.outlets)) {
                  remoteUpdates.outlets = (p.outlets as Outlet[]).map((o) => {
                    const seedO = INITIAL_OUTLETS.find((s) => s.id === o.id);
                    const nextMapsUrl =
                      o.id === 'outlet-01' && (!o.mapsUrl || o.mapsUrl === LEGACY_FLAGSHIP_GOOGLE_MAPS_URL)
                        ? FLAGSHIP_GOOGLE_MAPS_URL
                        : (o.mapsUrl ?? seedO?.mapsUrl);
                    return {
                      ...o,
                      coordinates: o.coordinates ?? seedO?.coordinates,
                      mapsUrl: nextMapsUrl,
                      showOnMap: o.showOnMap ?? true,
                    };
                  });
                }
                if (Array.isArray(p.serviceAreas))
                  remoteUpdates.serviceAreas = p.serviceAreas as ServiceArea[];
                break;
              case 'menu':
                if (Array.isArray(p.menuCategories))
                  remoteUpdates.menuCategories = p.menuCategories as string[];
                if (Array.isArray(p.dietaryTags))
                  remoteUpdates.dietaryTags = p.dietaryTags as string[];
                if (Array.isArray(p.menuItems))
                  remoteUpdates.menuItems = p.menuItems as MenuItem[];
                if (Array.isArray(p.mostLoved))
                  remoteUpdates.mostLoved = p.mostLoved as LovedProductRank[];
                if (Array.isArray(p.lovedCombos))
                  remoteUpdates.lovedCombos = p.lovedCombos as LovedCombo[];
                break;
              case 'orders':
                if (Array.isArray(p.orders)) remoteUpdates.orders = p.orders as Order[];
                if (typeof p.nextOrderSeq === 'number')
                  remoteUpdates.nextOrderSeq = p.nextOrderSeq;
                break;
              case 'inventory':
                if (Array.isArray(p.ingredients))
                  remoteUpdates.ingredients = p.ingredients as Ingredient[];
                break;
              case 'customers':
                if (Array.isArray(p.customers))
                  remoteUpdates.customers = p.customers as Customer[];
                break;
              case 'marketing':
                if (Array.isArray(p.campaigns))
                  remoteUpdates.campaigns = p.campaigns as Campaign[];
                if (p.birthdayConfig && typeof p.birthdayConfig === 'object')
                  remoteUpdates.birthdayConfig = p.birthdayConfig as BirthdayWishConfig;
                if (Array.isArray(p.birthdayLogs))
                  remoteUpdates.birthdayLogs = p.birthdayLogs as BirthdayWishLog[];
                break;
              case 'catering':
                if (Array.isArray(p.bulkPackages))
                  remoteUpdates.bulkPackages = p.bulkPackages as BulkPackage[];
                if (Array.isArray(p.bulkInquiries))
                  remoteUpdates.bulkInquiries = p.bulkInquiries as BulkInquiry[];
                if (p.cateringPricing && typeof p.cateringPricing === 'object')
                  remoteUpdates.cateringPricing = resolveCateringPricingConfig(
                    p.cateringPricing as Partial<CateringPricingConfig>
                  );
                if (Array.isArray(p.cateringTeams))
                  remoteUpdates.cateringTeams = resolveCateringTeams(
                    p.cateringTeams as CateringTeam[]
                  );
                if (Array.isArray(p.organizedEvents))
                  remoteUpdates.organizedEvents = p.organizedEvents as OrganizedEvent[];
                if (Array.isArray(p.decorItems))
                  remoteUpdates.decorItems = hydrateDecorItemsList(
                    p.decorItems as EventDecorItem[]
                  );
                if (Array.isArray(p.giftItems) && p.giftItems.length > 0)
                  remoteUpdates.giftItems = hydrateGiftItemsList(
                    p.giftItems as GiftCatalogItem[]
                  );
                if (Array.isArray(p.cakeExamples) && p.cakeExamples.length > 0)
                  remoteUpdates.cakeExamples = p.cakeExamples as CakeDesignExample[];
                if (Array.isArray(p.cakeMaterials) && p.cakeMaterials.length > 0)
                  remoteUpdates.cakeMaterials = p.cakeMaterials as CakeMaterialItem[];
                if (Array.isArray(p.lockedCakeDesigns))
                  remoteUpdates.lockedCakeDesigns = p.lockedCakeDesigns as LockedCakeDesign[];
                if (p.foodExhibitionConfig && typeof p.foodExhibitionConfig === 'object')
                  remoteUpdates.foodExhibitionConfig = {
                    ...INITIAL_FOOD_EXHIBITION_CONFIG,
                    ...(p.foodExhibitionConfig as Partial<FoodExhibitionConfig>),
                  };
                if (Array.isArray(p.exhibitionPresenters))
                  remoteUpdates.exhibitionPresenters =
                    p.exhibitionPresenters as ExhibitionPresenter[];
                if (Array.isArray(p.cateringPartnerBrands))
                  remoteUpdates.cateringPartnerBrands =
                    p.cateringPartnerBrands as CateringPartnerBrand[];
                if (Array.isArray(p.masterChefs))
                  remoteUpdates.masterChefs = p.masterChefs as MasterChefProfile[];
                if (Array.isArray(p.eventOrganisers))
                  remoteUpdates.eventOrganisers = p.eventOrganisers as EventOrganiserProfile[];
                if (Array.isArray(p.exhibitionRegistrations))
                  remoteUpdates.exhibitionRegistrations =
                    p.exhibitionRegistrations as ExhibitionRegistration[];
                break;
              case 'reviews':
                if (Array.isArray(p.reviews))
                  remoteUpdates.reviews = p.reviews as CustomerReview[];
                break;
              case 'staffRoles':
                if (Array.isArray(p.staff)) remoteUpdates.staff = p.staff as StaffMember[];
                if (p.rolePermissions && typeof p.rolePermissions === 'object') {
                  remoteUpdates.rolePermissions = {
                    ...INITIAL_ROLE_PERMISSIONS,
                    ...(p.rolePermissions as Record<string, ModuleId[]>),
                    'Store Owner': ALL_MODULE_IDS,
                  };
                }
                break;
              case 'seoSocial':
                if (p.seoSocial && typeof p.seoSocial === 'object') {
                  const rawSeo = p.seoSocial as SeoSocialConfig;
                  remoteUpdates.seoSocial = Array.isArray(rawSeo.socialChannels)
                    ? {
                        ...rawSeo,
                        socialChannels: rawSeo.socialChannels.map((ch) => {
                          const baseUrl =
                            ch.id === 'soc-gmb' && ch.url === LEGACY_FLAGSHIP_GOOGLE_MAPS_URL
                              ? FLAGSHIP_GOOGLE_MAPS_URL
                              : ch.url;
                          return {
                            ...ch,
                            url: normalizeSocialUrl(baseUrl, ch.platform, ch.handle) || baseUrl,
                          };
                        }),
                      }
                    : rawSeo;
                }
                break;
              case 'settings':
                if (p.settings && typeof p.settings === 'object') {
                  const remoteSettings = p.settings as StoreSettings;
                  const rTheme = remoteSettings.theme;
                  const remoteCustomPages = resolveCustomPages({ customPages: remoteSettings.customPages });
                  const localCustomPages = resolveCustomPages(prev.settings);
                  const mergedCustomPages = remoteCustomPages.map((rp) => {
                    const lp = localCustomPages.find((x) => x.id === rp.id || x.slug === rp.slug);
                    if (!lp) return rp;
                    const localMs = lp.updatedAtIso ? Date.parse(lp.updatedAtIso) || 0 : 0;
                    const remoteMs = rp.updatedAtIso ? Date.parse(rp.updatedAtIso) || 0 : 0;
                    return localMs > remoteMs ? lp : rp;
                  });
                  for (const lp of localCustomPages) {
                    if (!mergedCustomPages.some((mp) => mp.id === lp.id || mp.slug === lp.slug)) {
                      mergedCustomPages.push(lp);
                    }
                  }
                  remoteUpdates.settings = {
                    ...INITIAL_SETTINGS,
                    ...remoteSettings,
                    customPages: mergedCustomPages,
                    theme: {
                      ...INITIAL_THEME,
                      ...(rTheme ?? {}),
                      heroSlides: Array.isArray(rTheme?.heroSlides)
                        ? rTheme.heroSlides
                        : INITIAL_HERO_SLIDES,
                      footerInstagramUrl:
                        rTheme?.footerInstagramUrl === 'https://instagram.com/onemorescooprenukoot'
                          ? INITIAL_THEME.footerInstagramUrl
                          : rTheme?.footerInstagramUrl !== undefined
                            ? normalizeSocialUrl(rTheme.footerInstagramUrl, 'Instagram') ||
                              rTheme.footerInstagramUrl.trim()
                            : INITIAL_THEME.footerInstagramUrl,
                      footerFacebookUrl:
                        rTheme?.footerFacebookUrl !== undefined
                          ? normalizeSocialUrl(rTheme.footerFacebookUrl, 'Facebook') ||
                            rTheme.footerFacebookUrl.trim()
                          : INITIAL_THEME.footerFacebookUrl,
                    },
                  };
                }
                break;
              }
            });

            // Recover any previously-blanked logo, hero, menu, or event images from local prev/seed state
            let recoveredSettingsImage = false;
            if (remoteUpdates.settings?.theme) {
              const rawLogo = (remoteUpdates.settings.theme.brandLogoUrl ?? '').trim();
              const isExpiredAidaLogo = rawLogo.includes('lh3.googleusercontent.com/aida/');
              const prevLogo = (prev.settings.theme.brandLogoUrl ?? '').trim();
              const prevLogoValid =
                prevLogo.length > 0 && !prevLogo.includes('lh3.googleusercontent.com/aida/');
              const safeBrandLogoUrl =
                rawLogo && !isExpiredAidaLogo
                  ? rawLogo
                  : prevLogoValid
                    ? prevLogo
                    : undefined;

              const rawAdminLogo = (remoteUpdates.settings.theme.adminLogoUrl ?? '').trim();
              const isExpiredAidaAdminLogo = rawAdminLogo.includes('lh3.googleusercontent.com/aida/');
              const prevAdminLogo = (prev.settings.theme.adminLogoUrl ?? '').trim();
              const prevAdminLogoValid =
                prevAdminLogo.length > 0 && !prevAdminLogo.includes('lh3.googleusercontent.com/aida/');
              const safeAdminLogoUrl =
                rawAdminLogo && !isExpiredAidaAdminLogo
                  ? rawAdminLogo
                  : prevAdminLogoValid
                    ? prevAdminLogo
                    : undefined;

              const rawMapPinLogo = (remoteUpdates.settings.theme.mapPinLogoUrl ?? '').trim();
              const isExpiredAidaMapPinLogo = rawMapPinLogo.includes('lh3.googleusercontent.com/aida/');
              const prevMapPinLogo = (prev.settings.theme.mapPinLogoUrl ?? '').trim();
              const prevMapPinLogoValid =
                prevMapPinLogo.length > 0 &&
                !prevMapPinLogo.includes('lh3.googleusercontent.com/aida/');
              const safeMapPinLogoUrl =
                rawMapPinLogo && !isExpiredAidaMapPinLogo
                  ? rawMapPinLogo
                  : prevMapPinLogoValid
                    ? prevMapPinLogo
                    : undefined;

              const prevSlidesById = new Map(
                (prev.settings.theme.heroSlides ?? []).map((s) => [s.id, s.imageUrl])
              );
              const seedSlidesById = new Map(
                INITIAL_HERO_SLIDES.map((s) => [s.id, s.imageUrl])
              );
              const nextSlides = (remoteUpdates.settings.theme.heroSlides ?? INITIAL_HERO_SLIDES).map(
                (s) => {
                  if (s.imageUrl && s.imageUrl.trim().length > 0) return s;
                  const fallbackImg = prevSlidesById.get(s.id) || seedSlidesById.get(s.id) || '';
                  if (fallbackImg) {
                    recoveredSettingsImage = true;
                    return { ...s, imageUrl: fallbackImg };
                  }
                  return s;
                }
              );

              remoteUpdates.settings = {
                ...remoteUpdates.settings,
                theme: {
                  ...remoteUpdates.settings.theme,
                  brandLogoUrl: safeBrandLogoUrl,
                  adminLogoUrl: safeAdminLogoUrl,
                  mapPinLogoUrl: safeMapPinLogoUrl,
                  heroSlides: nextSlides,
                },
              };
            }

            let recoveredMenuImage = false;
            if (remoteUpdates.menuItems) {
              const prevMenuById = new Map(prev.menuItems.map((m) => [m.id, m.image]));
              const seedMenuById = new Map(INITIAL_MENU_ITEMS.map((m) => [m.id, m.image]));
              remoteUpdates.menuItems = remoteUpdates.menuItems.map((m) => {
                if (m.image && m.image.trim().length > 0) return m;
                const fallbackImg = prevMenuById.get(m.id) || seedMenuById.get(m.id);
                if (fallbackImg) {
                  recoveredMenuImage = true;
                  return { ...m, image: fallbackImg };
                }
                return m;
              });
            }

            if (remoteUpdates.organizedEvents) {
              const prevEvById = new Map(prev.organizedEvents.map((e) => [e.id, e.image]));
              const seedEvById = new Map(INITIAL_ORGANIZED_EVENTS.map((e) => [e.id, e.image]));
              remoteUpdates.organizedEvents = remoteUpdates.organizedEvents.map((e) =>
                e.image && e.image.trim().length > 0
                  ? e
                  : { ...e, image: prevEvById.get(e.id) || seedEvById.get(e.id) || '' }
              );
            }

            if (remoteUpdates.foodExhibitionConfig) {
              const cfg = remoteUpdates.foodExhibitionConfig;
              remoteUpdates.foodExhibitionConfig = {
                ...cfg,
                heroImage:
                  cfg.heroImage?.trim() ||
                  prev.foodExhibitionConfig.heroImage ||
                  INITIAL_FOOD_EXHIBITION_CONFIG.heroImage,
                cateringHeroImage:
                  cfg.cateringHeroImage?.trim() ||
                  prev.foodExhibitionConfig.cateringHeroImage ||
                  INITIAL_FOOD_EXHIBITION_CONFIG.cateringHeroImage,
              };
            }

            const merged: PersistedData = hasAnyRemoteChange
              ? { ...prev, ...remoteUpdates }
              : prev;
            const normalizedPayloads = buildModulePayloads(merged);

            if (isInitialHydration) {
              ALL_WORKSPACE_MODULE_KEYS.forEach((k) => {
                if (!quotaPausedRef.current) {
                  if (k === 'settings' && recoveredSettingsImage) return;
                  if (k === 'menu' && recoveredMenuImage) return;
                }
                lastSyncedHashesRef.current[k] = fingerprintPayload(normalizedPayloads[k]);
              });
              lastStoreConfigHashRef.current = fingerprintPayload({
                storeName: merged.settings.upiPayeeName || 'One More Scoop',
                tagline:
                  merged.settings.theme.heroTagline ||
                  merged.settings.heroHeadline ||
                  'One More Scoop Renukoot',
                primaryColor: merged.settings.theme.primaryColor,
                secondaryColor: merged.settings.theme.secondaryColor,
                heroOverlayPreset:
                  merged.settings.theme.heroOverlayPreset ?? 'chocolate-vignette',
                heroOverlayOpacity: merged.settings.theme.heroOverlayOpacity ?? 68,
                heroAutoplaySeconds: merged.settings.theme.heroAutoplaySeconds ?? 6,
                outletCount: merged.outlets.length,
              });
              cloudHydratedRef.current = true;
            } else {
              touchedRemoteKeys.forEach((k) => {
                if (!quotaPausedRef.current) {
                  if (k === 'settings' && recoveredSettingsImage) return;
                  if (k === 'menu' && recoveredMenuImage) return;
                }
                lastSyncedHashesRef.current[k] = fingerprintPayload(normalizedPayloads[k]);
              });
            }

            return hasAnyRemoteChange ? merged : prev;
          });
        })();
      },
      (error) => {
        if (isQuotaExceededError(error)) {
          quotaPausedRef.current = true;
          return;
        }
        handleFirestoreError(error, OperationType.LIST, 'workspaceModules');
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [authReady, firebaseUid, isAuthorizedAdmin]);

  // 1a. Live Real-Time Per-Order Cloud Listener (/orders/{orderId})
  // Enables concurrent outlets + Admin/POS updates AND lets signed-in Customers see live edited orders
  useEffect(() => {
    if (!authReady || !firebaseUid) {
      setLiveCloudOrders([]);
      return;
    }

    const canListenAsCustomer = !isAuthorizedAdmin && firebaseEmailVerified;
    if (!isAuthorizedAdmin && !canListenAsCustomer) {
      setLiveCloudOrders([]);
      return;
    }

    const ordersRef = collection(db, 'orders');
    const ordersQuery = isAuthorizedAdmin
      ? lockedOutletId
        ? query(ordersRef, where('outletId', '==', lockedOutletId), limit(60))
        : query(ordersRef, orderBy('updatedAt', 'desc'), limit(60))
      : query(ordersRef, where('createdByUid', '==', firebaseUid), limit(50));

    const parseFirestoreOrderDoc = (v: Record<string, unknown>): Order | null => {
      if (typeof v.orderId !== 'string' || typeof v.outletId !== 'string') return null;
      const rawItems = Array.isArray(v.items) ? v.items : [];
      const items: OrderItem[] = rawItems
        .filter((it): it is Record<string, unknown> => Boolean(it && typeof it === 'object'))
        .map((it) => ({
          menuItemId: String(it.menuItemId ?? ''),
          name: String(it.name ?? 'Menu Item'),
          qty: Math.max(1, Number(it.qty) || 1),
          unitPrice: Math.max(0, Number(it.unitPrice) || 0),
          ...(typeof it.notes === 'string' && it.notes ? { notes: it.notes } : {}),
        }));
      return {
        id: v.orderId,
        outletId: v.outletId,
        channel: (v.channel as OrderChannel) ?? 'Walk-in POS',
        fulfillment: (v.fulfillment as FulfillmentMode) ?? 'pickup',
        customerName: String(v.customerName ?? 'Walk-in Guest'),
        customerPhone:
          typeof v.customerPhone === 'string' && v.customerPhone ? v.customerPhone : undefined,
        address: typeof v.address === 'string' && v.address ? v.address : undefined,
        itemsSummary: String(v.itemsSummary ?? ''),
        items,
        promoCode: typeof v.promoCode === 'string' && v.promoCode ? v.promoCode : undefined,
        pointsRedeemed:
          typeof v.pointsRedeemed === 'number' && v.pointsRedeemed > 0
            ? v.pointsRedeemed
            : undefined,
        loyaltyDiscount:
          typeof v.loyaltyDiscount === 'number' && v.loyaltyDiscount > 0
            ? v.loyaltyDiscount
            : undefined,
        total: Math.max(0, Number(v.total) || 0),
        status: (v.status as OrderStatus) ?? 'Preparing',
        createdAt:
          typeof v.createdAtIso === 'string' && v.createdAtIso
            ? v.createdAtIso
            : new Date().toISOString(),
        prepMinutesElapsed: Math.max(0, Number(v.prepMinutesElapsed) || 1),
        paymentMethod: (v.paymentMethod as Order['paymentMethod']) ?? 'UPI',
        ...(typeof v.cancelledAtIso === 'string' && v.cancelledAtIso
          ? { cancelledAtIso: v.cancelledAtIso }
          : {}),
        ...(typeof v.cancelledBy === 'string' && v.cancelledBy
          ? { cancelledBy: v.cancelledBy }
          : {}),
        ...(typeof v.cancelReason === 'string' && v.cancelReason
          ? { cancelReason: v.cancelReason }
          : {}),
        ...(typeof v.lastEditedAtIso === 'string' && v.lastEditedAtIso
          ? { lastEditedAtIso: v.lastEditedAtIso }
          : {}),
        ...(typeof v.lastEditedBy === 'string' && v.lastEditedBy
          ? { lastEditedBy: v.lastEditedBy }
          : {}),
        ...(typeof v.reprintCount === 'number' && v.reprintCount > 0
          ? { reprintCount: v.reprintCount }
          : {}),
        ...(Array.isArray(v.editHistory) && v.editHistory.length > 0
          ? {
              editHistory: (v.editHistory as Record<string, unknown>[])
                .filter((eh) => Boolean(eh && typeof eh === 'object'))
                .map((eh) => ({
                  atIso: String(eh.atIso ?? ''),
                  by: String(eh.by ?? 'Staff'),
                  summary: String(eh.summary ?? ''),
                  prevTotal: Number(eh.prevTotal) || 0,
                  nextTotal: Number(eh.nextTotal) || 0,
                })),
            }
          : {}),
        ...(typeof v.modifyWindowMinutes === 'number' && v.modifyWindowMinutes > 0
          ? { modifyWindowMinutes: v.modifyWindowMinutes }
          : {}),
        ...(typeof v.modifyDeadlineIso === 'string' && v.modifyDeadlineIso
          ? { modifyDeadlineIso: v.modifyDeadlineIso }
          : {}),
        ...(v.modifyLocked === true ? { modifyLocked: true } : {}),
        ...(typeof v.modifyLockedAtIso === 'string' && v.modifyLockedAtIso
          ? { modifyLockedAtIso: v.modifyLockedAtIso }
          : {}),
        ...(v.isMorningPreOrder === true ? { isMorningPreOrder: true } : {}),
        ...(typeof v.preOrderOpenAtIso === 'string' && v.preOrderOpenAtIso
          ? { preOrderOpenAtIso: v.preOrderOpenAtIso }
          : {}),
        ...(typeof v.preOrderConfirmedAtIso === 'string' && v.preOrderConfirmedAtIso
          ? { preOrderConfirmedAtIso: v.preOrderConfirmedAtIso }
          : {}),
        ...(typeof v.preOrderConfirmedBy === 'string' && v.preOrderConfirmedBy
          ? { preOrderConfirmedBy: v.preOrderConfirmedBy }
          : {}),
      };
    };

    const unsubscribeOrders = onSnapshot(
      ordersQuery,
      (snapshot) => {
        const parsed = snapshot.docs
          .map((d) => parseFirestoreOrderDoc(d.data() as Record<string, unknown>))
          .filter((o): o is Order => Boolean(o));

        setLiveCloudOrders(parsed);
      },
      (error) => {
        if (isQuotaExceededError(error)) {
          quotaPausedRef.current = true;
          return;
        }
        // Gracefully stay operational on workspaceModules fallback if upgraded /orders rules are not yet published
        console.warn('Live /orders stream waiting for updated Firestore rules:', error);
      }
    );

    return () => unsubscribeOrders();
  }, [authReady, firebaseUid, firebaseEmailVerified, isAuthorizedAdmin, lockedOutletId]);

  // 1b. One-Time Cloud Hydration for Food Licences, Certifications & Awards (/trustCredentials)
  // Uses one-time getDocs (instead of continuous onSnapshot on large PDF docs) to conserve Firestore quota.
  useEffect(() => {
    if (!authReady || !firebaseUid || !isAuthorizedAdmin) return;
    let active = true;

    const baselineIds = new Set(INITIAL_TRUST_CREDENTIALS.map((c) => c.id));
    const baselineOrder = new Map(INITIAL_TRUST_CREDENTIALS.map((c, idx) => [c.id, idx]));

    const loadTrustCredentialsOnce = async () => {
      // Reuse in-memory session cache to avoid re-reading heavy base64 PDF trustCredentials docs
      if (
        adminTrustCredsCache &&
        Date.now() - adminTrustCredsCache.fetchedAtMs < TRUST_CREDENTIALS_CACHE_TTL_MS
      ) {
        const cachedCreds = adminTrustCredsCache.creds;
        if (!active || cachedCreds.length === 0) return;
        const deletedIds = getDeletedCredentialIds();
        setData((prev) => {
          const mergedMap = new Map<string, TrustCredential>();
          cachedCreds.forEach((c) => {
            if (!deletedIds.has(c.id)) mergedMap.set(c.id, c);
          });
          prev.trustCredentials.forEach((c) => {
            if (
              !mergedMap.has(c.id) &&
              !deletedIds.has(c.id) &&
              (pendingLocalCredIdsRef.current.has(c.id) || !baselineIds.has(c.id))
            ) {
              mergedMap.set(c.id, c);
            }
          });
          return {
            ...prev,
            trustCredentials: Array.from(mergedMap.values()),
          };
        });
        return;
      }
      try {
        const qCreds = query(collection(db, 'trustCredentials'), limit(25));
        const snapshot = await getDocs(qCreds);
        if (!active) return;

        const remoteCreds: TrustCredential[] = snapshot.docs.map((d) => {
          const v = d.data() as Record<string, unknown>;
          pendingLocalCredIdsRef.current.delete(d.id);
          return {
            id: d.id,
            title: String(v.title ?? ''),
            category: (v.category as TrustCredential['category']) ?? 'Food Licence',
            registrationNo: String(v.registrationNo ?? ''),
            issuingAuthority: String(v.issuingAuthority ?? ''),
            issueDate: String(v.issueDate ?? ''),
            validUntil: String(v.validUntil ?? 'Lifetime'),
            description: String(v.description ?? ''),
            verified: Boolean(v.verified),
            showOnLandingPage: Boolean(v.showOnLandingPage),
            featuredOnHome: typeof v.featuredOnHome === 'boolean' ? v.featuredOnHome : false,
            pdfDataUrl: typeof v.pdfDataUrl === 'string' && v.pdfDataUrl ? v.pdfDataUrl : undefined,
            pdfFileName: typeof v.pdfFileName === 'string' && v.pdfFileName ? v.pdfFileName : undefined,
            pdfSizeKb: typeof v.pdfSizeKb === 'number' ? v.pdfSizeKb : undefined,
            uploadedAt: typeof v.uploadedAt === 'string' && v.uploadedAt ? v.uploadedAt : undefined,
          };
        });
        adminTrustCredsCache = { creds: remoteCreds, fetchedAtMs: Date.now() };

        const remoteIds = new Set(remoteCreds.map((c) => c.id));
        const deletedIds = getDeletedCredentialIds();
        const hasBaselineInRemote = remoteCreds.some((c) => baselineIds.has(c.id));
        const alreadySeededLocally = (() => {
          try {
            return localStorage.getItem(CRED_SEEDED_KEY) === '1';
          } catch {
            return false;
          }
        })();

        const missingBaseline: TrustCredential[] =
          !hasBaselineInRemote && !alreadySeededLocally && !quotaPausedRef.current
            ? INITIAL_TRUST_CREDENTIALS.filter(
                (b) => !remoteIds.has(b.id) && !deletedIds.has(b.id)
              )
            : [];

        if (missingBaseline.length > 0) {
          missingBaseline.forEach((b) => syncCredRef.current(b));
        }
        if (hasBaselineInRemote || missingBaseline.length > 0) {
          try {
            localStorage.setItem(CRED_SEEDED_KEY, '1');
          } catch {
            // ignore
          }
        }

        if (snapshot.empty && missingBaseline.length === 0) {
          return;
        }

        setData((prev) => {
          const mergedMap = new Map<string, TrustCredential>();
          remoteCreds.forEach((c) => {
            if (!deletedIds.has(c.id)) mergedMap.set(c.id, c);
          });
          missingBaseline.forEach((b) => {
            if (!mergedMap.has(b.id)) mergedMap.set(b.id, b);
          });
          prev.trustCredentials.forEach((c) => {
            if (
              !mergedMap.has(c.id) &&
              !deletedIds.has(c.id) &&
              (pendingLocalCredIdsRef.current.has(c.id) || !baselineIds.has(c.id))
            ) {
              mergedMap.set(c.id, c);
            }
          });

          const sorted = Array.from(mergedMap.values()).sort((a, b) => {
            const aIsBase = baselineOrder.has(a.id);
            const bIsBase = baselineOrder.has(b.id);
            if (!aIsBase && bIsBase) return -1;
            if (aIsBase && !bIsBase) return 1;
            if (aIsBase && bIsBase) {
              return (baselineOrder.get(a.id) ?? 0) - (baselineOrder.get(b.id) ?? 0);
            }
            return b.id.localeCompare(a.id);
          });

          return {
            ...prev,
            trustCredentials: sorted,
          };
        });
      } catch (error) {
        if (isQuotaExceededError(error)) {
          quotaPausedRef.current = true;
          return;
        }
        handleFirestoreError(error, OperationType.LIST, 'trustCredentials');
      }
    };

    void loadTrustCredentialsOnce();

    return () => {
      active = false;
    };
  }, [authReady, firebaseUid, isAuthorizedAdmin]);

  // 1c. Public Read-Only Storefront Hydration (Zero writes, safe for unauthenticated website visitors)
  useEffect(() => {
    if (!authReady || isAuthorizedAdmin) return;
    let active = true;

    const loadPublicStorefrontData = async (forceFresh = false) => {
      if (
        !forceFresh &&
        publicStorefrontCache &&
        Date.now() - publicStorefrontCache.fetchedAtMs < PUBLIC_STOREFRONT_CACHE_TTL_MS
      ) {
        if (active) {
          setData((prev) => ({
            ...prev,
            ...publicStorefrontCache!.updates,
          }));
        }
        return;
      }

      const publicKeys: WorkspaceModuleKey[] = [
        'settings',
        'menu',
        'outlets',
        'catering',
        'reviews',
      ];

      const remoteUpdates: Partial<PersistedData> = {};
      let hasAnyUpdate = false;

      await Promise.all(
        publicKeys.map(async (key) => {
          try {
            const ref = doc(db, 'workspaceModules', key);
            // Always bypass stale IndexedDB/local cache for menu so mobile customers
            // immediately see newly added products and public cloud images.
            const snap =
              key === 'menu'
                ? await getDocFromServer(ref).catch(() => getDoc(ref))
                : await getDoc(ref);
            if (!snap.exists()) return;
            const docData = snap.data() as { payload?: Record<string, unknown> };
            if (!docData.payload) return;
            const p = await hydrateMediaAssetsFromCloud(docData.payload);

            hasAnyUpdate = true;
            switch (key) {
              case 'outlets':
                if (Array.isArray(p.outlets)) {
                  remoteUpdates.outlets = (p.outlets as Outlet[]).map((o) => {
                    const seedO = INITIAL_OUTLETS.find((s) => s.id === o.id);
                    const nextMapsUrl =
                      o.id === 'outlet-01' && (!o.mapsUrl || o.mapsUrl === LEGACY_FLAGSHIP_GOOGLE_MAPS_URL)
                        ? FLAGSHIP_GOOGLE_MAPS_URL
                        : (o.mapsUrl ?? seedO?.mapsUrl);
                    return {
                      ...o,
                      coordinates: o.coordinates ?? seedO?.coordinates,
                      mapsUrl: nextMapsUrl,
                      showOnMap: o.showOnMap ?? true,
                    };
                  });
                }
                if (Array.isArray(p.serviceAreas))
                  remoteUpdates.serviceAreas = p.serviceAreas as ServiceArea[];
                break;
              case 'menu':
                if (Array.isArray(p.menuCategories))
                  remoteUpdates.menuCategories = p.menuCategories as string[];
                if (Array.isArray(p.dietaryTags))
                  remoteUpdates.dietaryTags = p.dietaryTags as string[];
                if (Array.isArray(p.menuItems))
                  remoteUpdates.menuItems = p.menuItems as MenuItem[];
                if (Array.isArray(p.mostLoved))
                  remoteUpdates.mostLoved = p.mostLoved as LovedProductRank[];
                if (Array.isArray(p.lovedCombos))
                  remoteUpdates.lovedCombos = p.lovedCombos as LovedCombo[];
                break;
              case 'catering':
                if (Array.isArray(p.bulkPackages))
                  remoteUpdates.bulkPackages = p.bulkPackages as BulkPackage[];
                if (p.cateringPricing && typeof p.cateringPricing === 'object')
                  remoteUpdates.cateringPricing = resolveCateringPricingConfig(
                    p.cateringPricing as Partial<CateringPricingConfig>
                  );
                if (Array.isArray(p.cateringTeams))
                  remoteUpdates.cateringTeams = resolveCateringTeams(
                    p.cateringTeams as CateringTeam[]
                  );
                if (Array.isArray(p.organizedEvents))
                  remoteUpdates.organizedEvents = p.organizedEvents as OrganizedEvent[];
                if (Array.isArray(p.decorItems))
                  remoteUpdates.decorItems = hydrateDecorItemsList(
                    p.decorItems as EventDecorItem[]
                  );
                if (Array.isArray(p.giftItems) && p.giftItems.length > 0)
                  remoteUpdates.giftItems = hydrateGiftItemsList(
                    p.giftItems as GiftCatalogItem[]
                  );
                if (Array.isArray(p.cakeExamples) && p.cakeExamples.length > 0)
                  remoteUpdates.cakeExamples = p.cakeExamples as CakeDesignExample[];
                if (Array.isArray(p.cakeMaterials) && p.cakeMaterials.length > 0)
                  remoteUpdates.cakeMaterials = p.cakeMaterials as CakeMaterialItem[];
                if (Array.isArray(p.lockedCakeDesigns))
                  remoteUpdates.lockedCakeDesigns = p.lockedCakeDesigns as LockedCakeDesign[];
                if (p.foodExhibitionConfig && typeof p.foodExhibitionConfig === 'object')
                  remoteUpdates.foodExhibitionConfig = {
                    ...INITIAL_FOOD_EXHIBITION_CONFIG,
                    ...(p.foodExhibitionConfig as Partial<FoodExhibitionConfig>),
                  };
                if (Array.isArray(p.exhibitionPresenters))
                  remoteUpdates.exhibitionPresenters =
                    p.exhibitionPresenters as ExhibitionPresenter[];
                if (Array.isArray(p.cateringPartnerBrands))
                  remoteUpdates.cateringPartnerBrands =
                    p.cateringPartnerBrands as CateringPartnerBrand[];
                if (Array.isArray(p.masterChefs))
                  remoteUpdates.masterChefs = p.masterChefs as MasterChefProfile[];
                if (Array.isArray(p.eventOrganisers))
                  remoteUpdates.eventOrganisers = p.eventOrganisers as EventOrganiserProfile[];
                break;
              case 'reviews':
                if (Array.isArray(p.reviews))
                  remoteUpdates.reviews = p.reviews as CustomerReview[];
                break;
              case 'settings':
                if (p.settings && typeof p.settings === 'object') {
                  const remoteSettings = p.settings as StoreSettings;
                  remoteUpdates.settings = {
                    ...INITIAL_SETTINGS,
                    ...remoteSettings,
                    theme: {
                      ...INITIAL_THEME,
                      ...(remoteSettings.theme ?? {}),
                      heroSlides: Array.isArray(remoteSettings.theme?.heroSlides)
                        ? remoteSettings.theme.heroSlides
                        : INITIAL_HERO_SLIDES,
                    },
                  };
                }
                break;
            }
          } catch {
            // Gracefully fall back to bundled/local defaults for public visitors
          }
        })
      );

      try {
        const credsSnap = await getDocs(
          query(
            collection(db, 'trustCredentials'),
            where('showOnLandingPage', '==', true),
            limit(50)
          )
        );
        if (!credsSnap.empty) {
          hasAnyUpdate = true;
          const remoteCreds: TrustCredential[] = credsSnap.docs.map((d) => {
            const v = d.data() as Record<string, unknown>;
            return {
              id: d.id,
              title: String(v.title ?? ''),
              category: (v.category as TrustCredential['category']) ?? 'Food Licence',
              registrationNo: String(v.registrationNo ?? ''),
              issuingAuthority: String(v.issuingAuthority ?? ''),
              issueDate: String(v.issueDate ?? ''),
              validUntil: String(v.validUntil ?? 'Lifetime'),
              description: String(v.description ?? ''),
              verified: Boolean(v.verified),
              showOnLandingPage: Boolean(v.showOnLandingPage),
              featuredOnHome: typeof v.featuredOnHome === 'boolean' ? v.featuredOnHome : false,
              pdfDataUrl:
                typeof v.pdfDataUrl === 'string' && v.pdfDataUrl ? v.pdfDataUrl : undefined,
              pdfFileName:
                typeof v.pdfFileName === 'string' && v.pdfFileName ? v.pdfFileName : undefined,
              pdfSizeKb: typeof v.pdfSizeKb === 'number' ? v.pdfSizeKb : undefined,
              uploadedAt:
                typeof v.uploadedAt === 'string' && v.uploadedAt ? v.uploadedAt : undefined,
            };
          });
          const baselineIds = new Set(INITIAL_TRUST_CREDENTIALS.map((c) => c.id));
          const hasBaseline = remoteCreds.some((c) => baselineIds.has(c.id));
          if (!hasBaseline && remoteCreds.length <= 2) {
            const remoteIds = new Set(remoteCreds.map((c) => c.id));
            remoteUpdates.trustCredentials = [
              ...remoteCreds,
              ...INITIAL_TRUST_CREDENTIALS.filter((b) => !remoteIds.has(b.id)),
            ];
          } else {
            remoteUpdates.trustCredentials = remoteCreds;
          }
        }
      } catch {
        // Fallback to local seed credentials if offline or quota-limited
      }

      if (hasAnyUpdate) {
        publicStorefrontCache = { updates: remoteUpdates, fetchedAtMs: Date.now() };
      }
      if (active && hasAnyUpdate) {
        setData((prev) => ({
          ...prev,
          ...remoteUpdates,
        }));
      }
    };

    void loadPublicStorefrontData(true);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void loadPublicStorefrontData(true);
    };
    const onFocus = () => {
      void loadPublicStorefrontData(true);
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      active = false;
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [authReady, isAuthorizedAdmin]);

  // 2. Automatic Debounced Delta Sync to Firebase Firestore on ANY page edit
  useEffect(() => {
    const stripOversizedMediaForLocalCache = (val: unknown, maxDataUrlChars: number): unknown => {
      if (typeof val === 'string') {
        if (val.startsWith('blob:')) return undefined;
        if (val.startsWith('data:') && val.length > maxDataUrlChars) return undefined;
        return val;
      }
      if (Array.isArray(val)) {
        return val.map((item) => stripOversizedMediaForLocalCache(item, maxDataUrlChars));
      }
      if (val && typeof val === 'object') {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
          const nextVal = stripOversizedMediaForLocalCache(v, maxDataUrlChars);
          if (nextVal !== undefined) out[k] = nextVal;
        }
        return out;
      }
      return val;
    };

    const serializable: PersistedData = {
      ...data,
      organizedEvents: data.organizedEvents.map((ev) =>
        ev.videoUrl?.startsWith('blob:')
          ? { ...ev, videoUrl: undefined, videoMeta: undefined }
          : ev
      ),
    };

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(serializable));
    } catch {
      // Browser localStorage (~5 MB cap) is tight — free legacy & auxiliary media cache keys first
      try {
        localStorage.removeItem(LEGACY_STORAGE_KEY);
      } catch {
        // ignore
      }
      pruneLocalMediaCache(0);

      // Tier 2: Strip heavy PDF & video/audio base64 blobs from localStorage cache
      // (Live state & Firebase Firestore retain all PDFs/images/videos cleanly in separate docs)
      try {
        const compactTier2: PersistedData = {
          ...serializable,
          organizedEvents: serializable.organizedEvents.map((ev) =>
            ev.videoUrl?.startsWith('data:')
              ? { ...ev, videoUrl: undefined, videoMeta: undefined }
              : ev
          ),
          trustCredentials: serializable.trustCredentials.map((c) => ({
            ...c,
            pdfDataUrl: undefined,
          })),
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(compactTier2));
      } catch {
        // Tier 3: Keep all orders, settings, menus, customers & text cached locally,
        // and omit large base64 images (>32KB) from the offline localStorage mirror only
        // (Firebase Firestore continues storing & syncing all full images safely).
        try {
          const compactTier3 = stripOversizedMediaForLocalCache(serializable, 32_000);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(compactTier3));
        } catch {
          // Even if browser storage is locked/private mode, keep live memory & Firestore sync working silently
        }
      }
    }

    if (
      !authReady ||
      !firebaseUid ||
      !isAuthorizedAdmin ||
      !cloudHydratedRef.current ||
      quotaPausedRef.current
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      void syncDirtyRef.current();
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [data, authReady, firebaseUid, isAuthorizedAdmin]);

  // 2b. Flush pending changes immediately on Sign Out, tab hide, or page unload
  useEffect(() => {
    const handleBeforeSignOut = (ev: Event) => {
      const customEv = ev as CustomEvent<{ flushes?: Promise<unknown>[] }>;
      if (customEv.detail?.flushes) {
        customEv.detail.flushes.push(syncDirtyRef.current());
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void syncDirtyRef.current();
      }
    };
    const handlePageHide = () => {
      void syncDirtyRef.current();
    };

    window.addEventListener('oms-before-signout', handleBeforeSignOut);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('oms-before-signout', handleBeforeSignOut);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    setRuntimeGoogleBucketConfig(data.settings.googleBucketConfig ?? null);
  }, [data.settings.googleBucketConfig]);

  useEffect(() => {
    const onBucketWarning = (ev: Event) => {
      const detail = (ev as CustomEvent<{ message?: string }>).detail;
      if (detail?.message) {
        setToastMessage(detail.message);
      }
    };
    window.addEventListener('oms:google-bucket-warning', onBucketWarning);
    return () => window.removeEventListener('oms:google-bucket-warning', onBucketWarning);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 3200);
    return () => clearTimeout(t);
  }, [toastMessage]);

  const allowedModulesForActiveRole = useMemo<ModuleId[]>(() => {
    if (activeRole === 'Store Owner') return ALL_MODULE_IDS;
    const configured = data.rolePermissions[activeRole];
    return configured && configured.length > 0 ? configured : ['overview'];
  }, [activeRole, data.rolePermissions]);

  const syncAdminTabToHash = (mod: ModuleId) => {
    if (typeof window === 'undefined') return;
    const hash = window.location.hash.trim().toLowerCase();
    if (!hash.startsWith('#/admin') && !hash.startsWith('#/oms-console')) return;
    const nextHash = `#/admin?tab=${encodeURIComponent(mod)}`;
    if (window.location.hash !== nextHash) {
      try {
        window.history.replaceState(null, '', nextHash);
      } catch {
        // ignore restricted history environments
      }
    }
  };

  useEffect(() => {
    const onHashChange = () => {
      const hash = window.location.hash.trim();
      const match = hash.match(/^#\/(?:admin|oms-console)(?:\?([^#]*))?/i);
      if (!match || !match[1]) return;
      const tabParam = new URLSearchParams(match[1]).get('tab');
      if (tabParam && ALL_MODULE_IDS.includes(tabParam as ModuleId)) {
        setActiveModuleState(tabParam as ModuleId);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const setActiveModule = (mod: ModuleId) => {
    if (!allowedModulesForActiveRole.includes(mod)) {
      showToast(`"${activeRole}" role does not have permission for this module`);
      return;
    }
    if (mod === 'storefront-preview') {
      setStorefrontSection('home');
      setStorefrontNavNonce((n) => n + 1);
    }
    setActiveModuleState(mod);
    syncAdminTabToHash(mod);
  };

  const openCustomPage = (pageId: string) => {
    if (!allowedModulesForActiveRole.includes('custom-page') && !allowedModulesForActiveRole.includes('page-builder')) {
      showToast(`"${activeRole}" role does not have permission for custom studio pages`);
      return;
    }
    setSelectedCustomPageId(pageId);
    setActiveModuleState('custom-page');
    syncAdminTabToHash('custom-page');
  };

  const openStorefrontSection = (sec: StorefrontSection) => {
    if (!allowedModulesForActiveRole.includes('storefront-preview')) {
      showToast(`"${activeRole}" role does not have permission to view Live Storefront`);
      return;
    }
    setStorefrontSection(sec);
    setStorefrontNavNonce((n) => n + 1);
    setActiveModuleState('storefront-preview');
    syncAdminTabToHash('storefront-preview');
  };

  const setActiveRole = (role: string, options?: { silent?: boolean }) => {
    setActiveRoleState(role);
    const nextAllowed =
      role === 'Store Owner' ? ALL_MODULE_IDS : (data.rolePermissions[role] ?? ['overview']);
    if (!nextAllowed.includes(activeModule)) {
      const fallback = nextAllowed[0] ?? 'overview';
      setActiveModuleState(fallback);
      syncAdminTabToHash(fallback);
    }
    if (!options?.silent) {
      showToast(`Switched active view to ${role}`);
    }
  };

  // Merge atomic live cloud /orders documents with workspace/seed orders (freshest edit wins)
  const mergedOrders = useMemo<Order[]>(() => {
    const pickNewerOrder = (current: Order | undefined, incoming: Order): Order => {
      if (!current) return incoming;
      if (incoming.status === 'Cancelled' && current.status !== 'Cancelled') return incoming;
      if (current.status === 'Cancelled' && incoming.status !== 'Cancelled') return current;

      const currEditMs = current.lastEditedAtIso ? Date.parse(current.lastEditedAtIso) : 0;
      const incEditMs = incoming.lastEditedAtIso ? Date.parse(incoming.lastEditedAtIso) : 0;
      if (!Number.isNaN(currEditMs) && !Number.isNaN(incEditMs) && currEditMs !== incEditMs) {
        return incEditMs > currEditMs ? incoming : current;
      }

      const currHistLen = current.editHistory?.length ?? 0;
      const incHistLen = incoming.editHistory?.length ?? 0;
      if (currHistLen !== incHistLen) {
        return incHistLen > currHistLen ? incoming : current;
      }

      return {
        ...current,
        ...incoming,
        modifyWindowMinutes: current.modifyWindowMinutes ?? incoming.modifyWindowMinutes,
        modifyDeadlineIso: current.modifyDeadlineIso ?? incoming.modifyDeadlineIso,
        modifyLocked: Boolean(current.modifyLocked || incoming.modifyLocked) || undefined,
        modifyLockedAtIso: current.modifyLockedAtIso ?? incoming.modifyLockedAtIso,
        reprintCount: Math.max(current.reprintCount ?? 0, incoming.reprintCount ?? 0) || undefined,
      };
    };

    const byId = new Map<string, Order>();
    data.orders.forEach((o) => {
      byId.set(o.id, pickNewerOrder(byId.get(o.id), o));
    });
    liveCloudOrders.forEach((o) => {
      byId.set(o.id, pickNewerOrder(byId.get(o.id), o));
    });
    return Array.from(byId.values())
      .map((o) => hydrateOrderLockMetadata(o, data.settings))
      .sort((a, b) => {
        const ta = new Date(a.createdAt).getTime();
        const tb = new Date(b.createdAt).getTime();
        if (!Number.isNaN(ta) && !Number.isNaN(tb) && tb !== ta) return tb - ta;
        return b.id.localeCompare(a.id);
      });
  }, [data.orders, liveCloudOrders, data.settings]);

  // Normalize ingredients with complete per-outlet stock buckets across all active branches
  const normalizedIngredients = useMemo<Ingredient[]>(() => {
    return data.ingredients.map((ing) => {
      const outletStocks = resolveOutletStocks(ing, data.outlets);
      const scopedStock =
        selectedOutletId === 'all'
          ? computeTotalOutletStock(outletStocks, data.outlets)
          : (outletStocks[selectedOutletId] ?? ing.stockQty);
      return {
        ...ing,
        outletStocks,
        stockQty: scopedStock,
      };
    });
  }, [data.ingredients, data.outlets, selectedOutletId]);

  const activeOutlet = useMemo(() => {
    if (selectedOutletId === 'all') return null;
    return data.outlets.find((o) => o.id === selectedOutletId) ?? data.outlets[0];
  }, [data.outlets, selectedOutletId]);

  const pendingKitchenCount = useMemo(() => {
    const baseQueueOffset = selectedOutletId === 'outlet-01' ? 9 : selectedOutletId === 'all' ? 14 : 4;
    const activeOrdersInQueue = mergedOrders.filter(
      (o) =>
        (selectedOutletId === 'all' || o.outletId === selectedOutletId) &&
        (o.status === 'Queued' || o.status === 'Preparing' || o.status === 'Ready')
    ).length;
    return baseQueueOffset + activeOrdersInQueue;
  }, [mergedOrders, selectedOutletId]);

  const pendingBulkCount = useMemo(
    () => data.bulkInquiries.filter((b) => b.status === 'New Inquiry' || b.status === 'Quoted').length,
    [data.bulkInquiries]
  );

  const lowStockCount = useMemo(
    () =>
      data.ingredients.filter((i) =>
        isIngredientLowForScope(i, selectedOutletId, data.outlets)
      ).length,
    [data.ingredients, selectedOutletId, data.outlets]
  );

  const buildOrderFirestorePayload = (order: Order, uid: string) => {
    const cleanItems = order.items.slice(0, 50).map((it) => ({
      menuItemId: String(it.menuItemId || 'item').slice(0, 80),
      name: String(it.name || 'Menu Item').slice(0, 120),
      qty: Math.max(1, Math.min(200, Math.round(Number(it.qty) || 1))),
      unitPrice: Math.max(0, Math.min(1000000, Number(it.unitPrice) || 0)),
      ...(it.notes ? { notes: String(it.notes).slice(0, 800) } : {}),
    }));
    const rawCreatedIso = normalizeLegacyOrderTimestamp(order.createdAt || '', order.id);
    const safeCreatedAtIso = (
      rawCreatedIso.trim().length >= 10 ? rawCreatedIso.trim() : new Date().toISOString()
    ).slice(0, 40);

    const payload: Record<string, unknown> = {
      orderId: order.id.slice(0, 40),
      outletId: order.outletId.slice(0, 64),
      channel: order.channel,
      fulfillment: order.fulfillment,
      customerName: (order.customerName.trim() || 'Walk-in Guest').slice(0, 120),
      itemsSummary: (order.itemsSummary.trim() || cleanItems.map((i) => i.name).join(', ')).slice(
        0,
        500
      ),
      items: cleanItems.length > 0 ? cleanItems : [{ menuItemId: 'pos', name: 'Order Item', qty: 1, unitPrice: order.total }],
      total: Math.max(0, Math.min(10000000, Number(order.total) || 0)),
      status: order.status,
      paymentMethod: order.paymentMethod,
      createdAtIso: safeCreatedAtIso,
      prepMinutesElapsed: Math.max(0, Math.min(1440, Number(order.prepMinutesElapsed) || 1)),
      createdByUid: uid,
      updatedByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (order.customerPhone && order.customerPhone.trim()) {
      payload.customerPhone = order.customerPhone.trim().slice(0, 30);
    }
    if (order.address && order.address.trim()) {
      payload.address = order.address.trim().slice(0, 300);
    }
    if (order.promoCode && order.promoCode.trim()) {
      payload.promoCode = order.promoCode.trim().slice(0, 40);
    }
    if (typeof order.pointsRedeemed === 'number' && order.pointsRedeemed > 0) {
      payload.pointsRedeemed = Math.min(1000000, Math.round(order.pointsRedeemed));
    }
    if (typeof order.loyaltyDiscount === 'number' && order.loyaltyDiscount > 0) {
      payload.loyaltyDiscount = Math.min(1000000, Math.round(order.loyaltyDiscount));
    }
    if (order.cancelledAtIso) {
      payload.cancelledAtIso = order.cancelledAtIso.slice(0, 40);
    }
    if (order.cancelledBy) {
      payload.cancelledBy = order.cancelledBy.slice(0, 120);
    }
    if (order.cancelReason) {
      payload.cancelReason = order.cancelReason.slice(0, 240);
    }
    if (order.lastEditedAtIso) {
      payload.lastEditedAtIso = order.lastEditedAtIso.slice(0, 40);
    }
    if (order.lastEditedBy) {
      payload.lastEditedBy = order.lastEditedBy.slice(0, 120);
    }
    if (typeof order.reprintCount === 'number' && order.reprintCount > 0) {
      payload.reprintCount = Math.min(10000, Math.round(order.reprintCount));
    }
    if (order.editHistory && order.editHistory.length > 0) {
      payload.editHistory = order.editHistory.slice(0, 30).map((eh) => ({
        atIso: String(eh.atIso ?? '').slice(0, 40),
        by: String(eh.by ?? 'Staff').slice(0, 80),
        summary: String(eh.summary ?? '').slice(0, 160),
        prevTotal: Math.max(0, Number(eh.prevTotal) || 0),
        nextTotal: Math.max(0, Number(eh.nextTotal) || 0),
      }));
    }
    if (typeof order.modifyWindowMinutes === 'number' && order.modifyWindowMinutes > 0) {
      payload.modifyWindowMinutes = Math.min(180, Math.round(order.modifyWindowMinutes));
    }
    if (order.modifyDeadlineIso) {
      payload.modifyDeadlineIso = order.modifyDeadlineIso.slice(0, 40);
    }
    if (order.modifyLocked === true) {
      payload.modifyLocked = true;
    }
    if (order.modifyLockedAtIso) {
      payload.modifyLockedAtIso = order.modifyLockedAtIso.slice(0, 40);
    }
    if (order.isMorningPreOrder === true) {
      payload.isMorningPreOrder = true;
    }
    if (order.preOrderOpenAtIso) {
      payload.preOrderOpenAtIso = order.preOrderOpenAtIso.slice(0, 40);
    }
    if (order.preOrderConfirmedAtIso) {
      payload.preOrderConfirmedAtIso = order.preOrderConfirmedAtIso.slice(0, 40);
    }
    if (order.preOrderConfirmedBy) {
      payload.preOrderConfirmedBy = order.preOrderConfirmedBy.slice(0, 120);
    }
    return payload;
  };

  const syncOrderDocToFirestore = (order: Order) => {
    if (!firebaseUser || quotaPausedRef.current) return;
    const docId = toFirestoreOrderDocId(order.id);
    const payload = buildOrderFirestorePayload(order, firebaseUser.uid);
    void setDoc(doc(db, 'orders', docId), payload).catch((err) => {
      if (isQuotaExceededError(err)) {
        quotaPausedRef.current = true;
        return;
      }
      console.warn(`Atomic /orders/${docId} write skipped (using workspace sync):`, err);
    });
  };

  const syncUpdatedOrderToFirestore = (order: Order, includeCancelFields = false) => {
    if (!firebaseUser || quotaPausedRef.current) return;
    const docId = toFirestoreOrderDocId(order.id);
    const ref = doc(db, 'orders', docId);
    const cleanItems = order.items.slice(0, 50).map((it) => ({
      menuItemId: String(it.menuItemId || 'item').slice(0, 80),
      name: String(it.name || 'Menu Item').slice(0, 120),
      qty: Math.max(1, Math.min(200, Math.round(Number(it.qty) || 1))),
      unitPrice: Math.max(0, Math.min(1000000, Number(it.unitPrice) || 0)),
      ...(it.notes ? { notes: String(it.notes).slice(0, 800) } : {}),
    }));
    const patch: Record<string, unknown> = {
      customerName: (order.customerName.trim() || 'Walk-in Guest').slice(0, 120),
      itemsSummary: (order.itemsSummary.trim() || cleanItems.map((i) => i.name).join(', ')).slice(0, 500),
      items: cleanItems.length > 0 ? cleanItems : [{ menuItemId: 'pos', name: 'Order Item', qty: 1, unitPrice: order.total }],
      total: Math.max(0, Math.min(10000000, Number(order.total) || 0)),
      status: order.status,
      paymentMethod: order.paymentMethod,
      updatedByUid: firebaseUser.uid,
      updatedAt: serverTimestamp(),
    };
    if (order.customerPhone?.trim()) {
      patch.customerPhone = order.customerPhone.trim().slice(0, 30);
    }
    if (order.promoCode?.trim()) {
      patch.promoCode = order.promoCode.trim().slice(0, 40);
    } else {
      patch.promoCode = deleteField();
    }
    if (typeof order.pointsRedeemed === 'number' && order.pointsRedeemed > 0) {
      patch.pointsRedeemed = Math.min(1000000, Math.round(order.pointsRedeemed));
    } else {
      patch.pointsRedeemed = deleteField();
    }
    if (typeof order.loyaltyDiscount === 'number' && order.loyaltyDiscount > 0) {
      patch.loyaltyDiscount = Math.min(1000000, Math.round(order.loyaltyDiscount));
    } else {
      patch.loyaltyDiscount = deleteField();
    }
    if (order.lastEditedAtIso) patch.lastEditedAtIso = order.lastEditedAtIso.slice(0, 40);
    if (order.lastEditedBy) patch.lastEditedBy = order.lastEditedBy.slice(0, 120);
    if (typeof order.reprintCount === 'number' && order.reprintCount > 0) {
      patch.reprintCount = Math.min(10000, Math.round(order.reprintCount));
    }
    if (order.editHistory && order.editHistory.length > 0) {
      patch.editHistory = order.editHistory.slice(0, 30).map((eh) => ({
        atIso: String(eh.atIso ?? '').slice(0, 40),
        by: String(eh.by ?? 'Staff').slice(0, 80),
        summary: String(eh.summary ?? '').slice(0, 160),
        prevTotal: Math.max(0, Number(eh.prevTotal) || 0),
        nextTotal: Math.max(0, Number(eh.nextTotal) || 0),
      }));
    }
    if (order.modifyLocked === true) patch.modifyLocked = true;
    if (order.modifyLockedAtIso) patch.modifyLockedAtIso = order.modifyLockedAtIso.slice(0, 40);
    if (order.preOrderConfirmedAtIso) {
      patch.preOrderConfirmedAtIso = order.preOrderConfirmedAtIso.slice(0, 40);
    }
    if (order.preOrderConfirmedBy) {
      patch.preOrderConfirmedBy = order.preOrderConfirmedBy.slice(0, 120);
    }
    if (includeCancelFields && order.status === 'Cancelled') {
      if (order.cancelledAtIso) patch.cancelledAtIso = order.cancelledAtIso.slice(0, 40);
      if (order.cancelledBy) patch.cancelledBy = order.cancelledBy.slice(0, 120);
      if (order.cancelReason) patch.cancelReason = order.cancelReason.slice(0, 240);
    }

    void updateDoc(ref, patch).catch((err) => {
      if (isQuotaExceededError(err)) {
        quotaPausedRef.current = true;
        return;
      }
      const errCode = (err as { code?: string })?.code;
      if (errCode === 'not-found' && (!includeCancelFields || isStoreOwner)) {
        void setDoc(ref, buildOrderFirestorePayload(order, firebaseUser.uid)).catch((setErr) => {
          console.error(`Failed creating /orders/${docId} during update:`, setErr);
        });
        return;
      }
      console.error(`Failed syncing updated /orders/${docId} to Firestore:`, err);
    });
  };

  const syncOrderStatusToFirestore = (order: Order, nextStatus: OrderStatus) => {
    if (!firebaseUser || quotaPausedRef.current) return;
    const docId = toFirestoreOrderDocId(order.id);
    const ref = doc(db, 'orders', docId);
    void updateDoc(ref, {
      status: nextStatus,
      updatedByUid: firebaseUser.uid,
      updatedAt: serverTimestamp(),
    }).catch((err) => {
      if (isQuotaExceededError(err)) {
        quotaPausedRef.current = true;
        return;
      }
      // If this was a legacy/seed order not yet in /orders, promote it cleanly
      void setDoc(ref, buildOrderFirestorePayload({ ...order, status: nextStatus }, firebaseUser.uid)).catch(
        () => {
          // Non-fatal fallback to workspaceModules
        }
      );
    });
  };

  // Orders & POS
  const advanceOrderStatus = (orderId: string, targetStatus?: OrderStatus) => {
    const existingOrder = mergedOrders.find((o) => o.id === orderId);
    if (existingOrder?.status === 'Cancelled') {
      showToast(`${orderId} is cancelled and locked for audit tracking`);
      return;
    }
    if (targetStatus === 'Cancelled') {
      cancelOrder(orderId);
      return;
    }
    const resolvedStatus =
      targetStatus ?? (existingOrder ? STATUS_FLOW[existingOrder.status] : 'Preparing');

    setLiveCloudOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: resolvedStatus } : o))
    );
    setData((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId ? { ...o, status: resolvedStatus } : o
      ),
    }));

    if (existingOrder) {
      syncOrderStatusToFirestore(existingOrder, resolvedStatus);
    }
    showToast(`Order ${orderId} status updated`);
  };

  const isGenericWalkinName = (raw?: string): boolean => {
    const cleaned = (raw ?? '').trim().toLowerCase();
    return !cleaned || cleaned === 'walk-in guest' || cleaned.startsWith('walk-in guest (');
  };

  const resolveLoyaltyTier = (lifetimeSpend: number, points: number): Customer['tier'] =>
    resolveScoopTier(lifetimeSpend, points);

  const upsertPosCustomer: OmsContextValue['upsertPosCustomer'] = (payload) => {
    const phoneKey = normalizePhoneKey(payload.phone);
    if (phoneKey.length !== 10) return null;

    const formattedPhone = formatIndianPhoneDisplay(payload.phone);
    const cleanedName = payload.name?.trim() || '';
    let resultCustomer: Customer | null = null;

    setData((prev) => {
      const existing = prev.customers.find((c) => phonesMatch(c.phone, payload.phone));
      if (existing) {
        const updated: Customer = {
          ...existing,
          name: !isGenericWalkinName(cleanedName)
            ? cleanedName
            : existing.name || `Walk-in Guest (${phoneKey.slice(-4)})`,
          phone: existing.phone || formattedPhone,
          email: payload.email?.trim().toLowerCase() || existing.email,
          locality: payload.locality?.trim() || existing.locality,
          birthday: payload.birthday?.trim() || existing.birthday,
          avatarUrl: payload.avatarUrl || existing.avatarUrl,
          favoriteItem: payload.favoriteItem || existing.favoriteItem,
          lastVisit: 'Just now',
        };
        resultCustomer = updated;
        return {
          ...prev,
          customers: prev.customers.map((c) => (c.id === existing.id ? updated : c)),
        };
      }

      const created: Customer = {
        id: `cust-pos-${Date.now()}`,
        name: !isGenericWalkinName(cleanedName)
          ? cleanedName
          : `Walk-in Guest (${phoneKey.slice(-4)})`,
        phone: formattedPhone,
        email: payload.email?.trim().toLowerCase() || '',
        locality: payload.locality?.trim() || 'Renukoot',
        birthday: payload.birthday?.trim() || undefined,
        avatarUrl: payload.avatarUrl,
        whatsappOptIn: true,
        tier: 'Regular',
        points: 0,
        visits: 0,
        lifetimeSpend: 0,
        favoriteItem: payload.favoriteItem || 'Artisanal Gelato',
        lastVisit: 'Just now',
        source: 'POS Walk-in',
      };
      resultCustomer = created;
      return {
        ...prev,
        customers: [created, ...prev.customers],
      };
    });

    return resultCustomer;
  };

  const createPosOrder: OmsContextValue['createPosOrder'] = (payload) => {
    const effectiveOutletId = lockedOutletId ?? payload.outletId;
    const newId = buildBranchOrderId(effectiveOutletId, data.outlets, data.nextOrderSeq);
    const summary = payload.items
      .map((it) => (it.qty > 1 ? `${it.name} (${it.qty})` : it.name))
      .join(', ');
    const phoneKey = normalizePhoneKey(payload.customerPhone);
    const formattedPhone =
      phoneKey.length === 10
        ? formatIndianPhoneDisplay(payload.customerPhone)
        : payload.customerPhone?.trim() || undefined;
    const resolvedOrderCustomerName = !isGenericWalkinName(payload.customerName)
      ? payload.customerName.trim()
      : phoneKey.length === 10
        ? `Walk-in Guest (${phoneKey.slice(-4)})`
        : 'Walk-in Guest';

    const safePointsRedeemed = Math.max(0, Math.floor(payload.pointsRedeemed ?? 0));
    const safeLoyaltyDiscount = Math.max(0, Math.round(payload.loyaltyDiscount ?? 0));
    const createdNowMs = getEffectiveNowMs();
    const modifyWindowMinutes = getBillModifyFloorMinutes(data.settings.billModifyTimerMinutes);
    const parsedPreOrderOpenMs =
      payload.isMorningPreOrder && payload.preOrderOpenAtIso
        ? Date.parse(payload.preOrderOpenAtIso)
        : NaN;
    const deadlineBaseMs =
      payload.isMorningPreOrder && Number.isFinite(parsedPreOrderOpenMs) && parsedPreOrderOpenMs > createdNowMs
        ? parsedPreOrderOpenMs
        : createdNowMs;
    const modifyDeadlineIso = new Date(
      deadlineBaseMs + modifyWindowMinutes * 60_000
    ).toISOString();

    saveOrderLockSnapshot(newId, {
      modifyWindowMinutes,
      modifyDeadlineIso,
    });

    const newOrder: Order = {
      id: newId,
      outletId: effectiveOutletId,
      channel: payload.channel,
      fulfillment: payload.fulfillment ?? 'pickup',
      customerName: resolvedOrderCustomerName,
      customerPhone: formattedPhone,
      ...(payload.address?.trim() ? { address: payload.address.trim() } : {}),
      ...(payload.promoCode?.trim() ? { promoCode: payload.promoCode.trim() } : {}),
      itemsSummary: summary,
      items: payload.items,
      ...(safePointsRedeemed > 0
        ? { pointsRedeemed: safePointsRedeemed, loyaltyDiscount: safeLoyaltyDiscount }
        : {}),
      total: payload.total,
      status: payload.isMorningPreOrder ? 'Queued' : 'Preparing',
      createdAt: new Date(createdNowMs).toISOString(),
      prepMinutesElapsed: 1,
      paymentMethod: payload.paymentMethod,
      modifyWindowMinutes,
      modifyDeadlineIso,
      ...(payload.isMorningPreOrder ? { isMorningPreOrder: true } : {}),
      ...(payload.isMorningPreOrder && Number.isFinite(parsedPreOrderOpenMs)
        ? { preOrderOpenAtIso: new Date(parsedPreOrderOpenMs).toISOString() }
        : {}),
    };

    // Write individual atomic order document to Firestore (/orders/{docId}) for zero-conflict multi-outlet live sync
    syncOrderDocToFirestore(newOrder);
    setLiveCloudOrders((prev) => [newOrder, ...prev.filter((o) => o.id !== newOrder.id)]);

    setData((prev) => {
      const earnedPoints = calculateEarnedPoints(payload.total, prev.settings);
      const primaryItemName = payload.items[0]?.name || 'Artisanal Gelato';
      const targetOutlet = prev.outlets.find((o) => o.id === effectiveOutletId);

      // Deduct recipe raw materials strictly from the ordering branch's stock bucket
      const orderedNamesLower = payload.items.map((it) => ({
        name: it.name.toLowerCase(),
        qty: Math.max(1, it.qty),
      }));
      const nextIngredients = prev.ingredients.map((ing) => {
        const matchedQty = orderedNamesLower.reduce((acc, ordered) => {
          const matchesRecipe = ing.usedIn.some((u) => {
            const recipeLower = u.toLowerCase();
            return ordered.name.includes(recipeLower) || recipeLower.includes(ordered.name);
          });
          return matchesRecipe ? acc + ordered.qty : acc;
        }, 0);
        if (matchedQty <= 0) return ing;
        const currentStocks = resolveOutletStocks(ing, prev.outlets);
        const deduction = Number((matchedQty * 0.15).toFixed(1));
        const nextBranchQty = Math.max(
          0,
          Number(((currentStocks[effectiveOutletId] ?? 0) - deduction).toFixed(1))
        );
        const nextOutletStocks = {
          ...currentStocks,
          [effectiveOutletId]: nextBranchQty,
        };
        return {
          ...ing,
          outletStocks: nextOutletStocks,
          stockQty: computeTotalOutletStock(nextOutletStocks, prev.outlets),
        };
      });

      let nextCustomers = prev.customers;
      if (phoneKey.length === 10 && formattedPhone) {
        const matched = prev.customers.find((c) => phonesMatch(c.phone, formattedPhone));
        if (matched) {
          const appliedRedeem = Math.min(matched.points, safePointsRedeemed);
          const nextSpend = matched.lifetimeSpend + payload.total;
          const nextPoints = Math.max(0, matched.points - appliedRedeem) + earnedPoints;
          nextCustomers = prev.customers.map((c) =>
            c.id === matched.id
              ? {
                  ...c,
                  name:
                    !isGenericWalkinName(payload.customerName) && isGenericWalkinName(c.name)
                      ? payload.customerName.trim()
                      : c.name,
                  phone: c.phone || formattedPhone,
                  points: nextPoints,
                  visits: c.visits + 1,
                  lifetimeSpend: nextSpend,
                  tier: resolveLoyaltyTier(nextSpend, nextPoints),
                  favoriteItem: c.favoriteItem || primaryItemName,
                  lastVisit: 'Just now',
                }
              : c
          );
        } else {
          const seedBalance = Math.max(0, Math.floor(payload.startingGuestPoints ?? 0));
          const appliedRedeem = Math.min(seedBalance, safePointsRedeemed);
          const initialPoints = Math.max(0, seedBalance - appliedRedeem) + earnedPoints;
          const newCust: Customer = {
            id: `cust-pos-${Date.now()}`,
            name: resolvedOrderCustomerName,
            phone: formattedPhone,
            email: '',
            locality: targetOutlet?.name?.split('(')[0]?.trim() || 'Renukoot',
            whatsappOptIn: true,
            tier: resolveLoyaltyTier(payload.total, initialPoints),
            points: initialPoints,
            visits: 1,
            lifetimeSpend: payload.total,
            favoriteItem: primaryItemName,
            lastVisit: 'Just now',
            source: payload.channel === 'Walk-in POS' ? 'POS Walk-in' : 'Website Order',
          };
          nextCustomers = [newCust, ...prev.customers];
        }
      }

      return {
        ...prev,
        nextOrderSeq: prev.nextOrderSeq + 1,
        orders: [newOrder, ...prev.orders],
        ingredients: nextIngredients,
        customers: nextCustomers,
        outlets: prev.outlets.map((o) => {
          if (o.id !== effectiveOutletId) return o;
          const nextChannelSplit = { ...o.channelSplit };
          if (payload.channel === 'Android App') nextChannelSplit.app += 1;
          else if (payload.channel === 'Website') nextChannelSplit.web += 1;
          else nextChannelSplit.pos += 1;
          const nextWeekly = o.weeklyRevenue.map((w, idx) =>
            idx === o.weeklyRevenue.length - 1
              ? { ...w, revenue: w.revenue + payload.total, orders: w.orders + 1 }
              : w
          );
          return {
            ...o,
            baseSales: o.baseSales + payload.total,
            baseOrders: o.baseOrders + 1,
            channelSplit: nextChannelSplit,
            weeklyRevenue: nextWeekly,
          };
        }),
      };
    });
    window.setTimeout(() => void syncDirtyRef.current(), 15);
    showToast(`Created ${newId} (₹${payload.total.toLocaleString('en-IN')}) & synced live`);
    return newOrder;
  };

  const updateExistingOrder: OmsContextValue['updateExistingOrder'] = (payload) => {
    if (!isAuthorizedAdmin) {
      showToast('Security Lock: Only POS Admin can add or edit items on a bill');
      return null;
    }
    const prevOrder = mergedOrders.find((o) => o.id === payload.orderId);
    if (!prevOrder) {
      showToast(`Bill ${payload.orderId} not found`);
      return null;
    }
    if (prevOrder.status === 'Cancelled') {
      showToast(`${prevOrder.id} was cancelled and is locked for audit tracking`);
      return null;
    }
    const lockState = getOrderLockState(prevOrder, data.settings);
    if (lockState.isLocked) {
      showToast(
        `${prevOrder.id} is locked (${lockState.totalWindowMinutes} min timer ended) — View, Print & Tracking only`
      );
      return null;
    }

    const summary = payload.items
      .map((it) => (it.qty > 1 ? `${it.name} (${it.qty})` : it.name))
      .join(', ');
    const phoneKey = normalizePhoneKey(payload.customerPhone ?? prevOrder.customerPhone);
    const formattedPhone =
      phoneKey.length === 10
        ? formatIndianPhoneDisplay(payload.customerPhone ?? prevOrder.customerPhone)
        : (payload.customerPhone ?? prevOrder.customerPhone)?.trim() || undefined;
    const resolvedName =
      payload.customerName && !isGenericWalkinName(payload.customerName)
        ? payload.customerName.trim()
        : prevOrder.customerName;

    const safePointsRedeemed =
      payload.pointsRedeemed !== undefined
        ? Math.max(0, Math.floor(payload.pointsRedeemed))
        : (prevOrder.pointsRedeemed ?? 0);
    const safeLoyaltyDiscount =
      payload.loyaltyDiscount !== undefined
        ? Math.max(0, Math.round(payload.loyaltyDiscount))
        : (prevOrder.loyaltyDiscount ?? 0);

    const nowIso = new Date().toISOString();
    const editorName =
      payload.editedBy?.trim() ||
      userProfile?.displayName ||
      activeRole ||
      'POS Admin';
    const editEntry: OrderEditEntry = {
      atIso: nowIso,
      by: editorName,
      summary: summary.slice(0, 140),
      prevTotal: prevOrder.total,
      nextTotal: payload.total,
    };

    const updatedOrder: Order = {
      ...prevOrder,
      customerName: resolvedName,
      customerPhone: formattedPhone,
      itemsSummary: summary,
      items: payload.items,
      total: payload.total,
      paymentMethod: payload.paymentMethod,
      ...(payload.promoCode !== undefined
        ? { promoCode: payload.promoCode.trim() || undefined }
        : {}),
      ...(safePointsRedeemed > 0
        ? { pointsRedeemed: safePointsRedeemed, loyaltyDiscount: safeLoyaltyDiscount }
        : { pointsRedeemed: undefined, loyaltyDiscount: undefined }),
      lastEditedAtIso: nowIso,
      lastEditedBy: editorName,
      editHistory: [editEntry, ...(prevOrder.editHistory ?? [])].slice(0, 30),
    };

    const deltaTotal = payload.total - prevOrder.total;
    const prevRedeemed = prevOrder.pointsRedeemed ?? 0;

    setLiveCloudOrders((prev) => [
      updatedOrder,
      ...prev.filter((o) => o.id !== updatedOrder.id),
    ]);

    setData((prev) => {
      const prevEarned = calculateEarnedPoints(prevOrder.total, prev.settings);
      const nextEarned = calculateEarnedPoints(payload.total, prev.settings);
      const netPointsDelta = nextEarned - prevEarned - (safePointsRedeemed - prevRedeemed);

      const nextOrders = prev.orders.some((o) => o.id === updatedOrder.id)
        ? prev.orders.map((o) => (o.id === updatedOrder.id ? updatedOrder : o))
        : [updatedOrder, ...prev.orders];

      const nextCustomers =
        phoneKey.length === 10 && formattedPhone
          ? prev.customers.map((c) => {
              if (!phonesMatch(c.phone, formattedPhone)) return c;
              const nextSpend = Math.max(0, c.lifetimeSpend + deltaTotal);
              const nextPoints = Math.max(0, c.points + netPointsDelta);
              return {
                ...c,
                name:
                  !isGenericWalkinName(resolvedName) && isGenericWalkinName(c.name)
                    ? resolvedName
                    : c.name,
                points: nextPoints,
                lifetimeSpend: nextSpend,
                tier: resolveLoyaltyTier(nextSpend, nextPoints),
                lastVisit: 'Just now',
              };
            })
          : prev.customers;

      const nextOutlets =
        deltaTotal !== 0
          ? prev.outlets.map((o) => {
              if (o.id !== updatedOrder.outletId) return o;
              const nextWeekly = o.weeklyRevenue.map((w, idx) =>
                idx === o.weeklyRevenue.length - 1
                  ? { ...w, revenue: Math.max(0, w.revenue + deltaTotal) }
                  : w
              );
              return {
                ...o,
                baseSales: Math.max(0, o.baseSales + deltaTotal),
                weeklyRevenue: nextWeekly,
              };
            })
          : prev.outlets;

      return {
        ...prev,
        orders: nextOrders,
        customers: nextCustomers,
        outlets: nextOutlets,
      };
    });

    syncUpdatedOrderToFirestore(updatedOrder, false);
    window.setTimeout(() => void syncDirtyRef.current(), 15);
    showToast(
      `Updated ${updatedOrder.id} (₹${payload.total.toLocaleString('en-IN')}) — synced with zero duplicate`
    );
    return updatedOrder;
  };

  const confirmMorningPreOrder: OmsContextValue['confirmMorningPreOrder'] = (
    orderId,
    confirmedBy
  ) => {
    const cleanTargetId = orderId.startsWith('#') ? orderId : `#${orderId}`;
    const target =
      mergedOrders.find((o) => o.id === orderId || o.id === cleanTargetId) ?? null;
    if (!target) {
      showToast(`Order ${orderId} not found`);
      return false;
    }
    const nowIso = new Date().toISOString();
    const actor =
      confirmedBy?.trim() ||
      userProfile?.displayName ||
      activeRole ||
      'POS Cashier';
    const updatedOrder: Order = {
      ...target,
      preOrderConfirmedAtIso: nowIso,
      preOrderConfirmedBy: actor,
      modifyLocked: true,
      modifyLockedAtIso: nowIso,
      status: target.status === 'Queued' ? 'Preparing' : target.status,
    };
    saveOrderLockSnapshot(updatedOrder.id, {
      modifyWindowMinutes: updatedOrder.modifyWindowMinutes ?? DEFAULT_BILL_MODIFY_MINUTES,
      modifyDeadlineIso: updatedOrder.modifyDeadlineIso ?? nowIso,
      modifyLocked: true,
      modifyLockedAtIso: nowIso,
    });
    setLiveCloudOrders((prev) => [
      updatedOrder,
      ...prev.filter((o) => o.id !== updatedOrder.id),
    ]);
    setData((prev) => ({
      ...prev,
      orders: prev.orders.some((o) => o.id === updatedOrder.id)
        ? prev.orders.map((o) => (o.id === updatedOrder.id ? updatedOrder : o))
        : [updatedOrder, ...prev.orders],
    }));
    syncUpdatedOrderToFirestore(updatedOrder, false);
    window.setTimeout(() => void syncDirtyRef.current(), 15);
    showToast(`Confirmed Morning Pre-Order ${updatedOrder.id} — edit window locked.`);
    return true;
  };

  const cancelOrder: OmsContextValue['cancelOrder'] = (orderId, reason) => {
    if (!isStoreOwner || activeRole !== 'Store Owner') {
      showToast('Permission denied: Only the Store Owner can cancel a bill/order');
      return false;
    }

    const target = mergedOrders.find((o) => o.id === orderId);
    if (!target) {
      showToast(`Order ${orderId} not found`);
      return false;
    }
    if (target.status === 'Cancelled') {
      showToast(`${orderId} is already cancelled (retained in ledger)`);
      return false;
    }

    const nowIso = new Date().toISOString();
    const canceller =
      userProfile?.displayName || firebaseUser?.email || 'Store Owner';
    const cleanReason =
      reason?.trim() || 'Wrong bill cancelled by Store Owner';

    const cancelledOrder: Order = {
      ...target,
      status: 'Cancelled',
      cancelledAtIso: nowIso,
      cancelledBy: canceller,
      cancelReason: cleanReason,
    };

    setLiveCloudOrders((prev) =>
      prev.some((o) => o.id === cancelledOrder.id)
        ? prev.map((o) => (o.id === cancelledOrder.id ? cancelledOrder : o))
        : prev
    );

    const phoneKey = normalizePhoneKey(target.customerPhone);
    setData((prev) => {
      const earnedPoints = calculateEarnedPoints(target.total, prev.settings);
      const redeemedRefund = Math.max(0, target.pointsRedeemed ?? 0);

      const nextOrders = prev.orders.some((o) => o.id === cancelledOrder.id)
        ? prev.orders.map((o) => (o.id === cancelledOrder.id ? cancelledOrder : o))
        : [cancelledOrder, ...prev.orders];

      const nextCustomers =
        phoneKey.length === 10
          ? prev.customers.map((c) => {
              if (!phonesMatch(c.phone, target.customerPhone)) return c;
              const nextSpend = Math.max(0, c.lifetimeSpend - target.total);
              const nextPoints = Math.max(0, c.points - earnedPoints + redeemedRefund);
              return {
                ...c,
                points: nextPoints,
                visits: Math.max(0, c.visits - 1),
                lifetimeSpend: nextSpend,
                tier: resolveLoyaltyTier(nextSpend, nextPoints),
              };
            })
          : prev.customers;

      const nextOutlets = prev.outlets.map((o) => {
        if (o.id !== target.outletId) return o;
        const nextChannelSplit = { ...o.channelSplit };
        if (target.channel === 'Android App') nextChannelSplit.app = Math.max(0, nextChannelSplit.app - 1);
        else if (target.channel === 'Website') nextChannelSplit.web = Math.max(0, nextChannelSplit.web - 1);
        else nextChannelSplit.pos = Math.max(0, nextChannelSplit.pos - 1);

        const nextWeekly = o.weeklyRevenue.map((w, idx) =>
          idx === o.weeklyRevenue.length - 1
            ? {
                ...w,
                revenue: Math.max(0, w.revenue - target.total),
                orders: Math.max(0, w.orders - 1),
              }
            : w
        );

        return {
          ...o,
          baseSales: Math.max(0, o.baseSales - target.total),
          baseOrders: Math.max(0, o.baseOrders - 1),
          channelSplit: nextChannelSplit,
          weeklyRevenue: nextWeekly,
        };
      });

      return {
        ...prev,
        orders: nextOrders,
        customers: nextCustomers,
        outlets: nextOutlets,
      };
    });

    syncUpdatedOrderToFirestore(cancelledOrder, true);
    window.setTimeout(() => void syncDirtyRef.current(), 15);
    showToast(`Cancelled ${orderId} — full record retained for Store Owner tracking`);
    return true;
  };

  const recordOrderReprint: OmsContextValue['recordOrderReprint'] = (orderId) => {
    const target = mergedOrders.find((o) => o.id === orderId);
    if (!target) return;
    const nextCount = (target.reprintCount ?? 0) + 1;
    const updated: Order = { ...target, reprintCount: nextCount };

    setLiveCloudOrders((prev) =>
      prev.map((o) => (o.id === orderId ? updated : o))
    );
    setData((prev) => ({
      ...prev,
      orders: prev.orders.map((o) => (o.id === orderId ? updated : o)),
    }));

    if (firebaseUser && !quotaPausedRef.current) {
      const docId = toFirestoreOrderDocId(orderId);
      void updateDoc(doc(db, 'orders', docId), {
        reprintCount: nextCount,
        updatedByUid: firebaseUser.uid,
        updatedAt: serverTimestamp(),
      }).catch(() => {
        // Ignore if doc wasn't promoted yet
      });
    }
  };

  // Menu Categories, Dietary Tags & Items
  const addMenuCategory = (cat: string) => {
    const cleaned = cat.trim();
    if (!cleaned) return;
    if (data.menuCategories.some((c) => c.toLowerCase() === cleaned.toLowerCase())) {
      showToast(`Category "${cleaned}" already exists`);
      return;
    }
    setData((prev) => ({ ...prev, menuCategories: [...prev.menuCategories, cleaned] }));
    showToast(`Added menu category "${cleaned}"`);
  };

  const deleteMenuCategory = (cat: string) => {
    if (data.menuCategories.length <= 1) {
      showToast('At least one category must remain');
      return;
    }
    setData((prev) => ({
      ...prev,
      menuCategories: prev.menuCategories.filter((c) => c !== cat),
    }));
    showToast(`Removed category "${cat}"`);
  };

  const addDietaryTag = (tag: string) => {
    const cleaned = tag.trim();
    if (!cleaned) return;
    if (data.dietaryTags.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      showToast(`Dietary tag "${cleaned}" already exists`);
      return;
    }
    setData((prev) => ({ ...prev, dietaryTags: [...prev.dietaryTags, cleaned] }));
    showToast(`Added dietary tag "${cleaned}"`);
  };

  const deleteDietaryTag = (tag: string) => {
    if (data.dietaryTags.length <= 1) {
      showToast('At least one dietary tag must remain');
      return;
    }
    setData((prev) => ({
      ...prev,
      dietaryTags: prev.dietaryTags.filter((t) => t !== tag),
    }));
    showToast(`Removed dietary tag "${tag}"`);
  };

  const toggleMenuItemAvailability = (id: string) => {
    setData((prev) => ({
      ...prev,
      menuItems: prev.menuItems.map((m) => (m.id === id ? { ...m, available: !m.available } : m)),
    }));
    showToast('Menu availability updated');
  };

  const toggleMenuItemBestSeller = (id: string) => {
    setData((prev) => ({
      ...prev,
      menuItems: prev.menuItems.map((m) => (m.id === id ? { ...m, popular: !m.popular } : m)),
    }));
    showToast('Home Page Best Seller spotlight updated');
  };

  const syncMenuToCloudNow = useCallback(
    async (
      overrideMenuItems?: MenuItem[]
    ): Promise<{ ok: boolean; error?: string; requiresGoogleSignIn?: boolean }> => {
      if (!authReady || !firebaseUser) {
        return {
          ok: false,
          requiresGoogleSignIn: true,
          error:
            'Not signed in with Google Admin. Changes are saved only on this device until you sign in with Google (alibrary.in@gmail.com / hashcracker444@gmail.com) and sync to Cloud Firestore.',
        };
      }
      if (!isAuthorizedAdmin) {
        return {
          ok: false,
          requiresGoogleSignIn: true,
          error:
            'Your current account does not have Admin permission to publish workspaceModules/menu to Cloud Firestore.',
        };
      }
      if (quotaPausedRef.current) {
        return {
          ok: false,
          error:
            'Daily Firestore free write limit reached — changes stay saved locally until reset.',
        };
      }

      const current = latestDataRef.current;
      const itemsToPersist = overrideMenuItems ?? current.menuItems;
      const menuPayload = sanitizeForFirestore({
        menuCategories: current.menuCategories,
        dietaryTags: current.dietaryTags,
        menuItems: itemsToPersist,
        mostLoved: current.mostLoved,
        lovedCombos: current.lovedCombos,
      });
      const nextHash = fingerprintPayload(menuPayload);
      const revision = `${clientInstanceIdRef.current}:${Date.now()}`;

      try {
        const cloudPayload = await offloadMediaAssetsForCloud(menuPayload, firebaseUser.uid);
        await setDoc(doc(db, 'workspaceModules', 'menu'), {
          moduleKey: 'menu',
          payload: cloudPayload,
          revision,
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
        lastSyncedHashesRef.current.menu = nextHash;
        publicStorefrontCache = null;
        return { ok: true };
      } catch (err) {
        delete lastSyncedHashesRef.current.menu;
        if (isQuotaExceededError(err)) {
          quotaPausedRef.current = true;
          return {
            ok: false,
            error:
              'Daily Firestore free write limit reached — cloud sync paused until reset; changes stay saved locally.',
          };
        }
        const msg = err instanceof Error ? err.message : 'Failed to save menu to Cloud Firestore.';
        console.error('Atomic sync failed for workspaceModules/menu:', err);
        return { ok: false, error: msg };
      }
    },
    [authReady, firebaseUser, isAuthorizedAdmin]
  );

  const replaceAllMenuItems = (items: MenuItem[]) => {
    const nextData: PersistedData = {
      ...latestDataRef.current,
      menuItems: items,
    };
    latestDataRef.current = nextData;
    publicStorefrontCache = null;
    setData(nextData);
  };

  const updateMenuItem = (item: MenuItem) => {
    const nextItems = latestDataRef.current.menuItems.map((m) => (m.id === item.id ? item : m));
    const nextData: PersistedData = {
      ...latestDataRef.current,
      menuItems: nextItems,
    };
    latestDataRef.current = nextData;
    publicStorefrontCache = null;
    setData(nextData);
    void syncMenuToCloudNow(nextItems).then((res) => {
      if (!res.ok) {
        showToast(res.error || 'Could not sync menu item to Cloud Firestore.');
      }
    });
    showToast(`Saved changes to ${item.name}`);
  };

  const updateMenuItemImage = (id: string, image: string | undefined) => {
    const target = latestDataRef.current.menuItems.find((m) => m.id === id);
    const nextItems = latestDataRef.current.menuItems.map((m) =>
      m.id === id ? { ...m, image } : m
    );
    const nextData: PersistedData = {
      ...latestDataRef.current,
      menuItems: nextItems,
    };
    latestDataRef.current = nextData;
    publicStorefrontCache = null;
    setData(nextData);
    void syncMenuToCloudNow(nextItems).then((res) => {
      if (!res.ok) {
        showToast(res.error || 'Could not sync product image to Cloud Firestore.');
      }
    });
    if (target) {
      showToast(image ? `Updated image for ${target.name}` : `Removed image for ${target.name}`);
    } else {
      showToast(image ? 'Product image updated' : 'Product image removed');
    }
  };

  const addMenuItem = (item: Omit<MenuItem, 'id'>): MenuItem => {
    const newItem: MenuItem = {
      ...item,
      id: `menu-${Date.now()}`,
    };
    const nextItems = [newItem, ...latestDataRef.current.menuItems];
    const nextData: PersistedData = {
      ...latestDataRef.current,
      menuItems: nextItems,
    };
    latestDataRef.current = nextData;
    publicStorefrontCache = null;
    setData(nextData);
    void syncMenuToCloudNow(nextItems).then((res) => {
      if (!res.ok) {
        showToast(res.error || 'Could not publish new menu item to Cloud Firestore.');
      }
    });
    showToast(`Added ${item.name} to menu catalog`);
    return newItem;
  };

  const deleteMenuItem = (id: string) => {
    const target = latestDataRef.current.menuItems.find((m) => m.id === id);
    const nextItems = latestDataRef.current.menuItems.filter((m) => m.id !== id);
    const nextData: PersistedData = {
      ...latestDataRef.current,
      menuItems: nextItems,
    };
    latestDataRef.current = nextData;
    publicStorefrontCache = null;
    setData(nextData);
    void syncMenuToCloudNow(nextItems).then((res) => {
      if (!res.ok) {
        showToast(res.error || 'Could not delete menu item from Cloud Firestore.');
      }
    });
    showToast(target ? `Deleted "${target.name}"` : 'Deleted menu item');
  };

  // Inventory & Raw Materials (Per-Outlet Stock Buckets)
  const restockIngredient = (id: string, addedQty: number, targetOutletId?: string) => {
    const resolvedBranchId =
      lockedOutletId ??
      (targetOutletId && targetOutletId !== 'all'
        ? targetOutletId
        : selectedOutletId !== 'all'
          ? selectedOutletId
          : (data.outlets[0]?.id ?? 'outlet-01'));
    const branchObj = data.outlets.find((o) => o.id === resolvedBranchId);

    setData((prev) => ({
      ...prev,
      ingredients: prev.ingredients.map((ing) => {
        if (ing.id !== id) return ing;
        const currentMap = resolveOutletStocks(ing, prev.outlets);
        const currentBranchQty = currentMap[resolvedBranchId] ?? 0;
        const nextBranchQty = Math.max(0, Number((currentBranchQty + addedQty).toFixed(1)));
        const nextOutletStocks = {
          ...currentMap,
          [resolvedBranchId]: nextBranchQty,
        };
        return {
          ...ing,
          outletStocks: nextOutletStocks,
          stockQty: computeTotalOutletStock(nextOutletStocks, prev.outlets),
          lastRestocked: addedQty >= 0 ? 'Just now' : ing.lastRestocked,
        };
      }),
    }));
    const branchLabel = branchObj ? ` (${branchObj.code})` : '';
    showToast(
      addedQty >= 0
        ? `Restocked +${addedQty} units${branchLabel}`
        : `Deducted ${Math.abs(addedQty)} units${branchLabel}`
    );
  };

  const setIngredientOutletStock = (id: string, outletId: string, nextQty: number) => {
    const resolvedBranchId = lockedOutletId ?? outletId;
    const cleanQty = Math.max(0, Number(nextQty.toFixed(1)));
    const branchObj = data.outlets.find((o) => o.id === resolvedBranchId);

    setData((prev) => ({
      ...prev,
      ingredients: prev.ingredients.map((ing) => {
        if (ing.id !== id) return ing;
        const currentMap = resolveOutletStocks(ing, prev.outlets);
        const nextOutletStocks = {
          ...currentMap,
          [resolvedBranchId]: cleanQty,
        };
        return {
          ...ing,
          outletStocks: nextOutletStocks,
          stockQty: computeTotalOutletStock(nextOutletStocks, prev.outlets),
          lastRestocked: 'Just now',
        };
      }),
    }));
    showToast(`Updated ${branchObj?.code ?? 'branch'} stock to ${cleanQty}`);
  };

  const addIngredient = (ing: Omit<Ingredient, 'id'>) => {
    const targetBranchId =
      lockedOutletId ??
      (selectedOutletId !== 'all' ? selectedOutletId : (data.outlets[0]?.id ?? 'outlet-01'));
    const initialMap: Record<string, number> = {};
    data.outlets.forEach((o) => {
      if (ing.outletStocks && typeof ing.outletStocks[o.id] === 'number') {
        initialMap[o.id] = Math.max(0, Number(ing.outletStocks[o.id].toFixed(1)));
      } else {
        initialMap[o.id] = o.id === targetBranchId ? Math.max(0, Number(ing.stockQty) || 0) : 0;
      }
    });
    const created: Ingredient = {
      ...ing,
      id: `ing-${Date.now()}`,
      outletStocks: initialMap,
      stockQty: computeTotalOutletStock(initialMap, data.outlets),
    };
    setData((prev) => ({ ...prev, ingredients: [created, ...prev.ingredients] }));
    showToast(`Added raw material "${ing.name}"`);
  };

  const updateIngredient = (ing: Ingredient) => {
    setData((prev) => ({
      ...prev,
      ingredients: prev.ingredients.map((item) => {
        if (item.id !== ing.id) return item;
        const currentMap = resolveOutletStocks(item, prev.outlets);
        let nextOutletStocks: Record<string, number>;
        if (ing.outletStocks && Object.keys(ing.outletStocks).length > 0) {
          nextOutletStocks = { ...currentMap };
          prev.outlets.forEach((o) => {
            if (typeof ing.outletStocks?.[o.id] === 'number') {
              nextOutletStocks[o.id] = Math.max(0, Number(ing.outletStocks[o.id].toFixed(1)));
            }
          });
        } else if (selectedOutletId !== 'all') {
          nextOutletStocks = {
            ...currentMap,
            [selectedOutletId]: Math.max(0, Number(ing.stockQty.toFixed(1))),
          };
        } else {
          nextOutletStocks = currentMap;
        }
        return {
          ...ing,
          outletStocks: nextOutletStocks,
          stockQty: computeTotalOutletStock(nextOutletStocks, prev.outlets),
        };
      }),
    }));
    showToast(`Updated "${ing.name}"`);
  };

  const deleteIngredient = (id: string) => {
    setData((prev) => ({
      ...prev,
      ingredients: prev.ingredients.filter((item) => item.id !== id),
    }));
    showToast('Removed raw material from inventory');
  };

  // Campaigns
  const createCampaign: OmsContextValue['createCampaign'] = (camp) => {
    const created: Campaign = {
      ...camp,
      id: `camp-${Date.now()}`,
      sentCount: camp.status === 'Active' ? 420 : 0,
      redemptions: 0,
      revenueGenerated: 0,
    };
    setData((prev) => ({
      ...prev,
      campaigns: [created, ...prev.campaigns],
    }));
    showToast(`Campaign "${camp.title}" launched`);
  };

  const updateCampaign = (campaign: Campaign) => {
    setData((prev) => ({
      ...prev,
      campaigns: prev.campaigns.map((c) => (c.id === campaign.id ? campaign : c)),
    }));
    showToast(`Updated campaign "${campaign.title}"`);
  };

  const deleteCampaign = (id: string) => {
    setData((prev) => ({
      ...prev,
      campaigns: prev.campaigns.filter((c) => c.id !== id),
    }));
    showToast('Deleted campaign');
  };

  const toggleCampaignStatus = (id: string) => {
    setData((prev) => ({
      ...prev,
      campaigns: prev.campaigns.map((c) =>
        c.id === id ? { ...c, status: c.status === 'Active' ? 'Paused' : 'Active' } : c
      ),
    }));
    showToast('Campaign status updated');
  };

  // Customers & Birthday WhatsApp Wishing
  const addCustomer = (cust: Omit<Customer, 'id'>) => {
    const created: Customer = { ...cust, id: `cust-${Date.now()}` };
    setData((prev) => ({ ...prev, customers: [created, ...prev.customers] }));
    showToast(`Added customer ${cust.name}`);
  };

  const updateCustomer = (cust: Customer) => {
    setData((prev) => {
      const normalized = (cust.phone || '').replace(/[^\d]/g, '');
      const syncedAccount =
        normalized &&
        prev.storefrontAccount &&
        (prev.storefrontAccount.phone || '').replace(/[^\d]/g, '') === normalized
          ? {
              ...prev.storefrontAccount,
              name: cust.name,
              phone: cust.phone,
              email: cust.email,
              locality: cust.locality,
              birthday: cust.birthday ?? prev.storefrontAccount.birthday,
              avatarUrl: cust.avatarUrl,
            }
          : prev.storefrontAccount;
      return {
        ...prev,
        customers: prev.customers.map((c) => (c.id === cust.id ? cust : c)),
        storefrontAccount: syncedAccount,
      };
    });
    showToast(`Updated ${cust.name}`);
  };

  const deleteCustomer = (id: string) => {
    setData((prev) => ({
      ...prev,
      customers: prev.customers.filter((c) => c.id !== id),
    }));
    showToast('Removed customer record');
  };

  const adjustCustomerPoints = (id: string, delta: number) => {
    setData((prev) => ({
      ...prev,
      customers: prev.customers.map((c) => {
        if (c.id !== id) return c;
        const nextPoints = Math.max(0, Math.round(c.points + delta));
        return {
          ...c,
          points: nextPoints,
          tier: resolveLoyaltyTier(c.lifetimeSpend, nextPoints),
        };
      }),
    }));
    showToast(
      delta >= 0 ? `Awarded +${delta} Scoop Points` : `Redeemed ${Math.abs(delta)} Scoop Points`
    );
  };

  const updateBirthdayConfig = (cfg: BirthdayWishConfig) => {
    setData((prev) => ({ ...prev, birthdayConfig: cfg }));
    showToast('Auto Birthday WhatsApp settings saved');
  };

  const logBirthdayWish: OmsContextValue['logBirthdayWish'] = (entry) => {
    const newLog: BirthdayWishLog = {
      ...entry,
      id: `bw-${Date.now()}`,
      sentAt: 'Just now',
    };
    const currentYear = new Date().getFullYear();
    setData((prev) => ({
      ...prev,
      birthdayLogs: [newLog, ...prev.birthdayLogs],
      customers: prev.customers.map((c) =>
        c.id === entry.customerId ? { ...c, lastBirthdayWishYear: currentYear } : c
      ),
    }));
    showToast(`Birthday wish logged for ${entry.customerName}`);
  };

  // Branches & Delivery Zones
  const toggleBranchOrdering = (outletId: string) => {
    setData((prev) => ({
      ...prev,
      outlets: prev.outlets.map((o) =>
        o.id === outletId ? { ...o, onlineOrderingOpen: !o.onlineOrderingOpen } : o
      ),
    }));
    showToast('Branch online ordering state updated');
  };

  const addOutlet: OmsContextValue['addOutlet'] = (outlet) => {
    const created: Outlet = {
      ...outlet,
      id: `outlet-${Date.now()}`,
      baseSales: 0,
      baseOrders: 0,
      channelSplit: { app: 0, web: 0, pos: 0 },
      weeklyRevenue: [
        { day: 'Mon', revenue: 0, orders: 0 },
        { day: 'Tue', revenue: 0, orders: 0 },
        { day: 'Wed', revenue: 0, orders: 0 },
        { day: 'Thu', revenue: 0, orders: 0 },
        { day: 'Fri', revenue: 0, orders: 0 },
        { day: 'Sat', revenue: 0, orders: 0 },
        { day: 'Sun', revenue: 0, orders: 0 },
      ],
    };
    setData((prev) => {
      const nextOutlets = [...prev.outlets, created];
      const nextIngredients = prev.ingredients.map((ing) => {
        const currentMap = resolveOutletStocks(ing, prev.outlets);
        const nextOutletStocks = { ...currentMap, [created.id]: 0 };
        return {
          ...ing,
          outletStocks: nextOutletStocks,
          stockQty: computeTotalOutletStock(nextOutletStocks, nextOutlets),
        };
      });
      return {
        ...prev,
        outlets: nextOutlets,
        ingredients: nextIngredients,
      };
    });
    showToast(`Added branch "${outlet.name}" with independent inventory tracking`);
  };

  const updateOutlet = (outlet: Outlet) => {
    setData((prev) => ({
      ...prev,
      outlets: prev.outlets.map((o) => (o.id === outlet.id ? outlet : o)),
    }));
    showToast(`Updated branch "${outlet.name}"`);
  };

  const deleteOutlet = (id: string) => {
    if (data.outlets.length <= 1) {
      showToast('At least one outlet must remain active');
      return;
    }
    setData((prev) => ({
      ...prev,
      outlets: prev.outlets.filter((o) => o.id !== id),
    }));
    if (selectedOutletId === id) {
      setSelectedOutletId('all');
    }
    showToast('Deleted branch');
  };

  const toggleServiceArea = (areaId: string) => {
    setData((prev) => ({
      ...prev,
      serviceAreas: prev.serviceAreas.map((a) =>
        a.id === areaId ? { ...a, active: !a.active } : a
      ),
    }));
    showToast('Delivery zone status updated');
  };

  const addServiceArea = (area: Omit<ServiceArea, 'id'>) => {
    const created: ServiceArea = { ...area, id: `area-${Date.now()}` };
    setData((prev) => ({ ...prev, serviceAreas: [...prev.serviceAreas, created] }));
    showToast(`Added delivery zone "${area.name}"`);
  };

  const deleteServiceArea = (id: string) => {
    setData((prev) => ({
      ...prev,
      serviceAreas: prev.serviceAreas.filter((a) => a.id !== id),
    }));
    showToast('Removed delivery zone');
  };

  // Bulk, Catering & Events + Decoration Store
  const updateBulkPackagePrice = (id: string, price: number) => {
    setData((prev) => ({
      ...prev,
      bulkPackages: prev.bulkPackages.map((b) =>
        b.id === id ? { ...b, startingPrice: Math.max(500, price) } : b
      ),
    }));
    showToast('Bulk package pricing saved');
  };

  const toggleBulkPackageActive = (id: string) => {
    setData((prev) => ({
      ...prev,
      bulkPackages: prev.bulkPackages.map((b) => (b.id === id ? { ...b, active: !b.active } : b)),
    }));
    showToast('Bulk package visibility updated');
  };

  const addBulkPackage = (pkg: Omit<BulkPackage, 'id'>) => {
    const created: BulkPackage = { ...pkg, id: `pkg-${Date.now()}` };
    setData((prev) => ({ ...prev, bulkPackages: [created, ...prev.bulkPackages] }));
    showToast(`Added package "${pkg.title}"`);
  };

  const updateBulkPackage = (pkg: BulkPackage) => {
    setData((prev) => ({
      ...prev,
      bulkPackages: prev.bulkPackages.map((b) => (b.id === pkg.id ? pkg : b)),
    }));
    showToast(`Updated package "${pkg.title}"`);
  };

  const deleteBulkPackage = (id: string) => {
    const existing = data.bulkPackages.find((b) => b.id === id);
    if (existing) {
      void moveToRecycleBin({
        entityType: 'package',
        entityId: existing.id,
        title: existing.title,
        subtitle: `${existing.audience} · From ₹${existing.startingPrice.toLocaleString('en-IN')}`,
        categoryLabel: 'Bulk Event Package',
        deletedByName: userProfile?.displayName || 'Admin',
        payload: { package: existing },
      });
    }
    setData((prev) => ({
      ...prev,
      bulkPackages: prev.bulkPackages.filter((b) => b.id !== id),
    }));
    showToast('Moved package to Recycle Bin');
  };

  const updateBulkInquiryStatus = (id: string, status: BulkInquiry['status'], quote?: number) => {
    setData((prev) => {
      const advPct = prev.cateringPricing.advancePercent || 25;
      return {
        ...prev,
        bulkInquiries: prev.bulkInquiries.map((inq) => {
          if (inq.id !== id) return inq;
          const nextQuote =
            quote !== undefined ? Math.max(0, Math.round(quote)) : inq.estimatedQuote;
          const nextAdvance =
            quote !== undefined
              ? Math.round((nextQuote * advPct) / 100)
              : inq.advanceAmount;
          const nextPerGuest =
            quote !== undefined && inq.guestCountNumber && inq.guestCountNumber > 0
              ? Math.round(nextQuote / inq.guestCountNumber)
              : inq.effectivePerGuest;
          return {
            ...inq,
            status,
            estimatedQuote: nextQuote,
            advanceAmount: nextAdvance,
            effectivePerGuest: nextPerGuest,
          };
        }),
      };
    });
    showToast(
      quote !== undefined
        ? `Catering inquiry ${id} updated (₹${Math.round(quote).toLocaleString('en-IN')}) · ${status}`
        : `Catering inquiry ${id} marked as ${status}`
    );
  };

  const addBulkInquiry: OmsContextValue['addBulkInquiry'] = (inquiry) => {
    const uniqueSuffix = `${Date.now().toString().slice(-4)}${Math.floor(10 + Math.random() * 89)}`;
    const createdId = `CAT-${uniqueSuffix}`;
    setData((prev) => {
      let assignedTeamId = inquiry.assignedTeamId;
      let assignedTeamName = inquiry.assignedTeamName;
      let assignedTeamStrength = inquiry.assignedTeamStrength;
      if (!assignedTeamId) {
        const autoTeam = pickBestTeamForBooking(
          inquiry.eventDate,
          inquiry.guestCountNumber || 100,
          prev.cateringTeams,
          prev.bulkInquiries
        );
        if (autoTeam) {
          assignedTeamId = autoTeam.id;
          assignedTeamName = autoTeam.name;
          assignedTeamStrength = autoTeam.strengthCount;
        }
      } else if (!assignedTeamName) {
        const found = prev.cateringTeams.find((t) => t.id === assignedTeamId);
        if (found) {
          assignedTeamName = found.name;
          assignedTeamStrength = found.strengthCount;
        }
      }
      const created: BulkInquiry = {
        ...inquiry,
        assignedTeamId,
        assignedTeamName,
        assignedTeamStrength,
        id: createdId,
        status: 'New Inquiry',
        createdAt: new Date().toISOString(),
      };
      return {
        ...prev,
        bulkInquiries: [created, ...prev.bulkInquiries],
      };
    });
    showToast(`Logged catering booking ${createdId}`);
    return createdId;
  };

  const deleteBulkInquiry = (id: string) => {
    setData((prev) => ({
      ...prev,
      bulkInquiries: prev.bulkInquiries.filter((inq) => inq.id !== id),
    }));
    showToast('Deleted catering inquiry');
  };

  const updateCateringPricing = (next: CateringPricingConfig) => {
    const sanitized = resolveCateringPricingConfig(next);
    setData((prev) => ({
      ...prev,
      cateringPricing: sanitized,
    }));
    showToast('Catering rates & per-guest calculator synced live to storefront!');
  };

  const resetCateringPricing = () => {
    setData((prev) => ({
      ...prev,
      cateringPricing: DEFAULT_CATERING_PRICING_CONFIG,
    }));
    showToast('Restored default catering rates & tiers');
  };

  const addCateringTeam = (team: Omit<CateringTeam, 'id'>) => {
    const created: CateringTeam = {
      ...team,
      id: `team-${Date.now().toString().slice(-6)}`,
    };
    setData((prev) => ({
      ...prev,
      cateringTeams: [...prev.cateringTeams, created],
    }));
    showToast(`Added handling team "${created.name}" (${created.strengthCount} Crew)`);
  };

  const updateCateringTeam = (team: CateringTeam) => {
    setData((prev) => ({
      ...prev,
      cateringTeams: prev.cateringTeams.map((t) => (t.id === team.id ? team : t)),
      bulkInquiries: prev.bulkInquiries.map((inq) =>
        inq.assignedTeamId === team.id
          ? {
              ...inq,
              assignedTeamName: team.name,
              assignedTeamStrength: team.strengthCount,
            }
          : inq
      ),
    }));
    showToast(`Updated handling team "${team.name}"`);
  };

  const toggleCateringTeamActive = (id: string) => {
    const target = data.cateringTeams.find((t) => t.id === id);
    setData((prev) => ({
      ...prev,
      cateringTeams: prev.cateringTeams.map((t) =>
        t.id === id ? { ...t, active: !t.active } : t
      ),
    }));
    if (target) {
      showToast(`${target.name} marked ${target.active ? 'Off-Duty / Engaged' : 'Active & Ready'}`);
    }
  };

  const deleteCateringTeam = (id: string) => {
    setData((prev) => ({
      ...prev,
      cateringTeams: prev.cateringTeams.filter((t) => t.id !== id),
    }));
    showToast('Removed catering handling team');
  };

  const assignTeamToBulkInquiry = (inquiryId: string, teamId: string) => {
    setData((prev) => {
      const team = prev.cateringTeams.find((t) => t.id === teamId);
      return {
        ...prev,
        bulkInquiries: prev.bulkInquiries.map((inq) => {
          if (inq.id !== inquiryId) return inq;
          if (!teamId || !team) {
            return {
              ...inq,
              assignedTeamId: undefined,
              assignedTeamName: undefined,
              assignedTeamStrength: undefined,
            };
          }
          return {
            ...inq,
            assignedTeamId: team.id,
            assignedTeamName: team.name,
            assignedTeamStrength: team.strengthCount,
          };
        }),
      };
    });
    showToast(teamId ? `Assigned team to ${inquiryId}` : `Cleared team assignment for ${inquiryId}`);
  };

  const toggleEventPublished = (id: string) => {
    setData((prev) => ({
      ...prev,
      organizedEvents: prev.organizedEvents.map((e) =>
        e.id === id ? { ...e, published: !e.published } : e
      ),
    }));
    showToast('Events gallery visibility updated');
  };

  const addOrganizedEvent: OmsContextValue['addOrganizedEvent'] = (evt) => {
    const created: OrganizedEvent = {
      ...evt,
      id: `evt-${Date.now()}`,
      published: true,
    };
    setData((prev) => ({
      ...prev,
      organizedEvents: [created, ...prev.organizedEvents],
    }));
    showToast(`Added "${evt.title}" to Events Gallery`);
  };

  const updateOrganizedEvent = (evt: OrganizedEvent) => {
    setData((prev) => ({
      ...prev,
      organizedEvents: prev.organizedEvents.map((e) => (e.id === evt.id ? evt : e)),
    }));
    showToast(`Updated event "${evt.title}"`);
  };

  const deleteOrganizedEvent = (id: string) => {
    setData((prev) => ({
      ...prev,
      organizedEvents: prev.organizedEvents.filter((e) => e.id !== id),
    }));
    showToast('Removed event from gallery');
  };

  const addDecorItem = (item: Omit<EventDecorItem, 'id'>) => {
    const created: EventDecorItem = { ...item, id: `decor-${Date.now()}` };
    setData((prev) => ({ ...prev, decorItems: [created, ...prev.decorItems] }));
    showToast(`Added decoration item "${item.name}"`);
  };

  const updateDecorItem = (item: EventDecorItem) => {
    setData((prev) => ({
      ...prev,
      decorItems: prev.decorItems.map((d) => (d.id === item.id ? item : d)),
    }));
    showToast(`Updated "${item.name}"`);
  };

  const deleteDecorItem = (id: string) => {
    const existing = data.decorItems.find((d) => d.id === id);
    if (existing) {
      void moveToRecycleBin({
        entityType: 'decor',
        entityId: existing.id,
        title: existing.name,
        subtitle: `₹${existing.price} / ${existing.unit}`,
        categoryLabel: existing.category,
        thumbnailUrl: existing.image,
        deletedByName: userProfile?.displayName || 'Admin',
        payload: { decor: existing },
      });
    }
    setData((prev) => ({
      ...prev,
      decorItems: prev.decorItems.filter((d) => d.id !== id),
    }));
    showToast('Moved decoration item to Recycle Bin');
  };

  const toggleDecorItemAvailable = (id: string) => {
    setData((prev) => ({
      ...prev,
      decorItems: prev.decorItems.map((d) =>
        d.id === id ? { ...d, available: !d.available } : d
      ),
    }));
    showToast('Decoration item visibility updated');
  };

  const toggleDecorItemFeatured = (id: string) => {
    setData((prev) => ({
      ...prev,
      decorItems: prev.decorItems.map((d) =>
        d.id === id ? { ...d, featured: !d.featured } : d
      ),
    }));
    showToast('Decoration featured mark updated');
  };

  const addGiftItem = (item: Omit<GiftCatalogItem, 'id'>) => {
    const created: GiftCatalogItem = { ...item, id: `gift-${Date.now()}` };
    setData((prev) => ({ ...prev, giftItems: [created, ...prev.giftItems] }));
    showToast(`Added gift item "${item.name}"`);
  };

  const updateGiftItem = (item: GiftCatalogItem) => {
    setData((prev) => ({
      ...prev,
      giftItems: prev.giftItems.map((g) => (g.id === item.id ? item : g)),
    }));
    showToast(`Updated gift "${item.name}"`);
  };

  const deleteGiftItem = (id: string) => {
    const existing = data.giftItems.find((g) => g.id === id);
    if (existing) {
      void moveToRecycleBin({
        entityType: 'gift',
        entityId: existing.id,
        title: existing.name,
        subtitle: `₹${existing.price} / ${existing.unit}`,
        categoryLabel: existing.category,
        thumbnailUrl: existing.image,
        deletedByName: userProfile?.displayName || 'Admin',
        payload: { gift: existing },
      });
    }
    setData((prev) => ({
      ...prev,
      giftItems: prev.giftItems.filter((g) => g.id !== id),
    }));
    showToast('Moved gift item to Recycle Bin');
  };

  const toggleGiftItemAvailable = (id: string) => {
    setData((prev) => ({
      ...prev,
      giftItems: prev.giftItems.map((g) =>
        g.id === id ? { ...g, available: !g.available } : g
      ),
    }));
    showToast('Gift availability updated');
  };

  const toggleGiftItemFeatured = (id: string) => {
    setData((prev) => ({
      ...prev,
      giftItems: prev.giftItems.map((g) =>
        g.id === id ? { ...g, featured: !g.featured } : g
      ),
    }));
    showToast('Gift featured spotlight updated');
  };

  const addCakeExample = (example: Omit<CakeDesignExample, 'id'>) => {
    const created: CakeDesignExample = { ...example, id: `ex-cake-${Date.now()}` };
    setData((prev) => ({ ...prev, cakeExamples: [created, ...prev.cakeExamples] }));
    showToast(`Published cake example "${example.title}"`);
  };

  const updateCakeExample = (example: CakeDesignExample) => {
    setData((prev) => ({
      ...prev,
      cakeExamples: prev.cakeExamples.map((e) => (e.id === example.id ? example : e)),
    }));
    showToast(`Updated cake example "${example.title}"`);
  };

  const deleteCakeExample = (id: string) => {
    setData((prev) => ({
      ...prev,
      cakeExamples: prev.cakeExamples.filter((e) => e.id !== id),
    }));
    showToast('Removed cake example');
  };

  const toggleCakeExampleFeatured = (id: string) => {
    setData((prev) => ({
      ...prev,
      cakeExamples: prev.cakeExamples.map((e) =>
        e.id === id ? { ...e, featuredByAdmin: !e.featuredByAdmin } : e
      ),
    }));
    showToast('Updated Admin Featured mark on cake example');
  };

  const toggleCakeExampleActive = (id: string) => {
    setData((prev) => ({
      ...prev,
      cakeExamples: prev.cakeExamples.map((e) =>
        e.id === id ? { ...e, active: !e.active } : e
      ),
    }));
    showToast('Cake example visibility updated');
  };

  // Bespoke Cake Studio: Materials, Luxury Brands & Locked Custom Cake Blueprints
  const addCakeMaterial = (item: Omit<CakeMaterialItem, 'id'>) => {
    const created: CakeMaterialItem = { ...item, id: `mat-${Date.now()}` };
    setData((prev) => ({ ...prev, cakeMaterials: [created, ...prev.cakeMaterials] }));
    showToast(`Added cake material "${item.name}" (${item.brandName})`);
  };

  const updateCakeMaterial = (item: CakeMaterialItem) => {
    setData((prev) => ({
      ...prev,
      cakeMaterials: prev.cakeMaterials.map((m) => (m.id === item.id ? item : m)),
    }));
    showToast(`Updated material "${item.name}"`);
  };

  const deleteCakeMaterial = (id: string) => {
    setData((prev) => ({
      ...prev,
      cakeMaterials: prev.cakeMaterials.filter((m) => m.id !== id),
    }));
    showToast('Removed cake material');
  };

  const toggleCakeMaterialAvailable = (id: string) => {
    setData((prev) => ({
      ...prev,
      cakeMaterials: prev.cakeMaterials.map((m) =>
        m.id === id ? { ...m, available: !m.available } : m
      ),
    }));
    showToast('Cake material availability updated');
  };

  const refreshSubmittedCakeDesigns = async () => {
    try {
      const res = await fetch('/api/cake-designs/submissions');
      if (!res.ok) return;
      const json = (await res.json()) as { ok?: boolean; designs?: LockedCakeDesign[] };
      if (!Array.isArray(json.designs) || json.designs.length === 0) return;
      setData((prev) => {
        const byCode = new Map<string, LockedCakeDesign>();
        json.designs!.forEach((d) => {
          if (d?.lockCode) byCode.set(d.lockCode, d);
        });
        const merged = [...prev.lockedCakeDesigns];
        let changed = false;
        byCode.forEach((remoteDesign, code) => {
          const exists = merged.some((m) => m.lockCode === code || m.id === remoteDesign.id);
          if (!exists) {
            merged.unshift(remoteDesign);
            changed = true;
          }
        });
        return changed ? { ...prev, lockedCakeDesigns: merged } : prev;
      });
    } catch {
      // Ignore offline relay fetch errors
    }
  };

  useEffect(() => {
    void refreshSubmittedCakeDesigns();
  }, []);

  const saveLockedCakeDesign = (design: LockedCakeDesign) => {
    setData((prev) => {
      const withoutDup = prev.lockedCakeDesigns.filter(
        (d) => d.id !== design.id && d.lockCode !== design.lockCode
      );
      return {
        ...prev,
        lockedCakeDesigns: [design, ...withoutDup],
      };
    });
    void fetch('/api/cake-designs/submissions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ design }),
    }).catch(() => {
      // Ignore if offline; saved in local state & cloud module
    });
    showToast(`Locked custom cake blueprint ${design.lockCode}`);
  };

  const updateLockedCakeDesignStatus = (id: string, status: CakeDesignStatus) => {
    setData((prev) => ({
      ...prev,
      lockedCakeDesigns: prev.lockedCakeDesigns.map((d) =>
        d.id === id ? { ...d, status } : d
      ),
    }));
    showToast(`Cake blueprint status updated to ${status}`);
  };

  const deleteLockedCakeDesign = (id: string) => {
    setData((prev) => ({
      ...prev,
      lockedCakeDesigns: prev.lockedCakeDesigns.filter((d) => d.id !== id),
    }));
    showToast('Removed locked cake blueprint');
  };

  const pushLockedCakeToOrder = (designId: string): Order | null => {
    const target = data.lockedCakeDesigns.find((d) => d.id === designId);
    if (!target) return null;
    const brandsSummary = target.materialsSnapshot
      .map((m) => `${m.name} (${m.brandName})`)
      .slice(0, 6)
      .join(' · ');
    const createdOrder = createPosOrder({
      outletId:
        selectedOutletId === 'all' ? (data.outlets[0]?.id ?? 'outlet-01') : selectedOutletId,
      channel: target.source === 'Admin Studio' ? 'Walk-in POS' : 'Website',
      fulfillment: 'pickup',
      customerName: target.customerName || 'Custom Cake Guest',
      customerPhone: target.customerPhone,
      address: `Custom Cake Pre-Order · Event: ${target.eventDate} (${target.eventSlot})`,
      items: [
        {
          menuItemId: `cake-${target.lockCode}`,
          name: `Custom Cake [${target.lockCode}] ${target.weightKg}kg ${target.tiers}-Tier (${target.shape})`,
          qty: 1,
          unitPrice: target.estimatedTotal,
          customCakeLockCode: target.lockCode,
          customCakeSpec: target,
          notes: `Name: "${target.inscriptionText || 'None'}" (${target.inscriptionStyle}) · Frosting: ${target.frostingColorHex.toUpperCase()} · Top Accent: ${(target.topAccentColorHex || target.accentColorHex).toUpperCase()} · Bottom Pipe: ${(target.bottomAccentColorHex || target.accentColorHex).toUpperCase()} · Drip: ${target.dripPlacement || 'Top Tier Only'} (${target.dripStyle || 'Classic Glossy'}) · Top Crown: ${target.topBorderStyle || 'Pearls'} · Bottom Border: ${target.bottomBorderStyle || 'Pearl Beading'} · Texture: ${target.sideTexture || 'Smooth Velvet'} · Finish: ${target.surfaceFinish || 'Matte Satin'} · Garnish: ${target.garnishScatter || 'None'} · ${target.dietaryPreference} · Photo: ${
            target.referenceImageUrl ? 'Attached' : 'None'
          } · Brands: ${brandsSummary}${
            target.chefNotes ? ` · Chef: ${target.chefNotes}` : ''
          }`,
        },
      ],
      total: target.estimatedTotal,
      paymentMethod: 'UPI',
    });
    setData((prev) => ({
      ...prev,
      lockedCakeDesigns: prev.lockedCakeDesigns.map((d) =>
        d.id === designId
          ? { ...d, status: 'Pushed to Order', linkedOrderId: createdOrder.id }
          : d
      ),
    }));
    showToast(`Pushed ${target.lockCode} to Kitchen Order ${createdOrder.id}`);
    return createdOrder;
  };

  // Food Exhibition, Partner Brands, Master Chefs & Event Organisers
  const updateFoodExhibitionConfig = (next: FoodExhibitionConfig) => {
    setData((prev) => ({ ...prev, foodExhibitionConfig: next }));
    showToast('Food Exhibition configuration saved & published');
  };

  const addExhibitionPresenter = (presenter: Omit<ExhibitionPresenter, 'id' | 'votes'>) => {
    const created: ExhibitionPresenter = {
      ...presenter,
      id: `pres-${Date.now()}`,
      votes: 1,
    };
    setData((prev) => ({
      ...prev,
      exhibitionPresenters: [created, ...prev.exhibitionPresenters],
    }));
    showToast(`Added taste presenter "${presenter.presenterName}"`);
  };

  const updateExhibitionPresenter = (presenter: ExhibitionPresenter) => {
    setData((prev) => ({
      ...prev,
      exhibitionPresenters: prev.exhibitionPresenters.map((p) =>
        p.id === presenter.id ? presenter : p
      ),
    }));
    showToast(`Updated "${presenter.presenterName}"`);
  };

  const deleteExhibitionPresenter = (id: string) => {
    setData((prev) => ({
      ...prev,
      exhibitionPresenters: prev.exhibitionPresenters.filter((p) => p.id !== id),
    }));
    showToast('Removed presenter from exhibition');
  };

  const togglePresenterApproved = (id: string) => {
    setData((prev) => ({
      ...prev,
      exhibitionPresenters: prev.exhibitionPresenters.map((p) =>
        p.id === id ? { ...p, approved: !p.approved } : p
      ),
    }));
    showToast('Updated presenter exhibition visibility');
  };

  const togglePresenterFeatured = (id: string) => {
    setData((prev) => ({
      ...prev,
      exhibitionPresenters: prev.exhibitionPresenters.map((p) =>
        p.id === id ? { ...p, featured: !p.featured } : p
      ),
    }));
    showToast('Updated featured pavilion spotlight');
  };

  const voteExhibitionPresenter = (id: string) => {
    setData((prev) => ({
      ...prev,
      exhibitionPresenters: prev.exhibitionPresenters.map((p) =>
        p.id === id ? { ...p, votes: p.votes + 1 } : p
      ),
    }));
  };

  const addCateringPartnerBrand = (partner: Omit<CateringPartnerBrand, 'id'>) => {
    const created: CateringPartnerBrand = { ...partner, id: `partner-${Date.now()}` };
    setData((prev) => ({
      ...prev,
      cateringPartnerBrands: [created, ...prev.cateringPartnerBrands],
    }));
    showToast(`Added partner brand "${partner.brandName}"`);
  };

  const updateCateringPartnerBrand = (partner: CateringPartnerBrand) => {
    setData((prev) => ({
      ...prev,
      cateringPartnerBrands: prev.cateringPartnerBrands.map((b) =>
        b.id === partner.id ? partner : b
      ),
    }));
    showToast(`Updated partner brand "${partner.brandName}"`);
  };

  const deleteCateringPartnerBrand = (id: string) => {
    setData((prev) => ({
      ...prev,
      cateringPartnerBrands: prev.cateringPartnerBrands.filter((b) => b.id !== id),
    }));
    showToast('Removed partner brand');
  };

  const toggleCateringPartnerActive = (id: string) => {
    setData((prev) => ({
      ...prev,
      cateringPartnerBrands: prev.cateringPartnerBrands.map((b) =>
        b.id === id ? { ...b, active: !b.active } : b
      ),
    }));
    showToast('Updated partner brand visibility');
  };

  const addMasterChef = (chef: Omit<MasterChefProfile, 'id'>) => {
    const created: MasterChefProfile = { ...chef, id: `chef-${Date.now()}` };
    setData((prev) => ({ ...prev, masterChefs: [created, ...prev.masterChefs] }));
    showToast(`Added Master Chef profile "${chef.name}"`);
  };

  const updateMasterChef = (chef: MasterChefProfile) => {
    setData((prev) => ({
      ...prev,
      masterChefs: prev.masterChefs.map((c) => (c.id === chef.id ? chef : c)),
    }));
    showToast(`Updated Master Chef "${chef.name}"`);
  };

  const deleteMasterChef = (id: string) => {
    setData((prev) => ({
      ...prev,
      masterChefs: prev.masterChefs.filter((c) => c.id !== id),
    }));
    showToast('Removed Master Chef profile');
  };

  const toggleMasterChefActive = (id: string) => {
    setData((prev) => ({
      ...prev,
      masterChefs: prev.masterChefs.map((c) =>
        c.id === id ? { ...c, active: !c.active } : c
      ),
    }));
    showToast('Updated Master Chef visibility');
  };

  const addEventOrganiser = (org: Omit<EventOrganiserProfile, 'id'>) => {
    const created: EventOrganiserProfile = { ...org, id: `org-${Date.now()}` };
    setData((prev) => ({ ...prev, eventOrganisers: [created, ...prev.eventOrganisers] }));
    showToast(`Added Event Organiser "${org.name}"`);
  };

  const updateEventOrganiser = (org: EventOrganiserProfile) => {
    setData((prev) => ({
      ...prev,
      eventOrganisers: prev.eventOrganisers.map((o) => (o.id === org.id ? org : o)),
    }));
    showToast(`Updated Event Organiser "${org.name}"`);
  };

  const deleteEventOrganiser = (id: string) => {
    setData((prev) => ({
      ...prev,
      eventOrganisers: prev.eventOrganisers.filter((o) => o.id !== id),
    }));
    showToast('Removed Event Organiser profile');
  };

  const toggleEventOrganiserActive = (id: string) => {
    setData((prev) => ({
      ...prev,
      eventOrganisers: prev.eventOrganisers.map((o) =>
        o.id === id ? { ...o, active: !o.active } : o
      ),
    }));
    showToast('Updated Event Organiser visibility');
  };

  const addExhibitionRegistration = (
    reg: Omit<ExhibitionRegistration, 'id' | 'createdAt' | 'status'>
  ): ExhibitionRegistration => {
    const created: ExhibitionRegistration = {
      ...reg,
      id: `EXH-${Math.floor(1100 + Math.random() * 8800)}`,
      status: 'Pending',
      createdAt: new Date().toISOString(),
    };
    setData((prev) => ({
      ...prev,
      exhibitionRegistrations: [created, ...prev.exhibitionRegistrations],
    }));
    showToast(`Registered ${reg.kind}: ${created.id}`);
    return created;
  };

  const updateExhibitionRegistrationStatus = (
    id: string,
    status: ExhibitionRegistration['status']
  ) => {
    const nowIso = new Date().toISOString();
    let updatedTarget: ExhibitionRegistration | null = null;
    setData((prev) => ({
      ...prev,
      exhibitionRegistrations: prev.exhibitionRegistrations.map((r) => {
        if (r.id !== id) return r;
        const isConfirming = status === 'Confirmed';
        const next: ExhibitionRegistration = {
          ...r,
          status,
          ...(isConfirming ? { confirmedAt: r.confirmedAt || nowIso } : {}),
        };
        updatedTarget = next;
        return next;
      }),
    }));
    window.setTimeout(() => void syncDirtyRef.current(), 15);
    window.setTimeout(() => {
      if (updatedTarget) {
        void syncExhibitionPassConfirmationToCloud({
          registration: updatedTarget,
          status,
          confirmedAtIso: nowIso,
        });
      }
    }, 20);
    showToast(`Updated registration ${id} → ${status}`);
  };

  const deleteExhibitionRegistration = (id: string) => {
    setData((prev) => ({
      ...prev,
      exhibitionRegistrations: prev.exhibitionRegistrations.filter((r) => r.id !== id),
    }));
    window.setTimeout(() => void syncDirtyRef.current(), 15);
    showToast('Removed exhibition registration');
  };

  // Top Picks & Reviews
  const updateLovedOrderCount = (itemId: string, ordersThisMonth: number) => {
    setData((prev) => ({
      ...prev,
      mostLoved: prev.mostLoved.map((m) =>
        m.itemId === itemId ? { ...m, ordersThisMonth: Math.max(0, ordersThisMonth) } : m
      ),
    }));
    showToast('Top Picks leaderboard stats updated');
  };

  const toggleComboActive = (comboId: string) => {
    setData((prev) => ({
      ...prev,
      lovedCombos: prev.lovedCombos.map((c) =>
        c.id === comboId ? { ...c, active: !c.active } : c
      ),
    }));
    showToast('Guest Combo visibility updated');
  };

  const addLovedCombo = (combo: Omit<LovedCombo, 'id'>) => {
    const created: LovedCombo = { ...combo, id: `combo-${Date.now()}` };
    setData((prev) => ({ ...prev, lovedCombos: [created, ...prev.lovedCombos] }));
    showToast(`Added combo "${combo.title}"`);
  };

  const deleteLovedCombo = (id: string) => {
    setData((prev) => ({
      ...prev,
      lovedCombos: prev.lovedCombos.filter((c) => c.id !== id),
    }));
    showToast('Deleted guest combo');
  };

  const toggleReviewApproved = (reviewId: string) => {
    setData((prev) => ({
      ...prev,
      reviews: prev.reviews.map((r) =>
        r.id === reviewId ? { ...r, approved: !r.approved } : r
      ),
    }));
    showToast('Review moderation status updated');
  };

  const toggleReviewFeatured = (reviewId: string) => {
    setData((prev) => ({
      ...prev,
      reviews: prev.reviews.map((r) =>
        r.id === reviewId ? { ...r, featured: !r.featured } : r
      ),
    }));
    showToast('Featured storefront spotlight updated');
  };

  const replyToReview = (reviewId: string, reply: string) => {
    setData((prev) => ({
      ...prev,
      reviews: prev.reviews.map((r) =>
        r.id === reviewId ? { ...r, ownerReply: reply.trim() } : r
      ),
    }));
    showToast('Published owner reply to guest review');
  };

  const addReview = (rev: Omit<CustomerReview, 'id'>) => {
    const created: CustomerReview = { ...rev, id: `rev-${Date.now()}` };
    setData((prev) => ({ ...prev, reviews: [created, ...prev.reviews] }));
    showToast(`Added customer review from ${rev.customerName}`);
  };

  const deleteReview = (id: string) => {
    setData((prev) => {
      const target = prev.reviews.find((r) => r.id === id);
      const targetSig = target
        ? `${target.customerName.trim().toLowerCase()}::${target.quote.trim().toLowerCase()}`
        : null;
      return {
        ...prev,
        reviews: prev.reviews.filter((r) => {
          if (r.id === id) return false;
          if (targetSig) {
            const sig = `${r.customerName.trim().toLowerCase()}::${r.quote.trim().toLowerCase()}`;
            if (sig === targetSig) return false;
          }
          return true;
        }),
      };
    });
    try {
      window.localStorage.removeItem('oms_reviews_v1');
    } catch {
      // ignore storage errors
    }
    showToast('Deleted customer review');
  };

  // Staff, RBAC & Settings
  const updateStaffRole = (staffId: string, role: string) => {
    setData((prev) => ({
      ...prev,
      staff: prev.staff.map((s) => (s.id === staffId ? { ...s, role } : s)),
    }));
    showToast('Staff role permissions updated');
  };

  const updateStaffOutlet = (staffId: string, outletName: string) => {
    setData((prev) => ({
      ...prev,
      staff: prev.staff.map((s) => (s.id === staffId ? { ...s, outletName } : s)),
    }));
    showToast(`Assigned staff branch → ${outletName}`);
  };

  const updateStaffPhone = (staffId: string, phone: string) => {
    const cleaned = phone.trim();
    const target = data.staff.find((s) => s.id === staffId);
    setData((prev) => {
      const updatedStaff = prev.staff.map((s) =>
        s.id === staffId ? { ...s, phone: cleaned || undefined } : s
      );
      const isActiveCashier = target?.role === 'POS Cashier' && target?.active;
      return {
        ...prev,
        staff: updatedStaff,
        ...(isActiveCashier
          ? {
              settings: {
                ...prev.settings,
                posCashierPhone: cleaned,
                posCashierName: prev.settings.posCashierName || target?.name || 'POS Cashier',
              },
            }
          : {}),
      };
    });
    showToast(
      cleaned
        ? `Saved mobile number for ${target?.name ?? 'staff member'}`
        : `Cleared mobile number for ${target?.name ?? 'staff member'}`
    );
  };

  const updateStaffAvatar = (staffId: string, avatarUrl: string | undefined) => {
    const target = data.staff.find((s) => s.id === staffId);
    setData((prev) => ({
      ...prev,
      staff: prev.staff.map((s) => (s.id === staffId ? { ...s, avatarUrl } : s)),
    }));
    showToast(
      avatarUrl
        ? `Updated profile photo for ${target?.name ?? 'team member'}`
        : `Removed profile photo for ${target?.name ?? 'team member'}`
    );
  };

  const toggleStaffActive = (staffId: string) => {
    setData((prev) => ({
      ...prev,
      staff: prev.staff.map((s) => (s.id === staffId ? { ...s, active: !s.active } : s)),
    }));
    showToast('Staff access updated');
  };

  const addStaffMember = (member: Omit<StaffMember, 'id'>) => {
    const normalizedEmail = member.email.trim().toLowerCase();
    let updatedExisting = false;
    setData((prev) => {
      const existing = prev.staff.find(
        (s) => s.email.trim().toLowerCase() === normalizedEmail
      );
      if (existing) {
        updatedExisting = true;
        return {
          ...prev,
          staff: prev.staff.map((s) =>
            s.id === existing.id
              ? {
                  ...s,
                  name: member.name || s.name,
                  phone: member.phone !== undefined ? member.phone : s.phone,
                  role: member.role,
                  outletName: member.outletName || s.outletName,
                  active: member.active,
                  avatarUrl: member.avatarUrl ?? s.avatarUrl,
                }
              : s
          ),
        };
      }
      const created: StaffMember = { ...member, id: `staff-${Date.now()}` };
      return {
        ...prev,
        staff: [...prev.staff, created],
        ...(created.role === 'POS Cashier' && created.phone
          ? {
              settings: {
                ...prev.settings,
                posCashierName: created.name,
                posCashierPhone: created.phone,
              },
            }
          : {}),
      };
    });
    showToast(
      updatedExisting
        ? `Updated team member ${member.name}`
        : `Added team member ${member.name}`
    );
  };

  const deleteStaffMember = (id: string) => {
    const target = data.staff.find((s) => s.id === id);
    if (target?.role === 'Store Owner') {
      showToast('Store Owner account cannot be removed');
      return;
    }
    setData((prev) => ({ ...prev, staff: prev.staff.filter((s) => s.id !== id) }));
    showToast('Removed team member');
  };

  const updateRolePermissions = (role: string, modules: ModuleId[]) => {
    if (role === 'Store Owner') return;
    const safeModules: ModuleId[] = modules.length > 0 ? modules : ['overview'];
    setData((prev) => ({
      ...prev,
      rolePermissions: {
        ...prev.rolePermissions,
        [role]: safeModules,
      },
    }));
    showToast(`Updated tool access for ${role}`);
  };

  const addCustomRole = (roleName: string, modules: ModuleId[]) => {
    const cleaned = roleName.trim();
    if (!cleaned) return;
    if (data.rolePermissions[cleaned]) {
      showToast(`Role "${cleaned}" already exists`);
      return;
    }
    setData((prev) => ({
      ...prev,
      rolePermissions: {
        ...prev.rolePermissions,
        [cleaned]: modules.length > 0 ? modules : ['overview'],
      },
    }));
    showToast(`Created custom role "${cleaned}"`);
  };

  const deleteCustomRole = (roleName: string) => {
    if (roleName === 'Store Owner') return;
    setData((prev) => {
      const next = { ...prev.rolePermissions };
      delete next[roleName];
      return { ...prev, rolePermissions: next };
    });
    if (activeRole === roleName) {
      setActiveRoleState('Store Owner');
    }
    showToast(`Deleted role "${roleName}"`);
  };

  const updateSeoSocial = (next: SeoSocialConfig) => {
    const normalizedChannels = (next.socialChannels ?? []).map((ch) => ({
      ...ch,
      url: normalizeSocialUrl(ch.url, ch.platform, ch.handle) || ch.url.trim(),
    }));
    const normalizedSeo: SeoSocialConfig = {
      ...next,
      socialChannels: normalizedChannels,
    };

    setData((prev) => {
      const hasIgEntry = normalizedChannels.some((c) => c.platform === 'Instagram');
      const connectedIg = normalizedChannels.find((c) => c.platform === 'Instagram' && c.connected);
      const hasFbEntry = normalizedChannels.some((c) => c.platform === 'Facebook');
      const connectedFb = normalizedChannels.find((c) => c.platform === 'Facebook' && c.connected);

      const nextFooterIg = hasIgEntry
        ? connectedIg
          ? normalizeSocialUrl(connectedIg.url, connectedIg.platform, connectedIg.handle)
          : ''
        : prev.settings.theme.footerInstagramUrl;
      const nextFooterFb = hasFbEntry
        ? connectedFb
          ? normalizeSocialUrl(connectedFb.url, connectedFb.platform, connectedFb.handle)
          : ''
        : prev.settings.theme.footerFacebookUrl;

      return {
        ...prev,
        seoSocial: normalizedSeo,
        settings: {
          ...prev.settings,
          theme: {
            ...prev.settings.theme,
            footerInstagramUrl: nextFooterIg,
            footerFacebookUrl: nextFooterFb,
          },
        },
      };
    });
    showToast('SEO & Social Media configuration saved');
  };

  const updateSettings = (next: StoreSettings) => {
    let blockedDecreaseFloor: number | null = null;
    let blockedNonOwner = false;

    setData((prev) => {
      const currentFloor = getBillModifyFloorMinutes(prev.settings.billModifyTimerMinutes);
      const requestedRaw =
        typeof next.billModifyTimerMinutes === 'number' &&
        Number.isFinite(next.billModifyTimerMinutes)
          ? Math.floor(next.billModifyTimerMinutes)
          : currentFloor;

      let resolvedTimer = currentFloor;
      if (requestedRaw !== currentFloor) {
        if (!isStoreOwner || activeRole !== 'Store Owner') {
          blockedNonOwner = true;
          resolvedTimer = currentFloor;
        } else if (requestedRaw < currentFloor) {
          blockedDecreaseFloor = currentFloor;
          resolvedTimer = currentFloor;
        } else {
          resolvedTimer = lockBillModifyFloorMinutes(
            Math.max(DEFAULT_BILL_MODIFY_MINUTES, requestedRaw)
          );
        }
      }

      const nextCashierPhone =
        next.posCashierPhone !== undefined
          ? next.posCashierPhone.trim()
          : prev.settings.posCashierPhone;
      const nextCashierName =
        next.posCashierName !== undefined
          ? next.posCashierName.trim()
          : prev.settings.posCashierName;
      const cashierSettingsChanged =
        next.posCashierPhone !== undefined &&
        next.posCashierPhone.trim() !== (prev.settings.posCashierPhone ?? '').trim();

      const syncedStaff = cashierSettingsChanged
        ? (() => {
            const activeCashierIdx = prev.staff.findIndex(
              (s) => s.role === 'POS Cashier' && s.active
            );
            if (activeCashierIdx < 0) return prev.staff;
            return prev.staff.map((s, idx) =>
              idx === activeCashierIdx
                ? {
                    ...s,
                    phone: nextCashierPhone || undefined,
                    ...(nextCashierName ? { name: nextCashierName } : {}),
                  }
                : s
            );
          })()
        : prev.staff;

      const normalizedIg =
        next.theme.footerInstagramUrl !== undefined
          ? normalizeSocialUrl(next.theme.footerInstagramUrl, 'Instagram') || ''
          : prev.settings.theme.footerInstagramUrl || '';
      const normalizedFb =
        next.theme.footerFacebookUrl !== undefined
          ? normalizeSocialUrl(next.theme.footerFacebookUrl, 'Facebook') || ''
          : prev.settings.theme.footerFacebookUrl || '';

      const igChanged = normalizedIg !== (prev.settings.theme.footerInstagramUrl || '');
      const fbChanged = normalizedFb !== (prev.settings.theme.footerFacebookUrl || '');

      let nextChannels = prev.seoSocial.socialChannels;
      if (igChanged) {
        const idx = nextChannels.findIndex((c) => c.platform === 'Instagram');
        if (idx >= 0) {
          nextChannels = nextChannels.map((c, i) =>
            i === idx ? { ...c, url: normalizedIg || c.url, connected: Boolean(normalizedIg) } : c
          );
        } else if (normalizedIg) {
          nextChannels = [
            ...nextChannels,
            {
              id: `soc-ig-${Date.now()}`,
              platform: 'Instagram',
              handle: `@${normalizedIg.split('/').filter(Boolean).pop() || 'onemorescoop'}`,
              url: normalizedIg,
              followers: 0,
              monthlyReach: 0,
              connected: true,
            },
          ];
        }
      }
      if (fbChanged) {
        const idx = nextChannels.findIndex((c) => c.platform === 'Facebook');
        if (idx >= 0) {
          nextChannels = nextChannels.map((c, i) =>
            i === idx ? { ...c, url: normalizedFb || c.url, connected: Boolean(normalizedFb) } : c
          );
        } else if (normalizedFb) {
          nextChannels = [
            ...nextChannels,
            {
              id: `soc-fb-${Date.now()}`,
              platform: 'Facebook',
              handle: normalizedFb.split('/').filter(Boolean).pop() || 'One More Scoop',
              url: normalizedFb,
              followers: 0,
              monthlyReach: 0,
              connected: true,
            },
          ];
        }
      }

      return {
        ...prev,
        staff: syncedStaff,
        seoSocial:
          nextChannels !== prev.seoSocial.socialChannels
            ? { ...prev.seoSocial, socialChannels: nextChannels }
            : prev.seoSocial,
        settings: {
          ...next,
          billModifyTimerMinutes: resolvedTimer,
          theme: {
            ...next.theme,
            footerInstagramUrl: normalizedIg,
            footerFacebookUrl: normalizedFb,
          },
          ...(nextCashierName !== undefined ? { posCashierName: nextCashierName } : {}),
          ...(nextCashierPhone !== undefined ? { posCashierPhone: nextCashierPhone } : {}),
        },
      };
    });

    if (blockedNonOwner) {
      showToast('Security Lock: Only Store Owner can modify the Bill Modify timer');
      return;
    }
    if (blockedDecreaseFloor !== null) {
      showToast(
        `Security Lock: Bill Modify timer (${blockedDecreaseFloor} min) cannot be decreased`
      );
      return;
    }
    showToast('Store, Theme & POS settings saved');
  };

  const registerStorefrontAccount: OmsContextValue['registerStorefrontAccount'] = (
    acc,
    options
  ) => {
    const phoneKey = normalizePhoneKey(acc.phone);
    const formattedPhone =
      phoneKey.length === 10
        ? formatIndianPhoneDisplay(acc.phone)
        : acc.phone && acc.phone !== 'Not added yet'
          ? acc.phone.trim()
          : '';
    const normalizedEmail = (acc.email || '').trim().toLowerCase();
    const created: StorefrontCustomerAccount = {
      ...acc,
      phone: formattedPhone || acc.phone,
      email: normalizedEmail || acc.email,
      id: `acc-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    setData((prev) => {
      const { welcomeBonusPoints } = resolveLoyaltyRules(prev.settings);
      const matchedCustomer = prev.customers.find(
        (c) =>
          (phoneKey.length === 10 && phonesMatch(c.phone, formattedPhone)) ||
          (normalizedEmail && c.email.trim().toLowerCase() === normalizedEmail)
      );
      const wasPosWalkin = matchedCustomer?.source === 'POS Walk-in';
      const nextCustomers = matchedCustomer
        ? prev.customers.map((c) => {
            if (c.id !== matchedCustomer.id) return c;
            const nextPoints = wasPosWalkin ? c.points + welcomeBonusPoints : c.points;
            return {
              ...c,
              name: !isGenericWalkinName(acc.name) ? acc.name.trim() : c.name,
              phone: formattedPhone || c.phone,
              email: normalizedEmail || c.email,
              locality: acc.locality || c.locality,
              birthday: acc.birthday || c.birthday,
              avatarUrl: acc.avatarUrl ?? c.avatarUrl,
              points: nextPoints,
              tier: resolveLoyaltyTier(c.lifetimeSpend, nextPoints),
              source: 'Registered Account' as const,
            };
          })
        : [
            {
              id: `cust-${Date.now()}`,
              name: acc.name,
              phone: formattedPhone || acc.phone,
              email: normalizedEmail || acc.email,
              locality: acc.locality || 'Renukoot, Sonbhadra',
              avatarUrl: acc.avatarUrl,
              birthday: acc.birthday || undefined,
              whatsappOptIn: true,
              tier: resolveLoyaltyTier(0, welcomeBonusPoints),
              points: welcomeBonusPoints,
              visits: 1,
              lifetimeSpend: 0,
              favoriteItem: 'Catering & Celebrations',
              lastVisit: 'Just now',
              source: 'Registered Account' as const,
            },
            ...prev.customers,
          ];

      // Link any prior anonymous POS walk-in bills under this mobile number to the registered name
      const nextOrders =
        phoneKey.length === 10 && !isGenericWalkinName(acc.name)
          ? prev.orders.map((ord) =>
              phonesMatch(ord.customerPhone, formattedPhone) &&
              isGenericWalkinName(ord.customerName)
                ? { ...ord, customerName: acc.name.trim() }
                : ord
            )
          : prev.orders;

      return {
        ...prev,
        storefrontAccount: created,
        customers: nextCustomers,
        orders: nextOrders,
      };
    });
    if (!options?.silent) {
      showToast(`Welcome ${acc.name}! Account & past POS records synced with Scoop Club`);
    }
  };

  const updateStorefrontAccount: OmsContextValue['updateStorefrontAccount'] = (patch) => {
    setData((prev) => {
      if (!prev.storefrontAccount) return prev;
      const rawUpdated: StorefrontCustomerAccount = {
        ...prev.storefrontAccount,
        ...patch,
      };
      const phoneKey = normalizePhoneKey(rawUpdated.phone);
      const formattedPhone =
        phoneKey.length === 10
          ? formatIndianPhoneDisplay(rawUpdated.phone)
          : rawUpdated.phone;
      const updated: StorefrontCustomerAccount = {
        ...rawUpdated,
        phone: formattedPhone,
      };
      const normalizedEmail = (updated.email || '').trim().toLowerCase();

      const matched = prev.customers.find(
        (c) =>
          (phoneKey.length === 10 && phonesMatch(c.phone, formattedPhone)) ||
          (normalizedEmail && c.email.trim().toLowerCase() === normalizedEmail)
      );

      const nextCustomers = matched
        ? prev.customers.map((c) =>
            c.id === matched.id
              ? {
                  ...c,
                  name: !isGenericWalkinName(updated.name) ? updated.name.trim() : c.name,
                  phone:
                    formattedPhone && formattedPhone !== 'Not added yet'
                      ? formattedPhone
                      : c.phone,
                  email: normalizedEmail || c.email,
                  locality: updated.locality || c.locality,
                  birthday: updated.birthday || c.birthday,
                  avatarUrl: updated.avatarUrl ?? c.avatarUrl,
                  source: 'Registered Account' as const,
                }
              : c
          )
        : [
            {
              id: `cust-${Date.now()}`,
              name: updated.name || 'Scoop Club Member',
              phone: formattedPhone,
              email: normalizedEmail,
              locality: updated.locality || 'Renukoot',
              avatarUrl: updated.avatarUrl,
              birthday: updated.birthday || undefined,
              whatsappOptIn: true,
              tier: resolveLoyaltyTier(
                0,
                resolveLoyaltyRules(prev.settings).welcomeBonusPoints
              ),
              points: resolveLoyaltyRules(prev.settings).welcomeBonusPoints,
              visits: 1,
              lifetimeSpend: 0,
              favoriteItem: 'Artisanal Gelato',
              lastVisit: 'Just now',
              source: 'Registered Account' as const,
            },
            ...prev.customers,
          ];

      const nextOrders =
        phoneKey.length === 10 && !isGenericWalkinName(updated.name)
          ? prev.orders.map((ord) =>
              phonesMatch(ord.customerPhone, formattedPhone) &&
              isGenericWalkinName(ord.customerName)
                ? { ...ord, customerName: updated.name.trim() }
                : ord
            )
          : prev.orders;

      return {
        ...prev,
        storefrontAccount: updated,
        customers: nextCustomers,
        orders: nextOrders,
      };
    });
    showToast('Account profile updated & synced to Admin');
  };

  const previewCustomerAsStorefrontUser = (cust: Customer) => {
    const account: StorefrontCustomerAccount = {
      id: `acc-${cust.id}`,
      name: cust.name,
      phone: cust.phone,
      email: cust.email,
      birthday: cust.birthday ?? '',
      locality: cust.locality,
      avatarUrl: cust.avatarUrl,
      createdAt: cust.lastVisit || 'Active Member',
    };
    setData((prev) => ({
      ...prev,
      storefrontAccount: account,
    }));
    setStorefrontSection('account');
    setActiveModuleState('storefront-preview');
    showToast(`Opened User Account Profile for ${cust.name}`);
  };

  const logoutStorefrontAccount = () => {
    setData((prev) => ({ ...prev, storefrontAccount: null }));
    showToast('Signed out of customer storefront account');
  };

  const addTrustCredential = (cred: Omit<TrustCredential, 'id'>) => {
    const id = `cred-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const created: TrustCredential = { ...cred, id };
    pendingLocalCredIdsRef.current.add(id);
    setData((prev) => ({
      ...prev,
      trustCredentials: [created, ...prev.trustCredentials],
    }));
    syncCredentialDocToFirestore(created);
    showToast(`Added "${created.title}"${created.showOnLandingPage ? ' & published to Landing Page' : ''}`);
  };

  const updateTrustCredential = (cred: TrustCredential) => {
    pendingLocalCredIdsRef.current.add(cred.id);
    setData((prev) => ({
      ...prev,
      trustCredentials: prev.trustCredentials.map((c) => (c.id === cred.id ? cred : c)),
    }));
    syncCredentialDocToFirestore(cred);
    showToast(`Updated "${cred.title}"`);
  };

  const deleteTrustCredential = (id: string) => {
    const found = data.trustCredentials.find((c) => c.id === id);
    pendingLocalCredIdsRef.current.delete(id);
    markCredentialDeleted(id);
    setData((prev) => ({
      ...prev,
      trustCredentials: prev.trustCredentials.filter((c) => c.id !== id),
    }));
    if (firebaseUser && isStoreOwner && !quotaPausedRef.current) {
      invalidateTrustCredsCache();
      void deleteDoc(doc(db, 'trustCredentials', id)).catch((err) => {
        if (isQuotaExceededError(err)) {
          quotaPausedRef.current = true;
          return;
        }
        console.error('Failed deleting trust credential from Firestore:', err);
      });
    }
    if (found) showToast(`Removed "${found.title}"`);
  };

  const toggleTrustCredentialLanding = (id: string) => {
    let updatedItem: TrustCredential | null = null;
    pendingLocalCredIdsRef.current.add(id);
    setData((prev) => ({
      ...prev,
      trustCredentials: prev.trustCredentials.map((c) => {
        if (c.id !== id) return c;
        updatedItem = { ...c, showOnLandingPage: !c.showOnLandingPage };
        return updatedItem;
      }),
    }));
    if (updatedItem) {
      syncCredentialDocToFirestore(updatedItem);
      showToast(
        (updatedItem as TrustCredential).showOnLandingPage
          ? `Published "${(updatedItem as TrustCredential).title}" on Customer Landing Page`
          : `Hidden "${(updatedItem as TrustCredential).title}" from Landing Page`
      );
    }
  };

  const toggleTrustCredentialVerified = (id: string) => {
    let updatedItem: TrustCredential | null = null;
    pendingLocalCredIdsRef.current.add(id);
    setData((prev) => ({
      ...prev,
      trustCredentials: prev.trustCredentials.map((c) => {
        if (c.id !== id) return c;
        updatedItem = { ...c, verified: !c.verified };
        return updatedItem;
      }),
    }));
    if (updatedItem) {
      syncCredentialDocToFirestore(updatedItem);
    }
  };

  const localDataMediaCount = useMemo(
    () => countInlineMediaDataUrls(data),
    [data]
  );

  const migrateLocalMediaToGoogleBucket = async () => {
    const snapshot = latestDataRef.current;
    const result = await migrateObjectMediaToGoogleBucket(
      snapshot,
      snapshot.settings.googleBucketConfig
    );
    if (result.uploadedCount > 0) {
      setData(result.migrated);
      showToast(
        `Migrated ${result.uploadedCount} media item${result.uploadedCount === 1 ? '' : 's'} to Google Storage Bucket`
      );
    } else if (result.failedCount > 0) {
      showToast(result.lastError || 'Google Bucket migration failed for existing media.');
    } else {
      showToast('All images & videos are already using cloud URLs.');
    }
    return {
      uploadedCount: result.uploadedCount,
      failedCount: result.failedCount,
      lastError: result.lastError,
    };
  };

  const resetDemoData = () => {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    localStorage.removeItem(CRED_SEEDED_KEY);
    localStorage.removeItem(CRED_DELETED_KEY);
    setData(buildDefaultData());
    setSelectedOutletId('outlet-01');
    setActiveRoleState('Store Owner');
    showToast('Demo data restored to storefront baseline');
  };

  return (
    <OmsContext.Provider
      value={{
        activeModule,
        setActiveModule,
        selectedCustomPageId,
        setSelectedCustomPageId,
        openCustomPage,
        bulkEventsTab,
        setBulkEventsTab,
        storefrontSection,
        storefrontNavNonce,
        setStorefrontSection,
        openStorefrontSection,
        activeRole,
        setActiveRole,
        allowedModulesForActiveRole,
        selectedOutletId,
        setSelectedOutletId,
        isOutletLocked,
        lockedOutletId,
        outlets: data.outlets,
        activeOutlet,
        serviceAreas: data.serviceAreas,
        menuCategories: data.menuCategories,
        dietaryTags: data.dietaryTags,
        menuItems: data.menuItems,
        orders: mergedOrders,
        ingredients: normalizedIngredients,
        customers: data.customers,
        birthdayConfig: data.birthdayConfig,
        birthdayLogs: data.birthdayLogs,
        campaigns: data.campaigns,
        bulkPackages: data.bulkPackages,
        bulkInquiries: data.bulkInquiries,
        cateringPricing: data.cateringPricing,
        cateringTeams: data.cateringTeams,
        organizedEvents: data.organizedEvents,
        decorItems: data.decorItems,
        giftItems: data.giftItems,
        cakeExamples: data.cakeExamples,
        cakeMaterials: data.cakeMaterials,
        lockedCakeDesigns: data.lockedCakeDesigns,
        foodExhibitionConfig: data.foodExhibitionConfig,
        exhibitionPresenters: data.exhibitionPresenters,
        cateringPartnerBrands: data.cateringPartnerBrands,
        masterChefs: data.masterChefs,
        eventOrganisers: data.eventOrganisers,
        exhibitionRegistrations: data.exhibitionRegistrations,
        mostLoved: data.mostLoved,
        lovedCombos: data.lovedCombos,
        reviews: data.reviews,
        staff: data.staff,
        rolePermissions: data.rolePermissions,
        seoSocial: data.seoSocial,
        settings: data.settings,
        trustCredentials: data.trustCredentials,
        storefrontAccount: data.storefrontAccount,
        pendingKitchenCount,
        pendingBulkCount,
        lowStockCount,
        isCampaignModalOpen,
        setIsCampaignModalOpen,
        selectedOrderId,
        setSelectedOrderId,
        posTargetOrderId,
        setPosTargetOrderId,
        posTargetMode,
        setPosTargetMode,
        canCancelOrders,
        toastMessage,
        showToast,
        advanceOrderStatus,
        createPosOrder,
        updateExistingOrder,
        confirmMorningPreOrder,
        cancelOrder,
        recordOrderReprint,
        upsertPosCustomer,
        addMenuCategory,
        deleteMenuCategory,
        addDietaryTag,
        deleteDietaryTag,
        toggleMenuItemAvailability,
        toggleMenuItemBestSeller,
        updateMenuItem,
        updateMenuItemImage,
        addMenuItem,
        deleteMenuItem,
        replaceAllMenuItems,
        syncMenuToCloudNow,
        restockIngredient,
        setIngredientOutletStock,
        addIngredient,
        updateIngredient,
        deleteIngredient,
        createCampaign,
        updateCampaign,
        deleteCampaign,
        toggleCampaignStatus,
        addCustomer,
        updateCustomer,
        deleteCustomer,
        adjustCustomerPoints,
        updateBirthdayConfig,
        logBirthdayWish,
        toggleBranchOrdering,
        addOutlet,
        updateOutlet,
        deleteOutlet,
        toggleServiceArea,
        addServiceArea,
        deleteServiceArea,
        updateBulkPackagePrice,
        toggleBulkPackageActive,
        addBulkPackage,
        updateBulkPackage,
        deleteBulkPackage,
        updateBulkInquiryStatus,
        addBulkInquiry,
        deleteBulkInquiry,
        updateCateringPricing,
        resetCateringPricing,
        addCateringTeam,
        updateCateringTeam,
        toggleCateringTeamActive,
        deleteCateringTeam,
        assignTeamToBulkInquiry,
        toggleEventPublished,
        addOrganizedEvent,
        updateOrganizedEvent,
        deleteOrganizedEvent,
        addDecorItem,
        updateDecorItem,
        deleteDecorItem,
        toggleDecorItemAvailable,
        toggleDecorItemFeatured,
        addGiftItem,
        updateGiftItem,
        deleteGiftItem,
        toggleGiftItemAvailable,
        toggleGiftItemFeatured,
        addCakeExample,
        updateCakeExample,
        deleteCakeExample,
        toggleCakeExampleFeatured,
        toggleCakeExampleActive,
        addCakeMaterial,
        updateCakeMaterial,
        deleteCakeMaterial,
        toggleCakeMaterialAvailable,
        saveLockedCakeDesign,
        updateLockedCakeDesignStatus,
        deleteLockedCakeDesign,
        pushLockedCakeToOrder,
        refreshSubmittedCakeDesigns,
        updateLovedOrderCount,
        toggleComboActive,
        addLovedCombo,
        deleteLovedCombo,
        toggleReviewApproved,
        toggleReviewFeatured,
        replyToReview,
        addReview,
        deleteReview,
        updateStaffRole,
        updateStaffOutlet,
        updateStaffPhone,
        updateStaffAvatar,
        toggleStaffActive,
        addStaffMember,
        deleteStaffMember,
        updateRolePermissions,
        addCustomRole,
        deleteCustomRole,
        updateSeoSocial,
        updateSettings,
        addTrustCredential,
        updateTrustCredential,
        deleteTrustCredential,
        toggleTrustCredentialLanding,
        toggleTrustCredentialVerified,
        registerStorefrontAccount,
        updateStorefrontAccount,
        previewCustomerAsStorefrontUser,
        updateFoodExhibitionConfig,
        addExhibitionPresenter,
        updateExhibitionPresenter,
        deleteExhibitionPresenter,
        togglePresenterApproved,
        togglePresenterFeatured,
        voteExhibitionPresenter,
        addCateringPartnerBrand,
        updateCateringPartnerBrand,
        deleteCateringPartnerBrand,
        toggleCateringPartnerActive,
        addMasterChef,
        updateMasterChef,
        deleteMasterChef,
        toggleMasterChefActive,
        addEventOrganiser,
        updateEventOrganiser,
        deleteEventOrganiser,
        toggleEventOrganiserActive,
        addExhibitionRegistration,
        updateExhibitionRegistrationStatus,
        deleteExhibitionRegistration,
        logoutStorefrontAccount,
        localDataMediaCount,
        migrateLocalMediaToGoogleBucket,
        resetDemoData,
      }}
    >
      {children}
    </OmsContext.Provider>
  );
}

export function useOms() {
  const ctx = useContext(OmsContext);
  if (!ctx) throw new Error('useOms must be used within OmsProvider');
  return ctx;
}
