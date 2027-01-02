import { useCallback, useEffect, useRef, useState } from 'react';
import { parseYouTubeVideo } from '../../utils/youtube';
import defaultScoopImg from '../../assets/images/product_dark_truffle_scoop_1797087065268.jpg';
import defaultBanquetImg from '../../assets/images/catering_royal_banquet_1797269102431.jpg';
import defaultDecorArchImg from '../../assets/images/decor_luxury_arch_backdrop_1797497188673.jpg';
import defaultExhibitionHeroImg from '../../assets/images/exhibition_gala_hero_1797269100860.jpg';
import defaultStudentGiftImg from '../../assets/images/gift_student_educational_hamper_1797497190541.jpg';
import {
  ArrowRight,
  Award,
  BookOpen,
  Cake,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crown,
  ExternalLink,
  Gift,
  GraduationCap,
  MapPin,
  PartyPopper,
  Plus,
  Quote,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import { resolveSlotLogoInfo } from '../../utils/logoResolver';
import { getOutletOperatingStatus } from '../../utils/outletHours';
import { useServerClock } from '../../utils/serverTime';
import {
  BulkPackage,
  CakeDesignExample,
  CustomerReview,
  EventDecorItem,
  FoodExhibitionConfig,
  GiftCatalogItem,
  LovedCombo,
  LovedProductRank,
  MenuItem,
  OrganizedEvent,
  Outlet,
  StorefrontServiceConfig,
  StoreSettings,
  TrustCredential,
  VenueProfileDoc,
} from '../../types/oms';
import {
  STORE_LOCATION,
  StorefrontRoute,
} from '../../types/storefront';
import { formatServiceResumeDisplay } from '../../utils/serviceControls';
import {
  getButtonInlineStyle,
  getCardEffectClasses,
  getCardInlineStyle,
  getCardRadiusPx,
} from '../../utils/themeEffects';
import { CinematicHeroCarousel } from '../CinematicHeroCarousel';
import { MenuThumbnail } from '../MenuThumbnail';
import { PdfThumbnailPreview } from '../PdfThumbnailPreview';
import { StoreLocationMap, buildDirectionsUrl } from '../StoreLocationMap';
import { AdvertisementVideoSection } from './AdvertisementVideoSection';
import { ComingSoonPreBookPayload, ComingSoonShowcase } from './ComingSoonShowcase';
import { PartnerVenuesShowcase } from './PartnerVenuesShowcase';
import { OccasionalFestivalBanner } from './OccasionalFestivalBanner';
import { isCakeStudioEligible } from '../../utils/signatureCakePresets';
import { ProductCard } from './ProductCard';
import { HomeAppDownloadSection } from '../pwa/HomeAppDownloadSection';

interface HomeViewProps {
  settings: StoreSettings;
  menuItems: MenuItem[];
  menuCategories: string[];
  reviews: CustomerReview[];
  outlets: Outlet[];
  trustCredentials: TrustCredential[];
  organizedEvents?: OrganizedEvent[];
  mostLoved?: LovedProductRank[];
  lovedCombos?: LovedCombo[];
  bulkPackages?: BulkPackage[];
  cakeExamples?: CakeDesignExample[];
  decorItems?: EventDecorItem[];
  giftItems?: GiftCatalogItem[];
  services?: StorefrontServiceConfig[];
  defaultCustomerName?: string;
  defaultCustomerPhone?: string;
  favorites: string[];
  cartQtyByItemId?: Record<string, number>;
  onToggleFavorite: (id: string) => void;
  onQuickAdd: (item: MenuItem) => void;
  onCustomize: (item: MenuItem) => void;
  onCustomizeIn3D?: (item: MenuItem) => void;
  onAddCombo?: (items: MenuItem[], comboTitle: string) => void;
  onPreBookService?: (payload: ComingSoonPreBookPayload) => string;
  onNavigate: (route: StorefrontRoute) => void;
  onSelectCategoryAndGoMenu: (category: string) => void;
  onSelectCakeExample?: (example: CakeDesignExample) => void;
  onOpenDecorGifts?: (tab?: 'decor' | 'gifts') => void;
  onSelectVenueHall?: (venue: VenueProfileDoc, space?: VenueProfileDoc['spaces'][number]) => void;
  onViewCredential: (cred: TrustCredential) => void;
  onOpenBrochures?: () => void;
  exhibitionConfig?: FoodExhibitionConfig;
}

export function HomeView({
  settings,
  menuItems,
  menuCategories,
  reviews,
  outlets,
  trustCredentials,
  organizedEvents = [],
  mostLoved = [],
  lovedCombos = [],
  bulkPackages = [],
  cakeExamples = [],
  decorItems = [],
  giftItems = [],
  services = [],
  defaultCustomerName = '',
  defaultCustomerPhone = '',
  favorites,
  cartQtyByItemId = {},
  onToggleFavorite,
  onQuickAdd,
  onCustomize,
  onCustomizeIn3D,
  onAddCombo,
  onPreBookService,
  onNavigate,
  onSelectCategoryAndGoMenu,
  onSelectCakeExample,
  onOpenDecorGifts,
  onSelectVenueHall,
  onViewCredential,
  onOpenBrochures,
  exhibitionConfig,
}: HomeViewProps) {
  const [activeEventIdx, setActiveEventIdx] = useState(0);
  const [activeTierIdx, setActiveTierIdx] = useState(0);
  const [hallTab, setHallTab] = useState<'ranked' | 'combos'>('ranked');
  const [activePromoId, setActivePromoId] = useState<string | null>(null);
  const [promoDismissed, setPromoDismissed] = useState(false);

  const theme = settings.theme;
  const resolvedHeroLogo = resolveSlotLogoInfo(theme, 'landingHeroBadge');
  const resolvedMapPinLogo = resolveSlotLogoInfo(theme, 'storeMapPin');
  const logoSrc = resolvedHeroLogo.src;
  const heroLogoShape = resolvedHeroLogo.shape;
  const flagship = outlets[0];
  const { nowMs } = useServerClock(30_000);
  const flagshipStatus = getOutletOperatingStatus(
    flagship ?? { hours: STORE_LOCATION.hours, onlineOrderingOpen: true },
    nowMs
  );

  const publishedEvents = organizedEvents.filter((e) => e.published);
  const safeHomeEventIdx =
    publishedEvents.length > 0 ? activeEventIdx % publishedEvents.length : 0;
  const activeEvent = publishedEvents[safeHomeEventIdx] ?? null;
  const homeEventStripRef = useRef<HTMLDivElement | null>(null);
  const homeEventBtnRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const advanceHomeEvent = useCallback(() => {
    if (publishedEvents.length <= 1) return;
    setActiveEventIdx((prev) => (prev + 1) % publishedEvents.length);
  }, [publishedEvents.length]);

  const prevHomeEvent = useCallback(() => {
    if (publishedEvents.length <= 1) return;
    setActiveEventIdx((prev) => (prev - 1 + publishedEvents.length) % publishedEvents.length);
  }, [publishedEvents.length]);

  useEffect(() => {
    if (publishedEvents.length <= 1) return;
    const timer = window.setTimeout(advanceHomeEvent, 5500);
    return () => window.clearTimeout(timer);
  }, [publishedEvents.length, safeHomeEventIdx, advanceHomeEvent]);

  useEffect(() => {
    const strip = homeEventStripRef.current;
    const btn = homeEventBtnRefs.current[safeHomeEventIdx];
    if (!strip || !btn) return;
    const targetLeft = btn.offsetLeft - strip.clientWidth / 2 + btn.clientWidth / 2;
    strip.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
  }, [safeHomeEventIdx, publishedEvents.length]);

  const activePackages = bulkPackages.filter((p) => p.active).slice(0, 3);
  const fallbackTiers = [
    {
      id: 'tier-50',
      title: '50 Guests · Intimate Party',
      savingsBadge: '10% Off',
      startingPrice: 8500,
      includes: ['Illuminated Gelato Cart', '4 Artisanal Flavours', 'Branded Balloons'],
    },
    {
      id: 'tier-120',
      title: '120 Guests · Grand Celebration',
      savingsBadge: '18% Off',
      startingPrice: 18900,
      includes: ['6 Live Gelato Flavours', 'Custom Theme Arch', 'Live Scoop Chef'],
    },
    {
      id: 'tier-250',
      title: '250+ Guests · Royal Gala',
      savingsBadge: '25% Off',
      startingPrice: 36000,
      includes: ['Dual Illuminated Carts', 'Waffle & Cake Bar', 'Full Celebration Styling'],
    },
  ];
  const estimatorTiers = activePackages.length > 0 ? activePackages : fallbackTiers;
  const selectedTier = estimatorTiers[activeTierIdx % estimatorTiers.length];

  const topRankedEntries = mostLoved
    .slice()
    .sort((a, b) => a.rank - b.rank)
    .map((rankEntry) => ({
      rankEntry,
      item: menuItems.find((m) => m.id === rankEntry.itemId),
    }))
    .filter((entry): entry is { rankEntry: LovedProductRank; item: MenuItem } => Boolean(entry.item))
    .slice(0, 3);

  const featuredCombos = lovedCombos
    .filter((c) => c.active)
    .map((combo) => {
      const items = combo.itemIds
        .map((id) => menuItems.find((m) => m.id === id))
        .filter((m): m is MenuItem => Boolean(m));
      const total = items.reduce((sum, m) => sum + m.price, 0);
      return { combo, items, total };
    })
    .filter((entry) => entry.items.length > 0)
    .slice(0, 2);

  const availableItems = menuItems.filter((m) => m.available);
  const bestSellers = (availableItems.filter((m) => m.popular).length >= 4
    ? availableItems.filter((m) => m.popular)
    : availableItems
  ).slice(0, 4);

  const firstHomePromoId = bestSellers.find((m) => Boolean(parseYouTubeVideo(m.promoYoutubeUrl)))?.id ?? null;

  useEffect(() => {
    if (promoDismissed || activePromoId || !firstHomePromoId) return;
    const t = window.setTimeout(() => {
      setActivePromoId(firstHomePromoId);
    }, 5000);
    return () => window.clearTimeout(t);
  }, [promoDismissed, activePromoId, firstHomePromoId]);

  const topCategories = menuCategories.slice(0, 5).map((cat) => {
    const itemsInCat = availableItems.filter((m) => m.category === cat);
    const rep = itemsInCat.find((m) => m.image) ?? itemsInCat[0];
    return {
      category: cat,
      count: itemsInCat.length,
      rep,
    };
  });

  const approvedReviews = reviews.filter((r) => r.approved);
  const topReviews = approvedReviews.slice(0, 3);
  const avgRating =
    approvedReviews.length > 0
      ? (approvedReviews.reduce((sum, r) => sum + r.rating, 0) / approvedReviews.length).toFixed(1)
      : '5.0';

  const homeCredentials = trustCredentials
    .filter((c) => c.showOnLandingPage)
    .slice(0, 4);

  const flagshipPill = (
    <div className="inline-flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-3 px-3 py-1.5 sm:px-4 sm:py-2 rounded-2xl sm:rounded-full max-w-full bg-white/95 backdrop-blur-sm border border-[#D7C2B9]/60 text-[#1D1B17] shadow-lg">
      <img
        src={logoSrc}
        alt="One More Scoop"
        referrerPolicy="no-referrer"
        className={
          heroLogoShape === 'circle'
            ? 'h-7 w-7 sm:h-9 sm:w-9 rounded-full object-cover shrink-0'
            : heroLogoShape === 'square'
              ? 'h-7 w-7 sm:h-9 sm:w-9 rounded-md object-contain shrink-0'
              : 'h-7 w-9 sm:h-9 sm:w-12 rounded-md object-contain shrink-0'
        }
      />
      <span className="h-4 sm:h-5 w-px bg-[#D7C2B9]/80 shrink-0" aria-hidden="true" />
      <div className="inline-flex items-center gap-1.5 min-w-0 flex-1 sm:flex-initial">
        <MapPin className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#A5374F] shrink-0" />
        <span className="font-title text-[11px] sm:text-[13px] font-semibold text-[#411902] truncate sm:whitespace-nowrap">
          {STORE_LOCATION.shortTag}
        </span>
      </div>
      <span
        className={`px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 ${
          flagshipStatus.isOpen
            ? 'bg-[#ECFDF5] text-[#1E6B43]'
            : flagshipStatus.state === 'closed'
              ? 'bg-[#FFF1F2] text-[#9F1239]'
              : 'bg-[#FEF3C7] text-[#92400E]'
        }`}
      >
        {flagshipStatus.statusText}
      </span>
    </div>
  );

  const cardCls = getCardEffectClasses(theme);
  const cardStyle = getCardInlineStyle(theme);
  const cardRadius = `${getCardRadiusPx(theme)}px`;
  const headingStyle = { fontFamily: `"${theme.displayFont}", Georgia, serif` };

  const heroCtaButtons = (
    <div className="flex flex-wrap items-center gap-2 sm:gap-3 pt-1">
      <button
        type="button"
        onClick={() => onNavigate('menu')}
        className="inline-flex items-center gap-2 rounded-full px-4 py-2.5 sm:px-6 sm:py-3 bg-[#FEB693] hover:bg-white text-[#411902] font-title text-xs sm:text-sm font-bold shadow-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <span>Order Online</span>
        <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
      </button>

      <button
        type="button"
        onClick={() => onNavigate('cake-studio')}
        className="inline-flex items-center gap-2 rounded-full px-4 py-2.5 sm:px-6 sm:py-3 bg-[#1D140E]/60 hover:bg-white/15 border border-white/35 backdrop-blur-sm text-white font-title text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Cake className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#FEB693] shrink-0" />
        <span>Custom Cake Studio</span>
      </button>

      <button
        type="button"
        onClick={() => onNavigate('top-picks')}
        className="inline-flex items-center gap-2 rounded-full px-4 py-2.5 sm:px-6 sm:py-3 bg-[#1D140E]/60 hover:bg-white/15 border border-white/35 backdrop-blur-sm text-white font-title text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Crown className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#FEB693] shrink-0" />
        <span>Most Loved Picks</span>
      </button>

      <button
        type="button"
        onClick={() => onNavigate('catalogue-hub')}
        className="inline-flex items-center gap-2 rounded-full px-4 py-2.5 sm:px-6 sm:py-3 bg-[#1D140E]/60 hover:bg-white/15 border border-[#FEB693]/55 backdrop-blur-sm text-[#FFFDF9] font-title text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap max-w-full shrink-0 cursor-pointer"
      >
        <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#FEB693] shrink-0" />
        <span className="truncate">Explore All 21 Event Services</span>
      </button>
    </div>
  );

  return (
    <div
      className="flex flex-col relative z-[1]"
      style={{
        fontFamily: `"${theme.bodyFont}", Raleway, sans-serif`,
      }}
    >
      <OccasionalFestivalBanner
        banner={settings.occasionalBanner}
        variant="ribbon"
        onNavigate={onNavigate}
      />
      {/* ADMIN-CONTROLLED 3-SLIDE CINEMATIC HERO CAROUSEL */}
      {settings.heroBannerActive ? (
        <CinematicHeroCarousel
          theme={theme}
          headline={settings.heroHeadline}
          fullBleed
          borderRadius="0px"
          beforeHeadline={flagshipPill}
        >
          {heroCtaButtons}
        </CinematicHeroCarousel>
      ) : (
        <section
          className="w-full py-12 sm:py-16 border-b border-[#D7C2B9]/60 bg-[#1D140E]"
          style={{ backgroundColor: theme.primaryColor }}
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col items-start gap-5 text-white">
            {flagshipPill}
            <h1
              className="font-bold leading-[1.12] max-w-2xl text-white drop-shadow-sm"
              style={{
                fontFamily: `"${theme.displayFont}", Georgia, serif`,
                fontSize: 'clamp(2.25rem, 4.4vw, 3.5rem)',
              }}
            >
              {settings.heroHeadline}
            </h1>
            <p
              className="text-sm sm:text-base text-[#FFE6D8] max-w-lg"
              style={{ fontFamily: `"${theme.bodyFont}", Raleway, sans-serif` }}
            >
              {theme.heroSubheadline}
            </p>
            {heroCtaButtons}
          </div>
        </section>
      )}

      {/* LIVE SERVICE ADVISORY STRIP (Whenever any service is paused by Admin) */}
      {services.some((s) => s.status === 'inactive') && (
        <section className="bg-[#FFF2F4] border-b border-[#E5B8C0] py-3.5">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-2">
            {services
              .filter((s) => s.status === 'inactive')
              .map((paused) => (
                <div
                  key={paused.id}
                  className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#881337]"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold uppercase tracking-wider text-[#9F1239]">
                      Paused · {paused.name}:
                    </span>
                    <span className="text-[#411902]">
                      {paused.suspendReason || 'Temporary maintenance in progress.'}
                    </span>
                  </div>
                  <span className="font-semibold text-[#9F1239] tabular-nums">
                    Next Start: {formatServiceResumeDisplay(paused)}
                  </span>
                </div>
              ))}
          </div>
        </section>
      )}

      {/* EDITORIAL BRAND INTRODUCTION: WHO WE ARE & WHAT WE CRAFT */}
      <section
        id="what-we-craft"
        className="py-12 sm:py-16 bg-[#FFFDF9] border-b border-[#D7C2B9]/55"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8">
          <div className="max-w-3xl flex flex-col gap-2.5">
            <p
              className="text-[11px] font-semibold uppercase tracking-[0.2em]"
              style={{ color: theme.secondaryColor }}
            >
              Who We Are &amp; What We Do · Renukoot Flagship
            </p>
            <h2
              className="font-display text-2xl sm:text-4xl font-bold text-[#1D1B17] leading-[1.16]"
              style={{ ...headingStyle, textWrap: 'balance' }}
            >
              Welcome to One More Scoop — What We Craft
            </h2>
            <p className="text-sm sm:text-[15.5px] text-[#52443D] leading-relaxed max-w-2xl">
              Renukoot&apos;s home for small-batch artisanal gelato, speciality café plates, bespoke
              eggless designer cakes, royal wedding &amp; event management, luxury gifting, and
              curated live food exhibitions — all crafted fresh under one roof with 100% pure veg
              quality.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 sm:gap-5">
            {(
              [
                {
                  id: 'menu' as StorefrontRoute,
                  step: '01',
                  title: 'Artisanal Gelato, Café & Bakery',
                  desc: 'Small-batch scoops, cold coffees, sizzling waffles, pastas & fresh bakes.',
                  cta: 'Browse Menu',
                  img:
                    availableItems.find((m) => m.popular && m.image)?.image ||
                    availableItems.find((m) => m.image)?.image ||
                    defaultScoopImg,
                  liveLabel: '',
                },
                {
                  id: 'cake-studio' as StorefrontRoute,
                  step: '02',
                  title: 'Custom Designer Cake Studio',
                  desc: 'Upload any reference design, pick tiers & lock your bespoke #OMS cake.',
                  cta: 'Design Cake',
                  img:
                    cakeExamples.find((c) => c.active && c.imageUrl)?.imageUrl ||
                    defaultScoopImg,
                  liveLabel: '',
                },
                {
                  id: 'catering' as StorefrontRoute,
                  step: '03',
                  title: 'Royal Weddings, Catering & Events',
                  desc: 'Illuminated gelato carts, banquet styling & full event management.',
                  cta: 'Plan Event',
                  img:
                    exhibitionConfig?.cateringHeroImage ||
                    publishedEvents[0]?.image ||
                    defaultBanquetImg,
                  liveLabel: '',
                  secondaryRoute: 'catalogue-hub' as StorefrontRoute,
                  secondaryLabel: 'All Services',
                },
                {
                  id: 'gifts-decor' as StorefrontRoute,
                  step: '04',
                  title: 'Party Decor & Luxury Gift Hampers',
                  desc: 'Balloon arches, LED backdrops, birthday gifts & student study hampers.',
                  cta: 'Shop Gifts & Decor',
                  img:
                    decorItems.find((d) => d.available && d.image)?.image ||
                    giftItems.find((g) => g.available && g.image)?.image ||
                    defaultDecorArchImg,
                  liveLabel: '',
                },
                {
                  id: 'food-exhibition' as StorefrontRoute,
                  step: '05',
                  title: 'Live Food & Lifestyle Exhibitions',
                  desc: 'Master chef demos, tasting pavilions & digital QR visitor passes.',
                  cta: 'Get QR Pass',
                  img:
                    exhibitionConfig?.heroImage ||
                    defaultExhibitionHeroImg,
                  liveLabel: exhibitionConfig?.eventDate
                    ? `Live · ${exhibitionConfig.eventDate}`
                    : '',
                },
              ] as Array<{
                id: StorefrontRoute;
                step: string;
                title: string;
                desc: string;
                cta: string;
                img: string;
                liveLabel: string;
                secondaryRoute?: StorefrontRoute;
                secondaryLabel?: string;
              }>
            ).map((svc) => (
              <article
                key={svc.id}
                className="group rounded-2xl bg-[#FAF6F0] border border-[#DFCEBE] overflow-hidden flex flex-col justify-between h-full hover:-translate-y-0.5 hover:shadow-md transition-all"
              >
                <div>
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#EFE5D8]">
                    <img
                      src={svc.img}
                      alt={svc.title}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent"
                    />
                    <span className="absolute top-2.5 left-2.5 font-mono text-[11px] font-bold text-white bg-[#1D140E]/75 backdrop-blur-xs px-2 py-0.5 rounded-md tabular-nums">
                      {svc.step}
                    </span>
                    {svc.liveLabel && (
                      <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 text-[11px] font-bold text-[#1D140E] bg-[#F5D8A8] px-2 py-0.5 rounded-md">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#1E6B43] animate-pulse" />
                        <span>{svc.liveLabel}</span>
                      </span>
                    )}
                  </div>
                  <div className="p-4 flex flex-col gap-1.5">
                    <h3
                      className="font-display text-[17px] font-bold text-[#1D1B17] leading-snug"
                      style={headingStyle}
                    >
                      {svc.title}
                    </h3>
                    <p className="text-xs text-[#52443D] leading-relaxed">{svc.desc}</p>
                  </div>
                </div>
                <div className="px-4 pb-4 pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#E6D7C8]/70">
                  <button
                    type="button"
                    onClick={() => onNavigate(svc.id)}
                    className="inline-flex items-center gap-1 text-xs font-bold whitespace-nowrap cursor-pointer hover:underline"
                    style={{ color: theme.primaryColor }}
                  >
                    <span>{svc.cta}</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                  {svc.secondaryRoute && svc.secondaryLabel && (
                    <button
                      type="button"
                      onClick={() => onNavigate(svc.secondaryRoute!)}
                      className="text-[11px] font-semibold text-[#6E5C53] hover:text-[#1D1B17] whitespace-nowrap cursor-pointer"
                    >
                      {svc.secondaryLabel}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>

          {/* Live Interactive Digital Wedding Invitation Demo Banner */}
          <div className="rounded-2xl overflow-hidden border border-[#DFBA77]/70 bg-gradient-to-r from-[#2A0B14] via-[#4D1424] to-[#6B1A30] text-[#FFF9F0] p-5 sm:p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-md">
            <div className="space-y-1.5 max-w-2xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#DFBA77]">
                New · Digital Wedding Studio
              </p>
              <h3
                className="font-display text-xl sm:text-2xl font-bold leading-snug"
                style={{ ...headingStyle, color: '#FFF9F0' }}
              >
                Preview Our Live Interactive Royal Wedding Card
              </h3>
              <p className="text-xs sm:text-sm text-[#F3DFB4]/90 leading-relaxed">
                Experience the tap-to-open embossed hardcover cover, pull-tassel date reveal,
                ceremony dress-code swatches, Google Maps, and instant guest RSVP.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <a
                href="#/invite/aarav-ananya-royal-wedding"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-r from-[#F3DFB4] to-[#DFBA77] text-[#2A0B14] text-xs font-bold uppercase tracking-[0.12em] hover:opacity-95 transition-opacity whitespace-nowrap"
              >
                <span>Open Live Demo</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </a>
              <button
                type="button"
                onClick={() => onNavigate('catering')}
                className="px-4 py-2.5 rounded-full border border-[#DFBA77]/60 text-[#F3DFB4] text-xs font-semibold hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
              >
                Request Custom Invite
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 1: 5-CATEGORY QUICK GRID */}
      <section className="py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1D1B17]" style={headingStyle}>
                Curated Café &amp; Dessert Categories
              </h2>
              <p className="text-sm text-[#52443D] mt-1">
                {availableItems.length} handcrafted items across every category—customise scoops,
                pastas, toppings, and gift notes.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectCategoryAndGoMenu('All')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              style={{ color: theme.secondaryColor }}
            >
              <span>View Full Menu ({availableItems.length} Items)</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex overflow-x-auto no-scrollbar snap-x gap-3 -mx-4 px-4 pb-1 sm:mx-0 sm:px-0 sm:pb-0 sm:grid sm:grid-cols-3 lg:grid-cols-5 sm:gap-5">
            {topCategories.map(({ category, count, rep }) => (
              <button
                key={category}
                type="button"
                onClick={() => onSelectCategoryAndGoMenu(category)}
                className={`group overflow-hidden text-left cursor-pointer flex flex-col w-[68vw] max-w-[240px] shrink-0 snap-start sm:w-auto sm:max-w-none ${cardCls}`}
                style={cardStyle}
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-[#F9F3EB]">
                  {rep ? (
                    <MenuThumbnail
                      item={rep}
                      className="w-full h-full transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : null}
                </div>
                <div className="p-3.5 sm:p-4 flex flex-col gap-0.5">
                  <span className="font-display text-base font-bold text-[#1D1B17] truncate" style={headingStyle}>
                    {category}
                  </span>
                  <span className="font-mono text-xs text-[#85746C] tabular-nums">
                    {count} Varieties
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 2: 4 SIGNATURE BEST SELLERS */}
      <section className="bg-[#F9F3EB]/75 py-14 sm:py-16 border-y border-[#D7C2B9]/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p
                className="text-xs font-semibold uppercase tracking-[0.16em]"
                style={{ color: theme.secondaryColor }}
              >
                Renukoot Signature Favourites
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1D1B17] mt-1" style={headingStyle}>
                4 Signature Best Sellers
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('menu')}
              className="px-5 py-2.5 border border-[#D7C2B9] bg-white text-xs font-semibold transition-colors cursor-pointer"
              style={{
                color: theme.primaryColor,
                borderRadius: getButtonInlineStyle(theme, 'primary').borderRadius,
              }}
            >
              Explore Full Menu
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {bestSellers.map((item) => (
              <ProductCard
                key={item.id}
                item={item}
                theme={theme}
                isFavorite={favorites.includes(item.id)}
                cartQty={cartQtyByItemId[item.id] ?? 0}
                isPromoPlaying={activePromoId === item.id}
                onToggleFavorite={onToggleFavorite}
                onQuickAdd={onQuickAdd}
                onCustomize={onCustomize}
                onCustomizeIn3D={
                  onCustomizeIn3D && isCakeStudioEligible(item) ? onCustomizeIn3D : undefined
                }
                onWatchPromo={(target) => {
                  setPromoDismissed(false);
                  setActivePromoId(target.id);
                }}
                onClosePromo={() => {
                  setActivePromoId(null);
                  setPromoDismissed(true);
                }}
              />
            ))}
          </div>

          {/* Bespoke Birthday & Celebration Cake Studio Callout */}
          <div className="rounded-3xl bg-white border border-[#D7C2B9]/80 p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5 shadow-xs">
            <div className="flex items-start gap-4 max-w-2xl">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 text-white"
                style={{ backgroundColor: theme.secondaryColor }}
              >
                <Cake className="w-6 h-6" />
              </div>
              <div>
                <p
                  className="text-[11px] font-semibold uppercase tracking-[0.16em]"
                  style={{ color: theme.secondaryColor }}
                >
                  Pre-Book Custom Birthday &amp; Wedding Cakes
                </p>
                <h3
                  className="font-display text-xl sm:text-2xl font-bold text-[#1D1B17] mt-0.5"
                  style={headingStyle}
                >
                  Upload Your Dream Cake Design, Choose Luxury Brands &amp; Lock #OMS Code
                </h3>
                <p className="text-xs sm:text-sm text-[#52443D] mt-1 leading-relaxed">
                  Share any reference photo, customise weight &amp; multi-tier shape, write your piped celebration name, and inspect every certified pure veg brand (Valrhona, Callebaut, Lotus Biscoff, Philadelphia, Swarna 24K Gold).
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('cake-studio')}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
              style={getButtonInlineStyle(theme, 'primary')}
            >
              <span>Design &amp; Lock Custom Cake</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Admin-Marked Cake Examples + Connected Decor & Smart Age-Group Gift Hub */}
          {(cakeExamples.some((c) => c.active) ||
            decorItems.some((d) => d.available) ||
            giftItems.some((g) => g.available)) && (
            <div className="flex flex-col gap-6 pt-2">
              {cakeExamples.filter((c) => c.active).length > 0 && (
                <div className="flex flex-col gap-4">
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <p
                        className="text-[11px] font-semibold uppercase tracking-[0.16em]"
                        style={{ color: theme.secondaryColor }}
                      >
                        Chef Curated &amp; Admin Marked
                      </p>
                      <h3
                        className="font-display text-xl sm:text-2xl font-bold text-[#1D1B17]"
                        style={headingStyle}
                      >
                        Ready-to-Load Bespoke Cake Examples
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('cake-studio')}
                      className="text-xs font-semibold hover:underline inline-flex items-center gap-1 cursor-pointer"
                      style={{ color: theme.primaryColor }}
                    >
                      <span>View All Examples &amp; Upload Photo</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {cakeExamples
                      .filter((c) => c.active)
                      .sort((a, b) => Number(b.featuredByAdmin) - Number(a.featuredByAdmin))
                      .slice(0, 3)
                      .map((ex) => (
                        <article
                          key={ex.id}
                          className="rounded-2xl bg-white border border-[#D7C2B9]/80 overflow-hidden flex flex-col justify-between hover:-translate-y-0.5 hover:shadow-md transition-all"
                        >
                          <div>
                            <div className="aspect-[4/3] w-full bg-[#F9F3EB] overflow-hidden">
                              {ex.imageUrl ? (
                                <img
                                  src={ex.imageUrl}
                                  alt={ex.title}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : null}
                            </div>
                            <div className="p-4 flex flex-col gap-1">
                              <p className="text-[11px] font-medium text-[#6E5C53] truncate">
                                {ex.occasion} · {ex.weightKg} kg · {ex.tiers}{' '}
                                {ex.tiers === 1 ? 'Tier' : 'Tiers'}
                                {ex.featuredByAdmin ? ' · Admin Marked' : ''}
                              </p>
                              <h4 className="font-display text-base font-bold text-[#1D1B17] leading-snug line-clamp-1">
                                {ex.title}
                              </h4>
                              <p className="text-xs text-[#52443D] line-clamp-2">{ex.tagline}</p>
                            </div>
                          </div>
                          <div className="mx-4 pt-3 pb-4 border-t border-[#D7C2B9]/45 flex items-center justify-between gap-2">
                            <span className="font-mono text-sm font-bold text-[#411902] tabular-nums">
                              ₹{ex.baseEstimateInr.toLocaleString('en-IN')}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onSelectCakeExample
                                  ? onSelectCakeExample(ex)
                                  : onNavigate('cake-studio')
                              }
                              className="px-4 py-2 rounded-full text-xs font-semibold text-white cursor-pointer"
                              style={{ backgroundColor: theme.primaryColor }}
                            >
                              Customize in 3D Studio
                            </button>
                          </div>
                        </article>
                      ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Party Decorations Gallery Launchpad */}
                <div className="rounded-3xl bg-white border border-[#D7C2B9]/85 p-5 sm:p-6 flex flex-col sm:flex-row items-center gap-5 shadow-xs">
                  <div className="w-full sm:w-44 aspect-[4/3] rounded-2xl overflow-hidden bg-[#F9F3EB] shrink-0">
                    <img
                      src={
                        decorItems.find((d) => d.available && d.featured)?.image ||
                        decorItems.find((d) => d.available)?.image ||
                        defaultDecorArchImg
                      }
                      alt="Party Decorations Gallery"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 flex flex-col gap-2">
                    <p
                      className="text-[11px] font-semibold uppercase tracking-[0.16em]"
                      style={{ color: theme.secondaryColor }}
                    >
                      Party Props, Arches &amp; Neon Backdrops
                    </p>
                    <h4 className="font-display text-lg sm:text-xl font-bold text-[#1D1B17]">
                      Shop Party Decorations Gallery
                    </h4>
                    <p className="text-xs text-[#52443D] leading-relaxed">
                      Add balloon arches, LED backdrops, cake toppers &amp; table kits straight to your order (
                      <span className="font-mono font-semibold tabular-nums">
                        {decorItems.filter((d) => d.available).length}
                      </span>{' '}
                      curated kits ready).
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenDecorGifts ? onOpenDecorGifts('decor') : onNavigate('gifts-decor')
                      }
                      className="self-start mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold text-white cursor-pointer"
                      style={{ backgroundColor: theme.primaryColor }}
                    >
                      <PartyPopper className="w-3.5 h-3.5" />
                      <span>Browse Decor Gallery</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Smart Birthday Age-Group & Student Gift Finder */}
                <div className="rounded-3xl bg-white border border-[#D7C2B9]/85 p-5 sm:p-6 flex flex-col sm:flex-row items-center gap-5 shadow-xs">
                  <div className="w-full sm:w-44 aspect-[4/3] rounded-2xl overflow-hidden bg-[#F9F3EB] shrink-0">
                    <img
                      src={
                        giftItems.find((g) => g.available && g.isEducationalSpecial)?.image ||
                        giftItems.find((g) => g.available)?.image ||
                        defaultStudentGiftImg
                      }
                      alt="Birthday Age-Group and Student Educational Gifts"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 flex flex-col gap-2">
                    <p
                      className="text-[11px] font-semibold uppercase tracking-[0.16em] inline-flex items-center gap-1"
                      style={{ color: theme.secondaryColor }}
                    >
                      <GraduationCap className="w-3.5 h-3.5" />
                      <span>Smart Age-Group &amp; Student Gift Finder</span>
                    </p>
                    <h4 className="font-display text-lg sm:text-xl font-bold text-[#1D1B17]">
                      Birthday, Educational &amp; Occasion Gifts
                    </h4>
                    <p className="text-xs text-[#52443D] leading-relaxed">
                      Pick the right gift by age group (Kids 1-5, Junior 6-10, Teens 11-17, Students, Adults) including STEM &amp; study birthday hampers.
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenDecorGifts ? onOpenDecorGifts('gifts') : onNavigate('gifts-decor')
                      }
                      className="self-start mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold text-white cursor-pointer"
                      style={{ backgroundColor: theme.secondaryColor }}
                    >
                      <Gift className="w-3.5 h-3.5" />
                      <span>Find Birthday &amp; Student Gifts</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* COMING SOON & YOUTUBE LIVE STUDIOS (e.g., Live "American Candies") */}
      {onPreBookService && (
        <ComingSoonShowcase
          services={services}
          theme={theme}
          defaultCustomerName={defaultCustomerName}
          defaultCustomerPhone={defaultCustomerPhone}
          onPreBookService={onPreBookService}
        />
      )}

      {/* SECTION 3: 2 LUXURY SMART EDITORIAL SHOWCASE FOLIOS */}
      <section className="py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          {/* LEFT FOLIO: Velvet Catering & Live Events Atelier */}
          <article
            className="text-white p-4 sm:p-8 flex flex-col justify-between gap-5 sm:gap-6 overflow-hidden relative shadow-[0_22px_50px_-28px_rgba(44,16,5,0.55)] border border-white/10"
            style={{
              background: `linear-gradient(145deg, ${theme.primaryColor} 0%, #240914 58%, #16060B 100%)`,
              borderRadius: cardRadius,
            }}
          >
            {/* Subtle top champagne-gold hairline & ambient spotlight */}
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#F0C46C]/80 to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#F0C46C]/12 blur-3xl"
            />

            <div className="relative z-10 flex flex-col gap-5">
              {/* Header */}
              <div className="flex flex-col gap-2">
                <div
                  className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em]"
                  style={{ color: theme.ctaColor || '#F2C978' }}
                >
                  <PartyPopper className="w-3.5 h-3.5 shrink-0" />
                  <span>Events Gallery &amp; Live Carts</span>
                </div>
                <h3
                  className="font-display text-2xl sm:text-[30px] font-bold leading-[1.18] text-balance"
                  style={headingStyle}
                >
                  Illuminated Gelato Carts &amp; Celebration Styling
                </h3>
                <p className="text-[13.5px] text-white/80 leading-relaxed max-w-xl">
                  From Hindalco Officer Club birthdays to royal weddings &amp; school fests—book
                  custom illuminated gelato bars with live chefs, branded balloons, and up to 25%
                  bulk tier savings.
                </p>
              </div>

              {/* Live Published Event Showcase Reel */}
              {activeEvent && (
                <div className="rounded-[14px] overflow-hidden border border-white/15 bg-black/25">
                  <div className="relative h-48 sm:h-56 w-full overflow-hidden bg-black">
                    {activeEvent.image?.trim() ? (
                      <img
                        src={activeEvent.image}
                        alt={activeEvent.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                      />
                    ) : null}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent"
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 p-4 pr-12 flex items-end justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-mono text-[11px] text-[#F5CD7A] tabular-nums">
                          {activeEvent.categoryTag} · {activeEvent.guestCount}
                        </p>
                        <p
                          className="font-display text-base sm:text-lg font-bold text-white truncate mt-0.5"
                          style={headingStyle}
                        >
                          {activeEvent.title}
                        </p>
                        <p className="text-xs text-white/80 truncate">{activeEvent.venue}</p>
                      </div>
                      {activeEvent.rating && (
                        <span className="font-mono text-xs font-bold text-[#F5CD7A] tabular-nums shrink-0">
                          {activeEvent.rating.toFixed(1)} ★
                        </span>
                      )}
                    </div>
                  </div>

                  {publishedEvents.length > 1 && (
                    <div className="px-2.5 py-2 bg-black/35 border-t border-white/10 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={prevHomeEvent}
                        aria-label="Previous event story"
                        className="shrink-0 w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <div
                        ref={homeEventStripRef}
                        className="flex-1 flex items-center gap-1.5 overflow-x-auto scroll-smooth min-w-0"
                        style={{ scrollbarWidth: 'none' }}
                      >
                        {publishedEvents.map((ev, idx) => {
                          const isSelected = idx === safeHomeEventIdx;
                          return (
                            <button
                              key={ev.id}
                              ref={(el) => {
                                homeEventBtnRefs.current[idx] = el;
                              }}
                              type="button"
                              onClick={() => setActiveEventIdx(idx)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] text-[10.5px] sm:text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                isSelected
                                  ? 'bg-[#F2C978] text-[#240D04]'
                                  : 'bg-white/10 text-white/80 hover:bg-white/20'
                              }`}
                            >
                              <span>{ev.categoryTag}</span>
                            </button>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        onClick={advanceHomeEvent}
                        aria-label="Next event story"
                        className="shrink-0 w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                      <span className="hidden sm:inline text-[11px] text-white/65 whitespace-nowrap shrink-0 tabular-nums pl-1">
                        {publishedEvents.length} Live
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Smart Interactive Bulk Catering Tier Estimator */}
              {selectedTier && (
                <div className="rounded-[14px] bg-white/[0.07] border border-white/12 p-3.5 sm:p-4 flex flex-col gap-3 min-w-0 overflow-hidden">
                  <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F5CD7A]">
                      <Users className="w-3.5 h-3.5 shrink-0" />
                      <span>Instant Catering Estimator</span>
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      {estimatorTiers.map((tier, idx) => {
                        const active = idx === activeTierIdx % estimatorTiers.length;
                        return (
                          <button
                            key={tier.id}
                            type="button"
                            onClick={() => setActiveTierIdx(idx)}
                            className={`px-2.5 py-1 rounded-[7px] text-[10.5px] sm:text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              active
                                ? 'bg-white text-[#240D04]'
                                : 'bg-white/10 text-white/80 hover:bg-white/20'
                            }`}
                          >
                            {tier.savingsBadge}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-sm font-semibold text-white">{selectedTier.title}</p>
                    <p className="font-mono text-sm font-bold text-[#F5CD7A] tabular-nums">
                      From ₹{selectedTier.startingPrice.toLocaleString('en-IN')}
                    </p>
                  </div>

                  <p className="text-xs text-white/75 leading-relaxed">
                    {selectedTier.includes.slice(0, 3).join(' · ')}
                  </p>
                </div>
              )}
            </div>

            {/* Bottom Action Bar */}
            <div className="relative z-10 pt-2 border-t border-white/12 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('catering')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                style={getButtonInlineStyle(theme, 'cta')}
              >
                <span>Book Event Catering</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('food-exhibition')}
                className="px-4 py-2.5 border border-[#F2C978]/55 text-[#F5CD7A] hover:bg-[#F2C978]/15 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                style={{ borderRadius: getButtonInlineStyle(theme, 'cta').borderRadius }}
              >
                Food Exhibition
              </button>
              <button
                type="button"
                onClick={() => onNavigate('events')}
                className="px-4 py-2.5 border border-white/25 text-white text-xs font-semibold hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                style={{ borderRadius: getButtonInlineStyle(theme, 'cta').borderRadius }}
              >
                Events Gallery
              </button>
            </div>
          </article>

          {/* RIGHT FOLIO: Porcelain Couture Hall of Fame & 1-Click Smart Combos */}
          <article
            className={`relative overflow-hidden p-4 sm:p-8 flex flex-col justify-between gap-5 sm:gap-6 border border-[#DFCEBE] ${cardCls}`}
            style={{
              ...cardStyle,
              background: 'linear-gradient(155deg, #FFFDF9 0%, #FAF3E8 100%)',
              borderRadius: cardRadius,
            }}
          >
            {/* Subtle top antique-gold accent line */}
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#C98A1A]/75 to-transparent"
            />

            <div className="flex flex-col gap-5">
              {/* Header + Smart Mode Toggle */}
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex flex-col gap-2 max-w-md">
                  <div
                    className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em]"
                    style={{ color: theme.secondaryColor }}
                  >
                    <Crown className="w-3.5 h-3.5 shrink-0" />
                    <span>Most Loved Leaderboard</span>
                  </div>
                  <h3
                    className="font-display text-2xl sm:text-[30px] font-bold text-[#1D1B17] leading-[1.18] text-balance"
                    style={headingStyle}
                  >
                    Top Picks Hall of Fame &amp; 1-Click Combos
                  </h3>
                </div>

                {/* Interactive Switcher: Ranked Top 3 vs 1-Click Combos */}
                <div className="flex items-center gap-1 p-1 rounded-[10px] bg-[#EFE5D8] shrink-0">
                  <button
                    type="button"
                    onClick={() => setHallTab('ranked')}
                    className={`px-3 py-1.5 rounded-[7px] text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      hallTab === 'ranked'
                        ? 'bg-[#411902] text-[#FCE6B8] shadow-xs'
                        : 'text-[#5A4439] hover:text-[#1D1B17]'
                    }`}
                  >
                    Top 3 Ranked
                  </button>
                  <button
                    type="button"
                    onClick={() => setHallTab('combos')}
                    className={`px-3 py-1.5 rounded-[7px] text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      hallTab === 'combos'
                        ? 'bg-[#411902] text-[#FCE6B8] shadow-xs'
                        : 'text-[#5A4439] hover:text-[#1D1B17]'
                    }`}
                  >
                    1-Click Combos
                  </button>
                </div>
              </div>

              <p className="text-[13.5px] text-[#52443D] leading-relaxed">
                Live Renukoot guest favourites ranked by monthly orders &amp; 95%–99% repeat love.
                Add any bestseller or curated combo directly to your bag in one tap.
              </p>

              {/* TAB A: Live Top 3 Ranked Leaderboard with Direct 1-Click + Add */}
              {hallTab === 'ranked' && (
                <div className="flex flex-col divide-y divide-[#E7DACB] rounded-[14px] bg-white/85 border border-[#E5D6C5] px-4">
                  {(topRankedEntries.length > 0
                    ? topRankedEntries
                    : bestSellers.slice(0, 3).map((item, idx) => ({
                        rankEntry: {
                          rank: idx + 1,
                          itemId: item.id,
                          crownTitle: idx === 0 ? 'Renukoot #1' : 'Guest Favourite',
                          ordersThisMonth: 380 - idx * 55,
                          reorderRate: `${98 - idx}%`,
                          rating: '4.9',
                          whyCustomersLoveIt: item.description,
                          bestPairNote: '',
                          popularityTag: 'Signature',
                        },
                        item,
                      }))
                  ).map(({ rankEntry, item }, idx) => (
                    <div
                      key={item.id}
                      className="py-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`font-display text-lg font-bold w-6 text-center tabular-nums shrink-0 ${
                            idx === 0
                              ? 'text-[#C88412]'
                              : idx === 1
                                ? 'text-[#7A6961]'
                                : 'text-[#8C5332]'
                          }`}
                        >
                          0{rankEntry.rank}
                        </span>
                        <div className="w-12 h-12 rounded-[10px] overflow-hidden bg-[#F9F3EB] border border-[#E5D6C5] shrink-0">
                          <MenuThumbnail item={item} className="w-full h-full" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#1D1B17] truncate">
                            {item.name}
                          </p>
                          <p className="text-[11.5px] text-[#6E5C53] tabular-nums truncate mt-0.5">
                            {rankEntry.ordersThisMonth}+ orders · {rankEntry.reorderRate} repeat ·{' '}
                            <span className="text-[#B87A14] font-semibold">
                              {rankEntry.rating} ★
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="font-mono text-xs font-bold text-[#411902] tabular-nums">
                          ₹{item.price}
                        </span>
                        {(() => {
                          const qtyInCart = cartQtyByItemId[item.id] ?? 0;
                          return (
                            <button
                              type="button"
                              onClick={() => onQuickAdd(item)}
                              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-[9px] border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                qtyInCart > 0
                                  ? 'bg-[#1E6B43] hover:bg-[#165234] text-white border-[#1E6B43]'
                                  : 'bg-[#FAF2E6] hover:bg-[#411902] text-[#411902] hover:text-[#FCE6B8] border-[#DECAB5]'
                              }`}
                            >
                              {qtyInCart > 0 ? (
                                <>
                                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                                  <span>{qtyInCart > 1 ? `Added (${qtyInCart})` : 'Added'}</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Add</span>
                                </>
                              )}
                            </button>
                          );
                        })()}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* TAB B: Instant 1-Click Guest Combos */}
              {hallTab === 'combos' && (
                <div className="flex flex-col gap-3">
                  {featuredCombos.length > 0 ? (
                    featuredCombos.map(({ combo, items, total }) => (
                      <div
                        key={combo.id}
                        className="rounded-[14px] bg-white/90 border border-[#E5D6C5] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex -space-x-2.5 shrink-0">
                            {items.slice(0, 3).map((m) => (
                              <div
                                key={m.id}
                                className="w-11 h-11 rounded-full overflow-hidden border-2 border-white bg-[#F9F3EB] shadow-xs"
                              >
                                <MenuThumbnail item={m} className="w-full h-full" />
                              </div>
                            ))}
                          </div>
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold text-[#A5374F]">
                              {combo.comboTag} · {items.length} Items
                            </p>
                            <p className="text-sm font-bold text-[#1D1B17] truncate">
                              {combo.title}
                            </p>
                            <p className="text-xs text-[#6E5C53] truncate">{combo.subtitle}</p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                          <span className="font-mono text-sm font-bold text-[#411902] tabular-nums">
                            ₹{total.toLocaleString('en-IN')}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onAddCombo
                                ? onAddCombo(items, combo.title)
                                : items.forEach((m) => onQuickAdd(m))
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#411902] hover:bg-[#5C2E14] text-[#FCE6B8] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <ShoppingBag className="w-3.5 h-3.5" />
                            <span>Add Combo</span>
                          </button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="rounded-[14px] bg-white/85 border border-[#E5D6C5] p-5 text-center text-xs text-[#6E5C53]">
                      <Sparkles className="w-4 h-4 mx-auto text-[#C88412] mb-1.5" />
                      Explore our curated multi-scoop &amp; café combos inside Top Picks.
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Bottom Action Bar */}
            <div className="pt-2 border-t border-[#E5D6C5] flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('top-picks')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold transition-all hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer"
                style={getButtonInlineStyle(theme, 'primary')}
              >
                <span>Explore Top Picks</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('about')}
                className="px-5 py-2.5 border border-[#D7C2B9] bg-white text-xs font-semibold hover:bg-[#FFF8F0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                style={{
                  color: theme.primaryColor,
                  borderRadius: getButtonInlineStyle(theme, 'primary').borderRadius,
                }}
              >
                Read Our Craft Story
              </button>
            </div>
          </article>
        </div>
      </section>

      {/* DEDICATED ADVERTISEMENT & PROMO VIDEOS (right below Events section) */}
      <AdvertisementVideoSection
        ads={settings.advertisementVideos ?? []}
        settings={settings}
        variant="dark"
        onNavigate={onNavigate}
      />

      {/* PARTNER VENUES & BANQUET HALLS */}
      <PartnerVenuesShowcase
        variant="section"
        headingFont={theme.displayFont}
        secondaryColor={theme.secondaryColor}
        onSelectVenue={(venue, space) => {
          if (onSelectVenueHall) {
            onSelectVenueHall(venue, space);
          } else {
            onNavigate('catering');
          }
        }}
      />

      {/* SECTION 4: LOCAL CUSTOMER REVIEWS PREVIEW */}
      <section className="bg-[#F9F3EB]/75 py-14 sm:py-16 border-y border-[#D7C2B9]/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p
                className="text-xs font-semibold uppercase tracking-[0.16em]"
                style={{ color: theme.secondaryColor }}
              >
                {approvedReviews.length} Verified Guest Reviews · {avgRating} / 5.0
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1D1B17] mt-1" style={headingStyle}>
                Loved Across Renukoot &amp; Sonbhadra
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reviews')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold cursor-pointer"
              style={{ color: theme.secondaryColor }}
            >
              <span>Read All Reviews &amp; Write Yours</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {topReviews.map((rev) => (
              <article
                key={rev.id}
                className={`relative overflow-hidden p-6 sm:p-7 flex flex-col justify-between gap-5 ${cardCls}`}
                style={cardStyle}
              >
                {rev.featured && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#C98A1A]/80 to-transparent"
                  />
                )}

                <div className="flex flex-col gap-3.5">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#D7C2B9]/40">
                    <div
                      className="flex items-center gap-2"
                      aria-label={`Rated ${rev.rating} out of 5 stars`}
                    >
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <Star
                            key={n}
                            className={`w-4 h-4 ${
                              n <= rev.rating
                                ? 'text-[#C88412] fill-[#E2A52B]'
                                : 'text-[#DCCBC0] fill-[#F4ECE2]'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="font-mono text-xs font-bold text-[#411902] tabular-nums">
                        {rev.rating}.0
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E6B43]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Verified Guest</span>
                    </span>
                  </div>

                  <div className="flex flex-col gap-2.5">
                    <Quote className="w-5 h-5 text-[#C98A1A]/45" aria-hidden="true" />
                    <p className="text-[14.5px] text-[#241D18] leading-[1.7]">
                      &ldquo;{rev.quote}&rdquo;
                    </p>
                    {rev.occasionOrOrder && (
                      <p className="text-[11.5px] font-medium text-[#7A6961]">
                        {rev.occasionOrOrder}
                      </p>
                    )}
                  </div>
                </div>

                <div className="pt-4 border-t border-[#D7C2B9]/50 flex items-center gap-3">
                  {rev.customerAvatarUrl ? (
                    <img
                      src={rev.customerAvatarUrl}
                      alt={rev.customerName}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full object-cover ring-2 ring-[#C98A1A]/30 border border-white shrink-0 bg-[#F9F1E6]"
                    />
                  ) : (
                    <div
                      className="w-10 h-10 rounded-full bg-gradient-to-br from-[#FBF4EA] to-[#EFE2D2] border border-[#D7C2B9] font-display font-bold text-xs flex items-center justify-center shrink-0"
                      style={{ color: theme.primaryColor }}
                    >
                      {rev.customerName
                        .trim()
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((p) => p[0])
                        .join('')
                        .toUpperCase() || 'OM'}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold text-sm truncate" style={{ color: theme.primaryColor }}>
                      {rev.customerName}
                    </p>
                    <p className="text-xs text-[#85746C] mt-0.5 truncate">
                      {rev.locality} · {rev.topic}
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 5: VERIFIED LICENCES & STORE MAP */}
      <section className="py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-12">
          {/* Interactive Store Map & Directions (Toggled by Admin Footer/Map Settings) */}
          {theme.footerShowMapSection !== false && (
            <div className="flex flex-col gap-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#A5374F]">
                    Visit Our Flagship Parlour
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1D1B17] mt-1">
                    Find Us at Hindalco Shopping Mall, Renukoot
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <a
                    href={flagship ? buildDirectionsUrl(flagship) : STORE_LOCATION.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full text-white text-xs font-semibold transition-opacity hover:opacity-95"
                    style={{ backgroundColor: theme.primaryColor }}
                  >
                    <span>Google Maps Directions</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => onNavigate('contact')}
                    className="px-5 py-2.5 rounded-full border border-[#D7C2B9] bg-white text-xs font-semibold text-[#411902] hover:bg-[#F9F3EB] cursor-pointer"
                  >
                    Contact &amp; Hours
                  </button>
                </div>
              </div>

              <StoreLocationMap
                outlets={outlets}
                googleMapEmbedUrl={theme.googleMapEmbedUrl}
                pinLogoUrl={resolvedMapPinLogo.src}
                pinShape={resolvedMapPinLogo.shape}
                primaryColor={theme.primaryColor}
                secondaryColor={theme.secondaryColor}
                surfaceColor={theme.surfaceColor}
                displayFont={theme.displayFont}
                borderRadius="16px"
                compact
              />
            </div>
          )}

          {/* Verified FSSAI & Quality Credentials Strip */}
          {homeCredentials.length > 0 && (
            <div className="rounded-3xl bg-white border border-[#D7C2B9]/75 p-6 sm:p-8 flex flex-col gap-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#F9F3EB] text-[#1E6B43] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-display text-xl font-bold text-[#1D1B17]">
                      100% Pure Veg, FSSAI &amp; Quality Assured
                    </h3>
                    <p className="text-xs text-[#52443D] mt-0.5">
                      Inspect our official verified licences &amp; awards PDFs anytime.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('certifications')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F3EDE5] hover:bg-[#411902] hover:text-white text-xs font-semibold text-[#411902] transition-colors cursor-pointer"
                >
                  <Award className="w-4 h-4" />
                  <span>View All Credentials</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {homeCredentials.map((cred) => (
                  <div
                    key={cred.id}
                    className="rounded-2xl border border-[#D7C2B9]/65 bg-[#FFF8F0]/60 p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start gap-3">
                      <PdfThumbnailPreview
                        credential={cred}
                        settings={settings}
                        outlet={outlets[0]}
                        onClick={() => onViewCredential(cred)}
                        size="sm"
                        accentColor={theme.primaryColor}
                      />
                      <div className="min-w-0">
                        <span className="text-[11px] font-semibold text-[#1E6B43]">
                          {cred.category}
                        </span>
                        <p className="text-xs font-bold text-[#1D1B17] leading-snug line-clamp-2 mt-0.5">
                          {cred.title}
                        </p>
                        <p className="font-mono text-[11px] text-[#85746C] truncate mt-1">
                          {cred.registrationNo}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onViewCredential(cred)}
                      className="w-full py-2 rounded-full border border-[#D7C2B9] bg-white hover:bg-[#411902] hover:text-white text-xs font-semibold text-[#411902] transition-colors cursor-pointer"
                    >
                      Inspect Official PDF
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Official Customizable Mobile App (PWA) Download Showcase */}
          <HomeAppDownloadSection settings={settings} />

          {onOpenBrochures && (
            <div className="mt-8 rounded-3xl border border-[#D7C2B9]/80 bg-[#FFFDF9] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="flex items-start gap-4 max-w-2xl">
                <div className="w-11 h-11 rounded-2xl bg-[#FFF8F0] border border-[#D7C2B9] text-[#411902] flex items-center justify-center shrink-0">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#85746C] mb-1">
                    Digital Library
                  </p>
                  <h3 className="font-display text-xl sm:text-2xl text-[#1D1B17] leading-snug">
                    Company Brochures &amp; Catalogs
                  </h3>
                  <p className="text-sm text-[#52443D] leading-relaxed mt-1">
                    Browse our latest seasonal menus, catering guides, and curated lookbooks in
                    our full-screen magazine reader.
                  </p>
                </div>
              </div>
              <a
                href="/brochures"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenBrochures();
                }}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#411902] text-[#FFF8F0] hover:bg-[#5A2405] text-xs font-semibold tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
                <span>Explore Our Brochures</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
