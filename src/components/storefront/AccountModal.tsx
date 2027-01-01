import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BadgeCheck,
  Cake,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  EyeOff,
  Heart,
  Home,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  MailCheck,
  MapPin,
  Package,
  Pencil,
  Phone,
  QrCode,
  Receipt,
  Save,
  ShieldCheck,
  Sparkles,
  Store,
  Ticket,
  Trash2,
  User,
  UserCheck,
  Utensils,
  X,
  ZoomIn,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { subscribeEnquiries } from '../../services/eventManagementService';
import {
  submitClientQuotationResponse,
  subscribePaymentLedger,
  subscribeQuotations,
} from '../../services/quotationPaymentService';
import {
  BulkInquiry,
  CateringPricingConfig,
  Customer,
  CustomerEnquiryDoc,
  ExhibitionPassDoc,
  LockedCakeDesign,
  MenuItem,
  Order,
  Outlet,
  PaymentLedgerEntryDoc,
  QuotationDoc,
  RetiredPageNotice,
  StoreSettings,
} from '../../types/oms';
import {
  deleteUserExhibitionPass,
  encodeExhibitionQrPayload,
  expirePassOtpInCloud,
  GATE_OTP_TTL_MS,
  getPassOtpRemainingMs,
  isPassOtpActive,
  isPassStatusCheckedIn,
  isPassStatusConfirmed,
  isPassVerifiedFlagActive,
  markOtpKeyExpired,
  readStoredMyPassIds,
  subscribeUserExhibitionPasses,
} from '../../services/exhibitionPassService';
import { ExhibitionQrCode } from '../exhibition/ExhibitionQrCode';
import { VerifiedEntryFlagBadge } from '../exhibition/VerifiedEntryFlagBadge';
import {
  downloadCakeSpecA4Pdf,
  downloadCustomerOrderBillA4Pdf,
} from '../../utils/cakeSpecPdfEngine';
import {
  deleteSavedCustomerCakeDesign,
  readSavedCustomerCakeDesigns,
  resolveOrderItemCakeSpec,
} from '../../utils/customerCakeStorage';
import { formatRemainingCountdown } from '../../services/recycleBinService';
import { cleanBaseAddress, normalizeServiceAreaLabel } from '../../utils/storefrontStorage';
import {
  CustomerProfile,
  LOCAL_AREAS,
  OrderRecord,
  StorefrontRoute,
} from '../../types/storefront';
import { processProductImageFile } from '../../utils/imageUpload';
import {
  calculateLoyaltyDiscountRupees,
  resolveLoyaltyRules,
  resolveScoopTier,
  TIER_THRESHOLDS,
} from '../../utils/loyaltyRules';
import { downloadCateringEstimatePdf } from '../../utils/cateringPdfEngine';
import {
  formatEditWindowBadge,
  getOrderLockState,
} from '../../utils/orderLockTimer';
import { OrderDateTimeBadge } from '../OrderDateTimeBadge';

interface AccountModalProps {
  open: boolean;
  isPublic: boolean;
  profile: CustomerProfile;
  linkedCustomer?: Customer | null;
  settings?: Partial<StoreSettings>;
  favorites: string[];
  menuItems: MenuItem[];
  orders: OrderRecord[];
  outlets?: Outlet[];
  lockedCakeDesigns?: LockedCakeDesign[];
  bulkInquiries?: BulkInquiry[];
  cateringPricing?: CateringPricingConfig;
  onClose: () => void;
  onSaveProfile: (next: CustomerProfile) => void;
  onAccountCreated?: (input: {
    name: string;
    phone: string;
    email: string;
    locality: string;
  }) => void;
  onToggleFavorite: (id: string) => void;
  onOrderFavorite?: (item: MenuItem) => void;
  onTrackOrder: (orderId: string) => void;
  onNavigate: (route: StorefrontRoute) => void;
  onEnterAdmin?: () => void;
  retiredPageNotices?: RetiredPageNotice[];
  visitedPageSlugs?: string[];
  nowMs?: number;
  onOpenRetiredPage?: (slug: string) => void;
  onLoadSavedCake?: (design: LockedCakeDesign) => void;
  onEditOrder?: (order: OrderRecord) => void;
  initialTab?: AccountTabId;
}

export type AccountTabId =
  | 'profile'
  | 'orders'
  | 'cakes'
  | 'enquiries'
  | 'exhibition-passes'
  | 'favorites'
  | 'auth';

const INPUT_BASE_CLS =
  'w-full h-11 rounded-[12px] border border-[#D7C2B9] bg-[#FAF6F0]/65 text-sm font-medium text-[#1D1B17] placeholder:text-[#9E8D84] focus:outline-none focus:bg-white focus:border-[#411902] focus:ring-2 focus:ring-[#411902]/10 transition-colors';

