import { useEffect, useState } from 'react';
import eventCartImg from '../assets/images/event_gelato_cart_1797092463947.jpg';
import darkTruffleImg from '../assets/images/product_dark_truffle_scoop_1797087065268.jpg';
import waffleSundaeImg from '../assets/images/product_waffle_brownie_sundae_1797087067336.jpg';
import { useAuth } from '../context/AuthContext';
import { STITCH_LOGO_URL } from '../data/seedData';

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
    firebaseUser,
    userProfile,
    isAuthorizedAdmin,
    isPrimaryOwnerAccount,
    authActionLoading,
    authError,
    clearAuthError,
    signInWithGoogle,
    signOutAdmin,
    restoreStoreOwnerRole,
  } = useAuth();
  const [restoringOwner, setRestoringOwner] = useState(false);

  const [sceneIdx, setSceneIdx] = useState(0);
  const [logoError, setLogoError] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSceneIdx((prev) => (prev + 1) % EDITORIAL_SCENES.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, []);

  const currentScene = EDITORIAL_SCENES[sceneIdx];

  const handleSwitchAccount = async () => {
    await signOutAdmin();
    await signInWithGoogle();
  };

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-[1.15fr_1fr] bg-light-surface text-light-on-surface">
      {/* Left Editorial Brand Showcase */}
      <section className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-[#2B1103] text-[#FFF8F0] p-12 xl:p-14">
        {/* Background Editorial Photography with Slow Ken Burns */}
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

        {/* Deep Chocolate-Velvet Editorial Scrim */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(155deg, rgba(43, 17, 3, 0.72) 0%, rgba(65, 25, 2, 0.56) 44%, rgba(33, 12, 2, 0.92) 100%)',
          }}
        />

        {/* Top Brand Plate */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-12 rounded-lg bg-[#FFF8F0] p-1.5 flex items-center justify-center shadow-sm overflow-hidden shrink-0">
              {!logoError ? (
                <img
                  src={STITCH_LOGO_URL}
                  alt="One More Scoop"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoError(true)}
                  className="w-full h-full object-contain"
                />
              ) : (
                <span className="font-headline text-lg font-bold text-light-primary">OMS</span>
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

        {/* Lower Editorial Centerpiece */}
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

          {/* Editorial Pillar Hairline Strip */}
          <div className="grid grid-cols-3 gap-6 pt-6 border-t border-[#FFF8F0]/20">
            <div>
              <p className="font-title text-sm font-semibold text-[#FFF8F0]">POS & Kitchen</p>
              <p className="font-body text-xs text-[#FFE6D8]/70 mt-0.5">
                Live KOT & 80mm thermal receipts
              </p>
            </div>
            <div>
              <p className="font-title text-sm font-semibold text-[#FFF8F0]">Events & Decor</p>
              <p className="font-body text-xs text-[#FFE6D8]/70 mt-0.5">
                Catering carts & celebration kits
              </p>
            </div>
            <div>
              <p className="font-title text-sm font-semibold text-[#FFF8F0]">Cloud Sync</p>
              <p className="font-body text-xs text-[#FFE6D8]/70 mt-0.5">
                Unified with customer website
              </p>
            </div>
          </div>

          {/* Subtle Scene Selector */}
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

      {/* Right Focused Sign-In Workspace */}
      <main className="flex flex-col justify-between p-6 sm:p-10 lg:p-14 bg-light-surface">
        {/* Top Navigation Back to Public Website */}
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

        {/* Mobile Brand Header */}
        <div className="flex lg:hidden items-center justify-between pb-6 border-b border-light-outline-variant/50">
          <div className="flex items-center gap-3">
            <div className="w-12 h-9 rounded-md bg-white border border-light-outline-variant/60 p-1 flex items-center justify-center overflow-hidden">
              {!logoError ? (
                <img
                  src={STITCH_LOGO_URL}
                  alt="One More Scoop"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoError(true)}
                  className="w-full h-full object-contain"
                />
              ) : (
                <span className="font-headline text-sm font-bold text-light-primary">OMS</span>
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

        {/* Center Sign-In Form */}
        <div className="my-auto py-8 w-full max-w-md mx-auto">
          {!authReady ? (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant/60 rounded-2xl p-8 text-center">
              <div className="w-12 h-12 mx-auto rounded-full border-2 border-light-outline-variant border-t-light-primary animate-spin mb-5" />
              <h2 className="font-headline text-2xl text-light-primary mb-1.5">
                Opening OMS Console
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Verifying your secure Google session and assigned role...
              </p>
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
                    {(firebaseUser.displayName ?? firebaseUser.email ?? 'U')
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
                  This Google account is currently set as a{' '}
                  <strong className="text-light-on-surface">
                    {userProfile?.role ?? 'Customer'}
                  </strong>{' '}
                  account. Please ask the Store Owner to add{' '}
                  <span className="font-mono text-xs text-light-primary">
                    {firebaseUser.email}
                  </span>{' '}
                  under <strong className="text-light-on-surface">Settings → Staff Access</strong>,
                  or sign in with an authorized Owner/Staff Google account.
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
                  <button
                    type="button"
                    disabled={authActionLoading}
                    onClick={handleSwitchAccount}
                    className="w-full inline-flex items-center justify-center gap-3 px-5 py-3 rounded-xl bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    <GoogleMark />
                    <span>Switch Google Account</span>
                  </button>
                  <button
                    type="button"
                    disabled={authActionLoading}
                    onClick={signOutAdmin}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-lg" aria-hidden="true">
                      logout
                    </span>
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div>
              <p className="font-label text-xs uppercase tracking-[0.2em] text-light-secondary mb-2">
                Owner & Staff Sign In
              </p>
              <h2 className="font-headline text-3xl sm:text-[34px] leading-tight text-light-primary mb-2">
                Welcome Back
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant mb-7">
                Sign in with your verified Google account to access One More Scoop operations,
                POS billing, and live storefront controls.
              </p>

              {/* Main Authentication Surface */}
              <div className="bg-light-surface-container-lowest border border-light-outline-variant/60 rounded-2xl p-6 sm:p-7">
                {authError && (
                  <div
                    role="alert"
                    className="mb-5 p-3.5 rounded-xl bg-light-error-container text-light-on-error-container flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 text-body-sm leading-snug">
                      <span
                        className="material-symbols-outlined text-lg shrink-0 mt-0.5"
                        aria-hidden="true"
                      >
                        error
                      </span>
                      <span>{authError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={clearAuthError}
                      aria-label="Dismiss error"
                      className="p-0.5 rounded hover:bg-black/5 shrink-0 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-base" aria-hidden="true">
                        close
                      </span>
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  disabled={authActionLoading}
                  onClick={signInWithGoogle}
                  className="w-full flex items-center justify-center gap-3 px-5 py-3.5 rounded-xl bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors shadow-sm disabled:opacity-65 cursor-pointer"
                >
                  {authActionLoading ? (
                    <>
                      <span className="w-5 h-5 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                      <span>Signing in with Google...</span>
                    </>
                  ) : (
                    <>
                      <span className="w-7 h-7 rounded-full bg-white flex items-center justify-center shrink-0">
                        <GoogleMark />
                      </span>
                      <span>Continue with Google</span>
                    </>
                  )}
                </button>

                <p className="font-body text-body-sm text-light-on-surface-variant text-center mt-3.5">
                  Your role & outlet permissions are loaded automatically upon sign-in.
                </p>

                {/* Role Access Matrix */}
                <div className="mt-6 pt-6 border-t border-light-outline-variant/50">
                  <p className="font-label text-xs uppercase tracking-[0.14em] text-light-on-surface-variant mb-4">
                    Role-Based Access Levels
                  </p>
                  <ul className="space-y-3">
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

        {/* Minimal Footer */}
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
