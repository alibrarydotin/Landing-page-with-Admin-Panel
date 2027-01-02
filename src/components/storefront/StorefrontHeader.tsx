import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Building2,
  CakeSlice,
  CalendarHeart,
  CalendarPlus,
  ChevronDown,
  ChevronRight,
  Clock,
  Gift,
  Home,
  IceCreamCone,
  LayoutGrid,
  MapPin,
  PackageCheck,
  PhoneCall,
  ShoppingBag,
  Sparkles,
  Star,
  Tag,
  Ticket,
  User,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { formatRemainingCountdown } from '../../services/recycleBinService';
import {
  MasterCataloguePageDoc,
  RetiredPageNotice,
  StorefrontCustomerAccount,
  StorefrontServiceConfig,
  StoreSettings,
} from '../../types/oms';
import { StorefrontRoute } from '../../types/storefront';
import { resolveSlotLogoInfo } from '../../utils/logoResolver';
import { acquireBodyScrollLock } from '../../utils/readerFullscreen';
import { DrawerSpotlightStrip } from './DrawerSpotlightStrip';
import { resolveCustomPages } from '../../utils/customPages';
import { getServiceControlByRoute } from '../../utils/serviceControls';
import { getButtonInlineStyle, getHeaderStyles } from '../../utils/themeEffects';
import { resolveAppBranding, resolveBrandCircleIconCandidates } from '../../utils/appBranding';
import {
  DARK_ESPRESSO_STATUS_BAR_COLOR,
  DEFAULT_LIGHT_STATUS_BAR_COLOR,
  setNativeStatusBarColor,
} from '../../utils/statusBarTheme';
import { PWAInstallButton } from '../pwa/PWAInstallButton';

interface StorefrontHeaderProps {
  activeRoute: StorefrontRoute;
  activeCustomPageSlug?: string | null;
  onNavigate: (route: StorefrontRoute) => void;
  onNavigateCustomPage?: (slug: string) => void;
  onOpenBrochures?: () => void;
  cartCount: number;
  onOpenCart: () => void;
  eventBasketCount?: number;
  onOpenEventBasket?: () => void;
  customMasterPages?: MasterCataloguePageDoc[];
  retiredPageNotices?: RetiredPageNotice[];
  nowMs?: number;
  onOpenAccount: () => void;
  customerName?: string;
  customerAvatar?: string;
  storefrontAccount?: StorefrontCustomerAccount | null;
  settings: StoreSettings;
  services?: StorefrontServiceConfig[];
  isAdminPreview?: boolean;
  onBackToThemeSettings?: () => void;
}

const DESKTOP_PRIMARY_LINKS: Array<{ route: StorefrontRoute; label: string }> = [
  { route: 'home', label: 'Home' },
  { route: 'menu', label: 'Menu' },
  { route: 'cake-studio', label: 'Cakes' },
  { route: 'contact', label: 'Contact' },
];

const DESKTOP_MORE_LINKS: Array<{
  route: StorefrontRoute;
  label: string;
  icon: typeof Sparkles;
}> = [
  { route: 'gifts-decor', label: 'Gifts & Decor', icon: Gift },
  { route: 'catering', label: 'Catering & Events', icon: UtensilsCrossed },
  { route: 'food-exhibition', label: 'Exhibition', icon: Ticket },
  { route: 'top-picks', label: 'Top Picks', icon: Sparkles },
  { route: 'offers', label: 'Offers', icon: Tag },
  { route: 'reviews', label: 'Reviews', icon: Star },
  { route: 'about', label: 'About & Careers', icon: Building2 },
];

const NAV_LINKS: Array<{ route: StorefrontRoute; label: string }> = [
  { route: 'home', label: 'Home' },
  { route: 'menu', label: 'Menu' },
  { route: 'cake-studio', label: 'Cakes' },
  { route: 'gifts-decor', label: 'Gifts & Decor' },
  { route: 'top-picks', label: 'Top Picks' },
  { route: 'catering', label: 'Catering' },
  { route: 'food-exhibition', label: 'Exhibition' },
  { route: 'events', label: 'Events' },
  { route: 'offers', label: 'Offers' },
  { route: 'reviews', label: 'Reviews' },
  { route: 'contact', label: 'Contact' },
  { route: 'catalogue-hub', label: 'Catalogue' },
];

const MOBILE_DRAWER_META: Record<
  Exclude<StorefrontRoute, 'catalogue-hub' | 'custom-page' | 'about' | 'tracking' | 'certifications'>,
  { subtitle: string; icon: typeof Sparkles }
