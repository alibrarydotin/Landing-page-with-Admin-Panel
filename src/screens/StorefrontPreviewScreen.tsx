import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StorefrontFooter } from '../components/StorefrontFooter';
import { lazyWithRetry } from '../utils/chunkLoadRecovery';

const PdfCredentialViewerModal = lazyWithRetry(() =>
  import('../components/PdfCredentialViewerModal').then((m) => ({
    default: m.PdfCredentialViewerModal,
  }))
);
import { CakeDesignStudio } from '../components/cake/CakeDesignStudio';
import {
  mapMenuItemToSignaturePreset,
  type SignatureCakePreset,
} from '../utils/signatureCakePresets';
import { AboutContactView } from '../components/storefront/AboutContactView';
import { CompanyProfileView } from '../components/storefront/CompanyProfileView';
import { AccountModal, AccountTabId } from '../components/storefront/AccountModal';
import { CartDrawer } from '../components/storefront/CartDrawer';
import { CustomerOrderEditModal } from '../components/storefront/CustomerOrderEditModal';
import { CateringBookingView } from '../components/storefront/CateringBookingView';
import { DecorGiftsHubView } from '../components/storefront/DecorGiftsHubView';
import { EventsView } from '../components/storefront/EventsView';
import { FoodExhibitionView } from '../components/storefront/FoodExhibitionView';
import { HomeView } from '../components/storefront/HomeView';
import { MenuView } from '../components/storefront/MenuView';
import { MostLovedView } from '../components/storefront/MostLovedView';
import { OffersView } from '../components/storefront/OffersView';
import { OrderTrackingView } from '../components/storefront/OrderTrackingView';
import { ProductModal } from '../components/storefront/ProductModal';
import {
  ComingSoonPreBookPayload,
  ComingSoonShowcase,
} from '../components/storefront/ComingSoonShowcase';
import { ServiceStatusNoticeCard } from '../components/storefront/ServiceStatusNoticeCard';
import { StoreClosedNoticeCard } from '../components/storefront/StoreClosedNoticeCard';
import { StorefrontHeader } from '../components/storefront/StorefrontHeader';
import { TestimonialsView } from '../components/storefront/TestimonialsView';
import { CustomPageRenderer } from '../components/CustomPageRenderer';
import {
  PageBannerEditableFields,
  PageBannerStudioModal,
} from '../components/pageBuilder/PageBannerStudioModal';
import { CatalogueHubView } from '../components/storefront/CatalogueHubView';
import { CatalogueItemDetailModal } from '../components/storefront/CatalogueItemDetailModal';
import { EventEnquiryBasketDrawer } from '../components/storefront/EventEnquiryBasketDrawer';
import { RetiredPageSunsetView } from '../components/storefront/RetiredPageSunsetView';
import {
  formatMasterPricingUnit,
  getInitialCatalogueSnapshot,
  loadAllCatalogueItems,
  loadMoreCatalogueItems,
  MasterCatalogueSnapshot,
  reconcileMasterPagesWithCustomOverrides,
  refreshMasterCatalogue,
  saveCataloguePage,
  subscribeMasterCatalogue,
  toCustomBuiltPageAdapter,
} from '../services/masterCatalogueService';
import {
  getVisitedCustomPages,
  mergeActiveRetiredPageNotices,
  recordVisitedCustomPage,
  subscribeRecycleBin,
  useNowTick,
} from '../services/recycleBinService';
import { resolveCustomPages } from '../utils/customPages';
import {
  bumpImageCacheVersion,
  stripImageCacheBustParam,
} from '../utils/smartCloudDedupe';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import {
  BulkInquiry,
  CakeDesignExample,
  CatalogueItemDoc,
  CustomerReview,
  EventDecorItem,
  LockedCakeDesign,
  MasterCataloguePageDoc,
  MenuItem,
  RecycleBinEntryDoc,
  StorefrontSection,
  TrustCredential,
} from '../types/oms';
import {
  BulkPrefillState,
  CartItem,
  CustomerProfile,
  EventEnquiryBasketItem,
  OrderRecord,
  StorefrontRoute,
} from '../types/storefront';
import { calculateEarnedPoints } from '../utils/loyaltyRules';
import {
  normalizePhoneKey,
  phonesMatch,
} from '../utils/occasionCalendar';
import { getStorefrontOrderingStatus } from '../utils/outletHours';
import { useServerClock } from '../utils/serverTime';
import {
  formatServiceResumeDisplay,
  getServiceControlByRoute,
  isRouteOrderingBlocked,
  resolveStorefrontServices,
} from '../utils/serviceControls';
import {
  DEFAULT_CUSTOMER_PROFILE,
  LS_CART_KEY,
  LS_FAVORITES_KEY,
  LS_ORDERS_KEY,
  cleanBaseAddress,
  LS_PROFILE_KEY,
  LS_REVIEWS_KEY,
  mapOmsOrderToOrderRecord,
  mergeReviewsWithStorage,
  readStoredJson,
  readStoredPromo,
  writeStoredJson,
  writeStoredPromo,
} from '../utils/storefrontStorage';
import {
  getBackdropClass,
  getBackdropInlineStyle,
  getStorefrontCssVars,
} from '../utils/themeEffects';

const LS_EVENT_BASKET_KEY = 'oms_event_enquiry_basket_v1';

const STOREFRONT_ROUTES: StorefrontRoute[] = [
  'home',
  'catalogue-hub',
  'menu',
  'cake-studio',
  'gifts-decor',
  'top-picks',
  'catering',
  'food-exhibition',
  'events',
  'offers',
  'reviews',
  'about',
  'contact',
  'tracking',
  'certifications',
];

