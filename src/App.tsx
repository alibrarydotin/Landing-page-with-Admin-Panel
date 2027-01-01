/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Suspense, useEffect, useRef, useState } from 'react';
import { ErrorBoundary, ModuleErrorBoundary } from './components/ErrorBoundary';
import { lazyWithRetry } from './utils/chunkLoadRecovery';
import { ScreenSuspenseFallback } from './components/ScreenSuspenseFallback';
import { AuthProvider, useAuth } from './context/AuthContext';
import { OmsProvider, useOms } from './context/OmsContext';
import { TeamChatProvider } from './context/TeamChatContext';
import { CustomPageRenderer } from './components/CustomPageRenderer';
import { StorefrontPreviewScreen } from './screens/StorefrontPreviewScreen';
import {
  PublicMaintenanceScreen,
  PublicReadOnlyBanner,
  useFirewallConfig,
} from './components/firewall/PublicFirewallBanner';
import { setQuotaCloudFlushEnabled, setRuntimeUserIsAdmin } from './utils/firebaseQuotaTracker';
import { resolveCustomPages } from './utils/customPages';
import { sendAnalyticsHeartbeat, trackPageView } from './utils/trafficTracker';
import { PWAStatusOverlays } from './components/pwa/PWAStatusOverlays';
import { resolveAppBranding, syncDynamicPwaHeadAndManifest } from './utils/appBranding';
import { FloatingGateOtpPopup } from './components/exhibition/FloatingGateOtpPopup';
import {
  PageBannerEditableFields,
  PageBannerStudioModal,
} from './components/pageBuilder/PageBannerStudioModal';
import {
  getInitialCatalogueSnapshot,
  MasterCatalogueSnapshot,
  mergeMasterPageWithCustomOverride,
  refreshMasterCatalogue,
  saveCataloguePage,
  subscribeMasterCatalogue,
  toCustomBuiltPageAdapter,
} from './services/masterCatalogueService';
import { CustomBuiltPage, MasterCataloguePageDoc } from './types/oms';
import { forceUnlockBodyScroll, getFullscreenElement } from './utils/readerFullscreen';
import {
  bumpImageCacheVersion,
  stripImageCacheBustParam,
} from './utils/smartCloudDedupe';

