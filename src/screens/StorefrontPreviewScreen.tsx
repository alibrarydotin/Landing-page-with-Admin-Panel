import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CinematicHeroCarousel, SlowMoVideoPlayer } from '../components/CinematicHeroCarousel';
import { CustomerFeedbackSection } from '../components/CustomerFeedbackSection';
import { MenuThumbnail } from '../components/MenuThumbnail';
import { PdfCredentialViewerModal } from '../components/PdfCredentialViewerModal';
import { PdfThumbnailPreview } from '../components/PdfThumbnailPreview';
import { StoreLocationMap } from '../components/StoreLocationMap';
import { StorefrontFooter } from '../components/StorefrontFooter';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import { STITCH_LOGO_URL } from '../data/seedData';
import {
  BulkInquiry,
  EventDecorItem,
  MenuItem,
  TrustCredential,
  TrustCredentialCategory,
} from '../types/oms';
import {
  validateAndProcessEventVideo,
  validateAndProcessHeroImage,
  validateAndProcessProductImage,
} from '../utils/imageUpload';
import { downloadCredentialPdf } from '../utils/pdfReportEngine';

interface CartEntry {
  id: string;
  name: string;
  price: number;
  qty: number;
  kind: 'menu' | 'decor';
}

const LIVE_COUNTER_OPTIONS = [
  'Illuminated Italian Gelato Cart (6 Flavours)',
  'Live Belgian Waffle & Warm Brownie Station',
  'Gourmet Pasta & Garlic Bread Counter',
  'Artisanal Cold Coffee & Hazelnut Frappe Bar',
  'Custom Eggless Celebration Cake Table',
  'Chocolate Fountain & Fruit Skewers',
];

const DECOR_ADDON_OPTIONS = [
  'Luxury Pastel Balloon Arch & Fairy Lights',
  'Custom Name Neon / Welcome Easel Board',
  'Floral Backdrop & Cake Table Draping',
  'Golden Sparkler Fountain & Confetti Poppers',
  'Matching Party Tableware & Dessert Cups',
];

