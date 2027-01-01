import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronUp, ScanFace, Search, X } from 'lucide-react';
import { ModuleErrorBoundary } from './ErrorBoundary';
import { ScreenSuspenseFallback } from './ScreenSuspenseFallback';
import { TeamChatPanel } from './TeamChatPanel';
import { PageIconDisplay } from './PageIconDisplay';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import { useTeamChat } from '../context/TeamChatContext';
import { MasterCataloguePageDoc, ModuleId } from '../types/oms';
import { resolveSlotLogoInfo } from '../utils/logoResolver';
import { resolveCustomPages } from '../utils/customPages';
import {
  getInitialCatalogueSnapshot,
  MasterCatalogueSnapshot,
  subscribeMasterCatalogue,
} from '../services/masterCatalogueService';
import { formatSecondsClock } from '../utils/mediaTools';

interface NavItem {
  id: ModuleId;
  label: string;
  icon: string;
  section?: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: 'dashboard', section: 'Operations & POS' },
  { id: 'orders', label: 'Orders & Kitchen', icon: 'receipt_long', section: 'Operations & POS' },
  { id: 'products', label: 'Products & Pricing', icon: 'icecream', section: 'Operations & POS' },
  { id: 'pos', label: 'Billing & POS', icon: 'point_of_sale', section: 'Operations & POS' },
  { id: 'inventory', label: 'Inventory & Recipes', icon: 'inventory_2', section: 'Operations & POS' },
  { id: 'page-builder', label: 'Create Page & Studio', icon: 'design_services', section: 'Catalogue & Studios' },
  { id: 'cake-studio', label: 'Cake Studio & Brands', icon: 'cake', section: 'Catalogue & Studios' },
  { id: 'food-exhibition', label: 'Food Exhibition', icon: 'local_dining', section: 'Catalogue & Studios' },
  { id: 'media-library', label: 'Media Library & Upload', icon: 'cloud_upload', section: 'Catalogue & Studios' },
  { id: 'brochures', label: 'Brochures & Library', icon: 'menu_book', section: 'Catalogue & Studios' },
  { id: 'company-profile', label: 'Company & Careers', icon: 'apartment', section: 'Catalogue & Studios' },
  { id: 'bulk-events', label: 'Catering & Events', icon: 'celebration', section: 'Events, Vendors & Billing' },
  { id: 'bhojan-menu', label: 'Bhojan Food Menu', icon: 'restaurant_menu', section: 'Events, Vendors & Billing' },
  { id: 'vendors-venues', label: 'Vendors, Venues & Assets', icon: 'domain', section: 'Events, Vendors & Billing' },
  { id: 'quotations-payments', label: 'Quotations & Payments', icon: 'request_quote', section: 'Events, Vendors & Billing' },
  { id: 'customers', label: 'Customers & Loyalty', icon: 'group', section: 'Customers & Growth' },
  { id: 'top-picks-reviews', label: 'Top Picks & Reviews', icon: 'reviews', section: 'Customers & Growth' },
  { id: 'marketing', label: 'Marketing & Birthday', icon: 'campaign', section: 'Customers & Growth' },
  { id: 'reports', label: 'Analytics, Social & SEO', icon: 'bar_chart', section: 'Customers & Growth' },
  { id: 'branches', label: 'Branches & Zones', icon: 'store', section: 'Team & Governance' },
  { id: 'planner-chat', label: 'Planner & Team Chat', icon: 'calendar_month', section: 'Team & Governance' },
  { id: 'attendance', label: 'Face Attendance', icon: 'face', section: 'Team & Governance' },
  { id: 'api-vault', label: 'Firewall & API Vault', icon: 'security', section: 'Team & Governance' },
  { id: 'certifications', label: 'Licences & Awards', icon: 'workspace_premium', section: 'Team & Governance' },
  { id: 'services', label: 'Services & Live Status', icon: 'toggle_on', section: 'Team & Governance' },
  { id: 'settings', label: 'Settings, Theme & Roles', icon: 'settings', section: 'Team & Governance' },
  { id: 'storefront-preview', label: 'Live Storefront', icon: 'web', section: 'Team & Governance' },
];

const MODULE_TITLES: Record<ModuleId, string> = {
  overview: 'Overview Dashboard',
  orders: 'Orders & Kitchen Display',
  products: 'Products & Pricing',
  pos: 'Billing & Walk-in POS',
  'bulk-events': 'Enquiries, Multi-Function Weddings, Catering & Events',
  'bhojan-menu': 'Complete Bhojan & Banquet Food Menu Studio',
  'cake-studio': 'Bespoke Cake Studio, Uploaded Designs & Luxury Brands',
  'food-exhibition': 'Food Exhibition, Partner Brands, Chefs & Organisers',
  'top-picks-reviews': 'Top Picks & Local Reviews',
  customers: 'Customers & Scoop Club',
  inventory: 'Raw Materials, Expiry & Shortlist',
  marketing: 'Marketing & Auto Birthday WhatsApp',
  reports: 'Analytics, Social Media & SEO Studio',
  branches: 'Branches & Delivery Zones',
  'planner-chat': 'Date Planner Chart & Real-Time Team Chat',
  'api-vault': 'Website Firewall, API Vault & Firebase Billing Control Center',
  certifications: 'Food Licences, Certifications & Awards (Customer PDF Showcase)',
  services: 'Services Live Status, Breakdown Notices & Coming Soon Studio',
  'page-builder': 'Create Page & Master Catalogue Studio',
  'custom-page': 'Custom Studio Page Showcase',
  'vendors-venues': 'Vendors, Venues, Halls & Equipment Conflict Directory',
  'quotations-payments': 'Event Quotations, A4 PDF Proposals & Payment Ledger',
  'media-library': 'Universal Cloud Media Library & Upload Router',
  brochures: 'Brochure & Book Access Manager (Multi-Cloud PDF Library)',
  'company-profile': 'Company Profile, Leadership & Careers Studio',
  attendance: 'Automatic PC Webcam AI Face Recognition Attendance',
  settings: 'Landing Theme, Role Controls & Config',
  'storefront-preview': 'Live Customer Storefront & Catering Portal',
};