export function AccountModal({
  open,
  isPublic,
  profile,
  linkedCustomer,
  settings,
  favorites,
  menuItems,
  orders,
  outlets = [],
  lockedCakeDesigns = [],
  bulkInquiries = [],
  cateringPricing,
  onClose,
  onSaveProfile,
  onAccountCreated,
  onToggleFavorite,
  onOrderFavorite,
  onTrackOrder,
  onNavigate,
  onEnterAdmin,
  retiredPageNotices = [],
  visitedPageSlugs = [],
  nowMs = Date.now(),
  onOpenRetiredPage,
  onLoadSavedCake,
  onEditOrder,
  initialTab,
}: AccountModalProps) {
  const {
    authProfileLoading,
    firebaseUser,
    userProfile,
    isAuthorizedAdmin,
    isPrimaryOwnerAccount,
    isEmailVerified,
    authActionLoading,
    authError,
    clearAuthError,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendVerificationEmail,
    refreshVerificationStatus,
    sendPasswordReset,
    updateCustomerProfileDetails,
    restoreStoreOwnerRole,
    signOutAdmin,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<AccountTabId>(() =>
    initialTab
      ? initialTab
      : isPublic && (!firebaseUser || !isEmailVerified || isAuthorizedAdmin)
        ? 'auth'
        : 'profile'
  );
  const [savedCakes, setSavedCakes] = useState<LockedCakeDesign[]>(() => readSavedCustomerCakeDesigns());
  const [myExhibitionPasses, setMyExhibitionPasses] = useState<ExhibitionPassDoc[]>([]);
  const [localPassIds, setLocalPassIds] = useState<string[]>(() => readStoredMyPassIds());
  const [liveFlagTickMs, setLiveFlagTickMs] = useState(() => Date.now());
  const [confirmDeletePassId, setConfirmDeletePassId] = useState<string | null>(null);
  const [deletingPassId, setDeletingPassId] = useState<string | null>(null);
  const [passDeleteError, setPassDeleteError] = useState<string | null>(null);
  const [confirmDeleteCakeId, setConfirmDeleteCakeId] = useState<string | null>(null);
  const [zoomCake, setZoomCake] = useState<LockedCakeDesign | null>(null);
  const [downloadingOrderId, setDownloadingOrderId] = useState<string | null>(null);
  const [customerEnquiries, setCustomerEnquiries] = useState<CustomerEnquiryDoc[]>([]);
  const [customerQuotes, setCustomerQuotes] = useState<QuotationDoc[]>([]);
  const [customerReceipts, setCustomerReceipts] = useState<PaymentLedgerEntryDoc[]>([]);
  const [quoteActionBusyId, setQuoteActionBusyId] = useState<string | null>(null);
  const [quoteResponseNote, setQuoteResponseNote] = useState<Record<string, string>>({});
  const [authSubTab, setAuthSubTab] = useState<'signin' | 'signup' | 'reset'>('signin');
  const pendingAdminRedirectRef = useRef(false);
  const wasOpenRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const zoomCakeRef = useRef(zoomCake);
  const expiredOtpCleanupKeysRef = useRef<Set<string>>(new Set());
  onCloseRef.current = onClose;
  zoomCakeRef.current = zoomCake;

  const myCateringBookings = useMemo(() => {
    let savedRefs: string[] = [];
    try {
      const raw = localStorage.getItem('oms_customer_catering_refs_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) savedRefs = parsed;
      }
    } catch {
      savedRefs = [];
    }
    const emailCandidates = new Set(
      [profile.email, firebaseUser?.email]
        .filter(Boolean)
        .map((s) => String(s).trim().toLowerCase())
    );
    const phoneDigits = (profile.phone || '').replace(/[^\d]/g, '').slice(-10);

    return bulkInquiries.filter((inq) => {
      if (savedRefs.includes(inq.id)) return true;
      if (
        inq.customerEmail &&
        emailCandidates.has(inq.customerEmail.trim().toLowerCase())
      ) {
        return true;
      }
      if (phoneDigits.length === 10) {
        const inqPhone = (inq.contactPhone || '').replace(/[^\d]/g, '').slice(-10);
        if (inqPhone === phoneDigits) return true;
      }
      return false;
    });
  }, [bulkInquiries, profile.email, profile.phone, firebaseUser?.email, open]);

  // Local Customer Profile form
  const [name, setName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phone);
  const [email, setEmail] = useState(profile.email);
  const [locality, setLocality] = useState(
    normalizeServiceAreaLabel(profile.locality || LOCAL_AREAS[0])
  );
  const [address, setAddress] = useState(profile.address);
  const [birthday, setBirthday] = useState(profile.birthday || '');
  const [profileSaved, setProfileSaved] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  // Firebase Auth form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [signupName, setSignupName] = useState('');
  const [signupPhone, setSignupPhone] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [showAuthPassword, setShowAuthPassword] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);

  useEffect(() => {
    setName(profile.name);
    setPhone(profile.phone);
    setEmail(profile.email);
    setLocality(normalizeServiceAreaLabel(profile.locality || LOCAL_AREAS[0]));
    setAddress(cleanBaseAddress(profile.address || '', profile.locality || LOCAL_AREAS[0]));
    setBirthday(profile.birthday || '');
  }, [profile]);

  // Only initialize activeTab when the modal transitions from closed -> open.
  // Never reset activeTab on parent re-renders, auth ticks, profile/orders updates, or touch events.
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setSavedCakes(readSavedCustomerCakeDesigns());
      setLocalPassIds(readStoredMyPassIds());
      setConfirmDeleteCakeId(null);
      if (initialTab) {
        setActiveTab(initialTab);
      } else if (isPublic && (!firebaseUser || !isEmailVerified || isAuthorizedAdmin)) {
        setActiveTab('auth');
      } else if (!isPublic) {
        setActiveTab('profile');
      }
    }
    wasOpenRef.current = open;
  }, [open, initialTab, isPublic, firebaseUser, isEmailVerified, isAuthorizedAdmin]);

  // Separate Escape key listener using refs so tab state is never touched
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (zoomCakeRef.current) {
          setZoomCake(null);
        } else {
          onCloseRef.current();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  // Listen for newly generated exhibition passes saved locally in this browser
  useEffect(() => {
    const onSaved = () => setLocalPassIds(readStoredMyPassIds());
    window.addEventListener('oms:exhibition-pass-saved', onSaved);
    return () => window.removeEventListener('oms:exhibition-pass-saved', onSaved);
  }, []);

  const localPassIdsKey = localPassIds.join(',');

  // Real-time Firestore listener for user's Exhibition Passes (UID + normalized phone + email across both collections)
  useEffect(() => {
    const resolvedPhone = userProfile?.phone || profile.phone || '';
    const resolvedEmail = firebaseUser?.email || userProfile?.email || profile.email || '';
    const stablePassIds = localPassIdsKey ? localPassIdsKey.split(',') : [];
    if (!open && !firebaseUser?.uid && !resolvedPhone && !resolvedEmail && stablePassIds.length === 0) {
      return;
    }
    const unsub = subscribeUserExhibitionPasses(
      {
        uid: firebaseUser?.uid,
        phone: resolvedPhone,
        email: resolvedEmail,
        passIds: stablePassIds,
        isStaff: isAuthorizedAdmin,
      },
      setMyExhibitionPasses
    );
    return () => unsub();
  }, [
    open,
    firebaseUser?.uid,
    firebaseUser?.email,
    userProfile?.phone,
    userProfile?.email,
    profile.phone,
    profile.email,
    localPassIdsKey,
    isAuthorizedAdmin,
  ]);

  // Refresh 24h verified badge expiry check every 30s while modal is open
  useEffect(() => {
    if (!open) return;
    const t = window.setInterval(() => setLiveFlagTickMs(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, [open]);

  const hasRequestedGateOtp = useMemo(
    () => myExhibitionPasses.some((p) => p.scanStatus === 'otp_requested' && (p.activeOtp || p.gateOtp)),
    [myExhibitionPasses]
  );

  // Synced 250ms countdown tick & automatic 18s expiry cleanup driven strictly by Firestore otpExpiresAt
  useEffect(() => {
    if (!open || !hasRequestedGateOtp) return;
    const syncAndExpire = () => {
      const now = Date.now();
      setLiveFlagTickMs(now);
      myExhibitionPasses.forEach((p) => {
        if (p.scanStatus !== 'otp_requested') return;
        const code = p.activeOtp || p.gateOtp;
        if (!code) return;
        if (isPassOtpActive(p, now)) return;
        const staleKey = `${p.passId}:${code}:${p.otpGeneratedAtMs || ''}:${p.otpExpiresAt || ''}`;
        markOtpKeyExpired(staleKey);
        if (!expiredOtpCleanupKeysRef.current.has(staleKey)) {
          expiredOtpCleanupKeysRef.current.add(staleKey);
          void expirePassOtpInCloud(p.passId, myExhibitionPasses);
        }
      });
    };
    syncAndExpire();
    const intervalId = window.setInterval(syncAndExpire, 250);
    return () => window.clearInterval(intervalId);
  }, [open, hasRequestedGateOtp, myExhibitionPasses]);

  useEffect(() => {
    if (!open) return;
    const uidFilter = firebaseUser?.uid;
    if (!uidFilter) {
      setCustomerEnquiries([]);
      setCustomerQuotes([]);
      setCustomerReceipts([]);
      return;
    }
    const u1 = subscribeEnquiries({ customerUidOnly: uidFilter }, setCustomerEnquiries);
    const u2 = subscribeQuotations({ clientUidOnly: uidFilter }, setCustomerQuotes);
    const u3 = subscribePaymentLedger({ clientUidOnly: uidFilter }, setCustomerReceipts);
    return () => {
      u1();
      u2();
      u3();
    };
  }, [open, firebaseUser?.uid]);

  useEffect(() => {
    if (!open || !pendingAdminRedirectRef.current) return;
    if (authProfileLoading || !firebaseUser || !isEmailVerified || !userProfile) return;

    pendingAdminRedirectRef.current = false;
    if (isAuthorizedAdmin && onEnterAdmin) {
      onClose();
      onEnterAdmin();
    } else {
      setActiveTab('profile');
    }
  }, [
    open,
    authProfileLoading,
    firebaseUser,
    isEmailVerified,
    userProfile,
    isAuthorizedAdmin,
    onEnterAdmin,
    onClose,
  ]);

  if (!open) return null;

  const loyaltyRules = resolveLoyaltyRules(settings);
  const favoriteItems = menuItems.filter((m) => favorites.includes(m.id));
  const totalPoints = linkedCustomer?.points ?? profile.scoopPoints;
  const redeemableRupees = calculateLoyaltyDiscountRupees(totalPoints, loyaltyRules);
  const remainderPts = totalPoints % loyaltyRules.redeemPointsPerRupee;
  const totalVisits = linkedCustomer?.visits ?? orders.length;
  const totalSpend =
    linkedCustomer?.lifetimeSpend ??
    orders.reduce((sum, ord) => sum + ord.total, 0);
  const memberTier = linkedCustomer?.tier ?? resolveScoopTier(totalSpend, totalPoints);

  const displayAvatar =
    profile.avatarUrl ||
    userProfile?.photoURL ||
    firebaseUser?.photoURL ||
    linkedCustomer?.avatarUrl ||
    undefined;

  const displayName = (name || profile.name || '').trim();

  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError(null);
    setPhotoUploading(true);
    try {
      const result = await processProductImageFile(file);
      if (!result.ok) {
        setPhotoError(result.error);
        return;
      }
      const nextProfile: CustomerProfile = {
        ...profile,
        name: name.trim() || profile.name,
        phone: phone.trim() || profile.phone,
        email: email.trim() || profile.email,
        locality,
        address: address.trim(),
        birthday,
        avatarUrl: result.dataUrl,
      };
      onSaveProfile(nextProfile);
      if (isPublic && firebaseUser && isEmailVerified) {
        void updateCustomerProfileDetails({
          photoURL: result.dataUrl,
        });
      }
      setProfileSaved(true);
      window.setTimeout(() => setProfileSaved(false), 3000);
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleSaveLocalProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const nextProfile: CustomerProfile = {
      ...profile,
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim(),
      locality,
      address: cleanBaseAddress(address, locality),
      birthday,
      avatarUrl: displayAvatar,
    };
    onSaveProfile(nextProfile);
    if (isPublic && firebaseUser && isEmailVerified) {
      void updateCustomerProfileDetails({
        displayName: nextProfile.name,
        phone: nextProfile.phone,
        locality: nextProfile.locality,
        birthday: nextProfile.birthday,
        photoURL: nextProfile.avatarUrl,
      });
    }
    setProfileSaved(true);
    window.setTimeout(() => setProfileSaved(false), 3000);
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthNotice(null);
    clearAuthError();
    pendingAdminRedirectRef.current = true;
    const ok = await signInWithEmail(loginEmail, loginPassword);
    if (ok) {
      setLoginPassword('');
    } else {
      pendingAdminRedirectRef.current = false;
    }
  };

  const handleEmailSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthNotice(null);
    clearAuthError();
    const ok = await signUpWithEmail({
      name: signupName,
      email: signupEmail,
      password: signupPassword,
      phone: signupPhone,
      locality,
    });
    if (ok) {
      onAccountCreated?.({
        name: signupName.trim(),
        phone: signupPhone.trim(),
        email: signupEmail.trim(),
        locality,
      });
      setSignupPassword('');
      setAuthNotice(
        'Account created! Any saved POS counter points & bills for your mobile number are now linked to your account. Verify your email to sync across devices.'
      );
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthNotice(null);
    clearAuthError();
    const ok = await sendPasswordReset(loginEmail);
    if (ok) {
      setAuthNotice(`Password reset link sent to ${loginEmail}.`);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Account and Scoop Club"
      className="fixed inset-0 z-50 bg-[#140A05]/65 backdrop-blur-xs flex items-end md:items-center justify-center p-0 md:p-5"
      onClick={onClose}
    >
      <div
        className="bg-[#FFFDF9] border-t md:border border-[#D7C2B9]/90 rounded-t-[28px] md:rounded-[28px] max-w-[720px] w-full max-h-[92vh] overflow-hidden shadow-[0_32px_80px_-24px_rgba(20,10,5,0.65)] flex flex-col oms-safe-bottom"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
      >
        {/* UNIFIED VELVET-ESPRESSO SCOOP CLUB MEMBER FOLIO HEADER */}
        <div className="relative overflow-hidden bg-gradient-to-br from-[#2B170E] via-[#21110A] to-[#160B06] text-[#FFFDF9] px-6 sm:px-7 pt-6 pb-5 shrink-0">
          {/* Champagne-gold top hairline */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#E6B980]/85 to-transparent"
          />
          {/* Soft ambient candlelight highlight */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-16 w-56 h-56 rounded-full bg-[#E6B980]/[0.11] blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-16 w-56 h-56 rounded-full bg-[#A5374F]/[0.14] blur-3xl"
          />

          <input
            ref={photoInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => void handlePhotoSelected(e)}
            className="hidden"
          />

          {/* Top Identity Row */}
          <div className="relative z-10 flex items-start justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              {/* Sculpted Member Portrait with Direct Camera Trigger */}
              <div className="relative shrink-0">
                {displayAvatar ? (
                  <img
                    src={displayAvatar}
                    alt={displayName || 'Profile Photo'}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-full object-cover ring-2 ring-[#E6B980]/60 ring-offset-2 ring-offset-[#1C0E08] bg-[#2B170E]"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-full bg-gradient-to-br from-[#F5D8A8] to-[#D49752] text-[#26130B] font-display font-bold text-xl flex items-center justify-center ring-2 ring-[#E6B980]/50 ring-offset-2 ring-offset-[#1C0E08]">
                    {displayName ? displayName.slice(0, 1).toUpperCase() : <Award className="w-7 h-7" />}
                  </div>
                )}
                <button
                  type="button"
                  disabled={photoUploading}
                  onClick={() => photoInputRef.current?.click()}
                  aria-label="Change profile photo"
                  title="Change profile photo"
                  className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#E6B980] hover:bg-[#F5D8A8] text-[#26130B] flex items-center justify-center shadow-md border-2 border-[#1C0E08] transition-colors cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold tracking-[0.12em] text-[#E6B980]">
                  <span className="whitespace-nowrap">{memberTier} Tier</span>
                  {linkedCustomer && (
                    <>
                      <span aria-hidden="true" className="hidden sm:inline text-[#E6B980]/45">
                        ·
                      </span>
                      <span className="tracking-normal font-medium text-[#D7C2B9] whitespace-nowrap">
                        POS Counter Synced
                      </span>
                    </>
                  )}
                </div>
                <h2 className="font-display text-lg sm:text-2xl font-bold text-[#FFFDF9] break-words sm:truncate mt-0.5 leading-tight">
                  {displayName || 'Scoop Club Guest'}
                </h2>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5">
                  <button
                    type="button"
                    disabled={photoUploading}
                    onClick={() => photoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#F5D8A8] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Camera className="w-3 h-3" />
                    <span>
                      {photoUploading
                        ? 'Optimizing photo...'
                        : displayAvatar
                          ? 'Change Photo'
                          : 'Upload Profile Photo'}
                    </span>
                  </button>
                  <span aria-hidden="true" className="hidden sm:inline text-[#E6B980]/30 text-xs">
                    ·
                  </span>
                  <span className="text-[11px] text-[#D7C2B9]/85">
                    Shown at Renukoot POS counter
                  </span>
                </div>
                {photoError && (
                  <p className="text-[11px] font-medium text-[#FEB693] mt-1">{photoError}</p>
                )}
                {(() => {
                  const activeVerifiedPass = myExhibitionPasses.find((p) =>
                    isPassVerifiedFlagActive(p, liveFlagTickMs)
                  );
                  if (!activeVerifiedPass) return null;
                  return (
                    <div className="mt-2">
                      <VerifiedEntryFlagBadge pass={activeVerifiedPass} compact />
                    </div>
                  );
                })()}
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close account modal"
              className="w-9 h-9 rounded-full border border-[#E6B980]/25 bg-white/[0.05] hover:bg-[#E6B980]/15 hover:border-[#E6B980]/55 text-[#F5D8A8] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Integrated 3-Column Scoop Club Loyalty Ledger Strip */}
          <div className="relative z-10 mt-5 pt-4 border-t border-[#E6B980]/20 grid grid-cols-3 divide-x divide-[#E6B980]/15">
            <div className="pr-2 sm:pr-3 min-w-0">
              <p className="text-[11px] font-medium text-[#D7C2B9] truncate">Scoop Points</p>
              <p className="font-mono text-sm sm:text-lg font-bold text-[#F5D8A8] tabular-nums mt-0.5 whitespace-nowrap">
                {totalPoints.toLocaleString('en-IN')} Pts
              </p>
              <p className="text-[11px] text-[#A7E3BE] font-medium tabular-nums leading-snug">
                ₹{redeemableRupees.toLocaleString('en-IN')} rewards ready
              </p>
            </div>

            <div className="px-2.5 sm:px-3.5 min-w-0">
              <p className="text-[11px] font-medium text-[#D7C2B9] truncate">Total Visits</p>
              <p className="font-mono text-sm sm:text-lg font-bold text-[#FFFDF9] tabular-nums mt-0.5">
                {totalVisits}
              </p>
              <p className="text-[11px] text-[#D7C2B9]/80 truncate">
                {locality || 'Renukoot'}
              </p>
            </div>

            <div className="pl-2.5 sm:pl-3.5 min-w-0">
              <p className="text-[11px] font-medium text-[#D7C2B9] truncate">Lifetime Spend</p>
              <p className="font-mono text-sm sm:text-lg font-bold text-[#FFFDF9] tabular-nums mt-0.5 whitespace-nowrap">
                ₹{totalSpend.toLocaleString('en-IN')}
              </p>
              <p className="text-[11px] text-[#E6B980]/90 leading-snug">
                {loyaltyRules.redeemPointsPerRupee} pts = ₹1 off
                {remainderPts > 0 ? ` · ${remainderPts} pt saved` : ''}
              </p>
            </div>
          </div>
        </div>

        {/* NAVIGATION TABS */}
        <div className="px-4 sm:px-7 bg-[#FFFDF9] border-b border-[#D7C2B9]/65 flex items-center gap-1 sm:gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden shrink-0">
          {(
            [
              { id: 'profile', label: 'My Profile', count: null },
              { id: 'orders', label: 'Recent Orders', count: orders.length },
              { id: 'cakes', label: 'Saved Cakes', count: savedCakes.length },
              {
                id: 'exhibition-passes',
                label: 'My Exhibition Passes',
                count: myExhibitionPasses.length,
              },
              {
                id: 'enquiries',
                label: 'Event Quotes & Receipts',
                count:
                  myCateringBookings.length +
                  customerEnquiries.length +
                  customerQuotes.length,
              },
              { id: 'favorites', label: 'Saved Favorites', count: favoriteItems.length },
              {
                id: 'auth',
                label: firebaseUser ? 'Cloud Account' : 'Sign In / Create Account',
                count: null,
              },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveTab(tab.id);
                }}
                className={`relative px-3.5 py-3.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                  active
                    ? 'text-[#411902]'
                    : 'text-[#85746C] hover:text-[#411902]'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count !== null && (
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      active ? 'text-[#A5374F] font-bold' : 'text-[#9E8D84]'
                    }`}
                  >
                    ({tab.count})
                  </span>
                )}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-2 bottom-0 h-[2.5px] rounded-t-full bg-[#411902]"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* BODY */}
        <div className="flex-1 overflow-y-auto px-6 sm:px-7 py-6 bg-[#FAF6F0]/55 flex flex-col gap-5">
          {retiredPageNotices.length > 0 && (
            <div className="rounded-2xl bg-[#FFFDF9] border border-[#A5374F]/30 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#411902] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#A5374F]" />
                  <span>Page Removal Notice (48-Hour Window)</span>
                </p>
                <span className="text-[11px] font-medium text-[#7A685F]">
                  Auto-clears when timer ends
                </span>
              </div>
              <div className="divide-y divide-[#F2E7DF]">
                {retiredPageNotices.map((notice) => {
                  const cd = formatRemainingCountdown(notice.expiresAtIso, nowMs);
                  if (cd.expired) return null;
                  const visited = visitedPageSlugs.includes(notice.slug);
                  return (
                    <div
                      key={`acct-retired-${notice.pageId}`}
                      className="pt-2.5 first:pt-1 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[#411902] flex items-center gap-1.5 truncate">
                          <Lock className="w-3 h-3 text-[#A5374F] shrink-0" />
                          <span className="truncate">{notice.title}</span>
                          {visited && (
                            <span className="text-[10px] font-medium text-[#A5374F] shrink-0">
                              · Visited
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-[#6E5B4F] mt-0.5">
                          This page has been retired and will be removed permanently in{' '}
                          <span className="font-mono font-semibold text-[#A5374F] tabular-nums">
                            {cd.label}
                          </span>
                          .
                        </p>
                      </div>
                      {onOpenRetiredPage && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenRetiredPage(notice.slug);
                          }}
                          className="text-[11px] font-semibold text-[#411902] hover:text-[#A5374F] underline underline-offset-2 cursor-pointer shrink-0"
                        >
                          View Notice
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'profile' && (
            <form onSubmit={handleSaveLocalProfile} className="flex flex-col gap-5">
              {profileSaved && (
                <div className="rounded-[12px] bg-[#ECFDF5] border border-[#1E6B43]/30 px-4 py-3 text-xs font-semibold text-[#1E6B43] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Profile saved &amp; synced with Renukoot POS counter!</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#411902]">
                  <span>Full Name</span>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#8C7A72] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Priya Tiwari"
                      className={`${INPUT_BASE_CLS} pl-10 pr-3.5`}
                    />
                  </div>
                </label>

                <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#411902]">
                  <span>WhatsApp / Phone</span>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-[#8C7A72] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98XXX XXXXX"
                      className={`${INPUT_BASE_CLS} pl-10 pr-3.5 font-mono tabular-nums`}
                    />
                  </div>
                </label>

                <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#411902]">
                  <span>Email Address</span>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#8C7A72] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className={`${INPUT_BASE_CLS} pl-10 pr-3.5`}
                    />
                  </div>
                </label>

                <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#411902]">
                  <span>Locality</span>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-[#8C7A72] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={locality}
                      onChange={(e) => setLocality(e.target.value)}
                      className={`${INPUT_BASE_CLS} pl-10 pr-3.5`}
                    >
                      {LOCAL_AREAS.map((area) => (
                        <option key={area} value={area}>
                          {area}
                        </option>
                      ))}
                    </select>
                  </div>
                </label>

                {/* Full-width Delivery Address so long colony addresses never clip */}
                <label className="sm:col-span-2 flex flex-col gap-1.5 text-xs font-semibold text-[#411902]">
                  <span>Delivery Address / Quarter No.</span>
                  <div className="relative">
                    <Home className="w-4 h-4 text-[#8C7A72] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="House / Quarter No., Colony, Street & Landmark"
                      className={`${INPUT_BASE_CLS} pl-10 pr-3.5`}
                    />
                  </div>
                </label>

                <label className="flex flex-col gap-1.5 text-xs font-semibold text-[#411902]">
                  <span>Birthday (Complimentary Treat)</span>
                  <div className="relative">
                    <Cake className="w-4 h-4 text-[#A5374F] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="date"
                      value={birthday}
                      onChange={(e) => setBirthday(e.target.value)}
                      className={`${INPUT_BASE_CLS} pl-10 pr-3.5`}
                    />
                  </div>
                </label>

                <div className="flex flex-col justify-end pb-1">
                  <p className="text-xs font-semibold text-[#411902]">
                    Birthday Scoop Privilege
                  </p>
                  <p className="text-[11.5px] text-[#6B5A52] leading-relaxed mt-0.5">
                    Save your birthday to unlock a personalised WhatsApp wish &amp; complimentary treat from Renukoot Flagship.
                  </p>
                </div>
              </div>

              {/* Scoop Club Points Rules Summary */}
              <div className="rounded-2xl bg-[#FFFBF4] border border-[#D7C2B9]/80 px-4 py-3.5 flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#411902] flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-[#A5374F]" />
                    <span>Scoop Club Points Rules</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigate('menu');
                    }}
                    className="text-[11.5px] font-semibold text-[#1E6B43] hover:underline cursor-pointer"
                  >
                    Order &amp; Redeem in Cart →
                  </button>
                </div>
                <p className="text-[11.5px] text-[#52443D] leading-relaxed">
                  Earn <span className="font-mono font-semibold text-[#411902]">+{loyaltyRules.pointsPer100} pts</span> per ₹100 paid
                  {' · '}Redeem <span className="font-mono font-semibold text-[#1E6B43]">{loyaltyRules.redeemPointsPerRupee} pts = ₹1 off</span>{' '}
                  (min {loyaltyRules.effectiveMinRedeemPoints} pts, up to {loyaltyRules.maxBillRedeemPercent}% of bill).
                  Unused odd points stay safely in your wallet.
                </p>
                <p className="text-[11px] text-[#7A685F] tabular-nums">
                  Tiers: Silver Cone at ₹{TIER_THRESHOLDS.SILVER_SPEND.toLocaleString('en-IN')} spend or {TIER_THRESHOLDS.SILVER_POINTS} pts · Gold Scoop at ₹{TIER_THRESHOLDS.GOLD_SPEND.toLocaleString('en-IN')} spend or {TIER_THRESHOLDS.GOLD_POINTS} pts.
                </p>
              </div>

              {/* Clean Footer Action Row */}
              <div className="pt-4 border-t border-[#D7C2B9]/60 flex flex-wrap items-center justify-between gap-3">
                <p className="text-[11.5px] text-[#6B5A52] inline-flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5 text-[#A5374F] shrink-0" />
                  <span>Auto-syncs with Walk-in POS billing &amp; Scoop Points</span>
                </p>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-gradient-to-b from-[#4B1E05] to-[#341302] hover:from-[#5D2608] hover:to-[#411902] text-[#FFFDF9] text-xs font-semibold shadow-[0_10px_22px_-12px_rgba(65,25,2,0.65)] hover:-translate-y-0.5 transition-all cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Save className="w-3.5 h-3.5 text-[#E6B980]" />
                  <span>Save Profile Details</span>
                </button>
              </div>
            </form>
          )}

          {activeTab === 'orders' && (
            <div className="flex flex-col gap-3">
              {orders.length === 0 ? (
                <div className="py-10 text-center flex flex-col items-center gap-3">
                  <Package className="w-8 h-8 text-[#85746C]" />
                  <p className="text-sm text-[#52443D]">No orders placed yet.</p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigate('menu');
                    }}
                    className="px-5 py-2.5 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Browse Menu
                  </button>
                </div>
              ) : (
                orders.map((ord) => {
                  const syntheticOrd: Order = {
                    id: ord.id.startsWith('#') ? ord.id : `#${ord.id}`,
                    customerName: ord.customerName,
                    customerPhone: ord.customerPhone,
                    outletId: ord.outletId || 'outlet-01',
                    channel: ord.channel || 'Website',
                    fulfillment: ord.fulfillment,
                    status:
                      ord.status ??
                      (ord.statusStep >= 4
                        ? 'Completed'
                        : ord.statusStep === 3
                          ? ord.fulfillment === 'pickup'
                            ? 'Ready'
                            : 'Delivering'
                          : ord.statusStep === 2
                            ? 'Preparing'
                            : 'Queued'),
                    paymentMethod: ord.paymentMethod,
                    total: ord.total,
                    createdAt: ord.createdAt,
                    items: [],
                    itemsSummary: ord.items.map((i) => `${i.qty}× ${i.name}`).join(', '),
                    prepMinutesElapsed: 0,
                    modifyWindowMinutes: ord.modifyWindowMinutes,
                    modifyDeadlineIso: ord.modifyDeadlineIso,
                    modifyLocked: ord.modifyLocked,
                    modifyLockedAtIso: ord.modifyLockedAtIso,
                    isMorningPreOrder: ord.isMorningPreOrder,
                    preOrderOpenAtIso: ord.preOrderOpenAtIso,
                    preOrderConfirmedAtIso: ord.preOrderConfirmedAtIso,
                    preOrderConfirmedBy: ord.preOrderConfirmedBy,
                  };
                  const ordLock = getOrderLockState(
                    syntheticOrd,
                    settings as StoreSettings | undefined,
                    nowMs
                  );
                  const editBadgeLabel = formatEditWindowBadge(
                    ordLock,
                    ord.preOrderOpenAtIso
                  );
                  const canEditOrd =
                    !ordLock.isLocked &&
                    ord.status !== 'Cancelled' &&
                    ord.status !== 'Completed';

                  return (
                  <div
                    key={ord.id}
                    className="rounded-2xl bg-[#FFFDF9] border border-[#D7C2B9]/80 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:border-[#C98A1A]/55 transition-colors min-w-0 overflow-hidden"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between sm:justify-start gap-x-2 gap-y-1 text-xs">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                          <p className="font-mono text-sm font-bold text-[#411902] whitespace-nowrap">
                            #{ord.id}
                          </p>
                          <span aria-hidden="true" className="hidden sm:inline text-[#C9B3A8]">
                            ·
                          </span>
                          <span
                            className={`text-[11px] font-semibold whitespace-nowrap ${
                              ord.channel === 'Walk-in POS'
                                ? 'text-[#7A3516]'
                                : 'text-[#1E6B43]'
                            }`}
                          >
                            {ord.channel === 'Walk-in POS' ? 'POS Counter Bill' : 'Online Order'}
                          </span>
                          {ord.isMorningPreOrder && ord.status !== 'Cancelled' && !ord.preOrderConfirmedAtIso && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-[10px] font-bold whitespace-nowrap">
                              🌅 Morning Pre-Order • Call to Confirm
                            </span>
                          )}
                          {ord.isMorningPreOrder && ord.status !== 'Cancelled' && ord.preOrderConfirmedAtIso && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-900 text-[10px] font-bold whitespace-nowrap">
                              Confirmed
                            </span>
                          )}
                          {ord.status === 'Cancelled' && (
                            <span className="px-2 py-0.5 rounded-full bg-[#FEE2E2] text-[#991B1B] text-[10px] font-bold whitespace-nowrap">
                              Cancelled
                            </span>
                          )}
                          {ord.lastEditedAtIso && ord.status !== 'Cancelled' && (
                            <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] text-[10px] font-bold whitespace-nowrap">
                              Updated
                            </span>
                          )}
                          {ord.status !== 'Cancelled' && !canEditOrd && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F5EFE6] border border-[#D7C2B9] text-[#6B5A52] text-[10px] font-semibold whitespace-nowrap">
                              <Lock className="w-2.5 h-2.5" />
                              Locked
                            </span>
                          )}
                        </div>
                        <span
                          className={`sm:hidden font-mono text-sm font-bold tabular-nums whitespace-nowrap ${
                            ord.status === 'Cancelled'
                              ? 'line-through text-[#991B1B]'
                              : 'text-[#1D1B17]'
                          }`}
                        >
                          ₹{ord.total.toLocaleString('en-IN')}
                        </span>
                      </div>

                      <div className="text-xs text-[#52443D] flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="whitespace-nowrap font-medium">
                          {ord.items.length} item(s)
                        </span>
                        <span aria-hidden="true" className="text-[#C9B3A8]">
                          ·
                        </span>
                        <OrderDateTimeBadge
                          value={ord.createdAt}
                          recordId={ord.id}
                          variant="storefront"
                        />
                        <span aria-hidden="true" className="hidden sm:inline text-[#C9B3A8]">
                          ·
                        </span>
                        <span
                          className={`hidden sm:inline font-mono font-bold tabular-nums whitespace-nowrap ${
                            ord.status === 'Cancelled'
                              ? 'line-through text-[#991B1B]'
                              : 'text-[#1D1B17]'
                          }`}
                        >
                          ₹{ord.total.toLocaleString('en-IN')}
                        </span>
                      </div>

                      {ord.status === 'Cancelled' && ord.cancelReason && (
                        <p className="text-[11px] text-[#991B1B] break-words sm:truncate">
                          Reason: {ord.cancelReason}
                        </p>
                      )}
                      {ord.items.length > 0 && (
                        <p className="text-[11px] text-[#7A6961] line-clamp-2 sm:truncate">
                          {ord.items.map((it) => `${it.qty}× ${it.name}`).join(', ')}
                        </p>
                      )}
                    </div>
                    <div className="grid grid-cols-2 sm:flex sm:items-center sm:flex-wrap sm:justify-end gap-2 pt-2.5 sm:pt-0 border-t border-[#EFE2D8] sm:border-t-0 shrink-0 w-full sm:w-auto">
                      {canEditOrd && onEditOrder && (
                        <button
                          type="button"
                          onClick={() => onEditOrder(ord)}
                          className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1 w-full sm:w-auto px-3 py-2 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-300 text-xs font-bold text-amber-900 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Pencil className="w-3 h-3 shrink-0" />
                          <span>Edit Order • {editBadgeLabel}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={downloadingOrderId === ord.id}
                        onClick={() => {
                          void (async () => {
                            setDownloadingOrderId(ord.id);
                            try {
                              const outlet = outlets.find((o) => o.id === ord.outletId) ?? outlets[0];
                              const localPool = [...lockedCakeDesigns, ...readSavedCustomerCakeDesigns()];
                              const cakeEntry = ord.items
                                .map((it) => ({
                                  it,
                                  spec: resolveOrderItemCakeSpec(
                                    {
                                      menuItemId: it.menuItemId,
                                      name: it.name,
                                      qty: it.qty,
                                      unitPrice: it.unitPrice,
                                      notes: it.giftNote,
                                      customCakeLockCode: it.customCakeLockCode,
                                      customCakeSpec: it.customCakeSpec,
                                    },
                                    localPool
                                  ),
                                }))
                                .find((x) => Boolean(x.spec));
                              if (cakeEntry?.spec) {
                                await downloadCakeSpecA4Pdf(cakeEntry.spec, {
                                  order: {
                                    id: ord.id.startsWith('#') ? ord.id : `#${ord.id}`,
                                    customerName: ord.customerName,
                                    customerPhone: ord.customerPhone,
                                    address: ord.address,
                                    outletId: ord.outletId || 'outlet-01',
                                    channel: ord.channel || 'Website',
                                    fulfillment: ord.fulfillment,
                                    status: ord.status || 'Queued',
                                    paymentMethod: ord.paymentMethod,
                                    total: ord.total,
                                    createdAt: ord.createdAt,
                                    items: [],
                                    itemsSummary: ord.items.map((i) => `${i.qty}× ${i.name}`).join(', '),
                                    prepMinutesElapsed: 0,
                                  },
                                  outlet,
                                  settings: settings as StoreSettings | undefined,
                                  itemQty: cakeEntry.it.qty,
                                  itemUnitPrice: cakeEntry.it.unitPrice,
                                  audience: 'customer',
                                  billSummary: {
                                    subtotal: ord.subtotal,
                                    discountAmount: ord.discountAmount,
                                    promoCode: ord.promoCode,
                                    loyaltyDiscount: ord.loyaltyDiscount,
                                    pointsRedeemed: ord.pointsRedeemed,
                                    packagingFee: ord.packagingFee,
                                    total: ord.total,
                                    paymentMethod: ord.paymentMethod,
                                  },
                                });
                              } else {
                                await downloadCustomerOrderBillA4Pdf(ord, {
                                  outlet,
                                  settings: settings as StoreSettings | undefined,
                                });
                              }
                            } finally {
                              setDownloadingOrderId(null);
                            }
                          })();
                        }}
                        title="Download A4 Order Bill PDF"
                        className="inline-flex items-center justify-center gap-1 w-full sm:w-auto px-3 py-2 rounded-full border border-[#D7C2B9] bg-white hover:bg-[#411902] hover:text-[#F5D8A8] text-xs font-semibold text-[#411902] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
                      >
                        <Download className="w-3.5 h-3.5 shrink-0" />
                        <span>{downloadingOrderId === ord.id ? 'Saving...' : 'A4 PDF'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onTrackOrder(ord.id);
                        }}
                        className="inline-flex items-center justify-center w-full sm:w-auto px-4 py-2 rounded-full bg-[#F5EDE3] hover:bg-[#411902] hover:text-white text-xs font-semibold text-[#411902] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Track Order →
                      </button>
                    </div>
                  </div>
                  );
                })
              )}
            </div>
          )}

          {activeTab === 'exhibition-passes' && (
            <div className="flex flex-col gap-4">
              {myExhibitionPasses.length === 0 ? (
                <div className="py-10 text-center flex flex-col items-center gap-3 rounded-2xl bg-[#FFFDF9] border border-dashed border-[#D7C2B9] px-6">
                  <Ticket className="w-8 h-8 text-[#A5374F]" />
                  <p className="font-display text-lg font-bold text-[#1D1B17]">
                    No Exhibition Passes Yet
                  </p>
                  <p className="text-xs text-[#52443D] max-w-sm leading-relaxed">
                    Register for the live Food &amp; Lifestyle Exhibition to receive your instant QR
                    visitor pass, live gate OTP verification, and 24-hour Authentic Entry badge.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigate('food-exhibition');
                    }}
                    className="px-5 py-2.5 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Reserve Exhibition QR Pass →
                  </button>
                </div>
              ) : (
                myExhibitionPasses.map((pass) => {
                  const flagActive = isPassVerifiedFlagActive(pass, liveFlagTickMs);
                  const otpLive = isPassOtpActive(pass, liveFlagTickMs);
                  const otpCode = pass.activeOtp || pass.gateOtp || '';
                  const otpRemainingMs = otpLive ? getPassOtpRemainingMs(pass, liveFlagTickMs) : 0;
                  const otpRemainingSec =
                    otpRemainingMs <= 0 ? 0 : Math.min(18, Math.ceil(otpRemainingMs / 1000));
                  const otpProgressPct = Math.max(
                    0,
                    Math.min(100, (otpRemainingMs / GATE_OTP_TTL_MS) * 100)
                  );
                  const otpUrgent = otpRemainingSec <= 5;
                  const organizerConfirmed =
                    isPassStatusConfirmed(pass.status) || isPassStatusCheckedIn(pass.status);
                  const checkedIn = isPassStatusCheckedIn(pass.status) || pass.scanStatus === 'verified';
                  return (
                    <article
                      key={pass.passId}
                      className="rounded-2xl bg-[#FFFDF9] border border-[#D7C2B9] overflow-hidden shadow-xs"
                    >
                      <div className="px-4 py-3 bg-[#1B1511] text-white flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[10.5px] uppercase tracking-[0.16em] text-[#E6B980] truncate">
                            {pass.editionTitle}
                          </p>
                          <p className="font-mono text-sm font-bold tracking-wider">
                            {pass.passId}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold whitespace-nowrap inline-flex items-center gap-1 ${
                            flagActive || checkedIn
                              ? 'bg-[#1E6B43] text-white'
                              : otpLive
                                ? 'bg-[#F59E0B] text-[#1D140E]'
                                : organizerConfirmed
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-white/15 text-[#F5D8A8]'
                          }`}
                        >
                          {flagActive || checkedIn ? (
                            <>
                              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                              <span>Verified Entry</span>
                            </>
                          ) : otpLive ? (
                            <span>OTP Ready — Read to Admin</span>
                          ) : organizerConfirmed ? (
                            <>
                              <BadgeCheck className="w-3.5 h-3.5 shrink-0" />
                              <span>Confirmed by Organizer</span>
                            </>
                          ) : pass.entryMode === 'paid' ? (
                            <span>Paid Pass · ₹{pass.ticketPriceInr}</span>
                          ) : (
                            <span>Free / Nisulk Pass</span>
                          )}
                        </span>
                      </div>

                      <div className="p-4 sm:p-5 flex flex-col gap-4">
                        {flagActive && (
                          <VerifiedEntryFlagBadge
                            pass={pass}
                            onExpired={() => setLiveFlagTickMs(Date.now())}
                          />
                        )}

                        {organizerConfirmed && (
                          <div className="rounded-xl bg-emerald-50 border border-emerald-300 px-3.5 py-2.5 flex items-center justify-between gap-2 flex-wrap">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                              <BadgeCheck className="w-4 h-4 shrink-0 text-emerald-600" />
                              <span>Confirmed by Organizer</span>
                            </span>
                            {pass.confirmedAt && (
                              <span className="font-mono text-[10.5px] text-emerald-700/90">
                                {new Date(pass.confirmedAt).toLocaleString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            )}
                          </div>
                        )}

                        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
                          <div className="flex flex-col items-center gap-2.5 shrink-0 w-full sm:w-[248px]">
                            <ExhibitionQrCode
                              value={encodeExhibitionQrPayload(pass)}
                              qrDataUrl={pass.qrDataUrl}
                              size={156}
                              alt={`QR Code for ${pass.passId}`}
                            />
                            <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-[#411902]">
                              <QrCode className="w-3.5 h-3.5 text-[#A5374F]" />
                              <span>{pass.passId}</span>
                            </span>

                            {/* Inline Gate Verification State Directly Below QR Code (PC & Mobile Sync) */}
                            {otpLive ? (
                              <div className="w-full max-w-[300px] sm:max-w-none rounded-2xl bg-gradient-to-b from-[#FFF9EE] via-[#FFF4DD] to-[#F7E6C4] border-2 border-[#C98E40] p-3.5 shadow-[0_8px_24px_rgba(160,104,28,0.16)] transition-all duration-300">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A4B1A]">
                                    <KeyRound className="w-3 h-3 shrink-0 text-[#B87A24]" />
                                    <span>Live Gate OTP</span>
                                  </span>
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-mono font-bold tabular-nums border transition-colors ${
                                      otpUrgent
                                        ? 'bg-red-100 border-red-300 text-red-700'
                                        : 'bg-[#411902] border-[#C98E40]/60 text-[#F5D8A8]'
                                    }`}
                                  >
                                    <Clock className="w-2.5 h-2.5 shrink-0" />
                                    <span>{otpRemainingSec}s</span>
                                  </span>
                                </div>

                                <p className="mt-2.5 text-center font-mono text-[26px] leading-none font-extrabold text-[#2C160C] tabular-nums tracking-[0.12em] select-all">
                                  {otpCode.split('').join(' ')}
                                </p>

                                <div className="mt-3 space-y-1.5">
                                  <div className="w-full h-1.5 rounded-full bg-[#C98E40]/20 overflow-hidden">
                                    <div
                                      className={`h-full rounded-full transition-all duration-200 ease-linear ${
                                        otpUrgent
                                          ? 'bg-gradient-to-r from-[#C2410C] to-[#DC2626]'
                                          : 'bg-gradient-to-r from-[#B87A24] via-[#D4A359] to-[#E6B980]'
                                      }`}
                                      style={{ width: `${otpProgressPct}%` }}
                                    />
                                  </div>
                                  <p
                                    className={`text-center text-[10.5px] font-semibold leading-tight transition-colors ${
                                      otpUrgent ? 'text-[#B91C1C]' : 'text-[#6D471F]'
                                    }`}
                                  >
                                    Valid for 18s • Read to Gate Admin
                                  </p>
                                </div>
                              </div>
                            ) : checkedIn || flagActive ? (
                              <div className="w-full max-w-[300px] sm:max-w-none rounded-xl bg-emerald-50 border border-emerald-300 px-3.5 py-2.5 flex items-center justify-center gap-1.5 text-xs font-bold text-[#1E6B43] shadow-xs transition-all duration-300">
                                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                                <span>Entry Verified</span>
                              </div>
                            ) : (
                              <div className="w-full max-w-[300px] sm:max-w-none rounded-xl bg-[#FAF6F0] border border-[#E6D7C8] px-3.5 py-2.5 text-center text-[11.5px] leading-relaxed text-[#52443D] transition-all duration-300">
                                Show this QR code at the exhibition gate. Once scanned by our team,
                                your live <strong>6-digit numeric OTP</strong> will appear right
                                below your QR automatically.
                              </div>
                            )}
                          </div>

                          <div className="flex-1 w-full min-w-0 flex flex-col gap-3">

                            <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                              <div>
                                <p className="text-[11px] uppercase font-semibold text-[#85746C]">
                                  Visitor
                                </p>
                                <p className="font-semibold text-[#1D1B17] truncate">
                                  {pass.fullName}
                                </p>
                              </div>
                              <div>
                                <p className="text-[11px] uppercase font-semibold text-[#85746C]">
                                  Guests / Type
                                </p>
                                <p className="font-semibold text-[#1D1B17] truncate">
                                  {pass.guestCount} · {pass.visitorType}
                                </p>
                              </div>
                              <div>
                                <p className="text-[11px] uppercase font-semibold text-[#85746C]">
                                  Date &amp; Slot
                                </p>
                                <p className="font-mono text-[11.5px] text-[#1D1B17]">
                                  {pass.eventDate} · {pass.preferredSlot}
                                </p>
                              </div>
                              <div>
                                <p className="text-[11px] uppercase font-semibold text-[#85746C]">
                                  Venue
                                </p>
                                <p className="text-[#1D1B17] truncate">{pass.venueName}</p>
                              </div>
                            </div>

                            {pass.entries.length > 0 && (
                              <div className="pt-2 border-t border-[#EFE2D8] text-[11px] text-[#1E6B43] font-medium">
                                Last Gate Check-In:{' '}
                                <span className="font-mono font-bold">
                                  {new Date(
                                    pass.entries[pass.entries.length - 1].scannedAt
                                  ).toLocaleString('en-IN')}
                                </span>{' '}
                                · {pass.entries[pass.entries.length - 1].outlet}
                              </div>
                            )}

                            {/* Bottom Action Row: Safe Delete / Cancel Pass with Inline Confirmation */}
                            <div className="pt-2 border-t border-[#EFE2D8] flex flex-wrap items-center justify-between gap-2">
                              {checkedIn ? (
                                <span className="text-[11px] text-[#6E5C53] italic">
                                  Verified at gate · kept for entry audit
                                </span>
                              ) : confirmDeletePassId === pass.passId ? (
                                <div className="w-full flex flex-wrap items-center justify-between gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2">
                                  <span className="text-xs font-medium text-rose-800">
                                    Remove this QR pass permanently?
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={deletingPassId === pass.passId}
                                      onClick={() => {
                                        setDeletingPassId(pass.passId);
                                        setPassDeleteError(null);
                                        void deleteUserExhibitionPass(pass)
                                          .then(() => {
                                            setMyExhibitionPasses((prev) =>
                                              prev.filter((item) => item.passId !== pass.passId)
                                            );
                                            setConfirmDeletePassId(null);
                                          })
                                          .catch((err) => {
                                            setPassDeleteError(
                                              err instanceof Error
                                                ? err.message
                                                : 'Unable to delete this pass right now. Please try again.'
                                            );
                                          })
                                          .finally(() => setDeletingPassId(null));
                                      }}
                                      className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                                    >
                                      {deletingPassId === pass.passId ? 'Deleting...' : 'Yes, Delete'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={deletingPassId === pass.passId}
                                      onClick={() => {
                                        setConfirmDeletePassId(null);
                                        setPassDeleteError(null);
                                      }}
                                      className="px-3 py-1 rounded-lg bg-white border border-rose-200 text-[#411902] text-xs font-medium hover:bg-rose-100/50 cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <>
                                  <span className="text-[10.5px] text-[#85746C]">
                                    Need to cancel or remove a duplicate?
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPassDeleteError(null);
                                      setConfirmDeletePassId(pass.passId);
                                    }}
                                    className="text-rose-600 hover:bg-rose-50 px-2.5 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Delete Pass</span>
                                  </button>
                                </>
                              )}
                              {passDeleteError && confirmDeletePassId === pass.passId && (
                                <p className="w-full text-[11px] text-rose-700 font-medium">
                                  {passDeleteError}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          )}

          {activeTab === 'enquiries' && (
            <div className="flex flex-col gap-5">
              {/* Saved Catering Estimates & Locked Bookings (Visible to Guests & Signed-In Users) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#411902] flex items-center gap-1.5">
                    <Utensils className="w-3.5 h-3.5 text-[#A5374F]" />
                    <span>My Catering Bookings &amp; Official Estimates ({myCateringBookings.length})</span>
                  </h3>
                </div>
                {myCateringBookings.length === 0 ? (
                  <p className="text-xs text-[#6E5B4F] bg-white rounded-xl border border-[#E7D8CD] p-3.5">
                    When you lock a catering booking, your complete selected menu, add-ons, advance details, and downloadable official PDF stay saved here permanently.
                  </p>
                ) : (
                  myCateringBookings.map((bk) => (
                    <div
                      key={bk.id}
                      className="rounded-2xl bg-white border border-[#D7C2B9] p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-mono text-[11px] font-bold text-[#A5374F]">
                            Ref #{bk.id} · {bk.eventDate}
                          </span>
                          <h4 className="font-bold text-sm text-[#411902] truncate">
                            {bk.eventType} ({bk.guestCountNumber ?? bk.guestTier} Guests)
                          </h4>
                          <p className="text-[11px] text-[#6E5B4F] truncate">
                            {bk.venue}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-mono text-sm font-bold text-[#411902] tabular-nums block">
                            ₹{bk.estimatedQuote.toLocaleString('en-IN')}
                          </span>
                          <span className="text-[10px] font-semibold text-emerald-700">
                            {bk.status}
                          </span>
                        </div>
                      </div>

                      <div className="text-[11px] text-[#52443D] space-y-1 pt-2 border-t border-[#E7D8CD]">
                        {bk.selectedFoodMenu && bk.selectedFoodMenu.length > 0 && (
                          <p>
                            <strong className="text-[#411902]">Bhojan Menu ({bk.selectedFoodMenu.length}):</strong>{' '}
                            {bk.selectedFoodMenu.join(', ')}
                          </p>
                        )}
                        {bk.liveCounters && bk.liveCounters.length > 0 && (
                          <p>
                            <strong className="text-[#411902]">Live Counters:</strong>{' '}
                            {bk.liveCounters.join(', ')}
                          </p>
                        )}
                        {bk.selectedInfraItems && bk.selectedInfraItems.length > 0 && (
                          <p>
                            <strong className="text-[#411902]">Gate-to-Stage Setup:</strong>{' '}
                            {bk.selectedInfraItems.length} item(s)
                          </p>
                        )}
                        {bk.advanceAmount ? (
                          <p className="font-mono text-[#1E6B43] font-semibold tabular-nums">
                            Token Advance ({bk.advancePercent ?? 25}%): ₹
                            {bk.advanceAmount.toLocaleString('en-IN')} · {bk.advancePaymentMode || 'Advance Lock'}
                          </p>
                        ) : null}
                      </div>

                      <div className="pt-1 flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            void downloadCateringEstimatePdf(
                              bk,
                              settings as StoreSettings | undefined,
                              cateringPricing?.foodMenu,
                              {
                                isDraftPreview: false,
                                customCategories: cateringPricing?.customFoodCategories,
                              }
                            );
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-[#F5D8A8] text-xs font-semibold cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download Official PDF</span>
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {!firebaseUser ? (
                <div className="rounded-2xl bg-[#FFFDF9] border border-[#D7C2B9]/80 p-6 text-center space-y-3">
                  <Sparkles className="w-8 h-8 text-[#A5374F] mx-auto" />
                  <p className="text-sm font-semibold text-[#411902]">
                    Sign in to view your Event Enquiries, Quotations &amp; Payment Receipts synced to your cloud account
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('auth')}
                    className="px-5 py-2 rounded-full bg-[#411902] text-white text-xs font-semibold cursor-pointer"
                  >
                    Sign In / Create Account
                  </button>
                </div>
              ) : (
                <>
                  {/* Quotations awaiting approval / history */}
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#411902] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#A5374F]" />
                      Event Quotations ({customerQuotes.length})
                    </h3>
                    {customerQuotes.length === 0 ? (
                      <p className="text-xs text-[#6E5B4F] bg-white rounded-xl border border-[#E7D8CD] p-3.5">
                        No event quotations generated yet. Shortlist services in All Services and click Event Plan to request one.
                      </p>
                    ) : (
                      customerQuotes.map((q) => (
                        <div
                          key={q.id}
                          className="rounded-2xl bg-white border border-[#D7C2B9] p-4 space-y-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <span className="font-mono text-xs font-bold text-[#A5374F]">
                                {q.quoteNumber} • v{q.version}
                              </span>
                              <h4 className="font-bold text-sm text-[#411902]">{q.eventTitle}</h4>
                              <p className="text-[11px] text-[#6E5B4F]">
                                Valid until {q.validUntilDate} • {q.items.length} services
                              </p>
                            </div>
                            <div className="text-right">
                              <span className="font-mono text-base font-bold text-[#411902] tabular-nums block">
                                ₹{q.grandTotalInr.toLocaleString('en-IN')}
                              </span>
                              <span
                                className={`inline-block mt-0.5 px-2 py-0.5 rounded text-[10px] font-bold ${
                                  q.status === 'Approved by Client'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : q.status === 'Revision Requested'
                                      ? 'bg-amber-50 text-amber-800'
                                      : 'bg-sky-50 text-sky-700'
                                }`}
                              >
                                {q.status}
                              </span>
                            </div>
                          </div>

                          {q.milestones.length > 0 && (
                            <div className="rounded-xl bg-[#FAF6F0] p-2.5 space-y-1">
                              <span className="text-[10px] font-bold uppercase text-[#6E5B4F] block">
                                Payment Schedule
                              </span>
                              {q.milestones.map((m) => (
                                <div key={m.id} className="flex justify-between text-[11px]">
                                  <span>
                                    {m.label} ({m.percent}%)
                                  </span>
                                  <span className="font-mono font-semibold">
                                    ₹{m.amountInr.toLocaleString('en-IN')}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}

                          {q.status === 'Sent to Client' && (
                            <div className="space-y-2 pt-2 border-t border-[#E7D8CD]">
                              <input
                                type="text"
                                value={quoteResponseNote[q.id] || ''}
                                onChange={(e) =>
                                  setQuoteResponseNote((prev) => ({
                                    ...prev,
                                    [q.id]: e.target.value,
                                  }))
                                }
                                placeholder="Optional note or requested tweak..."
                                className="w-full px-3 py-1.5 rounded-lg border border-[#D7C2B9] text-xs"
                              />
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  disabled={quoteActionBusyId === q.id}
                                  onClick={async () => {
                                    setQuoteActionBusyId(q.id);
                                    try {
                                      await submitClientQuotationResponse(
                                        q,
                                        'Approved',
                                        quoteResponseNote[q.id]
                                      );
                                    } finally {
                                      setQuoteActionBusyId(null);
                                    }
                                  }}
                                  className="px-4 py-1.5 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                                >
                                  Approve Quotation
                                </button>
                                <button
                                  type="button"
                                  disabled={quoteActionBusyId === q.id}
                                  onClick={async () => {
                                    setQuoteActionBusyId(q.id);
                                    try {
                                      await submitClientQuotationResponse(
                                        q,
                                        'Changes Requested',
                                        quoteResponseNote[q.id] || 'Please review requested edits'
                                      );
                                    } finally {
                                      setQuoteActionBusyId(null);
                                    }
                                  }}
                                  className="px-4 py-1.5 rounded-full border border-[#D7C2B9] bg-white text-[#411902] text-xs font-semibold cursor-pointer"
                                >
                                  Request Changes
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  {/* Submitted Event Enquiries */}
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#411902]">
                      Submitted Event Enquiries ({customerEnquiries.length})
                    </h3>
                    {customerEnquiries.length === 0 ? (
                      <p className="text-xs text-[#6E5B4F] bg-white rounded-xl border border-[#E7D8CD] p-3.5">
                        No event basket enquiries submitted from this account yet.
                      </p>
                    ) : (
                      customerEnquiries.map((enq) => (
                        <div
                          key={enq.id}
                          className="rounded-xl bg-white border border-[#E7D8CD] p-3.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <span className="font-mono text-[11px] font-bold text-[#A5374F]">
                              {enq.enquiryCode} • {enq.eventStartDate}
                            </span>
                            <p className="text-xs font-bold text-[#411902] truncate">
                              {enq.eventTitle}
                            </p>
                            <p className="text-[11px] text-[#6E5B4F]">
                              {enq.items.length} services • Est. ₹
                              {enq.estimatedTotalInr.toLocaleString('en-IN')}
                            </p>
                          </div>
                          <span className="px-2.5 py-1 rounded-full bg-[#FAF6F0] border border-[#D7C2B9] text-[10px] font-bold text-[#411902] shrink-0">
                            {enq.status}
                          </span>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Verified Client Payment Receipts */}
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#411902] flex items-center gap-1.5">
                      <Receipt className="w-3.5 h-3.5 text-emerald-700" />
                      Verified Payment Receipts ({customerReceipts.length})
                    </h3>
                    {customerReceipts.length === 0 ? (
                      <p className="text-xs text-[#6E5B4F] bg-white rounded-xl border border-[#E7D8CD] p-3.5">
                        Recorded advances and settlement receipts will appear here.
                      </p>
                    ) : (
                      customerReceipts.map((rec) => (
                        <div
                          key={rec.id}
                          className="rounded-xl bg-white border border-[#E7D8CD] p-3.5 flex items-center justify-between gap-3"
                        >
                          <div>
                            <span className="font-mono text-[11px] font-bold text-emerald-700">
                              {rec.receiptCode} • {rec.paymentDate}
                            </span>
                            <p className="text-xs font-semibold text-[#1D1B17]">
                              {rec.paymentMode} {rec.referenceNo ? `(${rec.referenceNo})` : ''}
                            </p>
                            {rec.milestoneLabel && (
                              <p className="text-[11px] text-[#6E5B4F]">{rec.milestoneLabel}</p>
                            )}
                          </div>
                          <span className="font-mono text-sm font-bold text-[#411902] tabular-nums">
                            ₹{rec.amountInr.toLocaleString('en-IN')}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === 'cakes' && (
            <div className="flex flex-col gap-3.5">
              {savedCakes.length === 0 ? (
                <div className="py-10 px-4 rounded-2xl bg-[#FFFDF9] border border-[#D7C2B9]/80 text-center flex flex-col items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#FAF0E6] border border-[#D7C2B9] flex items-center justify-center">
                    <Cake className="w-6 h-6 text-[#A5374F]" />
                  </div>
                  <div className="space-y-1 max-w-sm">
                    <p className="text-sm font-bold text-[#411902]">No saved custom cake designs yet</p>
                    <p className="text-xs text-[#6E5B4F]">
                      Design your custom cake in the Cake Studio — every locked design is automatically saved here so you can reload, reorder, or delete it anytime.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigate('cake-studio');
                    }}
                    className="px-5 py-2.5 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Open Cake Studio
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#52443D]">
                      Showing {savedCakes.length} saved cake design{savedCakes.length === 1 ? '' : 's'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onNavigate('cake-studio');
                      }}
                      className="text-xs font-bold text-[#A5374F] hover:text-[#411902] cursor-pointer whitespace-nowrap"
                    >
                      + Design New Cake
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {savedCakes.map((cake) => {
                      const frostHex = (cake.frostingColorHex || '#FFF4E6').toUpperCase();
                      const topHex = (cake.topAccentColorHex || cake.accentColorHex || '#C98A1A').toUpperCase();
                      const bottomHex = (cake.bottomAccentColorHex || cake.accentColorHex || '#C98A1A').toUpperCase();
                      const isConfirmingDelete = confirmDeleteCakeId === cake.id;
                      return (
                        <div
                          key={cake.id}
                          className="rounded-2xl bg-[#FFFDF9] border border-[#D7C2B9]/90 p-3.5 flex flex-col gap-3 shadow-xs"
                        >
                          <div className="flex items-start gap-3">
                            {cake.referenceImageUrl ? (
                              <button
                                type="button"
                                onClick={() => setZoomCake(cake)}
                                title="Zoom reference photo"
                                className="relative w-18 h-18 rounded-xl overflow-hidden border border-[#D7C2B9] bg-white shrink-0 group cursor-pointer"
                              >
                                <img
                                  src={cake.referenceImageUrl}
                                  alt={cake.title}
                                  className="w-full h-full object-cover"
                                />
                                <span className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                  <ZoomIn className="w-4 h-4 text-white" />
                                </span>
                              </button>
                            ) : (
                              <div className="w-18 h-18 rounded-xl border border-dashed border-[#D7C2B9] bg-[#FAF4EC] flex flex-col items-center justify-center shrink-0 text-[#85746C]">
                                <Cake className="w-5 h-5" />
                                <span className="text-[11px] font-medium mt-0.5">No Photo</span>
                              </div>
                            )}
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[11px] font-bold text-[#A5374F] bg-[#FFF1F3] border border-[#FBCFE8] px-1.5 py-0.5 rounded">
                                  {cake.lockCode}
                                </span>
                                <span className="font-mono text-xs font-bold text-[#411902] tabular-nums">
                                  ₹{cake.estimatedTotal.toLocaleString('en-IN')}
                                </span>
                              </div>
                              <h4 className="text-sm font-bold text-[#1D1B17] leading-snug truncate">
                                {cake.title}
                              </h4>
                              <p className="text-[11px] text-[#6E5B4F]">
                                {cake.weightKg}kg · {cake.tiers}-Tier · {cake.shape} · {cake.dietaryPreference}
                              </p>
                              {cake.inscriptionText && (
                                <p className="text-[11px] text-[#411902] font-medium truncate">
                                  Plaque: &ldquo;{cake.inscriptionText}&rdquo;
                                </p>
                              )}
                            </div>
                          </div>

                          {/* 3 HEX Colour Formula Strip */}
                          <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-[#EFE2D8]">
                            {[
                              { label: 'Frosting', hex: frostHex },
                              { label: 'Top Accent', hex: topHex },
                              { label: 'Bottom Pipe', hex: bottomHex },
                            ].map((sw) => (
                              <div
                                key={sw.label}
                                className="flex items-center gap-1.5 rounded-lg bg-[#FAF6F0] border border-[#E7D8CD] px-1.5 py-1 min-w-0"
                              >
                                <span
                                  className="w-4 h-4 rounded-full border border-black/15 shrink-0"
                                  style={{ backgroundColor: sw.hex }}
                                />
                                <div className="min-w-0">
                                  <p className="text-[11px] sm:text-[10px] uppercase tracking-wide text-[#85746C] truncate">
                                    {sw.label}
                                  </p>
                                  <p className="font-mono text-[11px] sm:text-[10px] font-bold text-[#1D1B17] truncate">
                                    {sw.hex}
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>

                          {/* Decoration Summary */}
                          <p className="text-[11px] text-[#52443D] bg-[#FAF6F0]/75 rounded-lg px-2.5 py-1.5 leading-relaxed">
                            <span className="font-semibold text-[#411902]">Drip:</span>{' '}
                            {cake.dripPlacement || 'Top Tier Only'} ({cake.dripStyle || 'Classic Glossy'}) ·{' '}
                            <span className="font-semibold text-[#411902]">Top:</span>{' '}
                            {cake.topBorderStyle || 'Pearls'} ·{' '}
                            <span className="font-semibold text-[#411902]">Bottom:</span>{' '}
                            {cake.bottomBorderStyle || 'Pearl Beading'} ·{' '}
                            <span className="font-semibold text-[#411902]">Wall:</span>{' '}
                            {cake.sideTexture || 'Smooth Velvet'} ·{' '}
                            <span className="font-semibold text-[#411902]">Finish:</span>{' '}
                            {cake.surfaceFinish || 'Matte Satin'}
                            {cake.garnishScatter && cake.garnishScatter !== 'None'
                              ? ` · ${cake.garnishScatter}`
                              : ''}
                          </p>

                          {/* Actions with inline delete confirmation */}
                          {isConfirmingDelete ? (
                            <div className="flex items-center justify-between gap-2 rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-2.5 py-2">
                              <span className="text-[11px] font-semibold text-[#991B1B]">
                                Delete this saved cake?
                              </span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteCakeId(null)}
                                  className="px-2.5 py-1 rounded-full border border-[#D7C2B9] bg-white text-[11px] font-semibold text-[#52443D] cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const updated = deleteSavedCustomerCakeDesign(cake.id);
                                    setSavedCakes(updated);
                                    setConfirmDeleteCakeId(null);
                                  }}
                                  className="px-2.5 py-1 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  Confirm Delete
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 pt-0.5">
                              <button
                                type="button"
                                onClick={() => {
                                  if (onLoadSavedCake) {
                                    onLoadSavedCake(cake);
                                  } else {
                                    onClose();
                                    onNavigate('cake-studio');
                                  }
                                }}
                                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>Load in Studio</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCakeId(cake.id)}
                                title="Delete saved cake design"
                                className="inline-flex items-center gap-1 px-3 py-2 rounded-full border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#991B1B] text-xs font-semibold cursor-pointer whitespace-nowrap"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete</span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === 'favorites' && (
            <div className="flex flex-col gap-3">
              {favoriteItems.length === 0 ? (
                <div className="py-10 text-center flex flex-col items-center gap-3">
                  <Heart className="w-8 h-8 text-[#A5374F]" />
                  <p className="text-sm text-[#52443D]">
                    Tap the heart icon on any menu item to save your favourites here.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigate('menu');
                    }}
                    className="px-5 py-2.5 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Discover Flavours
                  </button>
                </div>
              ) : (
                favoriteItems.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl bg-[#FFFDF9] border border-[#D7C2B9]/80 p-4 flex items-center justify-between gap-3 hover:border-[#C98A1A]/55 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#A5374F]">{item.category}</p>
                      <p className="text-sm font-bold text-[#1D1B17] truncate">{item.name}</p>
                      <p className="font-mono text-xs text-[#52443D] tabular-nums mt-0.5">
                        ₹{item.price}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (onOrderFavorite) {
                            onOrderFavorite(item);
                          } else {
                            onClose();
                            onNavigate('menu');
                          }
                        }}
                        className="px-4 py-2 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Order
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(item.id)}
                        aria-label={`Remove ${item.name} from favorites`}
                        className="w-9 h-9 rounded-full border border-[#D7C2B9] hover:bg-[#FFF0F3] flex items-center justify-center text-[#A5374F] cursor-pointer"
                      >
                        <Heart className="w-4 h-4 fill-[#A5374F]" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'auth' && (
            <div className="flex flex-col gap-4">
              {firebaseUser && isEmailVerified && authProfileLoading ? (
                <div className="rounded-2xl bg-[#FFFDF9] border border-[#D7C2B9] p-6 text-center flex flex-col items-center gap-3">
                  <div className="w-8 h-8 rounded-full border-2 border-[#D7C2B9] border-t-[#411902] animate-spin" />
                  <p className="text-sm font-semibold text-[#411902]">
                    Verifying your cloud account &amp; role...
                  </p>
                </div>
              ) : firebaseUser ? (
                <div className="rounded-2xl bg-[#FFFDF9] border border-[#D7C2B9]/85 p-5 flex flex-col gap-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {displayAvatar ? (
                        <img
                          src={displayAvatar}
                          alt={userProfile?.displayName || firebaseUser.displayName || 'Profile'}
                          referrerPolicy="no-referrer"
                          className="w-11 h-11 rounded-full object-cover border border-[#D7C2B9] shrink-0 bg-[#F9F3EB]"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-full bg-[#F9F3EB] text-[#411902] flex items-center justify-center shrink-0">
                          <UserCheck className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#1D1B17] truncate">
                          {userProfile?.displayName ||
                            firebaseUser.displayName ||
                            firebaseUser.email ||
                            firebaseUser.providerData?.find((p) => p?.email)?.email ||
                            'Cloud Account'}
                        </p>
                        <p className="text-xs text-[#52443D] truncate">
                          {firebaseUser.email ||
                            firebaseUser.providerData?.find((p) => p?.email)?.email ||
                            'Email not provided by sign-in method'}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold ${
                        isEmailVerified ? 'text-[#1E6B43]' : 'text-[#8C5200]'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {isEmailVerified ? 'Verified Cloud Account' : 'Verification Pending'}
                      </span>
                    </span>
                  </div>

                  {!isEmailVerified && (
                    <div className="rounded-[12px] bg-[#FFF8E1] border border-[#FFE082] p-4 flex flex-col gap-3">
                      <p className="text-xs text-[#52443D] leading-relaxed">
                        Please verify your email link sent to{' '}
                        <strong>
                          {firebaseUser.email ||
                            firebaseUser.providerData?.find((p) => p?.email)?.email ||
                            'your registered email'}
                        </strong>{' '}
                        to enable cloud order sync.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={authActionLoading}
                          onClick={() => {
                            pendingAdminRedirectRef.current = true;
                            void refreshVerificationStatus();
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#411902] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                        >
                          <MailCheck className="w-3.5 h-3.5" />
                          <span>I Verified My Email</span>
                        </button>
                        <button
                          type="button"
                          disabled={authActionLoading}
                          onClick={() => void sendVerificationEmail()}
                          className="px-4 py-2 rounded-full border border-[#D7C2B9] bg-white text-xs font-semibold text-[#411902] cursor-pointer whitespace-nowrap"
                        >
                          Resend Verification Email
                        </button>
                      </div>
                    </div>
                  )}

                  {isAuthorizedAdmin && onEnterAdmin && (
                    <div className="rounded-[12px] bg-[#FAF4EC] border border-[#D7C2B9]/80 p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#411902]">
                        <ShieldCheck className="w-4 h-4 text-[#1E6B43]" />
                        <span>
                          Authorized Staff ({userProfile?.role}) — Admin Console ready
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onEnterAdmin();
                        }}
                        className="px-4 py-2 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Open Admin Console →
                      </button>
                    </div>
                  )}

                  {!isAuthorizedAdmin && isPrimaryOwnerAccount && (
                    <div className="rounded-[12px] bg-[#FAF4EC] border border-[#D7C2B9]/80 p-4 flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs font-semibold text-[#411902]">
                        Primary Store Owner account detected
                      </span>
                      <button
                        type="button"
                        onClick={() => void restoreStoreOwnerRole()}
                        className="px-4 py-2 rounded-full bg-[#A5374F] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Restore Owner Console Access
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {onEnterAdmin && !isAuthorizedAdmin ? (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onEnterAdmin();
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#FAF4EC] hover:bg-[#F3E7D8] border border-[#D7C2B9] text-xs font-semibold text-[#411902] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-[#411902]" />
                        <span>Staff / Admin Login →</span>
                      </button>
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      disabled={authActionLoading}
                      onClick={() => void signOutAdmin()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#D7C2B9] hover:border-[#B91C1C]/40 hover:bg-[#FEF2F2] text-xs font-semibold text-[#52443D] hover:text-[#B91C1C] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl bg-[#FFFDF9] border border-[#D7C2B9]/85 p-5 flex flex-col gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'signin', label: 'Sign In' },
                          { id: 'signup', label: 'Create Account' },
                          { id: 'reset', label: 'Reset Password' },
                        ] as const
                      ).map((sub) => (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => {
                            clearAuthError();
                            setAuthNotice(null);
                            setAuthSubTab(sub.id);
                          }}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            authSubTab === sub.id
                              ? 'bg-[#411902] text-white'
                              : 'bg-[#F3EDE5] text-[#52443D] hover:bg-[#E7DDD1]'
                          }`}
                        >
                          {sub.label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      disabled={authActionLoading}
                      onClick={() => {
                        pendingAdminRedirectRef.current = true;
                        void signInWithGoogle();
                      }}
                      className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-[#D7C2B9] bg-white hover:bg-[#F9F3EB] text-xs font-semibold text-[#1D1B17] cursor-pointer whitespace-nowrap"
                    >
                      <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.86z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.29V6.61H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.94 1.19 15.23 0 12 0 7.31 0 3.25 2.69 1.28 6.61l4 3.1C6.23 6.87 8.88 4.76 12 4.76z"
                        />
                      </svg>
                      <span>Continue with Google</span>
                    </button>
                  </div>

                  {authError && (
                    <div className="text-xs font-semibold text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-[12px] px-3.5 py-2.5 flex flex-col gap-2">
                      <p>{authError}</p>
                      {(authError.includes('Authorized domains') ||
                        authError.includes('Sign-in method') ||
                        authError.includes('configuration-not-found')) &&
                        typeof window !== 'undefined' && (
                          <div className="rounded-lg bg-white border border-[#FECACA] p-2.5 text-[#411902] font-normal flex flex-col gap-1.5">
                            <p className="font-semibold">
                              Domain not yet added in Firebase Auth:
                            </p>
                            <div className="flex items-center justify-between gap-2 bg-[#FAF6F0] border border-[#D7C2B9] rounded px-2 py-1">
                              <code className="font-mono text-[11px] truncate">
                                {window.location.hostname}
                              </code>
                              <button
                                type="button"
                                onClick={() => {
                                  void navigator.clipboard?.writeText(window.location.hostname);
                                  setCopiedDomain(true);
                                  window.setTimeout(() => setCopiedDomain(false), 2000);
                                }}
                                className="px-2 py-0.5 rounded bg-[#411902] text-white text-[10px] font-semibold shrink-0 cursor-pointer"
                              >
                                {copiedDomain ? 'Copied' : 'Copy Domain'}
                              </button>
                            </div>
                          </div>
                        )}
                    </div>
                  )}
                  {authNotice && (
                    <p className="text-xs font-semibold text-[#1E6B43] bg-[#ECFDF5] border border-[#A7F3D0] rounded-[12px] px-3.5 py-2.5">
                      {authNotice}
                    </p>
                  )}

                  {authSubTab === 'signin' && (
                    <form onSubmit={handleEmailLogin} className="flex flex-col gap-3">
                      <input
                        type="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="Email address"
                        required
                        autoComplete="email"
                        className={`${INPUT_BASE_CLS} px-3.5`}
                      />
                      <div className="relative">
                        <input
                          type={showAuthPassword ? 'text' : 'password'}
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="Password"
                          required
                          autoComplete="current-password"
                          className={`${INPUT_BASE_CLS} pl-3.5 pr-10`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowAuthPassword((p) => !p)}
                          aria-label={showAuthPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#85746C] hover:text-[#411902] cursor-pointer"
                        >
                          {showAuthPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <button
                        type="submit"
                        disabled={authActionLoading}
                        className="py-2.5 rounded-full bg-gradient-to-b from-[#4B1E05] to-[#341302] hover:from-[#5D2608] hover:to-[#411902] text-white text-xs font-semibold cursor-pointer"
                      >
                        {authActionLoading ? 'Signing In...' : 'Sign In'}
                      </button>
                    </form>
                  )}

                  {authSubTab === 'signup' && (
                    <form onSubmit={handleEmailSignup} className="flex flex-col gap-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          value={signupName}
                          onChange={(e) => setSignupName(e.target.value)}
                          placeholder="Full Name *"
                          required
                          autoComplete="name"
                          className={`${INPUT_BASE_CLS} px-3.5`}
                        />
                        <input
                          type="tel"
                          value={signupPhone}
                          onChange={(e) => setSignupPhone(e.target.value)}
                          placeholder="Phone Number"
                          autoComplete="tel"
                          className={`${INPUT_BASE_CLS} px-3.5`}
                        />
                      </div>
                      <input
                        type="email"
                        value={signupEmail}
                        onChange={(e) => setSignupEmail(e.target.value)}
                        placeholder="Email address *"
                        required
                        autoComplete="email"
                        className={`${INPUT_BASE_CLS} px-3.5`}
                      />
                      <div className="relative">
                        <input
                          type={showAuthPassword ? 'text' : 'password'}
                          value={signupPassword}
                          onChange={(e) => setSignupPassword(e.target.value)}
                          placeholder="Create password (min 6 chars) *"
                          required
                          minLength={6}
                          autoComplete="new-password"
                          className={`${INPUT_BASE_CLS} pl-3.5 pr-10`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowAuthPassword((p) => !p)}
                          aria-label={showAuthPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#85746C] hover:text-[#411902] cursor-pointer"
                        >
                          {showAuthPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <button
                        type="submit"
                        disabled={authActionLoading}
                        className="py-2.5 rounded-full bg-gradient-to-b from-[#4B1E05] to-[#341302] hover:from-[#5D2608] hover:to-[#411902] text-white text-xs font-semibold cursor-pointer"
                      >
                        {authActionLoading ? 'Creating Account...' : 'Create Scoop Club Account'}
                      </button>
                    </form>
                  )}

                  {authSubTab === 'reset' && (
                    <form onSubmit={handleReset} className="flex flex-col gap-3">
                      <input
                        type="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="Registered email address"
                        required
                        className={`${INPUT_BASE_CLS} px-3.5`}
                      />
                      <button
                        type="submit"
                        disabled={authActionLoading}
                        className="py-2.5 rounded-full bg-gradient-to-b from-[#4B1E05] to-[#341302] hover:from-[#5D2608] hover:to-[#411902] text-white text-xs font-semibold cursor-pointer"
                      >
                        Send Password Reset Link
                      </button>
                    </form>
                  )}

                  {onEnterAdmin && (
                    <div className="pt-3 border-t border-[#E6D6C9] flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-[#6E5C54]">
                        Store Owner or Outlet Staff?
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onEnterAdmin();
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#FAF4EC] hover:bg-[#F3E7D8] border border-[#D7C2B9] text-xs font-semibold text-[#411902] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Staff / Admin Portal Login →</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {zoomCake && zoomCake.referenceImageUrl && (
        <div
          className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setZoomCake(null)}
        >
          <div
            className="relative max-w-2xl w-full rounded-2xl overflow-hidden bg-[#1D1B17] border border-white/15 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3 bg-black/40 border-b border-white/10">
              <div className="min-w-0">
                <p className="font-mono text-[11px] text-[#F5D8A8] font-bold">{zoomCake.lockCode}</p>
                <p className="text-sm font-semibold text-white truncate">{zoomCake.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setZoomCake(null)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                aria-label="Close zoom preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 flex items-center justify-center bg-[#141210]">
              <img
                src={zoomCake.referenceImageUrl}
                alt={zoomCake.title}
                className="max-h-[70vh] w-auto rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
