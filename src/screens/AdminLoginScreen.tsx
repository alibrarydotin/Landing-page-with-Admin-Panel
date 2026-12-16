import React, { useEffect, useState } from 'react';
import eventCartImg from '../assets/images/event_gelato_cart_1797092463947.jpg';
import darkTruffleImg from '../assets/images/product_dark_truffle_scoop_1797087065268.jpg';
import waffleSundaeImg from '../assets/images/product_waffle_brownie_sundae_1797087067336.jpg';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import { resolveSlotLogoInfo } from '../utils/logoResolver';

const EDITORIAL_SCENES = [
  {
    image: darkTruffleImg,
    eyebrow: 'SMALL-BATCH GELATO ATELIER',
    headline: 'Artisanal Gelato, Crafted & Orchestrated.',
    caption: 'Belgian dark truffle, roasted pistachio, and fresh seasonal churns tracked from kitchen to counter.',
  },
  {
    image: eventCartImg,
    eyebrow: 'LUXURY WEDDING & EVENT CATERING',
    headline: 'Every Celebration, Served on Time.',
    caption: 'Manage live gelato carts, curated party decor kits, and bespoke event inquiries from one console.',
  },
  {
    image: waffleSundaeImg,
    eyebrow: 'WALK-IN POS & STOREFRONT SYNC',
    headline: 'Seamless Billing, Live Storefront.',
    caption: 'TVS thermal billing, Scoop Club loyalty, and real-time website catalog updates working in harmony.',
  },
];

const ROLE_GUIDE = [
  {
    icon: 'workspace_premium',
    title: 'Store Owner',
    desc: 'Full control over all outlets, branding, analytics, and team permissions',
  },
  {
    icon: 'storefront',
    title: 'Outlet Manager',
    desc: 'Orders, customer loyalty, catering bookings, and shift supervision',
  },
  {
    icon: 'skillet',
    title: 'Kitchen Lead',
    desc: 'Live KOT queue, menu stock toggles, and raw material expiry alerts',
  },
  {
    icon: 'point_of_sale',
    title: 'POS Cashier',
    desc: 'Walk-in billing, QR & barcode receipts, and quick customer lookup',
  },
];

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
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
  );
}

