/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { CampaignModal } from './components/CampaignModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LayoutShell } from './components/LayoutShell';
import { OrderDetailDrawer } from './components/OrderDetailDrawer';
import { AuthProvider, useAuth } from './context/AuthContext';
import { OmsProvider, useOms } from './context/OmsContext';
import { TeamChatProvider } from './context/TeamChatContext';
import { AdminLoginScreen } from './screens/AdminLoginScreen';
import { ApiLicenseVaultScreen } from './screens/ApiLicenseVaultScreen';
import { BranchesScreen } from './screens/BranchesScreen';
import { BhojanMenuStudioScreen } from './screens/BhojanMenuStudioScreen';
import { BulkEventsScreen } from './screens/BulkEventsScreen';
import { CakeStudioAdminScreen } from './screens/CakeStudioAdminScreen';
import { CertificationsAwardsScreen } from './screens/CertificationsAwardsScreen';
import { CustomersLoyaltyScreen } from './screens/CustomersLoyaltyScreen';
import { FoodExhibitionAdminScreen } from './screens/FoodExhibitionAdminScreen';
import { InventoryRecipesScreen } from './screens/InventoryRecipesScreen';
import { MarketingScreen } from './screens/MarketingScreen';
import { MediaLibraryScreen } from './screens/MediaLibraryScreen';
import { BrochuresAdminScreen } from './screens/BrochuresAdminScreen';
import { BrochuresShowcaseScreen } from './screens/BrochuresShowcaseScreen';
import { OrdersKitchenScreen } from './screens/OrdersKitchenScreen';
import { OverviewScreen } from './screens/OverviewScreen';
import { CustomPageRenderer } from './components/CustomPageRenderer';
import { PageBuilderStudioScreen } from './screens/PageBuilderStudioScreen';
import { PlannerChatScreen } from './screens/PlannerChatScreen';
import { PosBillingScreen } from './screens/PosBillingScreen';
import { ProductsPricingScreen } from './screens/ProductsPricingScreen';
import { ReportsAnalyticsScreen } from './screens/ReportsAnalyticsScreen';
import { ServicesStatusScreen } from './screens/ServicesStatusScreen';
import { SettingsRolesScreen } from './screens/SettingsRolesScreen';
import { StorefrontPreviewScreen } from './screens/StorefrontPreviewScreen';
import { TopPicksReviewsScreen } from './screens/TopPicksReviewsScreen';
import { QuotationsPaymentsScreen } from './screens/QuotationsPaymentsScreen';
import { VendorsVenuesScreen } from './screens/VendorsVenuesScreen';
import { AttendanceScreen } from './screens/AttendanceScreen';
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
      const customPages = resolveCustomPages(settings);
      const selected =
        customPages.find((p) => p.id === selectedCustomPageId) ?? customPages[0];
      if (!selected) {
        return <PageBuilderStudioScreen />;
      }
      return (
        <CustomPageRenderer
          page={selected}
          onEditPageClick={() => setActiveModule('page-builder')}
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

function UnifiedAppRouter() {
  const { authReady, firebaseUser, isAuthorizedAdmin } = useAuth();
  const { activeModule, settings } = useOms();
  const { config: firewallConfig } = useFirewallConfig();
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() =>
    isAdminHash(window.location.hash)
  );
  const [isBrochuresRoute, setIsBrochuresRoute] = useState<boolean>(() =>
    isBrochuresLocation()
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
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openBrochuresPage = () => {
    if (window.location.hash.toLowerCase() !== '#/brochures') {
      window.history.pushState(null, '', '/#/brochures');
    }
    setIsAdminRoute(false);
    setIsBrochuresRoute(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const syncRoute = () => {
      setIsAdminRoute(isAdminHash(window.location.hash));
      setIsBrochuresRoute(isBrochuresLocation());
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

  // Standalone Public Digital Brochures Library (/brochures)
  if (!isAdminRoute && isBrochuresRoute) {
    if (firewallConfig.killSwitchEnabled && !isAuthorizedAdmin) {
      return <PublicMaintenanceScreen message={firewallConfig.maintenanceMessage} />;
    }
    return (
      <>
        {firewallConfig.readOnlySafeModeEnabled && <PublicReadOnlyBanner />}
        <BrochuresShowcaseScreen
          onBackToWebsite={() => openPublicWebsite()}
          onNavigateSection={(route) => openPublicWebsite(route)}
        />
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
        <StorefrontPreviewScreen
          mode="public"
          onEnterAdmin={openAdminRoute}
          onOpenBrochures={openBrochuresPage}
        />
      </>
    );
  }

  // Private Admin Route (#/oms-console): Strict Firebase Auth + Role Gate
  if (!authReady || !firebaseUser || !isAuthorizedAdmin) {
    return <AdminLoginScreen onBackToWebsite={openPublicWebsite} />;
  }

  return (
    <TeamChatProvider>
      <RoleSyncGuard />
      <LayoutShell onViewPublicWebsite={openPublicWebsite}>
        <ActiveScreenRouter />
      </LayoutShell>
      <CampaignModal />
      <OrderDetailDrawer />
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