export function LayoutShell({
  children,
  onViewPublicWebsite,
}: {
  children: React.ReactNode;
  onViewPublicWebsite?: () => void;
}) {
  const {
    activeModule,
    setActiveModule,
    selectedCustomPageId,
    openCustomPage,
    bulkEventsTab,
    setBulkEventsTab,
    giftItems,
    decorItems,
    storefrontSection,
    openStorefrontSection,
    storefrontAccount,
    activeRole,
    setActiveRole,
    allowedModulesForActiveRole,
    rolePermissions,
    outlets,
    selectedOutletId,
    setSelectedOutletId,
    isOutletLocked,
    pendingKitchenCount,
    pendingBulkCount,
    lowStockCount,
    settings,
    setIsCampaignModalOpen,
    toastMessage,
    showToast,
  } = useOms();

  const {
    userProfile,
    isStoreOwner,
    isPrimaryOwnerAccount,
    restoreStoreOwnerRole,
    signOutAdmin,
    authActionLoading,
  } = useAuth();
  const [restoringOwner, setRestoringOwner] = useState(false);
  const {
    pendingDirectivesForMe,
    quickChatOpen,
    setQuickChatOpen,
    quickChatChannel,
    setQuickChatChannel,
    acknowledgeMessage,
  } = useTeamChat();
  const [logoError, setLogoError] = useState(false);
  const [outletMenuOpen, setOutletMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileHeaderMenuOpen, setMobileHeaderMenuOpen] = useState(false);
  const [mobileHeaderMenuPos, setMobileHeaderMenuPos] = useState<{ top: number; right: number }>({
    top: 60,
    right: 12,
  });
  const [customPagesExpanded, setCustomPagesExpanded] = useState(false);
  const [customPageFilter, setCustomPageFilter] = useState('');
  const [masterCatalogue, setMasterCatalogue] = useState<MasterCatalogueSnapshot>(() =>
    getInitialCatalogueSnapshot({ publishedOnly: false })
  );
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const mobileHeaderMenuRef = useRef<HTMLDivElement | null>(null);
  const mobileHeaderMenuButtonRef = useRef<HTMLButtonElement | null>(null);
  const mobileHeaderMenuPortalRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const unsub = subscribeMasterCatalogue({ publishedOnly: false }, setMasterCatalogue);
    return unsub;
  }, []);

  const adminDisplayName = userProfile?.displayName || 'Prabhat Kumar Jaiswal';
  const adminInitials = adminDisplayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || 'OM';

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (dropdownRef.current && !dropdownRef.current.contains(target)) {
        setOutletMenuOpen(false);
      }
      const insideTrigger = mobileHeaderMenuRef.current?.contains(target);
      const insidePortal = mobileHeaderMenuPortalRef.current?.contains(target);
      if (!insideTrigger && !insidePortal) {
        setMobileHeaderMenuOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOutletMenuOpen(false);
        setMobileHeaderMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, []);

  useEffect(() => {
    if (!mobileHeaderMenuOpen) return;
    const updatePosition = () => {
      const rect = mobileHeaderMenuButtonRef.current?.getBoundingClientRect();
      if (!rect) return;
      setMobileHeaderMenuPos({
        top: Math.max(12, Math.round(rect.bottom + 8)),
        right: Math.max(12, Math.round(window.innerWidth - rect.right)),
      });
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [mobileHeaderMenuOpen]);

  const currentOutletLabel =
    selectedOutletId === 'all'
      ? `All Outlets (${outlets.length})`
      : (() => {
          const found = outlets.find((o) => o.id === selectedOutletId) ?? outlets[0];
          return `${found.code}: ${found.name}`;
        })();

  const handleSelectNav = (id: ModuleId) => {
    setActiveModule(id);
    setMobileNavOpen(false);
  };

  const visibleNavItems = NAV_ITEMS.filter((item) =>
    item.id === 'bhojan-menu'
      ? allowedModulesForActiveRole.includes('bhojan-menu') ||
        allowedModulesForActiveRole.includes('bulk-events')
      : allowedModulesForActiveRole.includes(item.id)
  );
  // Single source of truth: live Master Catalogue pages (pinned sidebar pages first, then all others)
  const sidebarAllPages = useMemo(() => {
    const liveMaster = masterCatalogue.pages
      .filter((p) => p.status !== 'archived')
      .slice()
      .sort((a, b) => {
        const aPin = a.showInAdminSidebar ? 0 : 1;
        const bPin = b.showInAdminSidebar ? 0 : 1;
        if (aPin !== bPin) return aPin - bPin;
        return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
      });

    // Include only legacy custom pages that don't yet exist in Master Catalogue
    const masterIds = new Set(liveMaster.map((p) => p.id));
    const masterSlugs = new Set(liveMaster.map((p) => p.slug));
    const legacyExtras = resolveCustomPages(settings)
      .filter((cp) => cp.published && !masterIds.has(cp.id) && !masterSlugs.has(cp.slug))
      .map(
        (cp) =>
          ({
            id: cp.id,
            slug: cp.slug,
            title: cp.title,
            buttonLabel: cp.buttonLabel || cp.title,
            buttonShape: cp.buttonShape,
            icon: cp.icon,
            iconSizePx: cp.iconSizePx,
            showIconOnButton: cp.showIconOnButton,
            showInAdminSidebar: cp.showInAdminSidebar,
            status: cp.published ? 'published' : 'draft',
            sortOrder: 9999,
          }) as MasterCataloguePageDoc
      );

    return [...liveMaster, ...legacyExtras];
  }, [masterCatalogue.pages, settings]);

  const DEFAULT_VISIBLE_STUDIO_PAGES = 7;
  const totalMasterPages = sidebarAllPages.length;
  const activeCustomPage =
    sidebarAllPages.find((p) => p.id === selectedCustomPageId || p.slug === selectedCustomPageId) ??
    sidebarAllPages[0];
  const activeCustomPageIdx = activeCustomPage
    ? sidebarAllPages.findIndex((p) => p.id === activeCustomPage.id)
    : -1;

  // Automatically reveal the expanded section if the user opens a page beyond the first 7
  useEffect(() => {
    if (
      activeModule === 'custom-page' &&
      activeCustomPageIdx >= DEFAULT_VISIBLE_STUDIO_PAGES
    ) {
      setCustomPagesExpanded(true);
    }
  }, [activeModule, activeCustomPageIdx]);

  const visibleSidebarCustomPages = useMemo(() => {
    if (!customPagesExpanded) {
      return sidebarAllPages.slice(0, DEFAULT_VISIBLE_STUDIO_PAGES);
    }
    const q = customPageFilter.trim().toLowerCase();
    if (!q) return sidebarAllPages;
    return sidebarAllPages.filter((pg) => {
      const hay = `${pg.buttonLabel || ''} ${pg.title || ''} ${pg.categoryLabel || ''} ${pg.pageCode || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [sidebarAllPages, customPagesExpanded, customPageFilter]);

  const hiddenStudioPageCount = Math.max(0, totalMasterPages - DEFAULT_VISIBLE_STUDIO_PAGES);

  const resolvedAdminLogo = resolveSlotLogoInfo(settings.theme, 'adminSidebar');
  const logoSrc = resolvedAdminLogo.src;
  const adminLogoShape = resolvedAdminLogo.shape;
  const showAdminLogo = settings.theme.adminShowLogo !== false;
  const adminBrandTitle = settings.theme.adminBrandTitle?.trim() || 'OMS Admin';
  const adminBrandSubtitle = settings.theme.adminBrandSubtitle?.trim() || 'Renukoot Flagship Sync';
  useEffect(() => {
    setLogoError(false);
  }, [logoSrc]);
  const sidebarTintStyle = settings.theme.applyToAdmin
    ? { backgroundColor: settings.theme.primaryColor }
    : undefined;

  const adminLogoBoxClass =
    adminLogoShape === 'circle'
      ? 'w-12 h-12 rounded-full bg-light-surface-container-lowest p-0 shadow-sm ring-1 ring-white/25 flex items-center justify-center shrink-0 overflow-hidden'
      : adminLogoShape === 'square'
        ? 'w-12 h-12 rounded-lg bg-light-surface-container-lowest p-1 shadow-sm flex items-center justify-center shrink-0 overflow-hidden'
        : 'w-16 h-12 rounded-md bg-light-surface-container-lowest p-1 shadow-sm flex items-center justify-center shrink-0 overflow-hidden';

  const SidebarContent = (
    <div className="flex flex-col justify-between h-full">
      <div className="flex flex-col gap-gutter-xl">
        {/* Brand Identity */}
        <div className="flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md min-w-0">
            {showAdminLogo && (
              <div className={adminLogoBoxClass}>
                {!logoError ? (
                  <img
                    src={logoSrc}
                    alt={`${adminBrandTitle} Logo`}
                    referrerPolicy="no-referrer"
                    onError={() => setLogoError(true)}
                    className={
                      adminLogoShape === 'circle'
                        ? 'w-full h-full object-contain rounded-full'
                        : 'w-full h-full object-contain'
                    }
                  />
                ) : (
                  <svg viewBox="0 0 64 48" className="w-full h-full" aria-label="One More Scoop Emblem">
                    <path d="M22 28 L32 45 L42 28 Z" fill="#D7A16B" stroke="#411902" strokeWidth="1.5" />
                    <circle cx="32" cy="21" r="10" fill="#5C2E14" />
                    <circle cx="38" cy="15" r="7" fill="#E86A82" />
                    <circle cx="26" cy="16" r="6.5" fill="#FFF8F0" stroke="#5C2E14" strokeWidth="1" />
                  </svg>
                )}
              </div>
            )}
            <div className="min-w-0">
              <span className="font-title text-title-md text-light-on-primary block truncate">
                {adminBrandTitle}
              </span>
              <span className="font-label text-label-sm text-light-on-primary-container block truncate">
                {adminBrandSubtitle}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="lg:hidden p-1.5 rounded-md text-light-on-primary-container hover:bg-light-primary-container"
            aria-label="Close navigation menu"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {/* Navigation filtered by Owner Role Permissions */}
        <nav aria-label="Admin Modules" className="flex flex-col gap-1">
          {visibleNavItems.map((item, idx) => {
            const prevSection = idx > 0 ? visibleNavItems[idx - 1].section : undefined;
            const showSectionHeader = item.section && item.section !== prevSection;
            const isBulkParent = item.id === 'bulk-events';
            const isGiftsDecorMode =
              activeModule === 'bulk-events' &&
              (bulkEventsTab === 'gifts' || bulkEventsTab === 'decor');
            const isActive = isBulkParent
              ? activeModule === 'bulk-events' && !isGiftsDecorMode
              : activeModule === item.id;
            return (
              <React.Fragment key={item.id}>
                {showSectionHeader && (
                  <div className={`${idx > 0 ? 'mt-2.5 pt-2 border-t border-light-on-primary/10' : ''} px-gutter-md pb-0.5`}>
                    <span className="font-label text-[11px] uppercase tracking-[0.14em] text-light-on-primary-container/75">
                      {item.section}
                    </span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (isBulkParent) {
                      setBulkEventsTab('inquiries');
                    }
                    handleSelectNav(item.id);
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full text-left flex items-center justify-between px-gutter-md py-gutter-sm rounded-md font-label text-label-md transition-all duration-state-change cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary-container ${
                    isActive
                      ? 'bg-light-surface-container-lowest text-light-primary shadow-sm'
                      : item.id === 'storefront-preview'
                        ? 'bg-light-secondary/25 text-light-on-primary hover:bg-light-secondary/40 mt-1'
                        : 'text-light-on-primary-container hover:bg-light-primary-container hover:translate-x-0.5'
                  }`}
                >
                  <span className="flex items-center gap-gutter-md min-w-0">
                    {item.id === 'attendance' ? (
                      <ScanFace
                        className="w-[18px] h-[18px] shrink-0"
                        strokeWidth={isActive ? 2.4 : 2}
                        aria-hidden="true"
                      />
                    ) : (
                      <span
                        className={`material-symbols-outlined text-title-md shrink-0 ${
                          isActive ? 'material-symbols-filled' : ''
                        }`}
                        aria-hidden="true"
                      >
                        {item.icon}
                      </span>
                    )}
                    <span className="truncate whitespace-nowrap">{item.label}</span>
                  </span>
                  {item.id === 'orders' && (
                    <span className="px-2 py-0.5 rounded-full bg-light-secondary text-light-on-secondary text-label-sm tabular-nums shrink-0">
                      {pendingKitchenCount}
                    </span>
                  )}
                  {item.id === 'bulk-events' && pendingBulkCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container text-label-sm tabular-nums shrink-0">
                      {pendingBulkCount}
                    </span>
                  )}
                  {item.id === 'inventory' && lowStockCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-light-error-container text-light-on-error-container text-label-sm tabular-nums shrink-0">
                      {lowStockCount}
                    </span>
                  )}
                </button>
                {isBulkParent && (
                  <button
                    type="button"
                    onClick={() => {
                      setBulkEventsTab('gifts');
                      handleSelectNav('bulk-events');
                    }}
                    aria-current={isGiftsDecorMode ? 'page' : undefined}
                    className={`w-full text-left flex items-center justify-between px-gutter-md py-gutter-sm rounded-md font-label text-label-md transition-all duration-state-change cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary-container ${
                      isGiftsDecorMode
                        ? 'bg-light-surface-container-lowest text-light-primary shadow-sm'
                        : 'text-light-on-primary-container hover:bg-light-primary-container hover:translate-x-0.5'
                    }`}
                  >
                    <span className="flex items-center gap-gutter-md min-w-0">
                      <span
                        className={`material-symbols-outlined text-title-md shrink-0 ${
                          isGiftsDecorMode ? 'material-symbols-filled' : ''
                        }`}
                        aria-hidden="true"
                      >
                        card_giftcard
                      </span>
                      <span className="truncate whitespace-nowrap">Gifts &amp; Party Decor</span>
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-light-on-primary/15 text-light-on-primary text-[11px] tabular-nums shrink-0">
                      {giftItems.length + decorItems.length}
                    </span>
                  </button>
                )}
              </React.Fragment>
            );
          })}

          {sidebarAllPages.length > 0 &&
            (allowedModulesForActiveRole.includes('custom-page') ||
              allowedModulesForActiveRole.includes('page-builder')) && (
              <div className="mt-2 pt-2.5 border-t border-light-on-primary/15 flex flex-col gap-1">
                <div className="px-gutter-md pb-1 flex items-center justify-between gap-2">
                  <span className="font-label text-[10.5px] font-semibold uppercase tracking-[0.11em] text-light-on-primary-container/85 whitespace-nowrap">
                    Custom Studio Pages
                  </span>
                  <span className="shrink-0 px-1.5 py-0.5 rounded bg-light-on-primary/12 text-[#F3D79B] font-mono text-[10px] font-semibold tabular-nums leading-none">
                    {totalMasterPages}
                  </span>
                </div>

                {customPagesExpanded && totalMasterPages > 10 && (
                  <div className="px-gutter-sm pb-1">
                    <div className="relative">
                      <Search
                        className="w-3.5 h-3.5 text-light-on-primary-container/60 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        value={customPageFilter}
                        onChange={(e) => setCustomPageFilter(e.target.value)}
                        placeholder={`Filter ${totalMasterPages} pages...`}
                        aria-label="Filter custom studio pages"
                        className="w-full pl-8 pr-7 py-1.5 rounded-md bg-black/25 border border-light-on-primary/20 text-[11.5px] text-light-on-primary placeholder:text-light-on-primary-container/55 focus:outline-none focus:border-[#D8B26E]/70 focus:ring-1 focus:ring-[#D8B26E]/40 transition-colors"
                      />
                      {customPageFilter && (
                        <button
                          type="button"
                          onClick={() => setCustomPageFilter('')}
                          aria-label="Clear page filter"
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-light-on-primary-container/65 hover:text-light-on-primary cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {visibleSidebarCustomPages.length === 0 ? (
                  <p className="px-gutter-md py-2 text-[11px] text-light-on-primary-container/65">
                    No matching studio pages.
                  </p>
                ) : (
                  visibleSidebarCustomPages.map((pg) => {
                    const active =
                      activeModule === 'custom-page' && activeCustomPage?.id === pg.id;
                    const shapeClass =
                      pg.buttonShape === 'pill'
                        ? 'rounded-full'
                        : pg.buttonShape === 'sharp'
                          ? 'rounded'
                          : 'rounded-md';
                    const isDraft = pg.status === 'draft';
                    return (
                      <button
                        key={pg.id}
                        type="button"
                        onClick={() => {
                          openCustomPage(pg.id);
                          setMobileNavOpen(false);
                        }}
                        aria-current={active ? 'page' : undefined}
                        className={`w-full text-left flex items-center justify-between gap-2 px-gutter-md py-gutter-sm ${shapeClass} font-label text-label-md transition-all duration-state-change cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary-container ${
                          active
                            ? 'bg-light-surface-container-lowest text-light-primary shadow-sm'
                            : 'text-light-on-primary-container hover:bg-light-primary-container hover:translate-x-0.5'
                        }`}
                      >
                        <span className="flex items-center gap-gutter-md min-w-0">
                          {pg.showIconOnButton !== false && (
                            <PageIconDisplay
                              icon={pg.icon}
                              sizePx={pg.iconSizePx || 18}
                              filled={active}
                            />
                          )}
                          <span className="truncate whitespace-nowrap">
                            {pg.buttonLabel || pg.title}
                          </span>
                        </span>
                        {isDraft && (
                          <span className="shrink-0 text-[9.5px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-500/20 text-[#F3D79B] font-semibold">
                            Draft
                          </span>
                        )}
                      </button>
                    );
                  })
                )}

                {hiddenStudioPageCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomPagesExpanded((prev) => {
                        const next = !prev;
                        if (!next) setCustomPageFilter('');
                        return next;
                      });
                    }}
                    aria-expanded={customPagesExpanded}
                    className="mt-1 w-full flex items-center justify-center gap-1.5 px-gutter-md py-2 rounded-md border border-[#D8B26E]/30 bg-black/15 hover:bg-black/28 hover:border-[#D8B26E]/55 text-[#F3D79B] font-label text-[11.5px] font-semibold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary-container"
                  >
                    <span>
                      {customPagesExpanded
                        ? 'Show Less'
                        : `Show All ${totalMasterPages} Pages`}
                    </span>
                    {customPagesExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                  </button>
                )}
              </div>
            )}
        </nav>
      </div>

      {/* Footer with Authenticated Admin Profile, Role Preview & Sign Out */}
      <div className="pt-gutter-md mt-gutter-lg border-t border-light-on-primary/15 flex flex-col gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm">
          {userProfile?.photoURL ? (
            <img
              src={userProfile.photoURL}
              alt={adminDisplayName}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-full object-cover border border-light-on-primary/35 shrink-0"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-light-secondary text-light-on-secondary flex items-center justify-center font-label text-label-md shrink-0">
              {adminInitials}
            </div>
          )}

          <div className="min-w-0 flex-1">
            <p className="font-label text-label-md text-light-on-primary truncate">
              {adminDisplayName}
            </p>
            <p className="font-body text-body-sm text-light-on-primary-container truncate">
              {activeRole} · {userProfile?.email ? userProfile.email.split('@')[0] : 'Renukoot'}
            </p>
          </div>
        </div>

        {isStoreOwner && (
          <div className="flex flex-col gap-1">
            <label
              htmlFor="role-preview-select"
              className="font-label text-[11px] text-light-on-primary-container/80"
            >
              Role Access Preview
            </label>
            <select
              id="role-preview-select"
              value={activeRole}
              onChange={(e) => setActiveRole(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-md bg-light-primary-container/80 text-light-on-primary border border-light-on-primary/20 font-label text-label-sm focus:outline-none"
            >
              {Object.keys(rolePermissions).map((role) => (
                <option key={role} value={role} className="text-light-on-surface bg-white">
                  {role}
                </option>
              ))}
            </select>
          </div>
        )}

        {isPrimaryOwnerAccount && !isStoreOwner && (
          <button
            type="button"
            disabled={restoringOwner}
            onClick={async () => {
              setRestoringOwner(true);
              try {
                await restoreStoreOwnerRole();
                showToast('Switched back to Store Owner role.');
              } finally {
                setRestoringOwner(false);
              }
            }}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-light-secondary text-light-on-secondary hover:opacity-95 font-label text-label-sm transition-opacity disabled:opacity-60 cursor-pointer"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              admin_panel_settings
            </span>
            <span>{restoringOwner ? 'Switching...' : 'Switch Back to Store Owner'}</span>
          </button>
        )}

        {onViewPublicWebsite && (
          <button
            type="button"
            onClick={onViewPublicWebsite}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-md bg-light-on-primary/10 hover:bg-light-on-primary/20 text-light-on-primary font-label text-label-sm transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              public
            </span>
            <span>Open Public Website</span>
          </button>
        )}

        <button
          type="button"
          disabled={authActionLoading}
          onClick={() => void signOutAdmin()}
          className="w-full mt-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-md bg-light-on-primary/10 hover:bg-light-on-primary/20 text-light-on-primary font-label text-label-sm transition-colors disabled:opacity-60 cursor-pointer"
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            logout
          </span>
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-light-surface text-light-on-surface">

      {/* Desktop Persistent Sidebar */}
      <aside
        style={{
          ...sidebarTintStyle,
          paddingTop: 'calc(1rem + env(safe-area-inset-top, 0px) + 12px)',
          paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))',
        }}
        className="hidden lg:flex w-64 shrink-0 bg-light-primary text-light-on-primary min-h-screen flex-col justify-between p-gutter-lg sticky top-0 h-screen overflow-y-auto transition-colors"
      >
        {SidebarContent}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-light-on-surface/40 backdrop-blur-[1px]"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside
            style={{
              ...sidebarTintStyle,
              paddingTop: 'calc(1rem + env(safe-area-inset-top, 0px) + 12px)',
              paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))',
            }}
            className="relative w-72 max-w-[85vw] bg-light-primary text-light-on-primary min-h-screen flex flex-col justify-between p-gutter-lg z-10 overflow-y-auto shadow-xl"
          >
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="bg-light-surface-container-lowest border-b border-light-outline-variant/60 px-3 sm:px-4 lg:px-6 oms-safe-top sticky top-0 z-30">
          <div className="py-2 sm:py-3 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 sm:flex-initial">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 sm:p-2 -ml-1 rounded-md text-light-primary hover:bg-light-surface-container-low shrink-0"
              aria-label="Open navigation menu"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                menu
              </span>
            </button>
            <h1 className="font-headline text-lg sm:text-2xl leading-snug text-light-on-surface truncate min-w-0">
              {activeModule === 'custom-page' && activeCustomPage ? (
                activeCustomPage.title
              ) : activeModule === 'attendance' ? (
                <>
                  <span className="sm:hidden">AI Face Attendance</span>
                  <span className="hidden sm:inline">{MODULE_TITLES[activeModule]}</span>
                </>
              ) : (
                MODULE_TITLES[activeModule]
              )}
            </h1>
            {isStoreOwner && activeRole !== 'Store Owner' && (
              <button
                type="button"
                onClick={() => setActiveRole('Store Owner')}
                className="shrink-0 px-2.5 py-1 rounded-full bg-info-container text-on-info-container font-label text-[11px] sm:text-label-sm whitespace-nowrap hover:opacity-90 cursor-pointer"
              >
                {activeRole} · Exit
              </button>
            )}
          </div>

          {/* Mobile (<640px) Compact Expandable Quick Actions Menu */}
          <div className="relative sm:hidden shrink-0" ref={mobileHeaderMenuRef}>
            <button
              ref={mobileHeaderMenuButtonRef}
              type="button"
              onClick={() => {
                if (!mobileHeaderMenuOpen) {
                  const rect = mobileHeaderMenuButtonRef.current?.getBoundingClientRect();
                  if (rect) {
                    setMobileHeaderMenuPos({
                      top: Math.max(12, Math.round(rect.bottom + 8)),
                      right: Math.max(12, Math.round(window.innerWidth - rect.right)),
                    });
                  }
                }
                setMobileHeaderMenuOpen((v) => !v);
              }}
              aria-expanded={mobileHeaderMenuOpen}
              aria-haspopup="menu"
              aria-label="Open quick actions menu"
              className="relative inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-container-low border border-light-outline-variant/60 text-light-primary hover:bg-light-surface-container transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                more_vert
              </span>
              {pendingDirectivesForMe.length > 0 && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-light-secondary ring-2 ring-light-surface-container-lowest" />
              )}
            </button>

            {mobileHeaderMenuOpen &&
              typeof document !== 'undefined' &&
              createPortal(
                <>
                  {/* Transparent click-catcher so tapping outside never leaks through to the storefront header */}
                  <div
                    aria-hidden="true"
                    className="fixed inset-0 z-[9998] bg-transparent"
                    onClick={() => setMobileHeaderMenuOpen(false)}
                  />
                  <div
                    ref={mobileHeaderMenuPortalRef}
                    role="menu"
                    style={{
                      top: `${mobileHeaderMenuPos.top}px`,
                      right: `${mobileHeaderMenuPos.right}px`,
                    }}
                    className="fixed z-[9999] min-w-[215px] max-w-[calc(100vw-24px)] rounded-2xl bg-white border border-[#E6DCD2] shadow-2xl py-1.5 opacity-100"
                  >
                    {allowedModulesForActiveRole.includes('storefront-preview') && (
                      <>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMobileHeaderMenuOpen(false);
                            openStorefrontSection('home');
                          }}
                          className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-semibold text-[#2C1810] hover:bg-[#FAF3E8] cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                            web
                          </span>
                          <span>Landing Page</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMobileHeaderMenuOpen(false);
                            openStorefrontSection('account');
                          }}
                          className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-semibold text-[#2C1810] hover:bg-[#FAF3E8] cursor-pointer"
                        >
                          {storefrontAccount?.avatarUrl ? (
                            <img
                              src={storefrontAccount.avatarUrl}
                              alt={storefrontAccount.name}
                              className="w-5 h-5 rounded-full object-cover shrink-0"
                            />
                          ) : (
                            <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                              account_circle
                            </span>
                          )}
                          <span className="truncate">
                            {storefrontAccount
                              ? `${storefrontAccount.name.split(' ')[0]}'s Profile`
                              : 'User Profile'}
                          </span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMobileHeaderMenuOpen(false);
                        setQuickChatChannel(
                          pendingDirectivesForMe.length > 0 ? 'owner-directives' : 'all-team'
                        );
                        setQuickChatOpen(true);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-semibold text-[#2C1810] hover:bg-[#FAF3E8] cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                          {pendingDirectivesForMe.length > 0 ? 'notifications_active' : 'forum'}
                        </span>
                        <span>Team Chat</span>
                      </span>
                      {pendingDirectivesForMe.length > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-light-secondary text-white font-mono text-[11px] font-bold">
                          {pendingDirectivesForMe.length}
                        </span>
                      )}
                    </button>
                    <div className="my-1 border-t border-[#EFE3D5]" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMobileHeaderMenuOpen(false);
                        setIsCampaignModalOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-bold text-light-primary hover:bg-[#FAF3E8] cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        campaign
                      </span>
                      <span>+ New Campaign</span>
                    </button>
                    {activeModule === 'attendance' && (
                      <>
                        <div className="my-1 border-t border-[#EFE3D5]" />
                        <div className="px-3.5 py-2 flex items-center gap-2 text-[11px] text-[#574238]">
                          <span className="material-symbols-outlined text-[16px] text-light-primary shrink-0" aria-hidden="true">
                            {isOutletLocked ? 'lock' : 'storefront'}
                          </span>
                          <span className="truncate font-medium">{currentOutletLabel}</span>
                        </div>
                      </>
                    )}
                  </div>
                </>,
                document.body
              )}
          </div>

          <div className={`${activeModule === 'attendance' ? 'hidden sm:flex' : 'flex'} flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-1.5 sm:gap-2.5 w-full xl:w-auto min-w-0`}>
            {/* Interactive Outlet Selector (Branch-Locked for Non-Owner Staff) */}
            {isOutletLocked ? (
              <div
                title="Your staff account is locked to this assigned outlet by the Store Owner"
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-low border border-light-primary/35 font-label text-label-md text-light-on-surface max-w-full min-w-0"
              >
                <span
                  className="material-symbols-outlined text-body-md text-light-primary shrink-0"
                  aria-hidden="true"
                >
                  lock
                </span>
                <span className="truncate max-w-[150px] sm:max-w-none">{currentOutletLabel}</span>
                <span className="ml-1 px-1.5 py-0.5 rounded bg-light-primary/10 text-light-primary text-[11px] font-semibold uppercase tracking-wide shrink-0">
                  Locked
                </span>
              </div>
            ) : (
              <div className="relative max-w-full" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => setOutletMenuOpen((v) => !v)}
                  aria-expanded={outletMenuOpen}
                  aria-haspopup="listbox"
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-low border border-light-outline-variant/60 font-label text-label-md text-light-on-surface hover:bg-light-surface-container transition-colors duration-state-change max-w-full min-w-0 cursor-pointer"
                >
                  <span
                    className="material-symbols-outlined text-body-md text-light-primary shrink-0"
                    aria-hidden="true"
                  >
                    storefront
                  </span>
                  <span className="truncate max-w-[160px] sm:max-w-none">{currentOutletLabel}</span>
                  <span
                    className="material-symbols-outlined text-body-md text-light-on-surface-variant shrink-0"
                    aria-hidden="true"
                  >
                    expand_more
                  </span>
                </button>

                {outletMenuOpen && (
                  <div
                    role="listbox"
                    aria-label="Select Outlet"
                    className="absolute right-0 mt-2 w-72 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-lg py-1 z-40"
                  >
                    {outlets.map((outlet) => {
                      const selected = selectedOutletId === outlet.id;
                      return (
                        <button
                          key={outlet.id}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onClick={() => {
                            setSelectedOutletId(outlet.id);
                            setOutletMenuOpen(false);
                          }}
                          className={`w-full text-left px-gutter-lg py-gutter-sm flex items-center justify-between gap-2 hover:bg-light-surface-container-low transition-colors cursor-pointer ${
                            selected
                              ? 'bg-light-surface-container-low text-light-primary font-semibold'
                              : ''
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-label text-label-md text-light-on-surface truncate">
                              {outlet.code}: {outlet.name}
                            </p>
                            <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                              Mgr: {outlet.manager}
                            </p>
                          </div>
                          {selected && (
                            <span
                              className="material-symbols-outlined text-title-md text-light-primary shrink-0"
                              aria-hidden="true"
                            >
                              check
                            </span>
                          )}
                        </button>
                      );
                    })}
                    <div className="my-1 border-t border-light-outline-variant/40" />
                    <button
                      type="button"
                      role="option"
                      aria-selected={selectedOutletId === 'all'}
                      onClick={() => {
                        setSelectedOutletId('all');
                        setOutletMenuOpen(false);
                      }}
                      className={`w-full text-left px-gutter-lg py-gutter-sm flex items-center justify-between hover:bg-light-surface-container-low transition-colors cursor-pointer ${
                        selectedOutletId === 'all'
                          ? 'bg-light-surface-container-low text-light-primary font-semibold'
                          : ''
                      }`}
                    >
                      <span className="font-label text-label-md text-light-on-surface">
                        All Outlets ({outlets.length} Combined)
                      </span>
                      {selectedOutletId === 'all' && (
                        <span
                          className="material-symbols-outlined text-title-md text-light-primary"
                          aria-hidden="true"
                        >
                          check
                        </span>
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Desktop/Tablet Action Strip (collapsed into mobile menu on <640px) */}
            <div className="hidden sm:flex sm:overflow-visible sm:flex-wrap items-center gap-2 w-auto">
              {/* Quick Access: Live Landing Page & User Account Profile */}
              {allowedModulesForActiveRole.includes('storefront-preview') && (
                <>
                  <button
                    type="button"
                    onClick={() => openStorefrontSection('home')}
                    className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-gutter-xs rounded-full border font-label text-xs sm:text-label-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeModule === 'storefront-preview' && storefrontSection !== 'account'
                        ? 'bg-light-secondary text-light-on-secondary border-light-secondary shadow-sm'
                        : 'bg-light-surface-container-low border-light-outline-variant/60 text-light-on-surface hover:bg-light-surface-container'
                    }`}
                  >
                    <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                      web
                    </span>
                    <span>Landing Page</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openStorefrontSection('account')}
                    className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-gutter-xs rounded-full border font-label text-xs sm:text-label-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeModule === 'storefront-preview' && storefrontSection === 'account'
                        ? 'bg-light-primary text-light-on-primary border-light-primary shadow-sm'
                        : 'bg-light-surface-container-low border-light-outline-variant/60 text-light-on-surface hover:bg-light-surface-container'
                    }`}
                  >
                    {storefrontAccount?.avatarUrl ? (
                      <img
                        src={storefrontAccount.avatarUrl}
                        alt={storefrontAccount.name}
                        className="w-5 h-5 rounded-full object-cover border border-white/60 shrink-0"
                      />
                    ) : (
                      <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                        account_circle
                      </span>
                    )}
                    <span>
                      {storefrontAccount
                        ? `${storefrontAccount.name.split(' ')[0]}'s Profile`
                        : 'User Profile'}
                    </span>
                  </button>
                </>
              )}

              {/* Global Team Chat, Voice Mail & Instructions Quick Button (Active on ALL Pages) */}
              <button
                type="button"
                onClick={() => {
                  setQuickChatChannel(
                    pendingDirectivesForMe.length > 0 ? 'owner-directives' : 'all-team'
                  );
                  setQuickChatOpen(true);
                }}
                className={`relative inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-gutter-xs rounded-full border font-label text-xs sm:text-label-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  pendingDirectivesForMe.length > 0
                    ? 'bg-light-secondary text-light-on-secondary border-light-secondary shadow-sm'
                    : 'bg-light-surface-container-low border-light-outline-variant/60 text-light-on-surface hover:bg-light-surface-container'
                }`}
              >
                <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                  {pendingDirectivesForMe.length > 0 ? 'notifications_active' : 'forum'}
                </span>
                <span>Team Chat</span>
                {pendingDirectivesForMe.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-white text-light-secondary font-mono text-[11px] font-bold tabular-nums">
                    {pendingDirectivesForMe.length}
                  </span>
                )}
              </button>

              {/* Primary CTA */}
              <button
                type="button"
                onClick={() => setIsCampaignModalOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 sm:gap-gutter-sm px-3 sm:px-gutter-lg py-1.5 sm:py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-xs sm:text-label-md shadow-sm hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  campaign
                </span>
                <span>New Campaign</span>
              </button>
            </div>
          </div>
          </div>
        </header>

        {/* Global Pinned Owner Instruction Banner (Shows on EVERY Page until Acknowledged) */}
        {pendingDirectivesForMe.length > 0 && (
          <div className="mx-gutter-lg lg:mx-gutter-xl mt-gutter-md rounded-xl bg-[#FFF5F7] border border-light-secondary/45 px-gutter-lg py-gutter-md flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0 flex-1">
              <div className="w-9 h-9 rounded-lg bg-light-secondary text-light-on-secondary flex items-center justify-center shrink-0 mt-0.5">
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  campaign
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-label text-label-sm uppercase tracking-wider text-light-secondary">
                    Important Owner Instruction ({pendingDirectivesForMe.length} Active)
                  </span>
                  <span className="font-mono text-[11px] text-light-on-surface-variant">
                    From {pendingDirectivesForMe[0].senderName} ·{' '}
                    {pendingDirectivesForMe[0].createdAtLabel}
                  </span>
                </div>
                <p className="font-body text-body-md text-light-on-surface font-medium mt-0.5">
                  {pendingDirectivesForMe[0].text}
                </p>
                {pendingDirectivesForMe[0].audioData && (
                  <div className="mt-2 flex items-center gap-2 max-w-md">
                    <audio
                      controls
                      src={pendingDirectivesForMe[0].audioData}
                      className="h-8 flex-1"
                    />
                    {typeof pendingDirectivesForMe[0].audioDurationSec === 'number' && (
                      <span className="font-mono text-[11px] text-light-secondary">
                        {formatSecondsClock(pendingDirectivesForMe[0].audioDurationSec)}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setQuickChatChannel('owner-directives');
                  setQuickChatOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-light-secondary/50 bg-white text-light-secondary font-label text-label-sm hover:bg-light-secondary-container/30 cursor-pointer"
              >
                <span className="material-symbols-outlined text-base">mic</span>
                <span>Reply / Voice Note</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void acknowledgeMessage(pendingDirectivesForMe[0]);
                  showToast('Instruction marked as acknowledged');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-light-secondary text-light-on-secondary font-label text-label-sm hover:opacity-90 cursor-pointer"
              >
                <span className="material-symbols-outlined text-base">done_all</span>
                <span>Acknowledge</span>
              </button>
            </div>
          </div>
        )}

        {/* Main Screen Viewport */}
        <main
          style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}
          className="flex-1 min-w-0 overflow-x-clip p-3 sm:p-4 lg:p-6 flex flex-col gap-gutter-xl"
        >
          <ModuleErrorBoundary
            key={activeModule}
            moduleLabel={
              activeModule === 'custom-page' && activeCustomPage
                ? activeCustomPage.title
                : MODULE_TITLES[activeModule]
            }
          >
            <Suspense fallback={<ScreenSuspenseFallback compact />}>
              {children}
            </Suspense>
          </ModuleErrorBoundary>
        </main>
      </div>

      {/* Global Slide-Over Quick Team Chat & Voice Mail Drawer */}
      {quickChatOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={() => setQuickChatOpen(false)}
          />
          <div className="relative z-10 w-full max-w-md h-full p-2 sm:p-3 flex flex-col">
            <TeamChatPanel
              initialChannel={quickChatChannel}
              heightClass="h-full"
              onClose={() => setQuickChatOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Live Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-gutter-sm px-gutter-lg py-gutter-md rounded-lg bg-light-inverse-surface text-light-inverse-on-surface shadow-lg font-label text-label-md"
        >
          <span
            className="material-symbols-outlined text-title-md text-light-inverse-primary"
            aria-hidden="true"
          >
            check_circle
          </span>
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