export function AdminLoginScreen({
  onBackToWebsite,
}: {
  onBackToWebsite?: () => void;
} = {}) {
  const {
    authReady,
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
    signOutAdmin,
    restoreStoreOwnerRole,
  } = useAuth();

  const { settings } = useOms();
  const resolvedLoginLogo = resolveSlotLogoInfo(settings.theme, 'adminLogin');
  const logoSrc = resolvedLoginLogo.src;

  const [restoringOwner, setRestoringOwner] = useState(false);
  const [sceneIdx, setSceneIdx] = useState(0);
  const [logoError, setLogoError] = useState(false);
  const [copiedDomain, setCopiedDomain] = useState(false);

  useEffect(() => {
    setLogoError(false);
  }, [logoSrc]);

  const [authMode, setAuthMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localNotice, setLocalNotice] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSceneIdx((prev) => (prev + 1) % EDITORIAL_SCENES.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, []);

  const currentScene = EDITORIAL_SCENES[sceneIdx];

  const switchAuthMode = (nextMode: 'signin' | 'signup' | 'reset') => {
    setAuthMode(nextMode);
    setLocalError(null);
    setLocalNotice(null);
    clearAuthError();
  };

  const handleSwitchAccount = async () => {
    setLocalError(null);
    setLocalNotice(null);
    await signOutAdmin();
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setLocalNotice(null);
    clearAuthError();
    if (!email.trim() || !password) {
      setLocalError('Please enter your email and password.');
      return;
    }
    await signInWithEmail(email, password);
  };

  const handleEmailSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setLocalNotice(null);
    clearAuthError();
    if (!fullName.trim()) {
      setLocalError('Please enter your full name.');
      return;
    }
    if (!email.trim()) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }
    const created = await signUpWithEmail({
      name: fullName,
      email,
      password,
    });
    if (created) {
      setPassword('');
      setConfirmPassword('');
      setLocalNotice('Account created! Please verify your email using the link sent to your inbox.');
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setLocalNotice(null);
    clearAuthError();
    if (!email.trim()) {
      setLocalError('Please enter the email address for your account.');
      return;
    }
    const ok = await sendPasswordReset(email);
    if (ok) {
      setLocalNotice(
        `Password reset email sent to ${email.trim().toLowerCase()}. Check your inbox and return to Sign In.`
      );
    }
  };

  const displayError = localError || authError;

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-[1.15fr_1fr] bg-light-surface text-light-on-surface">
      {/* Left Editorial Brand Showcase */}
      <section className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-[#2B1103] text-[#FFF8F0] p-12 xl:p-14">
        {EDITORIAL_SCENES.map((scene, idx) => (
          <img
            key={scene.eyebrow}
            src={scene.image}
            alt={scene.headline}
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-1000 ${
              idx === sceneIdx ? 'opacity-100 animate-oms-ken-burns' : 'opacity-0'
            }`}
          />
        ))}

        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(155deg, rgba(43, 17, 3, 0.72) 0%, rgba(65, 25, 2, 0.56) 44%, rgba(33, 12, 2, 0.92) 100%)',
          }}
        />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div
              className={`bg-white/95 border border-[#D7C2B9]/60 flex items-center justify-center shadow-sm overflow-hidden shrink-0 ${
                resolvedLoginLogo.shape === 'circle'
                  ? 'h-12 w-12 rounded-full p-0'
                  : resolvedLoginLogo.shape === 'square'
                    ? 'h-12 w-12 rounded-lg p-1'
                    : 'h-12 w-16 rounded-lg p-1'
              }`}
            >
              {!logoError ? (
                <img
                  src={logoSrc}
                  alt="One More Scoop"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoError(true)}
                  className={
                    resolvedLoginLogo.shape === 'circle'
                      ? 'w-full h-full object-cover rounded-full'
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
            <div>
              <p className="font-headline text-xl tracking-wide text-[#FFF8F0]">
                One More Scoop
              </p>
              <p className="font-label text-xs tracking-[0.18em] uppercase text-[#FFE6D8]/80">
                Renukoot Flagship · Artisanal Café
              </p>
            </div>
          </div>

          <span className="font-mono text-xs tracking-wider text-[#FFE6D8]/75">
            ADMIN CONSOLE
          </span>
        </div>

        <div className="relative z-10 max-w-xl">
          <p className="font-label text-xs tracking-[0.2em] uppercase text-[#FEB693] mb-3">
            {currentScene.eyebrow}
          </p>
          <h1 className="font-display text-4xl xl:text-[44px] leading-[1.12] font-bold text-[#FFF8F0] mb-4">
            {currentScene.headline}
          </h1>
          <p className="font-body text-base text-[#FFE6D8]/85 leading-relaxed mb-8 max-w-lg">
            {currentScene.caption}
          </p>

          <div className="grid grid-cols-3 gap-6 pt-6 border-t border-[#FFF8F0]/20">
            <div>
              <p className="font-title text-sm font-semibold text-[#FFF8F0]">POS &amp; Kitchen</p>
              <p className="font-body text-xs text-[#FFE6D8]/70 mt-0.5">
                Live KOT &amp; 80mm thermal receipts
              </p>
            </div>
            <div>
              <p className="font-title text-sm font-semibold text-[#FFF8F0]">Events &amp; Decor</p>
              <p className="font-body text-xs text-[#FFE6D8]/70 mt-0.5">
                Catering carts &amp; celebration kits
              </p>
            </div>
            <div>
              <p className="font-title text-sm font-semibold text-[#FFF8F0]">Cloud Sync</p>
              <p className="font-body text-xs text-[#FFE6D8]/70 mt-0.5">
                Unified with customer website
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 mt-8" role="tablist" aria-label="Brand showcase scenes">
            {EDITORIAL_SCENES.map((scene, idx) => (
              <button
                key={scene.eyebrow}
                type="button"
                role="tab"
                aria-selected={idx === sceneIdx}
                aria-label={`View slide ${idx + 1}: ${scene.headline}`}
                onClick={() => setSceneIdx(idx)}
                className={`h-1 rounded-full transition-all duration-300 cursor-pointer ${
                  idx === sceneIdx
                    ? 'w-10 bg-[#FEB693]'
                    : 'w-4 bg-[#FFF8F0]/30 hover:bg-[#FFF8F0]/55'
                }`}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Right Focused Sign-In & Sign-Up Workspace */}
      <main className="flex flex-col justify-between p-6 sm:p-10 lg:p-14 bg-light-surface">
        {onBackToWebsite && (
          <div className="hidden lg:flex justify-end">
            <button
              type="button"
              onClick={onBackToWebsite}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-light-outline-variant/80 text-light-primary hover:bg-light-surface-container-low font-label text-xs transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                arrow_back
              </span>
              <span>Back to One More Scoop Website</span>
            </button>
          </div>
        )}

        <div className="flex lg:hidden items-center justify-between pb-6 border-b border-light-outline-variant/50">
          <div className="flex items-center gap-3">
            <div
              className={`bg-white border border-[#D7C2B9]/60 flex items-center justify-center overflow-hidden shrink-0 ${
                resolvedLoginLogo.shape === 'circle'
                  ? 'h-9 w-9 rounded-full p-0'
                  : resolvedLoginLogo.shape === 'square'
                    ? 'h-9 w-9 rounded-lg p-0.5'
                    : 'h-9 w-12 rounded-lg p-0.5'
              }`}
            >
              {!logoError ? (
                <img
                  src={logoSrc}
                  alt="One More Scoop"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoError(true)}
                  className={
                    resolvedLoginLogo.shape === 'circle'
                      ? 'w-full h-full object-cover rounded-full'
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
            <div>
              <p className="font-headline text-lg font-bold text-light-primary leading-tight">
                One More Scoop
              </p>
              <p className="font-label text-[11px] uppercase tracking-wider text-light-on-surface-variant">
                Admin Console
              </p>
            </div>
          </div>
          {onBackToWebsite && (
            <button
              type="button"
              onClick={onBackToWebsite}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-light-outline-variant/80 text-light-primary font-label text-xs cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                arrow_back
              </span>
              <span>Website</span>
            </button>
          )}
        </div>

        <div className="my-auto py-8 w-full max-w-md mx-auto">
          {!authReady || authProfileLoading || (firebaseUser && isEmailVerified && !userProfile && !authError) ? (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant/60 rounded-2xl p-8 text-center">
              <div className="w-12 h-12 mx-auto rounded-full border-2 border-light-outline-variant border-t-light-primary animate-spin mb-5" />
              <h2 className="font-headline text-2xl text-light-primary mb-1.5">
                Opening OMS Console
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Verifying your secure session and assigned role...
              </p>
            </div>
          ) : firebaseUser && isEmailVerified && !userProfile && authError ? (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant/60 rounded-2xl p-8">
              <div className="inline-flex items-center gap-2 text-light-error font-label text-xs uppercase tracking-widest mb-2">
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  error
                </span>
                <span>Profile Verification Interrupted</span>
              </div>
              <h2 className="font-headline text-2xl text-light-primary mb-2">
                Could Not Load Staff Profile
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant leading-relaxed mb-4">
                Signed in as{' '}
                <strong className="font-mono text-xs">
                  {firebaseUser.email ||
                    firebaseUser.providerData?.find((p) => p?.email)?.email ||
                    firebaseUser.displayName ||
                    'this account'}
                </strong>
                , but your role profile could not be verified:
              </p>
              <div
                role="alert"
                className="mb-5 p-3 rounded-xl bg-light-error-container text-light-on-error-container text-body-sm break-words"
              >
                {authError}
              </div>
              <div className="flex flex-col gap-3">
                <button
                  type="button"
                  disabled={authActionLoading}
                  onClick={() => {
                    clearAuthError();
                    void refreshVerificationStatus();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">
                    refresh
                  </span>
                  <span>{authActionLoading ? 'Retrying...' : 'Retry Profile Check'}</span>
                </button>
                <button
                  type="button"
                  disabled={authActionLoading}
                  onClick={handleSwitchAccount}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">
                    logout
                  </span>
                  <span>Sign Out &amp; Try Another Account</span>
                </button>
              </div>
            </div>
          ) : firebaseUser && !isEmailVerified ? (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant/60 rounded-2xl p-8">
              <div className="inline-flex items-center gap-2 text-light-secondary font-label text-xs uppercase tracking-widest mb-2">
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  mark_email_unread
                </span>
                <span>Email Verification Required</span>
              </div>
              <h2 className="font-headline text-2xl text-light-primary mb-2">
                Verify Your Email Address
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant leading-relaxed mb-5">
                We sent a verification link to{' '}
                <strong className="font-mono text-xs text-light-primary">
                  {firebaseUser.email ||
                    firebaseUser.providerData?.find((p) => p?.email)?.email ||
                    'your registered email'}
                </strong>
                . Open your inbox (or spam folder), click the link, then click{' '}
                <strong className="text-light-on-surface">I&apos;ve Verified — Continue</strong>.
                Any pre-assigned Owner/Staff role unlocks automatically upon verification.
              </p>

              {displayError && (
                <div
                  role="alert"
                  className="mb-4 p-3 rounded-xl bg-light-error-container text-light-on-error-container text-body-sm"
                >
                  {displayError}
                </div>
              )}
              {localNotice && (
                <div
                  role="status"
                  className="mb-4 p-3 rounded-xl bg-success-container text-on-success-container text-body-sm"
                >
                  {localNotice}
                </div>
              )}

              <div className="flex flex-col gap-3">
                <button
                  type="button"
                  disabled={authActionLoading}
                  onClick={async () => {
                    setLocalError(null);
                    setLocalNotice(null);
                    const verified = await refreshVerificationStatus();
                    if (!verified) {
                      setLocalError(
                        'Email is not marked verified yet. Please click the verification link in your inbox, then tap Continue.'
                      );
                    }
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">
                    verified
                  </span>
                  <span>
                    {authActionLoading ? 'Checking...' : "I've Verified — Continue"}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={authActionLoading}
                  onClick={async () => {
                    setLocalError(null);
                    const sent = await sendVerificationEmail();
                    if (sent) {
                      setLocalNotice(`Verification email resent to ${firebaseUser.email}.`);
                    }
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-light-outline-variant text-light-primary font-label text-label-md hover:bg-light-surface-container-low transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">
                    forward_to_inbox
                  </span>
                  <span>Resend Verification Email</span>
                </button>
                <button
                  type="button"
                  disabled={authActionLoading}
                  onClick={handleSwitchAccount}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-light-outline-variant/70 text-light-on-surface-variant font-label text-label-md hover:bg-light-surface-container-low transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">
                    logout
                  </span>
                  <span>Sign Out &amp; Switch to Admin Account</span>
                </button>
              </div>
            </div>
          ) : firebaseUser && !isAuthorizedAdmin ? (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant/60 rounded-2xl p-8">
              <div className="flex items-center gap-3.5 pb-6 border-b border-light-outline-variant/50">
                {firebaseUser.photoURL ? (
                  <img
                    src={firebaseUser.photoURL}
                    alt={firebaseUser.displayName ?? 'Signed-in user'}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-full object-cover border border-light-outline-variant/60 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center font-title text-lg font-bold shrink-0">
                    {(userProfile?.displayName ?? firebaseUser.displayName ?? firebaseUser.email ?? 'U')
                      .slice(0, 1)
                      .toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="font-title text-title-md text-light-on-surface truncate">
                    {userProfile?.displayName ?? firebaseUser.displayName ?? 'Signed-in User'}
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                    {firebaseUser.email}
                  </p>
                </div>
              </div>

              <div className="pt-6">
                <div className="inline-flex items-center gap-2 text-light-secondary font-label text-xs uppercase tracking-widest mb-2">
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    shield_lock
                  </span>
                  <span>Admin Approval Required</span>
                </div>
                <h2 className="font-headline text-2xl text-light-primary mb-2">
                  Staff Access Pending
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant leading-relaxed mb-6">
                  Your account is currently active as a{' '}
                  <strong className="text-light-on-surface">
                    {userProfile?.role ?? 'Customer'}
                  </strong>{' '}
                  account. Ask the Store Owner to authorize{' '}
                  <span className="font-mono text-xs text-light-primary">
                    {firebaseUser.email}
                  </span>{' '}
                  under <strong className="text-light-on-surface">Settings → Team Accounts</strong>,
                  or continue to the public Scoop Club website.
                </p>

                <div className="flex flex-col gap-3">
                  {isPrimaryOwnerAccount && (
                    <button
                      type="button"
                      disabled={restoringOwner}
                      onClick={async () => {
                        setRestoringOwner(true);
                        try {
                          await restoreStoreOwnerRole();
                        } finally {
                          setRestoringOwner(false);
                        }
                      }}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-light-secondary text-light-on-secondary font-label text-label-lg hover:opacity-95 transition-opacity disabled:opacity-60 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-lg" aria-hidden="true">
                        admin_panel_settings
                      </span>
                      <span>{restoringOwner ? 'Restoring...' : 'Restore Store Owner Access'}</span>
                    </button>
                  )}
                  {onBackToWebsite && (
                    <button
                      type="button"
                      onClick={onBackToWebsite}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-lg" aria-hidden="true">
                        storefront
                      </span>
                      <span>Continue to Scoop Club Website</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={authActionLoading}
                    onClick={handleSwitchAccount}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-lg" aria-hidden="true">
                      logout
                    </span>
                    <span>Sign Out &amp; Sign In With Another Account</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div>
              <p className="font-label text-xs uppercase tracking-[0.2em] text-light-secondary mb-2">
                {authMode === 'signup'
                  ? 'New Account Registration'
                  : authMode === 'reset'
                    ? 'Account Recovery'
                    : 'Owner, Staff & Member Sign In'}
              </p>
              <h2 className="font-headline text-3xl sm:text-[34px] leading-tight text-light-primary mb-2">
                {authMode === 'signup'
                  ? 'Create Your Account'
                  : authMode === 'reset'
                    ? 'Reset Password'
                    : 'Welcome Back'}
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant mb-6">
                {authMode === 'signup'
                  ? 'Register with your email or Google. Invited staff emails unlock console permissions automatically.'
                  : authMode === 'reset'
                    ? 'Enter your registered email address to receive a password reset link.'
                    : 'Sign in with Google or your registered email & password. You can sign out and log back in anytime with the same email.'}
              </p>

              {/* Main Authentication Surface */}
              <div className="bg-light-surface-container-lowest border border-light-outline-variant/60 rounded-2xl p-6 sm:p-7">
                {authMode !== 'reset' && (
                  <div
                    role="tablist"
                    aria-label="Authentication mode"
                    className="grid grid-cols-2 gap-1 p-1 mb-5 rounded-xl bg-light-surface-container-low border border-light-outline-variant/50"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authMode === 'signin'}
                      onClick={() => switchAuthMode('signin')}
                      className={`py-2 rounded-lg font-label text-label-md transition-colors cursor-pointer ${
                        authMode === 'signin'
                          ? 'bg-light-primary text-light-on-primary shadow-xs'
                          : 'text-light-on-surface-variant hover:text-light-on-surface'
                      }`}
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authMode === 'signup'}
                      onClick={() => switchAuthMode('signup')}
                      className={`py-2 rounded-lg font-label text-label-md transition-colors cursor-pointer ${
                        authMode === 'signup'
                          ? 'bg-light-primary text-light-on-primary shadow-xs'
                          : 'text-light-on-surface-variant hover:text-light-on-surface'
                      }`}
                    >
                      Create Account
                    </button>
                  </div>
                )}

                {displayError && (
                  <div
                    role="alert"
                    className="mb-4 p-3.5 rounded-xl bg-light-error-container text-light-on-error-container flex flex-col gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 text-body-sm leading-snug">
                        <span
                          className="material-symbols-outlined text-lg shrink-0 mt-0.5"
                          aria-hidden="true"
                        >
                          error
                        </span>
                        <span>{displayError}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setLocalError(null);
                          clearAuthError();
                        }}
                        aria-label="Dismiss error"
                        className="p-0.5 rounded hover:bg-black/5 shrink-0 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-base" aria-hidden="true">
                          close
                        </span>
                      </button>
                    </div>
                    {(displayError.includes('Authorized domains') ||
                      displayError.includes('Sign-in method') ||
                      displayError.includes('configuration-not-found')) &&
                      typeof window !== 'undefined' && (
                        <div className="rounded-lg bg-white/80 border border-black/10 p-2.5 text-xs text-[#411902] flex flex-col gap-1.5">
                          <p className="font-semibold">
                            GitHub / Multi-Account Firebase Setup Checklist:
                          </p>
                          <p className="leading-snug">
                            1. Open <strong>Firebase Console → Authentication → Settings → Authorized domains</strong> and add this domain:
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
                          <p className="leading-snug">
                            2. Under <strong>Sign-in method</strong>, ensure both <strong>Google</strong> and <strong>Email/Password</strong> are enabled.
                          </p>
                        </div>
                      )}
                  </div>
                )}

                {localNotice && (
                  <div
                    role="status"
                    className="mb-4 p-3.5 rounded-xl bg-success-container text-on-success-container text-body-sm"
                  >
                    {localNotice}
                  </div>
                )}

                {authMode !== 'reset' && (
                  <>
                    <button
                      type="button"
                      disabled={authActionLoading}
                      onClick={() => {
                        setLocalError(null);
                        setLocalNotice(null);
                        void signInWithGoogle();
                      }}
                      className="w-full flex items-center justify-center gap-3 px-5 py-3 rounded-xl border border-light-outline-variant bg-white text-light-primary font-label text-label-lg hover:bg-light-surface-container-low transition-colors shadow-xs disabled:opacity-65 cursor-pointer"
                    >
                      <GoogleMark />
                      <span>
                        {authMode === 'signup'
                          ? 'Continue with Google'
                          : 'Sign In with Google'}
                      </span>
                    </button>

                    <div className="flex items-center gap-3 my-4 text-[11px] uppercase tracking-wider text-light-on-surface-variant">
                      <span className="flex-1 h-px bg-light-outline-variant/60" />
                      <span>or with email</span>
                      <span className="flex-1 h-px bg-light-outline-variant/60" />
                    </div>
                  </>
                )}

                {authMode === 'signin' && (
                  <form onSubmit={handleEmailSignIn} className="flex flex-col gap-3.5">
                    <div>
                      <label htmlFor="admin-signin-email" className="block font-label text-label-sm mb-1">
                        Email Address
                      </label>
                      <input
                        id="admin-signin-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@onemorescoop.in"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-light-outline-variant bg-light-surface-bright font-body text-body-md focus:outline-none focus:border-light-primary"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label htmlFor="admin-signin-password" className="font-label text-label-sm">
                          Password
                        </label>
                        <button
                          type="button"
                          onClick={() => switchAuthMode('reset')}
                          className="font-label text-xs text-light-secondary hover:underline cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      </div>
                      <div className="relative">
                        <input
                          id="admin-signin-password"
                          type={showPassword ? 'text' : 'password'}
                          required
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter your password"
                          className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-light-outline-variant bg-light-surface-bright font-body text-body-md focus:outline-none focus:border-light-primary"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((p) => !p)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-lg" aria-hidden="true">
                            {showPassword ? 'visibility_off' : 'visibility'}
                          </span>
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={authActionLoading}
                      className="w-full mt-1 py-3 rounded-xl bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors disabled:opacity-65 cursor-pointer"
                    >
                      {authActionLoading ? 'Signing In...' : 'Sign In with Email'}
                    </button>
                  </form>
                )}

                {authMode === 'signup' && (
                  <form onSubmit={handleEmailSignUp} className="flex flex-col gap-3.5">
                    <div>
                      <label htmlFor="admin-signup-name" className="block font-label text-label-sm mb-1">
                        Full Name *
                      </label>
                      <input
                        id="admin-signup-name"
                        type="text"
                        required
                        autoComplete="name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Rohit Sharma"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-light-outline-variant bg-light-surface-bright font-body text-body-md focus:outline-none focus:border-light-primary"
                      />
                    </div>

                    <div>
                      <label htmlFor="admin-signup-email" className="block font-label text-label-sm mb-1">
                        Email Address *
                      </label>
                      <input
                        id="admin-signup-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="staff@onemorescoop.in"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-light-outline-variant bg-light-surface-bright font-body text-body-md focus:outline-none focus:border-light-primary"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="admin-signup-pass" className="block font-label text-label-sm mb-1">
                          Password *
                        </label>
                        <input
                          id="admin-signup-pass"
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          autoComplete="new-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Min 6 chars"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-light-outline-variant bg-light-surface-bright font-body text-body-md focus:outline-none focus:border-light-primary"
                        />
                      </div>
                      <div>
                        <label htmlFor="admin-signup-confirm" className="block font-label text-label-sm mb-1">
                          Confirm *
                        </label>
                        <input
                          id="admin-signup-confirm"
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          autoComplete="new-password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Repeat password"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-light-outline-variant bg-light-surface-bright font-body text-body-md focus:outline-none focus:border-light-primary"
                        />
                      </div>
                    </div>

                    <label className="inline-flex items-center gap-2 text-xs text-light-on-surface-variant cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showPassword}
                        onChange={(e) => setShowPassword(e.target.checked)}
                        className="accent-light-primary"
                      />
                      <span>Show password</span>
                    </label>

                    <button
                      type="submit"
                      disabled={authActionLoading}
                      className="w-full mt-1 py-3 rounded-xl bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors disabled:opacity-65 cursor-pointer"
                    >
                      {authActionLoading ? 'Creating Account...' : 'Create Account'}
                    </button>
                  </form>
                )}

                {authMode === 'reset' && (
                  <form onSubmit={handlePasswordReset} className="flex flex-col gap-3.5">
                    <div>
                      <label htmlFor="admin-reset-email" className="block font-label text-label-sm mb-1">
                        Registered Email Address
                      </label>
                      <input
                        id="admin-reset-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@onemorescoop.in"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-light-outline-variant bg-light-surface-bright font-body text-body-md focus:outline-none focus:border-light-primary"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={authActionLoading}
                      className="w-full py-3 rounded-xl bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors disabled:opacity-65 cursor-pointer"
                    >
                      {authActionLoading ? 'Sending...' : 'Send Password Reset Link'}
                    </button>
                    <button
                      type="button"
                      onClick={() => switchAuthMode('signin')}
                      className="w-full py-2 font-label text-label-md text-light-primary hover:underline cursor-pointer"
                    >
                      Back to Sign In
                    </button>
                  </form>
                )}

                <div className="mt-6 pt-5 border-t border-light-outline-variant/50">
                  <p className="font-label text-xs uppercase tracking-[0.14em] text-light-on-surface-variant mb-3.5">
                    Role-Based Access Levels
                  </p>
                  <ul className="space-y-2.5">
                    {ROLE_GUIDE.map((item) => (
                      <li key={item.title} className="flex items-start gap-3">
                        <span
                          className="material-symbols-outlined text-lg text-light-secondary shrink-0 mt-0.5"
                          aria-hidden="true"
                        >
                          {item.icon}
                        </span>
                        <div className="min-w-0">
                          <p className="font-label text-label-md text-light-on-surface leading-snug">
                            {item.title}
                          </p>
                          <p className="font-body text-body-sm text-light-on-surface-variant leading-snug">
                            {item.desc}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>

        <footer className="pt-6 border-t border-light-outline-variant/40 flex flex-wrap items-center justify-between gap-2 text-body-sm text-light-on-surface-variant">
          <span>© {new Date().getFullYear()} One More Scoop · Renukoot</span>
          <span className="inline-flex items-center gap-1.5 font-label text-label-sm">
            <span className="material-symbols-outlined text-base text-success" aria-hidden="true">
              verified_user
            </span>
            <span>Secured with Firebase Auth</span>
          </span>
        </footer>
      </main>
    </div>
  );
}