const LayoutShell = lazyWithRetry(() =>
  import('./components/LayoutShell').then((m) => ({ default: m.LayoutShell }))
);
const CampaignModal = lazyWithRetry(() =>
  import('./components/CampaignModal').then((m) => ({ default: m.CampaignModal }))
);
const OrderDetailDrawer = lazyWithRetry(() =>
  import('./components/OrderDetailDrawer').then((m) => ({ default: m.OrderDetailDrawer }))
);
const AdminLoginScreen = lazyWithRetry(() =>
  import('./screens/AdminLoginScreen').then((m) => ({ default: m.AdminLoginScreen }))
);
const BrochuresShowcaseScreen = lazyWithRetry(() =>
  import('./screens/BrochuresShowcaseScreen').then((m) => ({ default: m.BrochuresShowcaseScreen }))
);
const WeddingInviteScreen = lazyWithRetry(() =>
  import('./screens/WeddingInviteScreen').then((m) => ({ default: m.WeddingInviteScreen }))
);
const OverviewScreen = lazyWithRetry(() =>
  import('./screens/OverviewScreen').then((m) => ({ default: m.OverviewScreen }))
);
const OrdersKitchenScreen = lazyWithRetry(() =>
  import('./screens/OrdersKitchenScreen').then((m) => ({ default: m.OrdersKitchenScreen }))
);
const ProductsPricingScreen = lazyWithRetry(() =>
  import('./screens/ProductsPricingScreen').then((m) => ({ default: m.ProductsPricingScreen }))
);
const PosBillingScreen = lazyWithRetry(() =>
  import('./screens/PosBillingScreen').then((m) => ({ default: m.PosBillingScreen }))
);
const BulkEventsScreen = lazyWithRetry(() =>
  import('./screens/BulkEventsScreen').then((m) => ({ default: m.BulkEventsScreen }))
);
const BhojanMenuStudioScreen = lazyWithRetry(() =>
  import('./screens/BhojanMenuStudioScreen').then((m) => ({ default: m.BhojanMenuStudioScreen }))
);
const CakeStudioAdminScreen = lazyWithRetry(() =>
  import('./screens/CakeStudioAdminScreen').then((m) => ({ default: m.CakeStudioAdminScreen }))
);
const FoodExhibitionAdminScreen = lazyWithRetry(() =>
  import('./screens/FoodExhibitionAdminScreen').then((m) => ({ default: m.FoodExhibitionAdminScreen }))
);
const TopPicksReviewsScreen = lazyWithRetry(() =>
  import('./screens/TopPicksReviewsScreen').then((m) => ({ default: m.TopPicksReviewsScreen }))
);
const CustomersLoyaltyScreen = lazyWithRetry(() =>
  import('./screens/CustomersLoyaltyScreen').then((m) => ({ default: m.CustomersLoyaltyScreen }))
);
const InventoryRecipesScreen = lazyWithRetry(() =>
  import('./screens/InventoryRecipesScreen').then((m) => ({ default: m.InventoryRecipesScreen }))
);
const MarketingScreen = lazyWithRetry(() =>
  import('./screens/MarketingScreen').then((m) => ({ default: m.MarketingScreen }))
);
const ReportsAnalyticsScreen = lazyWithRetry(() =>
  import('./screens/ReportsAnalyticsScreen').then((m) => ({ default: m.ReportsAnalyticsScreen }))
);
const BranchesScreen = lazyWithRetry(() =>
  import('./screens/BranchesScreen').then((m) => ({ default: m.BranchesScreen }))
);
const PlannerChatScreen = lazyWithRetry(() =>
  import('./screens/PlannerChatScreen').then((m) => ({ default: m.PlannerChatScreen }))
);
const ApiLicenseVaultScreen = lazyWithRetry(() =>
  import('./screens/ApiLicenseVaultScreen').then((m) => ({ default: m.ApiLicenseVaultScreen }))
);
const CertificationsAwardsScreen = lazyWithRetry(() =>
  import('./screens/CertificationsAwardsScreen').then((m) => ({ default: m.CertificationsAwardsScreen }))
);
const ServicesStatusScreen = lazyWithRetry(() =>
  import('./screens/ServicesStatusScreen').then((m) => ({ default: m.ServicesStatusScreen }))
);
const PageBuilderStudioScreen = lazyWithRetry(() =>
  import('./screens/PageBuilderStudioScreen').then((m) => ({ default: m.PageBuilderStudioScreen }))
);
const SettingsRolesScreen = lazyWithRetry(() =>
  import('./screens/SettingsRolesScreen').then((m) => ({ default: m.SettingsRolesScreen }))
);
const VendorsVenuesScreen = lazyWithRetry(() =>
  import('./screens/VendorsVenuesScreen').then((m) => ({ default: m.VendorsVenuesScreen }))
);
const QuotationsPaymentsScreen = lazyWithRetry(() =>
  import('./screens/QuotationsPaymentsScreen').then((m) => ({ default: m.QuotationsPaymentsScreen }))
);
const MediaLibraryScreen = lazyWithRetry(() =>
  import('./screens/MediaLibraryScreen').then((m) => ({ default: m.MediaLibraryScreen }))
);
const BrochuresAdminScreen = lazyWithRetry(() =>
  import('./screens/BrochuresAdminScreen').then((m) => ({ default: m.BrochuresAdminScreen }))
);
const CompanyProfileStudioScreen = lazyWithRetry(() =>
  import('./screens/CompanyProfileStudioScreen').then((m) => ({
    default: m.CompanyProfileStudioScreen,
  }))
);
const AttendanceScreen = lazyWithRetry(() =>
  import('./screens/AttendanceScreen').then((m) => ({ default: m.AttendanceScreen }))
);