const GUEST_TIERS = [
  { label: '25 – 50 Guests', base: 7500 },
  { label: '50 – 100 Guests', base: 14500 },
  { label: '100 – 200 Guests', base: 26500 },
  { label: '200 – 400 Guests', base: 46000 },
  { label: '400+ Grand Celebration', base: 72000 },
];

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
    reviews,
    outlets,
    customers,
    orders,
    bulkInquiries,
    trustCredentials,
    storefrontAccount,
    storefrontSection: section,
    setStorefrontSection: setSection,
    registerStorefrontAccount,
    updateStorefrontAccount,
    previewCustomerAsStorefrontUser,
    logoutStorefrontAccount,
    createPosOrder,
    addBulkInquiry,
    addOrganizedEvent,
    addReview,
    setActiveModule,
    toastMessage,
    showToast,
  } = useOms();

  const {
    firebaseUser,
    userProfile,
    isAuthorizedAdmin,
    authActionLoading,
    authError,
    signInWithGoogle,
    signOutAdmin,
  } = useAuth();

  const pendingGoogleAuthRef = useRef(false);
  const footerTapRef = useRef<{ count: number; lastTap: number }>({ count: 0, lastTap: 0 });
  const storeMapSectionRef = useRef<HTMLElement | null>(null);

  const handleJumpToStoreMap = () => {
    setSection('menu');
    window.setTimeout(() => {
      storeMapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  // Unified Account / Login Router:
  // If a verified Owner/Staff signs in via Google from the Landing Page Account section,
  // automatically redirect straight into the Admin Console; regular Customers stay on the storefront.
  useEffect(() => {
    if (!isPublic || !pendingGoogleAuthRef.current) return;
    if (!firebaseUser || !userProfile) return;

    pendingGoogleAuthRef.current = false;
    if (isAuthorizedAdmin) {
      onEnterAdmin?.();
      return;
    }

    registerStorefrontAccount({
      name: userProfile.displayName || firebaseUser.displayName || 'One More Scoop Guest',
      phone: accPhone.trim() || 'Not added yet',
      email: userProfile.email || firebaseUser.email || '',
      birthday: accBirthday || '',
      locality: accLocality.trim() || 'Renukoot, Sonbhadra',
      avatarUrl: userProfile.photoURL || firebaseUser.photoURL || undefined,
    });
    showToast(`Welcome back, ${(userProfile.displayName || 'Guest').split(' ')[0]}!`);
  }, [isPublic, firebaseUser, userProfile, isAuthorizedAdmin, onEnterAdmin]);

  const handleUnifiedGoogleSignIn = async () => {
    if (isPublic && firebaseUser && isAuthorizedAdmin) {
      onEnterAdmin?.();
      return;
    }
    if (isPublic && firebaseUser && userProfile && !isAuthorizedAdmin) {
      registerStorefrontAccount({
        name: userProfile.displayName || firebaseUser.displayName || 'One More Scoop Guest',
        phone: accPhone.trim() || 'Not added yet',
        email: userProfile.email || firebaseUser.email || '',
        birthday: accBirthday || '',
        locality: accLocality.trim() || 'Renukoot, Sonbhadra',
        avatarUrl: userProfile.photoURL || firebaseUser.photoURL || undefined,
      });
      showToast(`Signed in as ${userProfile.displayName || userProfile.email}`);
      return;
    }
    pendingGoogleAuthRef.current = true;
    await signInWithGoogle();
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

  const theme = settings.theme;
  const radius =
    theme.cornerStyle === 'sharp' ? '4px' : theme.cornerStyle === 'pill' ? '24px' : '12px';
  const iconCls =
    theme.iconStyle === 'rounded'
      ? 'material-symbols-rounded'
      : theme.iconStyle === 'filled'
        ? 'material-symbols-outlined material-symbols-filled'
        : 'material-symbols-outlined';

  const [selectedCat, setSelectedCat] = useState<string>('All');
  const [selectedDiet, setSelectedDiet] = useState<string>('All');
  const [decorOccasion, setDecorOccasion] = useState<string>('All');
  const [certCategoryFilter, setCertCategoryFilter] = useState<'All' | TrustCredentialCategory>('All');
  const [viewingCredential, setViewingCredential] = useState<TrustCredential | null>(null);
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [cartOpen, setCartOpen] = useState(false);

  const publicCredentials = useMemo(
    () => trustCredentials.filter((c) => c.showOnLandingPage),
    [trustCredentials]
  );

  const homeFeaturedCredentials = useMemo(() => {
    const featured = publicCredentials.filter((c) => c.featuredOnHome);
    return (featured.length > 0 ? featured : publicCredentials).slice(0, 4);
  }, [publicCredentials]);

  const filteredPublicCredentials = useMemo(() => {
    if (certCategoryFilter === 'All') return publicCredentials;
    return publicCredentials.filter((c) => c.category === certCategoryFilter);
  }, [publicCredentials, certCategoryFilter]);

  // Customer Account Signup / Login form
  const [accName, setAccName] = useState(storefrontAccount?.name ?? '');
  const [accPhone, setAccPhone] = useState(storefrontAccount?.phone ?? '');
  const [accEmail, setAccEmail] = useState(storefrontAccount?.email ?? '');
  const [accBirthday, setAccBirthday] = useState(storefrontAccount?.birthday ?? '');
  const [accLocality, setAccLocality] = useState(
    storefrontAccount?.locality ?? 'Hindalco Colony, Renukoot'
  );
  const [accAvatarUrl, setAccAvatarUrl] = useState<string | undefined>(
    storefrontAccount?.avatarUrl
  );
  const signupAvatarRef = useRef<HTMLInputElement | null>(null);
  const profileAvatarRef = useRef<HTMLInputElement | null>(null);

  // Full Catering Booking Configurator State
  const [catEventType, setCatEventType] = useState('Birthday Party');
  const [catGuestTier, setCatGuestTier] = useState(GUEST_TIERS[1].label);
  const [catDate, setCatDate] = useState('2026-12-28');
  const [catTime, setCatTime] = useState('18:30');
  const [catVenue, setCatVenue] = useState('');
  const [catVenueType, setCatVenueType] =
    useState<NonNullable<BulkInquiry['venueType']>>('Banquet Hall');
  const [catCounters, setCatCounters] = useState<string[]>([
    'Illuminated Italian Gelato Cart (6 Flavours)',
    'Live Belgian Waffle & Warm Brownie Station',
  ]);
  const [catDecorAddons, setCatDecorAddons] = useState<string[]>([
    'Luxury Pastel Balloon Arch & Fairy Lights',
  ]);
  const [catDietary, setCatDietary] = useState<string[]>(['Pure Veg', 'Eggless']);
  const [catServingStyle, setCatServingStyle] = useState<
    NonNullable<BulkInquiry['servingStyle']>
  >('Live Counter Service');
  const [catCakeTier, setCatCakeTier] = useState('2-Tier Designer Eggless Cake (3 kg)');
  const [catStaffRequired, setCatStaffRequired] = useState(true);
  const [catDryIce, setCatDryIce] = useState(true);
  const [catNotes, setCatNotes] = useState('');
  const [catContactName, setCatContactName] = useState(storefrontAccount?.name ?? '');
  const [catContactPhone, setCatContactPhone] = useState(storefrontAccount?.phone ?? '');
  const [cateringSubmittedId, setCateringSubmittedId] = useState<string | null>(null);

  // Quick Event Media Uploader (Slow-Mo Video Clip + Photo) on Event Page
  const [showEventUploader, setShowEventUploader] = useState(false);
  const [newEvtTitle, setNewEvtTitle] = useState('');
  const [newEvtVenue, setNewEvtVenue] = useState('');
  const [newEvtCategory, setNewEvtCategory] = useState('Wedding');
  const [newEvtGuests, setNewEvtGuests] = useState('150 Guests');
  const [newEvtPhoto, setNewEvtPhoto] = useState('');
  const [newEvtVideo, setNewEvtVideo] = useState('');
  const [newEvtVideoMeta, setNewEvtVideoMeta] = useState('');
  const [newEvtSlowMo, setNewEvtSlowMo] = useState(0.65);
  const quickPhotoRef = useRef<HTMLInputElement | null>(null);
  const quickVideoRef = useRef<HTMLInputElement | null>(null);

  const handleQuickEventPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await validateAndProcessHeroImage(file);
      setNewEvtPhoto(res.dataUrl);
      showToast(`Event photo confirmed (${res.width}×${res.height}px)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid PNG/JPEG image');
    }
  };

  const handleQuickEventVideo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await validateAndProcessEventVideo(file);
      setNewEvtVideo(res.videoUrl);
      setNewEvtVideoMeta(`${res.format} · ${res.sizeMb} MB · ${newEvtSlowMo}× Slow-Mo`);
      showToast(`Slow-motion video clip ready (${res.sizeMb} MB)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid video clip');
    }
  };

  const handlePublishQuickEventMedia = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEvtTitle.trim()) {
      showToast('Please enter an event title');
      return;
    }
    if (!newEvtPhoto && !newEvtVideo) {
      showToast('Please upload an Event Photo or Slow-Motion Video Clip');
      return;
    }
    addOrganizedEvent({
      title: newEvtTitle.trim(),
      subtitle: newEvtVideo
        ? `Cinematic Slow-Mo Reel (${newEvtSlowMo}×) · ${newEvtCategory}`
        : `${newEvtCategory} Celebration Setup`,
      venue: newEvtVenue.trim() || 'Renukoot, Sonbhadra',
      guestCount: newEvtGuests.trim() || '120 Guests',
      setupHighlights: 'Live Artisanal Gelato Cart, Eggless Celebration Cake & Event Decor',
      image: newEvtPhoto || '/src/assets/images/event_gelato_cart_1797092463947.jpg',
      videoUrl: newEvtVideo || undefined,
      videoSlowMoRate: newEvtVideo ? newEvtSlowMo : undefined,
      videoMeta: newEvtVideo ? newEvtVideoMeta : undefined,
      categoryTag: newEvtCategory,
      rating: 5,
    });
    setNewEvtTitle('');
    setNewEvtVenue('');
    setNewEvtPhoto('');
    setNewEvtVideo('');
    setNewEvtVideoMeta('');
    setShowEventUploader(false);
    showToast('Event media published to Landing Page!');
  };

  const visibleMenu = useMemo(() => {
    return menuItems.filter((item) => {
      if (!item.available) return false;
      if (selectedCat !== 'All' && item.category !== selectedCat) return false;
      if (selectedDiet !== 'All' && !item.dietary.includes(selectedDiet)) return false;
      return true;
    });
  }, [menuItems, selectedCat, selectedDiet]);

  const decorOccasions = useMemo(() => {
    const uniq = Array.from(new Set(decorItems.map((d) => d.occasion)));
    return ['All', ...uniq];
  }, [decorItems]);

  const visibleDecor = useMemo(() => {
    return decorItems.filter(
      (d) => d.available && (decorOccasion === 'All' || d.occasion === decorOccasion)
    );
  }, [decorItems, decorOccasion]);

  const publishedEvents = useMemo(
    () => organizedEvents.filter((e) => e.published),
    [organizedEvents]
  );

  const approvedReviews = useMemo(
    () => reviews.filter((r) => r.approved).slice(0, 3),
    [reviews]
  );

  const addMenuToCart = (item: MenuItem) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.id === item.id);
      if (existing) {
        return prev.map((c) => (c.id === item.id ? { ...c, qty: c.qty + 1 } : c));
      }
      return [...prev, { id: item.id, name: item.name, price: item.price, qty: 1, kind: 'menu' }];
    });
    showToast(`Added ${item.name} to celebration bag`);
  };

  const addDecorToCart = (item: EventDecorItem) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.id === item.id);
      if (existing) {
        return prev.map((c) => (c.id === item.id ? { ...c, qty: c.qty + 1 } : c));
      }
      return [...prev, { id: item.id, name: item.name, price: item.price, qty: 1, kind: 'decor' }];
    });
    showToast(`Added ${item.name} to celebration bag`);
  };

  const updateCartQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.id === id ? { ...c, qty: c.qty + delta } : c))
        .filter((c) => c.qty > 0)
    );
  };

  const cartCount = cart.reduce((s, c) => s + c.qty, 0);
  const cartTotal = cart.reduce((s, c) => s + c.price * c.qty, 0);

  const handleCheckoutStorefrontOrder = () => {
    if (cart.length === 0) return;
    createPosOrder({
      outletId: outlets[0]?.id ?? 'outlet-01',
      channel: 'Website',
      fulfillment: 'delivery',
      customerName: storefrontAccount?.name || 'Website Guest',
      customerPhone: storefrontAccount?.phone,
      items: cart.map((c) => ({
        menuItemId: c.id,
        name: c.kind === 'decor' ? `[Decor] ${c.name}` : c.name,
        qty: c.qty,
        unitPrice: c.price,
      })),
      total: cartTotal,
      paymentMethod: 'Online Paid',
    });
    setCart([]);
    setCartOpen(false);
  };

  const estimatedCateringQuote = useMemo(() => {
    const tierBase = GUEST_TIERS.find((t) => t.label === catGuestTier)?.base ?? 14500;
    const countersCost = catCounters.length * 3200;
    const decorCost = catDecorAddons.length * 1450;
    const cakeCost = catCakeTier.includes('None') ? 0 : catCakeTier.includes('3-Tier') ? 5400 : 2800;
    const staffCost = catStaffRequired ? 2500 : 0;
    const dryIceCost = catDryIce ? 1200 : 0;
    return tierBase + countersCost + decorCost + cakeCost + staffCost + dryIceCost;
  }, [catGuestTier, catCounters, catDecorAddons, catCakeTier, catStaffRequired, catDryIce]);

  const toggleItemInList = (list: string[], val: string, setter: (next: string[]) => void) => {
    setter(list.includes(val) ? list.filter((x) => x !== val) : [...list, val]);
  };

  const handleSignupAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await validateAndProcessProductImage(file);
      setAccAvatarUrl(res.dataUrl);
      showToast(`Profile photo ready (${res.width}×${res.height}px)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Please select a valid PNG or JPEG photo');
    }
  };

  const handleProfileAvatarUpdate = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await validateAndProcessProductImage(file);
      updateStorefrontAccount({ avatarUrl: res.dataUrl });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Please select a valid PNG or JPEG photo');
    }
  };

  const matchedCustomerRecord = useMemo(() => {
    if (!storefrontAccount) return null;
    const norm = storefrontAccount.phone.replace(/[^\d]/g, '');
    return (
      customers.find((c) => c.phone.replace(/[^\d]/g, '') === norm) ??
      customers.find((c) => c.name.toLowerCase() === storefrontAccount.name.toLowerCase()) ??
      null
    );
  }, [customers, storefrontAccount]);

  const userOrders = useMemo(() => {
    if (!storefrontAccount) return [];
    const norm = storefrontAccount.phone.replace(/[^\d]/g, '');
    return orders.filter(
      (o) =>
        (o.customerPhone && o.customerPhone.replace(/[^\d]/g, '') === norm) ||
        o.customerName.toLowerCase() === storefrontAccount.name.toLowerCase()
    );
  }, [orders, storefrontAccount]);

  const userCateringRequests = useMemo(() => {
    if (!storefrontAccount) return [];
    const norm = storefrontAccount.phone.replace(/[^\d]/g, '');
    return bulkInquiries.filter(
      (b) =>
        b.contactPhone.replace(/[^\d]/g, '') === norm ||
        b.contactName.toLowerCase() === storefrontAccount.name.toLowerCase()
    );
  }, [bulkInquiries, storefrontAccount]);

  const handleRegisterAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!accName.trim() || !accPhone.trim()) return;
    registerStorefrontAccount({
      name: accName.trim(),
      phone: accPhone.trim(),
      email: accEmail.trim() || `${accName.trim().toLowerCase().replace(/\s+/g, '.')}@guest.in`,
      birthday: accBirthday,
      locality: accLocality.trim() || 'Renukoot, Sonbhadra',
      avatarUrl: accAvatarUrl,
    });
    setCatContactName(accName.trim());
    setCatContactPhone(accPhone.trim());
  };

  const handleSubmitCatering = (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = (storefrontAccount?.name || catContactName).trim();
    const finalPhone = (storefrontAccount?.phone || catContactPhone).trim();
    if (!finalName || !finalPhone || !catVenue.trim()) {
      showToast('Please enter contact name, phone, and event venue');
      return;
    }
    addBulkInquiry({
      contactName: finalName,
      contactPhone: finalPhone,
      customerEmail: storefrontAccount?.email,
      eventType: catEventType,
      guestTier: catGuestTier,
      eventDate: catDate,
      eventTime: catTime,
      venue: catVenue.trim(),
      venueType: catVenueType,
      menuMix: catCounters,
      liveCounters: catCounters,
      decorAddons: catDecorAddons,
      dietaryPrefs: catDietary,
      servingStyle: catServingStyle,
      cakeTier: catCakeTier,
      staffRequired: catStaffRequired,
      dryIceBackup: catDryIce,
      notes: catNotes.trim(),
      estimatedQuote: estimatedCateringQuote,
    });
    setCateringSubmittedId(`₹${estimatedCateringQuote.toLocaleString('en-IN')}`);
    setCatVenue('');
    setCatNotes('');
  };

  return (
    <div
      className={
        isPublic
          ? 'min-h-screen w-full overflow-x-clip flex flex-col'
          : 'rounded-lg border border-light-outline-variant/60 shadow-sm overflow-hidden flex flex-col'
      }
      style={{
        backgroundColor: theme.backgroundColor,
        fontFamily: `"${theme.bodyFont}", sans-serif`,
      }}
    >
      {/* Storefront Header */}
      <header
        className={`px-gutter-xl py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md border-b ${
          isPublic ? 'sticky top-0 z-30 shadow-xs backdrop-blur-md' : ''
        }`}
        style={{
          backgroundColor: theme.surfaceColor,
          borderColor: `${theme.primaryColor}20`,
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-12 h-10 rounded overflow-hidden flex items-center justify-center bg-white border border-black/10 p-1 shrink-0">
            <img
              src={theme.brandLogoUrl || STITCH_LOGO_URL}
              alt="One More Scoop"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <p
              className="font-bold text-lg truncate"
              style={{ fontFamily: `"${theme.displayFont}", serif`, color: theme.primaryColor }}
            >
              One More Scoop
            </p>
            <p className="text-xs opacity-70 truncate">
              {isPublic
                ? 'Artisanal Ice Cream · Waffles · Cakes · Renukoot'
                : `Live Customer Storefront · Theme: ${theme.presetName}`}
            </p>
          </div>
        </div>

        <nav className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'menu', label: 'Menu & Desserts', icon: 'icecream' },
              { id: 'decor', label: 'Party & Event Decor', icon: 'celebration' },
              { id: 'catering', label: 'Event Catering', icon: 'restaurant_menu' },
              {
                id: 'reviews',
                label: `Customer Feedback (${reviews.filter((r) => r.approved).length})`,
                icon: 'reviews',
              },
              {
                id: 'certifications',
                label: `Licences & Awards (${publicCredentials.length})`,
                icon: 'verified',
              },
              {
                id: 'account',
                label: storefrontAccount ? `Hi, ${storefrontAccount.name.split(' ')[0]}` : 'My Account',
                icon: 'account_circle',
              },
            ] as const
          ).map((nav) => {
            const active = section === nav.id;
            return (
              <button
                key={nav.id}
                type="button"
                onClick={() => setSection(nav.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap"
                style={{
                  borderRadius: radius,
                  backgroundColor: active ? theme.primaryColor : 'transparent',
                  color: active ? '#FFFFFF' : theme.primaryColor,
                }}
              >
                <span className="flex items-center gap-1.5">
                  {nav.id === 'account' && storefrontAccount?.avatarUrl ? (
                    <img
                      src={storefrontAccount.avatarUrl}
                      alt={storefrontAccount.name}
                      className="w-5 h-5 rounded-full object-cover border border-white/70"
                    />
                  ) : (
                    <span className={`${iconCls} text-base`} aria-hidden="true">
                      {nav.icon}
                    </span>
                  )}
                  <span>{nav.label}</span>
                </span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCartOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white shadow-sm cursor-pointer"
            style={{ backgroundColor: theme.secondaryColor, borderRadius: radius }}
          >
            <span className={`${iconCls} text-base`} aria-hidden="true">
              shopping_bag
            </span>
            <span>
              Bag ({cartCount}) · ₹{cartTotal.toLocaleString('en-IN')}
            </span>
          </button>
          {!isPublic && (
            <button
              type="button"
              onClick={() => setActiveModule('settings')}
              className="px-3 py-2 text-xs font-semibold border cursor-pointer"
              style={{
                borderColor: `${theme.primaryColor}40`,
                color: theme.primaryColor,
                borderRadius: radius,
              }}
            >
              Customize Theme
            </button>
          )}
        </div>
      </header>

      {/* Cinematic Multi-Image Auto-Scheduled Hero Carousel */}
      {settings.heroBannerActive && (
        <CinematicHeroCarousel
          theme={theme}
          headline={settings.heroHeadline}
          borderRadius="0px"
        >
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => setSection('decor')}
              className="px-5 py-2.5 text-sm font-semibold bg-white shadow-sm hover:opacity-95 transition-opacity"
              style={{ color: theme.primaryColor, borderRadius: radius }}
            >
              Shop Birthday &amp; Party Decor
            </button>
            <button
              type="button"
              onClick={() => setSection('catering')}
              className="px-5 py-2.5 text-sm font-semibold border border-white/80 bg-black/20 backdrop-blur-sm text-white hover:bg-white/15 transition-colors"
              style={{ borderRadius: radius }}
            >
              Plan Event Catering →
            </button>
          </div>
        </CinematicHeroCarousel>
      )}

      {/* Floating Cart Drawer Inside Preview */}
      {cartOpen && (
        <div
          className="mx-gutter-xl mt-gutter-lg p-gutter-lg border shadow-md flex flex-col gap-3"
          style={{
            backgroundColor: theme.surfaceColor,
            borderColor: `${theme.primaryColor}30`,
            borderRadius: radius,
          }}
        >
          <div className="flex items-center justify-between">
            <h3
              className="text-lg font-bold"
              style={{ fontFamily: `"${theme.displayFont}", serif`, color: theme.primaryColor }}
            >
              Your Celebration Bag (Desserts + Party Decoration Supplies)
            </h3>
            <button
              type="button"
              onClick={() => setCartOpen(false)}
              className="text-xs font-semibold underline"
              style={{ color: theme.primaryColor }}
            >
              Close
            </button>
          </div>
          {cart.length === 0 ? (
            <p className="text-sm opacity-70">
              Add ice cream, eggless cakes, or birthday/anniversary decoration kits to checkout together in one delivery.
            </p>
          ) : (
            <>
              <div className="flex flex-col gap-2">
                {cart.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded border border-black/10"
                  >
                    <div>
                      <p className="font-semibold text-sm">{c.name}</p>
                      <p className="text-xs opacity-70">
                        {c.kind === 'decor' ? 'Event Decoration Supply' : 'Fresh Menu Item'} · ₹
                        {c.price}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateCartQty(c.id, -1)}
                        className="w-7 h-7 rounded-full border font-bold"
                      >
                        −
                      </button>
                      <span className="font-mono text-sm">{c.qty}</span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(c.id, 1)}
                        className="w-7 h-7 rounded-full border font-bold"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-black/10">
                <p
                  className="text-xl font-bold"
                  style={{ fontFamily: `"${theme.displayFont}", serif`, color: theme.primaryColor }}
                >
                  Total: ₹{cartTotal.toLocaleString('en-IN')}
                </p>
                <button
                  type="button"
                  onClick={handleCheckoutStorefrontOrder}
                  className="px-6 py-2.5 text-sm font-semibold text-white"
                  style={{ backgroundColor: theme.primaryColor, borderRadius: radius }}
                >
                  Place Unified Order (Sends Live to Admin Kitchen)
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* MAIN CONTENT SECTIONS */}
      <div className="p-gutter-xl flex flex-col gap-gutter-xl">
        {/* SECTION 1: MENU & DESSERTS */}
        {section === 'menu' && (
          <div className="flex flex-col gap-gutter-lg">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {['All', ...menuCategories].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCat(cat)}
                    className="px-3.5 py-1.5 text-xs font-semibold border transition-colors"
                    style={{
                      borderRadius: radius,
                      backgroundColor: selectedCat === cat ? theme.primaryColor : theme.surfaceColor,
                      color: selectedCat === cat ? '#FFFFFF' : theme.primaryColor,
                      borderColor: `${theme.primaryColor}30`,
                    }}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <select
                value={selectedDiet}
                onChange={(e) => setSelectedDiet(e.target.value)}
                className="px-3 py-1.5 text-xs font-semibold border"
                style={{
                  borderRadius: radius,
                  backgroundColor: theme.surfaceColor,
                  borderColor: `${theme.primaryColor}30`,
                }}
              >
                <option value="All">All Dietary Preferences</option>
                {dietaryTags.map((tag) => (
                  <option key={tag} value={tag}>
                    {tag}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
              {visibleMenu.slice(0, 12).map((item) => (
                <article
                  key={item.id}
                  className="border overflow-hidden flex flex-col justify-between shadow-sm"
                  style={{
                    backgroundColor: theme.surfaceColor,
                    borderColor: `${theme.primaryColor}20`,
                    borderRadius: radius,
                  }}
                >
                  <div>
                    <div className="h-44 overflow-hidden">
                      <MenuThumbnail item={item} />
                    </div>
                    <div className="p-gutter-md flex flex-col gap-1.5">
                      <div className="flex flex-wrap gap-1">
                        {item.dietary.map((d) => (
                          <span
                            key={d}
                            className="px-2 py-0.5 text-[11px] font-semibold rounded"
                            style={{
                              backgroundColor: `${theme.secondaryColor}18`,
                              color: theme.secondaryColor,
                            }}
                          >
                            {d}
                          </span>
                        ))}
                      </div>
                      <h3
                        className="text-base font-bold"
                        style={{
                          fontFamily: `"${theme.displayFont}", serif`,
                          color: theme.primaryColor,
                        }}
                      >
                        {item.name}
                      </h3>
                      <p className="text-xs opacity-75 line-clamp-2">{item.description}</p>
                    </div>
                  </div>
                  <div className="px-gutter-md py-gutter-sm border-t border-black/5 flex items-center justify-between">
                    <span className="font-mono font-bold text-base" style={{ color: theme.primaryColor }}>
                      ₹{item.price}
                    </span>
                    <button
                      type="button"
                      onClick={() => addMenuToCart(item)}
                      className="px-3.5 py-1.5 text-xs font-semibold text-white"
                      style={{ backgroundColor: theme.primaryColor, borderRadius: radius }}
                    >
                      + Add to Bag
                    </button>
                  </div>
                </article>
              ))}
            </div>

            {/* Verified Food Safety, Certifications & Awards Trust Strip on Landing Page */}
            {homeFeaturedCredentials.length > 0 && (
              <section
                aria-label="Verified Food Safety, Certifications and Awards"
                className="mt-4 p-gutter-xl border shadow-sm flex flex-col gap-gutter-md"
                style={{
                  backgroundColor: theme.surfaceColor,
                  borderColor: `${theme.primaryColor}25`,
                  borderRadius: radius,
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div
                      className="w-11 h-11 rounded-lg flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: theme.primaryColor }}
                    >
                      <span className={`${iconCls} text-2xl`} aria-hidden="true">
                        verified_user
                      </span>
                    </div>
                    <div>
                      <h3
                        className="text-xl font-bold"
                        style={{
                          fontFamily: `"${theme.displayFont}", serif`,
                          color: theme.primaryColor,
                        }}
                      >
                        Verified Food Safety Licences, Certifications &amp; Awards
                      </h3>
                      <p className="text-xs opacity-75 mt-0.5">
                        100% transparent compliance — click any credential below to inspect the official crystal-clear PDF document
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection('certifications')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                    style={{ backgroundColor: theme.secondaryColor, borderRadius: radius }}
                  >
                    <span className={`${iconCls} text-base`} aria-hidden="true">
                      workspace_premium
                    </span>
                    <span>View All {publicCredentials.length} Verified PDFs</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
                  {homeFeaturedCredentials.map((cred) => (
                    <div
                      key={`home-cred-${cred.id}`}
                      className="p-gutter-md border flex flex-col justify-between gap-2.5"
                      style={{
                        borderColor: `${theme.primaryColor}1F`,
                        borderRadius: radius,
                        backgroundColor: `${theme.backgroundColor}88`,
                      }}
                    >
                      <div className="flex items-start gap-2.5">
                        <PdfThumbnailPreview
                          credential={cred}
                          settings={settings}
                          outlet={outlets[0]}
                          onClick={() => setViewingCredential(cred)}
                          size="sm"
                          accentColor={theme.primaryColor}
                        />
                        <div className="flex flex-col gap-1 min-w-0">
                          <span
                            className="self-start text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full text-white"
                            style={{
                              backgroundColor:
                                cred.category === 'Award & Recognition'
                                  ? '#B45309'
                                  : cred.category === 'Food Licence'
                                    ? '#1E6B43'
                                    : theme.secondaryColor,
                            }}
                          >
                            {cred.category}
                          </span>
                          <p className="text-xs font-bold leading-snug line-clamp-3 mt-0.5" style={{ color: theme.primaryColor }}>
                            {cred.title}
                          </p>
                          <p className="font-mono text-[10px] opacity-75 truncate">
                            {cred.registrationNo}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setViewingCredential(cred)}
                        className="w-full py-1.5 px-3 text-xs font-semibold border inline-flex items-center justify-center gap-1 cursor-pointer hover:opacity-90"
                        style={{
                          borderColor: theme.primaryColor,
                          color: theme.primaryColor,
                          borderRadius: radius,
                          backgroundColor: '#FFFFFF',
                        }}
                      >
                        <span className={`${iconCls} text-sm`} aria-hidden="true">
                          picture_as_pdf
                        </span>
                        <span>View Official PDF</span>
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Featured Customer Feedback Highlight Strip on Home/Menu */}
            {approvedReviews.length > 0 && (
              <section
                aria-label="Customer Feedback Highlights"
                className="mt-2 p-gutter-xl border shadow-sm flex flex-col gap-gutter-md"
                style={{
                  backgroundColor: theme.surfaceColor,
                  borderColor: `${theme.primaryColor}22`,
                  borderRadius: radius,
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div
                      className="w-11 h-11 rounded-lg flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: theme.secondaryColor }}
                    >
                      <span className={`${iconCls} text-2xl`} aria-hidden="true">
                        reviews
                      </span>
                    </div>
                    <div>
                      <h3
                        className="text-xl font-bold"
                        style={{
                          fontFamily: `"${theme.displayFont}", serif`,
                          color: theme.primaryColor,
                        }}
                      >
                        What Our Guests Say Across Renukoot &amp; Sonbhadra
                      </h3>
                      <p className="text-xs opacity-75 mt-0.5">
                        Authentic feedback from families, students &amp; celebration hosts — read stories or share yours
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSection('reviews');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white cursor-pointer hover:opacity-95"
                    style={{ backgroundColor: theme.primaryColor, borderRadius: radius }}
                  >
                    <span className={`${iconCls} text-base`} aria-hidden="true">
                      rate_review
                    </span>
                    <span>All Reviews &amp; Share Feedback →</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
                  {approvedReviews.map((rev) => (
                    <article
                      key={`home-rev-${rev.id}`}
                      className="p-gutter-md border flex flex-col justify-between gap-3"
                      style={{
                        backgroundColor: `${theme.backgroundColor}90`,
                        borderColor: `${theme.primaryColor}1A`,
                        borderRadius: radius,
                      }}
                    >
                      <div className="flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-amber-500 text-xs tracking-wider">
                            {'★'.repeat(rev.rating)}
                          </span>
                          <span className="text-[10px] font-semibold opacity-65">{rev.topic}</span>
                        </div>
                        <p className="text-xs leading-relaxed opacity-90 italic line-clamp-3">
                          &ldquo;{rev.quote}&rdquo;
                        </p>
                      </div>
                      <div className="pt-2 border-t border-black/8 flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold truncate" style={{ color: theme.primaryColor }}>
                          {rev.customerName}
                        </span>
                        <span className="opacity-65 truncate">{rev.locality}</span>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {/* Interactive Google Map Store Locator Section (Controlled from Admin Branches & Settings) */}
            {theme.footerShowMapSection !== false && outlets.length > 0 && (
              <section
                ref={storeMapSectionRef}
                id="store-map-section"
                aria-label="Find One More Scoop Store on Google Maps"
                className="mt-2 p-gutter-xl border shadow-sm flex flex-col gap-gutter-lg"
                style={{
                  backgroundColor: theme.surfaceColor,
                  borderColor: `${theme.primaryColor}24`,
                  borderRadius: radius,
                }}
              >
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div
                      className="w-11 h-11 rounded-lg flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: theme.primaryColor }}
                    >
                      <span className={`${iconCls} text-2xl`} aria-hidden="true">
                        location_on
                      </span>
                    </div>
                    <div>
                      <span
                        className="text-[11px] font-semibold uppercase tracking-[0.16em]"
                        style={{ color: theme.secondaryColor }}
                      >
                        Visit Our Store · Live Interactive Google Map
                      </span>
                      <h3
                        className="text-2xl font-bold mt-0.5"
                        style={{
                          fontFamily: `"${theme.displayFont}", serif`,
                          color: theme.primaryColor,
                        }}
                      >
                        Find One More Scoop Near You
                      </h3>
                      <p className="text-xs opacity-75 mt-0.5">
                        Click any store card or map pin to view full address, opening hours &amp; instant Google Maps directions
                      </p>
                    </div>
                  </div>
                </div>

                <StoreLocationMap
                  outlets={outlets}
                  primaryColor={theme.primaryColor}
                  secondaryColor={theme.secondaryColor}
                  surfaceColor={theme.backgroundColor}
                  displayFont={theme.displayFont}
                  borderRadius={radius}
                  iconCls={iconCls}
                />
              </section>
            )}
          </div>
        )}

        {/* SECTION 2: EVENT & PARTY DECORATION SUPPLIES SHOP */}
        {section === 'decor' && (
          <div className="flex flex-col gap-gutter-lg">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex items-start gap-3">
                <div
                  className="w-10 h-10 rounded-md flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: `${theme.secondaryColor}1F`,
                    color: theme.secondaryColor,
                  }}
                >
                  <span className={`${iconCls} text-title-lg`} aria-hidden="true">
                    celebration
                  </span>
                </div>
                <div>
                  <h3
                    className="text-2xl font-bold"
                    style={{ fontFamily: `"${theme.displayFont}", serif`, color: theme.primaryColor }}
                  >
                    One-Stop Party &amp; Event Decoration Store
                  </h3>
                  <p className="text-sm opacity-80">
                    Order Birthday, Anniversary, Shaadi/Engagement &amp; Baby Shower decoration kits right alongside your cake &amp; gelato — no need to visit any other shop.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {decorOccasions.map((occ) => (
                  <button
                    key={occ}
                    type="button"
                    onClick={() => setDecorOccasion(occ)}
                    className="px-3 py-1.5 text-xs font-semibold border"
                    style={{
                      borderRadius: radius,
                      backgroundColor: decorOccasion === occ ? theme.secondaryColor : theme.surfaceColor,
                      color: decorOccasion === occ ? '#FFFFFF' : theme.primaryColor,
                      borderColor: `${theme.primaryColor}25`,
                    }}
                  >
                    {occ}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
              {visibleDecor.map((item) => (
                <article
                  key={item.id}
                  className="border overflow-hidden flex flex-col justify-between shadow-sm"
                  style={{
                    backgroundColor: theme.surfaceColor,
                    borderColor: `${theme.primaryColor}22`,
                    borderRadius: radius,
                  }}
                >
                  <div>
                    <div className="h-44 overflow-hidden bg-black/5 relative flex items-center justify-center">
                      {item.image ? (
                        <img
                          src={item.image}
                          alt={item.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div
                          className="w-full h-full flex flex-col items-center justify-center gap-2 p-4 text-center"
                          style={{
                            background: `linear-gradient(135deg, ${theme.primaryColor}18, ${theme.secondaryColor}24)`,
                          }}
                        >
                          <span
                            className={`${iconCls} text-4xl`}
                            style={{ color: theme.secondaryColor }}
                          >
                            celebration
                          </span>
                          <span className="text-xs font-semibold" style={{ color: theme.primaryColor }}>
                            {item.occasion} Kit
                          </span>
                        </div>
                      )}
                      <span
                        className="absolute top-3 left-3 px-2.5 py-1 text-[11px] font-semibold text-white"
                        style={{ backgroundColor: theme.secondaryColor, borderRadius: radius }}
                      >
                        {item.occasion}
                      </span>
                    </div>
                    <div className="p-gutter-md flex flex-col gap-1.5">
                      <h4
                        className="text-base font-bold"
                        style={{
                          fontFamily: `"${theme.displayFont}", serif`,
                          color: theme.primaryColor,
                        }}
                      >
                        {item.name}
                      </h4>
                      <p className="text-xs font-semibold opacity-70">{item.unit}</p>
                      <p className="text-xs opacity-80">{item.description}</p>
                    </div>
                  </div>
                  <div className="px-gutter-md py-gutter-sm border-t border-black/5 flex items-center justify-between">
                    <div>
                      <span
                        className="font-mono font-bold text-lg"
                        style={{ color: theme.primaryColor }}
                      >
                        ₹{item.price.toLocaleString('en-IN')}
                      </span>
                      <span className="block text-[11px] text-success">
                        In Stock ({item.stockQty})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => addDecorToCart(item)}
                      className="px-4 py-2 text-xs font-semibold text-white"
                      style={{ backgroundColor: theme.secondaryColor, borderRadius: radius }}
                    >
                      + Buy With Order
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}

        {/* SECTION 3: COMPLETE EVENT CATERING STUDIO + RECENT PICS & FEEDBACK */}
        {section === 'catering' && (
          <div className="flex flex-col gap-gutter-xl">
            {/* Account Gate / Banner */}
            <div
              className="p-gutter-lg border flex flex-wrap items-center justify-between gap-3"
              style={{
                backgroundColor: theme.surfaceColor,
                borderColor: `${theme.primaryColor}25`,
                borderRadius: radius,
              }}
            >
              <div className="flex items-start gap-3">
                <div
                  className="w-10 h-10 rounded-md flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: `${theme.primaryColor}18`,
                    color: theme.primaryColor,
                  }}
                >
                  <span className={`${iconCls} text-title-lg`} aria-hidden="true">
                    restaurant_menu
                  </span>
                </div>
                <div>
                  <h3
                    className="text-2xl font-bold"
                    style={{ fontFamily: `"${theme.displayFont}", serif`, color: theme.primaryColor }}
                  >
                    Complete Event Catering Studio
                  </h3>
                  <p className="text-sm opacity-80">
                    {storefrontAccount
                      ? `Signed in as ${storefrontAccount.name} (${storefrontAccount.phone}) — your catering bookings & loyalty points stay linked to your account.`
                      : 'Create your free customer account anytime to track future event bookings & receive automatic birthday gifts, or configure your event below.'}
                  </p>
                </div>
              </div>
              {!storefrontAccount && (
                <button
                  type="button"
                  onClick={() => setSection('account')}
                  className="px-4 py-2 text-xs font-semibold text-white shrink-0"
                  style={{ backgroundColor: theme.secondaryColor, borderRadius: radius }}
                >
                  Create Customer Account
                </button>
              )}
            </div>

            {cateringSubmittedId && (
              <div className="p-gutter-lg rounded-md bg-success-container text-on-success-container border border-success/40 flex flex-wrap items-center justify-between gap-2">
                <p className="font-label text-label-md">
                  Catering booking request ({cateringSubmittedId}) submitted! Our Event Manager in Admin Bulk &amp; Events has received every selected option.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveModule('bulk-events')}
                  className="px-3 py-1 rounded-full bg-success text-on-success font-label text-label-sm"
                >
                  View in Admin Catering Inbox →
                </button>
              </div>
            )}

            {/* Full Catering Configurator Form */}
            <form
              onSubmit={handleSubmitCatering}
              className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start"
            >
              <div
                className="lg:col-span-8 p-gutter-xl border flex flex-col gap-gutter-lg"
                style={{
                  backgroundColor: theme.surfaceColor,
                  borderColor: `${theme.primaryColor}22`,
                  borderRadius: radius,
                }}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Occasion / Event Type</label>
                    <select
                      value={catEventType}
                      onChange={(e) => setCatEventType(e.target.value)}
                      className="w-full px-3 py-2 text-sm border rounded-md bg-white"
                    >
                      <option value="Birthday Party">Birthday Party</option>
                      <option value="Wedding / Reception">Wedding / Reception</option>
                      <option value="Marriage Anniversary">Marriage Anniversary</option>
                      <option value="Engagement / Ring Ceremony">Engagement / Ring Ceremony</option>
                      <option value="Baby Shower / Naming">Baby Shower / Naming</option>
                      <option value="Corporate / Hindalco Meet">Corporate / Township Meet</option>
                      <option value="School / College Fest">School / College Fest</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Guest Count Tier</label>
                    <select
                      value={catGuestTier}
                      onChange={(e) => setCatGuestTier(e.target.value)}
                      className="w-full px-3 py-2 text-sm border rounded-md bg-white"
                    >
                      {GUEST_TIERS.map((g) => (
                        <option key={g.label} value={g.label}>
                          {g.label} (Starts ₹{g.base.toLocaleString('en-IN')})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Event Date</label>
                    <input
                      type="date"
                      required
                      value={catDate}
                      onChange={(e) => setCatDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm border rounded-md bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Serving Start Time</label>
                    <input
                      type="time"
                      value={catTime}
                      onChange={(e) => setCatTime(e.target.value)}
                      className="w-full px-3 py-2 text-sm border rounded-md bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Venue Type</label>
                    <select
                      value={catVenueType}
                      onChange={(e) =>
                        setCatVenueType(e.target.value as NonNullable<BulkInquiry['venueType']>)
                      }
                      className="w-full px-3 py-2 text-sm border rounded-md bg-white"
                    >
                      <option value="Banquet Hall">Banquet Hall</option>
                      <option value="Lawn / Outdoor">Lawn / Outdoor</option>
                      <option value="Home / Terrace">Home / Terrace</option>
                      <option value="Office / Campus">Office / Campus</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Event Venue Address</label>
                  <input
                    type="text"
                    required
                    value={catVenue}
                    onChange={(e) => setCatVenue(e.target.value)}
                    placeholder="e.g. Hindalco Recreation Club Lawn, Renukoot"
                    className="w-full px-3 py-2 text-sm border rounded-md bg-white"
                  />
                </div>

                {/* Live Counters Multi-Select */}
                <div>
                  <label className="block text-xs font-semibold mb-2">
                    Select Live Counters &amp; Dessert Stations (+₹3,200 each)
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {LIVE_COUNTER_OPTIONS.map((opt) => {
                      const active = catCounters.includes(opt);
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => toggleItemInList(catCounters, opt, setCatCounters)}
                          className="text-left px-3 py-2 text-xs font-semibold border flex items-center gap-2 transition-colors"
                          style={{
                            borderRadius: radius,
                            backgroundColor: active ? `${theme.primaryColor}14` : '#FFFFFF',
                            borderColor: active ? theme.primaryColor : '#D7C2B9',
                            color: active ? theme.primaryColor : '#333',
                          }}
                        >
                          <span>{active ? '✓' : '+'}</span>
                          <span>{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Decoration Add-ons */}
                <div>
                  <label className="block text-xs font-semibold mb-2">
                    Matching Event Decoration &amp; Theme Setup (+₹1,450 each)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {DECOR_ADDON_OPTIONS.map((opt) => {
                      const active = catDecorAddons.includes(opt);
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => toggleItemInList(catDecorAddons, opt, setCatDecorAddons)}
                          className="px-3 py-1.5 text-xs font-semibold border"
                          style={{
                            borderRadius: radius,
                            backgroundColor: active ? theme.secondaryColor : '#FFFFFF',
                            color: active ? '#FFFFFF' : theme.primaryColor,
                            borderColor: active ? theme.secondaryColor : '#D7C2B9',
                          }}
                        >
                          {active ? '✓ ' : '+ '}
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Serving Style, Cake Tier, Dietary */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Serving Style</label>
                    <select
                      value={catServingStyle}
                      onChange={(e) =>
                        setCatServingStyle(
                          e.target.value as NonNullable<BulkInquiry['servingStyle']>
                        )
                      }
                      className="w-full px-3 py-2 text-sm border rounded-md bg-white"
                    >
                      <option value="Live Counter Service">Live Counter Service</option>
                      <option value="Pre-Packed Luxury Boxes">Pre-Packed Luxury Boxes</option>
                      <option value="Table Plated Dessert Bar">Table Plated Dessert Bar</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Celebration Cake Option</label>
                    <select
                      value={catCakeTier}
                      onChange={(e) => setCatCakeTier(e.target.value)}
                      className="w-full px-3 py-2 text-sm border rounded-md bg-white"
                    >
                      <option value="2-Tier Designer Eggless Cake (3 kg)">
                        2-Tier Designer Eggless Cake (3 kg · +₹2,800)
                      </option>
                      <option value="3-Tier Royal Wedding Cake (6 kg)">
                        3-Tier Royal Wedding Cake (6 kg · +₹5,400)
                      </option>
                      <option value="None (Desserts Only)">None (Desserts Only)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">Dietary Requirements</label>
                  <div className="flex flex-wrap gap-1.5">
                    {dietaryTags.map((d) => {
                      const active = catDietary.includes(d);
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => toggleItemInList(catDietary, d, setCatDietary)}
                          className="px-3 py-1 text-xs font-semibold border"
                          style={{
                            borderRadius: radius,
                            backgroundColor: active ? theme.primaryColor : '#FFFFFF',
                            color: active ? '#FFFFFF' : theme.primaryColor,
                            borderColor: `${theme.primaryColor}40`,
                          }}
                        >
                          {active ? '✓ ' : ''}
                          {d}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                  <label className="flex items-center gap-2 p-3 rounded-md border border-black/10 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={catStaffRequired}
                      onChange={(e) => setCatStaffRequired(e.target.checked)}
                      className="w-4 h-4 accent-light-primary"
                    />
                    <span className="text-xs font-semibold">
                      Uniformed Serving Staff &amp; Scoop Chefs (+₹2,500)
                    </span>
                  </label>
                  <label className="flex items-center gap-2 p-3 rounded-md border border-black/10 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={catDryIce}
                      onChange={(e) => setCatDryIce(e.target.checked)}
                      className="w-4 h-4 accent-light-primary"
                    />
                    <span className="text-xs font-semibold">
                      6-Hour Deep-Freeze Dry-Ice Backup (+₹1,200)
                    </span>
                  </label>
                </div>

                {!storefrontAccount && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Your Name</label>
                      <input
                        type="text"
                        required
                        value={catContactName}
                        onChange={(e) => setCatContactName(e.target.value)}
                        placeholder="Full name"
                        className="w-full px-3 py-2 text-sm border rounded-md bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">WhatsApp / Phone</label>
                      <input
                        type="tel"
                        required
                        value={catContactPhone}
                        onChange={(e) => setCatContactPhone(e.target.value)}
                        placeholder="+91 98XXX XXXXX"
                        className="w-full px-3 py-2 text-sm border rounded-md bg-white"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Special Instructions / Custom Flavour Notes
                  </label>
                  <textarea
                    rows={2}
                    value={catNotes}
                    onChange={(e) => setCatNotes(e.target.value)}
                    placeholder="Theme colors, entry timing, Jain/No-Onion pasta request, etc."
                    className="w-full px-3 py-2 text-sm border rounded-md bg-white"
                  />
                </div>
              </div>

              {/* Right: Instant Quote Summary Card */}
              <aside
                className="lg:col-span-4 p-gutter-xl border shadow-md sticky top-20 flex flex-col gap-4"
                style={{
                  backgroundColor: theme.surfaceColor,
                  borderColor: `${theme.primaryColor}30`,
                  borderRadius: radius,
                }}
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className="w-9 h-9 rounded-md flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: `${theme.secondaryColor}1F`,
                      color: theme.secondaryColor,
                    }}
                  >
                    <span className={`${iconCls} text-title-md`} aria-hidden="true">
                      calculate
                    </span>
                  </div>
                  <h4
                    className="text-xl font-bold"
                    style={{ fontFamily: `"${theme.displayFont}", serif`, color: theme.primaryColor }}
                  >
                    Instant Catering Estimate
                  </h4>
                </div>
                <div className="flex flex-col gap-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="opacity-70">Occasion</span>
                    <span className="font-semibold">{catEventType}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="opacity-70">Guests</span>
                    <span className="font-semibold">{catGuestTier}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="opacity-70">Live Counters</span>
                    <span className="font-semibold">{catCounters.length} selected</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="opacity-70">Decor Add-ons</span>
                    <span className="font-semibold">{catDecorAddons.length} selected</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="opacity-70">Serving Style</span>
                    <span className="font-semibold">{catServingStyle}</span>
                  </div>
                </div>
                <div className="pt-3 border-t border-black/10">
                  <p className="text-xs opacity-70">Estimated Package Quote</p>
                  <p
                    className="text-3xl font-bold tabular-nums"
                    style={{
                      fontFamily: `"${theme.displayFont}", serif`,
                      color: theme.secondaryColor,
                    }}
                  >
                    ₹{estimatedCateringQuote.toLocaleString('en-IN')}
                  </p>
                </div>
                <button
                  type="submit"
                  className="w-full py-3 text-sm font-semibold text-white shadow-sm"
                  style={{ backgroundColor: theme.primaryColor, borderRadius: radius }}
                >
                  Confirm Catering Request
                </button>
              </aside>
            </form>

            {/* Recent Catering Events Gallery, Slow-Mo Reels + Verified Client Feedback */}
            <section className="flex flex-col gap-gutter-lg pt-4 border-t border-black/10">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h3
                    className="text-2xl font-bold"
                    style={{ fontFamily: `"${theme.displayFont}", serif`, color: theme.primaryColor }}
                  >
                    Recent Organized Events, Slow-Mo Reels &amp; Client Feedback
                  </h3>
                  <p className="text-sm opacity-80">
                    Real setups &amp; slow-motion highlight clips delivered by One More Scoop Catering Team across Renukoot, Anpara &amp; Singrauli
                  </p>
                </div>

                {!isPublic && (
                  <button
                    type="button"
                    onClick={() => setShowEventUploader((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white shadow-sm cursor-pointer"
                    style={{ backgroundColor: theme.secondaryColor, borderRadius: radius }}
                  >
                    <span className={`${iconCls} text-base`}>slow_motion_video</span>
                    <span>
                      {showEventUploader ? 'Close Uploader' : '+ Upload Event Slow-Mo Video / Photo'}
                    </span>
                  </button>
                )}
              </div>

              {!isPublic && showEventUploader && (
                <form
                  onSubmit={handlePublishQuickEventMedia}
                  className="p-gutter-lg border shadow-sm flex flex-col gap-3"
                  style={{
                    backgroundColor: theme.surfaceColor,
                    borderColor: `${theme.primaryColor}30`,
                    borderRadius: radius,
                  }}
                >
                  <div className="rounded-md bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-950 flex items-start gap-2">
                    <span className="material-symbols-outlined text-base text-amber-700 mt-0.5">
                      info
                    </span>
                    <div>
                      <strong>Recommended Media Size:</strong> Event Photo{' '}
                      <strong>1200×900 px</strong> or <strong>16:9</strong> (PNG/JPEG, Max 10 MB) ·
                      Slow-Motion Video Clip <strong>720p–1080p MP4/WebM</strong> (5–15 sec, Max 25 MB).
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      type="text"
                      required
                      value={newEvtTitle}
                      onChange={(e) => setNewEvtTitle(e.target.value)}
                      placeholder="Event Title *"
                      className="sm:col-span-2 px-3 py-2 rounded-md border border-black/20 text-sm bg-white"
                    />
                    <input
                      type="text"
                      value={newEvtVenue}
                      onChange={(e) => setNewEvtVenue(e.target.value)}
                      placeholder="Venue (e.g. Hindalco Lawn)"
                      className="px-3 py-2 rounded-md border border-black/20 text-sm bg-white"
                    />
                    <select
                      value={newEvtCategory}
                      onChange={(e) => setNewEvtCategory(e.target.value)}
                      className="px-3 py-2 rounded-md border border-black/20 text-sm bg-white"
                    >
                      <option value="Wedding">Wedding</option>
                      <option value="Birthday">Birthday</option>
                      <option value="Anniversary">Anniversary</option>
                      <option value="Corporate">Corporate</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3 rounded-md border border-black/15 bg-black/[0.02] flex flex-col gap-2">
                      <input
                        ref={quickPhotoRef}
                        type="file"
                        accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                        onChange={handleQuickEventPhoto}
                        className="hidden"
                      />
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span>Event Photo (PNG / JPEG)</span>
                        <span className="opacity-65">1200×900 px</span>
                      </div>
                      {newEvtPhoto ? (
                        <div className="flex items-center gap-2">
                          <img
                            src={newEvtPhoto}
                            alt="Confirmed preview"
                            className="w-20 h-14 object-cover rounded border border-black/15"
                          />
                          <div className="flex items-center gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() => quickPhotoRef.current?.click()}
                              className="underline font-semibold"
                              style={{ color: theme.primaryColor }}
                            >
                              Re-upload
                            </button>
                            <button
                              type="button"
                              onClick={() => setNewEvtPhoto('')}
                              className="underline text-red-600 font-semibold"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => quickPhotoRef.current?.click()}
                          className="py-2 px-3 rounded border border-dashed border-black/30 text-xs font-semibold flex items-center justify-center gap-1.5"
                        >
                          <span className="material-symbols-outlined text-base">add_a_photo</span>
                          Upload Event Photo
                        </button>
                      )}
                    </div>

                    <div className="p-3 rounded-md border border-black/15 bg-black/[0.02] flex flex-col gap-2">
                      <input
                        ref={quickVideoRef}
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                        onChange={handleQuickEventVideo}
                        className="hidden"
                      />
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span>Slow-Motion Video Clip</span>
                        <div className="flex items-center gap-1">
                          {[0.5, 0.65, 0.75, 1.0].map((sp) => (
                            <button
                              key={sp}
                              type="button"
                              onClick={() => setNewEvtSlowMo(sp)}
                              className="px-1.5 py-0.5 rounded text-[10px] font-mono border"
                              style={{
                                backgroundColor: newEvtSlowMo === sp ? theme.secondaryColor : '#fff',
                                color: newEvtSlowMo === sp ? '#fff' : theme.primaryColor,
                                borderColor: `${theme.primaryColor}30`,
                              }}
                            >
                              {sp}×
                            </button>
                          ))}
                        </div>
                      </div>
                      {newEvtVideo ? (
                        <div className="flex flex-col gap-1.5">
                          <SlowMoVideoPlayer
                            src={newEvtVideo}
                            poster={newEvtPhoto || undefined}
                            playbackRate={newEvtSlowMo}
                            className="h-24 w-full rounded"
                            compact
                          />
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-mono text-emerald-700 truncate">
                              {newEvtVideoMeta}
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => quickVideoRef.current?.click()}
                                className="underline font-semibold"
                              >
                                Replace
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setNewEvtVideo('');
                                  setNewEvtVideoMeta('');
                                }}
                                className="underline text-red-600 font-semibold"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => quickVideoRef.current?.click()}
                          className="py-2 px-3 rounded border border-dashed text-xs font-semibold flex items-center justify-center gap-1.5"
                          style={{
                            borderColor: theme.secondaryColor,
                            color: theme.secondaryColor,
                          }}
                        >
                          <span className="material-symbols-outlined text-base">video_call</span>
                          Upload Short Slow-Mo Video (MP4/WebM)
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <input
                      type="text"
                      value={newEvtGuests}
                      onChange={(e) => setNewEvtGuests(e.target.value)}
                      placeholder="Guests (e.g. 150 Guests)"
                      className="px-3 py-1.5 rounded-md border border-black/20 text-xs bg-white w-44"
                    />
                    <button
                      type="submit"
                      className="px-5 py-2 text-xs font-semibold text-white shadow-sm"
                      style={{ backgroundColor: theme.primaryColor, borderRadius: radius }}
                    >
                      Publish to Event Showcase
                    </button>
                  </div>
                </form>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
                {publishedEvents.map((evt) => (
                  <article
                    key={evt.id}
                    className="border overflow-hidden flex flex-col justify-between shadow-sm"
                    style={{
                      backgroundColor: theme.surfaceColor,
                      borderColor: `${theme.primaryColor}20`,
                      borderRadius: radius,
                    }}
                  >
                    <div>
                      <div className="h-48 overflow-hidden relative">
                        {evt.videoUrl ? (
                          <SlowMoVideoPlayer
                            src={evt.videoUrl}
                            poster={evt.image}
                            playbackRate={evt.videoSlowMoRate ?? 0.65}
                            className="w-full h-full"
                          />
                        ) : (
                          <>
                            <img
                              src={evt.image}
                              alt={evt.title}
                              className="w-full h-full object-cover"
                            />
                            <div
                              className="absolute inset-0 pointer-events-none"
                              style={{
                                background:
                                  'linear-gradient(180deg, rgba(0,0,0,0.12) 0%, transparent 45%, rgba(0,0,0,0.45) 100%)',
                              }}
                            />
                          </>
                        )}
                        <span
                          className="absolute top-3 right-3 px-2.5 py-1 text-[11px] font-semibold text-white z-10 shadow-sm"
                          style={{ backgroundColor: theme.primaryColor, borderRadius: radius }}
                        >
                          {evt.categoryTag}
                        </span>
                      </div>
                      <div className="p-gutter-md flex flex-col gap-2">
                        <h4
                          className="text-base font-bold"
                          style={{
                            fontFamily: `"${theme.displayFont}", serif`,
                            color: theme.primaryColor,
                          }}
                        >
                          {evt.title}
                        </h4>
                        <p className="text-xs opacity-75">
                          {evt.venue} · {evt.guestCount}
                        </p>
                        <p className="text-xs opacity-85">{evt.setupHighlights}</p>
                      </div>
                    </div>
                    {evt.clientFeedback && (
                      <div
                        className="p-gutter-md border-t border-black/5 text-xs"
                        style={{ backgroundColor: `${theme.primaryColor}08` }}
                      >
                        <p className="text-amber-600 font-bold mb-1">
                          {'★'.repeat(evt.rating ?? 5)} Verified Host Feedback
                        </p>
                        <p className="italic">“{evt.clientFeedback}”</p>
                        {evt.clientName && (
                          <p className="font-semibold mt-1">— {evt.clientName}</p>
                        )}
                      </div>
                    )}
                  </article>
                ))}
              </div>

              {approvedReviews.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
                  {approvedReviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="p-gutter-md border text-xs flex flex-col gap-1.5"
                      style={{
                        backgroundColor: theme.surfaceColor,
                        borderColor: `${theme.primaryColor}18`,
                        borderRadius: radius,
                      }}
                    >
                      <span className="text-amber-600 font-bold">{'★'.repeat(rev.rating)}</span>
                      <p className="italic">“{rev.quote}”</p>
                      <p className="font-semibold" style={{ color: theme.primaryColor }}>
                        {rev.customerName} · {rev.locality}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* SECTION 3B: VERIFIED FOOD LICENCES, CERTIFICATIONS & AWARDS (PDF SHOWCASE) */}
        {section === 'certifications' && (
          <div className="flex flex-col gap-gutter-lg">
            {/* Trust Assurance Banner */}
            <div
              className="p-gutter-xl border shadow-sm flex flex-wrap items-center justify-between gap-4"
              style={{
                backgroundColor: theme.surfaceColor,
                borderColor: `${theme.primaryColor}25`,
                borderRadius: radius,
              }}
            >
              <div className="flex items-start gap-3.5 max-w-2xl">
                <div
                  className="w-12 h-12 rounded-lg flex items-center justify-center text-white shrink-0"
                  style={{ backgroundColor: theme.primaryColor }}
                >
                  <span className={`${iconCls} text-2xl`} aria-hidden="true">
                    workspace_premium
                  </span>
                </div>
                <div>
                  <span
                    className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full text-white mb-1.5"
                    style={{ backgroundColor: '#1E6B43' }}
                  >
                    <span className={`${iconCls} text-xs`} aria-hidden="true">
                      verified
                    </span>
                    100% Verified Purity, Hygiene &amp; Recognition
                  </span>
                  <h2
                    className="text-2xl sm:text-3xl font-bold"
                    style={{
                      fontFamily: `"${theme.displayFont}", serif`,
                      color: theme.primaryColor,
                    }}
                  >
                    Food Licences, Certifications &amp; Awards
                  </h2>
                  <p className="text-sm opacity-80 mt-1">
                    Every scoop, eggless cake, and live catering counter at One More Scoop follows strict FSSAI &amp; cold-chain food safety standards. Inspect or download any official PDF certificate below with complete clarity.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveModule('certifications')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border cursor-pointer"
                style={{
                  borderColor: `${theme.primaryColor}40`,
                  color: theme.primaryColor,
                  borderRadius: radius,
                }}
              >
                <span className={`${iconCls} text-base`} aria-hidden="true">
                  upload_file
                </span>
                <span>Manage PDFs in Admin</span>
              </button>
            </div>

            {/* Category Filter Bar */}
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  'All',
                  'Food Licence',
                  'Quality Certification',
                  'Business Registration',
                  'Award & Recognition',
                ] as const
              ).map((cat) => {
                const active = certCategoryFilter === cat;
                const count =
                  cat === 'All'
                    ? publicCredentials.length
                    : publicCredentials.filter((c) => c.category === cat).length;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCertCategoryFilter(cat)}
                    className="px-4 py-2 text-xs font-semibold transition-all cursor-pointer border"
                    style={{
                      borderRadius: radius,
                      backgroundColor: active ? theme.primaryColor : theme.surfaceColor,
                      color: active ? '#FFFFFF' : theme.primaryColor,
                      borderColor: active ? theme.primaryColor : `${theme.primaryColor}28`,
                    }}
                  >
                    {cat === 'All' ? `All Verified (${count})` : `${cat} (${count})`}
                  </button>
                );
              })}
            </div>

            {/* Verified PDF Cards Grid */}
            {filteredPublicCredentials.length === 0 ? (
              <div
                className="p-gutter-xl text-center border"
                style={{
                  backgroundColor: theme.surfaceColor,
                  borderColor: `${theme.primaryColor}20`,
                  borderRadius: radius,
                }}
              >
                <p className="text-sm opacity-75">
                  No published certificates in this category yet.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
                {filteredPublicCredentials.map((cred) => {
                  const iconName =
                    cred.category === 'Food Licence'
                      ? 'verified_user'
                      : cred.category === 'Award & Recognition'
                        ? 'emoji_events'
                        : cred.category === 'Quality Certification'
                          ? 'workspace_premium'
                          : 'gavel';
                  const badgeBg =
                    cred.category === 'Food Licence'
                      ? '#1E6B43'
                      : cred.category === 'Award & Recognition'
                        ? '#B45309'
                        : cred.category === 'Quality Certification'
                          ? theme.secondaryColor
                          : theme.primaryColor;

                  return (
                    <article
                      key={`pub-cred-${cred.id}`}
                      className="p-gutter-xl border shadow-sm flex flex-col justify-between gap-gutter-md"
                      style={{
                        backgroundColor: theme.surfaceColor,
                        borderColor: `${theme.primaryColor}22`,
                        borderRadius: radius,
                      }}
                    >
                      <div className="flex flex-col gap-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3.5 min-w-0">
                            <PdfThumbnailPreview
                              credential={cred}
                              settings={settings}
                              outlet={outlets[0]}
                              onClick={() => setViewingCredential(cred)}
                              size="md"
                              accentColor={badgeBg}
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                                <span
                                  className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full text-white"
                                  style={{ backgroundColor: badgeBg }}
                                >
                                  <span className={`${iconCls} text-xs`} aria-hidden="true">
                                    {iconName}
                                  </span>
                                  {cred.category}
                                </span>
                                {cred.verified && (
                                  <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                                    <span className={`${iconCls} text-xs`} aria-hidden="true">
                                      verified
                                    </span>
                                    Verified Official PDF
                                  </span>
                                )}
                              </div>
                              <h3
                                className="text-lg font-bold leading-snug"
                                style={{
                                  fontFamily: `"${theme.displayFont}", serif`,
                                  color: theme.primaryColor,
                                }}
                              >
                                {cred.title}
                              </h3>
                              <p className="text-xs opacity-75 mt-0.5">{cred.issuingAuthority}</p>
                            </div>
                          </div>
                        </div>

                        <div
                          className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-3 border text-xs"
                          style={{
                            backgroundColor: `${theme.backgroundColor}90`,
                            borderColor: `${theme.primaryColor}1A`,
                            borderRadius: radius,
                          }}
                        >
                          <div>
                            <span className="block text-[10px] uppercase opacity-65 font-semibold">
                              Reg / Licence No.
                            </span>
                            <span className="font-mono font-bold break-all" style={{ color: theme.primaryColor }}>
                              {cred.registrationNo}
                            </span>
                          </div>
                          <div>
                            <span className="block text-[10px] uppercase opacity-65 font-semibold">
                              Issued On
                            </span>
                            <span className="font-mono font-semibold">{cred.issueDate}</span>
                          </div>
                          <div>
                            <span className="block text-[10px] uppercase opacity-65 font-semibold">
                              Validity
                            </span>
                            <span className="font-mono font-semibold text-emerald-700">
                              {cred.validUntil}
                            </span>
                          </div>
                        </div>

                        <p className="text-xs leading-relaxed opacity-85">{cred.description}</p>
                      </div>

                      <div className="pt-3 border-t border-black/10 flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold opacity-75">
                          <span className={`${iconCls} text-base text-red-700`} aria-hidden="true">
                            picture_as_pdf
                          </span>
                          {cred.pdfDataUrl
                            ? `Official Scanned PDF (${cred.pdfSizeKb ?? '?'} KB)`
                            : 'High-Resolution Official PDF Document'}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setViewingCredential(cred)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white cursor-pointer shadow-sm"
                            style={{ backgroundColor: theme.primaryColor, borderRadius: radius }}
                          >
                            <span className={`${iconCls} text-base`} aria-hidden="true">
                              visibility
                            </span>
                            <span>View Clear PDF</span>
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await downloadCredentialPdf({
                                credential: cred,
                                settings,
                                outlet: outlets[0],
                              });
                              showToast(`Downloaded PDF: ${res.filename}`);
                            }}
                            className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-semibold border cursor-pointer"
                            style={{
                              borderColor: `${theme.primaryColor}40`,
                              color: theme.primaryColor,
                              borderRadius: radius,
                            }}
                          >
                            <span className={`${iconCls} text-base`} aria-hidden="true">
                              download
                            </span>
                            <span>Save PDF</span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* SECTION 3B: DEDICATED CUSTOMER FEEDBACK & REVIEWS PAGE */}
        {section === 'reviews' && (
          <CustomerFeedbackSection
            reviews={reviews}
            theme={theme}
            borderRadius={radius}
            iconCls={iconCls}
            autoApprove={settings.autoApproveCustomerReviews !== false}
            storefrontAccount={storefrontAccount}
            onSubmitFeedback={addReview}
          />
        )}

        {/* SECTION 4: CUSTOMER ACCOUNT SIGN-UP / USER ACCOUNT PROFILE */}
        {section === 'account' && (
          <div className="max-w-3xl mx-auto w-full flex flex-col gap-gutter-lg">
            {/* Admin / Quick Customer Profile Switcher (Hidden on Public Customer Website) */}
            {!isPublic && (
              <div
                className="p-gutter-md border flex flex-wrap items-center justify-between gap-2"
                style={{
                  backgroundColor: theme.surfaceColor,
                  borderColor: `${theme.primaryColor}20`,
                  borderRadius: radius,
                }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className="w-8 h-8 rounded-md flex items-center justify-center shrink-0 text-white"
                    style={{ backgroundColor: theme.primaryColor }}
                  >
                    <span className={`${iconCls} text-base`}>switch_account</span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold" style={{ color: theme.primaryColor }}>
                      Preview Any Registered User Profile
                    </p>
                    <p className="text-[11px] opacity-70 truncate">
                      Switch between Scoop Club accounts or create a new customer profile with photo
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={matchedCustomerRecord?.id ?? ''}
                    onChange={(e) => {
                      const selected = customers.find((c) => c.id === e.target.value);
                      if (selected) {
                        previewCustomerAsStorefrontUser(selected);
                      }
                    }}
                    className="px-3 py-1.5 rounded-md border border-black/20 bg-white text-xs font-medium"
                  >
                    <option value="">Select Registered User...</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.tier} · {c.points} pts)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setActiveModule('customers')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold border cursor-pointer"
                    style={{
                      borderColor: `${theme.primaryColor}35`,
                      color: theme.primaryColor,
                      borderRadius: radius,
                    }}
                  >
                    <span className={`${iconCls} text-sm`}>group</span>
                    <span>Admin Users List</span>
                  </button>
                </div>
              </div>
            )}

            {storefrontAccount ? (
              <div
                className="p-gutter-xl border shadow-sm flex flex-col gap-5"
                style={{
                  backgroundColor: theme.surfaceColor,
                  borderColor: `${theme.primaryColor}25`,
                  borderRadius: radius,
                }}
              >
                {/* Profile Header with Circular Photo + Re-upload / Remove */}
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-black/10">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="relative shrink-0">
                      <input
                        ref={profileAvatarRef}
                        type="file"
                        accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                        onChange={handleProfileAvatarUpdate}
                        className="hidden"
                      />
                      <div
                        className="w-20 h-20 rounded-full overflow-hidden border-2 shadow-sm flex items-center justify-center text-white text-2xl font-bold"
                        style={{
                          borderColor: theme.secondaryColor,
                          backgroundColor: theme.primaryColor,
                        }}
                      >
                        {storefrontAccount.avatarUrl ? (
                          <img
                            src={storefrontAccount.avatarUrl}
                            alt={storefrontAccount.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span>
                            {storefrontAccount.name
                              .split(' ')
                              .map((p) => p[0])
                              .join('')
                              .slice(0, 2)
                              .toUpperCase()}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => profileAvatarRef.current?.click()}
                        title="Upload / Change Profile Photo"
                        className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full text-white flex items-center justify-center shadow border-2 border-white cursor-pointer"
                        style={{ backgroundColor: theme.secondaryColor }}
                      >
                        <span className="material-symbols-outlined text-[15px]">photo_camera</span>
                      </button>
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold"
                          style={{
                            backgroundColor: `${theme.secondaryColor}18`,
                            color: theme.secondaryColor,
                          }}
                        >
                          <span className={`${iconCls} text-[14px]`}>workspace_premium</span>
                          {matchedCustomerRecord?.tier ?? 'Scoop Club Member'}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-mono font-semibold">
                          <span className={`${iconCls} text-[14px]`}>stars</span>
                          {matchedCustomerRecord?.points ?? 100} Scoop Pts
                        </span>
                      </div>
                      <h3
                        className="text-2xl font-bold mt-1 truncate"
                        style={{
                          fontFamily: `"${theme.displayFont}", serif`,
                          color: theme.primaryColor,
                        }}
                      >
                        {storefrontAccount.name}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-xs">
                        <button
                          type="button"
                          onClick={() => profileAvatarRef.current?.click()}
                          className="inline-flex items-center gap-1 font-semibold underline cursor-pointer"
                          style={{ color: theme.primaryColor }}
                        >
                          <span className={`${iconCls} text-sm`}>upload</span>
                          {storefrontAccount.avatarUrl ? 'Re-upload Profile Photo' : 'Upload Profile Photo'}
                        </button>
                        {storefrontAccount.avatarUrl && (
                          <button
                            type="button"
                            onClick={() => updateStorefrontAccount({ avatarUrl: undefined })}
                            className="inline-flex items-center gap-0.5 font-semibold text-red-600 underline cursor-pointer"
                          >
                            Remove Photo
                          </button>
                        )}
                        <span className="text-[10px] opacity-65">
                          {isPublic
                            ? '(Recommended: 400×400 px PNG/JPEG)'
                            : '(Recommended: 400×400 px PNG/JPEG · Syncs live to Admin)'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={async () => {
                      logoutStorefrontAccount();
                      if (isPublic && firebaseUser) {
                        await signOutAdmin();
                      }
                    }}
                    className="inline-flex items-center gap-1 px-4 py-1.5 text-xs font-semibold border border-light-error text-light-error rounded-full hover:bg-light-error-container/30 cursor-pointer"
                  >
                    <span className={`${iconCls} text-sm`}>logout</span>
                    Sign Out
                  </button>
                </div>

                {/* Icon-Badged Account Detail Tiles */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
                  <div className="p-3 rounded-md border border-black/10 flex items-start gap-2.5">
                    <div
                      className="w-9 h-9 rounded-md flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${theme.primaryColor}14`, color: theme.primaryColor }}
                    >
                      <span className={`${iconCls} text-lg`}>chat</span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] opacity-65">WhatsApp Number</p>
                      <p className="font-mono font-semibold text-xs truncate">
                        {storefrontAccount.phone}
                      </p>
                    </div>
                  </div>

                  <div className="p-3 rounded-md border border-black/10 flex items-start gap-2.5">
                    <div
                      className="w-9 h-9 rounded-md flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: `${theme.secondaryColor}18`,
                        color: theme.secondaryColor,
                      }}
                    >
                      <span className={`${iconCls} text-lg`}>cake</span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] opacity-65">Birthday (Auto Gift Active)</p>
                      <p className="font-mono font-semibold text-xs truncate">
                        {storefrontAccount.birthday || 'Not set'}
                      </p>
                    </div>
                  </div>

                  <div className="p-3 rounded-md border border-black/10 flex items-start gap-2.5">
                    <div
                      className="w-9 h-9 rounded-md flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${theme.primaryColor}14`, color: theme.primaryColor }}
                    >
                      <span className={`${iconCls} text-lg`}>mail</span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] opacity-65">Email Address</p>
                      <p className="font-semibold text-xs truncate">{storefrontAccount.email}</p>
                    </div>
                  </div>

                  <div className="p-3 rounded-md border border-black/10 flex items-start gap-2.5">
                    <div
                      className="w-9 h-9 rounded-md flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${theme.primaryColor}14`, color: theme.primaryColor }}
                    >
                      <span className={`${iconCls} text-lg`}>location_on</span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] opacity-65">Delivery Locality</p>
                      <p className="font-semibold text-xs truncate">{storefrontAccount.locality}</p>
                    </div>
                  </div>

                  <div className="p-3 rounded-md border border-black/10 flex items-start gap-2.5">
                    <div
                      className="w-9 h-9 rounded-md flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: `${theme.secondaryColor}18`,
                        color: theme.secondaryColor,
                      }}
                    >
                      <span className={`${iconCls} text-lg`}>favorite</span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] opacity-65">Favorite Treat</p>
                      <p className="font-semibold text-xs truncate">
                        {matchedCustomerRecord?.favoriteItem ?? 'Belgian Dark Truffle'}
                      </p>
                    </div>
                  </div>

                  <div className="p-3 rounded-md border border-black/10 flex items-start gap-2.5">
                    <div
                      className="w-9 h-9 rounded-md flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${theme.primaryColor}14`, color: theme.primaryColor }}
                    >
                      <span className={`${iconCls} text-lg`}>payments</span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] opacity-65">Visits &amp; Lifetime Spend</p>
                      <p className="font-mono font-semibold text-xs truncate">
                        {matchedCustomerRecord?.visits ?? 1} visits · ₹
                        {(matchedCustomerRecord?.lifetimeSpend ?? 0).toLocaleString('en-IN')}
                      </p>
                    </div>
                  </div>
                </div>

                {/* User Activity: Orders & Catering Requests */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 rounded-md border border-black/10 bg-black/[0.02] flex flex-col gap-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: theme.primaryColor }}>
                      <span className={`${iconCls} text-base`}>receipt_long</span>
                      <span>My Recent Orders ({userOrders.length})</span>
                    </div>
                    {userOrders.length > 0 ? (
                      userOrders.slice(0, 3).map((ord) => (
                        <div key={ord.id} className="text-xs flex items-center justify-between gap-2 py-1 border-t border-black/5">
                          <span className="truncate">{ord.itemsSummary}</span>
                          <span className="font-mono font-semibold shrink-0">₹{ord.total}</span>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs opacity-65">No storefront orders yet — explore our menu!</p>
                    )}
                  </div>

                  <div className="p-3 rounded-md border border-black/10 bg-black/[0.02] flex flex-col gap-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: theme.secondaryColor }}>
                      <span className={`${iconCls} text-base`}>celebration</span>
                      <span>My Catering Bookings ({userCateringRequests.length})</span>
                    </div>
                    {userCateringRequests.length > 0 ? (
                      userCateringRequests.slice(0, 3).map((inq) => (
                        <div key={inq.id} className="text-xs flex items-center justify-between gap-2 py-1 border-t border-black/5">
                          <span className="truncate">
                            {inq.eventType} · {inq.eventDate}
                          </span>
                          <span className="font-mono font-semibold shrink-0">{inq.status}</span>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs opacity-65">No event catering booked yet — plan your celebration!</p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setSection('menu')}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold border cursor-pointer"
                    style={{
                      borderColor: theme.primaryColor,
                      color: theme.primaryColor,
                      borderRadius: radius,
                    }}
                  >
                    <span className={`${iconCls} text-base`}>icecream</span>
                    <span>Back to Landing Menu</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('catering')}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
                    style={{ backgroundColor: theme.primaryColor, borderRadius: radius }}
                  >
                    <span className={`${iconCls} text-base`}>restaurant_menu</span>
                    <span>Book Future Event Catering →</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('decor')}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
                    style={{ backgroundColor: theme.secondaryColor, borderRadius: radius }}
                  >
                    <span className={`${iconCls} text-base`}>celebration</span>
                    <span>Shop Party Decoration Kits</span>
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleRegisterAccount}
                className="p-gutter-xl border shadow-sm flex flex-col gap-gutter-md"
                style={{
                  backgroundColor: theme.surfaceColor,
                  borderColor: `${theme.primaryColor}25`,
                  borderRadius: radius,
                }}
              >
                <div className="flex items-start gap-3">
                  <div
                    className="w-11 h-11 rounded-md flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: theme.primaryColor }}
                  >
                    <span className={`${iconCls} text-2xl`}>person_add</span>
                  </div>
                  <div>
                    <h3
                      className="text-2xl font-bold"
                      style={{
                        fontFamily: `"${theme.displayFont}", serif`,
                        color: theme.primaryColor,
                      }}
                    >
                      Sign In or Create Your One More Scoop Account
                    </h3>
                    <p className="text-sm opacity-80">
                      Sign in with Google or register below to get 100 welcome Scoop Points, unlock Event Catering, and receive an automatic WhatsApp birthday gift!
                    </p>
                  </div>
                </div>

                {/* Unified One-Click Google Account Login (Customers stay in Scoop Club; authorized team members auto-route cleanly) */}
                {isPublic && (
                  <div className="flex flex-col gap-2.5 pb-4 border-b border-black/10">
                    <button
                      type="button"
                      disabled={authActionLoading}
                      onClick={() => void handleUnifiedGoogleSignIn()}
                      className="w-full py-3 px-4 rounded-xl bg-white border border-black/20 hover:bg-black/[0.02] text-sm font-semibold flex items-center justify-center gap-3 shadow-xs transition-colors disabled:opacity-60 cursor-pointer"
                      style={{ color: theme.primaryColor, borderRadius: radius }}
                    >
                      <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 24c3.24 0 5.96-1.07 7.95-2.9l-3.87-3c-1.07.72-2.45 1.15-4.08 1.15-3.14 0-5.8-2.12-6.75-4.97H1.25v3.1A12 12 0 0 0 12 24z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.25 14.28A7.2 7.2 0 0 1 4.88 12c0-.79.14-1.56.37-2.28v-3.1H1.25A12 12 0 0 0 0 12c0 1.94.46 3.77 1.25 5.38l4-3.1z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 4.75c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.25 6.62l4 3.1c.95-2.85 3.61-4.97 6.75-4.97z"
                        />
                      </svg>
                      <span>
                        {authActionLoading
                          ? 'Signing in with Google...'
                          : 'Continue with Google Account'}
                      </span>
                    </button>
                    {authError && (
                      <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                        {authError}
                      </p>
                    )}
                    <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider opacity-60 pt-1">
                      <span className="flex-1 h-px bg-black/15" />
                      <span>Or Create Quick Scoop Club Profile</span>
                      <span className="flex-1 h-px bg-black/15" />
                    </div>
                  </div>
                )}

                {/* Profile Photo Upload with Confirmation & Size Guide */}
                <div className="p-3 rounded-md border border-black/15 bg-black/[0.02] flex flex-wrap items-center gap-4">
                  <input
                    ref={signupAvatarRef}
                    type="file"
                    accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                    onChange={handleSignupAvatarUpload}
                    className="hidden"
                  />
                  <div
                    className="w-16 h-16 rounded-full overflow-hidden border-2 flex items-center justify-center shrink-0 bg-white"
                    style={{ borderColor: theme.primaryColor }}
                  >
                    {accAvatarUrl ? (
                      <img src={accAvatarUrl} alt="Profile preview" className="w-full h-full object-cover" />
                    ) : (
                      <span className={`${iconCls} text-3xl opacity-50`} style={{ color: theme.primaryColor }}>
                        account_circle
                      </span>
                    )}
                  </div>
                  <div className="flex-1 min-w-[200px] flex flex-col gap-1">
                    <p className="text-xs font-bold" style={{ color: theme.primaryColor }}>
                      {isPublic
                        ? 'Scoop Club Profile Photo'
                        : 'Profile Photo (Visible to Admin & Scoop Club Profile)'}
                    </p>
                    <p className="text-[11px] opacity-75">
                      Recommended Size: <strong>400 × 400 px</strong> (1:1 Square) · PNG or JPEG · Max 10 MB
                    </p>
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      <button
                        type="button"
                        onClick={() => signupAvatarRef.current?.click()}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                        style={{ backgroundColor: theme.secondaryColor, borderRadius: radius }}
                      >
                        <span className={`${iconCls} text-sm`}>add_a_photo</span>
                        <span>{accAvatarUrl ? 'Re-upload Profile Photo' : 'Upload Profile Photo'}</span>
                      </button>
                      {accAvatarUrl && (
                        <button
                          type="button"
                          onClick={() => setAccAvatarUrl(undefined)}
                          className="text-xs font-semibold text-red-600 underline cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Full Name *</label>
                    <input
                      type="text"
                      required
                      value={accName}
                      onChange={(e) => setAccName(e.target.value)}
                      placeholder="e.g. Ananya Verma"
                      className="w-full px-3 py-2 text-sm border rounded-md bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">WhatsApp Phone *</label>
                    <input
                      type="tel"
                      required
                      value={accPhone}
                      onChange={(e) => setAccPhone(e.target.value)}
                      placeholder="+91 98XXX XXXXX"
                      className="w-full px-3 py-2 text-sm border rounded-md bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Email</label>
                    <input
                      type="email"
                      value={accEmail}
                      onChange={(e) => setAccEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full px-3 py-2 text-sm border rounded-md bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Date of Birth (for Birthday WhatsApp Gift)
                    </label>
                    <input
                      type="date"
                      value={accBirthday}
                      onChange={(e) => setAccBirthday(e.target.value)}
                      className="w-full px-3 py-2 text-sm border rounded-md bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Locality / Colony</label>
                  <input
                    type="text"
                    value={accLocality}
                    onChange={(e) => setAccLocality(e.target.value)}
                    placeholder="Hindalco Colony, Renukoot"
                    className="w-full px-3 py-2 text-sm border rounded-md bg-white"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-3 text-sm font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer"
                  style={{ backgroundColor: theme.primaryColor, borderRadius: radius }}
                >
                  <span className={`${iconCls} text-lg`}>verified_user</span>
                  <span>Create Account &amp; Unlock Catering Studio</span>
                </button>
              </form>
            )}
          </div>
        )}
      </div>

      {/* Luxury Editorial Bottom Footer with Small Circular Brand Logo (Admin-Controlled, Zero Admin Links) */}
      <StorefrontFooter
        settings={settings}
        outlets={outlets}
        iconCls={iconCls}
        onNavigateSection={setSection}
        onJumpToMap={handleJumpToStoreMap}
        onBrandCopyrightTap={isPublic ? handleFooterBrandTap : undefined}
      />

      {/* Floating Toast Notification on Public Customer Website */}
      {isPublic && toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-full shadow-lg text-xs font-semibold text-white flex items-center gap-2"
          style={{ backgroundColor: theme.primaryColor }}
        >
          <span className={`${iconCls} text-base`} aria-hidden="true">
            check_circle
          </span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Crystal-Clear In-App PDF Document Viewer for Customers */}
      <PdfCredentialViewerModal
        credential={viewingCredential}
        settings={settings}
        outlet={outlets[0]}
        onClose={() => setViewingCredential(null)}
        accentColor={theme.primaryColor}
        secondaryColor={theme.secondaryColor}
      />
    </div>
  );
}
