import { Calendar, Lock, Phone, ShieldCheck, Timer, Volume2 } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildOverlayGradient,
  CinematicHeroCarousel,
  HERO_OVERLAY_PRESETS,
  SlowMoVideoPlayer,
} from '../components/CinematicHeroCarousel';
import { ImageUrlInputBar } from '../components/common/ImageUrlInputBar';
import { CentralMediaUploadDrawer } from '../components/media/CentralMediaUploadDrawer';
import { GoogleBucketSettingsCard } from '../components/GoogleBucketSettingsCard';
import { parseGoogleMapEmbedInput } from '../components/StoreLocationMap';
import { AdminStorefrontListsCard } from '../components/settings/AdminStorefrontListsCard';
import { AppBrandingConfigCard } from '../components/settings/AppBrandingConfigCard';
import { ThemeColorHistoryStudio } from '../components/ThemeColorHistoryStudio';
import { AdminUserRole, useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import { ALL_MODULE_IDS, FLAGSHIP_GOOGLE_MAPS_URL } from '../data/extendedSeedData';
import { STITCH_LOGO_URL } from '../data/seedData';
import { FIREBASE_PROJECT_ID } from '../firebase';
import {
  AdvertisementVideoItem,
  HeroBannerSlide,
  HeroOverlayPreset,
  LandingThemeSettings,
  ModuleId,
  OrganizedEvent,
} from '../types/oms';
import {
  createThemeSnapshotEntry,
  getBackdropClass,
  getBackdropInlineStyle,
  getButtonInlineStyle,
  getCardEffectClasses,
  getCardInlineStyle,
  getCardRadiusPx,
  isSameThemeVisualSignature,
} from '../utils/themeEffects';
import {
  formatScheduleStamp,
  getSlideScheduleStatus,
  validateAndProcessEventVideo,
  validateAndProcessHeroImage,
  validateAndProcessLogoImage,
} from '../utils/imageUpload';
import { processAdminAvatarFile } from '../utils/mediaTools';
import { validateExternalMediaUrl } from '../utils/mediaUrlValidator';
import {
  getCalendarOccasionStatus,
  OCCASION_QUICK_PRESETS,
  resolveFeedbackUrl,
} from '../utils/occasionCalendar';
import { normalizeSocialUrl } from '../utils/socialLinks';
import {
  CLOUDINARY_STORE_PIN_LOGO_URL,
  DEFAULT_LOGO_PLACEMENTS,
  LOGO_SLOT_DESCRIPTORS,
  resolveLogoSlotSource,
} from '../utils/logoResolver';
import {
  DEFAULT_BILL_MODIFY_MINUTES,
  getBillModifyFloorMinutes,
} from '../utils/orderLockTimer';
import {
  NEW_ORDER_BELL_OPTIONS,
  normalizeBellVolumePercent,
  playNewOrderBell,
} from '../utils/kitchenSounds';
import {
  computeRedemptionAllowance,
  resolveLoyaltyRules,
  TIER_THRESHOLDS,
} from '../utils/loyaltyRules';

type SettingsTab = 'theme' | 'roles' | 'pos';

const MODULE_LABELS: Record<ModuleId, string> = {
  overview: 'Overview Dashboard',
  orders: 'Orders & Kitchen',
  products: 'Products & Pricing',
  pos: 'Billing & POS',
  'bulk-events': 'Bulk & Events',
  'bhojan-menu': 'Bhojan Food Menu (500+)',
  'cake-studio': 'Cake Studio & Brands',
  'food-exhibition': 'Food Exhibition & Partners',
  'top-picks-reviews': 'Top Picks & Reviews',
  customers: 'Customers & Loyalty',
  inventory: 'Inventory & Recipes',
  marketing: 'Marketing & Birthday',
  reports: 'Analytics, Social & SEO',
  branches: 'Branches & Zones',
  'planner-chat': 'Planner & Team Chat',
  'api-vault': 'API Keys & Licenses Vault',
  certifications: 'Food Licences & Awards',
  services: 'Services & Live Status',
  'page-builder': 'Page & Button Studio',
  'custom-page': 'Custom Studio Pages',
  'vendors-venues': 'Vendors, Venues & Assets',
  'quotations-payments': 'Quotations & Payments',
  'media-library': 'Media Library & Upload',
  brochures: 'Brochures & Digital Library',
  'company-profile': 'Company & Careers Studio',
  attendance: 'Face Attendance',
  settings: 'Settings & Roles',
  'storefront-preview': 'Live Storefront',
};

export function SettingsRolesScreen() {
  const {
    staff,
    outlets,
    settings,
    organizedEvents,
    rolePermissions,
    activeRole,
    setActiveRole,
    setActiveModule,
    updateStaffRole,
    updateStaffAvatar,
    toggleStaffActive,
    addStaffMember,
    deleteStaffMember,
    updateRolePermissions,
    addCustomRole,
    deleteCustomRole,
    addOrganizedEvent,
    updateOrganizedEvent,
    deleteOrganizedEvent,
    toggleEventPublished,
    updateStaffOutlet,
    updateStaffPhone,
    updateSettings,
    resetDemoData,
    showToast,
  } = useOms();

  const {
    userProfile,
    isStoreOwner,
    cloudUsers,
    staffInvites,
    recentSessions,
    inviteStaffEmail,
    updateCloudUserRole,
    updateCloudUserOutlet,
    updateCloudUserPhoto,
    updateOwnProfilePhoto,
    removeStaffInvite,
    syncStoreConfigToCloud,
  } = useAuth();

  const [tab, setTab] = useState<SettingsTab>('theme');
  const [cloudInviteName, setCloudInviteName] = useState('');
  const [cloudInviteEmail, setCloudInviteEmail] = useState('');
  const [cloudInviteRole, setCloudInviteRole] = useState<
    'Store Owner' | 'Outlet Manager' | 'Kitchen Lead' | 'POS Cashier'
  >('Store Owner');
  const [cloudInviteOutlet, setCloudInviteOutlet] = useState<string>(
    () => outlets[0]?.id ?? 'outlet-01'
  );
  const [cloudBusy, setCloudBusy] = useState(false);

  // Landing Theme state
  const [theme, setTheme] = useState<LandingThemeSettings>(settings.theme);
  const logoFileRef = useRef<HTMLInputElement | null>(null);
  const adminLogoFileRef = useRef<HTMLInputElement | null>(null);
  const mapPinLogoFileRef = useRef<HTMLInputElement | null>(null);
  const [mapPinUrlInput, setMapPinUrlInput] = useState<string>(
    settings.theme.mapPinLogoUrl ?? ''
  );
  const mobileSidebarLogoFileRef = useRef<HTMLInputElement | null>(null);
  const [mobileSidebarUrlInput, setMobileSidebarUrlInput] = useState<string>(
    settings.theme.mobileSidebarLogoUrl &&
      !settings.theme.mobileSidebarLogoUrl.startsWith('data:')
      ? settings.theme.mobileSidebarLogoUrl
      : ''
  );
  const [adminLogoUrlInput, setAdminLogoUrlInput] = useState<string>(
    settings.theme.adminLogoUrl && !settings.theme.adminLogoUrl.startsWith('data:')
      ? settings.theme.adminLogoUrl
      : ''
  );
  const [brandLogoUrlInput, setBrandLogoUrlInput] = useState<string>(
    settings.theme.brandLogoUrl && !settings.theme.brandLogoUrl.startsWith('data:')
      ? settings.theme.brandLogoUrl
      : ''
  );
  const [newHeroImageUrl, setNewHeroImageUrl] = useState<string>('');
  const [heroSlideUrlDrafts, setHeroSlideUrlDrafts] = useState<Record<string, string>>({});
  const heroUploadRef = useRef<HTMLInputElement | null>(null);
  const heroReplaceRef = useRef<HTMLInputElement | null>(null);
  const [replacingSlideId, setReplacingSlideId] = useState<string | null>(null);
  const [isUploadingHero, setIsUploadingHero] = useState(false);
  const [logoPlacementOpen, setLogoPlacementOpen] = useState(false);

  // Live clock for schedule badge status refresh
  const [scheduleClock, setScheduleClock] = useState<Date>(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setScheduleClock(new Date()), 5000);
    return () => clearInterval(t);
  }, []);

  // Event Page Photos & Gallery (photo-only) state
  const [evtTitle, setEvtTitle] = useState('');
  const [evtVenue, setEvtVenue] = useState('');
  const [evtGuestCount, setEvtGuestCount] = useState('150 Guests');
  const [evtCategoryTag, setEvtCategoryTag] = useState('Wedding');
  const [evtHighlights, setEvtHighlights] = useState('');
  const [evtPhotoUrl, setEvtPhotoUrl] = useState<string>('');
  const [evtPhotoMeta, setEvtPhotoMeta] = useState<string>('');
  const [evtPhotoUrlDraft, setEvtPhotoUrlDraft] = useState<string>('');
  const [isUploadingEvtMedia, setIsUploadingEvtMedia] = useState(false);
  const evtPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const existingEvtPhotoRef = useRef<HTMLInputElement | null>(null);
  const editEvtPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [targetEventIdForMedia, setTargetEventIdForMedia] = useState<string | null>(null);

  // Inline re-edit state for existing Event Gallery entries
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [editEvtTitle, setEditEvtTitle] = useState('');
  const [editEvtVenue, setEditEvtVenue] = useState('');
  const [editEvtCategoryTag, setEditEvtCategoryTag] = useState('Wedding');
  const [editEvtGuestCount, setEditEvtGuestCount] = useState('');
  const [editEvtHighlights, setEditEvtHighlights] = useState('');
  const [editEvtPhotoUrl, setEditEvtPhotoUrl] = useState('');
  const [editEvtPhotoMeta, setEditEvtPhotoMeta] = useState('');
  const [editEvtPhotoUrlDraft, setEditEvtPhotoUrlDraft] = useState('');

  // Dedicated Advertisement Videos & Promo Reels state (shown below Events on Home & Events pages)
  const [adEditingId, setAdEditingId] = useState<string | null>(null);
  const [adTitle, setAdTitle] = useState('');
  const [adBadge, setAdBadge] = useState('Featured Ad');
  const [adDescription, setAdDescription] = useState('');
  const [adVideoUrl, setAdVideoUrl] = useState('');
  const [adVideoMeta, setAdVideoMeta] = useState('');
  const [adVideoUrlDraft, setAdVideoUrlDraft] = useState('');
  const [adPosterUrl, setAdPosterUrl] = useState('');
  const [adPosterMeta, setAdPosterMeta] = useState('');
  const [adPosterUrlDraft, setAdPosterUrlDraft] = useState('');
  const [adCtaLabel, setAdCtaLabel] = useState('');
  const [adCtaHref, setAdCtaHref] = useState('');
  const [isUploadingAdMedia, setIsUploadingAdMedia] = useState(false);
  const adVideoInputRef = useRef<HTMLInputElement | null>(null);
  const adPosterInputRef = useRef<HTMLInputElement | null>(null);

  // Shared Cloud Media Library picker target
  const [mediaPickerTarget, setMediaPickerTarget] = useState<
    | 'event-create-photo'
    | 'event-edit-photo'
    | 'ad-video'
    | 'ad-poster'
    | 'hero-slide-photo'
    | null
  >(null);
  const [heroPickerSlideId, setHeroPickerSlideId] = useState<string | null>(null);

  // Store & POS state
  const billModifyFloor = getBillModifyFloorMinutes(settings.billModifyTimerMinutes);
  const [gstRate, setGstRate] = useState(String(settings.gstRatePercent));
  const [kdsMins, setKdsMins] = useState(String(settings.kdsAlertMinutes));
  const [billModifyMins, setBillModifyMins] = useState(
    String(settings.billModifyTimerMinutes ?? billModifyFloor)
  );
  const [bellSoundDraft, setBellSoundDraft] = useState(
    settings.newOrderBellSound ?? 'dual-chime'
  );
  const [bellVolumeDraft, setBellVolumeDraft] = useState(
    normalizeBellVolumePercent(settings.newOrderBellVolume)
  );
  const [loyaltyPts, setLoyaltyPts] = useState(String(settings.loyaltyPointsPer100));
  const [loyaltyRedeemRate, setLoyaltyRedeemRate] = useState(
    String(settings.loyaltyRedeemPointsPerRupee ?? 2)
  );
  const [loyaltyMinRedeem, setLoyaltyMinRedeem] = useState(
    String(settings.loyaltyMinRedeemPoints ?? 2)
  );
  const [loyaltyMaxBillPct, setLoyaltyMaxBillPct] = useState(
    String(settings.loyaltyMaxBillRedeemPercent ?? 100)
  );
  const [loyaltyWelcomePts, setLoyaltyWelcomePts] = useState(
    String(settings.loyaltyWelcomeBonusPoints ?? 100)
  );
  const [packagingFee, setPackagingFee] = useState(String(settings.packagingFeeInr));
  const [heroHeadline, setHeroHeadline] = useState(settings.heroHeadline);
  const [heroBannerActive, setHeroBannerActive] = useState(settings.heroBannerActive);
  const [footerNote, setFooterNote] = useState(settings.receiptFooter);
  const [autoPrint, setAutoPrint] = useState(settings.autoPrintPosReceipt);
  const [autoOccasionQuote, setAutoOccasionQuote] = useState(
    settings.autoOccasionQuoteEnabled !== false
  );
  const [customOccasionQuote, setCustomOccasionQuote] = useState(
    settings.customOccasionQuote ?? ''
  );
  const [showOccasionQuote, setShowOccasionQuote] = useState(
    settings.showOccasionQuoteOnBill !== false
  );
  const [showFeedbackQr, setShowFeedbackQr] = useState(
    settings.showFeedbackQrOnBill !== false
  );
  const [feedbackQrUrlDraft, setFeedbackQrUrlDraft] = useState(
    settings.feedbackQrUrl ?? ''
  );
  const [posCashierNameDraft, setPosCashierNameDraft] = useState(
    settings.posCashierName ?? 'Deepak Keshari'
  );
  const [posCashierPhoneDraft, setPosCashierPhoneDraft] = useState(
    settings.posCashierPhone ?? '+91 97952 40890'
  );

  // Add Custom Role state
  const [newRoleName, setNewRoleName] = useState('');

  // Add Staff state
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [newStaffPhone, setNewStaffPhone] = useState('');
  const [newStaffRole, setNewStaffRole] = useState('Outlet Manager');
  const [newStaffOutlet, setNewStaffOutlet] = useState(outlets[0]?.name ?? 'Renukoot Flagship');
  const [newStaffAvatarUrl, setNewStaffAvatarUrl] = useState<string | undefined>(undefined);

  // Team Member & Cloud User Profile Photo Uploader state
  const staffAvatarInputRef = useRef<HTMLInputElement | null>(null);
  const newStaffAvatarInputRef = useRef<HTMLInputElement | null>(null);
  const cloudAvatarInputRef = useRef<HTMLInputElement | null>(null);
  const [avatarTargetStaffId, setAvatarTargetStaffId] = useState<string | null>(null);
  const [avatarTargetCloudUid, setAvatarTargetCloudUid] = useState<string | null>(null);
  const [uploadingAvatarId, setUploadingAvatarId] = useState<string | null>(null);

  const roleNames = Object.keys(rolePermissions);

  const heroSlides: HeroBannerSlide[] = theme.heroSlides ?? [];
  const overlayPreset: HeroOverlayPreset = theme.heroOverlayPreset ?? 'chocolate-vignette';
  const overlayOpacity = theme.heroOverlayOpacity ?? 68;
  const autoplaySeconds = theme.heroAutoplaySeconds ?? 6;

  // Keep refs in sync so async cloud hydration & consecutive edits never use stale closures
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const lastSyncedSettingsRef = useRef(settings);

  useEffect(() => {
    const prev = lastSyncedSettingsRef.current;
    if (settings === prev) return;
    lastSyncedSettingsRef.current = settings;
    if (settings.theme !== prev.theme) {
      setTheme(settings.theme);
      themeRef.current = settings.theme;
      setMapPinUrlInput(settings.theme.mapPinLogoUrl ?? '');
    }
    if (settings.gstRatePercent !== prev.gstRatePercent) {
      setGstRate(String(settings.gstRatePercent));
    }
    if (settings.kdsAlertMinutes !== prev.kdsAlertMinutes) {
      setKdsMins(String(settings.kdsAlertMinutes));
    }
    if (settings.loyaltyPointsPer100 !== prev.loyaltyPointsPer100) {
      setLoyaltyPts(String(settings.loyaltyPointsPer100));
    }
    if (settings.loyaltyRedeemPointsPerRupee !== prev.loyaltyRedeemPointsPerRupee) {
      setLoyaltyRedeemRate(String(settings.loyaltyRedeemPointsPerRupee ?? 2));
    }
    if (settings.loyaltyMinRedeemPoints !== prev.loyaltyMinRedeemPoints) {
      setLoyaltyMinRedeem(String(settings.loyaltyMinRedeemPoints ?? 2));
    }
    if (settings.loyaltyMaxBillRedeemPercent !== prev.loyaltyMaxBillRedeemPercent) {
      setLoyaltyMaxBillPct(String(settings.loyaltyMaxBillRedeemPercent ?? 100));
    }
    if (settings.loyaltyWelcomeBonusPoints !== prev.loyaltyWelcomeBonusPoints) {
      setLoyaltyWelcomePts(String(settings.loyaltyWelcomeBonusPoints ?? 100));
    }
    if (settings.packagingFeeInr !== prev.packagingFeeInr) {
      setPackagingFee(String(settings.packagingFeeInr));
    }
    if (settings.heroHeadline !== prev.heroHeadline) {
      setHeroHeadline(settings.heroHeadline);
    }
    if (settings.heroBannerActive !== prev.heroBannerActive) {
      setHeroBannerActive(settings.heroBannerActive);
    }
    if (settings.receiptFooter !== prev.receiptFooter) {
      setFooterNote(settings.receiptFooter);
    }
    if (settings.autoPrintPosReceipt !== prev.autoPrintPosReceipt) {
      setAutoPrint(settings.autoPrintPosReceipt);
    }
    if (settings.autoOccasionQuoteEnabled !== prev.autoOccasionQuoteEnabled) {
      setAutoOccasionQuote(settings.autoOccasionQuoteEnabled !== false);
    }
    if (settings.customOccasionQuote !== prev.customOccasionQuote) {
      setCustomOccasionQuote(settings.customOccasionQuote ?? '');
    }
    if (settings.showOccasionQuoteOnBill !== prev.showOccasionQuoteOnBill) {
      setShowOccasionQuote(settings.showOccasionQuoteOnBill !== false);
    }
    if (settings.showFeedbackQrOnBill !== prev.showFeedbackQrOnBill) {
      setShowFeedbackQr(settings.showFeedbackQrOnBill !== false);
    }
    if (settings.feedbackQrUrl !== prev.feedbackQrUrl) {
      setFeedbackQrUrlDraft(settings.feedbackQrUrl ?? '');
    }
    if (settings.billModifyTimerMinutes !== prev.billModifyTimerMinutes) {
      const nextFloor = getBillModifyFloorMinutes(settings.billModifyTimerMinutes);
      setBillModifyMins(String(settings.billModifyTimerMinutes ?? nextFloor));
    }
    if (settings.newOrderBellSound !== prev.newOrderBellSound) {
      setBellSoundDraft(settings.newOrderBellSound ?? 'dual-chime');
    }
    if (settings.newOrderBellVolume !== prev.newOrderBellVolume) {
      setBellVolumeDraft(normalizeBellVolumePercent(settings.newOrderBellVolume));
    }
    if (settings.posCashierName !== prev.posCashierName) {
      setPosCashierNameDraft(settings.posCashierName ?? 'Deepak Keshari');
    }
    if (settings.posCashierPhone !== prev.posCashierPhone) {
      setPosCashierPhoneDraft(settings.posCashierPhone ?? '');
    }
  }, [settings]);

  const draftOccasionStatus = useMemo(
    () =>
      getCalendarOccasionStatus({
        ...settings,
        autoOccasionQuoteEnabled: autoOccasionQuote,
        customOccasionQuote,
        showOccasionQuoteOnBill: showOccasionQuote,
      }),
    [settings, autoOccasionQuote, customOccasionQuote, showOccasionQuote]
  );

  // Sync hero carousel & branding mutations live to both draft and published Landing Page settings
  const applyThemeAndSync = (updater: (prev: LandingThemeSettings) => LandingThemeSettings) => {
    const nextTheme = updater(themeRef.current);
    themeRef.current = nextTheme;
    setTheme(nextTheme);
    const latestSettings = settingsRef.current;
    const nextSettings = {
      ...latestSettings,
      heroHeadline: heroHeadline.trim() || latestSettings.heroHeadline,
      theme: nextTheme,
    };
    settingsRef.current = nextSettings;
    updateSettings(nextSettings);
  };

  const handleSaveTheme = (e: React.FormEvent) => {
    e.preventDefault();
    const latestSettings = settingsRef.current;
    const currentTheme = themeRef.current;
    const existingHistory = currentTheme.savedThemeHistory ?? [];
    const latestSaved = existingHistory[0];
    const shouldSnapshot =
      !latestSaved || !isSameThemeVisualSignature(currentTheme, latestSaved);

    const nextTheme: LandingThemeSettings = shouldSnapshot
      ? {
          ...currentTheme,
          savedThemeHistory: [
            createThemeSnapshotEntry(
              currentTheme,
              currentTheme.presetName &&
                currentTheme.presetName !== 'Custom Studio Theme'
                ? currentTheme.presetName
                : `Published ${new Date().toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}`,
              { isAutoSnapshot: true }
            ),
            ...existingHistory,
          ].slice(0, 28),
        }
      : currentTheme;

    const normalizedTheme: LandingThemeSettings = {
      ...nextTheme,
      footerInstagramUrl: nextTheme.footerInstagramUrl
        ? normalizeSocialUrl(nextTheme.footerInstagramUrl, 'Instagram') ||
          nextTheme.footerInstagramUrl.trim()
        : '',
      footerFacebookUrl: nextTheme.footerFacebookUrl
        ? normalizeSocialUrl(nextTheme.footerFacebookUrl, 'Facebook') ||
          nextTheme.footerFacebookUrl.trim()
        : '',
    };

    themeRef.current = normalizedTheme;
    setTheme(normalizedTheme);

    updateSettings({
      ...latestSettings,
      heroHeadline: heroHeadline.trim() || latestSettings.heroHeadline,
      theme: normalizedTheme,
    });
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await validateAndProcessLogoImage(file);
      applyThemeAndSync((prev) => ({ ...prev, brandLogoUrl: res.dataUrl }));
      showToast(
        res.storageProvider === 'google-bucket'
          ? 'Website & Brand circle logo uploaded to Google Bucket & synced live'
          : 'Website & Brand circle logo updated & synced live'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid PNG, JPEG, or WebP logo file.');
    }
  };

  const handleAdminLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await validateAndProcessLogoImage(file);
      applyThemeAndSync((prev) => ({ ...prev, adminLogoUrl: res.dataUrl }));
      showToast(
        res.storageProvider === 'google-bucket'
          ? 'OMS Admin sidebar logo uploaded to Google Bucket & synced live'
          : 'OMS Admin sidebar logo updated & synced live'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid PNG, JPEG, or WebP logo file.');
    }
  };

  const handleMapPinLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await validateAndProcessLogoImage(file);
      setMapPinUrlInput(res.dataUrl);
      applyThemeAndSync((prev) => ({
        ...prev,
        mapPinLogoUrl: res.dataUrl,
        logoPlacements: {
          ...DEFAULT_LOGO_PLACEMENTS,
          ...(prev.logoPlacements ?? {}),
          storeMapPin: 'circle',
        },
      }));
      showToast(
        res.storageProvider === 'google-bucket'
          ? 'Store Map Pin logo uploaded to Google Bucket & synced live'
          : 'Store Map Pin logo updated & synced live'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid PNG, JPEG, or WebP logo file.');
    }
  };

  const handleMobileSidebarLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await validateAndProcessLogoImage(file);
      setMobileSidebarUrlInput('');
      applyThemeAndSync((prev) => ({
        ...prev,
        mobileSidebarLogoUrl: res.dataUrl,
        logoPlacements: {
          ...DEFAULT_LOGO_PLACEMENTS,
          ...(prev.logoPlacements ?? {}),
          mobileSidebar: 'circle',
        },
      }));
      showToast(
        res.storageProvider === 'google-bucket'
          ? 'Mobile Sidebar logo uploaded to Google Bucket & synced live'
          : 'Mobile Sidebar logo updated & synced live'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid PNG, JPEG, or WebP logo file.');
    }
  };

  const handleAddHeroSlides = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    setIsUploadingHero(true);
    try {
      const created: HeroBannerSlide[] = [];
      for (const file of files) {
        const processed = await validateAndProcessHeroImage(file);
        const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
        const savedLabel =
          processed.savedPercent && processed.savedPercent > 0
            ? ` · ${processed.savedPercent}% saved`
            : '';
        created.push({
          id: `slide-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          imageUrl: processed.dataUrl,
          title: cleanName ? cleanName.slice(0, 64) : 'Artisanal Celebration Banner',
          subtitle: theme.heroSubheadline,
          badgeText: 'Featured Showcase',
          metaInfo: `${processed.format} · ${processed.width}×${processed.height}px · ${processed.sizeKb} KB${savedLabel}`,
          active: true,
          scheduleEnabled: false,
        });
      }
      applyThemeAndSync((prev) => ({
        ...prev,
        heroSlides: [...(prev.heroSlides ?? []), ...created],
      }));
      showToast(
        created.length === 1
          ? 'Hero carousel image compressed & live on Landing Page'
          : `${created.length} hero carousel images compressed & synced`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to upload hero image');
    } finally {
      setIsUploadingHero(false);
    }
  };

  const handleReplaceHeroSlideImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !replacingSlideId) return;

    setIsUploadingHero(true);
    try {
      const processed = await validateAndProcessHeroImage(file);
      const targetId = replacingSlideId;
      const savedLabel =
        processed.savedPercent && processed.savedPercent > 0
          ? ` · ${processed.savedPercent}% saved`
          : '';
      applyThemeAndSync((prev) => ({
        ...prev,
        heroSlides: (prev.heroSlides ?? []).map((slide) =>
          slide.id === targetId
            ? {
                ...slide,
                imageUrl: processed.dataUrl,
                metaInfo: `${processed.format} · ${processed.width}×${processed.height}px · ${processed.sizeKb} KB${savedLabel}`,
              }
            : slide
        ),
      }));
      showToast('Hero banner image compressed, replaced & synced live');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not replace banner image');
    } finally {
      setReplacingSlideId(null);
      setIsUploadingHero(false);
    }
  };

  const updateHeroSlide = (slideId: string, patch: Partial<HeroBannerSlide>) => {
    applyThemeAndSync((prev) => ({
      ...prev,
      heroSlides: (prev.heroSlides ?? []).map((s) => (s.id === slideId ? { ...s, ...patch } : s)),
    }));
  };

  const moveHeroSlide = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= heroSlides.length) return;
    applyThemeAndSync((prev) => {
      const list = [...(prev.heroSlides ?? [])];
      const [item] = list.splice(index, 1);
      list.splice(target, 0, item);
      return { ...prev, heroSlides: list };
    });
  };

  const deleteHeroSlide = (slideId: string) => {
    applyThemeAndSync((prev) => ({
      ...prev,
      heroSlides: (prev.heroSlides ?? []).filter((s) => s.id !== slideId),
    }));
    showToast('Hero carousel slide deleted');
  };

  const handleAddHeroSlideByUrl = () => {
    const check = validateExternalMediaUrl(newHeroImageUrl, 'image');
    if (!check.ok) {
      showToast(check.error);
      return;
    }
    const newSlide: HeroBannerSlide = {
      id: `slide-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      imageUrl: check.url,
      title: 'Artisanal Celebration Banner',
      subtitle: theme.heroSubheadline,
      badgeText: 'Featured Showcase',
      metaInfo: `${check.providerLabel} · External URL`,
      active: true,
      scheduleEnabled: false,
    };
    applyThemeAndSync((prev) => ({
      ...prev,
      heroSlides: [...(prev.heroSlides ?? []), newSlide],
    }));
    setNewHeroImageUrl('');
    showToast(`Hero slide added via ${check.providerLabel} URL (0 KB Firebase storage)`);
  };

  const handleApplyHeroSlideUrl = (slideId: string) => {
    const raw = heroSlideUrlDrafts[slideId] ?? '';
    const check = validateExternalMediaUrl(raw, 'image');
    if (!check.ok) {
      showToast(check.error);
      return;
    }
    updateHeroSlide(slideId, {
      imageUrl: check.url,
      metaInfo: `${check.providerLabel} · External URL`,
    });
    setHeroSlideUrlDrafts((prev) => ({ ...prev, [slideId]: '' }));
    showToast(`Slide image updated via ${check.providerLabel} URL & synced live`);
  };

  const handleApplyAdminLogoUrl = () => {
    const check = validateExternalMediaUrl(adminLogoUrlInput, 'image');
    if (!check.ok) {
      showToast(check.error);
      return;
    }
    applyThemeAndSync((prev) => ({ ...prev, adminLogoUrl: check.url }));
    setAdminLogoUrlInput(check.url);
    showToast(`OMS Admin logo updated via ${check.providerLabel} URL & synced live`);
  };

  const handleApplyBrandLogoUrl = () => {
    const check = validateExternalMediaUrl(brandLogoUrlInput, 'image');
    if (!check.ok) {
      showToast(check.error);
      return;
    }
    applyThemeAndSync((prev) => ({ ...prev, brandLogoUrl: check.url }));
    setBrandLogoUrlInput(check.url);
    showToast(`Circle Brand logo updated via ${check.providerLabel} URL & synced live`);
  };

  const handleApplyNewEventPhotoUrl = () => {
    const check = validateExternalMediaUrl(evtPhotoUrlDraft, 'image');
    if (!check.ok) {
      showToast(check.error);
      return;
    }
    setEvtPhotoUrl(check.url);
    setEvtPhotoMeta(`${check.providerLabel} · External Image URL`);
    setEvtPhotoUrlDraft('');
    showToast(`Event photo attached via ${check.providerLabel} URL`);
  };

  const handleNewEventPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsUploadingEvtMedia(true);
    try {
      const res = await validateAndProcessHeroImage(file);
      setEvtPhotoUrl(res.dataUrl);
      setEvtPhotoMeta(`${res.format} · ${res.width}×${res.height}px · ${res.sizeKb} KB`);
      showToast('Event photo ready — click Publish Event Photo to Gallery');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid PNG/JPEG event photo');
    } finally {
      setIsUploadingEvtMedia(false);
    }
  };

  const handleCreateLandingEventMedia = (e: React.FormEvent) => {
    e.preventDefault();
    if (!evtTitle.trim()) {
      showToast('Please enter an Event Title first');
      return;
    }
    if (!evtPhotoUrl) {
      showToast('Please upload or paste an Event Photo first');
      return;
    }
    addOrganizedEvent({
      title: evtTitle.trim(),
      subtitle: `${evtCategoryTag} Celebration Showcase`,
      venue: evtVenue.trim() || 'Renukoot, Sonbhadra',
      guestCount: evtGuestCount.trim() || '120 Guests',
      setupHighlights:
        evtHighlights.trim() || 'Live Artisanal Gelato Cart, Eggless Cakes & Event Decor Setup',
      image: evtPhotoUrl,
      categoryTag: evtCategoryTag,
      rating: 5,
    });
    setEvtTitle('');
    setEvtVenue('');
    setEvtHighlights('');
    setEvtPhotoUrl('');
    setEvtPhotoMeta('');
    setEvtPhotoUrlDraft('');
    showToast('Event photo published to Event Page Gallery');
  };

  const handleReplaceExistingEventPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !targetEventIdForMedia) return;
    const evt = organizedEvents.find((ev) => ev.id === targetEventIdForMedia);
    if (!evt) return;
    try {
      const res = await validateAndProcessHeroImage(file);
      updateOrganizedEvent({ ...evt, image: res.dataUrl });
      showToast(`Updated photo for "${evt.title}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid PNG/JPEG image');
    } finally {
      setTargetEventIdForMedia(null);
    }
  };

  const openEditEvent = (ev: OrganizedEvent) => {
    setEditingEventId(ev.id);
    setEditEvtTitle(ev.title);
    setEditEvtVenue(ev.venue);
    setEditEvtCategoryTag(ev.categoryTag);
    setEditEvtGuestCount(ev.guestCount);
    setEditEvtHighlights(ev.setupHighlights);
    setEditEvtPhotoUrl(ev.image);
    setEditEvtPhotoMeta(ev.image && !ev.image.startsWith('data:') ? 'Current Photo URL' : 'Current Photo');
    setEditEvtPhotoUrlDraft('');
  };

  const cancelEditEvent = () => {
    setEditingEventId(null);
    setEditEvtPhotoUrlDraft('');
  };

  const handleEditEventPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await validateAndProcessHeroImage(file);
      setEditEvtPhotoUrl(res.dataUrl);
      setEditEvtPhotoMeta(`${res.format} · ${res.width}×${res.height}px · ${res.sizeKb} KB`);
      showToast('New photo ready — click Save Changes');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid PNG/JPEG image');
    }
  };

  const handleApplyEditEventPhotoUrl = () => {
    const check = validateExternalMediaUrl(editEvtPhotoUrlDraft, 'image');
    if (!check.ok) {
      showToast(check.error);
      return;
    }
    setEditEvtPhotoUrl(check.url);
    setEditEvtPhotoMeta(`${check.providerLabel} · External Image URL`);
    setEditEvtPhotoUrlDraft('');
    showToast(`Updated draft photo via ${check.providerLabel} URL`);
  };

  const handleSaveEditedEvent = (ev: OrganizedEvent) => {
    if (!editEvtTitle.trim()) {
      showToast('Event Title cannot be empty');
      return;
    }
    let nextImage = editEvtPhotoUrl.trim() || ev.image;
    const urlDraft = editEvtPhotoUrlDraft.trim();
    if (urlDraft) {
      const check = validateExternalMediaUrl(urlDraft, 'image');
      if (!check.ok) {
        showToast(check.error);
        return;
      }
      nextImage = check.url;
    }
    updateOrganizedEvent({
      ...ev,
      title: editEvtTitle.trim(),
      subtitle: `${editEvtCategoryTag} Celebration Showcase`,
      venue: editEvtVenue.trim() || 'Renukoot, Sonbhadra',
      categoryTag: editEvtCategoryTag,
      guestCount: editEvtGuestCount.trim() || '120 Guests',
      setupHighlights:
        editEvtHighlights.trim() || 'Live Artisanal Gelato Cart, Eggless Cakes & Event Decor Setup',
      image: nextImage,
    });
    setEditingEventId(null);
    setEditEvtPhotoUrlDraft('');
    showToast(`Saved changes for "${editEvtTitle.trim()}"`);
  };

  // Dedicated Advertisement Videos & Promo Reels CRUD (persisted in StoreSettings)
  const adVideos: AdvertisementVideoItem[] = settings.advertisementVideos ?? [];

  const resetAdForm = () => {
    setAdEditingId(null);
    setAdTitle('');
    setAdBadge('Featured Ad');
    setAdDescription('');
    setAdVideoUrl('');
    setAdVideoMeta('');
    setAdVideoUrlDraft('');
    setAdPosterUrl('');
    setAdPosterMeta('');
    setAdPosterUrlDraft('');
    setAdCtaLabel('');
    setAdCtaHref('');
  };

  const openEditAd = (ad: AdvertisementVideoItem) => {
    setAdEditingId(ad.id);
    setAdTitle(ad.title);
    setAdBadge(ad.badge ?? 'Featured Ad');
    setAdDescription(ad.description ?? '');
    setAdVideoUrl(ad.videoUrl);
    setAdVideoMeta(ad.videoMeta ?? 'Saved Video');
    setAdVideoUrlDraft('');
    setAdPosterUrl(ad.posterUrl ?? '');
    setAdPosterMeta(ad.posterUrl ? 'Saved Cover Image' : '');
    setAdPosterUrlDraft('');
    setAdCtaLabel(ad.ctaLabel ?? '');
    setAdCtaHref(ad.ctaHref ?? '');
  };

  const handleApplyAdVideoUrl = () => {
    const check = validateExternalMediaUrl(adVideoUrlDraft, 'video');
    if (!check.ok) {
      showToast(check.error);
      return;
    }
    setAdVideoUrl(check.url);
    setAdVideoMeta(`${check.providerLabel} · Direct Video URL`);
    setAdVideoUrlDraft('');
    showToast(`Advertisement video attached via ${check.providerLabel} URL`);
  };

  const handleApplyAdPosterUrl = () => {
    const check = validateExternalMediaUrl(adPosterUrlDraft, 'image');
    if (!check.ok) {
      showToast(check.error);
      return;
    }
    setAdPosterUrl(check.url);
    setAdPosterMeta(`${check.providerLabel} · Cover Image URL`);
    setAdPosterUrlDraft('');
    showToast(`Cover poster attached via ${check.providerLabel} URL`);
  };

  const handleAdVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsUploadingAdMedia(true);
    try {
      const res = await validateAndProcessEventVideo(file);
      setAdVideoUrl(res.videoUrl);
      setAdVideoMeta(`${res.format} · ${res.sizeMb} MB`);
      showToast(
        res.persistedInStorage
          ? `Advertisement video uploaded (${res.sizeMb} MB)`
          : `Advertisement video ready (${res.sizeMb} MB — live session playback)`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid video clip');
    } finally {
      setIsUploadingAdMedia(false);
    }
  };

  const handleAdPosterUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsUploadingAdMedia(true);
    try {
      const res = await validateAndProcessHeroImage(file);
      setAdPosterUrl(res.dataUrl);
      setAdPosterMeta(`${res.format} · ${res.width}×${res.height}px · ${res.sizeKb} KB`);
      showToast('Cover poster ready');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid PNG/JPEG image');
    } finally {
      setIsUploadingAdMedia(false);
    }
  };

  const isSafeAdCtaHref = (raw: string): boolean => {
    const trimmed = raw.trim();
    if (!trimmed) return true;
    const allowedRoutes = new Set([
      'home',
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
      'catalogue-hub',
    ]);
    if (allowedRoutes.has(trimmed.replace(/^\/+/, '').toLowerCase())) return true;
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  };

  const handleSaveAdvertisement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adTitle.trim()) {
      showToast('Please enter an Advertisement Title first');
      return;
    }
    let resolvedVideoUrl = adVideoUrl.trim();
    let resolvedVideoMeta = adVideoMeta;
    if (adVideoUrlDraft.trim()) {
      const check = validateExternalMediaUrl(adVideoUrlDraft, 'video');
      if (!check.ok) {
        showToast(check.error);
        return;
      }
      resolvedVideoUrl = check.url;
      resolvedVideoMeta = `${check.providerLabel} · Direct Video URL`;
    }
    if (!resolvedVideoUrl) {
      showToast('Please upload a Video file, pick from Library, or paste a direct Video URL');
      return;
    }

    let resolvedPosterUrl = adPosterUrl.trim();
    if (adPosterUrlDraft.trim()) {
      const checkPoster = validateExternalMediaUrl(adPosterUrlDraft, 'image');
      if (!checkPoster.ok) {
        showToast(checkPoster.error);
        return;
      }
      resolvedPosterUrl = checkPoster.url;
    }

    if (!isSafeAdCtaHref(adCtaHref)) {
      showToast('CTA Link must be an https:// URL or page slug (e.g. /catering, /offers, /menu)');
      return;
    }

    const currentAds = settingsRef.current.advertisementVideos ?? [];
    if (adEditingId) {
      const nextAds = currentAds.map((ad) =>
        ad.id === adEditingId
          ? {
              ...ad,
              title: adTitle.trim(),
              badge: adBadge.trim() || 'Featured Ad',
              description: adDescription.trim() || undefined,
              videoUrl: resolvedVideoUrl,
              posterUrl: resolvedPosterUrl || undefined,
              ctaLabel: adCtaLabel.trim() || undefined,
              ctaHref: adCtaHref.trim() || undefined,
              videoMeta: resolvedVideoMeta || ad.videoMeta,
            }
          : ad
      );
      updateSettings({ ...settingsRef.current, advertisementVideos: nextAds });
      showToast(`Updated advertisement "${adTitle.trim()}"`);
    } else {
      const newAd: AdvertisementVideoItem = {
        id: `ad-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: adTitle.trim(),
        badge: adBadge.trim() || 'Featured Ad',
        description: adDescription.trim() || undefined,
        videoUrl: resolvedVideoUrl,
        posterUrl: resolvedPosterUrl || undefined,
        ctaLabel: adCtaLabel.trim() || undefined,
        ctaHref: adCtaHref.trim() || undefined,
        videoMeta: resolvedVideoMeta || 'Direct Video',
        published: true,
        createdAtIso: new Date().toISOString(),
      };
      updateSettings({ ...settingsRef.current, advertisementVideos: [newAd, ...currentAds] });
      showToast('Advertisement video published to Home & Events pages');
    }
    resetAdForm();
  };

  const handleToggleAdPublished = (adId: string) => {
    const currentAds = settingsRef.current.advertisementVideos ?? [];
    const nextAds = currentAds.map((ad) =>
      ad.id === adId ? { ...ad, published: !ad.published } : ad
    );
    updateSettings({ ...settingsRef.current, advertisementVideos: nextAds });
  };

  const handleDeleteAdvertisement = (adId: string) => {
    const currentAds = settingsRef.current.advertisementVideos ?? [];
    const nextAds = currentAds.filter((ad) => ad.id !== adId);
    updateSettings({ ...settingsRef.current, advertisementVideos: nextAds });
    if (adEditingId === adId) resetAdForm();
    showToast('Advertisement video removed');
  };

  const liveSlideCount = heroSlides.filter(
    (s) => getSlideScheduleStatus(s, scheduleClock) === 'live'
  ).length;
  const scheduledSlideCount = heroSlides.filter(
    (s) => getSlideScheduleStatus(s, scheduleClock) === 'scheduled'
  ).length;
  const featuredAdvertisementVideo: AdvertisementVideoItem | undefined = adVideos.find(
    (ad) => ad.published && Boolean(ad.videoUrl?.trim())
  );

  const canConfigureBillTimer = isStoreOwner && activeRole === 'Store Owner';

  const handleSavePosSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const activeFloor = getBillModifyFloorMinutes(settings.billModifyTimerMinutes);
    const requestedModify = Math.floor(Number(billModifyMins) || activeFloor);
    let resolvedModify = activeFloor;
    if (canConfigureBillTimer) {
      if (requestedModify < activeFloor) {
        setBillModifyMins(String(activeFloor));
        showToast(`Security Lock: Bill Modify timer cannot be reduced below ${activeFloor} min`);
        return;
      }
      resolvedModify = Math.min(180, Math.max(DEFAULT_BILL_MODIFY_MINUTES, requestedModify));
    } else {
      setBillModifyMins(String(activeFloor));
    }
    updateSettings({
      ...settings,
      gstRatePercent: Math.max(0, Number(gstRate) || 5),
      kdsAlertMinutes: Math.max(2, Number(kdsMins) || 8),
      billModifyTimerMinutes: resolvedModify,
      newOrderBellSound: bellSoundDraft,
      newOrderBellVolume: bellVolumeDraft,
      loyaltyPointsPer100: Math.max(1, Math.min(50, Math.floor(Number(loyaltyPts) || 10))),
      loyaltyRedeemPointsPerRupee: Math.max(
        1,
        Math.min(20, Math.floor(Number(loyaltyRedeemRate) || 2))
      ),
      loyaltyMinRedeemPoints: Math.max(
        1,
        Math.min(1000, Math.floor(Number(loyaltyMinRedeem) || 2))
      ),
      loyaltyMaxBillRedeemPercent: Math.max(
        10,
        Math.min(100, Math.floor(Number(loyaltyMaxBillPct) || 100))
      ),
      loyaltyWelcomeBonusPoints: Math.max(
        0,
        Math.min(1000, Math.floor(Number(loyaltyWelcomePts) || 0))
      ),
      packagingFeeInr: Math.max(0, Number(packagingFee) || 30),
      heroHeadline: heroHeadline.trim(),
      heroBannerActive,
      receiptFooter: footerNote.trim(),
      autoPrintPosReceipt: autoPrint,
      autoOccasionQuoteEnabled: autoOccasionQuote,
      customOccasionQuote: customOccasionQuote.trim(),
      showOccasionQuoteOnBill: showOccasionQuote,
      showFeedbackQrOnBill: showFeedbackQr,
      feedbackQrUrl: feedbackQrUrlDraft.trim(),
      posCashierName: posCashierNameDraft.trim() || 'POS Cashier',
      posCashierPhone: posCashierPhoneDraft.trim(),
      theme,
    });
  };

  const toggleRoleModule = (role: string, modId: ModuleId) => {
    if (role === 'Store Owner') return;
    const current = rolePermissions[role] ?? ['overview'];
    const next = current.includes(modId)
      ? current.filter((m) => m !== modId)
      : [...current, modId];
    updateRolePermissions(role, next);
  };

  const handleCreateCustomRole = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoleName.trim()) return;
    addCustomRole(newRoleName.trim(), ['overview', 'orders', 'products']);
    setNewRoleName('');
  };

  const CLOUD_LOGIN_ROLES = [
    'Store Owner',
    'Outlet Manager',
    'Kitchen Lead',
    'POS Cashier',
  ] as const;

  const isCloudLoginRole = (
    role: string
  ): role is 'Store Owner' | 'Outlet Manager' | 'Kitchen Lead' | 'POS Cashier' =>
    (CLOUD_LOGIN_ROLES as readonly string[]).includes(role);

  const formatCloudActionError = (err: unknown, fallback: string) => {
    if (err instanceof Error) {
      try {
        const parsed = JSON.parse(err.message) as { error?: string };
        if (parsed?.error) return parsed.error;
      } catch {
        // Plain error message
      }
      return err.message || fallback;
    }
    return fallback;
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newStaffName.trim();
    const trimmedEmail = newStaffEmail.trim().toLowerCase();
    if (!trimmedName || !trimmedEmail) return;

    const matchedOutlet = outlets.find((o) => o.name === newStaffOutlet) ?? outlets[0];
    const outletId = matchedOutlet?.id ?? 'outlet-01';

    addStaffMember({
      name: trimmedName,
      email: trimmedEmail,
      ...(newStaffPhone.trim() ? { phone: newStaffPhone.trim() } : {}),
      role: newStaffRole,
      outletName: matchedOutlet?.name ?? newStaffOutlet,
      active: true,
      ...(newStaffAvatarUrl ? { avatarUrl: newStaffAvatarUrl } : {}),
    });

    setNewStaffName('');
    setNewStaffEmail('');
    setNewStaffPhone('');
    setNewStaffAvatarUrl(undefined);

    if (isStoreOwner) {
      const baseCloudRole = isCloudLoginRole(newStaffRole) ? newStaffRole : 'Outlet Manager';
      const customRoleLabel = isCloudLoginRole(newStaffRole) ? undefined : newStaffRole;
      setCloudBusy(true);
      try {
        await inviteStaffEmail({
          name: trimmedName,
          email: trimmedEmail,
          role: baseCloudRole,
          customRole: customRoleLabel,
          outletId,
          active: true,
        });
        showToast(
          `Added & authorized ${trimmedName} (${newStaffRole}) — can sign in via Google or Email/Password`
        );
      } catch (err) {
        showToast(
          `Saved to Team Accounts, but cloud login invite failed: ${formatCloudActionError(err, 'Permission or network error')}`
        );
      } finally {
        setCloudBusy(false);
      }
    }
  };

  const getInitials = (name: string) =>
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'TM';

  const resolveStaffPhoto = (member: { email: string; role: string; avatarUrl?: string }) => {
    if (member.avatarUrl) return member.avatarUrl;
    const normalized = member.email.trim().toLowerCase();
    const matchedCloud = cloudUsers.find((u) => u.email.trim().toLowerCase() === normalized);
    if (matchedCloud?.photoURL) return matchedCloud.photoURL;
    if (userProfile?.email && userProfile.email.trim().toLowerCase() === normalized) {
      return userProfile.photoURL;
    }
    if (member.role === 'Store Owner' && isStoreOwner && userProfile?.photoURL) {
      return userProfile.photoURL;
    }
    return undefined;
  };

  const handleStaffPhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !avatarTargetStaffId) return;
    const target = staff.find((s) => s.id === avatarTargetStaffId);
    if (!target) return;

    setUploadingAvatarId(target.id);
    try {
      const dataUrl = await processAdminAvatarFile(file);
      updateStaffAvatar(target.id, dataUrl);

      // Sync with matching Firebase Cloud user profile (keeps Sidebar & Team Chat in sync)
      const normalized = target.email.trim().toLowerCase();
      const matchedCloud = cloudUsers.find((u) => u.email.trim().toLowerCase() === normalized);
      if (matchedCloud) {
        await updateCloudUserPhoto(matchedCloud.uid, dataUrl);
      } else if (
        (userProfile?.email && userProfile.email.trim().toLowerCase() === normalized) ||
        (target.role === 'Store Owner' && isStoreOwner)
      ) {
        await updateOwnProfilePhoto(dataUrl);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not upload profile photo');
    } finally {
      setUploadingAvatarId(null);
      setAvatarTargetStaffId(null);
    }
  };

  const handleNewStaffPhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await processAdminAvatarFile(file);
      setNewStaffAvatarUrl(dataUrl);
      showToast('Staff profile photo ready — click + Add Staff to save');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not process staff photo');
    }
  };

  const handleCloudUserPhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !avatarTargetCloudUid) return;
    const targetAccount = cloudUsers.find((u) => u.uid === avatarTargetCloudUid);
    if (!targetAccount) return;

    setUploadingAvatarId(targetAccount.uid);
    try {
      const dataUrl = await processAdminAvatarFile(file);
      await updateCloudUserPhoto(targetAccount.uid, dataUrl);

      // Keep matching Team Accounts row in sync as well
      const normalized = targetAccount.email.trim().toLowerCase();
      const matchingStaff = staff.find(
        (s) =>
          s.email.trim().toLowerCase() === normalized ||
          (targetAccount.role === 'Store Owner' && s.role === 'Store Owner')
      );
      if (matchingStaff) {
        updateStaffAvatar(matchingStaff.id, dataUrl);
      } else {
        showToast(`Updated profile photo for ${targetAccount.displayName}`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update cloud profile photo');
    } finally {
      setUploadingAvatarId(null);
      setAvatarTargetCloudUid(null);
    }
  };

  const previewRadius = `${getCardRadiusPx(theme)}px`;

  const previewIconClass =
    theme.iconStyle === 'rounded'
      ? 'material-symbols-rounded'
      : theme.iconStyle === 'filled'
        ? 'material-symbols-outlined material-symbols-filled'
        : 'material-symbols-outlined';

  return (
    <div className="flex flex-col gap-gutter-xl">
      {/* Top Tabs */}
      <div className="rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-light-outline-variant/60 flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-md bg-light-surface-container-low border border-light-outline-variant/50">
          {(
            [
              { id: 'theme', label: 'Landing Page Theme & Branding', icon: 'palette' },
              { id: 'roles', label: 'Owner Role & Tool Controls', icon: 'admin_panel_settings' },
              { id: 'pos', label: 'Store, Tax & POS Rules', icon: 'tune' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded-sm font-label text-label-md transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                {t.icon}
              </span>
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setActiveModule('storefront-preview')}
          className="inline-flex items-center gap-1.5 px-gutter-lg py-gutter-sm rounded-full bg-light-secondary text-light-on-secondary font-label text-label-md hover:opacity-90"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            web
          </span>
          <span>Open Live Storefront Preview</span>
        </button>
      </div>

      {/* TAB 1: LANDING PAGE THEME, CAROUSEL SCHEDULER, EVENT MEDIA & BRANDING */}
      {tab === 'theme' && (
        <div className="flex flex-col gap-gutter-xl">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
            <div className="lg:col-span-7 flex flex-col gap-gutter-xl">
            {/* MEDIA SIZE & FORMAT GUIDELINES COMMENT CARD */}
            <section className="rounded-lg bg-info-container/45 border border-info/30 p-gutter-lg flex flex-col gap-2.5">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-md bg-info text-on-info flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    photo_size_select_large
                  </span>
                </div>
                <div>
                  <h3 className="font-title text-title-md text-light-on-surface">
                    Image &amp; Video Size Guidelines (Admin Upload Note)
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Follow these recommended dimensions so every banner and event reel looks crisp with zero cropping confusion:
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-body-sm">
                <div className="rounded-md bg-light-surface-container-lowest/90 border border-light-outline-variant/50 px-3 py-2 flex items-start gap-2">
                  <span className="material-symbols-outlined text-body-md text-light-primary mt-0.5">
                    view_carousel
                  </span>
                  <div>
                    <p className="font-label text-label-md text-light-on-surface">Hero Carousel Banner</p>
                    <p className="text-label-sm text-light-on-surface-variant">
                      <strong>1920 × 820 px</strong> or <strong>1280 × 720 px</strong> (16:9 Landscape) · PNG/JPEG · Max 10 MB
                    </p>
                  </div>
                </div>
                <div className="rounded-md bg-light-surface-container-lowest/90 border border-light-outline-variant/50 px-3 py-2 flex items-start gap-2">
                  <span className="material-symbols-outlined text-body-md text-light-secondary mt-0.5">
                    slow_motion_video
                  </span>
                  <div>
                    <p className="font-label text-label-md text-light-on-surface">Event Slow-Mo Video Clip</p>
                    <p className="text-label-sm text-light-on-surface-variant">
                      <strong>720p–1080p (16:9)</strong> · MP4 / WebM / MOV · <strong>5–15 sec</strong> · Max 25 MB
                    </p>
                  </div>
                </div>
                <div className="rounded-md bg-light-surface-container-lowest/90 border border-light-outline-variant/50 px-3 py-2 flex items-start gap-2">
                  <span className="material-symbols-outlined text-body-md text-success mt-0.5">
                    celebration
                  </span>
                  <div>
                    <p className="font-label text-label-md text-light-on-surface">Event Showcase Photos</p>
                    <p className="text-label-sm text-light-on-surface-variant">
                      <strong>1200 × 900 px</strong> (4:3) or <strong>1280 × 720 px</strong> (16:9) · PNG/JPEG · Max 10 MB
                    </p>
                  </div>
                </div>
                <div className="rounded-md bg-light-surface-container-lowest/90 border border-light-outline-variant/50 px-3 py-2 flex items-start gap-2">
                  <span className="material-symbols-outlined text-body-md text-warning mt-0.5">
                    verified
                  </span>
                  <div>
                    <p className="font-label text-label-md text-light-on-surface">Brand Logo &amp; Overlay</p>
                    <p className="text-label-sm text-light-on-surface-variant">
                      <strong>400 × 400 px</strong> (1:1 Square Transparent PNG) · Luxury overlay auto-enhances any photo
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* CINEMATIC HERO CAROUSEL & AUTO-SCHEDULE MANAGER */}
            <section className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col gap-gutter-lg">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                      burst_mode
                    </span>
                  </div>
                  <div>
                    <h2 className="font-title text-title-lg text-light-on-surface">
                      Cinematic Hero Carousel &amp; Auto-Scheduler
                    </h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Upload multiple hero images that smoothly crossfade with Ken Burns zoom, professional overlay, and automatic Date &amp; Time scheduling.
                    </p>
                  </div>
                </div>

                <div>
                  <input
                    ref={heroUploadRef}
                    type="file"
                    multiple
                    accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                    onChange={(e) => void handleAddHeroSlides(e)}
                    className="hidden"
                  />
                  <input
                    ref={heroReplaceRef}
                    type="file"
                    accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                    onChange={(e) => void handleReplaceHeroSlideImage(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isUploadingHero}
                    onClick={() => heroUploadRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                      add_photo_alternate
                    </span>
                    <span>{isUploadingHero ? 'Compressing...' : 'Upload Image'}</span>
                  </button>
                </div>
              </div>

              {/* Add Hero Slide via External CDN URL (Zero Firebase Storage) */}
              <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant/60 p-3 flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-label text-label-sm text-light-on-surface flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px] text-light-primary">
                      link
                    </span>
                    Add Hero Slide via Image URL (Zero Firebase Space)
                  </span>
                  <span className="text-[10px] text-light-on-surface-variant">
                    Cloudinary · Cloudflare R2 · ImageKit · ImgBB · /images/... (No Google Drive)
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={newHeroImageUrl}
                    onChange={(e) => setNewHeroImageUrl(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddHeroSlideByUrl();
                      }
                    }}
                    placeholder="https://res.cloudinary.com/... or https://pub-xxx.r2.dev/... or https://ik.imagekit.io/..."
                    className="flex-1 min-w-0 h-9 px-3 rounded-md border border-light-outline-variant bg-white font-mono text-[11px] text-light-on-surface focus:outline-none focus:border-light-primary"
                  />
                  <button
                    type="button"
                    onClick={handleAddHeroSlideByUrl}
                    className="h-9 px-4 rounded-md bg-light-primary text-light-on-primary font-label text-label-sm hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    + Add URL Slide
                  </button>
                </div>
              </div>

              {/* Professional Overlay & Transition Settings */}
              <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant/50 p-gutter-md flex flex-col gap-gutter-md">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <div>
                    <label className="block font-label text-label-sm mb-1.5">
                      Professional Cinematic Overlay Style
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {HERO_OVERLAY_PRESETS.map((preset) => {
                        const selected = overlayPreset === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() =>
                              applyThemeAndSync((prev) => ({
                                ...prev,
                                heroOverlayPreset: preset.id,
                              }))
                            }
                            className={`text-left px-2.5 py-2 rounded-md border flex items-center gap-2 transition-all ${
                              selected
                                ? 'border-light-primary bg-light-surface-container-lowest ring-1 ring-light-primary'
                                : 'border-light-outline-variant/60 bg-light-surface-bright hover:border-light-primary/60'
                            }`}
                          >
                            <span
                              className="w-5 h-5 rounded-full shrink-0 border border-black/15"
                              style={{ background: preset.swatch }}
                            />
                            <span className="font-label text-label-sm leading-tight truncate">
                              {preset.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-col justify-between gap-2">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-label text-label-sm">Overlay Richness</label>
                        <span className="font-mono text-label-sm text-light-primary font-semibold">
                          {overlayOpacity}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={40}
                        max={88}
                        value={overlayOpacity}
                        onChange={(e) =>
                          applyThemeAndSync((prev) => ({
                            ...prev,
                            heroOverlayOpacity: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-light-primary cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="block font-label text-label-sm mb-1">
                        Auto-Transition Speed
                      </label>
                      <div className="grid grid-cols-4 gap-1">
                        {[4, 6, 8, 10].map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            onClick={() =>
                              applyThemeAndSync((prev) => ({
                                ...prev,
                                heroAutoplaySeconds: sec,
                              }))
                            }
                            className={`py-1 rounded-sm font-mono text-label-sm border ${
                              autoplaySeconds === sec
                                ? 'bg-light-primary text-light-on-primary border-light-primary'
                                : 'bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant'
                            }`}
                          >
                            {sec}s
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Uploaded Slides Compact Confirmation Cards */}
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-label-sm text-light-on-surface-variant">
                  <span>
                    Uploaded Carousel Images ({heroSlides.length}) — HD compression cuts memory automatically (JPEG &amp; PNG both supported)
                  </span>
                  <span className="font-mono">
                    {liveSlideCount} Live · {scheduledSlideCount} Scheduled
                  </span>
                </div>

                {heroSlides.length === 0 && (
                  <div className="rounded-md border border-dashed border-light-outline-variant p-6 text-center text-body-sm text-light-on-surface-variant">
                    No carousel images yet. Choose Upload JPEG or Upload PNG (1920×820 px recommended) to start the cinematic slideshow.
                  </div>
                )}

                {heroSlides.map((slide, idx) => {
                  const status = getSlideScheduleStatus(slide, scheduleClock);
                  const statusChip =
                    status === 'live'
                      ? 'bg-success-container text-on-success-container'
                      : status === 'scheduled'
                        ? 'bg-warning-container text-on-warning-container'
                        : status === 'expired'
                          ? 'bg-light-error-container text-light-on-error-container'
                          : 'bg-light-surface-container-high text-light-on-surface-variant';
                  const statusLabel =
                    status === 'live'
                      ? 'Live Now'
                      : status === 'scheduled'
                        ? 'Scheduled'
                        : status === 'expired'
                          ? 'Ended'
                          : 'Paused';

                  return (
                    <div
                      key={slide.id}
                      className="rounded-md border border-light-outline-variant/70 bg-light-surface-bright p-3 flex flex-col gap-3"
                    >
                      <div className="flex flex-col sm:flex-row items-start gap-3">
                        {/* Compact Thumbnail Confirmation WITH Live Professional Overlay */}
                        <div className="relative w-full sm:w-32 h-20 rounded-md overflow-hidden border border-light-outline-variant/60 shrink-0 bg-black">
                          {slide.imageUrl ? (
                            <img
                              src={slide.imageUrl}
                              alt={slide.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center bg-light-surface-container-high text-light-on-surface-variant px-2 text-center">
                              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                image_not_supported
                              </span>
                              <span className="text-[9px] font-medium leading-tight">
                                Re-upload image
                              </span>
                            </div>
                          )}
                          <div
                            className="absolute inset-0 pointer-events-none"
                            style={{
                              background: buildOverlayGradient(
                                overlayPreset,
                                overlayOpacity,
                                theme.primaryColor,
                                theme.secondaryColor
                              ),
                            }}
                          />
                          <span className="absolute bottom-1 left-1.5 text-[9px] font-semibold text-white/95 drop-shadow">
                            #{idx + 1} Confirmed
                          </span>
                        </div>

                        {/* Slide Editable Fields & Actions */}
                        <div className="flex-1 min-w-0 w-full flex flex-col gap-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${statusChip}`}>
                                {statusLabel}
                              </span>
                              {slide.metaInfo && (
                                <span className="font-mono text-[10px] text-light-on-surface-variant">
                                  {slide.metaInfo.replace(/^JPEG\s*·\s*1280×720px/, 'JPEG/PNG · 1280×720px')}
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveHeroSlide(idx, -1)}
                                title="Move slide earlier"
                                className="p-1 rounded border border-light-outline-variant/70 bg-light-surface-container-lowest disabled:opacity-35 hover:bg-light-surface-container-low cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-[16px]">arrow_upward</span>
                              </button>
                              <button
                                type="button"
                                disabled={idx === heroSlides.length - 1}
                                onClick={() => moveHeroSlide(idx, 1)}
                                title="Move slide later"
                                className="p-1 rounded border border-light-outline-variant/70 bg-light-surface-container-lowest disabled:opacity-35 hover:bg-light-surface-container-low cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-[16px]">arrow_downward</span>
                              </button>
                              <button
                                type="button"
                                disabled={isUploadingHero}
                                onClick={() => {
                                  setReplacingSlideId(slide.id);
                                  heroReplaceRef.current?.click();
                                }}
                                title="Upload JPEG or PNG image for this slide"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm hover:border-light-primary disabled:opacity-50 cursor-pointer whitespace-nowrap"
                              >
                                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                  upload
                                </span>
                                Upload Image
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteHeroSlide(slide.id)}
                                className="inline-flex items-center gap-0.5 px-2 py-1 rounded border border-light-error/40 text-light-error bg-light-error-container/30 font-label text-label-sm hover:bg-light-error-container/60 cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-[14px]">delete</span>
                                Delete
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={slide.title}
                              onChange={(e) => updateHeroSlide(slide.id, { title: e.target.value })}
                              placeholder="Slide Headline"
                              className="px-2.5 py-1.5 rounded-sm border border-light-outline-variant/80 bg-light-surface-container-lowest font-body text-body-sm"
                            />
                            <input
                              type="text"
                              value={slide.badgeText ?? ''}
                              onChange={(e) => updateHeroSlide(slide.id, { badgeText: e.target.value })}
                              placeholder="Top Badge (e.g. Festive Offer)"
                              className="px-2.5 py-1.5 rounded-sm border border-light-outline-variant/80 bg-light-surface-container-lowest font-body text-body-sm"
                            />
                          </div>

                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5">
                            <input
                              type="url"
                              value={heroSlideUrlDrafts[slide.id] ?? ''}
                              onChange={(e) =>
                                setHeroSlideUrlDrafts((prev) => ({
                                  ...prev,
                                  [slide.id]: e.target.value,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleApplyHeroSlideUrl(slide.id);
                                }
                              }}
                              placeholder="Replace with Image URL (Cloudinary / R2 / ImageKit — no Google Drive)"
                              className="flex-1 min-w-0 h-8 px-2.5 rounded-sm border border-light-outline-variant/80 bg-light-surface-container-lowest font-mono text-[10.5px] focus:outline-none focus:border-light-primary"
                            />
                            <button
                              type="button"
                              onClick={() => handleApplyHeroSlideUrl(slide.id)}
                              className="h-8 px-3 rounded-sm border border-light-primary text-light-primary bg-light-surface-container-lowest font-label text-[11px] font-semibold hover:bg-light-primary hover:text-light-on-primary transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Apply URL
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setHeroPickerSlideId(slide.id);
                                setMediaPickerTarget('hero-slide-photo');
                              }}
                              title="Pick from Central Cloud Media Library"
                              className="h-8 px-2.5 rounded-sm border border-light-outline-variant bg-[#fffaf4] text-light-on-surface font-label text-[11px] font-semibold inline-flex items-center justify-center gap-1 hover:border-light-primary hover:text-light-primary transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <span
                                className="material-symbols-outlined text-[14px]"
                                aria-hidden="true"
                              >
                                perm_media
                              </span>
                              <span>Library</span>
                            </button>
                          </div>

                          {/* Active & Date/Time Auto-Schedule Row */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-light-outline-variant/40">
                            <div className="flex flex-wrap items-center gap-4">
                              <label className="inline-flex items-center gap-1.5 cursor-pointer text-label-sm">
                                <input
                                  type="checkbox"
                                  checked={slide.active}
                                  onChange={(e) =>
                                    updateHeroSlide(slide.id, { active: e.target.checked })
                                  }
                                  className="w-3.5 h-3.5 accent-light-primary"
                                />
                                <span>Enabled</span>
                              </label>
                              <label className="inline-flex items-center gap-1.5 cursor-pointer text-label-sm text-light-primary">
                                <input
                                  type="checkbox"
                                  checked={Boolean(slide.scheduleEnabled)}
                                  onChange={(e) =>
                                    updateHeroSlide(slide.id, {
                                      scheduleEnabled: e.target.checked,
                                      scheduleStart:
                                        e.target.checked && !slide.scheduleStart
                                          ? new Date(Date.now() + 60 * 60 * 1000)
                                              .toISOString()
                                              .slice(0, 16)
                                          : slide.scheduleStart,
                                    })
                                  }
                                  className="w-3.5 h-3.5 accent-light-primary"
                                />
                                <span className="inline-flex items-center gap-1">
                                  <span className="material-symbols-outlined text-[14px]">
                                    event_available
                                  </span>
                                  Auto-Schedule Date &amp; Time
                                </span>
                              </label>
                            </div>
                          </div>

                          {slide.scheduleEnabled && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-sm bg-light-surface-container-low p-2 border border-light-outline-variant/50">
                              <div>
                                <label className="block text-[10px] font-label text-light-on-surface-variant mb-0.5">
                                  Auto Go-Live Date &amp; Time
                                </label>
                                <input
                                  type="datetime-local"
                                  value={slide.scheduleStart ?? ''}
                                  onChange={(e) =>
                                    updateHeroSlide(slide.id, { scheduleStart: e.target.value })
                                  }
                                  className="w-full px-2 py-1 rounded-sm border border-light-outline-variant bg-light-surface-container-lowest font-mono text-[11px]"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-label text-light-on-surface-variant mb-0.5">
                                  Auto End Date &amp; Time (Optional)
                                </label>
                                <input
                                  type="datetime-local"
                                  value={slide.scheduleEnd ?? ''}
                                  onChange={(e) =>
                                    updateHeroSlide(slide.id, { scheduleEnd: e.target.value })
                                  }
                                  className="w-full px-2 py-1 rounded-sm border border-light-outline-variant bg-light-surface-container-lowest font-mono text-[11px]"
                                />
                              </div>
                              <p className="sm:col-span-2 text-[10px] text-light-on-surface-variant">
                                Auto-switches on Landing Page:{' '}
                                <strong>{formatScheduleStamp(slide.scheduleStart)}</strong> →{' '}
                                <strong>{formatScheduleStamp(slide.scheduleEnd)}</strong>
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* EVENT PAGE PHOTOS & GALLERY (PHOTO-ONLY WITH FULL RE-EDIT) */}
            <section className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col gap-gutter-lg">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    photo_library
                  </span>
                </div>
                <div>
                  <h2 className="font-title text-title-lg text-light-on-surface">
                    Event Page Photos &amp; Gallery
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Add and edit high-resolution event photos for the Landing Page &amp; Events Gallery. Promo videos are managed separately in the Advertisement section below.
                  </p>
                </div>
              </div>

              <form
                onSubmit={handleCreateLandingEventMedia}
                className="rounded-md bg-light-surface-container-low border border-light-outline-variant/60 p-gutter-md flex flex-col gap-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={evtTitle}
                    onChange={(e) => setEvtTitle(e.target.value)}
                    placeholder="Event Title (e.g. Royal Wedding Live Gelato Cart)"
                    className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                  />
                  <input
                    type="text"
                    value={evtVenue}
                    onChange={(e) => setEvtVenue(e.target.value)}
                    placeholder="Venue (e.g. Hindalco Lawn, Renukoot)"
                    className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                  />
                  <select
                    value={evtCategoryTag}
                    onChange={(e) => setEvtCategoryTag(e.target.value)}
                    className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                  >
                    <option value="Wedding">Wedding &amp; Reception</option>
                    <option value="Birthday">Birthday Party</option>
                    <option value="Anniversary">Anniversary Celebration</option>
                    <option value="Corporate">Corporate Event</option>
                    <option value="Carnival & School Fest">Carnival &amp; School Fest</option>
                    <option value="Mall Festival">Mall Festival</option>
                  </select>
                  <input
                    type="text"
                    value={evtGuestCount}
                    onChange={(e) => setEvtGuestCount(e.target.value)}
                    placeholder="Guests (e.g. 250 Guests)"
                    className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                  />
                </div>
                <input
                  type="text"
                  value={evtHighlights}
                  onChange={(e) => setEvtHighlights(e.target.value)}
                  placeholder="Setup Highlights (e.g. Illuminated Gelato Cart, Warm Waffle Bar & Pastel Balloon Arch)"
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                />

                {/* Event Photo Upload / URL / Library */}
                <div className="rounded-md border border-light-outline-variant/70 bg-light-surface-container-lowest p-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="font-label text-label-sm flex items-center gap-1">
                      <span className="material-symbols-outlined text-[16px] text-light-primary">
                        image
                      </span>
                      Event Photo (PNG/JPEG)
                    </span>
                    <span className="text-[10px] text-light-on-surface-variant">1200×900 px recommended</span>
                  </div>
                  <input
                    ref={evtPhotoInputRef}
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                    onChange={handleNewEventPhotoUpload}
                    className="hidden"
                  />
                  {evtPhotoUrl ? (
                    <div className="flex items-center gap-3">
                      <img
                        src={evtPhotoUrl}
                        alt="Event preview"
                        className="w-24 h-16 rounded object-cover border border-light-outline-variant"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-[10.5px] font-mono text-success truncate">{evtPhotoMeta}</p>
                        <div className="flex items-center gap-3 mt-1">
                          <button
                            type="button"
                            onClick={() => evtPhotoInputRef.current?.click()}
                            className="text-[11px] font-label text-light-primary hover:underline cursor-pointer"
                          >
                            Re-upload
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEvtPhotoUrl('');
                              setEvtPhotoMeta('');
                            }}
                            className="text-[11px] font-label text-light-error hover:underline cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isUploadingEvtMedia}
                      onClick={() => evtPhotoInputRef.current?.click()}
                      className="py-2.5 px-3 rounded-md border border-dashed border-light-outline-variant text-label-sm font-label hover:border-light-primary flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]">add_a_photo</span>
                      Upload Event Photo
                    </button>
                  )}
                  <div className="flex items-center gap-1.5 pt-1 border-t border-light-outline-variant/50">
                    <input
                      type="url"
                      value={evtPhotoUrlDraft}
                      onChange={(e) => setEvtPhotoUrlDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleApplyNewEventPhotoUrl();
                        }
                      }}
                      placeholder="Or Image URL (Cloudinary / ImageKit / R2)"
                      className="flex-1 min-w-0 h-8 px-2 rounded border border-light-outline-variant bg-white font-mono text-[10.5px] focus:outline-none focus:border-light-primary"
                    />
                    <button
                      type="button"
                      onClick={handleApplyNewEventPhotoUrl}
                      className="h-8 px-2.5 rounded border border-light-primary text-[10.5px] font-label font-semibold text-light-primary hover:bg-light-primary hover:text-light-on-primary transition-colors cursor-pointer shrink-0"
                    >
                      Use URL
                    </button>
                    <button
                      type="button"
                      onClick={() => setMediaPickerTarget('event-create-photo')}
                      title="Pick or upload Event Photo from Cloud Library"
                      className="h-8 px-2.5 rounded border border-light-outline-variant bg-[#fffaf4] text-[10.5px] font-label font-semibold text-light-on-surface hover:border-light-primary hover:text-light-primary transition-colors cursor-pointer shrink-0 inline-flex items-center gap-1"
                    >
                      <span className="material-symbols-outlined text-[14px]">perm_media</span>
                      <span>Library</span>
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  className="py-2.5 px-4 rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:opacity-90 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-body-lg">publish</span>
                  Publish Event Photo to Gallery
                </button>
              </form>

              {/* Photo-Only Live Event Page Gallery with Full Inline Edit */}
              <input
                ref={existingEvtPhotoRef}
                type="file"
                accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                onChange={handleReplaceExistingEventPhoto}
                className="hidden"
              />
              <input
                ref={editEvtPhotoInputRef}
                type="file"
                accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                onChange={handleEditEventPhotoUpload}
                className="hidden"
              />
              <div className="flex flex-col gap-2">
                <p className="font-label text-label-sm text-light-on-surface-variant">
                  Live Event Page Gallery ({organizedEvents.length})
                </p>
                {organizedEvents.map((ev) => {
                  const isEditing = editingEventId === ev.id;
                  return (
                    <div
                      key={ev.id}
                      className={`rounded-md border p-2.5 flex flex-col gap-2.5 transition-colors ${
                        isEditing
                          ? 'border-light-primary bg-[#fffaf5]'
                          : 'border-light-outline-variant/60 bg-light-surface-bright'
                      }`}
                    >
                      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="relative w-16 h-12 rounded overflow-hidden shrink-0 border border-light-outline-variant/60 bg-[#15130F]">
                            {ev.image?.trim() ? (
                              <img
                                src={ev.image}
                                alt={ev.title}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : null}
                          </div>
                          <div className="min-w-0">
                            <p className="font-title text-body-sm text-light-on-surface truncate">
                              {ev.title}
                            </p>
                            <p className="text-[11px] text-light-on-surface-variant truncate">
                              {ev.categoryTag} · {ev.venue} · {ev.guestCount}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleEventPublished(ev.id)}
                            className={`px-2 py-1 rounded-full text-[10px] font-semibold cursor-pointer ${
                              ev.published
                                ? 'bg-success-container text-on-success-container'
                                : 'bg-light-surface-container-high text-light-on-surface-variant'
                            }`}
                          >
                            {ev.published ? 'Live' : 'Hidden'}
                          </button>
                          <button
                            type="button"
                            onClick={() => (isEditing ? cancelEditEvent() : openEditEvent(ev))}
                            className={`px-2.5 py-1 rounded border text-[11px] font-label font-semibold transition-colors cursor-pointer inline-flex items-center gap-1 ${
                              isEditing
                                ? 'border-light-primary bg-light-primary text-light-on-primary'
                                : 'border-light-primary/60 text-light-primary hover:bg-light-primary/10'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[13px]">
                              {isEditing ? 'close' : 'edit'}
                            </span>
                            <span>{isEditing ? 'Cancel' : 'Edit'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setTargetEventIdForMedia(ev.id);
                              existingEvtPhotoRef.current?.click();
                            }}
                            className="px-2 py-1 rounded border border-light-outline-variant text-[11px] font-label hover:border-light-primary cursor-pointer"
                          >
                            Re-upload Photo
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteOrganizedEvent(ev.id)}
                            className="p-1 rounded text-light-error hover:bg-light-error-container/40 cursor-pointer"
                            title="Delete event"
                          >
                            <span className="material-symbols-outlined text-[16px]">delete</span>
                          </button>
                        </div>
                      </div>

                      {isEditing && (
                        <div className="pt-3 border-t border-light-outline-variant/60 flex flex-col gap-2.5">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={editEvtTitle}
                              onChange={(e) => setEditEvtTitle(e.target.value)}
                              placeholder="Event Title"
                              className="h-9 px-2.5 rounded border border-light-outline-variant bg-white font-body text-body-sm"
                            />
                            <input
                              type="text"
                              value={editEvtVenue}
                              onChange={(e) => setEditEvtVenue(e.target.value)}
                              placeholder="Venue"
                              className="h-9 px-2.5 rounded border border-light-outline-variant bg-white font-body text-body-sm"
                            />
                            <select
                              value={editEvtCategoryTag}
                              onChange={(e) => setEditEvtCategoryTag(e.target.value)}
                              className="h-9 px-2.5 rounded border border-light-outline-variant bg-white font-body text-body-sm"
                            >
                              <option value="Wedding">Wedding &amp; Reception</option>
                              <option value="Wedding Reception">Wedding Reception</option>
                              <option value="Birthday">Birthday Party</option>
                              <option value="Anniversary">Anniversary Celebration</option>
                              <option value="Anniversary Soirée">Anniversary Soirée</option>
                              <option value="Corporate">Corporate Event</option>
                              <option value="Corporate Event">Corporate Event</option>
                              <option value="Carnival & School Fest">Carnival &amp; School Fest</option>
                              <option value="Mall Festival">Mall Festival</option>
                            </select>
                            <input
                              type="text"
                              value={editEvtGuestCount}
                              onChange={(e) => setEditEvtGuestCount(e.target.value)}
                              placeholder="Guests (e.g. 250 Guests)"
                              className="h-9 px-2.5 rounded border border-light-outline-variant bg-white font-body text-body-sm"
                            />
                          </div>
                          <input
                            type="text"
                            value={editEvtHighlights}
                            onChange={(e) => setEditEvtHighlights(e.target.value)}
                            placeholder="Setup Highlights"
                            className="h-9 px-2.5 rounded border border-light-outline-variant bg-white font-body text-body-sm"
                          />

                          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 rounded border border-light-outline-variant/70 bg-white p-2">
                            {editEvtPhotoUrl && (
                              <img
                                src={editEvtPhotoUrl}
                                alt="Edit preview"
                                referrerPolicy="no-referrer"
                                className="w-16 h-11 rounded object-cover border border-light-outline-variant shrink-0"
                              />
                            )}
                            <div className="flex-1 min-w-[180px] flex flex-col gap-1">
                              <span className="text-[10px] font-mono text-light-on-surface-variant truncate">
                                {editEvtPhotoMeta || 'Event Photo'}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="url"
                                  value={editEvtPhotoUrlDraft}
                                  onChange={(e) => setEditEvtPhotoUrlDraft(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleApplyEditEventPhotoUrl();
                                    }
                                  }}
                                  placeholder="Paste new Photo URL (Cloudinary / ImageKit)"
                                  className="flex-1 min-w-0 h-8 px-2 rounded border border-light-outline-variant bg-white font-mono text-[10.5px]"
                                />
                                <button
                                  type="button"
                                  onClick={handleApplyEditEventPhotoUrl}
                                  className="h-8 px-2 rounded border border-light-primary text-[10.5px] font-label font-semibold text-light-primary hover:bg-light-primary/10 cursor-pointer shrink-0"
                                >
                                  Use URL
                                </button>
                                <button
                                  type="button"
                                  onClick={() => editEvtPhotoInputRef.current?.click()}
                                  className="h-8 px-2 rounded border border-light-outline-variant text-[10.5px] font-label hover:border-light-primary cursor-pointer shrink-0"
                                >
                                  Upload
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setMediaPickerTarget('event-edit-photo')}
                                  className="h-8 px-2 rounded border border-light-outline-variant bg-[#fffaf4] text-[10.5px] font-label font-semibold hover:border-light-primary cursor-pointer shrink-0 inline-flex items-center gap-1"
                                >
                                  <span className="material-symbols-outlined text-[13px]">perm_media</span>
                                  Library
                                </button>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={cancelEditEvent}
                              className="px-3.5 py-1.5 rounded-full border border-light-outline-variant text-[11px] font-label hover:bg-light-surface-container-low cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveEditedEvent(ev)}
                              className="px-4 py-1.5 rounded-full bg-light-primary text-light-on-primary text-[11px] font-label font-semibold hover:opacity-90 cursor-pointer inline-flex items-center gap-1"
                            >
                              <span className="material-symbols-outlined text-[14px]">check</span>
                              Save Changes
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* DEDICATED ADVERTISEMENT VIDEOS & PROMO REELS */}
            <section className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-secondary/35 shadow-sm flex flex-col gap-gutter-lg">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-md bg-light-secondary text-light-on-secondary flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                      movie
                    </span>
                  </div>
                  <div>
                    <h2 className="font-title text-title-lg text-light-on-surface">
                      Advertisement Videos &amp; Promo Reels
                    </h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Showcase featured video ads with full details &amp; CTA buttons in a dedicated cinema band right below the Events section on both the Home Page and Events Page.
                    </p>
                  </div>
                </div>
                {adEditingId && (
                  <button
                    type="button"
                    onClick={resetAdForm}
                    className="px-3 py-1.5 rounded-full border border-light-outline-variant text-[11px] font-label hover:bg-light-surface-container-low cursor-pointer"
                  >
                    Cancel Editing
                  </button>
                )}
              </div>

              <form
                onSubmit={handleSaveAdvertisement}
                className="rounded-md bg-[#faf3ec] border border-light-secondary/25 p-gutter-md flex flex-col gap-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_200px] gap-2">
                  <input
                    type="text"
                    value={adTitle}
                    onChange={(e) => setAdTitle(e.target.value)}
                    placeholder="Advertisement Title (e.g. Grand Summer Gelato Carnival)"
                    className="px-3 py-2 rounded-md border border-light-outline-variant bg-white font-body text-body-sm"
                  />
                  <select
                    value={adBadge}
                    onChange={(e) => setAdBadge(e.target.value)}
                    className="px-3 py-2 rounded-md border border-light-outline-variant bg-white font-body text-body-sm"
                  >
                    <option value="Featured Ad">Featured Ad</option>
                    <option value="Event Promo">Event Promo</option>
                    <option value="New Launch">New Launch</option>
                    <option value="Seasonal Offer">Seasonal Offer</option>
                    <option value="Grand Celebration">Grand Celebration</option>
                  </select>
                </div>

                <textarea
                  rows={2}
                  value={adDescription}
                  onChange={(e) => setAdDescription(e.target.value)}
                  placeholder="Advertisement Details / Subtitle (shown beside the video on Home & Events pages)"
                  className="px-3 py-2 rounded-md border border-light-outline-variant bg-white font-body text-body-sm"
                />

                {/* Dual Upload Boxes: Main Ad Video + Optional Poster/Cover Image */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-md border border-light-outline-variant/80 bg-white p-3 flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="font-label text-label-sm flex items-center gap-1">
                        <span className="material-symbols-outlined text-[16px] text-light-secondary">
                          videocam
                        </span>
                        Advertisement Video (Required)
                      </span>
                      <span className="text-[10px] text-light-on-surface-variant">MP4/WebM · Normal Speed</span>
                    </div>
                    <input
                      ref={adVideoInputRef}
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                      onChange={handleAdVideoUpload}
                      className="hidden"
                    />
                    {adVideoUrl ? (
                      <div className="flex flex-col gap-1.5">
                        <SlowMoVideoPlayer
                          src={adVideoUrl}
                          poster={adPosterUrl || undefined}
                          playbackRate={1.0}
                          className="h-24 w-full rounded"
                          compact
                        />
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="font-mono text-success truncate">{adVideoMeta}</span>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => adVideoInputRef.current?.click()}
                              className="font-label text-light-primary hover:underline cursor-pointer"
                            >
                              Replace
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setAdVideoUrl('');
                                setAdVideoMeta('');
                              }}
                              className="font-label text-light-error hover:underline cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isUploadingAdMedia}
                        onClick={() => adVideoInputRef.current?.click()}
                        className="py-2.5 px-3 rounded-md border border-dashed border-light-secondary/60 text-light-secondary text-label-sm font-label hover:bg-light-secondary-container/25 flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]">video_call</span>
                        Upload Video Clip
                      </button>
                    )}

                    <div className="flex items-center gap-1.5 pt-1 border-t border-light-outline-variant/50">
                      <input
                        type="url"
                        value={adVideoUrlDraft}
                        onChange={(e) => setAdVideoUrlDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleApplyAdVideoUrl();
                          }
                        }}
                        placeholder="Or Direct Video URL (.mp4/.webm · Cloudinary/ImageKit)"
                        className="flex-1 min-w-0 h-8 px-2 rounded border border-light-outline-variant bg-white font-mono text-[10px]"
                      />
                      <button
                        type="button"
                        onClick={handleApplyAdVideoUrl}
                        className="h-8 px-2 rounded border border-light-secondary text-[10.5px] font-label font-semibold text-light-secondary hover:bg-light-secondary hover:text-light-on-secondary transition-colors cursor-pointer shrink-0"
                      >
                        Use URL
                      </button>
                      <button
                        type="button"
                        onClick={() => setMediaPickerTarget('ad-video')}
                        className="h-8 px-2 rounded border border-light-outline-variant bg-[#fffaf4] text-[10.5px] font-label font-semibold hover:border-light-secondary cursor-pointer shrink-0 inline-flex items-center gap-1"
                      >
                        <span className="material-symbols-outlined text-[14px]">perm_media</span>
                        Library
                      </button>
                    </div>
                  </div>

                  <div className="rounded-md border border-light-outline-variant/80 bg-white p-3 flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="font-label text-label-sm flex items-center gap-1">
                        <span className="material-symbols-outlined text-[16px] text-light-primary">
                          image
                        </span>
                        Cover Poster (Optional)
                      </span>
                      <span className="text-[10px] text-light-on-surface-variant">16:9 Thumbnail</span>
                    </div>
                    <input
                      ref={adPosterInputRef}
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                      onChange={handleAdPosterUpload}
                      className="hidden"
                    />
                    {adPosterUrl ? (
                      <div className="flex items-center gap-2.5">
                        <img
                          src={adPosterUrl}
                          alt="Poster preview"
                          referrerPolicy="no-referrer"
                          className="w-24 h-16 rounded object-cover border border-light-outline-variant"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-[10px] font-mono text-success truncate">{adPosterMeta}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <button
                              type="button"
                              onClick={() => adPosterInputRef.current?.click()}
                              className="text-[11px] font-label text-light-primary hover:underline cursor-pointer"
                            >
                              Replace
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setAdPosterUrl('');
                                setAdPosterMeta('');
                              }}
                              className="text-[11px] font-label text-light-error hover:underline cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isUploadingAdMedia}
                        onClick={() => adPosterInputRef.current?.click()}
                        className="py-2.5 px-3 rounded-md border border-dashed border-light-outline-variant text-label-sm font-label hover:border-light-primary flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]">add_photo_alternate</span>
                        Upload Poster Thumbnail
                      </button>
                    )}

                    <div className="flex items-center gap-1.5 pt-1 border-t border-light-outline-variant/50">
                      <input
                        type="url"
                        value={adPosterUrlDraft}
                        onChange={(e) => setAdPosterUrlDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleApplyAdPosterUrl();
                          }
                        }}
                        placeholder="Or Cover Image URL"
                        className="flex-1 min-w-0 h-8 px-2 rounded border border-light-outline-variant bg-white font-mono text-[10px]"
                      />
                      <button
                        type="button"
                        onClick={handleApplyAdPosterUrl}
                        className="h-8 px-2 rounded border border-light-primary text-[10.5px] font-label font-semibold text-light-primary hover:bg-light-primary hover:text-light-on-primary transition-colors cursor-pointer shrink-0"
                      >
                        Use URL
                      </button>
                      <button
                        type="button"
                        onClick={() => setMediaPickerTarget('ad-poster')}
                        className="h-8 px-2 rounded border border-light-outline-variant bg-[#fffaf4] text-[10.5px] font-label font-semibold hover:border-light-primary cursor-pointer shrink-0 inline-flex items-center gap-1"
                      >
                        <span className="material-symbols-outlined text-[14px]">perm_media</span>
                        Library
                      </button>
                    </div>
                  </div>
                </div>

                {/* Optional CTA Button */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={adCtaLabel}
                    onChange={(e) => setAdCtaLabel(e.target.value)}
                    placeholder="CTA Button Label (optional, e.g. Book Event Setup)"
                    className="px-3 py-2 rounded-md border border-light-outline-variant bg-white font-body text-body-sm"
                  />
                  <input
                    type="text"
                    value={adCtaHref}
                    onChange={(e) => setAdCtaHref(e.target.value)}
                    placeholder="Button Link (e.g. /catering, /offers, /menu, or https://...)"
                    className="px-3 py-2 rounded-md border border-light-outline-variant bg-white font-mono text-[11px]"
                  />
                </div>

                <button
                  type="submit"
                  className="py-2.5 px-4 rounded-full bg-light-secondary text-light-on-secondary font-label text-label-md hover:opacity-90 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-body-lg">
                    {adEditingId ? 'save' : 'publish'}
                  </span>
                  {adEditingId
                    ? 'Save Advertisement Changes'
                    : 'Publish Advertisement to Home & Events Pages'}
                </button>
              </form>

              {/* Saved Advertisement Videos List */}
              <div className="flex flex-col gap-2">
                <p className="font-label text-label-sm text-light-on-surface-variant">
                  Published Advertisement Videos ({adVideos.length})
                </p>
                {adVideos.length === 0 ? (
                  <div className="rounded-md border border-dashed border-light-outline-variant/80 bg-light-surface-container-low/60 p-4 text-center text-body-sm text-light-on-surface-variant">
                    No advertisement videos published yet. Add your first promo reel above — it will automatically appear in a dedicated cinema showcase right below the Events section on both the Home Page and Events Page.
                  </div>
                ) : (
                  adVideos.map((ad) => (
                    <div
                      key={ad.id}
                      className={`rounded-md border p-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 ${
                        adEditingId === ad.id
                          ? 'border-light-secondary bg-[#faf3ec]'
                          : 'border-light-outline-variant/60 bg-light-surface-bright'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="relative w-20 h-12 rounded overflow-hidden shrink-0 border border-light-outline-variant/60 bg-black">
                          {ad.posterUrl?.trim() ? (
                            <img
                              src={ad.posterUrl}
                              alt={ad.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <video
                              src={ad.videoUrl}
                              muted
                              playsInline
                              preload="metadata"
                              className="w-full h-full object-cover"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-title text-body-sm text-light-on-surface truncate">
                            {ad.title}
                          </p>
                          <p className="text-[11px] text-light-on-surface-variant truncate">
                            {ad.badge || 'Featured Ad'}
                            {ad.ctaLabel ? ` · CTA: ${ad.ctaLabel}` : ''}
                            {ad.videoMeta ? ` · ${ad.videoMeta}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleAdPublished(ad.id)}
                          className={`px-2 py-1 rounded-full text-[10px] font-semibold cursor-pointer ${
                            ad.published
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-light-surface-container-high text-light-on-surface-variant'
                          }`}
                        >
                          {ad.published ? 'Live' : 'Hidden'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditAd(ad)}
                          className="px-2.5 py-1 rounded border border-light-secondary/60 text-light-secondary text-[11px] font-label font-semibold hover:bg-light-secondary/10 cursor-pointer inline-flex items-center gap-1"
                        >
                          <span className="material-symbols-outlined text-[13px]">edit</span>
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAdvertisement(ad.id)}
                          className="p-1 rounded text-light-error hover:bg-light-error-container/40 cursor-pointer"
                          title="Delete advertisement video"
                        >
                          <span className="material-symbols-outlined text-[16px]">delete</span>
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Shared Cloud Media Library Drawer */}
              <CentralMediaUploadDrawer
                open={mediaPickerTarget !== null}
                onClose={() => {
                  setMediaPickerTarget(null);
                  setHeroPickerSlideId(null);
                }}
                kindFilter={mediaPickerTarget === 'ad-video' ? 'video' : 'image'}
                title={
                  mediaPickerTarget === 'ad-video'
                    ? 'Select or Upload Advertisement Video'
                    : mediaPickerTarget === 'ad-poster'
                      ? 'Select or Upload Ad Cover Poster'
                      : mediaPickerTarget === 'event-edit-photo'
                        ? 'Replace Event Photo from Cloud Library'
                        : mediaPickerTarget === 'hero-slide-photo'
                          ? 'Replace Hero Banner Slide from Cloud Library'
                          : 'Select or Upload Event Photo'
                }
                onSelectUrl={(url, rec) => {
                  if (mediaPickerTarget === 'ad-video') {
                    setAdVideoUrl(url);
                    setAdVideoMeta(`${rec.provider} · Media Library`);
                    setAdVideoUrlDraft('');
                    showToast('Advertisement video selected from Cloud Media Library');
                  } else if (mediaPickerTarget === 'ad-poster') {
                    setAdPosterUrl(url);
                    setAdPosterMeta(`${rec.provider} · Media Library`);
                    setAdPosterUrlDraft('');
                    showToast('Cover poster selected from Cloud Media Library');
                  } else if (mediaPickerTarget === 'event-edit-photo') {
                    setEditEvtPhotoUrl(url);
                    setEditEvtPhotoMeta(`${rec.provider} · Media Library`);
                    setEditEvtPhotoUrlDraft('');
                    showToast('Event photo updated — click Save Changes');
                  } else if (mediaPickerTarget === 'hero-slide-photo' && heroPickerSlideId) {
                    updateHeroSlide(heroPickerSlideId, {
                      imageUrl: url,
                      metaInfo: `${rec.provider} · Media Library`,
                    });
                    setHeroSlideUrlDrafts((prev) => ({ ...prev, [heroPickerSlideId]: '' }));
                    setHeroPickerSlideId(null);
                    showToast('Hero banner slide updated from Cloud Media Library & synced live');
                  } else {
                    setEvtPhotoUrl(url);
                    setEvtPhotoMeta(`${rec.provider} · Media Library`);
                    setEvtPhotoUrlDraft('');
                    showToast('Event photo selected from Cloud Media Library');
                  }
                }}
              />
            </section>

            {/* LANDING PAGE STYLE, COLORS, FONTS & ICONS FORM */}
            <form
              onSubmit={handleSaveTheme}
              className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col gap-gutter-lg"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-md bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    palette
                  </span>
                </div>
                <div>
                  <h2 className="font-title text-title-lg text-light-on-surface">
                    Landing Page Style, Colors, Fonts &amp; Icons
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Every visual setting syncs directly to the live customer Storefront Landing Page
                  </p>
                </div>
              </div>

              <ThemeColorHistoryStudio
                theme={theme}
                onChangeDraft={(updater) => setTheme(updater)}
                onSyncLive={applyThemeAndSync}
                onToast={showToast}
              />

              {/* Hero Copy & Logo */}
              <div className="flex flex-col gap-gutter-sm pt-2 border-t border-light-outline-variant/40">
                <div>
                  <label className="block font-label text-label-md mb-1">Default Landing Hero Headline</label>
                  <input
                    type="text"
                    value={heroHeadline}
                    onChange={(e) => setHeroHeadline(e.target.value)}
                    className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-md mb-1">Hero Tagline</label>
                  <input
                    type="text"
                    value={theme.heroTagline}
                    onChange={(e) =>
                      setTheme((prev) => ({ ...prev, heroTagline: e.target.value }))
                    }
                    className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-md mb-1">Hero Subheadline</label>
                  <textarea
                    rows={2}
                    value={theme.heroSubheadline}
                    onChange={(e) =>
                      setTheme((prev) => ({ ...prev, heroSubheadline: e.target.value }))
                    }
                    className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(theme.applyToAdmin)}
                      onChange={(e) =>
                        setTheme((prev) => ({ ...prev, applyToAdmin: e.target.checked }))
                      }
                      className="w-4 h-4 accent-light-primary"
                    />
                    <span className="font-label text-label-sm">Also tint Admin Sidebar</span>
                  </label>
                </div>
              </div>

              {/* Optional Google / Firebase Storage Bucket (Blaze Plan) */}
              <div className="pt-2 border-t border-light-outline-variant/50">
                <GoogleBucketSettingsCard compact />
              </div>

              {/* OMS Admin Sidebar Logo & Header Section */}
              <div className="flex flex-col gap-gutter-md pt-4 border-t border-light-outline-variant/50">
                <div className="flex items-start gap-2.5">
                  <div className="w-9 h-9 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      admin_panel_settings
                    </span>
                  </div>
                  <div>
                    <h3 className="font-title text-title-md text-light-on-surface">
                      OMS Admin Sidebar Logo &amp; Header Section
                    </h3>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Customize the logo, frame shape, title, and subtitle displayed beside OMS Admin in the left sidebar (separate from the public website circle logo)
                    </p>
                  </div>
                </div>

                <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant/60 px-3 py-2 flex flex-wrap items-center gap-1.5 text-[11px] text-light-on-surface-variant">
                  <span className="material-symbols-outlined text-sm text-light-primary shrink-0" aria-hidden="true">
                    info
                  </span>
                  <span className="font-label font-semibold text-light-on-surface">Logo #1 (Admin Logo):</span>
                  <span>
                    Independent rectangular/square/circle emblem for OMS Admin and any Website/Bill/PDF slots assigned to OMS Admin below.
                  </span>
                </div>

                <input
                  ref={adminLogoFileRef}
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                  onChange={handleAdminLogoUpload}
                  className="hidden"
                />

                {/* Live Mini-Preview of OMS Admin Sidebar Header Strip */}
                {(() => {
                  const previewAdminLogoSrc = theme.adminLogoUrl || STITCH_LOGO_URL;
                  const previewAdminShape = theme.adminLogoShape ?? 'rounded';
                  const previewSidebarBg = theme.applyToAdmin
                    ? theme.primaryColor || '#411902'
                    : '#411902';
                  const previewLogoFrameClass =
                    previewAdminShape === 'circle'
                      ? 'w-12 h-12 rounded-full bg-white p-1 shadow-sm ring-1 ring-white/25 flex items-center justify-center shrink-0 overflow-hidden'
                      : previewAdminShape === 'square'
                        ? 'w-12 h-12 rounded-lg bg-white p-1 shadow-sm ring-1 ring-white/20 flex items-center justify-center shrink-0 overflow-hidden'
                        : 'w-16 h-12 rounded-md bg-white p-1 shadow-sm ring-1 ring-white/20 flex items-center justify-center shrink-0 overflow-hidden';

                  return (
                    <div
                      className="rounded-md overflow-hidden border border-black/15 shadow-sm"
                      style={{
                        background: `linear-gradient(180deg, ${previewSidebarBg} 0%, color-mix(in srgb, ${previewSidebarBg} 80%, #090406) 100%)`,
                      }}
                    >
                      <div
                        className="h-[3px] w-full"
                        style={{
                          background: `linear-gradient(90deg, ${theme.footerAccentColor || '#D99B52'} 0%, ${theme.secondaryColor || theme.footerAccentColor || '#D99B52'} 60%, ${theme.footerAccentColor || '#D99B52'} 100%)`,
                        }}
                      />
                      <div className="p-gutter-md text-white flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {theme.adminShowLogo !== false && (
                            <div className={previewLogoFrameClass}>
                              <img
                                src={previewAdminLogoSrc}
                                alt="OMS Admin Sidebar Logo Preview"
                                referrerPolicy="no-referrer"
                                className={`w-full h-full object-contain ${
                                  previewAdminShape === 'circle' ? 'rounded-full' : ''
                                }`}
                              />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-title font-bold text-base truncate leading-tight text-white">
                              {theme.adminBrandTitle?.trim() || 'OMS Admin'}
                            </p>
                            <p
                              className="text-[11px] font-medium truncate max-w-xs mt-0.5"
                              style={{ color: theme.footerAccentColor || '#FFDCC7' }}
                            >
                              {theme.adminBrandSubtitle?.trim() || 'Renukoot Flagship Sync'}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => adminLogoFileRef.current?.click()}
                            className="text-[10px] font-label font-semibold px-3 py-1.5 rounded-full text-white whitespace-nowrap shadow-xs cursor-pointer hover:opacity-95 transition-opacity"
                            style={{
                              backgroundColor:
                                theme.footerAccentColor || theme.secondaryColor || '#C97A40',
                            }}
                          >
                            {theme.adminLogoUrl ? 'Change Admin Logo' : 'Upload Admin Logo'}
                          </button>
                          {theme.adminLogoUrl ? (
                            <button
                              type="button"
                              onClick={() => {
                                applyThemeAndSync((prev) => ({ ...prev, adminLogoUrl: undefined }));
                                showToast('OMS Admin logo reset to brand default & synced live');
                              }}
                              className="text-[10px] font-label font-semibold px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white whitespace-nowrap cursor-pointer transition-colors"
                            >
                              Reset to Default
                            </button>
                          ) : (
                            <span className="text-[10px] font-label font-semibold px-3 py-1.5 rounded-full bg-white/10 border border-white/15 text-white/90 whitespace-nowrap">
                              Using Default Logo
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant/60 p-2.5 flex flex-col sm:flex-row sm:items-center gap-2">
                  <span className="font-label text-[11px] text-light-on-surface shrink-0">
                    Admin Logo URL:
                  </span>
                  <input
                    type="url"
                    value={adminLogoUrlInput}
                    onChange={(e) => setAdminLogoUrlInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleApplyAdminLogoUrl();
                      }
                    }}
                    placeholder="Cloudinary / Cloudflare R2 / ImageKit / /images/admin-logo.webp (no Google Drive)"
                    className="flex-1 min-w-0 h-8 px-2.5 rounded border border-light-outline-variant bg-white font-mono text-[10.5px] focus:outline-none focus:border-light-primary"
                  />
                  <button
                    type="button"
                    onClick={handleApplyAdminLogoUrl}
                    className="h-8 px-3 rounded border border-light-primary text-[11px] font-label font-semibold text-light-primary hover:bg-light-primary hover:text-light-on-primary transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Apply URL
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      Logo Frame:
                    </span>
                    {(
                      [
                        { id: 'rounded', label: 'Rounded Box' },
                        { id: 'circle', label: 'Circle' },
                        { id: 'square', label: 'Square' },
                      ] as const
                    ).map((shape) => {
                      const active = (theme.adminLogoShape ?? 'rounded') === shape.id;
                      return (
                        <button
                          key={shape.id}
                          type="button"
                          onClick={() => {
                            applyThemeAndSync((prev) => ({ ...prev, adminLogoShape: shape.id }));
                            showToast(`OMS Admin logo shape set to ${shape.label}`);
                          }}
                          className={`px-3 py-1 rounded-full font-label text-label-sm border transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-light-primary text-light-on-primary border-light-primary'
                              : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant hover:border-light-primary/60'
                          }`}
                        >
                          {shape.label}
                        </button>
                      );
                    })}
                  </div>

                  <label className="inline-flex items-center gap-2 cursor-pointer text-label-sm font-label">
                    <input
                      type="checkbox"
                      checked={theme.adminShowLogo !== false}
                      onChange={(e) =>
                        applyThemeAndSync((prev) => ({
                          ...prev,
                          adminShowLogo: e.target.checked,
                        }))
                      }
                      className="w-4 h-4 accent-light-primary"
                    />
                    <span>Show Logo Beside OMS Admin</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-label text-label-sm mb-1">
                      OMS Admin Sidebar Title
                    </label>
                    <input
                      type="text"
                      value={theme.adminBrandTitle ?? 'OMS Admin'}
                      onChange={(e) =>
                        setTheme((prev) => ({ ...prev, adminBrandTitle: e.target.value }))
                      }
                      placeholder="OMS Admin"
                      className="w-full px-gutter-md py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-label text-label-sm mb-1">
                      OMS Admin Sidebar Subtitle
                    </label>
                    <input
                      type="text"
                      value={theme.adminBrandSubtitle ?? 'Renukoot Flagship Sync'}
                      onChange={(e) =>
                        setTheme((prev) => ({ ...prev, adminBrandSubtitle: e.target.value }))
                      }
                      placeholder="Renukoot Flagship Sync"
                      className="w-full px-gutter-md py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                    />
                  </div>
                </div>
              </div>

              {/* Landing Page Bottom Footer, Small Circle Brand Logo & Store Map Controls */}
              <div className="flex flex-col gap-gutter-md pt-4 border-t border-light-outline-variant/50">
                <div className="flex items-start gap-2.5">
                  <div className="w-9 h-9 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      view_agenda
                    </span>
                  </div>
                  <div>
                    <h3 className="font-title text-title-md text-light-on-surface">
                      Landing Page Bottom Footer, Small Circle Logo &amp; Map Section
                    </h3>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Customize the public brand circle logo, title, subtitle, footer story, social links, and store locator map
                    </p>
                  </div>
                </div>

                <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant/60 px-3 py-2 flex flex-wrap items-center gap-1.5 text-[11px] text-light-on-surface-variant">
                  <span className="material-symbols-outlined text-sm text-light-primary shrink-0" aria-hidden="true">
                    info
                  </span>
                  <span className="font-label font-semibold text-light-on-surface">Logo #2 (Circle Brand Logo):</span>
                  <span>
                    Dedicated circular emblem for Public Website Bottom Footer and any Website/Bills/PDF slots assigned to Circle Logo below.
                  </span>
                </div>

                <input
                  ref={logoFileRef}
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                  onChange={handleLogoUpload}
                  className="hidden"
                />

                {/* Live Mini-Preview of Bottom Footer Header Strip (matching OMS Admin button layout) */}
                {(() => {
                  const previewFooterStart =
                    (theme.footerBgStartColor || theme.primaryColor || '#4A182B').trim();
                  const previewFooterEnd = (theme.footerBgEndColor || '').trim();
                  const previewFooterBg = previewFooterEnd
                    ? `linear-gradient(180deg, ${previewFooterStart} 0%, ${previewFooterEnd} 100%)`
                    : `linear-gradient(180deg, ${previewFooterStart} 0%, color-mix(in srgb, ${previewFooterStart} 78%, #090406) 100%)`;

                  return (
                <div
                  className="rounded-md overflow-hidden border border-black/15 shadow-sm"
                  style={{
                    background: previewFooterBg,
                  }}
                >
                  <div
                    className="h-[3px] w-full"
                    style={{
                      background: `linear-gradient(90deg, ${theme.footerAccentColor || '#D99B52'} 0%, ${theme.secondaryColor || theme.footerAccentColor || '#D99B52'} 60%, ${theme.footerAccentColor || '#D99B52'} 100%)`,
                    }}
                  />
                  <div className="p-gutter-md text-white flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {theme.footerShowSmallLogo !== false && (
                        <div className="w-12 h-12 rounded-full bg-white p-0 shadow-sm ring-1 ring-white/25 flex items-center justify-center shrink-0 overflow-hidden">
                          <img
                            src={theme.brandLogoUrl || STITCH_LOGO_URL}
                            alt="Small Footer Circle Logo"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover scale-[1.08] rounded-full"
                          />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p
                          className="font-bold text-base truncate leading-tight"
                          style={{ fontFamily: `"${theme.displayFont}", serif` }}
                        >
                          {theme.footerBrandTitle?.trim() || 'One More Scoop'}
                        </p>
                        <p
                          className="text-[11px] font-medium truncate max-w-xs mt-0.5"
                          style={{ color: theme.footerAccentColor || '#D99B52' }}
                        >
                          {theme.footerBadgeText?.trim() || '100% Pure Veg · Eggless Artisanal Patisserie'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => logoFileRef.current?.click()}
                        className="text-[10px] font-label font-semibold px-3 py-1.5 rounded-full text-white whitespace-nowrap shadow-xs cursor-pointer hover:opacity-95 transition-opacity"
                        style={{
                          backgroundColor:
                            theme.footerAccentColor || theme.secondaryColor || '#C97A40',
                        }}
                      >
                        {theme.brandLogoUrl ? 'Change Brand Logo' : 'Upload Brand Logo'}
                      </button>
                      {theme.brandLogoUrl ? (
                        <button
                          type="button"
                          onClick={() => {
                            applyThemeAndSync((prev) => ({ ...prev, brandLogoUrl: undefined }));
                            showToast('Website & Brand circle logo reset to default & synced live');
                          }}
                          className="text-[10px] font-label font-semibold px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white whitespace-nowrap cursor-pointer transition-colors"
                        >
                          Reset to Default
                        </button>
                      ) : (
                        <span className="text-[10px] font-label font-semibold px-3 py-1.5 rounded-full bg-white/10 border border-white/15 text-white/90 whitespace-nowrap">
                          Using Default Logo
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Subtle Footer CTA Preview Bar */}
                  <div className="px-gutter-md py-2 bg-black/15 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-white">
                    <span className="text-[10px] font-label uppercase tracking-wider text-white/70">
                      Footer Top Buttons Preview · Fixed Circle Logo
                    </span>
                    {theme.footerShowTopCtas !== false ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[10px] font-label font-semibold px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-white whitespace-nowrap">
                          {theme.footerTopWhatsappLabel || 'Order on WhatsApp'}
                        </span>
                        <span
                          className="text-[10px] font-label font-semibold px-2.5 py-1 rounded-full text-white whitespace-nowrap"
                          style={{
                            backgroundColor:
                              theme.footerAccentColor || theme.secondaryColor || '#C97A40',
                          }}
                        >
                          {theme.footerTopMapLabel || 'Find Store on Map'}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[10px] font-mono uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/15 text-white/90">
                        Top Buttons Hidden
                      </span>
                    )}
                  </div>
                </div>
                  );
                })()}

                <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant/60 p-2.5 flex flex-col sm:flex-row sm:items-center gap-2">
                  <span className="font-label text-[11px] text-light-on-surface shrink-0">
                    Circle Brand Logo URL:
                  </span>
                  <input
                    type="url"
                    value={brandLogoUrlInput}
                    onChange={(e) => setBrandLogoUrlInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleApplyBrandLogoUrl();
                      }
                    }}
                    placeholder="Cloudinary / Cloudflare R2 / ImageKit / /images/logo.webp (no Google Drive)"
                    className="flex-1 min-w-0 h-8 px-2.5 rounded border border-light-outline-variant bg-white font-mono text-[10.5px] focus:outline-none focus:border-light-primary"
                  />
                  <button
                    type="button"
                    onClick={handleApplyBrandLogoUrl}
                    className="h-8 px-3 rounded border border-light-primary text-[11px] font-label font-semibold text-light-primary hover:bg-light-primary hover:text-light-on-primary transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Apply URL
                  </button>
                </div>

                {/* LOGO PLACEMENT CONTROL MATRIX (Collapsible dropdown to save space) */}
                {(() => {
                  const adminSlotCount = LOGO_SLOT_DESCRIPTORS.filter(
                    (s) => resolveLogoSlotSource(theme, s.key) === 'admin'
                  ).length;
                  const circleSlotCount = LOGO_SLOT_DESCRIPTORS.length - adminSlotCount;
                  return (
                    <div className="rounded-md border border-light-outline-variant/80 bg-light-surface-bright overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setLogoPlacementOpen((prev) => !prev)}
                        aria-expanded={logoPlacementOpen}
                        className="w-full px-gutter-md py-3 flex items-center justify-between gap-3 text-left hover:bg-light-surface-container-low/70 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-base" aria-hidden="true">
                              tune
                            </span>
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-label text-label-md text-light-on-surface">
                                Logo Assignment Control
                              </span>
                              <span className="text-[11px] font-mono text-light-on-surface-variant">
                                ({adminSlotCount} OMS Admin · {circleSlotCount} Circle)
                              </span>
                            </div>
                            <p className="font-body text-[11px] text-light-on-surface-variant truncate">
                              Click to choose which logo appears on Website, Admin, POS Bills &amp; PDFs
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 text-light-primary">
                          <span className="font-label text-[11px] hidden sm:inline">
                            {logoPlacementOpen
                              ? 'Hide'
                              : `Manage ${LOGO_SLOT_DESCRIPTORS.length} Spots`}
                          </span>
                          <span
                            className={`material-symbols-outlined text-title-md transition-transform duration-200 ${
                              logoPlacementOpen ? 'rotate-180' : ''
                            }`}
                            aria-hidden="true"
                          >
                            expand_more
                          </span>
                        </div>
                      </button>

                      {logoPlacementOpen && (
                        <div className="px-gutter-md pb-gutter-md pt-2 border-t border-light-outline-variant/60 flex flex-col gap-3">
                          <input
                            ref={mapPinLogoFileRef}
                            type="file"
                            accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                            onChange={handleMapPinLogoUpload}
                            className="hidden"
                          />
                          <input
                            ref={mobileSidebarLogoFileRef}
                            type="file"
                            accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                            onChange={handleMobileSidebarLogoUpload}
                            className="hidden"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-body text-[11px] text-light-on-surface-variant">
                              Pick anytime whether each Website, Mobile Sidebar, Admin, POS Bill, Map Pin, or PDF area displays Logo #1 (OMS Admin) or Logo #2 (Circle Brand Logo)
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setMapPinUrlInput('');
                                setMobileSidebarUrlInput('');
                                applyThemeAndSync((prev) => ({
                                  ...prev,
                                  mapPinLogoUrl: undefined,
                                  mobileSidebarLogoUrl: undefined,
                                  logoPlacements: { ...DEFAULT_LOGO_PLACEMENTS },
                                }));
                                showToast(
                                  'All logo placements reset to recommended defaults & synced live'
                                );
                              }}
                              className="px-2.5 py-1 rounded-md border border-light-outline-variant text-[11px] font-label text-light-on-surface-variant hover:text-light-primary hover:border-light-primary/50 cursor-pointer whitespace-nowrap"
                            >
                              Reset Recommended
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {LOGO_SLOT_DESCRIPTORS.map((slot) => {
                              const activeSource = resolveLogoSlotSource(theme, slot.key);
                              const adminThumb = theme.adminLogoUrl || STITCH_LOGO_URL;
                              const circleThumb =
                                slot.key === 'storeMapPin'
                                  ? theme.mapPinLogoUrl?.trim() ||
                                    theme.brandLogoUrl?.trim() ||
                                    CLOUDINARY_STORE_PIN_LOGO_URL
                                  : slot.key === 'mobileSidebar'
                                    ? theme.mobileSidebarLogoUrl?.trim() ||
                                      theme.brandLogoUrl?.trim() ||
                                      STITCH_LOGO_URL
                                    : theme.brandLogoUrl || STITCH_LOGO_URL;
                              const activeThumb = activeSource === 'admin' ? adminThumb : circleThumb;

                              return (
                                <div
                                  key={slot.key}
                                  className="rounded-md border border-light-outline-variant/70 bg-light-surface-container-lowest p-2.5 flex flex-col gap-2"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <div
                                        className={`w-8 h-8 bg-white border border-light-outline-variant/60 flex items-center justify-center overflow-hidden shrink-0 ${
                                          activeSource === 'circle' || slot.key === 'landingFooter'
                                            ? 'rounded-full p-0'
                                            : 'rounded-md p-0.5'
                                        }`}
                                      >
                                        <img
                                          src={activeThumb}
                                          alt={slot.label}
                                          referrerPolicy="no-referrer"
                                          className={
                                            activeSource === 'circle' || slot.key === 'landingFooter'
                                              ? 'w-full h-full object-cover rounded-full'
                                              : 'w-full h-full object-contain'
                                          }
                                        />
                                      </div>
                                      <div className="min-w-0">
                                        <p className="font-label text-xs font-semibold text-light-on-surface truncate">
                                          {slot.label}
                                        </p>
                                        <p className="font-body text-[10px] text-light-on-surface-variant truncate">
                                          {slot.area} · {slot.description}
                                        </p>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-2 gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        applyThemeAndSync((prev) => ({
                                          ...prev,
                                          logoPlacements: {
                                            ...DEFAULT_LOGO_PLACEMENTS,
                                            ...(prev.logoPlacements ?? {}),
                                            [slot.key]: 'admin',
                                          },
                                        }));
                                        showToast(`${slot.label} switched to OMS Admin Logo`);
                                      }}
                                      className={`inline-flex items-center justify-center gap-1.5 px-2 py-1 rounded-md border text-[11px] font-label cursor-pointer transition-colors whitespace-nowrap ${
                                        activeSource === 'admin'
                                          ? 'bg-light-primary text-light-on-primary border-light-primary font-semibold'
                                          : 'bg-light-surface-bright text-light-on-surface border-light-outline-variant hover:border-light-primary/50'
                                      }`}
                                    >
                                      <img
                                        src={adminThumb}
                                        alt=""
                                        referrerPolicy="no-referrer"
                                        className="w-3.5 h-3.5 rounded-xs bg-white object-contain shrink-0"
                                      />
                                      <span>OMS Admin</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        applyThemeAndSync((prev) => ({
                                          ...prev,
                                          logoPlacements: {
                                            ...DEFAULT_LOGO_PLACEMENTS,
                                            ...(prev.logoPlacements ?? {}),
                                            [slot.key]: 'circle',
                                          },
                                        }));
                                        showToast(`${slot.label} switched to Circle Logo`);
                                      }}
                                      className={`inline-flex items-center justify-center gap-1.5 px-2 py-1 rounded-md border text-[11px] font-label cursor-pointer transition-colors whitespace-nowrap ${
                                        activeSource === 'circle'
                                          ? 'bg-light-primary text-light-on-primary border-light-primary font-semibold'
                                          : 'bg-light-surface-bright text-light-on-surface border-light-outline-variant hover:border-light-primary/50'
                                      }`}
                                    >
                                      <img
                                        src={circleThumb}
                                        alt=""
                                        referrerPolicy="no-referrer"
                                        className="w-3.5 h-3.5 rounded-full bg-white object-cover shrink-0"
                                      />
                                      <span>Circle Logo</span>
                                    </button>
                                  </div>

                                  {slot.key === 'storeMapPin' && (
                                    <div className="pt-2 mt-0.5 border-t border-light-outline-variant/50 flex flex-col gap-1.5">
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="font-label text-[10px] font-semibold uppercase tracking-wider text-light-on-surface-variant">
                                          Custom Map Pin URL / Upload
                                        </span>
                                        {theme.mapPinLogoUrl && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setMapPinUrlInput('');
                                              applyThemeAndSync((prev) => ({
                                                ...prev,
                                                mapPinLogoUrl: undefined,
                                              }));
                                              showToast(
                                                'Map Pin logo reset to Circle Brand / Cloudinary default'
                                              );
                                            }}
                                            className="text-[10px] font-label text-light-secondary hover:underline cursor-pointer"
                                          >
                                            Reset URL
                                          </button>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-1.5">
                                        <input
                                          type="url"
                                          value={mapPinUrlInput}
                                          onChange={(e) => setMapPinUrlInput(e.target.value)}
                                          placeholder={CLOUDINARY_STORE_PIN_LOGO_URL}
                                          aria-label="Custom Map Pin Logo URL"
                                          className="flex-1 min-w-0 h-7 px-2 rounded border border-light-outline-variant bg-white font-mono text-[10px] text-light-on-surface focus:outline-none focus:border-light-primary"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const trimmed = mapPinUrlInput.trim();
                                            if (trimmed && !trimmed.startsWith('data:image/')) {
                                              const check = validateExternalMediaUrl(trimmed, 'image');
                                              if (!check.ok) {
                                                showToast(check.error);
                                                return;
                                              }
                                            }
                                            applyThemeAndSync((prev) => ({
                                              ...prev,
                                              mapPinLogoUrl: trimmed || undefined,
                                              logoPlacements: {
                                                ...DEFAULT_LOGO_PLACEMENTS,
                                                ...(prev.logoPlacements ?? {}),
                                                storeMapPin: 'circle',
                                              },
                                            }));
                                            showToast(
                                              trimmed
                                                ? 'Store Map Pin logo URL saved & synced live'
                                                : 'Store Map Pin logo reset to default'
                                            );
                                          }}
                                          className="h-7 px-2 rounded border border-light-primary text-[10px] font-label font-semibold text-light-primary hover:bg-light-primary hover:text-light-on-primary transition-colors cursor-pointer shrink-0"
                                        >
                                          Apply
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => mapPinLogoFileRef.current?.click()}
                                          className="h-7 px-2 rounded bg-light-surface-container-high text-[10px] font-label font-semibold text-light-on-surface hover:bg-light-primary hover:text-light-on-primary transition-colors cursor-pointer shrink-0"
                                        >
                                          Upload
                                        </button>
                                      </div>
                                    </div>
                                  )}

                                  {slot.key === 'mobileSidebar' && (
                                    <div className="pt-2 mt-0.5 border-t border-light-outline-variant/50 flex flex-col gap-1.5">
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="font-label text-[10px] font-semibold uppercase tracking-wider text-light-on-surface-variant">
                                          Custom Mobile Sidebar URL / Upload
                                        </span>
                                        {theme.mobileSidebarLogoUrl && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setMobileSidebarUrlInput('');
                                              applyThemeAndSync((prev) => ({
                                                ...prev,
                                                mobileSidebarLogoUrl: undefined,
                                              }));
                                              showToast(
                                                'Mobile Sidebar logo reset to Circle Brand default'
                                              );
                                            }}
                                            className="text-[10px] font-label text-light-secondary hover:underline cursor-pointer"
                                          >
                                            Reset URL
                                          </button>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-1.5">
                                        <input
                                          type="url"
                                          value={mobileSidebarUrlInput}
                                          onChange={(e) => setMobileSidebarUrlInput(e.target.value)}
                                          placeholder="Cloudinary / R2 / ImageKit / /images/..."
                                          aria-label="Custom Mobile Sidebar Logo URL"
                                          className="flex-1 min-w-0 h-7 px-2 rounded border border-light-outline-variant bg-white font-mono text-[10px] text-light-on-surface focus:outline-none focus:border-light-primary"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const trimmed = mobileSidebarUrlInput.trim();
                                            if (trimmed && !trimmed.startsWith('data:image/')) {
                                              const check = validateExternalMediaUrl(trimmed, 'image');
                                              if (!check.ok) {
                                                showToast(check.error);
                                                return;
                                              }
                                            }
                                            applyThemeAndSync((prev) => ({
                                              ...prev,
                                              mobileSidebarLogoUrl: trimmed || undefined,
                                              logoPlacements: {
                                                ...DEFAULT_LOGO_PLACEMENTS,
                                                ...(prev.logoPlacements ?? {}),
                                                mobileSidebar: 'circle',
                                              },
                                            }));
                                            showToast(
                                              trimmed
                                                ? 'Mobile Sidebar logo URL saved & synced live'
                                                : 'Mobile Sidebar logo reset to default'
                                            );
                                          }}
                                          className="h-7 px-2 rounded border border-light-primary text-[10px] font-label font-semibold text-light-primary hover:bg-light-primary hover:text-light-on-primary transition-colors cursor-pointer shrink-0"
                                        >
                                          Apply
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => mobileSidebarLogoFileRef.current?.click()}
                                          className="h-7 px-2 rounded bg-light-surface-container-high text-[10px] font-label font-semibold text-light-on-surface hover:bg-light-primary hover:text-light-on-primary transition-colors cursor-pointer shrink-0"
                                        >
                                          Upload
                                        </button>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Footer Background Gradient Color Theme Controls */}
                <div className="rounded-md border border-light-outline-variant/80 bg-light-surface-bright p-gutter-md flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-label text-label-md text-light-on-surface">
                        Bottom Footer Background Color Theme (Gradient Control)
                      </p>
                      <p className="font-body text-[11px] text-light-on-surface-variant">
                        Customize the bottom footer background gradient on the Live Customer Storefront &amp; Catering Portal
                      </p>
                    </div>
                    {(theme.footerBgStartColor || theme.footerBgEndColor) && (
                      <button
                        type="button"
                        onClick={() => {
                          applyThemeAndSync((prev) => ({
                            ...prev,
                            footerBgStartColor: undefined,
                            footerBgEndColor: undefined,
                          }));
                          showToast('Footer background synced back to Primary Theme Color');
                        }}
                        className="px-2.5 py-1 rounded-md border border-light-outline-variant text-[11px] font-label text-light-on-surface-variant hover:text-light-primary cursor-pointer whitespace-nowrap"
                      >
                        Reset to Primary Color
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {(
                      [
                        { label: 'Dark Espresso', start: '#411902', end: '#1D0A01', accent: '#E2A857' },
                        { label: 'Velvet Burgundy', start: '#4A182B', end: '#1F0811', accent: '#D99B52' },
                        { label: 'Warm Cocoa', start: '#5C2E14', end: '#2B1306', accent: '#F2C17D' },
                        { label: 'Midnight Slate', start: '#182433', end: '#0B111A', accent: '#E5B45B' },
                        { label: 'Emerald Forest', start: '#113B2B', end: '#081D15', accent: '#DFB062' },
                        { label: 'Charcoal Noir', start: '#262322', end: '#100E0E', accent: '#E3A956' },
                      ] as const
                    ).map((preset) => {
                      const active =
                        (theme.footerBgStartColor || '').toLowerCase() === preset.start.toLowerCase() &&
                        (theme.footerBgEndColor || '').toLowerCase() === preset.end.toLowerCase();
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            applyThemeAndSync((prev) => ({
                              ...prev,
                              footerBgStartColor: preset.start,
                              footerBgEndColor: preset.end,
                              footerAccentColor: preset.accent,
                            }));
                            showToast(`Footer theme set to ${preset.label} & synced live`);
                          }}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-label cursor-pointer transition-colors whitespace-nowrap ${
                            active
                              ? 'border-light-primary bg-light-primary text-light-on-primary'
                              : 'border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:border-light-primary/60'
                          }`}
                        >
                          <span
                            className="w-3 h-3 rounded-full border border-white/40 shrink-0"
                            style={{
                              background: `linear-gradient(135deg, ${preset.start} 0%, ${preset.end} 100%)`,
                            }}
                          />
                          <span>{preset.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                    <div>
                      <label className="block font-label text-label-sm mb-1">
                        Footer Top Gradient Color
                      </label>
                      <div className="flex items-center gap-2 px-gutter-sm py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest">
                        <input
                          type="color"
                          value={theme.footerBgStartColor || theme.primaryColor || '#4A182B'}
                          onChange={(e) =>
                            setTheme((prev) => ({ ...prev, footerBgStartColor: e.target.value }))
                          }
                          className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent p-0 shrink-0"
                          title="Pick Footer Top Gradient Color"
                        />
                        <input
                          type="text"
                          value={theme.footerBgStartColor ?? theme.primaryColor ?? '#4A182B'}
                          onChange={(e) =>
                            setTheme((prev) => ({ ...prev, footerBgStartColor: e.target.value }))
                          }
                          placeholder="#411902"
                          className="w-full bg-transparent font-mono text-xs uppercase focus:outline-none"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-label text-label-sm mb-1">
                        Footer Bottom Gradient Color
                      </label>
                      <div className="flex items-center gap-2 px-gutter-sm py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest">
                        <input
                          type="color"
                          value={theme.footerBgEndColor || '#1F0811'}
                          onChange={(e) =>
                            setTheme((prev) => ({ ...prev, footerBgEndColor: e.target.value }))
                          }
                          className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent p-0 shrink-0"
                          title="Pick Footer Bottom Gradient Color"
                        />
                        <input
                          type="text"
                          value={theme.footerBgEndColor ?? ''}
                          onChange={(e) =>
                            setTheme((prev) => ({ ...prev, footerBgEndColor: e.target.value }))
                          }
                          placeholder="Auto darker shade"
                          className="w-full bg-transparent font-mono text-xs uppercase focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Matching Brand Title & Subtitle inputs (same layout as OMS Admin above) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-label text-label-sm mb-1">
                      Website / Footer Brand Title
                    </label>
                    <input
                      type="text"
                      value={theme.footerBrandTitle ?? 'One More Scoop'}
                      onChange={(e) =>
                        setTheme((prev) => ({ ...prev, footerBrandTitle: e.target.value }))
                      }
                      placeholder="One More Scoop"
                      className="w-full px-gutter-md py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-label text-label-sm mb-1">
                      Website / Footer Brand Subtitle
                    </label>
                    <input
                      type="text"
                      value={theme.footerBadgeText ?? '100% Pure Veg · Eggless Artisanal Patisserie'}
                      onChange={(e) =>
                        setTheme((prev) => ({ ...prev, footerBadgeText: e.target.value }))
                      }
                      placeholder="100% Pure Veg · Eggless Artisanal Patisserie"
                      className="w-full px-gutter-md py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-label-sm font-label">
                    <input
                      type="checkbox"
                      checked={theme.footerShowSmallLogo !== false}
                      onChange={(e) =>
                        applyThemeAndSync((prev) => ({
                          ...prev,
                          footerShowSmallLogo: e.target.checked,
                        }))
                      }
                      className="w-4 h-4 accent-light-primary"
                    />
                    <span>Show Small Circle Brand Logo in Footer</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer text-label-sm font-label">
                    <input
                      type="checkbox"
                      checked={theme.footerShowMapSection !== false}
                      onChange={(e) =>
                        setTheme((prev) => ({ ...prev, footerShowMapSection: e.target.checked }))
                      }
                      className="w-4 h-4 accent-light-primary"
                    />
                    <span>Show Live Google Map Store Locator Section</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer text-label-sm font-label">
                    <input
                      type="checkbox"
                      checked={theme.footerShowTopCtas !== false}
                      onChange={(e) =>
                        setTheme((prev) => ({ ...prev, footerShowTopCtas: e.target.checked }))
                      }
                      className="w-4 h-4 accent-light-primary"
                    />
                    <span>Show Top Action Buttons (WhatsApp &amp; Map)</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer text-label-sm font-label">
                    <input
                      type="checkbox"
                      checked={theme.footerShowFssaiBadge !== false}
                      onChange={(e) =>
                        setTheme((prev) => ({ ...prev, footerShowFssaiBadge: e.target.checked }))
                      }
                      className="w-4 h-4 accent-light-primary"
                    />
                    <span>Show FSSAI Licence Badge</span>
                  </label>
                </div>

                {/* GOOGLE MAP EMBED URL / IFRAME CODE CONTROL */}
                {(() => {
                  const mapValidation = parseGoogleMapEmbedInput(theme.googleMapEmbedUrl);
                  return (
                    <div className="rounded-md border border-light-outline-variant/80 bg-light-surface-bright p-gutter-md flex flex-col gap-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="material-symbols-outlined text-title-md text-light-primary"
                            aria-hidden="true"
                          >
                            add_location_alt
                          </span>
                          <div>
                            <label
                              htmlFor="google-map-embed-input"
                              className="block font-label text-label-md text-light-on-surface"
                            >
                              Google Map Embed URL / HTML Code
                            </label>
                            <p className="font-body text-[11px] text-light-on-surface-variant">
                              Google Maps → Share → Embed a map → Copy HTML (<code className="font-mono">&lt;iframe ...&gt;</code>) or paste a full Google Maps URL / coordinates
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              applyThemeAndSync((prev) => ({
                                ...prev,
                                googleMapEmbedUrl: FLAGSHIP_GOOGLE_MAPS_URL,
                              }))
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-light-primary/35 bg-light-surface-container-low text-[11px] font-label text-light-primary hover:bg-light-primary/10 cursor-pointer whitespace-nowrap"
                          >
                            <span className="material-symbols-outlined text-xs" aria-hidden="true">
                              verified
                            </span>
                            <span>Use Flagship Place Link</span>
                          </button>
                          {(theme.googleMapEmbedUrl ?? '').trim() !== '' && (
                            <button
                              type="button"
                              onClick={() =>
                                applyThemeAndSync((prev) => ({
                                  ...prev,
                                  googleMapEmbedUrl: '',
                                }))
                              }
                              className="px-2.5 py-1 rounded-md border border-light-outline-variant text-[11px] font-label text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer"
                            >
                              Clear
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              applyThemeAndSync((prev) => ({
                                ...prev,
                                googleMapEmbedUrl: (prev.googleMapEmbedUrl ?? '').trim(),
                              }))
                            }
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-light-primary text-light-on-primary text-[11px] font-label hover:opacity-95 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-xs" aria-hidden="true">
                              check
                            </span>
                            <span>Apply Map</span>
                          </button>
                        </div>
                      </div>

                      <textarea
                        id="google-map-embed-input"
                        rows={3}
                        value={theme.googleMapEmbedUrl ?? ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setTheme((prev) => {
                            const next = { ...prev, googleMapEmbedUrl: val };
                            themeRef.current = next;
                            return next;
                          });
                        }}
                        placeholder={'<iframe src="https://www.google.com/maps/embed?pb=..." width="600" height="450" ...></iframe>  OR  https://www.google.com/maps/embed?pb=...'}
                        className="w-full px-gutter-sm py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-mono text-xs text-light-on-surface focus:outline-none focus:border-light-primary"
                      />

                      <div
                        className={`rounded-sm px-2.5 py-1.5 text-[11px] font-body flex items-center gap-1.5 ${
                          mapValidation.status === 'valid'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : mapValidation.status === 'empty'
                              ? 'bg-light-surface-container-low text-light-on-surface-variant border border-light-outline-variant/60'
                              : 'bg-amber-50 text-amber-900 border border-amber-300'
                        }`}
                      >
                        <span className="material-symbols-outlined text-sm shrink-0" aria-hidden="true">
                          {mapValidation.status === 'valid'
                            ? 'check_circle'
                            : mapValidation.status === 'empty'
                              ? 'info'
                              : 'warning'}
                        </span>
                        <span>{mapValidation.message}</span>
                      </div>

                      {mapValidation.embedSrc && (
                        <div className="w-full h-48 rounded-md overflow-hidden border border-light-outline-variant bg-[#F5EFE8]">
                          <iframe
                            src={mapValidation.embedSrc}
                            title="Google Map Live Preview"
                            loading="lazy"
                            referrerPolicy="no-referrer-when-downgrade"
                            allowFullScreen
                            className="w-full h-full border-0"
                          />
                        </div>
                      )}
                    </div>
                  );
                })()}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                  <div>
                    <label className="block font-label text-label-sm mb-1">
                      Footer Accent / Gold Highlight Color
                    </label>
                    <div className="flex items-center gap-2 px-gutter-sm py-1.5 rounded-md border border-light-outline-variant bg-light-surface-bright">
                      <input
                        type="color"
                        value={theme.footerAccentColor || '#D99B52'}
                        onChange={(e) =>
                          setTheme((prev) => ({ ...prev, footerAccentColor: e.target.value }))
                        }
                        className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent p-0 shrink-0"
                        title="Pick Footer Accent / Gold Color"
                      />
                      <input
                        type="text"
                        value={theme.footerAccentColor ?? '#D99B52'}
                        onChange={(e) =>
                          setTheme((prev) => ({ ...prev, footerAccentColor: e.target.value }))
                        }
                        placeholder="#D99B52"
                        className="w-full bg-transparent font-mono text-xs uppercase focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-label text-label-sm mb-1">
                      Footer Story Column Heading
                    </label>
                    <input
                      type="text"
                      value={theme.footerStoryHeading ?? ''}
                      onChange={(e) =>
                        setTheme((prev) => ({ ...prev, footerStoryHeading: e.target.value }))
                      }
                      placeholder="OUR DESSERT HOUSE"
                      className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-label text-body-sm uppercase tracking-wider"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-label text-label-sm mb-1">Footer Brand Story / Tagline</label>
                  <textarea
                    rows={2}
                    value={theme.footerTagline ?? ''}
                    onChange={(e) =>
                      setTheme((prev) => ({ ...prev, footerTagline: e.target.value }))
                    }
                    placeholder="Hand-churned 100% pure veg gelato, Belgian waffles & eggless celebration cakes..."
                    className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
                  <div>
                    <label className="block font-label text-label-sm mb-1">Footer WhatsApp Number</label>
                    <input
                      type="text"
                      value={theme.footerWhatsappNumber ?? ''}
                      onChange={(e) =>
                        setTheme((prev) => ({ ...prev, footerWhatsappNumber: e.target.value }))
                      }
                      placeholder="+91 8417990890"
                      className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-label text-label-sm mb-1">
                      Top WhatsApp Button Text
                    </label>
                    <input
                      type="text"
                      value={theme.footerTopWhatsappLabel ?? ''}
                      onChange={(e) =>
                        setTheme((prev) => ({ ...prev, footerTopWhatsappLabel: e.target.value }))
                      }
                      placeholder="Order on WhatsApp"
                      className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-label text-label-sm mb-1">
                      Top Map Button Text
                    </label>
                    <input
                      type="text"
                      value={theme.footerTopMapLabel ?? ''}
                      onChange={(e) =>
                        setTheme((prev) => ({ ...prev, footerTopMapLabel: e.target.value }))
                      }
                      placeholder="Find Store on Map"
                      className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
                  <div>
                    <label className="block font-label text-label-sm mb-1">Contact Email</label>
                    <input
                      type="email"
                      value={theme.footerEmail ?? ''}
                      onChange={(e) =>
                        setTheme((prev) => ({ ...prev, footerEmail: e.target.value }))
                      }
                      placeholder="hello@onemorescoop.in"
                      className="w-full px-gutter-sm py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-label text-label-sm mb-1">
                      Instagram Link / @handle
                    </label>
                    <input
                      type="text"
                      value={theme.footerInstagramUrl ?? ''}
                      onChange={(e) =>
                        setTheme((prev) => ({ ...prev, footerInstagramUrl: e.target.value }))
                      }
                      placeholder="https://instagram.com/... or @handle"
                      className="w-full px-gutter-sm py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-label text-label-sm mb-1">
                      Facebook Link / Page
                    </label>
                    <input
                      type="text"
                      value={theme.footerFacebookUrl ?? ''}
                      onChange={(e) =>
                        setTheme((prev) => ({ ...prev, footerFacebookUrl: e.target.value }))
                      }
                      placeholder="https://facebook.com/... or page name"
                      className="w-full px-gutter-sm py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                  <div>
                    <label className="block font-label text-label-sm mb-1">
                      Serving Areas Text
                    </label>
                    <input
                      type="text"
                      value={theme.footerServiceAreasText ?? ''}
                      onChange={(e) =>
                        setTheme((prev) => ({ ...prev, footerServiceAreasText: e.target.value }))
                      }
                      placeholder="Serving Renukoot · Hindalco Colony · Pipri · Anpara · Shaktinagar · Obra & Singrauli"
                      className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-label text-label-sm mb-1">
                      Footer Right Purity Note
                    </label>
                    <input
                      type="text"
                      value={theme.footerCopyrightRightText ?? ''}
                      onChange={(e) =>
                        setTheme((prev) => ({ ...prev, footerCopyrightRightText: e.target.value }))
                      }
                      placeholder="Freshly Churned Daily · 100% Pure Vegetarian"
                      className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container cursor-pointer"
              >
                Save &amp; Publish Landing Page Theme &amp; Footer
              </button>
            </form>
          </div>

          {/* LIVE ADMIN CINEMATIC CAROUSEL & THEME PREVIEW */}
          <aside className="lg:col-span-5 lg:sticky lg:top-20 flex flex-col gap-gutter-md">
            <div
              className={`border border-light-outline-variant/60 shadow-md overflow-hidden p-gutter-lg flex flex-col gap-gutter-md transition-all ${getBackdropClass(theme)}`}
              style={{
                ...getBackdropInlineStyle(theme),
                borderRadius: previewRadius,
                fontFamily: `"${theme.bodyFont}", sans-serif`,
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="px-3 py-1 text-label-sm font-semibold inline-flex items-center gap-1.5"
                  style={{
                    backgroundColor: `${theme.secondaryColor}1F`,
                    color: theme.secondaryColor,
                    borderRadius: previewRadius,
                  }}
                >
                  <span className="material-symbols-outlined text-[14px]">movie_filter</span>
                  ADMIN LIVE PREVIEW · {theme.presetName}
                </span>
                <div className="flex items-center gap-1" style={{ color: theme.primaryColor }}>
                  <span className={previewIconClass}>icecream</span>
                  <span className={previewIconClass}>celebration</span>
                  <span className={previewIconClass}>local_cafe</span>
                </div>
              </div>

              {/* Live Cinematic Hero Carousel right inside Admin Dashboard */}
              <CinematicHeroCarousel
                theme={theme}
                headline={heroHeadline}
                compact
                borderRadius={previewRadius}
              >
                <div className="flex flex-wrap gap-1.5">
                  <span
                    className="px-3 py-1 text-[11px] font-semibold"
                    style={getButtonInlineStyle(theme, 'cta')}
                  >
                    Order Online →
                  </span>
                  <span
                    className="px-3 py-1 text-[11px] font-semibold border border-white/70 text-white"
                    style={{ borderRadius: previewRadius }}
                  >
                    Most Loved Picks
                  </span>
                </div>
              </CinematicHeroCarousel>

              {/* Effects Summary & Schedule Status Strip */}
              <div
                className={`p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${getCardEffectClasses(theme)}`}
                style={getCardInlineStyle(theme)}
              >
                <span className="flex items-center gap-1.5 font-medium" style={{ color: theme.primaryColor }}>
                  <span className="material-symbols-outlined text-[16px]">schedule</span>
                  Auto-Carousel: {liveSlideCount} Live · {scheduledSlideCount} Scheduled
                </span>
                <span className="font-mono text-[10px] opacity-75">
                  {theme.cardHoverEffect ?? 'gentle-lift'} · {theme.buttonStyle ?? 'solid'} · {autoplaySeconds}s
                </span>
              </div>

              {featuredAdvertisementVideo?.videoUrl && (
                <div className="flex flex-col gap-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider opacity-75">
                    Live Advertisement Video Preview
                  </p>
                  <SlowMoVideoPlayer
                    src={featuredAdvertisementVideo.videoUrl}
                    poster={featuredAdvertisementVideo.posterUrl}
                    playbackRate={1.0}
                    className="h-32 w-full rounded-md"
                    compact
                  />
                </div>
              )}

              <div
                className={`p-gutter-md flex items-center justify-between gap-3 cursor-pointer ${getCardEffectClasses(theme)}`}
                style={getCardInlineStyle(theme)}
              >
                <div>
                  <p
                    className="font-semibold text-sm"
                    style={{ fontFamily: `"${theme.displayFont}", serif`, color: theme.primaryColor }}
                  >
                    Belgian Dark Truffle + Party Kit
                  </p>
                  <p className="text-xs opacity-70">Pure Veg · Eggless · Hover to preview effect</p>
                </div>
                <span
                  className="px-4 py-2 text-xs font-semibold shrink-0 transition-transform hover:scale-[1.03]"
                  style={getButtonInlineStyle(theme, 'primary')}
                >
                  Order Now
                </span>
              </div>
            </div>
          </aside>
          </div>
          <AppBrandingConfigCard />
          <AdminStorefrontListsCard />
        </div>
      )}

      {/* TAB 2: OWNER ROLE & TOOL ACCESS CONTROL MATRIX */}
      {tab === 'roles' && (
        <div className="flex flex-col gap-gutter-xl">
          {/* Owner Role Preview Switcher */}
          <section className="rounded-lg bg-light-primary text-light-on-primary p-gutter-xl flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-md bg-light-on-primary/15 text-light-on-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  admin_panel_settings
                </span>
              </div>
              <div>
                <h2 className="font-headline text-headline-md">
                  Owner Tool-Access Control &amp; Role Preview
                </h2>
                <p className="font-body text-body-sm text-light-on-primary-container">
                  Decide exactly which admin modules each role can access, create custom roles, or preview the dashboard as any role.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-label text-label-sm text-light-on-primary-container">
                Previewing as:
              </span>
              <select
                value={activeRole}
                onChange={(e) => setActiveRole(e.target.value)}
                className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-primary font-label text-label-md"
              >
                {roleNames.map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>
            </div>
          </section>

          {/* Permissions Matrix */}
          <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm overflow-hidden">
            <div className="px-gutter-xl py-gutter-lg bg-light-surface-container-low border-b border-light-outline-variant/60 flex flex-wrap items-center justify-between gap-gutter-md">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/50 text-light-primary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    security
                  </span>
                </div>
                <div>
                  <h3 className="font-title text-title-lg text-light-on-surface">
                    Role-to-Tool Permissions Matrix
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Check or uncheck tools for each role — changes immediately restrict sidebar access
                  </p>
                </div>
              </div>
              <form onSubmit={handleCreateCustomRole} className="flex items-center gap-2">
                <input
                  type="text"
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  placeholder="New role (e.g. Event Manager)"
                  className="px-gutter-md py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                />
                <button
                  type="submit"
                  className="px-gutter-md py-gutter-xs rounded-md bg-light-primary text-light-on-primary font-label text-label-sm"
                >
                  + Add Role
                </button>
              </form>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low/60 border-b border-light-outline-variant/60">
                  <tr>
                    <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-variant sticky left-0 bg-light-surface-container-low">
                      Admin Module / Tool
                    </th>
                    {roleNames.map((role) => (
                      <th
                        key={role}
                        className="px-gutter-md py-gutter-md font-label text-label-sm text-center text-light-on-surface"
                      >
                        <div className="flex flex-col items-center gap-1">
                          <span className="whitespace-nowrap">{role}</span>
                          {role !== 'Store Owner' && (
                            <button
                              type="button"
                              onClick={() => deleteCustomRole(role)}
                              className="text-[11px] text-light-error hover:underline"
                            >
                              Delete Role
                            </button>
                          )}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant/40">
                  {ALL_MODULE_IDS.map((modId) => (
                    <tr key={modId} className="hover:bg-light-surface-bright">
                      <td className="px-gutter-lg py-gutter-sm font-label text-label-md text-light-on-surface sticky left-0 bg-light-surface-container-lowest">
                        {MODULE_LABELS[modId]}
                      </td>
                      {roleNames.map((role) => {
                        const allowed =
                          role === 'Store Owner' || (rolePermissions[role] ?? []).includes(modId);
                        return (
                          <td key={`${role}-${modId}`} className="px-gutter-md py-gutter-sm text-center">
                            <input
                              type="checkbox"
                              checked={allowed}
                              disabled={role === 'Store Owner'}
                              onChange={() => toggleRoleModule(role, modId)}
                              aria-label={`${role} access to ${MODULE_LABELS[modId]}`}
                              className="w-4 h-4 accent-light-primary cursor-pointer disabled:opacity-60"
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Hidden File Inputs for Team Member & Cloud User Profile Photos */}
          <input
            ref={staffAvatarInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleStaffPhotoSelected}
            className="hidden"
          />
          <input
            ref={newStaffAvatarInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleNewStaffPhotoSelected}
            className="hidden"
          />
          <input
            ref={cloudAvatarInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleCloudUserPhotoSelected}
            className="hidden"
          />

          {/* Team Members CRUD */}
          <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm overflow-hidden">
            <div className="px-gutter-xl py-gutter-lg bg-light-surface-container-low border-b border-light-outline-variant/60 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/50 text-light-primary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    badge
                  </span>
                </div>
                <div>
                  <h3 className="font-title text-title-lg text-light-on-surface">
                    Team Accounts &amp; Assigned Roles
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Click any member&apos;s photo to upload or update their profile image (syncs with Sidebar &amp; Team Chat)
                  </p>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low/50 border-b border-light-outline-variant/50">
                  <tr>
                    <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-variant">
                      Team Member
                    </th>
                    <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-variant">
                      Outlet
                    </th>
                    <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-variant">
                      Role
                    </th>
                    <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-variant text-right">
                      Access
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant/40">
                  {staff.map((member) => {
                    const resolvedPhoto = resolveStaffPhoto(member);
                    const isUploading = uploadingAvatarId === member.id;
                    const avatarTone =
                      member.role === 'Store Owner'
                        ? 'bg-light-primary text-light-on-primary'
                        : member.role === 'Outlet Manager'
                          ? 'bg-light-secondary text-light-on-secondary'
                          : member.role === 'Kitchen Lead'
                            ? 'bg-warning-container text-on-warning-container'
                            : 'bg-info-container text-on-info-container';

                    return (
                      <tr key={member.id} className="hover:bg-light-surface-bright">
                        <td className="px-gutter-lg py-gutter-md">
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              disabled={isUploading}
                              onClick={() => {
                                setAvatarTargetStaffId(member.id);
                                staffAvatarInputRef.current?.click();
                              }}
                              title={`Upload or change profile photo for ${member.name}`}
                              className="relative group w-11 h-11 rounded-full shrink-0 overflow-hidden border border-light-outline-variant/70 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
                            >
                              {resolvedPhoto ? (
                                <img
                                  src={resolvedPhoto}
                                  alt={member.name}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div
                                  className={`w-full h-full flex items-center justify-center font-label text-label-md ${avatarTone}`}
                                >
                                  {getInitials(member.name)}
                                </div>
                              )}
                              <span className="absolute inset-0 bg-black/45 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                <span
                                  className="material-symbols-outlined text-base"
                                  aria-hidden="true"
                                >
                                  photo_camera
                                </span>
                              </span>
                            </button>

                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-title text-title-md text-light-on-surface truncate">
                                  {member.name}
                                </p>
                                {(() => {
                                  const normEmail = member.email.trim().toLowerCase();
                                  const matchedCloud = cloudUsers.find(
                                    (u) => u.email.trim().toLowerCase() === normEmail
                                  );
                                  const matchedInvite = staffInvites.find(
                                    (inv) => inv.email.trim().toLowerCase() === normEmail
                                  );
                                  if (!member.active) {
                                    return (
                                      <span className="text-[11px] font-label text-light-error">
                                        Suspended
                                      </span>
                                    );
                                  }
                                  if (matchedCloud && matchedCloud.role !== 'Customer') {
                                    return (
                                      <span className="text-[11px] font-label text-success">
                                        Cloud Active
                                      </span>
                                    );
                                  }
                                  if (matchedInvite?.active) {
                                    return (
                                      <span className="text-[11px] font-label text-light-secondary">
                                        Invited · Ready for Sign-In
                                      </span>
                                    );
                                  }
                                  return null;
                                })()}
                              </div>
                              <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                                {member.email}
                              </p>
                              <div className="mt-1.5 flex items-center gap-1.5 max-w-[240px]">
                                <Phone className="w-3 h-3 text-light-primary shrink-0" aria-hidden="true" />
                                <input
                                  type="tel"
                                  defaultValue={member.phone ?? ''}
                                  key={`${member.id}-${member.phone ?? ''}`}
                                  aria-label={`Mobile number for ${member.name}`}
                                  placeholder={
                                    member.role === 'POS Cashier'
                                      ? 'POS Desk No. (+91...)'
                                      : 'Add mobile no.'
                                  }
                                  onBlur={(e) => {
                                    const nextVal = e.target.value.trim();
                                    if (nextVal !== (member.phone ?? '').trim()) {
                                      updateStaffPhone(member.id, nextVal);
                                    }
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.currentTarget.blur();
                                    }
                                  }}
                                  className="w-full px-2 py-0.5 rounded border border-light-outline-variant/60 bg-light-surface-bright font-mono text-[11px] text-light-on-surface focus:outline-none focus:ring-1 focus:ring-light-primary"
                                />
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-gutter-lg py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                          {member.role === 'Store Owner' ? (
                            <span className="inline-flex items-center gap-1 font-label text-label-sm text-light-primary">
                              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                                hub
                              </span>
                              All Outlets
                            </span>
                          ) : (
                            <select
                              aria-label={`Assign outlet for ${member.name}`}
                              value={member.outletName}
                              disabled={!isStoreOwner}
                              onChange={async (e) => {
                                const nextOutletName = e.target.value;
                                updateStaffOutlet(member.id, nextOutletName);
                                if (isStoreOwner) {
                                  const matchedOutlet = outlets.find(
                                    (o) => o.name === nextOutletName
                                  );
                                  const nextOutletId =
                                    nextOutletName === 'All Outlets'
                                      ? 'all'
                                      : (matchedOutlet?.id ?? outlets[0]?.id ?? 'outlet-01');
                                  const baseCloudRole = isCloudLoginRole(member.role)
                                    ? member.role
                                    : 'Outlet Manager';
                                  const customRoleLabel = isCloudLoginRole(member.role)
                                    ? undefined
                                    : member.role;
                                  try {
                                    await inviteStaffEmail({
                                      name: member.name,
                                      email: member.email,
                                      role: baseCloudRole,
                                      customRole: customRoleLabel,
                                      outletId: nextOutletId,
                                      active: member.active,
                                    });
                                  } catch (err) {
                                    showToast(
                                      formatCloudActionError(
                                        err,
                                        'Could not sync assigned branch to cloud login'
                                      )
                                    );
                                  }
                                }
                              }}
                              className="px-2.5 py-1 rounded-[12px] border border-light-outline-variant bg-light-surface-bright font-body text-body-sm text-light-on-surface disabled:opacity-70 cursor-pointer"
                            >
                              {outlets.map((o) => (
                                <option key={o.id} value={o.name}>
                                  {o.code}: {o.name}
                                </option>
                              ))}
                              <option value="All Outlets">All Outlets (Unlocked)</option>
                            </select>
                          )}
                        </td>
                        <td className="px-gutter-lg py-gutter-md">
                          <select
                            value={member.role}
                            disabled={member.role === 'Store Owner'}
                            onChange={async (e) => {
                              const nextRole = e.target.value;
                              updateStaffRole(member.id, nextRole);
                              if (isStoreOwner) {
                                const matchedOutlet =
                                  outlets.find((o) => o.name === member.outletName) ?? outlets[0];
                                const baseCloudRole = isCloudLoginRole(nextRole)
                                  ? nextRole
                                  : 'Outlet Manager';
                                const customRoleLabel = isCloudLoginRole(nextRole)
                                  ? undefined
                                  : nextRole;
                                try {
                                  await inviteStaffEmail({
                                    name: member.name,
                                    email: member.email,
                                    role: baseCloudRole,
                                    customRole: customRoleLabel,
                                    outletId: matchedOutlet?.id ?? 'outlet-01',
                                    active: member.active,
                                  });
                                } catch (err) {
                                  showToast(
                                    formatCloudActionError(err, 'Could not sync role to cloud login')
                                  );
                                }
                              }
                            }}
                            className="px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-label text-label-sm disabled:opacity-70"
                          >
                            {roleNames.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-gutter-lg py-gutter-md text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={member.role === 'Store Owner'}
                              onClick={async () => {
                                const nextActive = !member.active;
                                toggleStaffActive(member.id);
                                if (isStoreOwner) {
                                  const matchedOutlet =
                                    outlets.find((o) => o.name === member.outletName) ?? outlets[0];
                                  const baseCloudRole = isCloudLoginRole(member.role)
                                    ? member.role
                                    : 'Outlet Manager';
                                  const customRoleLabel = isCloudLoginRole(member.role)
                                    ? undefined
                                    : member.role;
                                  try {
                                    await inviteStaffEmail({
                                      name: member.name,
                                      email: member.email,
                                      role: baseCloudRole,
                                      customRole: customRoleLabel,
                                      outletId: matchedOutlet?.id ?? 'outlet-01',
                                      active: nextActive,
                                    });
                                  } catch (err) {
                                    showToast(
                                      formatCloudActionError(
                                        err,
                                        'Could not sync status to cloud login'
                                      )
                                    );
                                  }
                                }
                              }}
                              className={`px-gutter-md py-gutter-xs rounded-full font-label text-label-sm disabled:opacity-50 ${
                                member.active
                                  ? 'bg-success-container text-on-success-container'
                                  : 'bg-light-surface-container text-light-on-surface-variant'
                              }`}
                            >
                              {member.active ? 'Active' : 'Suspended'}
                            </button>
                            {member.role !== 'Store Owner' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const normalized = member.email.trim().toLowerCase();
                                  deleteStaffMember(member.id);
                                  if (isStoreOwner) {
                                    const matchingInvite = staffInvites.find(
                                      (inv) => inv.email.trim().toLowerCase() === normalized
                                    );
                                    if (matchingInvite) {
                                      try {
                                        await removeStaffInvite(matchingInvite.id);
                                      } catch {
                                        // Non-fatal if already removed
                                      }
                                    }
                                  }
                                }}
                                className="font-label text-label-sm text-light-error hover:underline"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <form
              onSubmit={handleAddStaff}
              className="p-gutter-lg border-t border-light-outline-variant/50 bg-light-surface-container-low/40 flex flex-col gap-2"
            >
              <div className="flex flex-wrap lg:flex-nowrap items-center gap-2">
              <button
                type="button"
                onClick={() => newStaffAvatarInputRef.current?.click()}
                title="Upload profile photo for new staff member"
                className="w-10 h-10 rounded-full border border-dashed border-light-outline-variant bg-light-surface-bright hover:border-light-primary flex items-center justify-center shrink-0 overflow-hidden cursor-pointer"
              >
                {newStaffAvatarUrl ? (
                  <img
                    src={newStaffAvatarUrl}
                    alt="New staff preview"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span
                    className="material-symbols-outlined text-lg text-light-on-surface-variant"
                    aria-hidden="true"
                  >
                    add_a_photo
                  </span>
                )}
              </button>
              <input
                type="text"
                required
                value={newStaffName}
                onChange={(e) => setNewStaffName(e.target.value)}
                placeholder="Staff Full Name"
                className="flex-1 min-w-[160px] px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
              />
              <input
                type="email"
                required
                value={newStaffEmail}
                onChange={(e) => setNewStaffEmail(e.target.value)}
                placeholder="email@onemorescoop.in"
                className="flex-1 min-w-[170px] px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
              />
              <input
                type="tel"
                value={newStaffPhone}
                onChange={(e) => setNewStaffPhone(e.target.value)}
                placeholder="Mobile (+91...)"
                className="w-[140px] px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
              />
              <select
                value={newStaffRole}
                onChange={(e) => setNewStaffRole(e.target.value)}
                className="px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-label text-label-sm"
              >
                {roleNames
                  .filter((r) => r !== 'Store Owner')
                  .map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
              </select>
              <select
                value={newStaffOutlet}
                onChange={(e) => setNewStaffOutlet(e.target.value)}
                className="px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
              >
                {outlets.map((o) => (
                  <option key={o.id} value={o.name}>
                    {o.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="px-gutter-md py-gutter-xs rounded-md bg-light-primary text-light-on-primary font-label text-label-sm whitespace-nowrap shrink-0 cursor-pointer"
              >
                + Add Staff
              </button>
              </div>
              <div className="max-w-md">
                <ImageUrlInputBar
                  compact
                  placeholder="Optional: paste staff avatar URL (Cloudinary / R2 / ImageKit)..."
                  initialValue={
                    newStaffAvatarUrl && !newStaffAvatarUrl.startsWith('data:')
                      ? newStaffAvatarUrl
                      : ''
                  }
                  onApply={(url, provider) => {
                    setNewStaffAvatarUrl(url);
                    showToast(`Staff avatar URL set (${provider})`);
                  }}
                  onError={(msg) => showToast(msg)}
                />
              </div>
            </form>
          </section>

          {/* Firebase Cloud Admin Login Authorization & Website Sync */}
          {isStoreOwner && (
            <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm overflow-hidden">
              <div className="px-gutter-xl py-gutter-lg bg-light-surface-container-low border-b border-light-outline-variant/60 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      cloud_done
                    </span>
                  </div>
                  <div>
                    <h3 className="font-title text-title-lg text-light-on-surface">
                      Firebase Cloud Login &amp; Customer Website Sync
                    </h3>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Pre-authorize staff emails for Admin Login (Google or Email/Password) and publish storefront config to{' '}
                      <span className="font-mono text-xs text-light-primary">
                        {FIREBASE_PROJECT_ID}
                      </span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={async () => {
                    setCloudBusy(true);
                    try {
                      await syncStoreConfigToCloud({
                        storeName: settings.upiPayeeName || 'One More Scoop',
                        tagline:
                          settings.theme.heroTagline ||
                          settings.heroHeadline ||
                          'One More Scoop Renukoot',
                        primaryColor: settings.theme.primaryColor,
                        secondaryColor: settings.theme.secondaryColor,
                        heroOverlayPreset:
                          settings.theme.heroOverlayPreset ?? 'chocolate-vignette',
                        heroOverlayOpacity: settings.theme.heroOverlayOpacity ?? 68,
                        heroAutoplaySeconds: settings.theme.heroAutoplaySeconds ?? 6,
                        outletCount: outlets.length,
                      });
                      showToast('Storefront theme & config synced to Firebase Cloud');
                    } finally {
                      setCloudBusy(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-secondary text-light-on-secondary font-label text-label-sm hover:opacity-90 disabled:opacity-60 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    sync
                  </span>
                  <span>Sync Storefront to Cloud</span>
                </button>
              </div>

              <div className="p-gutter-xl grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl">
                <div className="lg:col-span-7 flex flex-col gap-gutter-md">
                  <div>
                    <p className="font-label text-label-md text-light-on-surface">
                      Authorize Store Owner &amp; Staff Emails ({staffInvites.length})
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                      Add any email as <strong>Store Owner</strong> or Staff. They can sign in with Google or create/sign into an Email &amp; Password account with that email, and re-login anytime after signing out.
                    </p>
                  </div>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const trimmedName = cloudInviteName.trim();
                      const trimmedEmail = cloudInviteEmail.trim().toLowerCase();
                      if (!trimmedName || !trimmedEmail) return;
                      setCloudBusy(true);
                      try {
                        await inviteStaffEmail({
                          name: trimmedName,
                          email: trimmedEmail,
                          role: cloudInviteRole,
                          outletId: cloudInviteOutlet,
                          active: true,
                        });
                        const matchedOutlet =
                          outlets.find((o) => o.id === cloudInviteOutlet) ?? outlets[0];
                        addStaffMember({
                          name: trimmedName,
                          email: trimmedEmail,
                          role: cloudInviteRole,
                          outletName:
                            cloudInviteRole === 'Store Owner'
                              ? 'All Outlets'
                              : (matchedOutlet?.name ?? 'Renukoot Flagship'),
                          active: true,
                        });
                        setCloudInviteName('');
                        setCloudInviteEmail('');
                        showToast(`Authorized & saved ${trimmedName} as ${cloudInviteRole}`);
                      } catch (err) {
                        showToast(
                          formatCloudActionError(err, 'Failed to save user authorization')
                        );
                      } finally {
                        setCloudBusy(false);
                      }
                    }}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2"
                  >
                    <input
                      type="text"
                      required
                      value={cloudInviteName}
                      onChange={(e) => setCloudInviteName(e.target.value)}
                      placeholder="Full Name"
                      className="sm:col-span-3 px-gutter-sm py-gutter-xs rounded-[12px] border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                    />
                    <input
                      type="email"
                      required
                      value={cloudInviteEmail}
                      onChange={(e) => setCloudInviteEmail(e.target.value)}
                      placeholder="staff@onemorescoop.in"
                      className="sm:col-span-4 px-gutter-sm py-gutter-xs rounded-[12px] border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                    />
                    <select
                      value={cloudInviteRole}
                      onChange={(e) =>
                        setCloudInviteRole(
                          e.target.value as
                            | 'Store Owner'
                            | 'Outlet Manager'
                            | 'Kitchen Lead'
                            | 'POS Cashier'
                        )
                      }
                      className="sm:col-span-3 px-gutter-sm py-gutter-xs rounded-[12px] border border-light-outline-variant bg-light-surface-bright font-label text-label-sm"
                    >
                      <option value="Store Owner">Store Owner (All Branches)</option>
                      <option value="Outlet Manager">Outlet Manager</option>
                      <option value="Kitchen Lead">Kitchen Lead</option>
                      <option value="POS Cashier">POS Cashier</option>
                    </select>
                    <button
                      type="submit"
                      disabled={cloudBusy}
                      className="sm:col-span-2 px-gutter-md py-gutter-xs rounded-[12px] bg-light-primary text-light-on-primary font-label text-label-sm disabled:opacity-60 cursor-pointer"
                    >
                      Authorize
                    </button>
                    {cloudInviteRole !== 'Store Owner' && (
                      <div className="sm:col-span-12 flex flex-wrap items-center gap-2 pt-1">
                        <span className="inline-flex items-center gap-1 font-label text-label-sm text-light-on-surface-variant">
                          <span className="material-symbols-outlined text-base text-light-primary" aria-hidden="true">
                            lock
                          </span>
                          Lock Staff Login to Branch:
                        </span>
                        <select
                          aria-label="Assign branch for invited staff"
                          value={cloudInviteOutlet}
                          onChange={(e) => setCloudInviteOutlet(e.target.value)}
                          className="flex-1 min-w-[220px] px-gutter-sm py-1.5 rounded-[12px] border border-light-outline-variant bg-light-surface-bright font-body text-body-sm cursor-pointer"
                        >
                          {outlets.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.code}: {o.name} (Locked)
                            </option>
                          ))}
                          <option value="all">All Outlets (Unlocked Multi-Branch)</option>
                        </select>
                      </div>
                    )}
                  </form>

                  {staffInvites.length === 0 ? (
                    <p className="font-body text-body-sm text-light-on-surface-variant py-2">
                      No additional Owner or Staff Google invites yet. Add a Gmail ID above to grant Store Owner or Staff login access anytime.
                    </p>
                  ) : (
                    <div className="divide-y divide-light-outline-variant/40 border border-light-outline-variant/50 rounded-md">
                      {staffInvites.map((inv) => {
                        const invOutlet = outlets.find((o) => o.id === inv.outletId);
                        const branchBadge =
                          inv.role === 'Store Owner' || inv.outletId === 'all'
                            ? 'All Outlets'
                            : invOutlet
                              ? `${invOutlet.code}: ${invOutlet.name}`
                              : inv.outletId;
                        return (
                        <div
                          key={inv.id}
                          className="px-gutter-md py-gutter-sm flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="font-label text-label-md text-light-on-surface truncate">
                              {inv.name} ·{' '}
                              <span
                                className={
                                  inv.role === 'Store Owner'
                                    ? 'text-light-primary font-bold'
                                    : 'text-light-secondary'
                                }
                              >
                                {inv.role}
                              </span>
                            </p>
                            <p className="font-mono text-xs text-light-on-surface-variant truncate">
                              {inv.email} · {branchBadge}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={cloudBusy}
                            onClick={async () => {
                              setCloudBusy(true);
                              try {
                                await removeStaffInvite(inv.id);
                                showToast(`Revoked invite for ${inv.email}`);
                              } catch (err) {
                                showToast(
                                  formatCloudActionError(err, `Failed to revoke invite for ${inv.email}`)
                                );
                              } finally {
                                setCloudBusy(false);
                              }
                            }}
                            className="font-label text-label-sm text-light-error hover:underline shrink-0 cursor-pointer"
                          >
                            Revoke
                          </button>
                        </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Registered Cloud Accounts & Live Role / Owner Transfer */}
                  <div className="pt-3 border-t border-light-outline-variant/50 flex flex-col gap-2">
                    <p className="font-label text-label-md text-light-on-surface">
                      Registered Cloud Accounts &amp; Role Control ({cloudUsers.length})
                    </p>
                    {cloudUsers.length === 0 ? (
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        Signed-in Google accounts appear here so you can promote a new Store Owner or change/revoke access directly.
                      </p>
                    ) : (
                      <div className="divide-y divide-light-outline-variant/40 border border-light-outline-variant/50 rounded-md">
                        {cloudUsers.map((account) => {
                          const ownerCount = cloudUsers.filter(
                            (u) => u.role === 'Store Owner'
                          ).length;
                          const isOnlyOwner =
                            account.role === 'Store Owner' && ownerCount <= 1;
                          const isSelf = account.uid === userProfile?.uid;

                          return (
                            <div
                              key={account.uid}
                              className="px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <button
                                  type="button"
                                  disabled={uploadingAvatarId === account.uid}
                                  onClick={() => {
                                    setAvatarTargetCloudUid(account.uid);
                                    cloudAvatarInputRef.current?.click();
                                  }}
                                  title={`Change profile photo for ${account.displayName}`}
                                  className="relative group w-9 h-9 rounded-full overflow-hidden border border-light-outline-variant/60 shrink-0 cursor-pointer"
                                >
                                  {account.photoURL ? (
                                    <img
                                      src={account.photoURL}
                                      alt={account.displayName}
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <div className="w-full h-full bg-light-surface-container text-light-primary flex items-center justify-center font-label text-xs">
                                      {(account.displayName || account.email || 'U')
                                        .slice(0, 1)
                                        .toUpperCase()}
                                    </div>
                                  )}
                                  <span className="absolute inset-0 bg-black/45 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                    <span className="material-symbols-outlined text-sm" aria-hidden="true">
                                      photo_camera
                                    </span>
                                  </span>
                                </button>
                                <div className="min-w-0">
                                  <p className="font-label text-label-md text-light-on-surface truncate">
                                    {account.displayName}
                                    {isSelf ? ' (You)' : ''}
                                  </p>
                                  <p className="font-mono text-[11px] text-light-on-surface-variant truncate">
                                    {account.email}
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                {account.role !== 'Store Owner' && account.role !== 'Customer' && (
                                  <select
                                    aria-label={`Assign branch for ${account.email}`}
                                    value={
                                      account.outletId === 'out_renukoot'
                                        ? (outlets[0]?.id ?? 'outlet-01')
                                        : (account.outletId || outlets[0]?.id || 'outlet-01')
                                    }
                                    disabled={cloudBusy}
                                    onChange={async (e) => {
                                      const nextOutletId = e.target.value;
                                      setCloudBusy(true);
                                      try {
                                        await updateCloudUserOutlet(account.uid, nextOutletId);
                                        const matchedStaff = staff.find(
                                          (s) =>
                                            s.email.trim().toLowerCase() ===
                                            account.email.trim().toLowerCase()
                                        );
                                        const matchedOutlet = outlets.find(
                                          (o) => o.id === nextOutletId
                                        );
                                        if (matchedStaff) {
                                          updateStaffOutlet(
                                            matchedStaff.id,
                                            nextOutletId === 'all'
                                              ? 'All Outlets'
                                              : (matchedOutlet?.name ?? 'Renukoot Flagship')
                                          );
                                        }
                                        showToast(
                                          `Locked ${account.email} to ${
                                            nextOutletId === 'all'
                                              ? 'All Outlets'
                                              : (matchedOutlet?.code ?? nextOutletId)
                                          }`
                                        );
                                      } finally {
                                        setCloudBusy(false);
                                      }
                                    }}
                                    className="px-2.5 py-1 rounded-[12px] border border-light-outline-variant bg-light-surface-bright font-body text-xs cursor-pointer disabled:opacity-60"
                                  >
                                    {outlets.map((o) => (
                                      <option key={o.id} value={o.id}>
                                        {o.code}: {o.name.split('(')[0].trim()}
                                      </option>
                                    ))}
                                    <option value="all">All Outlets</option>
                                  </select>
                                )}

                                <select
                                  aria-label={`Change cloud role for ${account.email}`}
                                  value={account.role}
                                  disabled={cloudBusy}
                                  onChange={async (e) => {
                                    const nextRole = e.target.value as AdminUserRole;
                                    if (nextRole === account.role) return;
                                    if (isOnlyOwner && nextRole === 'Customer') {
                                      showToast(
                                        'Promote another account to Store Owner before setting the only owner to Customer.'
                                      );
                                      return;
                                    }
                                    setCloudBusy(true);
                                    try {
                                      await updateCloudUserRole(account.uid, nextRole);
                                      const matchedStaff = staff.find(
                                        (s) =>
                                          s.email.trim().toLowerCase() ===
                                          account.email.trim().toLowerCase()
                                      );
                                      if (matchedStaff && nextRole !== 'Customer') {
                                        updateStaffRole(matchedStaff.id, nextRole);
                                      }
                                      showToast(`Updated ${account.email} to ${nextRole}`);
                                    } finally {
                                      setCloudBusy(false);
                                    }
                                  }}
                                  className="px-2.5 py-1 rounded-[12px] border border-light-outline-variant bg-light-surface-bright font-label text-label-sm cursor-pointer disabled:opacity-60"
                                >
                                  <option value="Store Owner">Store Owner</option>
                                  <option value="Outlet Manager">Outlet Manager</option>
                                  <option value="Kitchen Lead">Kitchen Lead</option>
                                  <option value="POS Cashier">POS Cashier</option>
                                  <option value="Customer">Customer (No Admin)</option>
                                </select>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-5 flex flex-col gap-gutter-sm">
                  <p className="font-label text-label-md text-light-on-surface">
                    Recent Admin Sign-In Activity
                  </p>
                  {recentSessions.length === 0 ? (
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Sign-in audit records appear here automatically after each Owner or Staff login.
                    </p>
                  ) : (
                    <ul className="divide-y divide-light-outline-variant/40 border border-light-outline-variant/50 rounded-md">
                      {recentSessions.slice(0, 5).map((sess) => (
                        <li key={sess.id} className="px-gutter-md py-gutter-sm">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-label text-label-sm text-light-on-surface truncate">
                              {sess.displayName}
                            </span>
                            <span className="font-label text-[11px] text-light-secondary shrink-0">
                              {sess.role}
                            </span>
                          </div>
                          <p className="font-mono text-[11px] text-light-on-surface-variant truncate mt-0.5">
                            {sess.email} · {sess.signedInAt}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 3: STORE, TAX & POS CONFIG */}
      {tab === 'pos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
          <form
            onSubmit={handleSavePosSettings}
            className="lg:col-span-7 rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col gap-gutter-md"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-md bg-light-surface-container-low text-light-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  receipt_long
                </span>
              </div>
              <h2 className="font-title text-title-lg text-light-on-surface">
                Tax, Packaging &amp; POS Rules
              </h2>
            </div>

            <label className="flex items-center gap-gutter-sm cursor-pointer">
              <input
                type="checkbox"
                checked={heroBannerActive}
                onChange={(e) => setHeroBannerActive(e.target.checked)}
                className="w-4 h-4 accent-light-primary"
              />
              <span className="font-body text-body-md text-light-on-surface">
                Show Full-Width Signature Feast Banner on Storefront Landing Page
              </span>
            </label>

            <div className="grid grid-cols-2 gap-gutter-md">
              <div>
                <label className="block font-label text-label-md mb-1">GST Rate (%)</label>
                <input
                  type="number"
                  min={0}
                  max={28}
                  value={gstRate}
                  onChange={(e) => setGstRate(e.target.value)}
                  className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-mono-md tabular-nums"
                />
              </div>
              <div>
                <label className="block font-label text-label-md mb-1">Dry-Ice Packaging (₹)</label>
                <input
                  type="number"
                  min={0}
                  max={200}
                  value={packagingFee}
                  onChange={(e) => setPackagingFee(e.target.value)}
                  className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-mono-md tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <div>
                <label className="block font-label text-label-md mb-1">KDS SLA Alert (mins)</label>
                <input
                  type="number"
                  min={2}
                  max={30}
                  value={kdsMins}
                  onChange={(e) => setKdsMins(e.target.value)}
                  className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-mono-md tabular-nums"
                />
              </div>
              <div>
                <label className="block font-label text-label-md mb-1">Scoop Points Earn / ₹100</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={loyaltyPts}
                  onChange={(e) => setLoyaltyPts(e.target.value)}
                  className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-mono-md tabular-nums"
                />
              </div>
            </div>

            {/* SCOOP CLUB LOYALTY POINTS RULES */}
            {(() => {
              const draftLoyaltyRules = resolveLoyaltyRules({
                loyaltyPointsPer100: Number(loyaltyPts),
                loyaltyRedeemPointsPerRupee: Number(loyaltyRedeemRate),
                loyaltyMinRedeemPoints: Number(loyaltyMinRedeem),
                loyaltyMaxBillRedeemPercent: Number(loyaltyMaxBillPct),
                loyaltyWelcomeBonusPoints: Number(loyaltyWelcomePts),
              });
              const sample67 = computeRedemptionAllowance(67, 500, draftLoyaltyRules);
              return (
                <div className="rounded-lg bg-[#FFFBF4] border border-light-outline-variant/80 p-gutter-lg flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-title text-title-sm text-[#1D1B17]">
                        Scoop Club Loyalty Points Rules
                      </h3>
                      <p className="font-body text-[11px] text-[#6B5A52]">
                        Synced live across Storefront Cart, Member Wallet, Walk-in POS &amp; Customers CRM
                      </p>
                    </div>
                    <span className="font-mono text-[11px] font-semibold text-[#1E6B43] tabular-nums">
                      {draftLoyaltyRules.redeemPointsPerRupee} pts = ₹1 off · Min{' '}
                      {draftLoyaltyRules.effectiveMinRedeemPoints} pts
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block font-label text-label-sm text-[#411902] mb-1">
                        Pts per ₹1 OFF
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={loyaltyRedeemRate}
                        onChange={(e) => setLoyaltyRedeemRate(e.target.value)}
                        className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-white font-mono text-mono-md tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-label text-label-sm text-[#411902] mb-1">
                        Min Redeem (Pts)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={1000}
                        value={loyaltyMinRedeem}
                        onChange={(e) => setLoyaltyMinRedeem(e.target.value)}
                        className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-white font-mono text-mono-md tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-label text-label-sm text-[#411902] mb-1">
                        Max Bill Pay (%)
                      </label>
                      <input
                        type="number"
                        min={10}
                        max={100}
                        value={loyaltyMaxBillPct}
                        onChange={(e) => setLoyaltyMaxBillPct(e.target.value)}
                        className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-white font-mono text-mono-md tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-label text-label-sm text-[#411902] mb-1">
                        Signup Bonus (Pts)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={1000}
                        value={loyaltyWelcomePts}
                        onChange={(e) => setLoyaltyWelcomePts(e.target.value)}
                        className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-white font-mono text-mono-md tabular-nums"
                      />
                    </div>
                  </div>

                  <p className="font-body text-[11.5px] text-[#52443D] leading-relaxed tabular-nums">
                    Live preview for a guest with <span className="font-mono font-bold text-[#411902]">67 pts</span> on a ₹500 order:{' '}
                    {sample67.eligible ? (
                      <>
                        Redeem <span className="font-mono font-semibold text-[#1E6B43]">{sample67.maxRedeemablePoints} pts = ₹{sample67.maxRedeemableRupees} off</span>
                        {67 - sample67.maxRedeemablePoints > 0
                          ? ` (${67 - sample67.maxRedeemablePoints} pt remains safely in wallet)`
                          : ''}
                        .
                      </>
                    ) : (
                      <span className="text-[#92400E] font-medium">{sample67.blockedReason}</span>
                    )}{' '}
                    · Tiers: Silver Cone ({TIER_THRESHOLDS.SILVER_POINTS} pts / ₹{TIER_THRESHOLDS.SILVER_SPEND.toLocaleString('en-IN')}) · Gold Scoop ({TIER_THRESHOLDS.GOLD_POINTS} pts / ₹{TIER_THRESHOLDS.GOLD_SPEND.toLocaleString('en-IN')}).
                  </p>
                </div>
              );
            })()}

            {/* BILL MODIFY TIMER & TAMPER-PROOF AUTO-LOCK SECURITY */}
            <div className="rounded-lg bg-[#FFF8EB] border border-[#C98A1A]/45 p-gutter-lg flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-md bg-[#411902] text-white flex items-center justify-center shrink-0">
                    <Timer className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-title text-title-sm text-[#1D1B17]">
                      Bill Modify Window &amp; Auto-Lock Security
                    </h3>
                    <p className="font-body text-[11px] text-[#6B5A52]">
                      POS Admin only · Auto-locks with chime at 00:00 (View, Print, PDF &amp; Tracking remain open)
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[#C98A1A]/40 font-label text-[10.5px] font-semibold text-[#411902] whitespace-nowrap">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#1E6B43]" />
                  Non-Reducible Floor: {billModifyFloor} min
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-6">
                  <label className="block font-label text-label-sm text-[#411902] mb-1">
                    POS Bill Modify Timer (Minutes)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={billModifyFloor}
                      max={180}
                      disabled={!canConfigureBillTimer}
                      value={billModifyMins}
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (raw === '') {
                          setBillModifyMins('');
                          return;
                        }
                        const num = Math.floor(Number(raw));
                        if (Number.isFinite(num) && num < billModifyFloor) {
                          setBillModifyMins(String(billModifyFloor));
                          showToast(
                            `Security Lock: Timer cannot be reduced below ${billModifyFloor} min`
                          );
                          return;
                        }
                        setBillModifyMins(raw);
                      }}
                      onBlur={() => {
                        const num = Math.floor(Number(billModifyMins) || billModifyFloor);
                        if (num < billModifyFloor) {
                          setBillModifyMins(String(billModifyFloor));
                        }
                      }}
                      className="w-full px-gutter-md py-gutter-sm rounded-md border border-[#C98A1A]/50 bg-white font-mono text-mono-md font-bold text-[#411902] tabular-nums disabled:opacity-70 disabled:bg-[#FAF4EC]"
                    />
                    {canConfigureBillTimer && (
                      <button
                        type="button"
                        onClick={() =>
                          setBillModifyMins(
                            String(
                              Math.min(
                                180,
                                Math.max(billModifyFloor, Math.floor(Number(billModifyMins) || billModifyFloor)) + 5
                              )
                            )
                          )
                        }
                        className="px-3 py-2 rounded-md border border-[#D7C2B9] bg-white hover:bg-[#FAF4EC] font-mono text-xs font-bold text-[#411902] whitespace-nowrap shrink-0 cursor-pointer"
                        title="Increase modify window by +5 minutes"
                      >
                        +5m
                      </button>
                    )}
                  </div>
                </div>
                <div className="sm:col-span-6 rounded-md bg-white/90 border border-[#D7C2B9]/70 px-3 py-2 text-[11px] text-[#52443D] flex items-start gap-2">
                  <Lock className="w-3.5 h-3.5 text-[#92400E] shrink-0 mt-0.5" />
                  <span>
                    {canConfigureBillTimer
                      ? `Monotonic clock guard active. Neither system time rollback nor settings can reduce the ${billModifyFloor}m floor or unlock expired bills.`
                      : `Locked by Store Owner (${billModifyFloor} min). Only Store Owner can adjust.`}
                  </span>
                </div>
              </div>
            </div>

            {/* NEW ORDER BELL SOUND & VOLUME DEFAULTS */}
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-gutter-lg flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Volume2 className="w-4 h-4 text-[#411902] shrink-0" />
                  <div>
                    <h3 className="font-title text-title-sm text-light-on-surface">
                      New Order Attention Bell &amp; Volume
                    </h3>
                    <p className="font-body text-[11px] text-light-on-surface-variant">
                      Plays crisp attention chimes on Orders &amp; Kitchen Display (synced with toolbar controls)
                    </p>
                  </div>
                </div>
                <span className="font-mono text-xs font-bold text-[#411902] tabular-nums">
                  {bellVolumeDraft}% Volume
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {NEW_ORDER_BELL_OPTIONS.map((opt) => {
                  const selected = bellSoundDraft === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setBellSoundDraft(opt.id);
                        playNewOrderBell(opt.id, bellVolumeDraft);
                      }}
                      className={`p-2 rounded-md border text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#411902] text-white border-[#411902]'
                          : 'bg-white text-[#1D1B17] border-[#D7C2B9] hover:bg-[#FAF4EC]'
                      }`}
                    >
                      <p className="font-label text-[11px] font-bold truncate">{opt.label}</p>
                      <p
                        className={`text-[10px] truncate mt-0.5 ${
                          selected ? 'text-white/80' : 'text-[#7A6961]'
                        }`}
                      >
                        {opt.hint}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={bellVolumeDraft}
                  aria-label="New order bell volume percent"
                  onChange={(e) => setBellVolumeDraft(Number(e.target.value))}
                  onMouseUp={() => playNewOrderBell(bellSoundDraft, bellVolumeDraft)}
                  onTouchEnd={() => playNewOrderBell(bellSoundDraft, bellVolumeDraft)}
                  className="flex-1 accent-[#411902] cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => playNewOrderBell(bellSoundDraft, bellVolumeDraft)}
                  className="px-3 py-1.5 rounded-full border border-[#D7C2B9] bg-white hover:bg-[#FAF4EC] font-label text-[11px] font-semibold text-[#411902] whitespace-nowrap cursor-pointer"
                >
                  Test Bell
                </button>
              </div>
            </div>

            {/* POS CASHIER DESK CONTACT (DISPLAYED ON CUSTOMER TRACK YOUR ORDER PAGE) */}
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/70 p-gutter-lg flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
                    <Phone className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-title text-title-sm text-light-on-surface">
                      POS Cashier Desk Contact (Order Tracking Calls)
                    </h3>
                    <p className="font-body text-[11px] text-light-on-surface-variant">
                      Customers see this POS Cashier number on Track Your Order to call for bill edits or pickup help (synced with Billing &amp; POS).
                    </p>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-label-sm mb-1">
                    POS Cashier Name
                  </label>
                  <input
                    type="text"
                    value={posCashierNameDraft}
                    onChange={(e) => setPosCashierNameDraft(e.target.value)}
                    placeholder="e.g. Deepak Keshari"
                    className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-sm mb-1">
                    POS Cashier Mobile No.
                  </label>
                  <input
                    type="tel"
                    value={posCashierPhoneDraft}
                    onChange={(e) => setPosCashierPhoneDraft(e.target.value)}
                    placeholder="+91 97952 40890"
                    className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-mono-md tabular-nums"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block font-label text-label-md mb-1">POS Receipt Footer</label>
              <input
                type="text"
                value={footerNote}
                onChange={(e) => setFooterNote(e.target.value)}
                className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
              />
            </div>

            {/* Feedback Link (WhatsApp) & Auto-Calendar Festive Quote Studio */}
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-light-secondary shrink-0" />
                  <div>
                    <h3 className="font-title text-title-sm text-light-on-surface">
                      WhatsApp Review Link &amp; Auto-Calendar Festive Quotes
                    </h3>
                    <p className="font-body text-[11px] text-light-on-surface-variant">
                      Printed bills carry a single prominent UPI Pay QR + Code-128 barcode; automatically detects calendar festivals for bottom bill quotes &amp; WhatsApp bills
                    </p>
                  </div>
                </div>
              </div>

              {/* Automatic Calendar Detection Notice */}
              {(draftOccasionStatus.activeOccasion || draftOccasionStatus.upcomingOccasion) && (
                <div className="rounded-md bg-white border border-light-outline-variant/70 p-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    {draftOccasionStatus.activeOccasion ? (
                      <>
                        <p className="font-label text-label-sm text-light-primary">
                          Active Today on Calendar: {draftOccasionStatus.activeOccasion.name}
                        </p>
                        <p className="font-body text-[11px] text-light-on-surface-variant truncate">
                          Suggested Quote: &ldquo;{draftOccasionStatus.activeOccasion.quote}&rdquo;
                        </p>
                      </>
                    ) : draftOccasionStatus.upcomingOccasion ? (
                      <>
                        <p className="font-label text-label-sm text-light-secondary">
                          Upcoming Calendar Alert: {draftOccasionStatus.upcomingOccasion.occasion.name} (
                          {draftOccasionStatus.upcomingOccasion.dateLabel} ·{' '}
                          {draftOccasionStatus.upcomingOccasion.daysUntil === 0
                            ? 'Today'
                            : `in ${draftOccasionStatus.upcomingOccasion.daysUntil} days`}
                          )
                        </p>
                        <p className="font-body text-[11px] text-light-on-surface-variant truncate">
                          Suggested Quote: &ldquo;{draftOccasionStatus.upcomingOccasion.occasion.quote}&rdquo;
                        </p>
                      </>
                    ) : null}
                  </div>
                  {draftOccasionStatus.upcomingOccasion && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowOccasionQuote(true);
                        setCustomOccasionQuote(
                          draftOccasionStatus.upcomingOccasion!.occasion.quote
                        );
                      }}
                      className="px-3 py-1.5 rounded-full bg-light-primary text-light-on-primary font-label text-[11px] hover:bg-light-primary-container whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Apply Quote Now
                    </button>
                  )}
                </div>
              )}

              <div className="flex flex-col gap-2">
                <label className="inline-flex items-center gap-2 cursor-pointer text-body-sm">
                  <input
                    type="checkbox"
                    checked={showFeedbackQr}
                    onChange={(e) => setShowFeedbackQr(e.target.checked)}
                    className="w-4 h-4 accent-light-primary"
                  />
                  <span>Include Guest Review Link on WhatsApp Digital Bills</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer text-body-sm">
                  <input
                    type="checkbox"
                    checked={showOccasionQuote}
                    onChange={(e) => setShowOccasionQuote(e.target.checked)}
                    className="w-4 h-4 accent-light-primary"
                  />
                  <span>Print Occasional / Festive Quote at Bottom of Bills</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer text-body-sm">
                  <input
                    type="checkbox"
                    checked={autoOccasionQuote}
                    onChange={(e) => setAutoOccasionQuote(e.target.checked)}
                    className="w-4 h-4 accent-light-primary"
                  />
                  <span>Auto-Switch Festive Quote by Calendar Dates (Diwali, Holi, Christmas, etc.)</span>
                </label>
              </div>

              <div>
                <label className="block font-label text-label-sm mb-1">
                  WhatsApp Review URL (Leave blank for Storefront #reviews)
                </label>
                <input
                  type="url"
                  value={feedbackQrUrlDraft}
                  onChange={(e) => setFeedbackQrUrlDraft(e.target.value)}
                  placeholder={resolveFeedbackUrl(settings)}
                  className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-white font-mono text-xs"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="font-label text-label-sm">
                    Custom / Override Bill Quote (Optional)
                  </label>
                  {customOccasionQuote.trim() && (
                    <button
                      type="button"
                      onClick={() => setCustomOccasionQuote('')}
                      className="text-[11px] font-label text-light-secondary hover:underline cursor-pointer"
                    >
                      Clear Override (Use Auto-Calendar)
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={customOccasionQuote}
                  onChange={(e) => setCustomOccasionQuote(e.target.value)}
                  placeholder="Leave blank for automatic calendar/seasonal quote, or type e.g. Happy Diwali!"
                  className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-white font-body text-body-sm"
                />

                {/* Quick Festival Presets */}
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {OCCASION_QUICK_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setShowOccasionQuote(true);
                        setCustomOccasionQuote(preset.quote);
                      }}
                      className={`px-2.5 py-1 rounded-full border font-label text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                        customOccasionQuote === preset.quote
                          ? 'bg-light-primary text-light-on-primary border-light-primary'
                          : 'bg-white text-light-on-surface border-light-outline-variant hover:bg-light-surface-container'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Live Bottom Quote Preview */}
              <div className="rounded-md bg-white border border-dashed border-black/40 p-2.5 text-center">
                <p className="font-mono text-[10px] uppercase tracking-wider text-light-on-surface-variant mb-1">
                  Live Bill Bottom Quote Preview · {draftOccasionStatus.quoteSourceLabel}
                </p>
                <p className="font-mono text-xs font-bold text-black">
                  {draftOccasionStatus.resolvedBillQuote
                    ? `✦ ${draftOccasionStatus.resolvedBillQuote} ✦`
                    : '(Occasional quote hidden on bills)'}
                </p>
              </div>
            </div>

            <label className="flex items-center gap-gutter-sm cursor-pointer py-1">
              <input
                type="checkbox"
                checked={autoPrint}
                onChange={(e) => setAutoPrint(e.target.checked)}
                className="w-4 h-4 accent-light-primary"
              />
              <span className="font-body text-body-md text-light-on-surface">
                Auto-print kitchen ticket on Walk-in POS checkout
              </span>
            </label>

            <button
              type="submit"
              className="w-full py-gutter-sm px-gutter-lg rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container transition-colors cursor-pointer"
            >
              Save Storefront &amp; POS Config
            </button>
          </form>

          <div className="lg:col-span-5 flex flex-col gap-gutter-lg">
            <GoogleBucketSettingsCard />

            <section className="rounded-lg bg-light-surface-container-low p-gutter-xl border border-light-outline-variant/60 flex flex-col gap-gutter-md">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-md bg-light-error-container text-light-on-error-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    restart_alt
                  </span>
                </div>
                <h3 className="font-title text-title-md text-light-on-surface">
                  Restore Storefront Baseline
                </h3>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Reset menu items, theme presets, role permissions, catering bookings, and sample metrics back to default baseline.
              </p>
              <button
                type="button"
                onClick={resetDemoData}
                className="self-start px-gutter-lg py-gutter-sm rounded-full border border-light-error text-light-error font-label text-label-md hover:bg-light-error-container/40"
              >
                Reset All Data
              </button>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