function AdminCustomPageView({
  selectedPageId,
  onEditInStudio,
}: {
  selectedPageId: string | null;
  onEditInStudio: (pageId: string) => void;
}) {
  const { settings, updateSettings, showToast } = useOms();
  const [masterSnap, setMasterSnap] = useState<MasterCatalogueSnapshot>(() =>
    getInitialCatalogueSnapshot({ publishedOnly: false })
  );
  const [bannerModalOpen, setBannerModalOpen] = useState(false);
  const [savingBanner, setSavingBanner] = useState(false);

  useEffect(() => {
    const unsub = subscribeMasterCatalogue({ publishedOnly: false }, setMasterSnap);
    return unsub;
  }, []);

  const legacyCustomPages = resolveCustomPages(settings);
  const rawMatchedMasterPage: MasterCataloguePageDoc | undefined =
    masterSnap.pages.find(
      (p) => p.status !== 'archived' && (p.id === selectedPageId || p.slug === selectedPageId)
    ) ??
    (!selectedPageId ? masterSnap.pages.find((p) => p.status !== 'archived') : undefined);

  const matchedMasterPage: MasterCataloguePageDoc | undefined = rawMatchedMasterPage
    ? mergeMasterPageWithCustomOverride(rawMatchedMasterPage, legacyCustomPages)
    : undefined;

  const selected: CustomBuiltPage | undefined = matchedMasterPage
    ? toCustomBuiltPageAdapter(matchedMasterPage, masterSnap.categories, masterSnap.items)
    : legacyCustomPages.find((p) => p.id === selectedPageId || p.slug === selectedPageId) ??
      legacyCustomPages[0];

  const pageCategories = matchedMasterPage
    ? masterSnap.categories.filter((c) => c.pageId === matchedMasterPage.id)
    : undefined;
  const pageSubcategories = matchedMasterPage
    ? masterSnap.subcategories.filter((s) => s.pageId === matchedMasterPage.id)
    : undefined;
  const pageItems = matchedMasterPage
    ? masterSnap.items.filter((i) => i.pageId === matchedMasterPage.id)
    : undefined;

  if (!selected) {
    return <PageBuilderStudioScreen />;
  }

  const handleSaveBanner = async (patch: Partial<PageBannerEditableFields>) => {
    setSavingBanner(true);
    try {
      const nowIso = new Date().toISOString();
      const nowMs = Date.parse(nowIso) || Date.now();
      const cleanBannerUrl =
        patch.bannerImageUrl !== undefined
          ? stripImageCacheBustParam(patch.bannerImageUrl)
          : undefined;
      const cleanAdditionalUrls = Array.isArray(patch.additionalBannerUrls)
        ? patch.additionalBannerUrls.map((u) => stripImageCacheBustParam(u)).filter(Boolean)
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

      if (matchedMasterPage) {
        const updatedMaster: MasterCataloguePageDoc = {
          ...matchedMasterPage,
          title: sanitizedPatch.title ?? matchedMasterPage.title,
          subtitle: sanitizedPatch.subtitle ?? matchedMasterPage.subtitle,
          categoryLabel: sanitizedPatch.categoryLabel ?? matchedMasterPage.categoryLabel,
          customHeaderNote: sanitizedPatch.customHeaderNote ?? matchedMasterPage.customHeaderNote,
          showBrandLogo: sanitizedPatch.showBrandLogo ?? matchedMasterPage.showBrandLogo,
          showBanner: sanitizedPatch.showBanner ?? matchedMasterPage.showBanner,
          bannerImageUrl:
            sanitizedPatch.bannerImageUrl !== undefined
              ? sanitizedPatch.bannerImageUrl
              : matchedMasterPage.bannerImageUrl,
          additionalBannerUrls:
            sanitizedPatch.additionalBannerUrls ?? matchedMasterPage.additionalBannerUrls,
          bannerHeight: sanitizedPatch.bannerHeight ?? matchedMasterPage.bannerHeight,
          bannerOverlayOpacity:
            sanitizedPatch.bannerOverlayOpacity ?? matchedMasterPage.bannerOverlayOpacity,
          primaryColor: sanitizedPatch.primaryColor ?? matchedMasterPage.primaryColor,
          bgColor: sanitizedPatch.bgColor ?? matchedMasterPage.bgColor,
          displayFont: sanitizedPatch.displayFont ?? matchedMasterPage.displayFont,
          updatedAtIso: nowIso,
        };

        // Immediately sync local view & broadcast to Master Studio, Sidebar, and live Customer view
        setMasterSnap((prev) => ({
          ...prev,
          pages: prev.pages.map((p) => (p.id === updatedMaster.id ? updatedMaster : p)),
        }));
        const res = await saveCataloguePage(updatedMaster);

        // Always keep settings.customPages in lockstep with cataloguePages using the exact same updatedAtIso
        const updatedAdapter = toCustomBuiltPageAdapter(
          updatedMaster,
          masterSnap.categories,
          masterSnap.items
        );
        const alreadyExists = legacyCustomPages.some(
          (p) => p.id === updatedMaster.id || p.slug === updatedMaster.slug
        );
        updateSettings({
          ...settings,
          customPages: alreadyExists
            ? legacyCustomPages.map((p) =>
                p.id === updatedMaster.id || p.slug === updatedMaster.slug ? updatedAdapter : p
              )
            : [...legacyCustomPages, updatedAdapter],
        });

        if (res.syncedToCloud) {
          void refreshMasterCatalogue({ publishedOnly: false, force: true }).then((fresh) => {
            setMasterSnap(fresh);
          });
          showToast(`Saved to Cloud ✓ — "${updatedMaster.title}" banner published live.`);
          setBannerModalOpen(false);
        } else if (res.requiresGoogleSignIn) {
          showToast(
            'Saved locally for preview. Open your live website in a browser tab and sign in with Google (alibrary.in@gmail.com) to publish changes to Cloud Firestore for all customers.'
          );
        } else {
          showToast(
            `⚠ Cloud save failed for "${updatedMaster.title}"${res.error ? `: ${res.error}` : ' — check Firestore rules.'}`
          );
        }
        return res;
      } else {
        const updatedCustom: CustomBuiltPage = {
          ...selected,
          ...sanitizedPatch,
          updatedAtIso: nowIso,
        };
        const nextCustomPages = legacyCustomPages.some((p) => p.id === selected.id)
          ? legacyCustomPages.map((p) => (p.id === selected.id ? updatedCustom : p))
          : [...legacyCustomPages, updatedCustom];
        updateSettings({
          ...settings,
          customPages: nextCustomPages,
        });
        showToast(`Saved to Cloud ✓ — "${updatedCustom.title}" banner updated.`);
        setBannerModalOpen(false);
        return { syncedToCloud: true };
      }
    } finally {
      setSavingBanner(false);
    }
  };

  return (
    <>
      <CustomPageRenderer
        page={selected}
        isAdminPreview
        masterPage={matchedMasterPage}
        masterCategories={pageCategories}
        masterSubcategories={pageSubcategories}
        masterItems={pageItems}
        onEditBannerClick={() => setBannerModalOpen(true)}
        onEditPageClick={() => onEditInStudio(matchedMasterPage?.id || selected.id)}
      />
      <PageBannerStudioModal
        open={bannerModalOpen}
        page={{
          title: selected.title,
          subtitle: selected.subtitle,
          categoryLabel: selected.categoryLabel,
          customHeaderNote: selected.customHeaderNote || '',
          icon: selected.icon,
          iconSizePx: selected.iconSizePx,
          showBrandLogo: selected.showBrandLogo,
          showBanner: selected.showBanner,
          bannerImageUrl: selected.bannerImageUrl,
          additionalBannerUrls: selected.additionalBannerUrls || [],
          bannerHeight: selected.bannerHeight || 'standard',
          bannerOverlayOpacity: Number.isFinite(Number(selected.bannerOverlayOpacity))
            ? Number(selected.bannerOverlayOpacity)
            : 55,
          primaryColor: selected.primaryColor,
          bgColor: selected.bgColor,
          displayFont: selected.displayFont,
          bodyFont: selected.bodyFont,
        }}
        saving={savingBanner}
        onClose={() => setBannerModalOpen(false)}
        onSave={handleSaveBanner}
        onNotify={(msg) => showToast(msg)}
      />
    </>
  );
}

