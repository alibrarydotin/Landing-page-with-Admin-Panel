import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PdfCredentialViewerModal } from '../components/PdfCredentialViewerModal';
import { StorefrontFooter } from '../components/StorefrontFooter';
import { AboutContactView } from '../components/storefront/AboutContactView';
import { AccountModal } from '../components/storefront/AccountModal';
import { CartDrawer } from '../components/storefront/CartDrawer';
import { EventsView } from '../components/storefront/EventsView';
import { HomeView } from '../components/storefront/HomeView';
import { MenuView } from '../components/storefront/MenuView';
import { MostLovedView } from '../components/storefront/MostLovedView';
import { OffersView } from '../components/storefront/OffersView';
import { OrderTrackingView } from '../components/storefront/OrderTrackingView';
import { ProductModal } from '../components/storefront/ProductModal';
import { StorefrontHeader } from '../components/storefront/StorefrontHeader';
import { TestimonialsView } from '../components/storefront/TestimonialsView';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import {
  BulkInquiry,
  CustomerReview,
  EventDecorItem,
  MenuItem,
  StorefrontSection,
  TrustCredential,
} from '../types/oms';
import {
  BulkPrefillState,
  CartItem,
  CustomerProfile,
  OrderRecord,
  StorefrontRoute,
} from '../types/storefront';
import {
  DEFAULT_CUSTOMER_PROFILE,
  LS_CART_KEY,
  LS_FAVORITES_KEY,
  LS_ORDERS_KEY,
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

const STOREFRONT_ROUTES: StorefrontRoute[] = [
  'home',
  'menu',
  'top-picks',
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
    case 'menu':
    case 'decor':
      return 'menu';
    case 'catering':
      return 'offers';
    case 'reviews':
      return 'reviews';
    case 'certifications':
      return 'certifications';
    case 'account':
      return 'home';
    default:
      return 'home';
  }
}

interface StorefrontPreviewScreenProps {
  mode?: 'public' | 'admin-preview';
  onEnterAdmin?: () => void;
}

