import { useState } from 'react';
import { Menu, ShoppingBag, User, X } from 'lucide-react';
import { StorefrontCustomerAccount, StorefrontServiceConfig, StoreSettings } from '../../types/oms';
import { StorefrontRoute } from '../../types/storefront';
import { resolveSlotLogoInfo } from '../../utils/logoResolver';
import { resolveCustomPages } from '../../utils/customPages';
import { getServiceControlByRoute } from '../../utils/serviceControls';
import { getButtonInlineStyle, getHeaderStyles } from '../../utils/themeEffects';

interface StorefrontHeaderProps {
  activeRoute: StorefrontRoute;
  activeCustomPageSlug?: string | null;
  onNavigate: (route: StorefrontRoute) => void;
  onNavigateCustomPage?: (slug: string) => void;
  cartCount: number;
  onOpenCart: () => void;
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
];

export function StorefrontHeader({
  activeRoute,
  activeCustomPageSlug,
  onNavigate,
  onNavigateCustomPage,
  cartCount,
  onOpenCart,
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
  const customNavPages = resolveCustomPages(settings).filter(
    (p) => p.published && p.showInStorefrontNav
  );
  const resolvedHeaderLogo = resolveSlotLogoInfo(settings.theme, 'landingHeader');
  const logoSrc = resolvedHeaderLogo.src;
  const headerLogoClass =
    resolvedHeaderLogo.shape === 'circle'
      ? 'h-9 w-9 rounded-full object-cover border border-[#D7C2B9]/60 bg-white shrink-0'
      : resolvedHeaderLogo.shape === 'square'
        ? 'h-9 w-9 rounded-md object-contain border border-[#D7C2B9]/60 bg-white p-0.5 shrink-0'
        : 'h-9 w-12 rounded-lg object-contain border border-[#D7C2B9]/60 bg-white p-0.5 shrink-0';
  const displayName =
    storefrontAccount?.name?.trim().split(' ')[0] ||
    customerName?.trim().split(' ')[0] ||
    '';

  const handleNav = (route: StorefrontRoute) => {
    setMobileMenuOpen(false);
    onNavigate(route);
  };

  const headerStyles = getHeaderStyles(settings.theme);

  return (
    <header className={headerStyles.wrapperClass} style={headerStyles.inlineStyle}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Left: Brand Logo + Display Name */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="flex items-center gap-2.5 shrink-0 cursor-pointer text-left"
        >
          <img
            src={logoSrc}
            alt={settings.theme.footerBrandTitle?.trim() || 'One More Scoop'}
            referrerPolicy="no-referrer"
            className={headerLogoClass}
          />
          <span
            className="font-display text-lg sm:text-xl font-bold tracking-tight whitespace-nowrap shrink-0"
            style={{
              color: settings.theme.primaryColor,
              fontFamily: `"${settings.theme.displayFont}", Georgia, serif`,
            }}
          >
            {settings.theme.footerBrandTitle?.trim() || 'One More Scoop'}
          </span>
        </button>

        {/* Center: Single-Line Navigation Links */}
        <nav
          aria-label="Primary storefront navigation"
          className="hidden lg:flex items-center gap-2.5 xl:gap-3.5"
        >
          {NAV_LINKS.map((item) => {
            const active =
              activeRoute === item.route ||
              (item.route === 'contact' && activeRoute === 'about');
            const svc = getServiceControlByRoute(services, item.route);
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleNav(item.route)}
                title={
                  svc?.status === 'inactive'
                    ? `${svc.name} temporarily paused`
                    : svc?.status === 'coming-soon'
                      ? `${svc.name} coming soon`
                      : undefined
                }
                className={`oms-nav-link relative py-1 text-[12.5px] xl:text-[13.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                  active
                    ? 'font-semibold'
                    : 'text-[#52443D] hover:text-[#1D1B17]'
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
          {onNavigateCustomPage &&
            customNavPages.slice(0, 2).map((pg) => {
              const active =
                activeRoute === 'custom-page' && activeCustomPageSlug === pg.slug;
              return (
                <button
                  key={pg.id}
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onNavigateCustomPage(pg.slug);
                  }}
                  className={`oms-nav-link relative py-1 text-[12.5px] xl:text-[13.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1 ${
                    active ? 'font-semibold' : 'text-[#52443D] hover:text-[#1D1B17]'
                  }`}
                  style={active ? { color: settings.theme.primaryColor } : undefined}
                >
                  <span>{pg.buttonLabel}</span>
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

        {/* Right: Account + Cart + Mobile Hamburger */}
        <div className="flex items-center gap-2.5 shrink-0">
          {isAdminPreview && onBackToThemeSettings && (
            <button
              type="button"
              onClick={onBackToThemeSettings}
              className="hidden xl:inline-flex items-center px-3 py-1.5 rounded-full border border-[#D7C2B9] text-xs font-semibold text-[#52443D] hover:text-[#411902] whitespace-nowrap cursor-pointer"
            >
              Theme Settings
            </button>
          )}

          <button
            type="button"
            onClick={onOpenAccount}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full border border-[#D7C2B9] bg-white hover:bg-[#F9F3EB] text-xs font-semibold text-[#1D1B17] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {customerAvatar || storefrontAccount?.avatarUrl ? (
              <img
                src={customerAvatar || storefrontAccount?.avatarUrl}
                alt={displayName || 'Guest'}
                className="w-4.5 h-4.5 rounded-full object-cover"
              />
            ) : (
              <User className="w-3.5 h-3.5 text-[#52443D]" />
            )}
            <span>{displayName ? displayName : 'Account'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold transition-all hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            style={getButtonInlineStyle(settings.theme, 'primary')}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span className="font-mono tabular-nums">Cart ({cartCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-full border border-[#D7C2B9] text-[#411902] hover:bg-[#F9F3EB] cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Navigation */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-[#D7C2B9]/60 bg-white px-4 py-3 flex flex-col gap-1 shadow-md">
          {NAV_LINKS.map((item) => {
            const active = activeRoute === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleNav(item.route)}
                className={`w-full text-left px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#411902] text-white'
                    : 'text-[#1D1B17] hover:bg-[#F9F3EB]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          {onNavigateCustomPage &&
            customNavPages.map((pg) => {
              const active =
                activeRoute === 'custom-page' && activeCustomPageSlug === pg.slug;
              return (
                <button
                  key={pg.id}
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onNavigateCustomPage(pg.slug);
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer flex items-center gap-2 ${
                    active
                      ? 'bg-[#411902] text-white'
                      : 'text-[#1D1B17] hover:bg-[#F9F3EB]'
                  }`}
                >
                  {pg.showIconOnButton && (
                    <span className="material-symbols-outlined text-base">{pg.icon}</span>
                  )}
                  <span>{pg.buttonLabel}</span>
                </button>
              );
            })}
          <div className="pt-2 mt-1 border-t border-[#D7C2B9]/40 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleNav('about')}
              className="px-3 py-1.5 rounded-full bg-[#F3EDE5] text-xs font-semibold text-[#411902] cursor-pointer"
            >
              Our Story
            </button>
            <button
              type="button"
              onClick={() => handleNav('tracking')}
              className="px-3 py-1.5 rounded-full bg-[#F3EDE5] text-xs font-semibold text-[#411902] cursor-pointer"
            >
              Track Order
            </button>
            <button
              type="button"
              onClick={() => handleNav('certifications')}
              className="px-3 py-1.5 rounded-full bg-[#F3EDE5] text-xs font-semibold text-[#411902] cursor-pointer"
            >
              FSSAI &amp; Awards
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
