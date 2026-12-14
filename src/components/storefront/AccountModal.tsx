import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  Heart,
  LogOut,
  MailCheck,
  Package,
  ShieldCheck,
  Store,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Customer, MenuItem } from '../../types/oms';
import {
  CustomerProfile,
  LOCAL_AREAS,
  OrderRecord,
  StorefrontRoute,
} from '../../types/storefront';
import { processProductImageFile } from '../../utils/imageUpload';
import { OrderDateTimeBadge } from '../OrderDateTimeBadge';

interface AccountModalProps {
  open: boolean;
  isPublic: boolean;
  profile: CustomerProfile;
  linkedCustomer?: Customer | null;
  favorites: string[];
  menuItems: MenuItem[];
  orders: OrderRecord[];
  onClose: () => void;
  onSaveProfile: (next: CustomerProfile) => void;
  onAccountCreated?: (input: {
    name: string;
    phone: string;
    email: string;
    locality: string;
  }) => void;
  onToggleFavorite: (id: string) => void;
  onTrackOrder: (orderId: string) => void;
  onNavigate: (route: StorefrontRoute) => void;
  onEnterAdmin?: () => void;
}

export function AccountModal({
  open,
  isPublic,
  profile,
  linkedCustomer,
  favorites,
  menuItems,
  orders,
  onClose,
  onSaveProfile,
  onAccountCreated,
  onToggleFavorite,
  onTrackOrder,
  onNavigate,
  onEnterAdmin,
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

  const [activeTab, setActiveTab] = useState<'profile' | 'orders' | 'favorites' | 'auth'>(() =>
    isPublic && (!firebaseUser || !isEmailVerified || isAuthorizedAdmin) ? 'auth' : 'profile'
  );
  const [authSubTab, setAuthSubTab] = useState<'signin' | 'signup' | 'reset'>('signin');
  const pendingAdminRedirectRef = useRef(false);

  // Local Customer Profile form
  const [name, setName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phone);
  const [email, setEmail] = useState(profile.email);
  const [locality, setLocality] = useState(profile.locality || LOCAL_AREAS[0]);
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

  useEffect(() => {
    setName(profile.name);
    setPhone(profile.phone);
    setEmail(profile.email);
    setLocality(profile.locality || LOCAL_AREAS[0]);
    setAddress(profile.address);
    setBirthday(profile.birthday || '');
  }, [profile]);

  useEffect(() => {
    if (!open) return;
    if (isPublic && (!firebaseUser || !isEmailVerified || isAuthorizedAdmin)) {
      setActiveTab('auth');
    } else if (!isPublic) {
      setActiveTab('profile');
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, isPublic, firebaseUser, isEmailVerified, isAuthorizedAdmin, onClose]);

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

  const favoriteItems = menuItems.filter((m) => favorites.includes(m.id));
  const redeemableRupees = Math.floor(profile.scoopPoints / 2);
  const displayAvatar =
    profile.avatarUrl ||
    userProfile?.photoURL ||
    firebaseUser?.photoURL ||
    linkedCustomer?.avatarUrl ||
    undefined;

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
      address: address.trim(),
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
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#FFF8F0] border border-[#D7C2B9] rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-hidden shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-white border-b border-[#D7C2B9]/75 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {displayAvatar ? (
              <img
                src={displayAvatar}
                alt={profile.name || 'Profile Photo'}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-full object-cover border-2 border-[#FEB693] shrink-0 bg-[#F9F3EB]"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-[#411902] text-[#FEB693] font-bold text-sm flex items-center justify-center shrink-0">
                <Award className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-[#1D1B17] truncate">
                {profile.name ? `Hi, ${profile.name}` : 'Scoop Club & Guest Account'}
              </h2>
              <p className="font-mono text-xs text-[#A5374F] font-semibold tabular-nums">
                {profile.scoopPoints} Scoop Points · ₹{redeemableRupees} Rewards Unlocked
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="w-8 h-8 rounded-full hover:bg-[#F3EDE5] flex items-center justify-center text-[#411902] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 pt-3 bg-white border-b border-[#D7C2B9]/55 flex flex-wrap gap-2">
          {(
            [
              { id: 'profile', label: 'My Profile' },
              { id: 'orders', label: `Recent Orders (${orders.length})` },
              { id: 'favorites', label: `Saved Favorites (${favoriteItems.length})` },
              {
                id: 'auth',
                label: firebaseUser ? 'Cloud Account' : 'Sign In / Create Account',
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'border-[#411902] text-[#411902]'
                  : 'border-transparent text-[#85746C] hover:text-[#411902]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-5">
          {activeTab === 'profile' && (
            <form onSubmit={handleSaveLocalProfile} className="flex flex-col gap-4">
              {profileSaved && (
                <div className="rounded-xl bg-[#ECFDF5] border border-[#1E6B43]/30 px-4 py-2.5 text-xs font-semibold text-[#1E6B43] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Profile saved &amp; synced with POS counter!</span>
                </div>
              )}

              {/* Profile Photo + Linked POS Counter History Card */}
              <div className="rounded-2xl bg-white border border-[#D7C2B9]/80 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  {displayAvatar ? (
                    <img
                      src={displayAvatar}
                      alt={profile.name || 'Customer Avatar'}
                      referrerPolicy="no-referrer"
                      className="w-14 h-14 rounded-full object-cover border-2 border-[#411902]/20 shrink-0 bg-[#F9F3EB]"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-full bg-[#411902] text-[#FEB693] font-display font-bold text-lg flex items-center justify-center shrink-0">
                      {(name || profile.name || 'O').slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#1D1B17] truncate">
                      {name || profile.name || 'Add Your Profile Photo'}
                    </p>
                    <p className="text-[11px] text-[#52443D]">
                      Shown at the POS counter when you share your mobile number.
                    </p>
                    {photoError && (
                      <p className="text-[11px] font-semibold text-[#B91C1C] mt-0.5">{photoError}</p>
                    )}
                  </div>
                </div>
                <div>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/png,image/jpeg"
                    onChange={(e) => void handlePhotoSelected(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={photoUploading}
                    onClick={() => photoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#D7C2B9] bg-[#F9F3EB] hover:bg-[#411902] hover:text-white text-xs font-semibold text-[#411902] transition-colors cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>{photoUploading ? 'Uploading...' : displayAvatar ? 'Change Photo' : 'Upload Photo'}</span>
                  </button>
                </div>
              </div>

              {linkedCustomer && (linkedCustomer.visits > 0 || linkedCustomer.lifetimeSpend > 0) && (
                <div className="rounded-2xl bg-[#F9F3EB] border border-[#D7C2B9] p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#411902]">
                    <Store className="w-4 h-4 text-[#A5374F] shrink-0" />
                    <span>POS Counter &amp; Scoop Club Synced ({linkedCustomer.tier} Tier)</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-[#411902]">
                    <span>{linkedCustomer.visits} Visits</span>
                    <span>·</span>
                    <span>₹{linkedCustomer.lifetimeSpend.toLocaleString('en-IN')} Total Spend</span>
                    <span>·</span>
                    <span className="text-[#A5374F] font-bold">{linkedCustomer.points} Pts</span>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="flex flex-col gap-1 text-xs font-semibold text-[#411902]">
                  <span>Full Name</span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Priya Tiwari"
                    className="h-10 px-3.5 rounded-xl border border-[#D7C2B9] bg-white text-sm text-[#1D1B17]"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-semibold text-[#411902]">
                  <span>WhatsApp / Phone</span>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98XXX XXXXX"
                    className="h-10 px-3.5 rounded-xl border border-[#D7C2B9] bg-white text-sm text-[#1D1B17]"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-semibold text-[#411902]">
                  <span>Email Address</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="h-10 px-3.5 rounded-xl border border-[#D7C2B9] bg-white text-sm text-[#1D1B17]"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-semibold text-[#411902]">
                  <span>Locality</span>
                  <select
                    value={locality}
                    onChange={(e) => setLocality(e.target.value)}
                    className="h-10 px-3.5 rounded-xl border border-[#D7C2B9] bg-white text-sm text-[#1D1B17]"
                  >
                    {LOCAL_AREAS.map((area) => (
                      <option key={area} value={area}>
                        {area}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="flex flex-col gap-1 text-xs font-semibold text-[#411902]">
                  <span>Delivery Address / Quarter No.</span>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Sector / Street / Landmark"
                    className="h-10 px-3.5 rounded-xl border border-[#D7C2B9] bg-white text-sm text-[#1D1B17]"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-semibold text-[#411902]">
                  <span>Birthday (For Complimentary Treat)</span>
                  <input
                    type="date"
                    value={birthday}
                    onChange={(e) => setBirthday(e.target.value)}
                    className="h-10 px-3.5 rounded-xl border border-[#D7C2B9] bg-white text-sm text-[#1D1B17]"
                  />
                </label>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-xs font-semibold cursor-pointer"
                >
                  Save Profile Details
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
                    className="px-5 py-2 rounded-full bg-[#411902] text-white text-xs font-semibold cursor-pointer"
                  >
                    Browse Menu
                  </button>
                </div>
              ) : (
                orders.map((ord) => (
                  <div
                    key={ord.id}
                    className="rounded-2xl bg-white border border-[#D7C2B9]/80 p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-mono text-sm font-bold text-[#411902]">
                          #{ord.id}
                        </p>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            ord.channel === 'Walk-in POS'
                              ? 'bg-[#F9F3EB] text-[#411902] border border-[#D7C2B9]'
                              : 'bg-[#ECFDF5] text-[#1E6B43]'
                          }`}
                        >
                          {ord.channel === 'Walk-in POS' ? 'POS Counter Bill' : 'Online Order'}
                        </span>
                      </div>
                      <p className="text-xs text-[#52443D] mt-0.5 flex flex-wrap items-baseline gap-x-1">
                        <span>{ord.items.length} item(s) ·</span>
                        <OrderDateTimeBadge
                          value={ord.createdAt}
                          recordId={ord.id}
                          variant="storefront"
                        />
                        <span>·</span>
                        <span className="font-mono font-semibold tabular-nums">
                          ₹{ord.total.toLocaleString('en-IN')}
                        </span>
                      </p>
                      {ord.items.length > 0 && (
                        <p className="text-[11px] text-[#85746C] mt-0.5 truncate">
                          {ord.items.map((it) => `${it.qty}× ${it.name}`).join(', ')}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onTrackOrder(ord.id);
                      }}
                      className="px-4 py-2 rounded-full bg-[#F9F3EB] hover:bg-[#411902] hover:text-white text-xs font-semibold text-[#411902] transition-colors cursor-pointer"
                    >
                      Track Order →
                    </button>
                  </div>
                ))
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
                    className="px-5 py-2 rounded-full bg-[#411902] text-white text-xs font-semibold cursor-pointer"
                  >
                    Discover Flavours
                  </button>
                </div>
              ) : (
                favoriteItems.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl bg-white border border-[#D7C2B9]/80 p-4 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-xs font-semibold text-[#A5374F]">{item.category}</p>
                      <p className="text-sm font-bold text-[#1D1B17]">{item.name}</p>
                      <p className="font-mono text-xs text-[#52443D] tabular-nums">
                        ₹{item.price}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onNavigate('menu');
                        }}
                        className="px-3.5 py-1.5 rounded-full bg-[#411902] text-white text-xs font-semibold cursor-pointer"
                      >
                        Order
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(item.id)}
                        aria-label={`Remove ${item.name} from favorites`}
                        className="w-8 h-8 rounded-full border border-[#D7C2B9] flex items-center justify-center text-[#A5374F] cursor-pointer"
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
                <div className="rounded-2xl bg-white border border-[#D7C2B9] p-6 text-center flex flex-col items-center gap-3">
                  <div className="w-8 h-8 rounded-full border-2 border-[#D7C2B9] border-t-[#411902] animate-spin" />
                  <p className="text-sm font-semibold text-[#411902]">
                    Verifying your cloud account &amp; role...
                  </p>
                </div>
              ) : firebaseUser ? (
                <div className="rounded-2xl bg-white border border-[#D7C2B9] p-5 flex flex-col gap-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {displayAvatar ? (
                        <img
                          src={displayAvatar}
                          alt={userProfile?.displayName || firebaseUser.displayName || 'Profile'}
                          referrerPolicy="no-referrer"
                          className="w-11 h-11 rounded-full object-cover border border-[#D7C2B9] shrink-0 bg-[#F9F3EB]"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-full bg-[#F9F3EB] text-[#411902] flex items-center justify-center">
                          <UserCheck className="w-5 h-5" />
                        </div>
                      )}
                      <div>
                        <p className="text-sm font-bold text-[#1D1B17]">
                          {userProfile?.displayName || firebaseUser.displayName || firebaseUser.email}
                        </p>
                        <p className="text-xs text-[#52443D]">{firebaseUser.email}</p>
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-1 rounded-full ${
                        isEmailVerified
                          ? 'bg-[#ECFDF5] text-[#1E6B43]'
                          : 'bg-[#FFF3CD] text-[#856404]'
                      }`}
                    >
                      {isEmailVerified ? 'Verified Cloud Account' : 'Verification Pending'}
                    </span>
                  </div>

                  {!isEmailVerified && (
                    <div className="rounded-xl bg-[#FFF8E1] border border-[#FFE082] p-4 flex flex-col gap-3">
                      <p className="text-xs text-[#52443D] leading-relaxed">
                        Please verify your email link sent to <strong>{firebaseUser.email}</strong>{' '}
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
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#411902] text-white text-xs font-semibold cursor-pointer"
                        >
                          <MailCheck className="w-3.5 h-3.5" />
                          <span>I Verified My Email</span>
                        </button>
                        <button
                          type="button"
                          disabled={authActionLoading}
                          onClick={() => void sendVerificationEmail()}
                          className="px-4 py-2 rounded-full border border-[#D7C2B9] bg-white text-xs font-semibold text-[#411902] cursor-pointer"
                        >
                          Resend Verification Email
                        </button>
                      </div>
                    </div>
                  )}

                  {isAuthorizedAdmin && onEnterAdmin && (
                    <div className="rounded-xl bg-[#F9F3EB] border border-[#D7C2B9] p-4 flex flex-wrap items-center justify-between gap-3">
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
                        className="px-4 py-2 rounded-full bg-[#411902] text-white text-xs font-semibold cursor-pointer"
                      >
                        Open Admin Console →
                      </button>
                    </div>
                  )}

                  {!isAuthorizedAdmin && isPrimaryOwnerAccount && (
                    <div className="rounded-xl bg-[#F9F3EB] border border-[#D7C2B9] p-4 flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs font-semibold text-[#411902]">
                        Primary Store Owner account detected
                      </span>
                      <button
                        type="button"
                        onClick={() => void restoreStoreOwnerRole()}
                        className="px-4 py-2 rounded-full bg-[#A5374F] text-white text-xs font-semibold cursor-pointer"
                      >
                        Restore Owner Console Access
                      </button>
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={authActionLoading}
                      onClick={() => void signOutAdmin()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#D7C2B9] text-xs font-semibold text-[#52443D] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl bg-white border border-[#D7C2B9] p-5 flex flex-col gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex gap-1.5">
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
                          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                            authSubTab === sub.id
                              ? 'bg-[#411902] text-white'
                              : 'bg-[#F3EDE5] text-[#52443D]'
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
                      className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-[#D7C2B9] bg-white hover:bg-[#F9F3EB] text-xs font-semibold text-[#1D1B17] cursor-pointer"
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
                    <p className="text-xs font-semibold text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3.5 py-2.5">
                      {authError}
                    </p>
                  )}
                  {authNotice && (
                    <p className="text-xs font-semibold text-[#1E6B43] bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl px-3.5 py-2.5">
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
                        className="h-10 px-3.5 rounded-xl border border-[#D7C2B9] text-sm text-[#1D1B17]"
                      />
                      <div className="relative">
                        <input
                          type={showAuthPassword ? 'text' : 'password'}
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="Password"
                          required
                          autoComplete="current-password"
                          className="w-full h-10 pl-3.5 pr-10 rounded-xl border border-[#D7C2B9] text-sm text-[#1D1B17]"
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
                        className="py-2.5 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-xs font-semibold cursor-pointer"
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
                          className="h-10 px-3.5 rounded-xl border border-[#D7C2B9] text-sm text-[#1D1B17]"
                        />
                        <input
                          type="tel"
                          value={signupPhone}
                          onChange={(e) => setSignupPhone(e.target.value)}
                          placeholder="Phone Number"
                          autoComplete="tel"
                          className="h-10 px-3.5 rounded-xl border border-[#D7C2B9] text-sm text-[#1D1B17]"
                        />
                      </div>
                      <input
                        type="email"
                        value={signupEmail}
                        onChange={(e) => setSignupEmail(e.target.value)}
                        placeholder="Email address *"
                        required
                        autoComplete="email"
                        className="h-10 px-3.5 rounded-xl border border-[#D7C2B9] text-sm text-[#1D1B17]"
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
                          className="w-full h-10 pl-3.5 pr-10 rounded-xl border border-[#D7C2B9] text-sm text-[#1D1B17]"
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
                        className="py-2.5 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-xs font-semibold cursor-pointer"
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
                        className="h-10 px-3.5 rounded-xl border border-[#D7C2B9] text-sm text-[#1D1B17]"
                      />
                      <button
                        type="submit"
                        disabled={authActionLoading}
                        className="py-2.5 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-xs font-semibold cursor-pointer"
                      >
                        Send Password Reset Link
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
