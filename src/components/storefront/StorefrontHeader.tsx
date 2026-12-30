import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CakeSlice,
  CalendarHeart,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  Gift,
  Home,
  IceCreamCone,
  LayoutGrid,
  Menu,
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
import { resolveAppBranding } from '../../utils/appBranding';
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
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const navScrollRef = useRef<HTMLElement | null>(null);

  const activeNoticeCount = retiredPageNotices.filter(
    (n) => new Date(n.expiresAtIso).getTime() > nowMs
  ).length;
  // Keep references used by ResizeObserver effect stable
  void activeCustomPageSlug;
  void customMasterPages;
  void onNavigateCustomPage;
  void formatRemainingCountdown;
  void resolveCustomPages;
  const resolvedHeaderLogo = resolveSlotLogoInfo(settings.theme, 'landingHeader');
  const logoSrc = resolvedHeaderLogo.src;
  const headerLogoClass =
    resolvedHeaderLogo.shape === 'circle'
      ? 'h-8 w-8 sm:h-9 sm:w-9 rounded-full object-cover border border-[#D7C2B9]/60 bg-white shrink-0'
      : resolvedHeaderLogo.shape === 'square'
        ? 'h-8 w-8 sm:h-9 sm:w-9 rounded-md object-contain border border-[#D7C2B9]/60 bg-white p-0.5 shrink-0'
        : 'h-8 w-10 sm:h-9 sm:w-12 rounded-lg object-contain border border-[#D7C2B9]/60 bg-white p-0.5 shrink-0';
  const resolvedMobileSidebarLogo = resolveSlotLogoInfo(settings.theme, 'mobileSidebar');
  const mobileSidebarLogoClass =
    resolvedMobileSidebarLogo.shape === 'circle'
      ? 'h-9 w-9 rounded-full object-cover border border-[#D7C2B9]/70 bg-white shrink-0'
      : resolvedMobileSidebarLogo.shape === 'square'
        ? 'h-9 w-9 rounded-md object-contain border border-[#D7C2B9]/70 bg-white p-0.5 shrink-0'
        : 'h-9 w-12 rounded-lg object-contain border border-[#D7C2B9]/70 bg-white p-0.5 shrink-0';
  const displayName =
    storefrontAccount?.name?.trim().split(' ')[0] ||
    customerName?.trim().split(' ')[0] ||
    '';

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

  const syncNavScrollState = useCallback(() => {
    const el = navScrollRef.current;
    if (!el) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(maxScroll - el.scrollLeft > 4);
  }, []);

  useEffect(() => {
    syncNavScrollState();
    const el = navScrollRef.current;
    if (!el) return;

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => syncNavScrollState())
        : null;
    ro?.observe(el);
    window.addEventListener('resize', syncNavScrollState);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', syncNavScrollState);
    };
  }, [syncNavScrollState, isAdminPreview]);

  useEffect(() => {
    const el = navScrollRef.current;
    if (!el) return;
    const activeBtn = el.querySelector<HTMLElement>('[data-active-nav="true"]');
    if (activeBtn) {
      activeBtn.scrollIntoView({
        behavior: 'smooth',
        inline: 'nearest',
        block: 'nearest',
      });
    }
  }, [activeRoute, activeCustomPageSlug]);

  const slideNav = (direction: 'left' | 'right') => {
    const el = navScrollRef.current;
    if (!el) return;
    const step = Math.max(160, Math.round(el.clientWidth * 0.55));
    el.scrollBy({
      left: direction === 'left' ? -step : step,
      behavior: 'smooth',
    });
  };

  const handleNav = (route: StorefrontRoute) => {
    setMobileMenuOpen(false);
    onNavigate(route);
  };

  const headerStyles = getHeaderStyles(settings.theme);

  return (
    <>
    <header className={headerStyles.wrapperClass} style={headerStyles.inlineStyle}>
      <div className="w-full max-w-7xl mx-auto px-2.5 sm:px-5 lg:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 lg:gap-3">
        {/* Left: Brand Logo + Display Name (fluid truncation prevents clipping on small phones) */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink cursor-pointer text-left"
        >
          <img
            src={logoSrc}
            alt={settings.theme.footerBrandTitle?.trim() || 'One More Scoop'}
            referrerPolicy="no-referrer"
            className={headerLogoClass}
          />
          <span
            className="font-display text-sm sm:text-base lg:text-lg xl:text-xl font-bold tracking-tight truncate max-w-[120px] sm:max-w-[200px] lg:max-w-none"
            style={{
              color: settings.theme.primaryColor,
              fontFamily: `"${settings.theme.displayFont}", Georgia, serif`,
            }}
          >
            {settings.theme.footerBrandTitle?.trim() || 'One More Scoop'}
          </span>
        </button>

        {/* Center: Smooth Sliding Navigation Bar (handles unlimited added pages without overflow) */}
        <div className="hidden lg:flex flex-1 min-w-0 items-center gap-1 mx-1">
          {canScrollLeft && (
            <button
              type="button"
              onClick={() => slideNav('left')}
              aria-label="Slide navigation left"
              className="w-6 h-6 rounded-full border border-[#D7C2B9] bg-white/95 hover:bg-[#F9F3EB] text-[#411902] flex items-center justify-center shrink-0 shadow-2xs cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          )}

          <nav
            ref={navScrollRef}
            onScroll={syncNavScrollState}
            aria-label="Primary storefront navigation"
            className="flex-1 min-w-0 flex items-center gap-3 xl:gap-4 overflow-x-auto scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden py-1.5 px-1"
          >
            {NAV_LINKS.filter((item) => item.route !== 'catalogue-hub').map((item) => {
              const active =
                activeRoute === item.route ||
                (item.route === 'contact' && activeRoute === 'about');
              const svc = getServiceControlByRoute(services, item.route);
              return (
                <button
                  key={item.route}
                  type="button"
                  data-active-nav={active ? 'true' : undefined}
                  onClick={() => handleNav(item.route)}
                  title={
                    svc?.status === 'inactive'
                      ? `${svc.name} temporarily paused`
                      : svc?.status === 'coming-soon'
                        ? `${svc.name} coming soon`
                        : undefined
                  }
                  className={`oms-nav-link relative py-1 text-[12.5px] xl:text-[13.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                    active ? 'font-semibold' : 'text-[#52443D] hover:text-[#1D1B17]'
                  }`}
                  style={active ? { color: settings.theme.primaryColor } : undefined}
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
                      className="absolute left-0 right-0 -bottom-0.5 h-0.5 rounded-full"
                      style={{ backgroundColor: settings.theme.primaryColor }}
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {canScrollRight && (
            <button
              type="button"
              onClick={() => slideNav('right')}
              aria-label="Slide navigation right"
              className="w-6 h-6 rounded-full border border-[#D7C2B9] bg-white/95 hover:bg-[#F9F3EB] text-[#411902] flex items-center justify-center shrink-0 shadow-2xs cursor-pointer transition-colors"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Pinned Catalogue & Brochures links (always visible, never clipped by horizontal scroll) */}
          <div className="flex items-center gap-1.5 pl-1.5 ml-0.5 border-l border-[#D7C2B9]/60 shrink-0">
            <button
              type="button"
              onClick={() => handleNav('catalogue-hub')}
              title="Browse all event, wedding, decor & catering collections"
              className={`oms-nav-link relative px-2.5 xl:px-3 py-1.5 rounded-full text-[12px] xl:text-[13px] font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 border ${
                activeRoute === 'catalogue-hub' || activeRoute === 'custom-page'
                  ? 'bg-[#411902] text-[#FFF8F0] border-[#411902] shadow-xs'
                  : 'bg-[#FFF8F0] text-[#411902] border-[#D7A16B]/80 hover:bg-[#411902] hover:text-[#FFF8F0] hover:border-[#411902]'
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
            {onOpenBrochures && (
              <a
                href="/brochures"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenBrochures();
                }}
                title="Open Company Brochures & Digital Library"
                className="oms-nav-link relative px-2.5 xl:px-3 py-1.5 rounded-full text-[12px] xl:text-[13px] font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 border border-[#D7C2B9] bg-white text-[#411902] hover:bg-[#411902] hover:text-[#FFF8F0] hover:border-[#411902]"
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span>Brochures</span>
              </a>
            )}
          </div>
        </div>

        {/* Right: Theme Settings + Account + Event Plan + Cart + Mobile Hamburger */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {isAdminPreview && onBackToThemeSettings && (
            <button
              type="button"
              onClick={onBackToThemeSettings}
              className="hidden xl:inline-flex items-center px-3 py-1.5 rounded-full border border-[#D7C2B9] bg-white/90 hover:bg-[#F9F3EB] text-xs font-semibold text-[#52443D] hover:text-[#411902] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Theme Settings
            </button>
          )}

          {!isAdminPreview && (() => {
            const appBranding = resolveAppBranding(settings);
            return (
              <PWAInstallButton
                compact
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
            );
          })()}

          <button
            type="button"
            onClick={onOpenAccount}
            aria-label={displayName ? `Account: ${displayName}` : 'Open Account'}
            title={
              activeNoticeCount > 0
                ? `${activeNoticeCount} page removal notice${activeNoticeCount > 1 ? 's' : ''} active`
                : 'Open Account & Scoop Club'
            }
            className={`relative inline-flex items-center justify-center gap-1.5 h-8 sm:h-auto min-w-[32px] rounded-full border border-[#D7C2B9] bg-white hover:bg-[#F9F3EB] text-xs font-semibold text-[#1D1B17] transition-colors whitespace-nowrap shrink-0 cursor-pointer max-w-[130px] ${
              customerAvatar || storefrontAccount?.avatarUrl
                ? 'w-8 p-0 sm:w-auto sm:px-3 sm:py-1.5'
                : 'px-1.5 sm:px-3 sm:py-1.5'
            }`}
          >
            {customerAvatar || storefrontAccount?.avatarUrl ? (
              <img
                src={customerAvatar || storefrontAccount?.avatarUrl}
                alt={displayName || 'Guest'}
                referrerPolicy="no-referrer"
                className="w-full h-full sm:w-5 sm:h-5 rounded-full object-cover shrink-0"
              />
            ) : (
              <User className="w-3.5 h-3.5 text-[#52443D] shrink-0" />
            )}
            <span className="hidden sm:inline truncate">{displayName ? displayName : 'Account'}</span>
            {activeNoticeCount > 0 && (
              <span
                aria-label={`${activeNoticeCount} page removal notice`}
                className="absolute -top-1 -right-1 sm:static w-4 h-4 rounded-full bg-[#A5374F] text-white flex items-center justify-center shrink-0 ring-2 ring-white sm:-mr-1"
              >
                <Clock className="w-2.5 h-2.5" />
              </span>
            )}
          </button>

          {onOpenEventBasket && (
            <button
              type="button"
              onClick={onOpenEventBasket}
              aria-label={`Event Plan (${eventBasketCount})`}
              className={`inline-flex items-center justify-center gap-1 h-8 sm:h-auto px-2 sm:px-3 sm:py-1.5 rounded-full border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                eventBasketCount > 0
                  ? 'border-[#A5374F] bg-[#FFF2F5] text-[#A5374F] hover:bg-[#FFE5EC]'
                  : 'border-[#D7C2B9] bg-white hover:bg-[#F9F3EB] text-[#411902]'
              }`}
              title="Open Multi-Service Event Plan Basket"
            >
              <CalendarPlus className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">Event Plan</span>
              <span className="font-mono text-[11px] sm:text-xs tabular-nums">({eventBasketCount})</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenCart}
            aria-label={`Cart (${cartCount})`}
            className="inline-flex items-center justify-center gap-1 sm:gap-1.5 h-8 sm:h-auto px-2.5 sm:px-3.5 sm:py-1.5 text-xs font-semibold transition-all hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            style={getButtonInlineStyle(settings.theme, 'primary')}
          >
            <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Cart</span>
            <span className="font-mono text-[11px] sm:text-xs tabular-nums">({cartCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="lg:hidden inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-[#D7C2B9] bg-white text-[#411902] hover:bg-[#F9F3EB] shrink-0 cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-4 h-4 sm:w-5 sm:h-5" /> : <Menu className="w-4 h-4 sm:w-5 sm:h-5" />}
          </button>
        </div>
      </div>
    </header>

    {/* Full-Height Mobile / Tablet Slide-Over Drawer (prevents double scrollbars & z-index overlap) */}
    {mobileMenuOpen && (
      <div
        className="lg:hidden fixed inset-0 z-[100] flex justify-end"
        role="dialog"
        aria-modal="true"
        aria-label="Mobile navigation menu"
      >
        {/* Backdrop */}
        <div
          className="absolute inset-0 bg-black/45 backdrop-blur-xs"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />

        {/* Slide-Over Panel */}
        <div className="relative z-10 w-[min(94vw,380px)] h-full bg-[#FDF9F3] border-l border-[#E6D5C3] shadow-2xl flex flex-col">
          {/* Compact Pinned Royal Velvet Brand Bar */}
          <div className="relative overflow-hidden bg-gradient-to-br from-[#2B0E14] via-[#3D151D] to-[#230B10] text-[#FAF3E8] px-3.5 sm:px-4 pb-2.5 shrink-0 oms-safe-top">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-10 -right-10 w-36 h-36 rounded-full bg-[#D8B26E]/15 blur-2xl"
            />
            <div className="relative z-10 pt-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-10 h-10 rounded-full p-0.5 bg-gradient-to-tr from-[#B8893E] via-[#F3D79B] to-[#9E7028] shadow-md shrink-0">
                  <img
                    src={resolvedMobileSidebarLogo.src}
                    alt={settings.theme.footerBrandTitle?.trim() || 'One More Scoop'}
                    referrerPolicy="no-referrer"
                    className="w-full h-full rounded-full object-cover bg-[#230B10]"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <span
                    className="block font-serif text-[18px] sm:text-[19px] font-bold tracking-tight text-[#FFF9F0] leading-tight whitespace-nowrap"
                    style={{
                      fontFamily: `"${settings.theme.displayFont || 'Playfair Display'}", Georgia, serif`,
                    }}
                  >
                    {settings.theme.footerBrandTitle?.trim() || 'One More Scoop'}
                  </span>
                  <span
                    data-brand-eyebrow="true"
                    className="block text-[9.5px] min-[400px]:text-[10.5px] font-semibold tracking-[0.06em] min-[400px]:tracking-[0.1em] uppercase text-[#E5C687] mt-0.5 whitespace-nowrap"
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
            <div className="relative overflow-hidden bg-gradient-to-b from-[#2A0E14] to-[#230B10] px-3.5 sm:px-4 pt-1 pb-3 border-b border-[#D8B26E]/40">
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

            {/* Sleek Compact Quick-Action Tiles (56px height, zero redundant subtitles) */}
            <div
              className={`px-3 py-2 border-b border-[#E8D8C8] bg-[#FDF8F2] grid ${
                onOpenEventBasket ? 'grid-cols-3' : 'grid-cols-2'
              } gap-2`}
            >
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAccount();
                }}
                className="h-[56px] rounded-xl bg-white hover:bg-[#FAF3E8] border border-[#E6D3BE] py-1.5 px-2 shadow-xs flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer min-w-0"
              >
                <span className="w-6 h-6 rounded-full bg-[#FBECEF] text-[#9A2E46] flex items-center justify-center shrink-0">
                  <User className="w-3.5 h-3.5" />
                </span>
                <span className="text-[11px] font-bold uppercase tracking-wide text-[#2C1810] leading-none truncate max-w-full">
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
                  className="relative h-[56px] rounded-xl bg-white hover:bg-[#FAF3E8] border border-[#E6D3BE] py-1.5 px-2 shadow-xs flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer min-w-0"
                >
                  <span className="absolute top-1 right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#F4E6CC] border border-[#D8B26E]/60 text-[#5C3D12] font-mono text-[11px] font-bold flex items-center justify-center leading-none tabular-nums">
                    {eventBasketCount}
                  </span>
                  <span className="w-6 h-6 rounded-full bg-[#F7EBD5] text-[#8E6221] flex items-center justify-center shrink-0">
                    <CalendarHeart className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-[11px] font-bold uppercase tracking-wide text-[#2C1810] leading-none">
                    Plan
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenCart();
                }}
                className="relative h-[56px] rounded-xl bg-gradient-to-br from-[#3B171E] to-[#260D12] text-[#FFF9F0] border border-[#D8B26E]/60 py-1.5 px-2 shadow-sm flex flex-col items-center justify-center gap-1 hover:brightness-105 transition-all cursor-pointer min-w-0"
              >
                <span className="absolute top-1 right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-gradient-to-r from-[#F3D79B] to-[#C89B4D] text-[#260D12] font-mono text-[11px] font-bold flex items-center justify-center leading-none shadow-xs tabular-nums">
                  {cartCount}
                </span>
                <span className="w-6 h-6 rounded-full bg-[#D8B26E]/20 text-[#F3D79B] flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-3.5 h-3.5" />
                </span>
                <span className="text-[11px] font-bold uppercase tracking-wide text-[#FFF9F0] leading-none">
                  Cart
                </span>
              </button>
            </div>

            {/* Structured Menu Items + Featured Showcase Cards */}
            <nav className="px-3 py-2 space-y-0.5">
              {NAV_LINKS.filter((l) => l.route !== 'catalogue-hub').map((item) => {
                const active =
                  activeRoute === item.route ||
                  (item.route === 'contact' && activeRoute === 'about');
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
                    className={`w-full py-2 px-3 rounded-xl flex items-center justify-between gap-2.5 transition-colors cursor-pointer text-left ${
                      active
                        ? 'bg-[#3B1D14] text-white shadow-xs'
                        : 'text-[#2C1810] hover:bg-[#F5E9DC]/70'
                    }`}
                  >
                  <span className="flex items-center gap-3 min-w-0 flex-1">
                    <span
                      className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                        active
                          ? 'bg-white/15 text-[#F5D8A8]'
                          : 'bg-[#F5E9DC] text-[#5C3A2E]'
                      }`}
                    >
                      <Icon className="w-[18px] h-[18px]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`font-semibold text-[15px] leading-tight truncate ${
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
                        className={`block text-[11px] leading-snug truncate mt-0.5 ${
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

            {/* Featured Showcase Cards */}
            <div className="pt-3 mt-2 border-t border-[#E6D5C3]/70 space-y-2.5 pb-1">
              <p className="px-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#8A7265]">
                Digital Showcase
              </p>

              <button
                type="button"
                onClick={() => handleNav('catalogue-hub')}
                className={`w-full rounded-2xl p-3.5 border transition-all cursor-pointer flex items-center justify-between gap-3 text-left ${
                  activeRoute === 'catalogue-hub' || activeRoute === 'custom-page'
                    ? 'border-[#3B1D14] bg-[#3B1D14] text-white shadow-sm'
                    : 'border-[#D8B26E]/60 bg-gradient-to-r from-[#FDF6EC] to-[#F7E8D4] hover:from-[#FBF0E0] hover:to-[#F3DFC4] text-[#2C1810]'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      activeRoute === 'catalogue-hub' || activeRoute === 'custom-page'
                        ? 'bg-white/15 text-[#F5D8A8]'
                        : 'bg-[#3B1D14] text-[#F5D8A8] shadow-xs'
                    }`}
                  >
                    <LayoutGrid className="w-[18px] h-[18px]" />
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 font-semibold text-sm leading-tight truncate">
                      <span>Browse Full Catalogue</span>
                      {activeNoticeCount > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-mono text-[#A5374F] bg-[#FFF2F5] px-1.5 py-0.5 rounded-full">
                          <Clock className="w-2.5 h-2.5" />
                          {activeNoticeCount}
                        </span>
                      )}
                    </span>
                    <span
                      className={`block text-[11px] leading-snug truncate mt-0.5 ${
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
                  className="w-full rounded-2xl p-3.5 border border-[#D8B26E]/60 bg-gradient-to-r from-[#FDF6EC] to-[#F7E8D4] hover:from-[#FBF0E0] hover:to-[#F3DFC4] text-[#2C1810] transition-all cursor-pointer flex items-center justify-between gap-3 text-left"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-[#5C3A2E] text-[#FDF6EC] flex items-center justify-center shrink-0 shadow-xs">
                      <BookOpen className="w-[18px] h-[18px]" />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-semibold text-sm leading-tight truncate">
                        Brochures &amp; Catalogs
                      </span>
                      <span className="block text-[11px] leading-snug text-[#8A7265] truncate mt-0.5">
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
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleNav('about')}
                  className="text-xs font-medium text-center py-2 px-1 rounded-xl bg-white/80 hover:bg-white border border-[#E6D5C3] text-[#3B1D14] truncate cursor-pointer transition-colors"
                >
                  Our Story
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('tracking')}
                  className="text-xs font-medium text-center py-2 px-1 rounded-xl bg-white/80 hover:bg-white border border-[#E6D5C3] text-[#3B1D14] truncate cursor-pointer transition-colors"
                >
                  Track Order
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('certifications')}
                  className="text-xs font-medium text-center py-2 px-1 rounded-xl bg-white/80 hover:bg-white border border-[#E6D5C3] text-[#3B1D14] truncate cursor-pointer transition-colors"
                >
                  FSSAI &amp; Awards
                </button>
              </div>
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