function ActiveScreenRouter() {
  const { activeModule, setActiveModule, settings, selectedCustomPageId } = useOms();

  switch (activeModule) {
    case 'overview':
      return <OverviewScreen />;
    case 'orders':
      return <OrdersKitchenScreen />;
    case 'products':
      return <ProductsPricingScreen />;
    case 'pos':
      return <PosBillingScreen />;
    case 'bulk-events':
      return <BulkEventsScreen />;
    case 'bhojan-menu':
      return <BhojanMenuStudioScreen />;
    case 'cake-studio':
      return <CakeStudioAdminScreen />;
    case 'food-exhibition':
      return <FoodExhibitionAdminScreen />;
    case 'top-picks-reviews':
      return <TopPicksReviewsScreen />;
    case 'customers':
      return <CustomersLoyaltyScreen />;
    case 'inventory':
      return <InventoryRecipesScreen />;
    case 'marketing':
      return <MarketingScreen />;
    case 'reports':
      return <ReportsAnalyticsScreen />;
    case 'branches':
      return <BranchesScreen />;
    case 'planner-chat':
      return <PlannerChatScreen />;
    case 'api-vault':
      return <ApiLicenseVaultScreen />;
    case 'certifications':
      return <CertificationsAwardsScreen />;
    case 'services':
      return <ServicesStatusScreen />;
    case 'page-builder':
      return <PageBuilderStudioScreen />;
    case 'custom-page': {
      return (
        <AdminCustomPageView
          selectedPageId={selectedCustomPageId}
          onEditInStudio={(targetPageId) => {
            try {
              window.sessionStorage.setItem(
                'oms_page_builder_focus',
                JSON.stringify({ pageId: targetPageId, tab: 'theme' })
              );
            } catch {
              // ignore storage errors
            }
            setActiveModule('page-builder');
          }}
        />
      );
    }
    case 'vendors-venues':
      return <VendorsVenuesScreen />;
    case 'quotations-payments':
      return <QuotationsPaymentsScreen />;
    case 'media-library':
      return <MediaLibraryScreen />;
    case 'brochures':
      return <BrochuresAdminScreen />;
    case 'company-profile':
      return <CompanyProfileStudioScreen />;
    case 'attendance':
      return <AttendanceScreen />;
    case 'settings':
      return <SettingsRolesScreen />;
    case 'storefront-preview':
      return <StorefrontPreviewScreen />;
    default:
      return <OverviewScreen />;
  }
}