function parseStorefrontHash(hash: string): StorefrontRoute | null {
  const clean = hash.replace(/^#\/?/, '').trim().toLowerCase() as StorefrontRoute;
  return STOREFRONT_ROUTES.includes(clean) ? clean : null;
}

function mapLegacySectionToRoute(section: StorefrontSection): StorefrontRoute {
  switch (section) {
    case 'home':
      return 'home';
    case 'menu':
      return 'menu';
    case 'decor':
      return 'gifts-decor';
    case 'catering':
      return 'catering';
    case 'food-exhibition':
      return 'food-exhibition';
    case 'reviews':
      return 'reviews';
    case 'certifications':
      return 'certifications';
    case 'about':
      return 'about';
    case 'account':
      return 'home';
    default:
      return 'home';
  }
}

interface StorefrontPreviewScreenProps {
  mode?: 'public' | 'admin-preview';
  onEnterAdmin?: () => void;
  onOpenBrochures?: () => void;
}

export function StorefrontPreviewScreen({
  mode = 'admin-preview',
  onEnterAdmin,
  onOpenBrochures,
}: StorefrontPreviewScreenProps = {}) {
  const isPublic = mode === 'public';

  const {
    settings,
    updateSettings,
    menuItems,
    menuCategories,
    dietaryTags,
    decorItems,
    giftItems,
    organizedEvents,
    mostLoved,
    lovedCombos,
    reviews: contextReviews,
    campaigns,
    bulkPackages,
    bulkInquiries,
    cateringPricing,
    cateringTeams,
    outlets,
    staff,
    orders: contextOrders,
    customers,
    trustCredentials,
    seoSocial,
    foodExhibitionConfig,
    exhibitionPresenters,
    cateringPartnerBrands,
    masterChefs,
    eventOrganisers,
    exhibitionRegistrations,
    cakeMaterials,
    cakeExamples,
    lockedCakeDesigns,
    saveLockedCakeDesign,
    updateLockedCakeDesignStatus,
    voteExhibitionPresenter,
    addExhibitionRegistration,
    storefrontAccount,
    storefrontSection,
    storefrontNavNonce,
    setStorefrontSection,
    registerStorefrontAccount,
    updateStorefrontAccount,
    createPosOrder,
    updateExistingOrder,
    addBulkInquiry,
    addReview,
    setActiveModule,
    toastMessage,
    showToast,
  } = useOms();

  const { firebaseUser, userProfile, isAuthorizedAdmin, isEmailVerified } = useAuth();

  // Route State
  const [activeCustomPageSlug, setActiveCustomPageSlug] = useState<string | null>(() => {
    const hash = window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
    if (hash.startsWith('custom-page/')) {
      return hash.replace('custom-page/', '') || null;
    }
    return null;
  });
  const [activeRoute, setActiveRoute] = useState<StorefrontRoute>(() => {
    if (isPublic) {
      const hash = window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
      if (hash.startsWith('custom-page/')) return 'custom-page';
      return parseStorefrontHash(window.location.hash) ?? 'home';
    }
    return mapLegacySectionToRoute(storefrontSection);
  });

  // Persistent Storefront Local States
  const [cart, setCart] = useState<CartItem[]>(() =>
    readStoredJson<CartItem[]>(LS_CART_KEY, [])
  );
  const cartQtyByItemId = useMemo(() => {
    const map: Record<string, number> = {};
    for (const entry of cart) {
      map[entry.menuItemId] = (map[entry.menuItemId] ?? 0) + entry.qty;
    }
    return map;
  }, [cart]);
  const [promoCode, setPromoCode] = useState<string>(() => readStoredPromo());
  const [profile, setProfile] = useState<CustomerProfile>(() => {
    const loaded = readStoredJson<CustomerProfile>(LS_PROFILE_KEY, DEFAULT_CUSTOMER_PROFILE);
    return {
      ...loaded,
      address: cleanBaseAddress(loaded.address || '', loaded.locality),
    };
  });
  const [storedOrders, setStoredOrders] = useState<OrderRecord[]>(() =>
    readStoredJson<OrderRecord[]>(LS_ORDERS_KEY, [])
  );
  const [favorites, setFavorites] = useState<string[]>(() =>
    readStoredJson<string[]>(LS_FAVORITES_KEY, [])
  );
  useEffect(() => {
    try {
      window.localStorage.removeItem(LS_REVIEWS_KEY);
    } catch {
      // ignore storage access issues
    }
  }, []);

  // UI Overlays & Cross-view Filters
  const [selectedMenuCategory, setSelectedMenuCategory] = useState<string>('All');
  const [decorGiftsInitialTab, setDecorGiftsInitialTab] = useState<'decor' | 'gifts' | undefined>(
    undefined
  );
  const [prefillCakeExample, setPrefillCakeExample] = useState<CakeDesignExample | null>(null);
  const [prefillSignaturePreset, setPrefillSignaturePreset] =
    useState<SignatureCakePreset | null>(null);
  const [prefillCakeDesign, setPrefillCakeDesign] = useState<LockedCakeDesign | null>(null);
  const [bulkPrefill, setBulkPrefill] = useState<BulkPrefillState | null>(null);
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(() => !isPublic && storefrontSection === 'account');
  const [accountInitialTab, setAccountInitialTab] = useState<AccountTabId | undefined>(undefined);
  const [activeOrderId, setActiveOrderId] = useState<string | null>(
    () => storedOrders[0]?.id ?? null
  );
  const [editingCustomerOrder, setEditingCustomerOrder] = useState<OrderRecord | null>(null);
  const [viewingCredential, setViewingCredential] = useState<TrustCredential | null>(null);
  const [localToast, setLocalToast] = useState<string | null>(null);
  const { nowMs } = useServerClock(30_000);
  const [masterCatalogue, setMasterCatalogue] = useState<MasterCatalogueSnapshot>(() =>
    getInitialCatalogueSnapshot({ publishedOnly: true })
  );
  const [eventBasket, setEventBasket] = useState<EventEnquiryBasketItem[]>(() =>
    readStoredJson<EventEnquiryBasketItem[]>(LS_EVENT_BASKET_KEY, [])
  );
  const [eventBasketOpen, setEventBasketOpen] = useState(false);
  const [selectedMasterModal, setSelectedMasterModal] = useState<{
    item: CatalogueItemDoc;
    page: MasterCataloguePageDoc | null;
    categoryName: string;
    subcategoryName: string;
  } | null>(null);

  const [loadingMoreCatalogue, setLoadingMoreCatalogue] = useState(false);

  const lastLocalBannerSaveAtRef = useRef(0);

  useEffect(() => {
    let lastForcedAt = 0;
    const unsub = subscribeMasterCatalogue({ publishedOnly: true }, setMasterCatalogue);

    const triggerFreshFetch = () => {
      const now = Date.now();
      if (now - lastLocalBannerSaveAtRef.current < 10_000) return;
      if (now - lastForcedAt < 15_000) return;
      lastForcedAt = now;
      void refreshMasterCatalogue({ publishedOnly: true, force: true }).then((fresh) => {
        if (Date.now() - lastLocalBannerSaveAtRef.current < 10_000) return;
        setMasterCatalogue(fresh);
      });
    };

    // Always pull latest published edits when opening the Live Customer Storefront.
    triggerFreshFetch();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') triggerFreshFetch();
    };
    window.addEventListener('focus', triggerFreshFetch);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      unsub();
      window.removeEventListener('focus', triggerFreshFetch);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  useEffect(() => {
    writeStoredJson(LS_EVENT_BASKET_KEY, eventBasket);
  }, [eventBasket]);

  const storefrontOutletStatus = useMemo(
    () => getStorefrontOrderingStatus(outlets, nowMs),
    [outlets, nowMs]
  );

  const storefrontServices = useMemo(
    () => resolveStorefrontServices(settings),
    [settings]
  );
  const activeRouteService = useMemo(
    () => getServiceControlByRoute(storefrontServices, activeRoute),
    [storefrontServices, activeRoute]
  );
  const menuPausedService = useMemo(
    () => isRouteOrderingBlocked(storefrontServices, 'menu'),
    [storefrontServices]
  );

  const footerTapRef = useRef<{ count: number; lastTap: number }>({ count: 0, lastTap: 0 });
  const prevNavRef = useRef<{ section: StorefrontSection; nonce: number }>({
    section: storefrontSection,
    nonce: storefrontNavNonce,
  });

  const notify = useCallback(
    (msg: string) => {
      showToast(msg);
      if (isPublic) {
        setLocalToast(msg);
        window.setTimeout(() => {
          setLocalToast((prev) => (prev === msg ? null : prev));
        }, 3200);
      }
    },
    [isPublic, showToast]
  );

  // Sync localStorage keys cleanly
  useEffect(() => {
    writeStoredJson(LS_CART_KEY, cart);
  }, [cart]);

  useEffect(() => {
    writeStoredPromo(promoCode);
  }, [promoCode]);

  useEffect(() => {
    writeStoredJson(LS_PROFILE_KEY, profile);
  }, [profile]);

  useEffect(() => {
    writeStoredJson(LS_ORDERS_KEY, storedOrders);
  }, [storedOrders]);

  useEffect(() => {
    writeStoredJson(LS_FAVORITES_KEY, favorites);
  }, [favorites]);



  // Listen to browser hashchanges when in public mode
  useEffect(() => {
    if (!isPublic) return;
    const onHashChange = () => {
      const clean = window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
      if (clean.startsWith('custom-page/')) {
        setActiveCustomPageSlug(clean.replace('custom-page/', '') || null);
        setActiveRoute('custom-page');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      const parsed = parseStorefrontHash(window.location.hash);
      if (parsed) {
        setActiveRoute(parsed);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [isPublic]);

  // Map Admin StorefrontPreview section triggers cleanly
  useEffect(() => {
    if (isPublic) return;
    if (
      prevNavRef.current.section === storefrontSection &&
      prevNavRef.current.nonce === storefrontNavNonce
    ) {
      return;
    }
    prevNavRef.current = { section: storefrontSection, nonce: storefrontNavNonce };
    if (storefrontSection === 'account') {
      setAccountOpen(true);
    } else {
      setAccountOpen(false);
      setActiveRoute(mapLegacySectionToRoute(storefrontSection));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [isPublic, storefrontSection, storefrontNavNonce]);

  // Hydrate Firebase verified user into local CustomerProfile silently on public storefront
  useEffect(() => {
    if (!isPublic || !firebaseUser || !isEmailVerified || !userProfile) return;
    if (!isAuthorizedAdmin) {
      const normalizedProfileEmail = (userProfile.email || '').trim().toLowerCase();
      setProfile((prev) => ({
        ...prev,
        name: prev.name || userProfile.displayName || firebaseUser.displayName || '',
        email: prev.email || normalizedProfileEmail || firebaseUser.email || '',
        phone: prev.phone || userProfile.phone || '',
        locality: prev.locality || userProfile.locality || 'Renukoot',
        birthday: prev.birthday || userProfile.birthday || '',
        avatarUrl: prev.avatarUrl || userProfile.photoURL || firebaseUser.photoURL || undefined,
      }));
      const currentOmsEmail = (storefrontAccount?.email || '').trim().toLowerCase();
      if (!storefrontAccount || currentOmsEmail !== normalizedProfileEmail) {
        registerStorefrontAccount(
          {
            name: userProfile.displayName || firebaseUser.displayName || 'One More Scoop Guest',
            phone: userProfile.phone || 'Not added yet',
            email: normalizedProfileEmail || firebaseUser.email || '',
            birthday: userProfile.birthday || '',
            locality: userProfile.locality || 'Renukoot',
            avatarUrl: userProfile.photoURL || firebaseUser.photoURL || undefined,
          },
          { silent: true }
        );
      }
    }
  }, [
    isPublic,
    firebaseUser,
    isEmailVerified,
    userProfile,
    isAuthorizedAdmin,
    storefrontAccount,
    registerStorefrontAccount,
  ]);

  // Sync admin-previewed customer into local CustomerProfile
  useEffect(() => {
    if (isPublic || !storefrontAccount) return;
    setProfile((prev) => ({
      ...prev,
      name: storefrontAccount.name,
      phone: storefrontAccount.phone,
      email: storefrontAccount.email,
      locality: storefrontAccount.locality,
      birthday: storefrontAccount.birthday,
      avatarUrl: storefrontAccount.avatarUrl,
    }));
  }, [isPublic, storefrontAccount]);

  const navigateRoute = useCallback(
    (route: StorefrontRoute) => {
      setActiveRoute(route);
      if (route !== 'custom-page') {
        setActiveCustomPageSlug(null);
      }
      if (isPublic) {
        const nextHash = `#${route}`;
        if (window.location.hash !== nextHash) {
          window.history.pushState(null, '', nextHash);
        }
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [isPublic]
  );

  const [binEntries, setBinEntries] = useState<RecycleBinEntryDoc[]>([]);
  const [visitedPageSlugs, setVisitedPageSlugs] = useState<string[]>(() =>
    getVisitedCustomPages()
  );

  useEffect(() => {
    return subscribeRecycleBin(setBinEntries);
  }, []);

  const hasPotentialRetiredNotices = useMemo(() => {
    const settingsHas = (settings.retiredPageNotices || []).some(
      (n) => new Date(n.expiresAtIso).getTime() > Date.now()
    );
    const binHas = binEntries.some(
      (e) =>
        e.entityType === 'page' &&
        e.wasPublished &&
        e.expiresAtIso &&
        new Date(e.expiresAtIso).getTime() > Date.now()
    );
    return settingsHas || binHas;
  }, [settings.retiredPageNotices, binEntries]);

  const retiredNowMs = useNowTick(hasPotentialRetiredNotices, 1000);

  const activeRetiredNotices = useMemo(() => {
    const liveSlugs = new Set(
      masterCatalogue.pages.filter((p) => p.status === 'published').map((p) => p.slug)
    );
    return mergeActiveRetiredPageNotices(
      settings.retiredPageNotices,
      binEntries,
      retiredNowMs
    ).filter((n) => !liveSlugs.has(n.slug));
  }, [settings.retiredPageNotices, binEntries, retiredNowMs, masterCatalogue.pages]);

  const navigateCustomPage = useCallback(
    (slug: string) => {
      setActiveCustomPageSlug(slug);
      setActiveRoute('custom-page');
      recordVisitedCustomPage(slug);
      setVisitedPageSlugs((prev) => (prev.includes(slug) ? prev : [slug, ...prev]));
      if (isPublic) {
        const nextHash = `#custom-page/${slug}`;
        if (window.location.hash !== nextHash) {
          window.history.pushState(null, '', nextHash);
        }
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [isPublic]
  );

  const activeRetiredNotice = useMemo(() => {
    if (!activeCustomPageSlug) return null;
    return activeRetiredNotices.find((n) => n.slug === activeCustomPageSlug) ?? null;
  }, [activeCustomPageSlug, activeRetiredNotices]);

  const customPages = useMemo(() => resolveCustomPages(settings), [settings]);
  const reconciledCataloguePages = useMemo(
    () => reconcileMasterPagesWithCustomOverrides(masterCatalogue.pages, customPages),
    [masterCatalogue.pages, customPages]
  );

  const activeMasterPage = useMemo(() => {
    const pubPages = reconciledCataloguePages
      .filter((p) => p.status === 'published')
      .sort((a, b) => a.sortOrder - b.sortOrder);
    if (!activeCustomPageSlug) return null;
    return pubPages.find((p) => p.slug === activeCustomPageSlug) ?? null;
  }, [reconciledCataloguePages, activeCustomPageSlug]);

  const activeCustomPage = useMemo(() => {
    if (activeMasterPage) {
      return toCustomBuiltPageAdapter(
        activeMasterPage,
        masterCatalogue.categories,
        masterCatalogue.items
      );
    }
    if (!activeCustomPageSlug) return customPages.find((p) => p.published) ?? null;
    return (
      customPages.find((p) => p.published && p.slug === activeCustomPageSlug) ??
      customPages.find((p) => p.published) ??
      null
    );
  }, [activeMasterPage, masterCatalogue.categories, masterCatalogue.items, customPages, activeCustomPageSlug]);

  const [bannerModalOpen, setBannerModalOpen] = useState(false);
  const [savingBanner, setSavingBanner] = useState(false);

  const handleSaveActivePageBanner = useCallback(
    async (patch: Partial<PageBannerEditableFields>) => {
      if (!activeCustomPage) return;
      setSavingBanner(true);
      try {
        const nowIso = new Date().toISOString();
        const nowMs = Date.parse(nowIso) || Date.now();
        const cleanBannerUrl =
          patch.bannerImageUrl !== undefined
            ? stripImageCacheBustParam(patch.bannerImageUrl)
            : undefined;
        const cleanAdditionalUrls = Array.isArray(patch.additionalBannerUrls)
          ? patch.additionalBannerUrls
              .map((u) => stripImageCacheBustParam(u))
              .filter(Boolean)
          : undefined;
        const sanitizedPatch: Partial<PageBannerEditableFields> = {
          ...patch,
          ...(cleanBannerUrl !== undefined ? { bannerImageUrl: cleanBannerUrl } : {}),
          ...(cleanAdditionalUrls !== undefined
            ? { additionalBannerUrls: cleanAdditionalUrls }
            : {}),
        };

        if (cleanBannerUrl) {
          bumpImageCacheVersion(cleanBannerUrl, nowMs);
        }
        cleanAdditionalUrls?.forEach((u) => bumpImageCacheVersion(u, nowMs));
        lastLocalBannerSaveAtRef.current = Date.now();

        const updatedCustom = {
          ...activeCustomPage,
          ...sanitizedPatch,
          updatedAtIso: nowIso,
        };
        const existingList = resolveCustomPages(settings);
        const matchesActive = (p: { id: string; slug: string }) =>
          p.id === activeCustomPage.id || p.slug === activeCustomPage.slug;
        const nextCustomPages = existingList.some(matchesActive)
          ? existingList.map((p) => (matchesActive(p) ? updatedCustom : p))
          : [...existingList, updatedCustom];

        updateSettings({
          ...settings,
          customPages: nextCustomPages,
        });

        if (activeMasterPage) {
          const updatedMaster: MasterCataloguePageDoc = {
            ...activeMasterPage,
            title: sanitizedPatch.title ?? activeMasterPage.title,
            subtitle: sanitizedPatch.subtitle ?? activeMasterPage.subtitle,
            categoryLabel: sanitizedPatch.categoryLabel ?? activeMasterPage.categoryLabel,
            customHeaderNote:
              sanitizedPatch.customHeaderNote ?? activeMasterPage.customHeaderNote,
            showBrandLogo: sanitizedPatch.showBrandLogo ?? activeMasterPage.showBrandLogo,
            showBanner: sanitizedPatch.showBanner ?? activeMasterPage.showBanner,
            bannerImageUrl:
              sanitizedPatch.bannerImageUrl !== undefined
                ? sanitizedPatch.bannerImageUrl
                : activeMasterPage.bannerImageUrl,
            additionalBannerUrls:
              sanitizedPatch.additionalBannerUrls ?? activeMasterPage.additionalBannerUrls,
            bannerHeight: sanitizedPatch.bannerHeight ?? activeMasterPage.bannerHeight,
            bannerOverlayOpacity:
              sanitizedPatch.bannerOverlayOpacity ?? activeMasterPage.bannerOverlayOpacity,
            primaryColor: sanitizedPatch.primaryColor ?? activeMasterPage.primaryColor,
            bgColor: sanitizedPatch.bgColor ?? activeMasterPage.bgColor,
            displayFont: sanitizedPatch.displayFont ?? activeMasterPage.displayFont,
            updatedAtIso: nowIso,
          };

          // Immediately sync React state so the new banner renders with zero delay or revert.
          setMasterCatalogue((prev) => ({
            ...prev,
            pages: prev.pages.map((p) => (p.id === updatedMaster.id ? updatedMaster : p)),
          }));

          const res = await saveCataloguePage(updatedMaster);
          if (res.syncedToCloud) {
            updateSettings({
              ...settings,
              customPages: nextCustomPages,
            });
            void refreshMasterCatalogue({ publishedOnly: false, force: true }).then((fresh) => {
              setMasterCatalogue(fresh);
            });
            notify(`Saved to Cloud ✓ — "${updatedCustom.title}" banner published live.`);
            setBannerModalOpen(false);
          } else if (res.requiresGoogleSignIn) {
            notify(
              'Saved locally for preview. Open your live website in a browser tab and sign in with Google (alibrary.in@gmail.com) to publish changes to Cloud Firestore for all customers.'
            );
          } else {
            notify(
              `⚠ Cloud save failed for "${updatedCustom.title}"${res.error ? `: ${res.error}` : ' — check Firestore rules.'}`
            );
          }
          return res;
        } else {
          notify(`Saved to Cloud ✓ — "${updatedCustom.title}" banner updated.`);
          setBannerModalOpen(false);
          return { syncedToCloud: true };
        }
      } finally {
        setSavingBanner(false);
      }
    },
    [activeCustomPage, activeMasterPage, settings, updateSettings, notify]
  );

  const handleAddToEventBasket = useCallback(
    (entry: EventEnquiryBasketItem) => {
      setEventBasket((prev) => [...prev, entry]);
      notify(`Added "${entry.title}" to Event Plan Basket`);
    },
    [notify]
  );

  // Find matching POS / CRM customer record by normalized 10-digit mobile (or email fallback)
  const activeCustomerPhone =
    profile.phone || userProfile?.phone || storefrontAccount?.phone || '';
  const activeCustomerEmail = (
    profile.email ||
    userProfile?.email ||
    storefrontAccount?.email ||
    ''
  )
    .trim()
    .toLowerCase();

  const linkedCustomer = useMemo(() => {
    const phoneKey = normalizePhoneKey(activeCustomerPhone);
    if (phoneKey.length === 10) {
      const byPhone = customers.find((c) => phonesMatch(c.phone, activeCustomerPhone));
      if (byPhone) return byPhone;
    }
    if (activeCustomerEmail) {
      return (
        customers.find((c) => (c.email || '').trim().toLowerCase() === activeCustomerEmail) ?? null
      );
    }
    return null;
  }, [customers, activeCustomerPhone, activeCustomerEmail]);

  // Hydrate saved POS details (points, photo, birthday, name) into customer account automatically
  useEffect(() => {
    if (!linkedCustomer) return;
    setProfile((prev) => {
      const nextPoints = linkedCustomer.points;
      const isGenericPrevName =
        !prev.name.trim() || prev.name.trim().toLowerCase().startsWith('walk-in guest');
      const isGenericLinkedName = linkedCustomer.name
        .trim()
        .toLowerCase()
        .startsWith('walk-in guest');
      const nextName =
        isGenericPrevName && !isGenericLinkedName ? linkedCustomer.name : prev.name;
      const nextEmail = prev.email || linkedCustomer.email || '';
      const nextBirthday = prev.birthday || linkedCustomer.birthday || '';
      const nextAvatar = prev.avatarUrl || linkedCustomer.avatarUrl || undefined;

      if (
        nextPoints === prev.scoopPoints &&
        nextName === prev.name &&
        nextEmail === prev.email &&
        nextBirthday === prev.birthday &&
        nextAvatar === prev.avatarUrl
      ) {
        return prev;
      }
      return {
        ...prev,
        name: nextName,
        email: nextEmail,
        birthday: nextBirthday,
        avatarUrl: nextAvatar,
        scoopPoints: nextPoints,
      };
    });
  }, [linkedCustomer]);

  // Live deduplicated reviews directly from OmsContext (instant sync with Admin deletes/approvals)
  const mergedReviews = useMemo(
    () => mergeReviewsWithStorage(contextReviews),
    [contextReviews]
  );

  const mergedOrders = useMemo(() => {
    const byId = new Map<string, OrderRecord>();
    storedOrders.forEach((o) => byId.set(o.id, o));
    const hasPhone = normalizePhoneKey(activeCustomerPhone).length === 10;

    contextOrders
      .filter((o) => {
        if (o.channel === 'Website') return true;
        if (hasPhone && phonesMatch(o.customerPhone, activeCustomerPhone)) return true;
        return false;
      })
      .forEach((o) => {
        const mapped = mapOmsOrderToOrderRecord(o, settings.packagingFeeInr);
        const existing = byId.get(mapped.id);
        if (!existing) {
          byId.set(mapped.id, mapped);
        } else {
          const existingSig = existing.items
            .map((it) => `${it.menuItemId}:${it.name}:${it.qty}:${it.unitPrice}`)
            .join('|');
          const mappedSig = mapped.items
            .map((it) => `${it.menuItemId}:${it.name}:${it.qty}:${it.unitPrice}`)
            .join('|');
          const wasEditedInOms =
            Boolean(mapped.lastEditedAtIso && mapped.lastEditedAtIso !== existing.lastEditedAtIso) ||
            existing.total !== mapped.total ||
            existing.items.length !== mapped.items.length ||
            existingSig !== mappedSig ||
            (existing.promoCode || '') !== (mapped.promoCode || '');

          byId.set(mapped.id, {
            ...existing,
            channel: existing.channel ?? mapped.channel,
            statusStep:
              mapped.status === 'Cancelled'
                ? mapped.statusStep
                : (Math.max(existing.statusStep, mapped.statusStep) as 1 | 2 | 3 | 4),
            status: mapped.status,
            cancelledAtIso: mapped.cancelledAtIso,
            cancelReason: mapped.cancelReason,
            lastEditedAtIso: mapped.lastEditedAtIso,
            reprintCount: mapped.reprintCount,
            paymentMethod: mapped.paymentMethod,
            items: wasEditedInOms ? mapped.items : existing.items,
            subtotal: wasEditedInOms ? mapped.subtotal : existing.subtotal,
            discountAmount: wasEditedInOms ? mapped.discountAmount : existing.discountAmount,
            packagingFee: wasEditedInOms ? mapped.packagingFee : existing.packagingFee,
            promoCode: wasEditedInOms ? mapped.promoCode : existing.promoCode,
            loyaltyDiscount: wasEditedInOms ? mapped.loyaltyDiscount : (mapped.loyaltyDiscount ?? existing.loyaltyDiscount),
            pointsRedeemed: wasEditedInOms ? mapped.pointsRedeemed : (mapped.pointsRedeemed ?? existing.pointsRedeemed),
            total: mapped.total,
          });
        }
      });
    return Array.from(byId.values());
  }, [storedOrders, contextOrders, settings.packagingFeeInr, activeCustomerPhone]);

  // Keep localStorage storedOrders synchronized whenever an order is updated/cancelled from OMS/POS
  useEffect(() => {
    if (storedOrders.length === 0 || contextOrders.length === 0) return;
    const contextById = new Map(contextOrders.map((o) => [(o.id || '').replace(/^#/, ''), o]));
    let changed = false;

    const nextStored = storedOrders.map((existing) => {
      const omsOrder = contextById.get(existing.id);
      if (!omsOrder) return existing;
      const mapped = mapOmsOrderToOrderRecord(omsOrder, settings.packagingFeeInr);
      const existingSig = existing.items
        .map((it) => `${it.menuItemId}:${it.name}:${it.qty}:${it.unitPrice}`)
        .join('|');
      const mappedSig = mapped.items
        .map((it) => `${it.menuItemId}:${it.name}:${it.qty}:${it.unitPrice}`)
        .join('|');
      const needsSync =
        existing.total !== mapped.total ||
        existing.status !== mapped.status ||
        existing.lastEditedAtIso !== mapped.lastEditedAtIso ||
        existing.paymentMethod !== mapped.paymentMethod ||
        existing.modifyDeadlineIso !== mapped.modifyDeadlineIso ||
        existing.modifyLocked !== mapped.modifyLocked ||
        Boolean(existing.isMorningPreOrder) !== Boolean(mapped.isMorningPreOrder) ||
        existing.preOrderConfirmedAtIso !== mapped.preOrderConfirmedAtIso ||
        (existing.promoCode || '') !== (mapped.promoCode || '') ||
        existingSig !== mappedSig;

      if (!needsSync) return existing;
      changed = true;
      return {
        ...existing,
        statusStep:
          mapped.status === 'Cancelled'
            ? mapped.statusStep
            : (Math.max(existing.statusStep, mapped.statusStep) as 1 | 2 | 3 | 4),
        status: mapped.status,
        cancelledAtIso: mapped.cancelledAtIso,
        cancelReason: mapped.cancelReason,
        lastEditedAtIso: mapped.lastEditedAtIso,
        reprintCount: mapped.reprintCount,
        outletId: mapped.outletId,
        modifyWindowMinutes: mapped.modifyWindowMinutes,
        modifyDeadlineIso: mapped.modifyDeadlineIso,
        modifyLocked: mapped.modifyLocked,
        modifyLockedAtIso: mapped.modifyLockedAtIso,
        isMorningPreOrder: mapped.isMorningPreOrder,
        preOrderOpenAtIso: mapped.preOrderOpenAtIso,
        preOrderConfirmedAtIso: mapped.preOrderConfirmedAtIso,
        preOrderConfirmedBy: mapped.preOrderConfirmedBy,
        paymentMethod: mapped.paymentMethod,
        items: mapped.items,
        subtotal: mapped.subtotal,
        discountAmount: mapped.discountAmount,
        packagingFee: mapped.packagingFee,
        promoCode: mapped.promoCode,
        loyaltyDiscount: mapped.loyaltyDiscount,
        pointsRedeemed: mapped.pointsRedeemed,
        total: mapped.total,
      };
    });

    if (changed) {
      setStoredOrders(nextStored);
    }
  }, [contextOrders, storedOrders, settings.packagingFeeInr]);

  const cartCount = useMemo(
    () => cart.reduce((sum, entry) => sum + entry.qty, 0),
    [cart]
  );

  const handleToggleFavorite = (itemId: string) => {
    setFavorites((prev) => {
      const exists = prev.includes(itemId);
      const next = exists ? prev.filter((id) => id !== itemId) : [itemId, ...prev];
      notify(exists ? 'Removed from favourites' : 'Saved to favourites');
      return next;
    });
  };

  const handleAddConfiguredCartItem = (incoming: CartItem) => {
    const itemRouteKey =
      incoming.kind === 'custom-cake'
        ? 'cake-studio'
        : incoming.kind === 'decor' || incoming.kind === 'gift'
          ? 'gifts-decor'
          : 'menu';
    const pausedTarget =
      isRouteOrderingBlocked(storefrontServices, itemRouteKey) || menuPausedService;
    if (pausedTarget) {
      notify(
        `${pausedTarget.name} is temporarily paused (${pausedTarget.suspendReason || 'Maintenance'}) — Next Start: ${formatServiceResumeDisplay(pausedTarget)}`
      );
      return;
    }
    setCart((prev) => {
      const match = prev.find((c) => c.cartItemId === incoming.cartItemId);
      if (match) {
        return prev.map((c) =>
          c.cartItemId === incoming.cartItemId ? { ...c, qty: c.qty + incoming.qty } : c
        );
      }
      return [...prev, incoming];
    });
    notify(`Added ${incoming.name} to cart`);
  };

  const handleAddLockedCakeToCart = (design: LockedCakeDesign) => {
    const brandsSummary = design.materialsSnapshot
      .map((m) => `${m.name} (${m.brandName})`)
      .slice(0, 4)
      .join(' · ');
    const toppings3DSummary =
      design.toppings3D && design.toppings3D.length > 0
        ? Object.entries(
            design.toppings3D.reduce<Record<string, number>>((acc, t) => {
              acc[t.label] = (acc[t.label] || 0) + 1;
              return acc;
            }, {})
          )
            .map(([label, count]) => `${count}× ${label}`)
            .join(', ')
        : '';
    const priceSummary =
      typeof design.signatureBasePrice === 'number' && design.signatureBaseTitle
        ? `Signature Base Cake (${design.signatureBaseTitle}): ₹${design.signatureBasePrice.toLocaleString('en-IN')} + Extra Toppings & Customizations: +₹${(design.signatureExtrasTotal ?? 0).toLocaleString('en-IN')} = Total: ₹${design.estimatedTotal.toLocaleString('en-IN')}`
        : design.priceBreakdown && design.priceBreakdown.length > 0
          ? design.priceBreakdown.map((l) => `${l.label}: ₹${l.amount}`).join(' + ')
          : '';
    handleAddConfiguredCartItem({
      cartItemId: `custom-cake::${design.lockCode}`,
      menuItemId: design.signatureSourceMenuItemId || `cake-${design.lockCode}`,
      name: design.signatureBaseTitle
        ? `Signature Cake · ${design.title}`
        : `Custom 3D Cake · ${design.title}`,
      category: 'Bespoke Cakes',
      image: design.snapshotDataUrl || design.referenceImageUrl,
      basePrice: design.estimatedTotal,
      selectedVariant: {
        label: `${design.weightKg}kg · ${design.tiers}-Tier · ${design.shape}${design.flavorName ? ` · ${design.flavorName}` : ''}`,
        priceDelta: 0,
      },
      selectedAddons: [],
      giftNote: `${design.flavorName ? `Flavor: ${design.flavorName} · ` : ''}Name: "${design.inscriptionText}" (${design.inscriptionStyle}) · Frosting: ${design.frostingColorHex.toUpperCase()} · Top Accent: ${(design.topAccentColorHex || design.accentColorHex).toUpperCase()} · Bottom Pipe: ${(design.bottomAccentColorHex || design.accentColorHex).toUpperCase()} · Drip: ${design.dripPlacement || 'Top Tier Only'} (${design.dripStyle || 'Classic Glossy'}) · Top Crown: ${design.topBorderStyle || 'Pearls'} · Bottom Border: ${design.bottomBorderStyle || 'Pearl Beading'} · Texture: ${design.sideTexture || 'Smooth Velvet'} · Finish: ${design.surfaceFinish || 'Matte Satin'}${toppings3DSummary ? ` · 3D Toppings: ${toppings3DSummary}` : ''}${priceSummary ? ` · Pricing: ${priceSummary}` : ''} · Event: ${design.eventDate} (${design.eventSlot}) · ${brandsSummary}`,
      qty: 1,
      unitPrice: design.estimatedTotal,
      kind: 'custom-cake',
      customCakeLockCode: design.lockCode,
      customCakeSpec: design,
    });
    setCartOpen(true);
  };

  const handleCustomizeCakeIn3D = (item: MenuItem) => {
    setPrefillCakeExample(null);
    setPrefillCakeDesign(null);
    setPrefillSignaturePreset(mapMenuItemToSignaturePreset(item));
    navigateRoute('cake-studio');
  };

  const handleQuickAddMenu = (item: MenuItem) => {
    const variant = { label: item.unitLabel.split('/')[0]?.trim() || 'Standard', priceDelta: 0 };
    handleAddConfiguredCartItem({
      cartItemId: `${item.id}::${variant.label}::::`,
      menuItemId: item.id,
      name: item.name,
      category: item.category,
      image: item.image,
      basePrice: item.price,
      selectedVariant: variant,
      selectedAddons: [],
      qty: 1,
      unitPrice: item.price,
      kind: 'menu',
    });
  };

  const handleQuickAddDecor = (kit: EventDecorItem) => {
    handleAddConfiguredCartItem({
      cartItemId: `${kit.id}::${kit.unit}::::`,
      menuItemId: kit.id,
      name: kit.name,
      category: 'Party Decor',
      image: kit.image,
      basePrice: kit.price,
      selectedVariant: { label: kit.unit, priceDelta: 0 },
      selectedAddons: [],
      qty: 1,
      unitPrice: kit.price,
      kind: 'decor',
    });
  };

  const handleAddComboToCart = (items: MenuItem[], comboTitle: string) => {
    items.forEach((item) => {
      const variant = {
        label: item.unitLabel.split('/')[0]?.trim() || 'Standard',
        priceDelta: 0,
      };
      setCart((prev) => {
        const key = `${item.id}::${variant.label}::::`;
        const match = prev.find((c) => c.cartItemId === key);
        if (match) {
          return prev.map((c) => (c.cartItemId === key ? { ...c, qty: c.qty + 1 } : c));
        }
        return [
          ...prev,
          {
            cartItemId: key,
            menuItemId: item.id,
            name: item.name,
            category: item.category,
            image: item.image,
            basePrice: item.price,
            selectedVariant: variant,
            selectedAddons: [],
            qty: 1,
            unitPrice: item.price,
            kind: 'menu',
          },
        ];
      });
    });
    notify(`Added ${comboTitle} (${items.length} items) to cart`);
    setCartOpen(true);
  };

  const handleUpdateCartQty = (cartItemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.cartItemId === cartItemId ? { ...c, qty: c.qty + delta } : c))
        .filter((c) => c.qty > 0)
    );
  };

  const handleRemoveCartItem = (cartItemId: string) => {
    setCart((prev) => prev.filter((c) => c.cartItemId !== cartItemId));
  };

  const handlePlaceOrder = (payload: {
    fulfillment: 'delivery' | 'pickup';
    pickupSlot?: string;
    customerName: string;
    customerPhone: string;
    address: string;
    rawAddress?: string;
    locality?: string;
    paymentMethod: 'UPI' | 'Card' | 'Cash';
    promoCode?: string;
    discountAmount: number;
    pointsRedeemed: number;
    loyaltyDiscount: number;
    packagingFee: number;
    subtotal: number;
    total: number;
    isMorningPreOrder?: boolean;
    preOrderOpenAtIso?: string;
  }) => {
    const isClosedPreOrder =
      !storefrontOutletStatus.status.isOpen || Boolean(payload.isMorningPreOrder);
    if (isClosedPreOrder && payload.paymentMethod === 'Cash') {
      notify(
        'Cash on Delivery is available during outlet hours — select UPI or Card to reserve for tomorrow morning.'
      );
      return;
    }
    if (menuPausedService) {
      notify(
        `Online ordering is temporarily paused (${menuPausedService.suspendReason || 'Maintenance'}) — Next Start: ${formatServiceResumeDisplay(menuPausedService)}.`
      );
      return;
    }
    const preOrderOpenAtIso =
      payload.preOrderOpenAtIso || storefrontOutletStatus.status.reopenAtIso;
    const omsOrder = createPosOrder({
      outletId: outlets[0]?.id ?? 'outlet-01',
      channel: 'Website',
      fulfillment: payload.fulfillment,
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      address: payload.address,
      promoCode: payload.promoCode,
      items: cart.map((c) => ({
        menuItemId: c.menuItemId,
        name:
          c.kind === 'custom-cake'
            ? `Custom Cake [${c.customCakeLockCode || 'BESPOKE'}] (${c.selectedVariant.label})`
            : c.kind === 'decor'
              ? c.selectedVariant.priceDelta > 0
                ? `[Decor] ${c.name} (${c.selectedVariant.label})`
                : `[Decor] ${c.name}`
              : c.kind === 'gift'
                ? c.selectedVariant.priceDelta > 0
                  ? `[Gift] ${c.name} (${c.selectedVariant.label})`
                  : `[Gift] ${c.name}`
                : c.selectedVariant.priceDelta > 0
                  ? `${c.name} (${c.selectedVariant.label})`
                  : c.name,
        qty: c.qty,
        unitPrice: c.unitPrice,
        notes: c.giftNote,
        ...(c.kind === 'custom-cake'
          ? {
              customCakeLockCode: c.customCakeLockCode,
              customCakeSpec: c.customCakeSpec,
            }
          : {}),
      })),
      total: payload.total,
      paymentMethod: payload.paymentMethod,
      startingGuestPoints: profile.scoopPoints,
      ...(isClosedPreOrder
        ? {
            isMorningPreOrder: true,
            ...(preOrderOpenAtIso ? { preOrderOpenAtIso } : {}),
          }
        : {}),
      ...(payload.pointsRedeemed > 0
        ? {
            pointsRedeemed: payload.pointsRedeemed,
            loyaltyDiscount: payload.loyaltyDiscount,
          }
        : {}),
    });

    cart.forEach((c) => {
      if (c.kind === 'custom-cake' && c.customCakeSpec?.id) {
        updateLockedCakeDesignStatus(c.customCakeSpec.id, 'Pushed to Order');
      }
    });

    const cleanId = (omsOrder.id || '').replace(/^#/, '');
    const record: OrderRecord = {
      id: cleanId,
      createdAt: omsOrder.createdAt || new Date().toISOString(),
      statusStep: 1,
      status: omsOrder.status,
      fulfillment: payload.fulfillment,
      pickupSlot: payload.pickupSlot,
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      address: payload.address,
      items: cart,
      subtotal: payload.subtotal,
      discountAmount: payload.discountAmount,
      ...(payload.pointsRedeemed > 0
        ? {
            pointsRedeemed: payload.pointsRedeemed,
            loyaltyDiscount: payload.loyaltyDiscount,
          }
        : {}),
      packagingFee: payload.packagingFee,
      promoCode: payload.promoCode,
      total: payload.total,
      paymentMethod: payload.paymentMethod,
      outletId: omsOrder.outletId,
      ...(omsOrder.modifyWindowMinutes !== undefined
        ? { modifyWindowMinutes: omsOrder.modifyWindowMinutes }
        : {}),
      ...(omsOrder.modifyDeadlineIso
        ? { modifyDeadlineIso: omsOrder.modifyDeadlineIso }
        : {}),
      ...(omsOrder.modifyLocked ? { modifyLocked: true } : {}),
      ...(omsOrder.modifyLockedAtIso
        ? { modifyLockedAtIso: omsOrder.modifyLockedAtIso }
        : {}),
      ...(omsOrder.isMorningPreOrder ? { isMorningPreOrder: true } : {}),
      ...(omsOrder.preOrderOpenAtIso ? { preOrderOpenAtIso: omsOrder.preOrderOpenAtIso } : {}),
    };

    const earnedPoints = calculateEarnedPoints(payload.total, settings);
    const redeemedPts = Math.max(0, Math.floor(payload.pointsRedeemed || 0));
    setStoredOrders((prev) => [record, ...prev]);
    if (isClosedPreOrder) {
      notify(
        `Morning Pre-Order #${cleanId} placed! Our POS Cashier will call you tomorrow at ${storefrontOutletStatus.status.openLabel || '10:30 AM'} to confirm.`
      );
    }
    setProfile((prev) => {
      const nextLocality = payload.locality || prev.locality;
      const nextAddress =
        payload.fulfillment === 'delivery'
          ? cleanBaseAddress(payload.rawAddress ?? payload.address, nextLocality)
          : cleanBaseAddress(prev.address, nextLocality);
      return {
        ...prev,
        name: prev.name || payload.customerName,
        phone: prev.phone || payload.customerPhone,
        locality: nextLocality,
        address: nextAddress,
        scoopPoints: Math.max(0, prev.scoopPoints - redeemedPts) + earnedPoints,
      };
    });
    setCart([]);
    setCartOpen(false);
    setActiveOrderId(cleanId);
    notify(
      redeemedPts > 0
        ? `Order #${cleanId} confirmed! Saved ₹${payload.loyaltyDiscount} (${redeemedPts} pts) & earned +${earnedPoints} pts.`
        : `Order #${cleanId} confirmed! +${earnedPoints} Scoop Points earned.`
    );
    navigateRoute('tracking');
  };

  const handleSimulateNextStage = (orderId: string) => {
    setStoredOrders((prev) => {
      const exists = prev.some((o) => o.id === orderId);
      if (exists) {
        return prev.map((o) =>
          o.id === orderId
            ? { ...o, statusStep: Math.min(4, o.statusStep + 1) as 1 | 2 | 3 | 4 }
            : o
        );
      }
      const fallback = mergedOrders.find((o) => o.id === orderId);
      if (!fallback) return prev;
      return [
        {
          ...fallback,
          statusStep: Math.min(4, fallback.statusStep + 1) as 1 | 2 | 3 | 4,
        },
        ...prev,
      ];
    });
    notify(`Updated live progress for #${orderId}`);
  };

  const handleAddReview = (rev: Omit<CustomerReview, 'id'>) => {
    addReview(rev);
    if (rev.customerAvatarUrl && !profile.avatarUrl) {
      setProfile((prev) => ({
        ...prev,
        avatarUrl: rev.customerAvatarUrl,
      }));
    }
    notify(
      rev.approved
        ? 'Thank you! Your review is now live.'
        : 'Thank you! Your review has been sent for verification.'
    );
  };

  const handleSubmitBulkInquiry = (
    inquiry: Omit<BulkInquiry, 'id' | 'createdAt' | 'status'>
  ): string => {
    const refId = addBulkInquiry(inquiry);
    notify(`Catering booking ${refId} sent live to Renukoot Catering Desk!`);
    return refId;
  };

  const handleSubmitContactInquiry = (payload: {
    name: string;
    phone: string;
    message: string;
  }) => {
    addBulkInquiry({
      contactName: payload.name,
      contactPhone: payload.phone,
      customerEmail: profile.email || undefined,
      eventType: 'General Parlour Inquiry',
      guestTier: 'Café / Cake Inquiry',
      eventDate: new Date().toISOString().slice(0, 10),
      venue: outlets[0]?.name || 'Renukoot Flagship',
      menuMix: ['Contact Desk Message'],
      notes: payload.message,
      estimatedQuote: 0,
    });
    notify('Message sent to Renukoot Parlour Admin Desk!');
  };

  const handlePreBookComingSoonService = (payload: ComingSoonPreBookPayload): string => {
    const refId = `PRE-${Math.floor(1000 + Math.random() * 9000)}`;
    addBulkInquiry({
      contactName: payload.customerName,
      contactPhone: payload.customerPhone,
      customerEmail: profile.email || undefined,
      eventType: `Pre-Book · ${payload.serviceName}`,
      guestTier: `${payload.packCount} ${payload.packCount === 1 ? 'Pack' : 'Packs'} · Live Batch`,
      eventDate: payload.preferredDate,
      venue: outlets[0]?.name || 'Renukoot Flagship · Live Studio Counter',
      menuMix: [payload.serviceName, payload.flavourPreference],
      notes: `Ref: ${refId}${payload.notes ? ` · Note: ${payload.notes}` : ''}`,
      estimatedQuote: payload.estimatedAmount,
    });
    notify(`Pre-booked ${payload.serviceName} (${refId}) — we will ping before pouring live!`);
    return refId;
  };

  const handleSaveProfile = (next: CustomerProfile) => {
    setProfile({
      ...next,
      address: cleanBaseAddress(next.address || '', next.locality),
    });
    if (storefrontAccount) {
      updateStorefrontAccount({
        name: next.name || storefrontAccount.name,
        phone: next.phone || storefrontAccount.phone,
        email: next.email || storefrontAccount.email,
        locality: next.locality,
        birthday: next.birthday || '',
        avatarUrl: next.avatarUrl,
      });
    } else if (next.phone.trim() || next.email.trim()) {
      registerStorefrontAccount(
        {
          name: next.name || 'One More Scoop Guest',
          phone: next.phone,
          email: next.email,
          locality: next.locality,
          birthday: next.birthday || '',
          avatarUrl: next.avatarUrl,
        },
        { silent: true }
      );
    }
    notify('Scoop Club profile updated & synced with POS counter');
  };

  const handleAccountCreated = (input: {
    name: string;
    phone: string;
    email: string;
    locality: string;
  }) => {
    setProfile((prev) => ({
      ...prev,
      name: input.name || prev.name,
      phone: input.phone || prev.phone,
      email: input.email || prev.email,
      locality: input.locality || prev.locality,
    }));
    registerStorefrontAccount(
      {
        name: input.name || 'One More Scoop Guest',
        phone: input.phone,
        email: input.email,
        locality: input.locality || profile.locality || 'Renukoot',
        birthday: profile.birthday || '',
        avatarUrl: profile.avatarUrl,
      },
      { silent: true }
    );
  };

  const handleFooterBrandTap = () => {
    if (!isPublic || !onEnterAdmin) return;
    const now = Date.now();
    if (now - footerTapRef.current.lastTap > 2500) {
      footerTapRef.current = { count: 1, lastTap: now };
      return;
    }
    const nextCount = footerTapRef.current.count + 1;
    footerTapRef.current = { count: nextCount, lastTap: now };
    if (nextCount >= 5) {
      footerTapRef.current = { count: 0, lastTap: 0 };
      onEnterAdmin();
    }
  };

  const visibleToast = isPublic ? localToast : toastMessage;

  const activeTheme = settings.theme;
  const rootStyle: React.CSSProperties = {
    ...getStorefrontCssVars(activeTheme),
    ...getBackdropInlineStyle(activeTheme),
    fontFamily: `"${activeTheme.bodyFont}", Raleway, sans-serif`,
  };

  return (
    <div
      className={
        isPublic
          ? `${activeRoute === 'cake-studio' ? 'h-[100dvh] overflow-hidden' : 'min-h-screen overflow-x-clip'} w-full flex flex-col text-[#1D1B17] ${getBackdropClass(activeTheme)}`
          : `rounded-none md:rounded-2xl border-0 md:border md:border-[#D7C2B9]/80 shadow-none md:shadow-sm overflow-x-clip flex flex-col text-[#1D1B17] ${getBackdropClass(activeTheme)}`
      }
      style={rootStyle}
    >
      <StorefrontHeader
        activeRoute={activeRoute}
        activeCustomPageSlug={activeCustomPageSlug}
        onNavigate={navigateRoute}
        onNavigateCustomPage={navigateCustomPage}
        onOpenBrochures={isPublic ? onOpenBrochures : undefined}
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
        eventBasketCount={eventBasket.length}
        onOpenEventBasket={() => setEventBasketOpen(true)}
        customMasterPages={reconciledCataloguePages}
        retiredPageNotices={activeRetiredNotices}
        nowMs={retiredNowMs}
        onOpenAccount={() => setAccountOpen(true)}
        customerName={profile.name}
        customerAvatar={profile.avatarUrl}
        storefrontAccount={storefrontAccount}
        settings={settings}
        services={storefrontServices}
        isAdminPreview={!isPublic}
        onBackToThemeSettings={() => setActiveModule('settings')}
      />

      <main className={`flex-1 flex flex-col ${activeRoute === 'cake-studio' && isPublic ? 'min-h-0 overflow-hidden' : ''}`}>
        {!storefrontOutletStatus.status.isOpen &&
          ['home', 'menu', 'cake-studio', 'gifts-decor', 'top-picks', 'offers'].includes(
            activeRoute
          ) && (
            <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-5">
              <StoreClosedNoticeCard
                outlet={storefrontOutletStatus.outlet}
                status={storefrontOutletStatus.status}
                theme={activeTheme}
              />
            </div>
          )}

        {activeRouteService?.status === 'inactive' && (
          <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-5">
            <ServiceStatusNoticeCard
              service={activeRouteService}
              theme={activeTheme}
              onBrowseActive={() => navigateRoute('home')}
            />
          </div>
        )}

        {activeRouteService?.status === 'coming-soon' && (
          <ComingSoonShowcase
            services={[activeRouteService]}
            theme={activeTheme}
            defaultCustomerName={profile.name}
            defaultCustomerPhone={profile.phone}
            onPreBookService={handlePreBookComingSoonService}
          />
        )}

        {activeRoute === 'home' && (
          <HomeView
            settings={settings}
            menuItems={menuItems}
            menuCategories={menuCategories}
            reviews={mergedReviews}
            outlets={outlets}
            trustCredentials={trustCredentials}
            organizedEvents={organizedEvents}
            mostLoved={mostLoved}
            lovedCombos={lovedCombos}
            bulkPackages={bulkPackages}
            cakeExamples={cakeExamples}
            decorItems={decorItems}
            giftItems={giftItems}
            services={storefrontServices}
            exhibitionConfig={foodExhibitionConfig}
            defaultCustomerName={profile.name}
            defaultCustomerPhone={profile.phone}
            favorites={favorites}
            cartQtyByItemId={cartQtyByItemId}
            onToggleFavorite={handleToggleFavorite}
            onQuickAdd={handleQuickAddMenu}
            onCustomize={(item) => setCustomizingItem(item)}
            onCustomizeIn3D={handleCustomizeCakeIn3D}
            onAddCombo={handleAddComboToCart}
            onPreBookService={handlePreBookComingSoonService}
            onNavigate={navigateRoute}
            onSelectCategoryAndGoMenu={(cat) => {
              setSelectedMenuCategory(cat);
              navigateRoute('menu');
            }}
            onSelectCakeExample={(ex) => {
              setPrefillSignaturePreset(null);
              setPrefillCakeDesign(null);
              setPrefillCakeExample(ex);
              navigateRoute('cake-studio');
            }}
            onOpenDecorGifts={(tab) => {
              setDecorGiftsInitialTab(tab);
              navigateRoute('gifts-decor');
            }}
            onSelectVenueHall={(venue, space) => {
              setBulkPrefill({
                selectedVenueId: venue.id,
                selectedVenueName: venue.name,
                selectedVenueAddress: venue.address,
                selectedVenueType: venue.venueType,
                selectedHallId: space?.id,
                selectedHallName: space?.name,
                selectedHallRentalInr: space?.baseRentalInr,
                selectedHallSeating: space?.capacitySeating,
                selectedHallFloating: space?.capacityFloating,
                selectedHallAreaSqFt: space?.areaSqFt,
                selectedHallIndoorOutdoor: space?.indoorOutdoor,
              });
              navigateRoute('catering');
              notify(
                space
                  ? `Selected "${space.name}" at ${venue.name} — Step 01 pre-filled`
                  : `Selected ${venue.name} — Step 01 pre-filled`
              );
            }}
            onViewCredential={(cred) => setViewingCredential(cred)}
            onOpenBrochures={isPublic ? onOpenBrochures : undefined}
          />
        )}

        {activeRoute === 'menu' && (
          <MenuView
            theme={activeTheme}
            menuItems={menuItems}
            menuCategories={menuCategories}
            dietaryTags={dietaryTags}
            decorItems={decorItems}
            selectedCategory={selectedMenuCategory}
            onSelectCategory={setSelectedMenuCategory}
            favorites={favorites}
            cartQtyByItemId={cartQtyByItemId}
            onToggleFavorite={handleToggleFavorite}
            onQuickAdd={handleQuickAddMenu}
            onCustomize={(item) => setCustomizingItem(item)}
            onCustomizeIn3D={handleCustomizeCakeIn3D}
            onQuickAddDecor={handleQuickAddDecor}
            onOpenCakeStudio={() => {
              setPrefillSignaturePreset(null);
              setPrefillCakeExample(null);
              navigateRoute('cake-studio');
            }}
            onOpenDecorGifts={(tab) => {
              setDecorGiftsInitialTab(tab);
              navigateRoute('gifts-decor');
            }}
          />
        )}

        {activeRoute === 'cake-studio' && (
          <CakeDesignStudio
            mode="storefront"
            theme={activeTheme}
            materials={cakeMaterials}
            examples={cakeExamples}
            prefillExample={prefillCakeExample}
            prefillSignaturePreset={prefillSignaturePreset}
            onClearSignaturePreset={() => setPrefillSignaturePreset(null)}
            prefillDesign={prefillCakeDesign}
            customerName={profile.name}
            customerPhone={profile.phone}
            defaultMediaProvider={settings.defaultMediaProvider}
            tierWeightRules={settings.cakeTierWeightRules}
            pricingConfig={settings.cakePricingConfig}
            isStoreOpen={
              !menuPausedService &&
              !isRouteOrderingBlocked(storefrontServices, 'cake-studio')
            }
            storeClosedReopenLabel={
              isRouteOrderingBlocked(storefrontServices, 'cake-studio')
                ? formatServiceResumeDisplay(
                    isRouteOrderingBlocked(storefrontServices, 'cake-studio')!
                  )
                : menuPausedService
                  ? formatServiceResumeDisplay(menuPausedService)
                  : storefrontOutletStatus.status.reopenDateTimeLabel ||
                    storefrontOutletStatus.status.openLabel
            }
            onLockDesign={saveLockedCakeDesign}
            onAddLockedCakeToCart={handleAddLockedCakeToCart}
            onNavigateGiftsDecor={(tab) => {
              setDecorGiftsInitialTab(tab);
              navigateRoute('gifts-decor');
            }}
            onNavigateCatering={() => navigateRoute('catering')}
            onNotify={notify}
          />
        )}

        {activeRoute === 'gifts-decor' && (
          <DecorGiftsHubView
            theme={activeTheme}
            decorItems={decorItems}
            giftItems={giftItems}
            cakeExamples={cakeExamples}
            initialSection={decorGiftsInitialTab}
            isStoreOpen={
              !menuPausedService &&
              !isRouteOrderingBlocked(storefrontServices, 'gifts-decor')
            }
            storeClosedReopenLabel={
              isRouteOrderingBlocked(storefrontServices, 'gifts-decor')
                ? formatServiceResumeDisplay(
                    isRouteOrderingBlocked(storefrontServices, 'gifts-decor')!
                  )
                : menuPausedService
                  ? formatServiceResumeDisplay(menuPausedService)
                  : storefrontOutletStatus.status.reopenDateTimeLabel ||
                    storefrontOutletStatus.status.openLabel
            }
            onAddCartItem={handleAddConfiguredCartItem}
            onSelectCakeExample={(ex) => {
              setPrefillSignaturePreset(null);
              setPrefillCakeDesign(null);
              setPrefillCakeExample(ex);
              navigateRoute('cake-studio');
            }}
            onNavigate={navigateRoute}
            onNotify={notify}
          />
        )}

        {activeRoute === 'top-picks' && (
          <MostLovedView
            mostLoved={mostLoved}
            lovedCombos={lovedCombos}
            menuItems={menuItems}
            cartQtyByItemId={cartQtyByItemId}
            onQuickAdd={handleQuickAddMenu}
            onCustomize={(item) => setCustomizingItem(item)}
            onAddCombo={handleAddComboToCart}
          />
        )}

        {activeRoute === 'catering' && (
          <CateringBookingView
            config={foodExhibitionConfig}
            cateringPricing={cateringPricing}
            cateringTeams={cateringTeams}
            bulkInquiries={bulkInquiries}
            bulkPackages={bulkPackages}
            menuItems={menuItems}
            partnerBrands={cateringPartnerBrands}
            masterChefs={masterChefs}
            eventOrganisers={eventOrganisers}
            profile={profile}
            settings={settings}
            prefill={bulkPrefill}
            isServicePaused={activeRouteService?.status === 'inactive'}
            servicePauseMessage={
              activeRouteService?.status === 'inactive'
                ? `${activeRouteService.name} is temporarily paused (${activeRouteService.suspendReason || 'Scheduled break'}) · Next Start: ${formatServiceResumeDisplay(activeRouteService)}`
                : undefined
            }
            activeServiceControl={activeRouteService}
            onSubmitCateringBooking={handleSubmitBulkInquiry}
            onNotify={notify}
            onOpenFoodExhibition={() => navigateRoute('food-exhibition')}
            onOpenCakeStudio={() => navigateRoute('cake-studio')}
            onOpenDecorGifts={(tab) => {
              setDecorGiftsInitialTab(tab);
              navigateRoute('gifts-decor');
            }}
          />
        )}

        {activeRoute === 'food-exhibition' && (
          <FoodExhibitionView
            config={foodExhibitionConfig}
            presenters={exhibitionPresenters}
            partnerBrands={cateringPartnerBrands}
            masterChefs={masterChefs}
            eventOrganisers={eventOrganisers}
            registrationsCount={exhibitionRegistrations.length}
            profile={profile}
            settings={settings}
            onVotePresenter={voteExhibitionPresenter}
            onRegisterExhibition={addExhibitionRegistration}
            onBookCateringWithPrefill={(prefill) => {
              setBulkPrefill(prefill);
              navigateRoute('catering');
            }}
            onOpenMyPasses={() => {
              setAccountInitialTab('exhibition-passes');
              setAccountOpen(true);
            }}
          />
        )}

        {activeRoute === 'events' && (
          <EventsView
            events={organizedEvents}
            settings={settings}
            onBookSetup={(prefill) => {
              setBulkPrefill(prefill);
              navigateRoute('catering');
            }}
            onNavigate={navigateRoute}
          />
        )}

        {activeRoute === 'offers' && (
          <OffersView
            campaigns={campaigns}
            bulkPackages={bulkPackages}
            cateringPricing={cateringPricing}
            profile={profile}
            livePoints={linkedCustomer?.points ?? profile.scoopPoints}
            settings={settings}
            loyaltyPointsPer100={settings.loyaltyPointsPer100}
            prefill={bulkPrefill}
            onApplyPromoAndOpenCart={(code) => {
              setPromoCode(code);
              setCartOpen(true);
              notify(`Promo ${code} ready in Cart`);
            }}
            onBrowseMenu={() => navigateRoute('menu')}
            onOpenAccount={() => setAccountOpen(true)}
            onSubmitBulkInquiry={handleSubmitBulkInquiry}
          />
        )}

        {activeRoute === 'reviews' && (
          <TestimonialsView
            reviews={mergedReviews}
            profile={profile}
            settings={settings}
            autoApprove={settings.autoApproveCustomerReviews ?? true}
            onAddReview={handleAddReview}
          />
        )}

        {activeRoute === 'about' && (
          <CompanyProfileView
            onNavigate={navigateRoute}
            onOpenBrochures={onOpenBrochures}
            whatsappOverride={outlets[0]?.phone || settings.posCashierPhone}
          />
        )}

        {(activeRoute === 'contact' || activeRoute === 'certifications') && (
          <AboutContactView
            mode={activeRoute}
            outlets={outlets}
            settings={settings}
            trustCredentials={trustCredentials}
            onNavigate={navigateRoute}
            onViewCredential={(cred) => setViewingCredential(cred)}
            onSubmitContactInquiry={handleSubmitContactInquiry}
          />
        )}

        {activeRoute === 'tracking' && (
          <OrderTrackingView
            orders={mergedOrders}
            activeOrderId={activeOrderId}
            outlets={outlets}
            settings={settings}
            staff={staff}
            lockedCakeDesigns={lockedCakeDesigns}
            isAdminPreview={!isPublic}
            onSelectOrder={setActiveOrderId}
            onSimulateNextStage={handleSimulateNextStage}
            onEditOrder={(ord) => setEditingCustomerOrder(ord)}
            onNavigate={navigateRoute}
          />
        )}

        {activeRoute === 'catalogue-hub' && (
          <CatalogueHubView
            pages={reconciledCataloguePages}
            categories={masterCatalogue.categories}
            subcategories={masterCatalogue.subcategories}
            items={masterCatalogue.items}
            heroConfig={settings.catalogueHubHero}
            retiredPageNotices={activeRetiredNotices}
            nowMs={retiredNowMs}
            onBackToHome={() => navigateRoute('home')}
            onOpenMasterPage={navigateCustomPage}
            onSelectItem={(item, pg) => {
              const catName =
                masterCatalogue.categories.find((c) => c.id === item.categoryId)?.name ||
                pg.categoryLabel;
              const subName =
                masterCatalogue.subcategories.find((s) => s.id === item.subcategoryId)?.name ||
                'Signature';
              setSelectedMasterModal({
                item,
                page: pg,
                categoryName: catName,
                subcategoryName: subName,
              });
            }}
            onAddCollectionToEventPlan={(pg, starterItem) => {
              if (starterItem) {
                const catName =
                  masterCatalogue.categories.find((c) => c.id === starterItem.categoryId)?.name ||
                  pg.categoryLabel;
                const subName =
                  masterCatalogue.subcategories.find((s) => s.id === starterItem.subcategoryId)
                    ?.name || 'Signature';
                handleAddToEventBasket({
                  basketItemId: `eb_${starterItem.id}_${Date.now().toString(36)}`,
                  catalogueItemId: starterItem.id,
                  pageId: pg.id,
                  pageTitle: pg.title,
                  categoryName: catName,
                  subcategoryName: subName,
                  title: starterItem.title,
                  image: starterItem.mainImageUrl || pg.bannerImageUrl || '',
                  basePrice: starterItem.basePrice,
                  selectedAddons: [],
                  qty: Math.max(1, starterItem.minQty || 1),
                  unitPrice: starterItem.basePrice,
                  pricingType: starterItem.pricingType,
                  unitLabel: formatMasterPricingUnit(
                    starterItem.pricingType,
                    starterItem.unitLabel
                  ),
                  functionPreference: 'Wedding / Reception',
                });
                return;
              }
              handleAddToEventBasket({
                basketItemId: `eb_col_${pg.id}_${Date.now().toString(36)}`,
                catalogueItemId: pg.id,
                pageId: pg.id,
                pageTitle: pg.title,
                categoryName: pg.categoryLabel,
                subcategoryName: 'Collection Consultation',
                title: `${pg.title} — Custom Package`,
                image: pg.bannerImageUrl || '',
                basePrice: 0,
                selectedAddons: [],
                qty: 1,
                unitPrice: 0,
                pricingType: 'custom_quotation',
                unitLabel: 'custom quote',
                functionPreference: 'Wedding / Reception',
              });
            }}
          />
        )}

        {activeRoute === 'catalogue-hub' && masterCatalogue.hasMoreItems && (
          <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pb-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={loadingMoreCatalogue}
              onClick={async () => {
                setLoadingMoreCatalogue(true);
                try {
                  await loadMoreCatalogueItems({ publishedOnly: true });
                } finally {
                  setLoadingMoreCatalogue(false);
                }
              }}
              className="px-5 py-2.5 rounded-full bg-[#411902] text-white text-xs font-bold hover:bg-[#5B2606] cursor-pointer disabled:opacity-50"
            >
              {loadingMoreCatalogue ? 'Loading more...' : 'Load More Offerings'}
            </button>
            <button
              type="button"
              disabled={loadingMoreCatalogue}
              onClick={async () => {
                setLoadingMoreCatalogue(true);
                try {
                  await loadAllCatalogueItems({ publishedOnly: true });
                } finally {
                  setLoadingMoreCatalogue(false);
                }
              }}
              className="px-5 py-2.5 rounded-full border border-[#411902]/30 bg-white text-[#411902] text-xs font-bold hover:bg-[#FFF8F0] cursor-pointer disabled:opacity-50"
            >
              Show All Published
            </button>
          </div>
        )}

        {activeRoute === 'custom-page' && activeRetiredNotice && !activeMasterPage ? (
          <RetiredPageSunsetView
            notice={activeRetiredNotice}
            nowMs={retiredNowMs}
            wasPreviouslyVisited={visitedPageSlugs.includes(activeRetiredNotice.slug)}
            onExploreServices={() => navigateRoute('catalogue-hub')}
            onReturnHome={() => navigateRoute('home')}
            onContactSupport={() => navigateRoute('contact')}
          />
        ) : activeRoute === 'custom-page' && activeCustomPage ? (
          <section className="max-w-7xl mx-auto w-full px-0 md:px-6 lg:px-8 pt-0 pb-12 md:py-8 overflow-x-hidden">
            {activeMasterPage?.slug === 'invitations-stationery' && (
              <div className="mx-4 md:mx-0 mt-4 md:mt-0 mb-4 md:mb-6 rounded-2xl border border-[#DFBA77]/80 bg-gradient-to-r from-[#2A0B14] via-[#4D1424] to-[#6B1A30] text-[#FFF9F0] p-4 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-md">
                <div className="space-y-1 max-w-2xl">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#DFBA77]">
                    Interactive Web Invite Showcase
                  </p>
                  <h2
                    className="text-xl sm:text-2xl font-bold leading-snug"
                    style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
                  >
                    Preview Live Interactive Wedding Card
                  </h2>
                  <p className="text-xs sm:text-sm text-[#F3DFB4]/90 leading-relaxed">
                    Tap to open the embossed hardcover cover, pull the golden silk tassel to reveal
                    the date, explore dress-code swatches, and test instant guest RSVP.
                  </p>
                </div>
                <a
                  href="#/invite/aarav-ananya-royal-wedding"
                  className="shrink-0 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-r from-[#F3DFB4] to-[#DFBA77] text-[#2A0B14] text-xs font-bold uppercase tracking-[0.12em] hover:opacity-95 whitespace-nowrap"
                >
                  <span>Preview Live Card</span>
                </a>
              </div>
            )}
            <CustomPageRenderer
              page={activeCustomPage}
              isAdminPreview={!isPublic}
              onEditBannerClick={isAuthorizedAdmin ? () => setBannerModalOpen(true) : undefined}
              onBackToCatalogue={() => navigateRoute('catalogue-hub')}
              masterPage={activeMasterPage ?? undefined}
              masterCategories={
                activeMasterPage
                  ? masterCatalogue.categories.filter((c) => c.pageId === activeMasterPage.id)
                  : undefined
              }
              masterSubcategories={
                activeMasterPage
                  ? masterCatalogue.subcategories.filter((s) => s.pageId === activeMasterPage.id)
                  : undefined
              }
              masterItems={
                activeMasterPage
                  ? masterCatalogue.items.filter((i) => i.pageId === activeMasterPage.id)
                  : undefined
              }
              onSelectMasterItem={(item, categoryName, subcategoryName) =>
                setSelectedMasterModal({
                  item,
                  page: activeMasterPage,
                  categoryName,
                  subcategoryName,
                })
              }
              onAddToEnquiryBasket={handleAddToEventBasket}
            />
            {masterCatalogue.hasMoreItems && (
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={loadingMoreCatalogue}
                  onClick={async () => {
                    setLoadingMoreCatalogue(true);
                    try {
                      await loadMoreCatalogueItems({ publishedOnly: true });
                    } finally {
                      setLoadingMoreCatalogue(false);
                    }
                  }}
                  className="px-5 py-2.5 rounded-full bg-[#411902] text-white text-xs font-bold hover:bg-[#5B2606] cursor-pointer disabled:opacity-50"
                >
                  {loadingMoreCatalogue ? 'Loading more...' : 'Load More Items'}
                </button>
                <button
                  type="button"
                  disabled={loadingMoreCatalogue}
                  onClick={async () => {
                    setLoadingMoreCatalogue(true);
                    try {
                      await loadAllCatalogueItems({ publishedOnly: true });
                    } finally {
                      setLoadingMoreCatalogue(false);
                    }
                  }}
                  className="px-5 py-2.5 rounded-full border border-[#411902]/30 bg-white text-[#411902] text-xs font-bold hover:bg-[#FFF8F0] cursor-pointer disabled:opacity-50"
                >
                  Show All Items
                </button>
              </div>
            )}
          </section>
        ) : null}
      </main>

      {activeRoute !== 'cake-studio' && (
        <StorefrontFooter
          settings={settings}
          outlets={outlets}
          seoSocial={seoSocial}
          onNavigateRoute={navigateRoute}
          onNavigateSection={(sec) => {
            setStorefrontSection(sec);
            navigateRoute(mapLegacySectionToRoute(sec));
          }}
          onJumpToMap={() => navigateRoute('contact')}
          onOpenAccount={() => setAccountOpen(true)}
          onBrandCopyrightTap={handleFooterBrandTap}
        />
      )}

      {/* Global Overlays */}
      <ProductModal
        item={customizingItem}
        onClose={() => setCustomizingItem(null)}
        onAddConfiguredItem={handleAddConfiguredCartItem}
      />

      <CartDrawer
        open={cartOpen}
        items={cart}
        promoCode={promoCode}
        campaigns={campaigns}
        profile={profile}
        customers={customers}
        settings={settings}
        serviceAreas={cateringPricing.serviceAreas}
        packagingFeeInr={settings.packagingFeeInr}
        outlet={storefrontOutletStatus.outlet}
        outletStatus={
          menuPausedService
            ? {
                ...storefrontOutletStatus.status,
                isOpen: false,
                state: 'paused',
                shortBadge: 'Paused',
                statusText: `${menuPausedService.name} Paused`,
                closureTitle: `${menuPausedService.name} Temporarily Paused`,
                closureReason:
                  menuPausedService.suspendReason || 'Temporary maintenance in progress.',
                reopenAtIso: menuPausedService.resumeAtIso,
                reopenDateTimeLabel: formatServiceResumeDisplay(menuPausedService),
              }
            : storefrontOutletStatus.status
        }
        theme={activeTheme}
        menuItems={menuItems}
        decorItems={decorItems}
        giftItems={giftItems}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onApplyPromo={(code) => {
          setPromoCode(code);
          notify(code ? `Promo ${code} updated` : 'Promo cleared');
        }}
        onClearPromo={() => setPromoCode('')}
        onPlaceOrder={handlePlaceOrder}
        onBrowseMenu={() => navigateRoute('menu')}
      />

      <CustomerOrderEditModal
        open={Boolean(editingCustomerOrder)}
        order={editingCustomerOrder}
        settings={settings}
        onClose={() => setEditingCustomerOrder(null)}
        onSave={(ord, updatedItems, newSubtotal, newTotal) => {
          const omsOrderId = ord.id.startsWith('#') ? ord.id : `#${ord.id}`;
          const nowIso = new Date().toISOString();
          updateExistingOrder({
            orderId: omsOrderId,
            customerName: ord.customerName,
            customerPhone: ord.customerPhone,
            items: updatedItems.map((it) => ({
              menuItemId: it.menuItemId,
              name: it.name,
              qty: it.qty,
              unitPrice: it.unitPrice,
              notes: it.giftNote,
              ...(it.customCakeLockCode ? { customCakeLockCode: it.customCakeLockCode } : {}),
              ...(it.customCakeSpec ? { customCakeSpec: it.customCakeSpec } : {}),
            })),
            total: newTotal,
            paymentMethod: ord.paymentMethod,
            pointsRedeemed: ord.pointsRedeemed,
            loyaltyDiscount: ord.loyaltyDiscount,
            promoCode: ord.promoCode,
            editedBy: ord.customerName || 'Customer',
          });
          setStoredOrders((prev) =>
            prev.map((row) =>
              row.id === ord.id
                ? {
                    ...row,
                    items: updatedItems,
                    subtotal: newSubtotal,
                    total: newTotal,
                    lastEditedAtIso: nowIso,
                  }
                : row
            )
          );
          notify(`Updated Order #${ord.id} — saved live!`);
        }}
      />

      <AccountModal
        open={accountOpen}
        isPublic={isPublic}
        profile={profile}
        linkedCustomer={linkedCustomer}
        settings={settings}
        favorites={favorites}
        menuItems={menuItems}
        orders={mergedOrders}
        outlets={outlets}
        lockedCakeDesigns={lockedCakeDesigns}
        bulkInquiries={bulkInquiries}
        cateringPricing={cateringPricing}
        initialTab={accountInitialTab}
        onEditOrder={(ord) => setEditingCustomerOrder(ord)}
        onClose={() => {
          setAccountOpen(false);
          setAccountInitialTab(undefined);
        }}
        onSaveProfile={handleSaveProfile}
        onAccountCreated={handleAccountCreated}
        onToggleFavorite={handleToggleFavorite}
        onOrderFavorite={(item) => {
          setAccountOpen(false);
          navigateRoute('menu');
          setCustomizingItem(item);
        }}
        onTrackOrder={(orderId) => {
          setActiveOrderId(orderId);
          navigateRoute('tracking');
        }}
        onNavigate={navigateRoute}
        onEnterAdmin={onEnterAdmin}
        retiredPageNotices={activeRetiredNotices}
        visitedPageSlugs={visitedPageSlugs}
        nowMs={retiredNowMs}
        onOpenRetiredPage={navigateCustomPage}
        onLoadSavedCake={(design) => {
          setPrefillCakeExample(null);
          setPrefillSignaturePreset(null);
          setPrefillCakeDesign(design);
          setAccountOpen(false);
          navigateRoute('cake-studio');
        }}
      />

      {viewingCredential && (
        <Suspense fallback={null}>
          <PdfCredentialViewerModal
            credential={viewingCredential}
            settings={settings}
            outlet={outlets[0]}
            onClose={() => setViewingCredential(null)}
          />
        </Suspense>
      )}

      {selectedMasterModal && (
        <CatalogueItemDetailModal
          item={selectedMasterModal.item}
          page={selectedMasterModal.page}
          categoryName={selectedMasterModal.categoryName}
          subcategoryName={selectedMasterModal.subcategoryName}
          onClose={() => setSelectedMasterModal(null)}
          onBackToCatalogue={() => navigateRoute('catalogue-hub')}
          onAddToQuickCart={({
            item,
            qty,
            selectedVariantLabel,
            finalUnitPrice,
            specialInstructions,
          }) => {
            const label = selectedVariantLabel || item.unitLabel || 'Standard';
            handleAddConfiguredCartItem({
              cartItemId: `mc::${item.id}::${label}`,
              menuItemId: item.id,
              name: selectedVariantLabel ? `${item.title} (${selectedVariantLabel})` : item.title,
              category: selectedMasterModal.categoryName,
              image: item.mainImageUrl,
              basePrice: item.basePrice,
              selectedVariant: { label, priceDelta: finalUnitPrice - item.basePrice },
              selectedAddons: [],
              giftNote: specialInstructions,
              qty,
              unitPrice: finalUnitPrice,
              kind: 'master-catalogue',
            });
          }}
          onAddToEnquiryBasket={handleAddToEventBasket}
        />
      )}

      <EventEnquiryBasketDrawer
        open={eventBasketOpen}
        items={eventBasket}
        customerUid={firebaseUser?.uid}
        defaultName={profile.name}
        defaultPhone={profile.phone}
        defaultEmail={profile.email}
        isEmailVerified={isEmailVerified}
        onClose={() => setEventBasketOpen(false)}
        onRemoveItem={(basketItemId) =>
          setEventBasket((prev) => prev.filter((item) => item.basketItemId !== basketItemId))
        }
        onClearBasket={() => setEventBasket([])}
        onSubmitted={(code) => {
          notify(`Event Enquiry ${code} submitted to One More Scoop Planner Desk!`);
        }}
      />

      {isAuthorizedAdmin && activeCustomPage && (
        <PageBannerStudioModal
          open={bannerModalOpen}
          page={{
            title: activeCustomPage.title,
            subtitle: activeCustomPage.subtitle,
            categoryLabel: activeCustomPage.categoryLabel,
            customHeaderNote: activeCustomPage.customHeaderNote || '',
            icon: activeCustomPage.icon,
            iconSizePx: activeCustomPage.iconSizePx,
            showBrandLogo: activeCustomPage.showBrandLogo,
            showBanner: activeCustomPage.showBanner,
            bannerImageUrl: activeCustomPage.bannerImageUrl,
            additionalBannerUrls: activeCustomPage.additionalBannerUrls || [],
            bannerHeight: activeCustomPage.bannerHeight || 'standard',
            bannerOverlayOpacity: Number.isFinite(Number(activeCustomPage.bannerOverlayOpacity))
              ? Number(activeCustomPage.bannerOverlayOpacity)
              : 42,
            primaryColor: activeCustomPage.primaryColor,
            bgColor: activeCustomPage.bgColor,
            displayFont: activeCustomPage.displayFont,
            bodyFont: activeCustomPage.bodyFont,
          }}
          saving={savingBanner}
          onClose={() => setBannerModalOpen(false)}
          onSave={handleSaveActivePageBanner}
          onNotify={(msg) => notify(msg)}
        />
      )}

      {/* Clean Toast Notification */}
      {visibleToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-4 md:right-5 z-50 px-5 py-3 rounded-full bg-[#411902] text-white text-xs font-semibold shadow-xl border border-[#FEB693]/35 max-w-[calc(100vw-2rem)]"
        >
          {visibleToast}
        </div>
      )}
    </div>
  );
}