> = {
  home: { subtitle: 'Boutique gelato & seasonal highlights', icon: Home },
  menu: { subtitle: 'Handcrafted scoops, sundaes & desserts', icon: IceCreamCone },
  'cake-studio': { subtitle: 'Bespoke celebration cakes & tiers', icon: CakeSlice },
  'gifts-decor': { subtitle: 'Luxury hampers & festive styling', icon: Gift },
  'top-picks': { subtitle: 'Signature gelatos & chef favorites', icon: Sparkles },
  catering: { subtitle: 'Royal weddings & bespoke menus', icon: UtensilsCrossed },
  'food-exhibition': { subtitle: 'Book passes & live QR entry', icon: Ticket },
  events: { subtitle: 'Live stalls & private gatherings', icon: CalendarHeart },
  offers: { subtitle: 'Exclusive deals & scoop bundles', icon: Tag },
  reviews: { subtitle: 'Verified guest stories & ratings', icon: Star },
  contact: { subtitle: 'Visit, call & quick concierge', icon: PhoneCall },
};

export function StorefrontHeader({
  activeRoute,
  activeCustomPageSlug,
  onNavigate,
  onNavigateCustomPage,
  onOpenBrochures,
  cartCount,
  onOpenCart,
  eventBasketCount = 0,
  onOpenEventBasket,
  customMasterPages = [],
  retiredPageNotices = [],
  nowMs = Date.now(),
  onOpenAccount,
  customerName,
  customerAvatar,
  storefrontAccount,
  settings,
  services = [],
  isAdminPreview = false,
  onBackToThemeSettings,
}: StorefrontHeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [drawerMounted, setDrawerMounted] = useState(false);
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  const activeNoticeCount = retiredPageNotices.filter(
    (n) => new Date(n.expiresAtIso).getTime() > nowMs
  ).length;
  // Keep optional prop references stable
  void activeCustomPageSlug;
  void customMasterPages;
  void onNavigateCustomPage;
  void formatRemainingCountdown;
  void resolveCustomPages;
  void getButtonInlineStyle;

  const desktopRedBrandLogoSrc =
    resolveBrandCircleIconCandidates(settings)[0] || '/icons/icon-512.png';

  const resolvedMobileSidebarLogo = resolveSlotLogoInfo(settings.theme, 'mobileSidebar');
  const mobileSidebarLogoClass =
    resolvedMobileSidebarLogo.shape === 'circle'
      ? 'h-9 w-9 rounded-full object-cover border border-[#D7C2B9]/70 bg-white shrink-0'
      : resolvedMobileSidebarLogo.shape === 'square'
        ? 'h-9 w-9 rounded-md object-contain border border-[#D7C2B9]/70 bg-white p-0.5 shrink-0'
        : 'h-9 w-12 rounded-lg object-contain border border-[#D7C2B9]/70 bg-white p-0.5 shrink-0';
  void mobileSidebarLogoClass;

  const displayName =
    storefrontAccount?.name?.trim().split(' ')[0] ||
    customerName?.trim().split(' ')[0] ||
    '';

  // Smooth GPU slide-in / slide-out drawer lifecycle
  useEffect(() => {
    if (mobileMenuOpen) {
      setDrawerMounted(true);
      let innerRaf = 0;
      const outerRaf = window.requestAnimationFrame(() => {
        innerRaf = window.requestAnimationFrame(() => {
          setDrawerVisible(true);
        });
      });
      return () => {
        window.cancelAnimationFrame(outerRaf);
        if (innerRaf) window.cancelAnimationFrame(innerRaf);
      };
    }
    setDrawerVisible(false);
    const timer = window.setTimeout(() => setDrawerMounted(false), 320);
    return () => window.clearTimeout(timer);
  }, [mobileMenuOpen]);

  // Sync Android theme-color & iOS status bar style dynamically
  useEffect(() => {
    if (mobileMenuOpen) {
      setNativeStatusBarColor(DARK_ESPRESSO_STATUS_BAR_COLOR, 'black-translucent');
    } else {
      setNativeStatusBarColor(DEFAULT_LIGHT_STATUS_BAR_COLOR, 'default');
    }
  }, [mobileMenuOpen]);

  useEffect(() => {
    return () => {
      setNativeStatusBarColor(DEFAULT_LIGHT_STATUS_BAR_COLOR, 'default');
    };
  }, []);

  // Subtle shadow on sticky top header when scrolled
  useEffect(() => {
    const onScroll = () => {
      setIsScrolled(window.scrollY > 8);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const releaseScrollLock = acquireBodyScrollLock();
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      releaseScrollLock();
      window.removeEventListener('keydown', handleKey);
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    if (!moreMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [moreMenuOpen]);

  const handleNav = (route: StorefrontRoute) => {
    setMobileMenuOpen(false);
    setMoreMenuOpen(false);
    onNavigate(route);
  };

  const isMoreRouteActive = DESKTOP_MORE_LINKS.some((item) => item.route === activeRoute) || activeRoute === 'events';

  const headerStyles = getHeaderStyles(settings.theme);

  return (
    <>
    <header
      className={`${headerStyles.wrapperClass} ${
        isScrolled ? 'shadow-[0_4px_20px_-6px_rgba(44,24,16,0.14)]' : 'shadow-none'
      }`}
      style={headerStyles.inlineStyle}
    >
      {/* ============================================================
          MOBILE TOP HEADER (< 768px) — COMPACT NATIVE APP BAR
          ============================================================ */}
      <div className="md:hidden w-full px-4 py-2.5 min-h-14 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="flex items-center gap-2.5 min-w-0 cursor-pointer text-left"
        >
          <img
            src={desktopRedBrandLogoSrc}
            alt={settings.theme.footerBrandTitle?.trim() || 'One More Scoop'}
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-full object-contain bg-white ring-1 ring-[#D8B26E]/60 shrink-0"
          />
          <div className="min-w-0">
            <span
              className="block font-display text-[16px] font-bold tracking-tight leading-none whitespace-nowrap"
              style={{
                color: settings.theme.primaryColor,
                fontFamily: `"${settings.theme.displayFont}", Georgia, serif`,
              }}
            >
              {settings.theme.footerBrandTitle?.trim() || 'One More Scoop'}
            </span>
            <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#7D6557] leading-none whitespace-nowrap">
              <MapPin className="w-2.5 h-2.5 text-[#A5374F] shrink-0" aria-hidden="true" />
              <span>Renukoot Flagship</span>
            </span>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {!isAdminPreview && (() => {
            const appBranding = resolveAppBranding(settings);
            return (
              <div className="hidden min-[430px]:flex">
                <PWAInstallButton
                  compact
                  mobileIconOnly
                  alwaysShow={appBranding.showHomeDownloadBanner}
                  showInstalledBadge
                  guidedScrollMode
                  onGotItNavigateHome={() => handleNav('home')}
                  appIconUrl={
                    appBranding.iosSquircleIconUrl ||
                    appBranding.appleTouchIconUrl ||
                    appBranding.appIconUrl
                  }
                  appName={appBranding.appName}
                />
              </div>
            );
          })()}

          <button
            type="button"
            onClick={onOpenAccount}
            aria-label={displayName ? `Account: ${displayName}` : 'Sign in or open account'}
            className="inline-flex items-center justify-center w-9 h-9 rounded-full shrink-0 cursor-pointer transition-colors"
          >
            {customerAvatar || storefrontAccount?.avatarUrl ? (
              <img
                src={customerAvatar || storefrontAccount?.avatarUrl}
                alt={displayName || 'Profile'}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover ring-1 ring-[#D8B26E]/70 shrink-0"
              />
            ) : displayName ? (
              <span className="w-9 h-9 rounded-full bg-[#4A1525] text-[#F3D79B] text-xs font-bold flex items-center justify-center ring-1 ring-[#D8B26E]/70 shrink-0">
                {displayName.charAt(0).toUpperCase()}
              </span>
            ) : (
              <span className="w-9 h-9 rounded-full border border-[#E2D2C4] bg-white hover:bg-[#FAF3E8] flex items-center justify-center shrink-0">
                <User className="w-[18px] h-[18px] text-[#7A1C2E]" aria-hidden="true" />
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="bg-transparent border-0 rounded-full w-9 h-9 flex items-center justify-center shrink-0 cursor-pointer hover:bg-[#F5E9DC]"
          >
            <span className="w-5 h-4 relative flex flex-col justify-between" aria-hidden="true">
              <span
                className={`block w-full h-[2px] rounded-full bg-[#2C1810] transition-all duration-300 ease-in-out origin-center ${
                  mobileMenuOpen ? 'rotate-45 translate-y-[7px]' : ''
                }`}
              />
              <span
                className={`block w-4/5 ml-auto h-[2px] rounded-full bg-[#B8893E] transition-all duration-300 ease-in-out origin-right ${
                  mobileMenuOpen ? 'opacity-0 scale-x-0' : ''
                }`}
              />
              <span
                className={`block w-full h-[2px] rounded-full bg-[#2C1810] transition-all duration-300 ease-in-out origin-center ${
                  mobileMenuOpen ? '-rotate-45 -translate-y-[7px]' : ''
                }`}
              />
            </span>
          </button>
        </div>
      </div>

      {/* ============================================================
          DESKTOP TOP NAVIGATION HEADER (hidden md:flex)
          ============================================================ */}
      <div className="hidden md:flex w-full max-w-7xl mx-auto px-5 lg:px-8 h-16 items-center justify-between gap-4 lg:gap-6">
        {/* Left: New Red Circular Brand Logo + Serif Wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="flex items-center gap-2.5 shrink-0 cursor-pointer text-left"
        >
          <img
            src={desktopRedBrandLogoSrc}
            alt={settings.theme.footerBrandTitle?.trim() || 'One More Scoop'}
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-full object-contain bg-white ring-1 ring-[#D8B26E]/60 shrink-0"
          />
          <span
            className="font-serif text-lg lg:text-xl font-bold tracking-tight text-[#2C1810] whitespace-nowrap"
            style={{
              fontFamily: `"${settings.theme.displayFont || 'Playfair Display'}", Georgia, serif`,
            }}
          >
            {settings.theme.footerBrandTitle?.trim() || 'One More Scoop'}
          </span>
        </button>

        {/* Center: 4 Clean Primary Links + More Dropdown (Zero Clipping) */}
        <nav
          aria-label="Primary storefront navigation"
          className="flex items-center gap-4 lg:gap-6 xl:gap-8 text-sm font-medium text-[#3B2318] whitespace-nowrap"
        >
          {DESKTOP_PRIMARY_LINKS.map((item) => {
            const active = activeRoute === item.route;
            const svc = getServiceControlByRoute(services, item.route);
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleNav(item.route)}
                className={`relative py-1.5 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'font-semibold text-[#4A1525]'
                    : 'text-[#3B2318] hover:text-[#4A1525]'
                }`}
              >
                <span>{item.label}</span>
                {svc?.status === 'inactive' && (
                  <span
                    aria-label="Service paused"
                    className="w-1.5 h-1.5 rounded-full bg-[#E11D48] shrink-0"
                  />
                )}
                {svc?.status === 'coming-soon' && (
                  <span
                    aria-label="Coming soon"
                    className="w-1.5 h-1.5 rounded-full bg-[#D97706] shrink-0"
                  />
                )}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 -bottom-0.5 h-[2px] rounded-full bg-[#4A1525]"
                  />
                )}
              </button>
            );
          })}

          {/* More ▾ Dropdown Menu */}
          <div
            ref={moreMenuRef}
            className="relative"
            onMouseEnter={() => setMoreMenuOpen(true)}
            onMouseLeave={() => setMoreMenuOpen(false)}
          >
            <button
              type="button"
              onClick={() => setMoreMenuOpen((v) => !v)}
              aria-expanded={moreMenuOpen}
              aria-haspopup="menu"
              className={`relative py-1.5 inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isMoreRouteActive || moreMenuOpen
                  ? 'font-semibold text-[#4A1525]'
                  : 'text-[#3B2318] hover:text-[#4A1525]'
              }`}
            >
              <span>More</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${
                  moreMenuOpen ? 'rotate-180' : ''
                }`}
              />
              {isMoreRouteActive && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 right-0 -bottom-0.5 h-[2px] rounded-full bg-[#4A1525]"
                />
              )}
            </button>

            {moreMenuOpen && (
              <div
                role="menu"
                aria-label="More pages"
                className="absolute top-full left-1/2 -translate-x-1/2 pt-2 z-50 w-60"
              >
                <div className="rounded-[12px] border border-[#E6D3BE] bg-[#FFFDF9] shadow-xl py-1.5 overflow-hidden">
                  {DESKTOP_MORE_LINKS.map((item) => {
                    const Icon = item.icon;
                    const active = activeRoute === item.route;
                    const svc = getServiceControlByRoute(services, item.route);
                    return (
                      <button
                        key={item.route}
                        type="button"
                        role="menuitem"
                        onClick={() => handleNav(item.route)}
                        className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left text-sm transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#FDF4E8] text-[#4A1525] font-semibold'
                            : 'text-[#2C1810] hover:bg-[#F7EFE4] font-medium'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon className="w-4 h-4 text-[#8E6221] shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {svc?.status === 'inactive' && (
                          <span
                            aria-label="Service paused"
                            className="w-1.5 h-1.5 rounded-full bg-[#E11D48] shrink-0"
                          />
                        )}
                        {svc?.status === 'coming-soon' && (
                          <span
                            aria-label="Coming soon"
                            className="w-1.5 h-1.5 rounded-full bg-[#D97706] shrink-0"
                          />
                        )}
                      </button>
                    );
                  })}

                  {onOpenBrochures && (
                    <>
                      <div className="my-1 border-t border-[#EFE3D5]" />
                      <a
                        href="/brochures"
                        role="menuitem"
                        onClick={(e) => {
                          e.preventDefault();
                          setMoreMenuOpen(false);
                          onOpenBrochures();
                        }}
                        className="w-full px-3.5 py-2.5 flex items-center gap-2.5 text-left text-sm font-medium text-[#2C1810] hover:bg-[#F7EFE4] transition-colors"
                      >
                        <BookOpen className="w-4 h-4 text-[#7A1C2E] shrink-0" />
                        <span className="truncate">Brochures &amp; Lookbooks</span>
                      </a>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </nav>

        {/* Right: Strictly 4 Sleek h-9 Pill Controls (No App Installed badge) */}
        <div className="flex items-center gap-2 lg:gap-2.5 shrink-0">
          {/* 1. Catalogue */}
          <button
            type="button"
            onClick={() => handleNav('catalogue-hub')}
            title="Browse & search all items"
            className={`px-3.5 h-9 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              activeRoute === 'catalogue-hub' || activeRoute === 'custom-page'
                ? 'bg-[#4A1525] text-white border-[#4A1525] shadow-xs'
                : 'bg-[#FDF8F1] text-[#4A1525] border-[#D8B26E]/80 hover:bg-[#4A1525] hover:text-white hover:border-[#4A1525]'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
            <span>Catalogue</span>
            {activeNoticeCount > 0 && (
              <span
                title={`${activeNoticeCount} page removal notice active`}
                className="w-1.5 h-1.5 rounded-full bg-[#A5374F] shrink-0"
              />
            )}
          </button>

          {/* 2. Account / Profile */}
          <button
            type="button"
            onClick={onOpenAccount}
            aria-label={displayName ? `Account: ${displayName}` : 'Open Account'}
            className="px-3 h-9 rounded-full text-xs font-semibold border border-[#E2D2C4] bg-white hover:bg-[#FAF3E8] text-[#2C1810] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors max-w-[140px]"
          >
            {customerAvatar || storefrontAccount?.avatarUrl ? (
              <img
                src={customerAvatar || storefrontAccount?.avatarUrl}
                alt={displayName || 'Guest'}
                referrerPolicy="no-referrer"
                className="w-5 h-5 rounded-full object-cover shrink-0"
              />
            ) : (
              <User className="w-3.5 h-3.5 text-[#7A1C2E] shrink-0" />
            )}
            <span className="truncate uppercase">
              {displayName ? displayName : 'Account'}
            </span>
          </button>

          {/* 3. Plan (N) */}
          {onOpenEventBasket && (
            <button
              type="button"
              onClick={onOpenEventBasket}
              aria-label={`Plan (${eventBasketCount})`}
              title="Open Multi-Service Event Plan Basket"
              className={`px-3 h-9 rounded-full text-xs font-semibold border inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                eventBasketCount > 0
                  ? 'border-[#A5374F] bg-[#FFF2F5] text-[#7A1C2E] hover:bg-[#FFE5EC]'
                  : 'border-[#E2D2C4] bg-white hover:bg-[#FAF3E8] text-[#2C1810]'
              }`}
            >
              <CalendarPlus className="w-3.5 h-3.5 shrink-0" />
              <span>Plan</span>
              <span className="font-mono text-xs tabular-nums">({eventBasketCount})</span>
            </button>
          )}

          {/* 4. Cart (N) */}
          <button
            type="button"
            onClick={onOpenCart}
            aria-label={`Cart (${cartCount})`}
            className="px-3.5 h-9 rounded-full text-xs font-semibold bg-[#4A1525] hover:bg-[#360E1A] text-white shadow-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <ShoppingBag className="w-3.5 h-3.5 shrink-0 text-[#F3D79B]" />
            <span>Cart</span>
            <span className="font-mono text-xs tabular-nums">({cartCount})</span>
          </button>
        </div>
      </div>
    </header>

    {/* Full-Height Mobile / Tablet Slide-Over Drawer (smooth GPU slide-in / slide-out) */}
    {drawerMounted && (
      <div
        className={`lg:hidden fixed inset-0 z-[100] flex justify-end ${
          drawerVisible ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
        role="dialog"
        aria-modal="true"
        aria-label="Mobile navigation menu"
      >
        {/* Smooth Fading Backdrop */}
        <div
          className={`absolute inset-0 bg-black/45 backdrop-blur-[2px] transition-opacity duration-300 ease-out ${
            drawerVisible ? 'opacity-100' : 'opacity-0'
          }`}
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />

        {/* Slide-Over Panel */}
        <div
          className={`relative z-10 w-[82%] max-w-[310px] h-full bg-[#FDF9F3] border-l border-[#E6D5C3] shadow-2xl flex flex-col transform-gpu will-change-transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            drawerVisible ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
          {/* Compact Pinned Royal Velvet Brand Bar */}
          <div className="relative overflow-hidden bg-gradient-to-br from-[#2B0E14] via-[#3D151D] to-[#230B10] text-[#FAF3E8] px-3.5 pb-2.5 shrink-0 oms-safe-top">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-10 -right-10 w-36 h-36 rounded-full bg-[#D8B26E]/15 blur-2xl"
            />
            <div className="relative z-10 pt-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <div className="w-9 h-9 rounded-full p-0.5 bg-gradient-to-tr from-[#B8893E] via-[#F3D79B] to-[#9E7028] shadow-md shrink-0">
                  <img
                    src={resolvedMobileSidebarLogo.src}
                    alt={settings.theme.footerBrandTitle?.trim() || 'One More Scoop'}
                    referrerPolicy="no-referrer"
                    className="w-full h-full rounded-full object-contain bg-[#230B10]"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <span
                    className="block font-serif text-[16.5px] font-bold tracking-tight text-[#FFF9F0] leading-tight whitespace-nowrap truncate"
                    style={{
                      fontFamily: `"${settings.theme.displayFont || 'Playfair Display'}", Georgia, serif`,
                    }}
                  >
                    {settings.theme.footerBrandTitle?.trim() || 'One More Scoop'}
                  </span>
                  <span
                    data-brand-eyebrow="true"
                    className="block text-[8.5px] font-semibold tracking-[0.04em] uppercase text-[#E5C687] mt-0.5 whitespace-nowrap truncate"
                  >
                    RENUKOOT · GELATO &amp; CELEBRATIONS
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-[#FAF3E8] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Unified Smooth-Scrolling Drawer Body (Spotlight + Quick Actions + Menu + Showcase + Footer) */}
          <div className="flex-1 overflow-y-auto overscroll-contain">
            {/* Compact Auto-Rotating Spotlight Strip inside Royal Velvet Cap */}
            <div className="relative overflow-hidden bg-gradient-to-b from-[#2A0E14] to-[#230B10] px-3.5 pt-1 pb-3 border-b border-[#D8B26E]/40">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-10 -left-8 w-28 h-28 rounded-full bg-[#A5374F]/20 blur-2xl"
              />
              <div className="relative z-10">
                <DrawerSpotlightStrip
                  banner={settings.occasionalBanner}
                  onNavigate={handleNav}
                />
              </div>
            </div>

            {/* Sleek Compact Horizontal Quick-Action Pill-Cards (42px, rounded-[12px] to avoid @theme --radius-xl: 24px capsule) */}
            <div
              className={`px-3.5 py-2.5 border-b border-[#E8D8C8] bg-[#FDF8F2] grid ${
                onOpenEventBasket ? 'grid-cols-3' : 'grid-cols-2'
              } gap-1.5`}
            >
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAccount();
                }}
                className="h-10 rounded-[12px] px-1.5 bg-white hover:bg-[#FAF3E8] border border-[#E6D3BE] text-[#2C1810] shadow-xs flex items-center justify-center gap-1 text-[11px] font-bold tracking-tight whitespace-nowrap transition-colors cursor-pointer min-w-0"
              >
                <User className="w-3.5 h-3.5 text-[#9F1239] shrink-0" />
                <span className="truncate">
                  {displayName ? displayName.toUpperCase() : 'ACCOUNT'}
                </span>
              </button>

              {onOpenEventBasket && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenEventBasket();
                  }}
                  className="h-10 rounded-[12px] px-1.5 bg-white hover:bg-[#FAF3E8] border border-[#E6D3BE] text-[#2C1810] shadow-xs flex items-center justify-center gap-1 text-[11px] font-bold tracking-tight whitespace-nowrap transition-colors cursor-pointer min-w-0"
                >
                  <CalendarHeart className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                  <span>Plan</span>
                  <span className="px-1 py-0.5 text-[9.5px] leading-none font-bold rounded-full bg-[#F5E6CE] text-[#78350F] tabular-nums shrink-0">
                    {eventBasketCount}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenCart();
                }}
                className="h-10 rounded-[12px] px-1.5 bg-gradient-to-r from-[#3B171E] to-[#260D12] border border-[#D8B26E]/60 text-[#FFF9F0] shadow-sm hover:brightness-105 flex items-center justify-center gap-1 text-[11px] font-bold tracking-tight whitespace-nowrap transition-all cursor-pointer min-w-0"
              >
                <ShoppingBag className="w-3.5 h-3.5 text-[#F3D79B] shrink-0" />
                <span>Cart</span>
                <span className="px-1 py-0.5 text-[9.5px] leading-none font-extrabold rounded-full bg-[#E5C17B] text-[#230B10] tabular-nums shrink-0">
                  {cartCount}
                </span>
              </button>
            </div>

            {/* Structured Menu Items + Featured Showcase Cards */}
            <nav className="px-3.5 py-2 space-y-0.5">
              {NAV_LINKS.filter((l) => l.route !== 'catalogue-hub').map((item) => {
                const active = activeRoute === item.route;
                const meta =
                  MOBILE_DRAWER_META[
                    item.route as keyof typeof MOBILE_DRAWER_META
                  ] || { subtitle: 'Explore more', icon: Sparkles };
                const Icon = meta.icon;
                const svc = getServiceControlByRoute(services, item.route);
                return (
                  <button
                    key={item.route}
                    type="button"
                    onClick={() => handleNav(item.route)}
                    className={`w-full py-2 px-2.5 rounded-xl flex items-center justify-between gap-2 transition-colors cursor-pointer text-left ${
                      active
                        ? 'bg-[#3B1D14] text-white shadow-xs'
                        : 'text-[#2C1810] hover:bg-[#F5E9DC]/70'
                    }`}
                  >
                  <span className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span
                      className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                        active
                          ? 'bg-white/15 text-[#F5D8A8]'
                          : 'bg-[#F5E9DC] text-[#5C3A2E]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`font-semibold text-[14px] leading-tight truncate ${
                            active ? 'text-white' : 'text-[#2C1810]'
                          }`}
                        >
                          {item.label}
                        </span>
                        {svc?.status === 'inactive' && (
                          <span
                            aria-label="Service paused"
                            className="w-1.5 h-1.5 rounded-full bg-[#E11D48] shrink-0"
                          />
                        )}
                        {svc?.status === 'coming-soon' && (
                          <span
                            aria-label="Coming soon"
                            className="w-1.5 h-1.5 rounded-full bg-[#D97706] shrink-0"
                          />
                        )}
                      </span>
                      <span
                        className={`block text-[10.5px] leading-snug truncate mt-0.5 ${
                          active ? 'text-white/75' : 'text-[#8A7265]'
                        }`}
                      >
                        {meta.subtitle}
                      </span>
                    </span>
                  </span>
                  <ChevronRight
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-[#F5D8A8]' : 'text-[#B59D8F]'
                    }`}
                  />
                </button>
              );
            })}

            {/* Company & More Full-Width Navigation Rows */}
            <div className="pt-3 mt-2 border-t border-[#E6D5C3]/70 space-y-0.5">
              <p className="px-2.5 pb-1 text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#8A7265]">
                Company &amp; More
              </p>
              {[
                {
                  route: 'about' as StorefrontRoute,
                  label: 'About & Careers',
                  subtitle: 'Our story, VIP leadership & hiring',
                  icon: Building2,
                },
                {
                  route: 'tracking' as StorefrontRoute,
                  label: 'Track Order',
                  subtitle: 'Live order status & updates',
                  icon: PackageCheck,
                },
                {
                  route: 'certifications' as StorefrontRoute,
                  label: 'FSSAI & Awards',
                  subtitle: 'Hygiene certificates & trust',
                  icon: Award,
                },
              ].map((item) => {
                const active = activeRoute === item.route;
                const Icon = item.icon;
                return (
                  <button
                    key={item.route}
                    type="button"
                    onClick={() => handleNav(item.route)}
                    className={`w-full py-2 px-2.5 rounded-xl flex items-center justify-between gap-2 transition-colors cursor-pointer text-left ${
                      active
                        ? 'bg-[#3B1D14] text-white shadow-xs'
                        : 'text-[#2C1810] hover:bg-[#F5E9DC]/70'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span
                        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                          active
                            ? 'bg-white/15 text-[#F5D8A8]'
                            : 'bg-[#F5E9DC] text-[#5C3A2E]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className={`block font-semibold text-[14px] leading-tight truncate ${
                            active ? 'text-white' : 'text-[#2C1810]'
                          }`}
                        >
                          {item.label}
                        </span>
                        <span
                          className={`block text-[10.5px] leading-snug truncate mt-0.5 ${
                            active ? 'text-white/75' : 'text-[#8A7265]'
                          }`}
                        >
                          {item.subtitle}
                        </span>
                      </span>
                    </span>
                    <ChevronRight
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-[#F5D8A8]' : 'text-[#B59D8F]'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            {/* Featured Showcase Cards */}
            <div className="pt-3 mt-2 border-t border-[#E6D5C3]/70 space-y-2 pb-1">
              <p className="px-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#8A7265]">
                Digital Showcase
              </p>

              <button
                type="button"
                onClick={() => handleNav('catalogue-hub')}
                className={`w-full rounded-2xl p-3 border transition-all cursor-pointer flex items-center justify-between gap-2.5 text-left ${
                  activeRoute === 'catalogue-hub' || activeRoute === 'custom-page'
                    ? 'border-[#3B1D14] bg-[#3B1D14] text-white shadow-sm'
                    : 'border-[#D8B26E]/60 bg-gradient-to-r from-[#FDF6EC] to-[#F7E8D4] hover:from-[#FBF0E0] hover:to-[#F3DFC4] text-[#2C1810]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      activeRoute === 'catalogue-hub' || activeRoute === 'custom-page'
                        ? 'bg-white/15 text-[#F5D8A8]'
                        : 'bg-[#3B1D14] text-[#F5D8A8] shadow-xs'
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-1 font-semibold text-[13px] leading-tight truncate">
                      <span>Browse Full Catalogue</span>
                      {activeNoticeCount > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-mono text-[#A5374F] bg-[#FFF2F5] px-1.5 py-0.5 rounded-full">
                          <Clock className="w-2.5 h-2.5" />
                          {activeNoticeCount}
                        </span>
                      )}
                    </span>
                    <span
                      className={`block text-[10.5px] leading-snug truncate mt-0.5 ${
                        activeRoute === 'catalogue-hub' || activeRoute === 'custom-page'
                          ? 'text-white/75'
                          : 'text-[#8A7265]'
                      }`}
                    >
                      Explore 100+ dishes &amp; setups
                    </span>
                  </span>
                </span>
                <ArrowRight
                  className={`w-4 h-4 shrink-0 ${
                    activeRoute === 'catalogue-hub' || activeRoute === 'custom-page'
                      ? 'text-[#F5D8A8]'
                      : 'text-[#7C5328]'
                  }`}
                />
              </button>

              {onOpenBrochures && (
                <a
                  href="/brochures"
                  onClick={(e) => {
                    e.preventDefault();
                    setMobileMenuOpen(false);
                    onOpenBrochures();
                  }}
                  className="w-full rounded-2xl p-3 border border-[#D8B26E]/60 bg-gradient-to-r from-[#FDF6EC] to-[#F7E8D4] hover:from-[#FBF0E0] hover:to-[#F3DFC4] text-[#2C1810] transition-all cursor-pointer flex items-center justify-between gap-2.5 text-left"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-[#5C3A2E] text-[#FDF6EC] flex items-center justify-center shrink-0 shadow-xs">
                      <BookOpen className="w-4 h-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-semibold text-[13px] leading-tight truncate">
                        Brochures &amp; Catalogs
                      </span>
                      <span className="block text-[10.5px] leading-snug text-[#8A7265] truncate mt-0.5">
                        3D interactive lookbooks
                      </span>
                    </span>
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0 text-[#7C5328]" />
                </a>
              )}
            </div>
          </nav>

            {/* Compact Trust & Utility Footer */}
            <div
              style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}
              className="px-3.5 pt-3 border-t border-[#E6D5C3]/80 bg-[#FFF8EE] space-y-2 mt-2"
            >
              {isAdminPreview && onBackToThemeSettings && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onBackToThemeSettings();
                  }}
                  className="w-full py-2 rounded-xl bg-[#3B1D14] text-xs font-semibold text-white cursor-pointer"
                >
                  Theme Settings
                </button>
              )}
              <p className="text-[11px] font-medium tracking-[0.12em] uppercase text-[#8A7265] text-center">
                Open Daily · Renukoot
              </p>
            </div>
          </div>
        </div>
      </div>
    )}
    </>
  );
}