function RoleSyncGuard() {
  const { userProfile, isStoreOwner } = useAuth();
  const { activeRole, setActiveRole, rolePermissions } = useOms();
  const syncedUidRef = useRef<string | null>(null);
  const syncedRoleRef = useRef<string | null>(null);

  useEffect(() => {
    if (!userProfile) return;
    const effectiveRole =
      !isStoreOwner && userProfile.customRole && rolePermissions[userProfile.customRole]
        ? userProfile.customRole
        : userProfile.role;
    const isUserOrRoleChanged =
      syncedUidRef.current !== userProfile.uid ||
      syncedRoleRef.current !== effectiveRole;
    if (isUserOrRoleChanged) {
      syncedUidRef.current = userProfile.uid;
      syncedRoleRef.current = effectiveRole;
      if (activeRole !== effectiveRole) {
        setActiveRole(effectiveRole, { silent: true });
      }
      return;
    }
    // Non-owners are strictly locked to their verified Firebase role (or mapped custom role)
    if (!isStoreOwner && activeRole !== effectiveRole) {
      setActiveRole(effectiveRole, { silent: true });
    }
  }, [userProfile, isStoreOwner, activeRole, setActiveRole, rolePermissions]);

  return null;
}

function isAdminHash(hash: string): boolean {
  const normalized = hash.trim().toLowerCase();
  return normalized.startsWith('#/oms-console') || normalized.startsWith('#/admin');
}

function isBrochuresLocation(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.trim().toLowerCase();
  return (
    path === '/brochures' ||
    path.startsWith('/brochures/') ||
    hash === '#/brochures' ||
    hash === '#brochures' ||
    hash.startsWith('#/brochures/') ||
    hash.startsWith('#brochures/') ||
    hash.startsWith('#/brochures?') ||
    hash.startsWith('#brochures?')
  );
}

function getInviteSlugFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash.trim();
  const hashMatch = hash.match(/^#\/?invite\/([^/?#]+)/i);
  if (hashMatch && hashMatch[1]) {
    try {
      return decodeURIComponent(hashMatch[1]);
    } catch {
      return hashMatch[1];
    }
  }
  const pathMatch = window.location.pathname.match(/^\/invite\/([^/?#]+)/i);
  if (pathMatch && pathMatch[1]) {
    try {
      return decodeURIComponent(pathMatch[1]);
    } catch {
      return pathMatch[1];
    }
  }
  return null;
}

function UnifiedAppRouter() {
  const { authReady, firebaseUser, isAuthorizedAdmin } = useAuth();
  const { activeModule, settings, isCampaignModalOpen, selectedOrderId } = useOms();
  const { config: firewallConfig } = useFirewallConfig();
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() =>
    isAdminHash(window.location.hash)
  );
  const [isBrochuresRoute, setIsBrochuresRoute] = useState<boolean>(() =>
    isBrochuresLocation()
  );
  const [inviteSlug, setInviteSlug] = useState<string | null>(() =>
    getInviteSlugFromLocation()
  );

  // Sync Admin-configured PWA icon, title & dynamic Blob-URL manifest on every branding change
  useEffect(() => {
    syncDynamicPwaHeadAndManifest(resolveAppBranding(settings));
  }, [settings.appBranding]);

  useEffect(() => {
    const adminActive = Boolean(authReady && firebaseUser?.uid && isAuthorizedAdmin);
    setQuotaCloudFlushEnabled(adminActive);
    setRuntimeUserIsAdmin(adminActive);
  }, [authReady, firebaseUser?.uid, isAuthorizedAdmin]);

  // Global anti-freeze safety watchdog: ensure body/html scroll and pointer-events
  // can never stay permanently locked when no modal, drawer, or fullscreen overlay is open.
  useEffect(() => {
    const ensurePageInteractive = () => {
      if (typeof document === 'undefined') return;
      if (!isAdminRoute && inviteSlug) return;
      const hasOpenOverlay =
        Boolean(getFullscreenElement()) ||
        Boolean(document.querySelector('[role="dialog"][aria-modal="true"]'));
      if (!hasOpenOverlay) {
        if (
          document.body.style.overflow === 'hidden' ||
          document.documentElement.style.overflow === 'hidden' ||
          document.body.style.pointerEvents === 'none'
        ) {
          forceUnlockBodyScroll();
        }
      }
    };

    ensurePageInteractive();
    const timer = window.setTimeout(ensurePageInteractive, 250);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        ensurePageInteractive();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isAdminRoute, isBrochuresRoute, inviteSlug, activeModule]);

  // Zero-Firestore-cost live traffic & hosting-origin telemetry
  useEffect(() => {
    const zone: 'storefront' | 'admin' = isAdminRoute ? 'admin' : 'storefront';
    const currentPath = isAdminRoute
      ? `/admin/${activeModule || 'overview'}`
      : window.location.pathname || '/';
    const pageTitle = isAdminRoute
      ? `Admin · ${activeModule || 'overview'}`
      : document.title || 'One More Scoop';

    trackPageView({ path: currentPath, pageTitle, zone });

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        sendAnalyticsHeartbeat(zone, currentPath);
      }
    }, 90_000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [isAdminRoute, activeModule]);

  const openAdminRoute = () => {
    const nextHash = `#/admin?tab=${encodeURIComponent(activeModule || 'overview')}`;
    if (!isAdminHash(window.location.hash)) {
      window.location.hash = nextHash;
    } else if (!window.location.hash.includes('tab=')) {
      window.history.replaceState(null, '', nextHash);
    }
    setIsAdminRoute(true);
    setIsBrochuresRoute(false);
  };

  const openPublicWebsite = (sectionHash?: string) => {
    const nextUrl = sectionHash ? `/#${sectionHash}` : '/#/';
    if (
      window.location.pathname !== '/' ||
      window.location.search ||
      (sectionHash ? window.location.hash !== `#${sectionHash}` : window.location.hash !== '#/')
    ) {
      window.history.pushState(null, '', nextUrl);
    }
    setIsAdminRoute(false);
    setIsBrochuresRoute(false);
    setInviteSlug(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openBrochuresPage = () => {
    if (window.location.hash.toLowerCase() !== '#/brochures') {
      window.history.pushState(null, '', '/#/brochures');
    }
    setIsAdminRoute(false);
    setIsBrochuresRoute(true);
    setInviteSlug(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const syncRoute = () => {
      setIsAdminRoute(isAdminHash(window.location.hash));
      setIsBrochuresRoute(isBrochuresLocation());
      setInviteSlug(getInviteSlugFromLocation());
    };
    const handleStealthKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        if (isAdminHash(window.location.hash)) {
          openPublicWebsite();
        } else {
          openAdminRoute();
        }
      }
    };
    window.addEventListener('hashchange', syncRoute);
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('keydown', handleStealthKey);
    return () => {
      window.removeEventListener('hashchange', syncRoute);
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('keydown', handleStealthKey);
    };
  }, []);

  // Standalone Interactive Digital Wedding Invitation (#/invite/:slug)
  if (!isAdminRoute && inviteSlug) {
    return (
      <ModuleErrorBoundary moduleLabel="Wedding Invitation">
        <Suspense fallback={<ScreenSuspenseFallback />}>
          <WeddingInviteScreen
            slug={inviteSlug}
            onBackToSite={() => openPublicWebsite()}
          />
        </Suspense>
      </ModuleErrorBoundary>
    );
  }

  // Standalone Public Digital Brochures Library (/brochures)
  if (!isAdminRoute && isBrochuresRoute) {
    if (firewallConfig.killSwitchEnabled && !isAuthorizedAdmin) {
      return <PublicMaintenanceScreen message={firewallConfig.maintenanceMessage} />;
    }
    return (
      <>
        {firewallConfig.readOnlySafeModeEnabled && <PublicReadOnlyBanner />}
        <ModuleErrorBoundary moduleLabel="Digital Library">
          <Suspense fallback={<ScreenSuspenseFallback />}>
            <BrochuresShowcaseScreen
              onBackToWebsite={() => openPublicWebsite()}
              onNavigateSection={(route) => openPublicWebsite(route)}
            />
          </Suspense>
        </ModuleErrorBoundary>
        <FloatingGateOtpPopup />
      </>
    );
  }

  // Default Route (/): Clean Public Customer Website with ZERO visible Admin UI
  if (!isAdminRoute) {
    if (firewallConfig.killSwitchEnabled && !isAuthorizedAdmin) {
      return <PublicMaintenanceScreen message={firewallConfig.maintenanceMessage} />;
    }
    return (
      <>
        {firewallConfig.readOnlySafeModeEnabled && <PublicReadOnlyBanner />}
        <ModuleErrorBoundary moduleLabel="Storefront">
          <StorefrontPreviewScreen
            mode="public"
            onEnterAdmin={openAdminRoute}
            onOpenBrochures={openBrochuresPage}
          />
        </ModuleErrorBoundary>
        <FloatingGateOtpPopup />
      </>
    );
  }

  // Private Admin Route (#/oms-console): Strict Firebase Auth + Role Gate
  if (!authReady || !firebaseUser || !isAuthorizedAdmin) {
    return (
      <ModuleErrorBoundary moduleLabel="Admin Sign-In">
        <Suspense fallback={<ScreenSuspenseFallback />}>
          <AdminLoginScreen onBackToWebsite={openPublicWebsite} />
        </Suspense>
      </ModuleErrorBoundary>
    );
  }

  return (
    <TeamChatProvider>
      <RoleSyncGuard />
      <Suspense fallback={<ScreenSuspenseFallback />}>
        <LayoutShell onViewPublicWebsite={openPublicWebsite}>
          <ActiveScreenRouter />
        </LayoutShell>
      </Suspense>
      {isCampaignModalOpen && (
        <Suspense fallback={null}>
          <CampaignModal />
        </Suspense>
      )}
      {selectedOrderId && (
        <Suspense fallback={null}>
          <OrderDetailDrawer />
        </Suspense>
      )}
    </TeamChatProvider>
  );
}

export default function App() {
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    };
  }, []);

  return (
    <ErrorBoundary>
      {mapsQuotaExceeded && (
        <div
          style={{ paddingTop: 'calc(0.625rem + env(safe-area-inset-top, 0px) + 12px)' }}
          className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm flex items-center justify-center gap-3"
        >
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
          <button
            type="button"
            onClick={() => setMapsQuotaExceeded(false)}
            aria-label="Dismiss maps quota notice"
            className="text-amber-900/70 hover:text-amber-950 font-semibold text-xs underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}
      <AuthProvider>
        <OmsProvider>
          <UnifiedAppRouter />
        </OmsProvider>
      </AuthProvider>
      <PWAStatusOverlays />
    </ErrorBoundary>
  );
}