export function StorefrontPreviewScreen({
  mode = 'admin-preview',
  onEnterAdmin,
}: StorefrontPreviewScreenProps = {}) {
  const isPublic = mode === 'public';

  const {
    settings,
    menuItems,
    menuCategories,
    dietaryTags,
    decorItems,
    organizedEvents,
    mostLoved,
    lovedCombos,
    reviews: contextReviews,
    campaigns,
    bulkPackages,
    outlets,
    orders: contextOrders,
    trustCredentials,
    storefrontAccount,
    storefrontSection,
    setStorefrontSection,
    registerStorefrontAccount,
    updateStorefrontAccount,
    createPosOrder,
    addBulkInquiry,
    addReview,
    setActiveModule,
    toastMessage,
    showToast,
  } = useOms();

  const { firebaseUser, userProfile, isAuthorizedAdmin, isEmailVerified } = useAuth();

  // Route State
  const [activeRoute, setActiveRoute] = useState<StorefrontRoute>(() => {
    if (isPublic) {
      return parseStorefrontHash(window.location.hash) ?? 'home';
    }
    return mapLegacySectionToRoute(storefrontSection);
  });

  // Persistent Storefront Local States
  const [cart, setCart] = useState<CartItem[]>(() =>
    readStoredJson<CartItem[]>(LS_CART_KEY, [])
  );
  const [promoCode, setPromoCode] = useState<string>(() => readStoredPromo());
  const [profile, setProfile] = useState<CustomerProfile>(() =>
    readStoredJson<CustomerProfile>(LS_PROFILE_KEY, DEFAULT_CUSTOMER_PROFILE)
  );
  const [storedOrders, setStoredOrders] = useState<OrderRecord[]>(() =>
    readStoredJson<OrderRecord[]>(LS_ORDERS_KEY, [])
  );
  const [favorites, setFavorites] = useState<string[]>(() =>
    readStoredJson<string[]>(LS_FAVORITES_KEY, [])
  );
  const [storedReviews, setStoredReviews] = useState<CustomerReview[]>(() =>
    readStoredJson<CustomerReview[]>(LS_REVIEWS_KEY, [])
  );

  // UI Overlays & Cross-view Filters
  const [selectedMenuCategory, setSelectedMenuCategory] = useState<string>('All');
  const [bulkPrefill, setBulkPrefill] = useState<BulkPrefillState | null>(null);
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [activeOrderId, setActiveOrderId] = useState<string | null>(
    () => storedOrders[0]?.id ?? null
  );
  const [viewingCredential, setViewingCredential] = useState<TrustCredential | null>(null);
  const [localToast, setLocalToast] = useState<string | null>(null);

  const footerTapRef = useRef<{ count: number; lastTap: number }>({ count: 0, lastTap: 0 });
  const prevSectionRef = useRef<StorefrontSection>(storefrontSection);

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

  useEffect(() => {
    writeStoredJson(LS_REVIEWS_KEY, storedReviews);
  }, [storedReviews]);

  // Listen to browser hashchanges when in public mode
  useEffect(() => {
    if (!isPublic) return;
    const onHashChange = () => {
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
    if (prevSectionRef.current === storefrontSection) return;
    prevSectionRef.current = storefrontSection;
    if (storefrontSection === 'account') {
      setAccountOpen(true);
    } else {
      setActiveRoute(mapLegacySectionToRoute(storefrontSection));
    }
  }, [storefrontSection]);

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
        locality: prev.locality || userProfile.locality || 'Hindalco Colony',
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
            locality: userProfile.locality || 'Hindalco Colony',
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

  // Merged Reviews & Orders combining localStorage + live OmsContext
  const mergedReviews = useMemo(
    () => mergeReviewsWithStorage(contextReviews, storedReviews),
    [contextReviews, storedReviews]
  );

  const mergedOrders = useMemo(() => {
    const byId = new Map<string, OrderRecord>();
    storedOrders.forEach((o) => byId.set(o.id, o));
    contextOrders
      .filter((o) => o.channel === 'Website')
      .forEach((o) => {
        const mapped = mapOmsOrderToOrderRecord(o, settings.packagingFeeInr);
        const existing = byId.get(mapped.id);
        if (!existing) {
          byId.set(mapped.id, mapped);
        } else {
          // Keep richer local customization details while syncing live Kitchen status progression
          byId.set(mapped.id, {
            ...existing,
            statusStep: Math.max(existing.statusStep, mapped.statusStep) as 1 | 2 | 3 | 4,
          });
        }
      });
    return Array.from(byId.values());
  }, [storedOrders, contextOrders, settings.packagingFeeInr]);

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
    paymentMethod: 'UPI' | 'Card' | 'Cash';
    promoCode?: string;
    discountAmount: number;
    packagingFee: number;
    subtotal: number;
    total: number;
  }) => {
    const omsOrder = createPosOrder({
      outletId: outlets[0]?.id ?? 'outlet-01',
      channel: 'Website',
      fulfillment: payload.fulfillment,
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      items: cart.map((c) => ({
        menuItemId: c.menuItemId,
        name:
          c.kind === 'decor'
            ? `[Decor] ${c.name}`
            : c.selectedVariant.priceDelta > 0
              ? `${c.name} (${c.selectedVariant.label})`
              : c.name,
        qty: c.qty,
        unitPrice: c.unitPrice,
        notes: c.giftNote,
      })),
      total: payload.total,
      paymentMethod: payload.paymentMethod,
    });

    const cleanId = omsOrder.id.replace(/^#/, '');
    const record: OrderRecord = {
      id: cleanId,
      createdAt: 'Just now',
      statusStep: 1,
      fulfillment: payload.fulfillment,
      pickupSlot: payload.pickupSlot,
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      address: payload.address,
      items: cart,
      subtotal: payload.subtotal,
      discountAmount: payload.discountAmount,
      packagingFee: payload.packagingFee,
      promoCode: payload.promoCode,
      total: payload.total,
      paymentMethod: payload.paymentMethod,
    };

    const ptsPer100 = Math.max(1, settings.loyaltyPointsPer100 || 10);
    const earnedPoints = Math.max(ptsPer100, Math.floor(payload.total / 100) * ptsPer100);
    setStoredOrders((prev) => [record, ...prev]);
    setProfile((prev) => ({
      ...prev,
      name: prev.name || payload.customerName,
      phone: prev.phone || payload.customerPhone,
      address: payload.fulfillment === 'delivery' ? payload.address : prev.address,
      scoopPoints: prev.scoopPoints + earnedPoints,
    }));
    setCart([]);
    setCartOpen(false);
    setActiveOrderId(cleanId);
    notify(`Order #${cleanId} confirmed! +${earnedPoints} Scoop Points earned.`);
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
    const newRev: CustomerReview = {
      ...rev,
      id: `rev-sf-${Date.now()}`,
    };
    setStoredReviews((prev) => [newRev, ...prev]);
    addReview(rev);
    notify(
      rev.approved
        ? 'Thank you! Your review is now live.'
        : 'Thank you! Your review has been sent for verification.'
    );
  };

  const handleSubmitBulkInquiry = (
    inquiry: Omit<BulkInquiry, 'id' | 'createdAt' | 'status'>
  ): string => {
    addBulkInquiry(inquiry);
    const refId = `BLK-${Math.floor(1000 + Math.random() * 9000)}`;
    notify(`Bulk inquiry ${refId} sent to Renukoot Catering Desk!`);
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

  const handleSaveProfile = (next: CustomerProfile) => {
    setProfile(next);
    if (storefrontAccount) {
      updateStorefrontAccount({
        name: next.name || storefrontAccount.name,
        phone: next.phone || storefrontAccount.phone,
        email: next.email || storefrontAccount.email,
        locality: next.locality,
        birthday: next.birthday || '',
      });
    }
    notify('Scoop Club profile updated');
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
          ? `min-h-screen w-full overflow-x-clip flex flex-col text-[#1D1B17] ${getBackdropClass(activeTheme)}`
          : `rounded-2xl border border-[#D7C2B9]/80 shadow-sm overflow-hidden flex flex-col text-[#1D1B17] ${getBackdropClass(activeTheme)}`
      }
      style={rootStyle}
    >
      <StorefrontHeader
        activeRoute={activeRoute}
        onNavigate={navigateRoute}
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
        onOpenAccount={() => setAccountOpen(true)}
        customerName={profile.name}
        customerAvatar={profile.avatarUrl}
        storefrontAccount={storefrontAccount}
        settings={settings}
        isAdminPreview={!isPublic}
        onBackToThemeSettings={() => setActiveModule('settings')}
      />

      <main className="flex-1 flex flex-col">
        {activeRoute === 'home' && (
          <HomeView
            settings={settings}
            menuItems={menuItems}
            menuCategories={menuCategories}
            reviews={mergedReviews}
            outlets={outlets}
            trustCredentials={trustCredentials}
            favorites={favorites}
            onToggleFavorite={handleToggleFavorite}
            onQuickAdd={handleQuickAddMenu}
            onCustomize={(item) => setCustomizingItem(item)}
            onNavigate={navigateRoute}
            onSelectCategoryAndGoMenu={(cat) => {
              setSelectedMenuCategory(cat);
              navigateRoute('menu');
            }}
            onViewCredential={(cred) => setViewingCredential(cred)}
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
            onToggleFavorite={handleToggleFavorite}
            onQuickAdd={handleQuickAddMenu}
            onCustomize={(item) => setCustomizingItem(item)}
            onQuickAddDecor={handleQuickAddDecor}
          />
        )}

        {activeRoute === 'top-picks' && (
          <MostLovedView
            mostLoved={mostLoved}
            lovedCombos={lovedCombos}
            menuItems={menuItems}
            onQuickAdd={handleQuickAddMenu}
            onCustomize={(item) => setCustomizingItem(item)}
            onAddCombo={handleAddComboToCart}
          />
        )}

        {activeRoute === 'events' && (
          <EventsView
            events={organizedEvents}
            settings={settings}
            onBookSetup={(prefill) => {
              setBulkPrefill(prefill);
              navigateRoute('offers');
            }}
          />
        )}

        {activeRoute === 'offers' && (
          <OffersView
            campaigns={campaigns}
            bulkPackages={bulkPackages}
            profile={profile}
            loyaltyPointsPer100={settings.loyaltyPointsPer100}
            prefill={bulkPrefill}
            onApplyPromoAndOpenCart={(code) => {
              setPromoCode(code);
              setCartOpen(true);
              notify(`Promo ${code} ready in Cart`);
            }}
            onOpenAccount={() => setAccountOpen(true)}
            onSubmitBulkInquiry={handleSubmitBulkInquiry}
          />
        )}

        {activeRoute === 'reviews' && (
          <TestimonialsView
            reviews={mergedReviews}
            profile={profile}
            autoApprove={settings.autoApproveCustomerReviews ?? true}
            onAddReview={handleAddReview}
          />
        )}

        {(activeRoute === 'about' ||
          activeRoute === 'contact' ||
          activeRoute === 'certifications') && (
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
            isAdminPreview={!isPublic}
            onSelectOrder={setActiveOrderId}
            onSimulateNextStage={handleSimulateNextStage}
            onNavigate={navigateRoute}
          />
        )}
      </main>

      <StorefrontFooter
        settings={settings}
        outlets={outlets}
        onNavigateRoute={navigateRoute}
        onNavigateSection={(sec) => {
          setStorefrontSection(sec);
          navigateRoute(mapLegacySectionToRoute(sec));
        }}
        onJumpToMap={() => navigateRoute('contact')}
        onOpenAccount={() => setAccountOpen(true)}
        onBrandCopyrightTap={handleFooterBrandTap}
      />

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
        packagingFeeInr={settings.packagingFeeInr}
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

      <AccountModal
        open={accountOpen}
        isPublic={isPublic}
        profile={profile}
        favorites={favorites}
        menuItems={menuItems}
        orders={mergedOrders}
        onClose={() => setAccountOpen(false)}
        onSaveProfile={handleSaveProfile}
        onToggleFavorite={handleToggleFavorite}
        onTrackOrder={(orderId) => {
          setActiveOrderId(orderId);
          navigateRoute('tracking');
        }}
        onNavigate={navigateRoute}
        onEnterAdmin={onEnterAdmin}
      />

      {viewingCredential && (
        <PdfCredentialViewerModal
          credential={viewingCredential}
          settings={settings}
          outlet={outlets[0]}
          onClose={() => setViewingCredential(null)}
        />
      )}

      {/* Clean Toast Notification */}
      {visibleToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-5 py-3 rounded-full bg-[#411902] text-white text-xs font-semibold shadow-xl border border-[#FEB693]/35"
        >
          {visibleToast}
        </div>
      )}
    </div>
  );
}
