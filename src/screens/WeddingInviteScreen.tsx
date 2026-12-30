import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Heart,
  MapPin,
  Maximize2,
  Minimize2,
  RotateCcw,
  Share2,
  Sparkles,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import {
  GoldFoilMonogramCrest,
  GoldSparkleBurst,
  MandalaCornerFiligree,
  VelvetAtmosphere,
  WeddingCountdownClock,
  CeremonyMotifIcon,
} from '../components/invites/InviteLuxuryElements';
import { AdaptiveHeroCarousel } from '../components/invites/AdaptiveHeroCarousel';
import { DreamyCloudMomentsCarousel } from '../components/invites/DreamyCloudMomentsCarousel';
import { BrassFiligreeCrest } from '../components/invites/BrassFiligreeCrest';
import { SacredSpiritualEmblem } from '../components/invites/SacredSpiritualEmblem';
import { AnimatedVenueMapCard } from '../components/invites/AnimatedVenueMapCard';
import { FeastMenuDrawer } from '../components/invites/FeastMenuDrawer';
import {
  BalManuharCard,
  FamilyWelcomeCard,
  InLovingMemoryCard,
} from '../components/invites/IndianWeddingSections';
import { resetInviteAmbientCssVars } from '../utils/ambientPalette';
import { useOms } from '../context/OmsContext';
import { resolveBrandCircleIconCandidates } from '../utils/appBranding';
import { acquireBodyScrollLock } from '../utils/readerFullscreen';
import {
  buildInviteShareCopy,
  resetDocumentSocialMeta,
  shareWithRichPreview,
  syncDocumentSocialMeta,
} from '../utils/shareHelper';
import {
  fetchWeddingInviteBySlug,
  submitInviteRsvp,
} from '../services/weddingInviteService';
import {
  DEMO_WEDDING_INVITE,
  resolveInviteTheme,
  resolveSafeInviteImageUrl,
} from '../data/weddingInviteSeed';
import {
  RsvpAttendanceStatus,
  WeddingDressSwatch,
  WeddingHeroSlide,
  WeddingInviteDoc,
  WeddingInviteRsvpDoc,
  WeddingInviteThemePreset,
} from '../types/weddingInvite';
import { buildGoogleCalendarUrl } from '../utils/calendarExport';

interface WeddingInviteScreenProps {
  slug: string;
  initialInvite?: WeddingInviteDoc;
  isAdminPreview?: boolean;
  onClosePreview?: () => void;
  onBackToSite?: () => void;
}

/** Graceful image with styled heritage fallback — zero broken icons */
const InvitePhoto: React.FC<{
  src: string;
  alt: string;
  className?: string;
  accent: string;
  bg: string;
  eager?: boolean;
}> = ({ src, alt, className = '', accent, bg, eager = false }) => {
  const safeSrc = useMemo(() => resolveSafeInviteImageUrl(src), [src]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [safeSrc]);

  if (!safeSrc || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 ${className}`}
        style={{ background: `linear-gradient(145deg, ${bg}, #1C0D0A)` }}
        role="img"
        aria-label={alt}
      >
        <Sparkles className="w-7 h-7 opacity-70" style={{ color: accent }} />
        <span
          className="text-[11px] uppercase tracking-[0.22em] opacity-80 px-4 text-center"
          style={{ color: accent }}
        >
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding={eager ? 'sync' : 'async'}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

/** Non-interactive Dress Code Fabric Color Swatch guide */
const FabricSwatchCircle: React.FC<{
  swatch: WeddingDressSwatch;
  accent: string;
  inkMuted: string;
}> = ({ swatch, accent, inkMuted }) => (
  <div className="inline-flex items-center gap-1.5 cursor-default select-none">
    <span
      aria-hidden="true"
      className="w-5 h-5 rounded-full shrink-0"
      style={{
        background: `radial-gradient(circle at 30% 30%, rgba(255,255,255,0.42), transparent 55%), ${swatch.hex}`,
        border: `1.5px solid ${accent}B3`,
        boxShadow: 'inset 0 -2px 5px rgba(0,0,0,0.18), 0 2px 6px rgba(0,0,0,0.1)',
      }}
    />
    <span className="text-[11px] whitespace-nowrap" style={{ color: inkMuted }}>
      {swatch.name}
    </span>
  </div>
);

/** Spring-physics Golden Silk Pull-Tassel with celebratory sparkle burst & live countdown */
const PullTasselReveal: React.FC<{
  revealed: boolean;
  onReveal: () => void;
  accent: string;
  accentSoft: string;
  coverBg: string;
  ink: string;
  inkMuted: string;
  surfaceAlt: string;
  weddingDayOfWeek: string;
  weddingDateDisplay: string;
  weddingIsoStart: string;
  muhuratTimeDisplay: string;
  venueName: string;
  calendarUrl: string;
}> = ({
  revealed,
  onReveal,
  accent,
  accentSoft,
  coverBg,
  ink,
  inkMuted,
  surfaceAlt,
  weddingDayOfWeek,
  weddingDateDisplay,
  weddingIsoStart,
  muhuratTimeDisplay,
  venueName,
  calendarUrl,
}) => {
  const prefersReduced = useReducedMotion();
  const [pullPx, setPullPx] = useState(0);
  const [bursting, setBursting] = useState(false);

  const triggerReveal = useCallback(() => {
    if (revealed) return;
    setBursting(true);
    onReveal();
    window.setTimeout(() => setBursting(false), 1200);
  }, [revealed, onReveal]);

  const progress = revealed ? 1 : Math.min(1, pullPx / 52);

  return (
    <section className="relative px-4 sm:px-6 pt-6 pb-10">
      <div
        className="max-w-lg mx-auto rounded-[28px] border overflow-hidden shadow-[0_22px_56px_-26px_rgba(36,18,12,0.34)] relative"
        style={{
          backgroundColor: '#FFFDF9',
          borderColor: `${accent}88`,
        }}
      >
        <GoldSparkleBurst active={bursting} accent={accent} />

        {/* Gilded header strip */}
        <div
          className="px-5 pt-5 pb-3.5 text-center border-b"
          style={{
            backgroundColor: surfaceAlt,
            borderColor: `${accent}4D`,
          }}
        >
          <p
            className="text-[10px] font-semibold uppercase tracking-[0.28em]"
            style={{ color: coverBg }}
          >
            Save The Auspicious Date
          </p>
        </div>

        {/* Curtain / Date Reveal Viewport */}
        <div className="relative px-6 py-10 min-h-[256px] flex flex-col items-center justify-center text-center">
          <div
            className="transition-all duration-700 ease-out flex flex-col items-center gap-2.5 w-full"
            style={{
              opacity: revealed ? 1 : Math.max(0.08, progress * 0.55),
              transform: revealed
                ? 'translateY(0) scale(1)'
                : `translateY(${(1 - progress) * 12}px) scale(${0.95 + progress * 0.05})`,
              filter: revealed ? 'none' : 'blur(5px)',
            }}
          >
            <p
              className="text-[11px] font-semibold uppercase tracking-[0.26em]"
              style={{ color: inkMuted }}
            >
              {weddingDayOfWeek}
            </p>
            <h3
              className="text-3xl sm:text-[40px] font-bold tracking-tight leading-tight"
              style={{
                color: ink,
                fontFamily: '"Playfair Display", Georgia, serif',
                textWrap: 'balance',
              }}
            >
              {weddingDateDisplay}
            </h3>
            <div
              className="inline-flex items-center gap-1.5 text-xs font-medium"
              style={{ color: inkMuted }}
            >
              <Clock className="w-3.5 h-3.5 shrink-0" style={{ color: accent }} />
              <span>{muhuratTimeDisplay}</span>
            </div>
            <p className="text-xs max-w-xs leading-relaxed" style={{ color: inkMuted }}>
              {venueName}
            </p>

            {/* Live Editorial Countdown Clock */}
            {revealed && (
              <WeddingCountdownClock
                targetIso={weddingIsoStart}
                accent={accent}
                ink={ink}
                inkMuted={inkMuted}
              />
            )}

            {/* Working Save to Calendar button */}
            <div className="flex justify-center mt-4">
              <a
                href={calendarUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mx-auto inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full text-xs font-semibold transition-transform active:scale-95 hover:opacity-95 shadow-sm"
                style={{
                  backgroundColor: coverBg,
                  color: accentSoft,
                }}
              >
                <CalendarPlus className="w-3.5 h-3.5 shrink-0" />
                <span>Save to Calendar</span>
              </a>
            </div>
          </div>

          {/* Interactive Braided Silk Tassel Veil */}
          <AnimatePresence>
            {!revealed && (
              <motion.div
                exit={{ opacity: 0, y: 24, transition: { duration: 0.45, ease: 'easeOut' } }}
                className="absolute inset-0 flex flex-col items-center justify-center px-6"
                style={{
                  background:
                    'radial-gradient(circle at 50% 35%, rgba(255,250,240,0.98) 0%, rgba(241,229,210,0.98) 100%)',
                }}
              >
                <p
                  className="text-base italic font-medium mb-3"
                  style={{
                    color: ink,
                    fontFamily: '"Playfair Display", Georgia, serif',
                  }}
                >
                  Pull the golden silk tassel to unveil our date
                </p>

                <motion.button
                  type="button"
                  onClick={triggerReveal}
                  drag={prefersReduced ? false : 'y'}
                  dragConstraints={{ top: 0, bottom: 92 }}
                  dragElastic={{ top: 0, bottom: 0.35 }}
                  onDrag={(_, info) => {
                    const y = Math.max(0, Math.min(92, info.offset.y));
                    setPullPx(y);
                  }}
                  onDragEnd={(_, info) => {
                    if (info.offset.y >= 40) {
                      triggerReveal();
                    } else {
                      setPullPx(0);
                    }
                  }}
                  whileTap={{ scale: 0.97 }}
                  aria-label="Pull tassel to reveal wedding date"
                  className="group flex flex-col items-center select-none touch-none cursor-grab active:cursor-grabbing focus:outline-none"
                >
                  {/* Braided gold silk cord SVG */}
                  <svg
                    width="14"
                    height={36 + Math.round(pullPx * 0.45)}
                    viewBox="0 0 14 48"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M7 0 C3 6 11 12 7 18 C3 24 11 30 7 36 C3 42 11 45 7 48"
                      fill="none"
                      stroke={accent}
                      strokeWidth="2.8"
                      strokeLinecap="round"
                    />
                    <path
                      d="M7 0 C11 6 3 12 7 18 C11 24 3 30 7 36 C11 42 3 45 7 48"
                      fill="none"
                      stroke="#9D702A"
                      strokeWidth="1.2"
                      strokeLinecap="round"
                      strokeOpacity="0.65"
                    />
                  </svg>

                  {/* Couture embroidered knot & silk tassel */}
                  <motion.svg
                    width="62"
                    height="72"
                    viewBox="0 0 62 72"
                    animate={
                      prefersReduced || pullPx > 2
                        ? undefined
                        : { rotate: [-2.5, 2.5, -2.5] }
                    }
                    transition={
                      prefersReduced
                        ? undefined
                        : { duration: 3.4, repeat: Infinity, ease: 'easeInOut' }
                    }
                    style={{ transformOrigin: '31px 6px' }}
                    className="drop-shadow-[0_10px_18px_rgba(107,26,48,0.28)]"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id="oms-tassel-gold" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#FFF0C8" />
                        <stop offset="48%" stopColor={accent} />
                        <stop offset="100%" stopColor="#9C6F23" />
                      </linearGradient>
                    </defs>
                    <circle cx="31" cy="11" r="8" fill="url(#oms-tassel-gold)" stroke="#FFF2CF" strokeWidth="1.4" />
                    <circle cx="31" cy="11" r="3" fill={coverBg} fillOpacity="0.7" />
                    <path d="M21 19 H41 L38 28 H24 Z" fill="#A97C32" stroke="#F6E2B3" strokeWidth="0.9" />
                    <path d="M24 28 C19 40 15 53 12 67 L22 64 L31 69 L40 64 L50 67 C47 53 43 40 38 28 Z" fill="url(#oms-tassel-gold)" />
                    <path d="M26 28 L22 64 M31 28 L31 69 M36 28 L40 64" stroke="#8E621C" strokeWidth="1" strokeOpacity="0.55" />
                  </motion.svg>

                  <span
                    className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.2em]"
                    style={{ color: coverBg }}
                  >
                    <ChevronDown className="w-3.5 h-3.5 animate-bounce" style={{ color: '#A97C32' }} />
                    <span>Pull or Tap Tassel</span>
                  </span>
                </motion.button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
};

/** Interactive editorial Polaroid/Magazine frame with smooth pointer parallax tilt */
const EditorialGalleryFrame: React.FC<{
  photo: { id: string; url: string; caption?: string };
  altFallback: string;
  accent: string;
  bg: string;
  onOpenLightbox: () => void;
}> = ({ photo, altFallback, accent, bg, onOpenLightbox }) => {
  const prefersReduced = useReducedMotion();
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  const handleMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (prefersReduced || e.pointerType === 'touch') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -py * 5, ry: px * 5 });
  };

  return (
    <button
      type="button"
      onClick={onOpenLightbox}
      onPointerMove={handleMove}
      onPointerLeave={() => setTilt({ rx: 0, ry: 0 })}
      className="group relative w-full text-left bg-[#FFFDF9] p-3 pb-5 sm:p-4 sm:pb-6 rounded-2xl border shadow-[0_22px_50px_-24px_rgba(36,18,12,0.42)] transition-transform duration-300 ease-out cursor-pointer focus:outline-none focus-visible:ring-2"
      style={{
        borderColor: `${accent}88`,
        transform: `perspective(1200px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
      }}
      aria-label={`Open full-screen photo: ${photo.caption || altFallback}`}
    >
      <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-black/90">
        <InvitePhoto
          src={photo.url}
          alt={photo.caption || altFallback}
          accent={accent}
          bg={bg}
          className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
        />
        <span className="absolute top-3 right-3 inline-flex items-center justify-center w-8 h-8 rounded-full bg-black/45 text-[#FFF9F0] backdrop-blur-xs opacity-85 group-hover:opacity-100 transition-opacity">
          <Maximize2 className="w-3.5 h-3.5" />
        </span>
      </div>
      <div className="pt-3.5 px-1 text-center">
        <p
          className="text-sm sm:text-base italic leading-snug"
          style={{
            fontFamily: '"Playfair Display", Georgia, serif',
            color: '#3B2820',
          }}
        >
          {photo.caption || altFallback}
        </p>
      </div>
    </button>
  );
};

const getCeremonyAuraColor = (name: string): string => {
  const n = (name || '').toLowerCase();
  if (n.includes('haldi') || n.includes('turmeric') || n.includes('mayra')) {
    return 'rgba(245, 158, 11, 0.25)'; // Warm marigold gold #F59E0B/25
  }
  if (n.includes('mehendi') || n.includes('mehndi') || n.includes('henna')) {
    return 'rgba(16, 185, 129, 0.22)'; // Emerald sage #10B981/20
  }
  if (n.includes('sangeet') || n.includes('cocktail') || n.includes('music')) {
    return 'rgba(124, 58, 237, 0.22)'; // Royal indigo-berry #7C3AED/20
  }
  if (
    n.includes('wedding') ||
    n.includes('phera') ||
    n.includes('shaadi') ||
    n.includes('nikah') ||
    n.includes('anand') ||
    n.includes('baraat')
  ) {
    return 'rgba(190, 18, 60, 0.25)'; // Crimson rose-gold #BE123C/25
  }
  if (n.includes('reception') || n.includes('gala') || n.includes('dinner')) {
    return 'rgba(217, 119, 6, 0.22)'; // Champagne amber #D97706/20
  }
  return 'rgba(223, 185, 115, 0.22)';
};

const getCeremonyAccentBar = (name: string): string => {
  const n = (name || '').toLowerCase();
  if (n.includes('haldi') || n.includes('turmeric')) return '#F59E0B';
  if (n.includes('mehendi') || n.includes('mehndi')) return '#10B981';
  if (n.includes('sangeet') || n.includes('cocktail')) return '#7C3AED';
  if (n.includes('wedding') || n.includes('phera') || n.includes('shaadi')) return '#BE123C';
  if (n.includes('reception') || n.includes('gala')) return '#D97706';
  return '#DFB973';
};

export const WeddingInviteScreen: React.FC<WeddingInviteScreenProps> = ({
  slug,
  initialInvite,
  isAdminPreview = false,
  onClosePreview,
  onBackToSite,
}) => {
  const prefersReduced = useReducedMotion();
  const inviteContainerRef = useRef<HTMLDivElement | null>(null);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [topControlsVisible, setTopControlsVisible] = useState(true);
  const controlsHideTimerRef = useRef<number | null>(null);

  const revealTopControls = useCallback(() => {
    setTopControlsVisible(true);
    if (controlsHideTimerRef.current !== null) {
      window.clearTimeout(controlsHideTimerRef.current);
    }
    controlsHideTimerRef.current = window.setTimeout(() => {
      setTopControlsVisible(false);
      controlsHideTimerRef.current = null;
    }, 1500);
  }, []);

  useEffect(() => {
    revealTopControls();
    return () => {
      if (controlsHideTimerRef.current !== null) {
        window.clearTimeout(controlsHideTimerRef.current);
        controlsHideTimerRef.current = null;
      }
    };
  }, [revealTopControls]);

  const { settings } = useOms();
  const brandLogoCandidates = useMemo(
    () => resolveBrandCircleIconCandidates(settings),
    [settings.appBranding]
  );
  const brandLogoKey = brandLogoCandidates.join('|');
  const [brandLogoIdx, setBrandLogoIdx] = useState(0);
  useEffect(() => {
    setBrandLogoIdx(0);
  }, [brandLogoKey]);
  const activeBrandLogoUrl = brandLogoCandidates[brandLogoIdx] || '';

  const [invite, setInvite] = useState<WeddingInviteDoc | null>(() => initialInvite || null);
  const [loading, setLoading] = useState(() => !initialInvite);
  const [notFound, setNotFound] = useState(false);
  const [rulesPending, setRulesPending] = useState(false);

  // Interactive states
  const [coverOpened, setCoverOpened] = useState(false);
  const [dateRevealed, setDateRevealed] = useState(false);
  const [activeFnIndex, setActiveFnIndex] = useState(0);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // Lock background document body scroll while full-screen invitation is open
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const releaseScrollLock = acquireBodyScrollLock();
    const syncFs = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsNativeFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    };
    syncFs();
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs as EventListener);
    return () => {
      releaseScrollLock();
      document.removeEventListener('fullscreenchange', syncFs);
      document.removeEventListener('webkitfullscreenchange', syncFs as EventListener);
    };
  }, []);

  const enterNativeFullscreen = useCallback(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    // Never trigger native fullscreen API on mobile/tablet touch viewports
    const isCoarse = window.matchMedia('(pointer: coarse)').matches;
    const isFine = window.matchMedia('(pointer: fine)').matches;
    if (isCoarse || !isFine || window.innerWidth < 1024) return;
    const el = inviteContainerRef.current as
      | (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void })
      | null;
    if (!el) return;
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    if (document.fullscreenElement || doc.webkitFullscreenElement) return;
    try {
      if (typeof el.requestFullscreen === 'function') {
        const maybePromise = el.requestFullscreen();
        if (maybePromise && typeof maybePromise.catch === 'function') {
          maybePromise.catch(() => {});
        }
      } else if (typeof el.webkitRequestFullscreen === 'function') {
        el.webkitRequestFullscreen();
      }
    } catch {
      // Silently ignore browser fullscreen policy denials
    }
  }, []);

  const exitNativeFullscreen = useCallback(() => {
    if (typeof document === 'undefined') return;
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    try {
      if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
        document.exitFullscreen().catch(() => {});
      } else if (doc.webkitFullscreenElement && typeof doc.webkitExitFullscreen === 'function') {
        doc.webkitExitFullscreen();
      }
    } catch {
      // Silently ignore
    }
  }, []);

  const [inviteShareState, setInviteShareState] = useState<'idle' | 'shared' | 'copied'>('idle');

  const handleToggleFullscreen = useCallback(() => {
    if (isNativeFullscreen) {
      exitNativeFullscreen();
    } else {
      enterNativeFullscreen();
    }
  }, [isNativeFullscreen, enterNativeFullscreen, exitNativeFullscreen]);

  const handleShareInvite = useCallback(async () => {
    if (!invite) return;
    const url =
      typeof window !== 'undefined'
        ? `${window.location.origin}/#/invite/${invite.slug}`
        : `https://onemorescoop.in/#/invite/${invite.slug}`;
    const copy = buildInviteShareCopy({
      coupleTitle: invite.coupleTitle,
      weddingDateDisplay: invite.weddingDateDisplay,
      venueName: invite.venueName,
    });
    const result = await shareWithRichPreview(
      {
        title: copy.title,
        text: copy.text,
        url,
        imageUrl: invite.coverPhotoUrl || invite.galleryPhotos[0]?.url || undefined,
        filename: `${invite.slug}-invitation`,
      },
      { fallbackToWhatsApp: false }
    );
    if (result === 'shared' || result === 'copied') {
      setInviteShareState(result);
      window.setTimeout(() => setInviteShareState('idle'), 2000);
    }
  }, [invite]);

  const handleExitInvite = useCallback(() => {
    exitNativeFullscreen();
    if (isAdminPreview && onClosePreview) {
      onClosePreview();
    } else if (onBackToSite) {
      onBackToSite();
    } else {
      window.location.hash = '#/';
    }
  }, [exitNativeFullscreen, isAdminPreview, onClosePreview, onBackToSite]);

  // Floating Royal Wedding Feast Menu Drawer state
  const [feastMenuOpen, setFeastMenuOpen] = useState(false);
  const [menuTooltipOpen, setMenuTooltipOpen] = useState(false);

  // Quick RSVP form
  const [guestName, setGuestName] = useState('');
  const [phone, setPhone] = useState('');
  const [attending, setAttending] = useState<RsvpAttendanceStatus>('yes');
  const [guestCount, setGuestCount] = useState(2);
  const [dietaryPref, setDietaryPref] = useState('100% Pure Veg');
  const [message, setMessage] = useState('');
  const [rsvpSubmitting, setRsvpSubmitting] = useState(false);
  const [rsvpError, setRsvpError] = useState<string | null>(null);
  const [rsvpConfirmation, setRsvpConfirmation] = useState<{
    rsvp: WeddingInviteRsvpDoc;
    savedToCloud: boolean;
  } | null>(null);

  const fnScrollRef = useRef<HTMLDivElement | null>(null);
  const isProgrammaticScrollRef = useRef(false);
  const programmaticScrollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (programmaticScrollTimerRef.current !== null) {
        window.clearTimeout(programmaticScrollTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    setCoverOpened(false);
    setDateRevealed(false);
    setActiveFnIndex(0);
    setGalleryIndex(0);
    setLightboxOpen(false);
    setRsvpConfirmation(null);

    if (initialInvite) {
      setInvite(initialInvite);
      setLoading(false);
      setNotFound(false);
      setRulesPending(false);
      return;
    }

    setLoading(true);
    setNotFound(false);

    fetchWeddingInviteBySlug(slug)
      .then((res) => {
        if (!active) return;
        setRulesPending(res.rulesPending);
        if (res.invite) {
          setInvite(res.invite);
          document.title = `${res.invite.coupleTitle} — Wedding Invitation`;
        } else {
          setNotFound(true);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug, initialInvite]);

  // Sync dynamic Open Graph / Twitter Card metadata for wedding invitation links
  useEffect(() => {
    if (!invite || isAdminPreview) return;
    const description = [invite.weddingDateDisplay, invite.venueName]
      .filter(Boolean)
      .join(' · ');
    syncDocumentSocialMeta({
      title: `${invite.coupleTitle} — Wedding Invitation`,
      description:
        description ||
        `You are warmly invited to celebrate the wedding of ${invite.coupleTitle} — curated by One More Scoop.`,
      imageUrl: invite.coverPhotoUrl || invite.galleryPhotos[0]?.url || undefined,
    });
    return () => {
      resetDocumentSocialMeta();
    };
  }, [invite, isAdminPreview]);

  const gallery = useMemo(() => {
    if (!invite) return [];
    return invite.galleryPhotos.length
      ? invite.galleryPhotos
      : [{ id: 'cover', url: invite.coverPhotoUrl, caption: invite.coupleTitle }];
  }, [invite]);

  // Keyboard support for Full-Screen Lightbox
  useEffect(() => {
    if (!lightboxOpen || gallery.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
      if (e.key === 'ArrowRight') setGalleryIndex((i) => (i + 1) % gallery.length);
      if (e.key === 'ArrowLeft') setGalleryIndex((i) => (i - 1 + gallery.length) % gallery.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxOpen, gallery.length]);

  const baseTheme = useMemo(
    () => resolveInviteTheme(invite?.themeId),
    [invite?.themeId]
  );

  // LOCK consistent Royal Velvet, Warm Ivory & Champagne Gold palette across the entire page.
  // Only the top Hero banner's subtle radial backdrop glow responds to the active Hero slide.
  const theme = baseTheme;
  const [heroAmbientGlow, setHeroAmbientGlow] = useState<string>(baseTheme.coverBg);

  useEffect(() => {
    setHeroAmbientGlow(baseTheme.coverBg);
  }, [baseTheme.coverBg, invite?.slug]);

  // Guarantee zero leftover invite CSS vars from earlier sessions
  useEffect(() => {
    resetInviteAmbientCssVars();
    return () => {
      resetInviteAmbientCssVars();
    };
  }, []);

  const handleAmbientPaletteChange = useCallback(
    (palette: WeddingInviteThemePreset) => {
      setHeroAmbientGlow((prev) => (prev === palette.coverBg ? prev : palette.coverBg));
    },
    []
  );

  const heroSlides = useMemo<WeddingHeroSlide[]>(() => {
    if (!invite) return [];
    if (invite.heroMedia && invite.heroMedia.length > 0) {
      return invite.heroMedia;
    }
    if (invite.galleryPhotos && invite.galleryPhotos.length > 0) {
      return invite.galleryPhotos.slice(0, 5).map((g) => ({
        id: g.id,
        url: g.url,
        mediaType: 'image' as const,
        caption: g.caption,
        ambientThemeId: 'auto' as const,
      }));
    }
    return [
      {
        id: 'cover-only',
        url: invite.coverPhotoUrl,
        mediaType: 'image' as const,
        caption: invite.familyLine,
        ambientThemeId: invite.themeId,
      },
    ];
  }, [invite]);

  const calendarEvent = useMemo(() => {
    const doc = invite || DEMO_WEDDING_INVITE;
    return {
      title: `${doc.coupleTitle} — Wedding Celebration`,
      description: `${doc.storyHeadline}\n${doc.muhuratTimeDisplay}\n${doc.hashtag || ''}`.trim(),
      location: `${doc.venueName}, ${doc.venueAddress}`,
      startIso: doc.weddingIsoStart,
      endIso: doc.weddingIsoEnd,
    };
  }, [invite]);

  const calendarUrl = useMemo(
    () => buildGoogleCalendarUrl(calendarEvent),
    [calendarEvent]
  );

  const handleSelectFunction = useCallback((index: number) => {
    setActiveFnIndex(index);
    isProgrammaticScrollRef.current = true;
    if (programmaticScrollTimerRef.current !== null) {
      window.clearTimeout(programmaticScrollTimerRef.current);
    }
    programmaticScrollTimerRef.current = window.setTimeout(() => {
      isProgrammaticScrollRef.current = false;
      programmaticScrollTimerRef.current = null;
    }, 650);

    const rail = fnScrollRef.current;
    if (!rail) return;
    const card = rail.children[index] as HTMLElement | undefined;
    if (card) {
      const targetLeft = card.offsetLeft - (rail.clientWidth - card.clientWidth) / 2;
      rail.scrollTo({
        left: Math.max(0, targetLeft),
        behavior: prefersReduced ? 'auto' : 'smooth',
      });
    }
  }, [prefersReduced]);

  const handleFnScroll = useCallback(() => {
    if (isProgrammaticScrollRef.current) return;
    const rail = fnScrollRef.current;
    if (!rail) return;
    const center = rail.scrollLeft + rail.clientWidth / 2;
    let closestIdx = 0;
    let closestDist = Infinity;
    Array.from(rail.children).forEach((child, i) => {
      const el = child as HTMLElement;
      const childCenter = el.offsetLeft + el.clientWidth / 2;
      const dist = Math.abs(childCenter - center);
      if (dist < closestDist) {
        closestDist = dist;
        closestIdx = i;
      }
    });
    setActiveFnIndex((prev) => (prev === closestIdx ? prev : closestIdx));
  }, []);

  const handleSubmitRsvp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invite) return;
    if (!guestName.trim()) {
      setRsvpError('Please enter your full name.');
      return;
    }
    setRsvpError(null);
    setRsvpSubmitting(true);
    try {
      const res = await submitInviteRsvp(invite.slug, {
        guestName,
        phone,
        attending,
        guestCount,
        dietaryPref,
        message,
      });
      setRsvpConfirmation(res);
    } catch {
      setRsvpError('Could not submit your response right now. Please try again.');
    } finally {
      setRsvpSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div
        className="fixed inset-0 z-[9999] w-screen h-[100dvh] flex flex-col items-center justify-center gap-4 px-6 bg-[#1E060D] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
        style={{ color: '#F3DFB4' }}
      >
        <div
          className="w-10 h-10 rounded-full border-2 border-t-transparent animate-spin"
          style={{ borderColor: '#DFBA77', borderTopColor: 'transparent' }}
        />
        <p className="text-xs uppercase tracking-[0.28em]" style={{ color: '#F3DFB4' }}>
          Unsealing Royal Invitation
        </p>
      </div>
    );
  }

  if (notFound || !invite) {
    return (
      <div className="fixed inset-0 z-[9999] w-screen h-[100dvh] overflow-y-auto flex flex-col items-center justify-center gap-5 px-6 bg-[#FBF5EC] text-[#24120C] text-center pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
        <Heart className="w-9 h-9 text-[#6B1A30]" />
        <div className="space-y-2 max-w-sm">
          <h1
            className="text-3xl font-bold"
            style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
          >
            Invitation Not Found
          </h1>
          <p className="text-sm text-[#6A5248] leading-relaxed">
            This invitation link may have been updated or removed. You can explore our live
            interactive wedding card showcase instead.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <a
            href={`#/invite/${DEMO_WEDDING_INVITE.slug}`}
            className="px-5 py-2.5 rounded-full bg-[#6B1A30] text-[#F3DFB4] text-xs font-semibold hover:opacity-95"
          >
            Preview Sample Royal Card
          </a>
          <button
            type="button"
            onClick={() => (onBackToSite ? onBackToSite() : (window.location.hash = '#/'))}
            className="px-5 py-2.5 rounded-full border border-[#C9B3A1] text-xs font-semibold hover:bg-black/5 cursor-pointer"
          >
            Back to One More Scoop
          </button>
        </div>
      </div>
    );
  }

  const currentGalleryPhoto = gallery[Math.min(galleryIndex, gallery.length - 1)];
  const activeCeremonyAura = getCeremonyAuraColor(
    invite.functions[activeFnIndex]?.name || ''
  );

  return (
    <div
      ref={inviteContainerRef}
      onTouchStart={revealTopControls}
      onClick={revealTopControls}
      onMouseMove={revealTopControls}
      onScroll={revealTopControls}
      className="fixed inset-0 z-[9999] w-screen h-[100dvh] overflow-y-auto overflow-x-hidden bg-[#1E060D] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
      style={{
        color: theme.ink,
        fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
      }}
    >
      <div
        className="relative min-h-full w-full overflow-x-hidden"
        style={{ backgroundColor: theme.surface }}
      >
      {/* Subtle drifting stardust & rose-petal atmosphere behind opened content */}
      <VelvetAtmosphere variant="ivory" accent={theme.accent} />

      {/* =========================================================
          STEP 1: ROYAL 3D VELVET & GOLD-FOIL HARDCOVER REVEAL
          ========================================================= */}
      <div
        aria-hidden={coverOpened}
        className={`fixed inset-0 z-50 transition-opacity duration-700 ${
          coverOpened ? 'pointer-events-none opacity-0' : 'opacity-100'
        }`}
        style={{
          perspective: '1600px',
          backgroundColor: coverOpened ? 'transparent' : theme.coverBgDeep,
        }}
      >
        {/* Hardcover Book Leaf */}
        <div
          className="relative w-full h-[100dvh] flex flex-col items-center justify-between px-5 sm:px-8 text-center origin-left overflow-hidden"
          style={{
            background: `radial-gradient(circle at 50% 28%, ${theme.coverBg} 0%, ${theme.coverBgDeep} 76%, #16070A 100%)`,
            color: theme.accentSoft,
            paddingTop: 'calc(env(safe-area-inset-top, 0px) + 30px)',
            paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 30px)',
            transform: coverOpened ? 'rotateY(-105deg) scale(0.96)' : 'rotateY(0deg) scale(1)',
            transition: prefersReduced
              ? 'opacity 400ms ease'
              : 'transform 1050ms cubic-bezier(0.22, 1, 0.36, 1)',
            transformStyle: 'preserve-3d',
            backfaceVisibility: 'hidden',
            boxShadow: 'inset 16px 0 38px rgba(0,0,0,0.42), inset -1px 0 0 rgba(223,186,119,0.22)',
          }}
        >
          {/* Floating stardust & rose petals inside royal cover */}
          <VelvetAtmosphere variant="cover" accent={theme.accent} />

          {/* Animated SVG mandala filigree corners */}
          <MandalaCornerFiligree position="tl" accent={theme.accent} />
          <MandalaCornerFiligree position="tr" accent={theme.accent} />
          <MandalaCornerFiligree position="bl" accent={theme.accent} />
          <MandalaCornerFiligree position="br" accent={theme.accent} />

          {/* Subtle double gold hairline perimeter */}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-4 sm:inset-6 rounded-2xl border"
            style={{ borderColor: `${theme.accent}42` }}
          />

          {/* Subtle Unobtrusive Top Fullscreen + Back Mini Pills on Cover (Auto-Hide after 1.5s) */}
          <div
            className={`fixed left-4 right-4 z-[60] flex items-center justify-between transition-all duration-300 ${
              topControlsVisible
                ? 'opacity-100 translate-y-0 pointer-events-none'
                : 'opacity-0 -translate-y-2 pointer-events-none'
            }`}
            style={{ top: 'calc(env(safe-area-inset-top, 0px) + 14px)' }}
          >
            <button
              type="button"
              onClick={handleExitInvite}
              tabIndex={topControlsVisible ? 0 : -1}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/35 backdrop-blur-md border border-[#DFB973]/45 text-[#FFF6DC] text-[10px] font-semibold uppercase tracking-[0.14em] hover:bg-black/55 transition cursor-pointer ${
                topControlsVisible ? 'pointer-events-auto' : 'pointer-events-none'
              }`}
            >
              <ArrowLeft className="w-3 h-3 shrink-0" />
              <span>{isAdminPreview ? 'Close' : 'Back'}</span>
            </button>
            <button
              type="button"
              onClick={handleToggleFullscreen}
              tabIndex={topControlsVisible ? 0 : -1}
              aria-label={isNativeFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              className={`hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/35 backdrop-blur-md border border-[#DFB973]/45 text-[#FFF6DC] text-[10px] font-semibold uppercase tracking-[0.14em] hover:bg-black/55 transition cursor-pointer ${
                topControlsVisible ? 'pointer-events-auto' : 'pointer-events-none'
              }`}
            >
              {isNativeFullscreen ? (
                <Minimize2 className="w-3 h-3 shrink-0" />
              ) : (
                <Maximize2 className="w-3 h-3 shrink-0" />
              )}
              <span>{isNativeFullscreen ? 'Exit' : 'Fullscreen'}</span>
            </button>
          </div>

          {/* Top Sacred Spiritual Emblem & Royal Kicker */}
          <div className="relative z-10 flex flex-col items-center gap-2">
            <SacredSpiritualEmblem
              emblemId={invite.spiritualEmblem ?? 'ganesha'}
              customLine={invite.spiritualBlessingLine}
              color={theme.accent}
              secondaryColor={theme.accentSoft}
              variant="cover"
            />
            <span
              className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.36em]"
              style={{ color: theme.accent }}
            >
              Royal Wedding Invitation
            </span>
            <p className="text-xs italic opacity-85 max-w-xs" style={{ fontFamily: '"Playfair Display", Georgia, serif' }}>
              {invite.familyLine}
            </p>
          </div>

          {/* Center Embossed Gold-Foil Monogram Crest & Couture Typography */}
          <div className="relative z-10 flex flex-col items-center gap-5 max-w-md mx-auto">
            <GoldFoilMonogramCrest
              monogram={invite.monogram}
              accent={theme.accent}
              accentSoft={theme.accentSoft}
            />

            <div className="space-y-2.5">
              <h1
                className="text-4xl sm:text-5xl font-bold tracking-tight leading-[1.08]"
                style={{
                  fontFamily: '"Playfair Display", Georgia, serif',
                  color: '#FFF9F0',
                  textWrap: 'balance',
                }}
              >
                {invite.brideName} <span style={{ color: theme.accent }}>&amp;</span>{' '}
                {invite.groomName}
              </h1>
              <p
                className="text-xs sm:text-sm tracking-[0.18em] uppercase font-medium"
                style={{ color: theme.accentSoft }}
              >
                {invite.weddingDateDisplay} · {invite.venueName.split(',')[0]}
              </p>
            </div>
          </div>

          {/* Bottom Glowing Tap-to-Open Trigger */}
          <div className="relative z-10 flex flex-col items-center gap-3">
            <motion.button
              type="button"
              onClick={() => setCoverOpened(true)}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              className="inline-flex items-center gap-2.5 px-8 py-3.5 rounded-full text-xs sm:text-sm font-bold uppercase tracking-[0.18em] cursor-pointer"
              style={{
                background: `linear-gradient(135deg, #FFF0C8 0%, ${theme.accent} 58%, #B28233 100%)`,
                color: theme.coverBgDeep,
                boxShadow: `0 0 0 1px ${theme.accent}CC, 0 14px 40px -8px ${theme.accent}99`,
              }}
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>Open Invitation</span>
            </motion.button>
            <span className="text-[10px] tracking-[0.24em] uppercase opacity-70">
              Tap to unfold keepsake card
            </span>
          </div>
        </div>
      </div>

      {/* =========================================================
          OPENED INVITATION EXPERIENCE
          ========================================================= */}
      <header
        className="sticky top-0 z-30 backdrop-blur-md border-b px-4 sm:px-6 pb-2.5 flex items-center justify-between gap-2 transition-[background-color,border-color] duration-[1200ms] ease-in-out"
        style={{
          backgroundColor: `${theme.surface}E8`,
          borderColor: `${theme.accent}4D`,
          paddingTop: 'calc(env(safe-area-inset-top, 0px) + 12px)',
        }}
      >
        <button
          type="button"
          onClick={handleExitInvite}
          className="inline-flex items-center gap-1.5 text-xs font-semibold hover:opacity-75 transition-opacity cursor-pointer"
          style={{ color: theme.ink }}
        >
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
          <span>{isAdminPreview ? 'Exit Preview' : 'One More Scoop'}</span>
        </button>

        <span
          className="text-sm font-bold tracking-wide truncate"
          style={{
            fontFamily: '"Playfair Display", Georgia, serif',
            color: theme.ink,
          }}
        >
          {invite.coupleTitle}
        </span>

        <div className="inline-flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleToggleFullscreen}
            aria-label={isNativeFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={isNativeFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="hidden lg:inline-flex items-center justify-center w-7 h-7 rounded-full border hover:bg-black/5 transition-colors cursor-pointer"
            style={{
              borderColor: `${theme.accent}88`,
              color: theme.ink,
            }}
          >
            {isNativeFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => void handleShareInvite()}
            className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full border hover:bg-black/5 transition-colors cursor-pointer"
            style={{
              borderColor: `${theme.accent}88`,
              color: theme.ink,
            }}
            title="Share wedding invitation"
            aria-label="Share wedding invitation"
          >
            {inviteShareState !== 'idle' ? (
              <Check className="w-3 h-3 shrink-0" />
            ) : (
              <Share2 className="w-3 h-3 shrink-0" />
            )}
            <span>
              {inviteShareState === 'copied'
                ? 'Copied'
                : inviteShareState === 'shared'
                  ? 'Shared'
                  : 'Share'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setCoverOpened(false)}
            className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full border hover:bg-black/5 transition-colors cursor-pointer"
            style={{
              borderColor: `${theme.accent}88`,
              color: theme.ink,
            }}
            title="Replay royal cover animation"
          >
            <RotateCcw className="w-3 h-3 shrink-0" />
            <span>Cover</span>
          </button>
        </div>
      </header>

      {(isAdminPreview || rulesPending) && (
        <div
          className="relative z-10 px-4 py-2 text-center text-[11px] font-medium border-b"
          style={{
            backgroundColor: isAdminPreview ? '#FBF1D9' : '#FFF7E6',
            borderColor: '#E5C687',
            color: '#5B3D12',
          }}
        >
          {isAdminPreview
            ? 'Live Draft Preview — Rendered instantaneously with zero Firestore errors.'
            : 'Showing cached/published invitation while updated Firestore rules are awaiting publish in Firebase Console.'}
        </div>
      )}

      <main className="relative z-10 pb-24">
        {/* Top Sacred Blessing Header + Hero Banner with Slide-Reactive Ambient Glow Only */}
        <section className="relative px-4 sm:px-6 pt-6 pb-4 overflow-hidden">
          {/* Subtle ambient radial glow strictly behind the top Hero banner */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-[560px] max-w-[125vw] h-[520px] rounded-full blur-3xl opacity-30 transition-[background-color] duration-[1200ms] ease-in-out"
            style={{ backgroundColor: heroAmbientGlow }}
          />

          <div className="relative max-w-lg mx-auto flex flex-col items-center text-center gap-6">
            <SacredSpiritualEmblem
              emblemId={invite.spiritualEmblem ?? 'ganesha'}
              customLine={invite.spiritualBlessingLine}
              color={theme.coverBg}
              secondaryColor={theme.inkMuted}
              variant="page"
            />

            <AdaptiveHeroCarousel
              slides={heroSlides}
              baseTheme={baseTheme}
              activeTheme={theme}
              coupleTitle={invite.coupleTitle}
              hashtag={invite.hashtag}
              familyLine={invite.familyLine}
              coverOpened={coverOpened}
              onAmbientPaletteChange={handleAmbientPaletteChange}
            />

            <div className="space-y-2.5 max-w-md pt-1">
              <p
                className="text-[11px] font-semibold uppercase tracking-[0.26em] transition-colors duration-[1200ms] ease-in-out"
                style={{ color: theme.coverBg }}
              >
                Our Celebration
              </p>
              <h3
                className="text-2xl sm:text-3xl font-bold leading-snug"
                style={{
                  fontFamily: '"Playfair Display", Georgia, serif',
                  textWrap: 'balance',
                }}
              >
                {invite.storyHeadline}
              </h3>
              <p className="text-sm leading-relaxed" style={{ color: theme.inkMuted }}>
                {invite.storyBody}
              </p>
            </div>
          </div>
        </section>

        {/* COMPACT DREAMY CLOUD COUPLE MOMENTS 3D AUTO-CINE CAROUSEL */}
        {gallery.length > 0 && (
          <DreamyCloudMomentsCarousel
            photos={gallery}
            coupleTitle={invite.coupleTitle}
            theme={theme}
            onSelectPhoto={(idx) => {
              setGalleryIndex(idx);
              setLightboxOpen(true);
            }}
          />
        )}

        {/* AUTHENTIC INDIAN WEDDING: IN LOVING MEMORY (Elders' Eternal Blessings) */}
        <InLovingMemoryCard section={invite.inLovingMemory} theme={theme} />

        {/* STEP 2: SPRING-PHYSICS PULL-TASSEL DATE REVEAL + LIVE COUNTDOWN */}
        <PullTasselReveal
          revealed={dateRevealed}
          onReveal={() => setDateRevealed(true)}
          accent={theme.accent}
          accentSoft={theme.accentSoft}
          coverBg={theme.coverBg}
          ink={theme.ink}
          inkMuted={theme.inkMuted}
          surfaceAlt={theme.surfaceAlt}
          weddingDayOfWeek={invite.weddingDayOfWeek}
          weddingDateDisplay={invite.weddingDateDisplay}
          weddingIsoStart={invite.weddingIsoStart}
          muhuratTimeDisplay={invite.muhuratTimeDisplay}
          venueName={invite.venueName}
          calendarUrl={calendarUrl}
        />

        {/* STEP 3: CEREMONIES WITH BESPOKE ANIMATED SVG ICONS & FABRIC SWATCHES */}
        <section className="py-8">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 text-center mb-5 space-y-1.5">
            <p
              className="text-[11px] font-semibold uppercase tracking-[0.26em]"
              style={{ color: theme.coverBg }}
            >
              Ceremony Itinerary
            </p>
            <h3
              className="text-2xl sm:text-3xl font-bold"
              style={{
                fontFamily: '"Playfair Display", Georgia, serif',
                textWrap: 'balance',
              }}
            >
              Functions &amp; Dress Codes
            </h3>
            <p className="text-xs" style={{ color: theme.inkMuted }}>
              Swipe or tap any celebration below to view timings, venue &amp; fabric swatches.
            </p>
          </div>

          {invite.functions.length > 0 && (
            <>
              <div
                className="relative z-20 pointer-events-auto select-none max-w-3xl mx-auto px-4 sm:px-6 mb-5 flex items-center justify-center flex-wrap gap-2"
                role="tablist"
                aria-label="Wedding ceremonies"
              >
                {invite.functions.map((fn, idx) => {
                  const active = idx === activeFnIndex;
                  return (
                    <button
                      key={fn.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleSelectFunction(idx)}
                      className="relative z-20 pointer-events-auto select-none px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all duration-200 cursor-pointer border active:scale-95"
                      style={{
                        backgroundColor: active ? theme.coverBg : 'transparent',
                        color: active ? theme.accentSoft : theme.ink,
                        borderColor: active ? theme.coverBg : `${theme.accent}88`,
                      }}
                    >
                      {fn.name}
                    </button>
                  );
                })}
              </div>

              {/* 3D Perspective Stage with Localized Ceremony Ambient Aura ONLY */}
              <div className="relative overflow-hidden py-3">
                {/* Soft localized radial glow strictly behind the Ceremony carousel */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[92%] max-w-3xl h-[86%] rounded-full blur-3xl transition-all duration-[1200ms] ease-in-out"
                  style={{
                    background: `radial-gradient(ellipse at center, ${activeCeremonyAura} 0%, transparent 72%)`,
                  }}
                />

                {/* Left / Right 3D Navigation Arrows */}
                {invite.functions.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="Previous ceremony"
                      onClick={() =>
                        handleSelectFunction(
                          (activeFnIndex - 1 + invite.functions.length) %
                            invite.functions.length
                        )
                      }
                      className="hidden sm:flex items-center justify-center absolute left-4 lg:left-8 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full border backdrop-blur-md shadow-lg transition hover:scale-105 active:scale-95 cursor-pointer"
                      style={{
                        backgroundColor: 'rgba(255,253,249,0.9)',
                        borderColor: `${theme.accent}AA`,
                        color: theme.coverBg,
                      }}
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next ceremony"
                      onClick={() =>
                        handleSelectFunction((activeFnIndex + 1) % invite.functions.length)
                      }
                      className="hidden sm:flex items-center justify-center absolute right-4 lg:right-8 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full border backdrop-blur-md shadow-lg transition hover:scale-105 active:scale-95 cursor-pointer"
                      style={{
                        backgroundColor: 'rgba(255,253,249,0.9)',
                        borderColor: `${theme.accent}AA`,
                        color: theme.coverBg,
                      }}
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </>
                )}

                <div
                  ref={fnScrollRef}
                  onScroll={handleFnScroll}
                  className="relative z-10 flex gap-3 sm:gap-5 overflow-x-auto snap-x snap-mandatory px-[8vw] sm:px-[16%] pb-7 pt-3 max-w-5xl mx-auto"
                  style={{ scrollbarWidth: 'none', perspective: '1400px', transformStyle: 'preserve-3d' }}
                >
                  {invite.functions.map((fn, idx) => {
                    const delta = idx - activeFnIndex;
                    const isActiveCard = delta === 0;
                    const clampedRot = prefersReduced ? 0 : delta < 0 ? 22 : delta > 0 ? -22 : 0;
                    const absDelta = Math.abs(delta);
                    const cardScale = prefersReduced ? 1 : isActiveCard ? 1 : absDelta === 1 ? 0.88 : 0.82;
                    const cardTranslateZ = prefersReduced ? 0 : isActiveCard ? 0 : absDelta === 1 ? -28 : -48;
                    const cardOpacity = isActiveCard ? 1 : absDelta === 1 ? 0.75 : 0.55;
                    const ceremonyAccentDot = getCeremonyAccentBar(fn.name);
                    return (
                    <article
                      key={fn.id}
                      onClick={() => handleSelectFunction(idx)}
                      className={`relative snap-center shrink-0 w-[82vw] max-w-[346px] rounded-[26px] overflow-hidden border bg-[#FFFDF9] flex flex-col cursor-pointer transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        isActiveCard ? 'z-20' : 'z-10'
                      }`}
                      style={{
                        borderColor: isActiveCard ? theme.accent : `${theme.accent}66`,
                        boxShadow: isActiveCard
                          ? `0 28px 60px -22px ${theme.coverBg}80, 0 0 0 1px ${theme.accent}CC`
                          : '0 14px 32px -22px rgba(36,18,12,0.28)',
                        transform: `perspective(1400px) translateZ(${cardTranslateZ}px) rotateY(${clampedRot}deg) scale(${cardScale})`,
                        opacity: cardOpacity,
                        transformOrigin: delta < 0 ? 'right center' : delta > 0 ? 'left center' : 'center center',
                      }}
                    >
                      {/* Decorative Royal Header Ribbon / Arch Motif */}
                      <div
                        aria-hidden="true"
                        className="relative z-20 h-6 flex items-center justify-center shrink-0 border-b"
                        style={{
                          background: `linear-gradient(180deg, ${theme.coverBg} 0%, ${theme.coverBgDeep} 100%)`,
                          borderColor: `${theme.accent}66`,
                        }}
                      >
                        <span
                          className="h-px w-8 opacity-65"
                          style={{ backgroundColor: theme.accent }}
                        />
                        <span
                          className="mx-2 w-2 h-2 rounded-full border"
                          style={{
                            backgroundColor: ceremonyAccentDot,
                            borderColor: '#FFF4D2',
                            boxShadow: `0 0 8px ${ceremonyAccentDot}`,
                          }}
                        />
                        <span
                          className="h-px w-8 opacity-65"
                          style={{ backgroundColor: theme.accent }}
                        />
                      </div>

                      {fn.imageUrl && (
                        <div className="relative aspect-[16/10] w-full overflow-hidden">
                          <InvitePhoto
                            src={fn.imageUrl}
                            alt={fn.name}
                            accent={theme.accent}
                            bg={theme.coverBg}
                            className="w-full h-full object-cover"
                          />
                          {/* Soft top arch framing accent */}
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-4 top-2 h-4 rounded-t-full border-t border-x border-[#F3DFB4]/55"
                          />
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/62 via-transparent to-transparent"
                          />
                        <div className="absolute bottom-3 left-4 right-4 text-[#FFF9F0]">
                          <h4
                            className="text-2xl font-bold leading-none"
                            style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
                          >
                            {fn.name}
                          </h4>
                          {fn.tagline && (
                            <p className="text-[11px] italic opacity-90 mt-1" style={{ fontFamily: '"Playfair Display", Georgia, serif' }}>
                              {fn.tagline}
                            </p>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                      {/* Header with Bespoke Animated Ceremonial SVG Icon */}
                      <div className="flex items-start gap-3">
                        <div
                          className="p-1.5 rounded-2xl border shrink-0"
                          style={{
                            backgroundColor: theme.surfaceAlt,
                            borderColor: `${theme.accent}55`,
                          }}
                        >
                          <CeremonyMotifIcon
                            ceremonyName={fn.name}
                            accent={theme.accent}
                            primary={theme.coverBg}
                          />
                        </div>
                        <div className="space-y-1 min-w-0">
                          {!fn.imageUrl && (
                            <h4
                              className="text-xl font-bold leading-tight"
                              style={{
                                fontFamily: '"Playfair Display", Georgia, serif',
                                color: theme.ink,
                              }}
                            >
                              {fn.name}
                            </h4>
                          )}
                          <p className="font-semibold text-sm" style={{ color: theme.ink }}>
                            {fn.dateLabel}
                          </p>
                          <p className="inline-flex items-center gap-1.5 text-xs" style={{ color: theme.inkMuted }}>
                            <Clock className="w-3.5 h-3.5 shrink-0" style={{ color: theme.accent }} />
                            <span>{fn.timeLabel}</span>
                          </p>
                          <p className="flex items-start gap-1.5 text-xs" style={{ color: theme.inkMuted }}>
                            <MapPin
                              className="w-3.5 h-3.5 shrink-0 mt-0.5"
                              style={{ color: theme.accent }}
                            />
                            <span>{fn.venueHall}</span>
                          </p>
                        </div>
                      </div>

                      {/* Dress Code & Interactive Fabric Color Swatches */}
                      <div
                        className="pt-3.5 border-t space-y-2.5"
                        style={{ borderColor: `${theme.accent}44` }}
                      >
                        <div>
                          <p
                            className="text-[10px] font-semibold uppercase tracking-[0.24em]"
                            style={{ color: theme.inkMuted }}
                          >
                            Dress Code Palette
                          </p>
                          <p className="text-xs font-semibold mt-0.5" style={{ color: theme.ink }}>
                            {fn.dressCode}
                          </p>
                        </div>
                        {fn.dressSwatches.length > 0 && (
                          <div className="flex flex-wrap items-center gap-3 pt-0.5">
                            {fn.dressSwatches.map((sw, sIdx) => (
                              <FabricSwatchCircle
                                key={`${fn.id}-sw-${sIdx}`}
                                swatch={sw}
                                accent={theme.accent}
                                inkMuted={theme.inkMuted}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                  );
                  })}
                </div>
              </div>
            </>
          )}
        </section>

        {/* STEP 4A: EDITORIAL POLAROID / MAGAZINE PRE-WEDDING GALLERY */}
        {gallery.length > 0 && (
          <section className="px-4 sm:px-6 py-8">
            <div className="max-w-lg mx-auto space-y-5">
              <div className="text-center space-y-1">
                <p
                  className="text-[11px] font-semibold uppercase tracking-[0.26em]"
                  style={{ color: theme.coverBg }}
                >
                  Captured Moments
                </p>
                <h3
                  className="text-2xl sm:text-3xl font-bold"
                  style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
                >
                  Editorial Keepsake Gallery
                </h3>
                <p className="text-xs" style={{ color: theme.inkMuted }}>
                  Tap any frame to inspect full-screen.
                </p>
              </div>

              <div className="relative">
                <EditorialGalleryFrame
                  photo={currentGalleryPhoto}
                  altFallback={invite.coupleTitle}
                  accent={theme.accent}
                  bg={theme.coverBg}
                  onOpenLightbox={() => setLightboxOpen(true)}
                />

                {gallery.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setGalleryIndex((i) => (i - 1 + gallery.length) % gallery.length)
                      }
                      aria-label="Previous photo"
                      className="absolute left-5 top-[42%] -translate-y-1/2 w-9 h-9 rounded-full bg-black/50 text-white flex items-center justify-center backdrop-blur-xs hover:bg-black/75 cursor-pointer z-10"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setGalleryIndex((i) => (i + 1) % gallery.length)}
                      aria-label="Next photo"
                      className="absolute right-5 top-[42%] -translate-y-1/2 w-9 h-9 rounded-full bg-black/50 text-white flex items-center justify-center backdrop-blur-xs hover:bg-black/75 cursor-pointer z-10"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </>
                )}
              </div>

              {gallery.length > 1 && (
                <div className="flex items-center justify-center gap-2">
                  {gallery.map((photo, idx) => (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => setGalleryIndex(idx)}
                      aria-label={`View photo ${idx + 1}`}
                      className="h-2 rounded-full transition-all cursor-pointer"
                      style={{
                        width: idx === galleryIndex ? '26px' : '8px',
                        backgroundColor: idx === galleryIndex ? theme.coverBg : `${theme.accent}88`,
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* FAMILY WELCOME & LITTLE HEARTS INVITE */}
        <FamilyWelcomeCard section={invite.familyWelcome} theme={theme} />
        <BalManuharCard section={invite.balManuhar} theme={theme} />

        {/* STEP 4B: LARGE ANIMATED INTERACTIVE VENUE MAP CARD */}
        <AnimatedVenueMapCard
          venueName={invite.venueName}
          venueAddress={invite.venueAddress}
          googleMapsUrl={invite.googleMapsUrl}
          contactLine={invite.contactLine}
          theme={theme}
        />

        {/* STEP 4C: QUICK GUEST RSVP / BLESSINGS CARD */}
        <section className="px-4 sm:px-6 py-8">
          <div
            className="max-w-lg mx-auto rounded-[28px] p-6 sm:p-8 bg-[#FFFDF9] border shadow-[0_20px_50px_-28px_rgba(36,18,12,0.34)]"
            style={{ borderColor: `${theme.accent}88` }}
          >
            <div className="text-center space-y-1.5 mb-5">
              <p
                className="text-[10px] font-semibold uppercase tracking-[0.28em]"
                style={{ color: theme.coverBg }}
              >
                Bless Us With Your Presence
              </p>
              <h3
                className="text-2xl sm:text-3xl font-bold"
                style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
              >
                Blessings &amp; RSVP
              </h3>
              {invite.rsvpDeadlineLabel && (
                <p className="text-xs italic" style={{ color: theme.inkMuted, fontFamily: '"Playfair Display", Georgia, serif' }}>
                  {invite.rsvpDeadlineLabel}
                </p>
              )}
            </div>

            {rsvpConfirmation ? (
              <div
                className="rounded-2xl p-6 text-center space-y-3 border"
                style={{
                  backgroundColor: theme.surfaceAlt,
                  borderColor: `${theme.accent}77`,
                }}
              >
                <div
                  className="w-11 h-11 rounded-full mx-auto flex items-center justify-center"
                  style={{ backgroundColor: theme.coverBg, color: theme.accentSoft }}
                >
                  <Check className="w-5 h-5" />
                </div>
                <h4
                  className="text-xl font-bold"
                  style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
                >
                  Thank You, {rsvpConfirmation.rsvp.guestName}
                </h4>
                <p className="text-xs leading-relaxed" style={{ color: theme.inkMuted }}>
                  {rsvpConfirmation.rsvp.attending === 'yes'
                    ? `We are delighted to host ${rsvpConfirmation.rsvp.guestCount} guest(s) (${rsvpConfirmation.rsvp.dietaryPref}).`
                    : rsvpConfirmation.rsvp.attending === 'maybe'
                    ? 'Thank you for letting us know — we hope to celebrate with you!'
                    : 'We will miss you and deeply treasure your warm blessings.'}
                </p>
                {!rsvpConfirmation.savedToCloud && (
                  <p className="text-[11px] opacity-75">
                    Saved locally on this device while cloud sync finishes.
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => setRsvpConfirmation(null)}
                  className="text-xs font-semibold underline cursor-pointer"
                  style={{ color: theme.coverBg }}
                >
                  Submit another response
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitRsvp} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold" style={{ color: theme.ink }}>
                      Full Name *
                    </span>
                    <input
                      type="text"
                      required
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="e.g. Rohan & Priya Verma"
                      className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-white focus:outline-none focus:ring-2"
                      style={{ borderColor: `${theme.accent}77` }}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold" style={{ color: theme.ink }}>
                      WhatsApp / Phone
                    </span>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98xxx xxxxx"
                      className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-white focus:outline-none focus:ring-2"
                      style={{ borderColor: `${theme.accent}77` }}
                    />
                  </label>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold block" style={{ color: theme.ink }}>
                    Will you be attending?
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'yes', label: 'Joyfully Yes' },
                        { id: 'maybe', label: 'Maybe' },
                        { id: 'no', label: 'Sending Love' },
                      ] as Array<{ id: RsvpAttendanceStatus; label: string }>
                    ).map((opt) => {
                      const active = attending === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setAttending(opt.id)}
                          className="whitespace-nowrap text-[11px] sm:text-sm px-2 sm:px-3 py-3 rounded-xl border font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                          style={{
                            backgroundColor: active ? theme.coverBg : '#FFFFFF',
                            color: active ? theme.accentSoft : theme.ink,
                            borderColor: active ? theme.coverBg : `${theme.accent}66`,
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-[96px_1fr] sm:grid-cols-[118px_1fr] gap-3">
                  <label className="block space-y-1 min-w-0">
                    <span
                      className="text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                      style={{ color: theme.ink }}
                    >
                      <Users className="w-3 h-3 shrink-0" /> Guests
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={guestCount}
                      onChange={(e) =>
                        setGuestCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))
                      }
                      className="w-full px-3 py-2.5 rounded-xl border text-sm bg-white tabular-nums focus:outline-none focus:ring-2"
                      style={{ borderColor: `${theme.accent}77` }}
                    />
                  </label>
                  <label className="block space-y-1 min-w-0">
                    <span
                      className="text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                      style={{ color: theme.ink }}
                    >
                      <Utensils className="w-3 h-3 shrink-0" /> Dietary Pref
                    </span>
                    <div className="relative">
                      <select
                        value={dietaryPref}
                        onChange={(e) => setDietaryPref(e.target.value)}
                        className="w-full min-w-0 appearance-none pl-3 pr-8 py-2.5 rounded-xl border text-sm bg-white truncate focus:outline-none focus:ring-2 cursor-pointer"
                        style={{ borderColor: `${theme.accent}77` }}
                      >
                        <option value="100% Pure Veg">100% Pure Veg</option>
                        <option value="Jain (No Onion/Garlic)">Jain (No Onion/Garlic)</option>
                        <option value="Eggless Desserts Only">Eggless Desserts Only</option>
                        <option value="Vegan / Gluten-Free">Vegan / Gluten-Free</option>
                      </select>
                      <ChevronDown
                        aria-hidden="true"
                        className="pointer-events-none w-4 h-4 absolute right-2.5 top-1/2 -translate-y-1/2 opacity-70"
                        style={{ color: theme.ink }}
                      />
                    </div>
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold" style={{ color: theme.ink }}>
                    Blessings / Note for the Couple (Optional)
                  </span>
                  <textarea
                    rows={2}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Wishing you both a lifetime of joy..."
                    className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-white focus:outline-none focus:ring-2 resize-none"
                    style={{ borderColor: `${theme.accent}77` }}
                  />
                </label>

                {rsvpError && (
                  <p className="text-xs font-medium text-rose-700">{rsvpError}</p>
                )}

                <div className="pt-1 pb-24 sm:pb-8">
                  <button
                    type="submit"
                    disabled={rsvpSubmitting}
                    className="w-full py-3.5 rounded-full text-xs font-bold uppercase tracking-[0.18em] transition-transform active:scale-[0.99] disabled:opacity-60 cursor-pointer shadow-md"
                    style={{
                      backgroundColor: theme.coverBg,
                      color: theme.accentSoft,
                    }}
                  >
                    {rsvpSubmitting ? 'Confirming RSVP…' : 'Confirm RSVP & Send Blessings'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>
      </main>

      {/* Subtle Branded Footer */}
      {/* Antiqued Brass Metal Filigree Artwork Crest directly above footer divider */}
      <div className="relative z-10 px-4 sm:px-6 text-center">
        <BrassFiligreeCrest />
      </div>

      <footer
        className="relative z-10 px-6 pt-5 text-center border-t pb-24"
        style={{
          borderColor: `${theme.accent}66`,
          paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 96px)',
        }}
      >
        <p className="text-xs" style={{ color: theme.inkMuted }}>
          Crafted with Love by{' '}
          <button
            type="button"
            onClick={() => (onBackToSite ? onBackToSite() : (window.location.hash = '#/'))}
            className="font-semibold underline underline-offset-4 cursor-pointer hover:opacity-80"
            style={{ color: theme.ink }}
          >
            One More Scoop
          </button>{' '}
          — Luxury Weddings &amp; Celebrations
        </p>
      </footer>

      {/* =========================================================
          FLOATING ANIMATED RED "ONE MORE SCOOP" EMBLEM -> FEAST MENU
          ========================================================= */}
      {coverOpened && (
        <div
          className="fixed right-5 z-[60] flex items-center gap-2.5"
          style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
        >
          <AnimatePresence>
            {menuTooltipOpen && (
              <motion.span
                initial={{ opacity: 0, x: 8, scale: 0.95 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 8, scale: 0.95 }}
                transition={{ duration: 0.18 }}
                className="px-3.5 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap shadow-lg border"
                style={{
                  backgroundColor: '#7F1D1D',
                  color: '#FFF6DC',
                  borderColor: '#DFB973',
                }}
              >
                View Feast Menu
              </motion.span>
            )}
          </AnimatePresence>

          <button
            type="button"
            onClick={() => setFeastMenuOpen(true)}
            onMouseEnter={() => setMenuTooltipOpen(true)}
            onMouseLeave={() => setMenuTooltipOpen(false)}
            onFocus={() => setMenuTooltipOpen(true)}
            onBlur={() => setMenuTooltipOpen(false)}
                aria-label="View Royal Wedding Feast Menu by One More Scoop"
                className="relative w-14 h-14 rounded-full flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 transition-transform active:scale-90 hover:scale-105"
                style={{
                  boxShadow:
                    '0 10px 30px -4px rgba(153,27,27,0.68), 0 0 24px rgba(223,185,115,0.58)',
                }}
              >
                {/* Continuous slow-rotating champagne-gold dashed filigree ring */}
                <motion.svg
                  viewBox="0 0 64 64"
                  aria-hidden="true"
                  animate={prefersReduced ? undefined : { rotate: 360 }}
                  transition={
                    prefersReduced
                      ? undefined
                      : { duration: 14, repeat: Infinity, ease: 'linear' }
                  }
                  className="pointer-events-none absolute -inset-[5px] w-[66px] h-[66px]"
                >
                  <circle
                    cx="32"
                    cy="32"
                    r="29.5"
                    fill="none"
                    stroke="#DFB973"
                    strokeWidth="1.25"
                    strokeDasharray="3.5 3.2"
                    strokeLinecap="round"
                  />
                  <circle
                    cx="32"
                    cy="2.5"
                    r="1.75"
                    fill="#FFF4D2"
                  />
                  <circle
                    cx="32"
                    cy="61.5"
                    r="1.75"
                    fill="#FFF4D2"
                  />
                </motion.svg>

                {/* Thin luminous gold inner bevel ring */}
                <span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full"
                  style={{
                    background:
                      'conic-gradient(from 0deg, #DFB973, #FFF4D2, #A87B2C, #F3DFB4, #DFB973)',
                  }}
                />

                {/* Ambient subtle warm pulse glow halo */}
                {!prefersReduced && (
                  <motion.span
                    aria-hidden="true"
                    animate={{ scale: [1, 1.28, 1], opacity: [0.55, 0, 0.55] }}
                    transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
                    className="pointer-events-none absolute inset-0 rounded-full"
                    style={{ border: '1.5px solid #DFB973' }}
                  />
                )}

                {/* Full-bleed circular red One More Scoop brand logo */}
                <span
                  className="relative z-10 w-[50px] h-[50px] rounded-full flex items-center justify-center overflow-hidden"
                  style={{ backgroundColor: '#B50B12' }}
                >
                  {activeBrandLogoUrl ? (
                    <img
                      src={activeBrandLogoUrl}
                      alt="One More Scoop — View Feast Menu"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover rounded-full"
                      onError={() => setBrandLogoIdx((prev) => prev + 1)}
                    />
                  ) : (
                    <span
                      className="flex items-center justify-center text-[11px] font-bold tracking-wider text-[#FFF6DC]"
                      style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
                    >
                      OMS
                    </span>
                  )}
                </span>
              </button>
            </div>
          )}

          {/* Luxury Royal Wedding Feast & Hospitality Menu Drawer */}
          <FeastMenuDrawer
            open={feastMenuOpen}
            onClose={() => setFeastMenuOpen(false)}
            coupleTitle={invite.coupleTitle}
            inviteSlug={invite.slug}
            categories={invite.feastMenu}
            theme={theme}
            brandLogoUrls={brandLogoCandidates}
          />

      {/* =========================================================
          FULL-SCREEN EDITORIAL PHOTO LIGHTBOX
          ========================================================= */}
      <AnimatePresence>
        {lightboxOpen && currentGalleryPhoto && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setLightboxOpen(false)}
            className="fixed inset-0 z-[100] bg-black/92 backdrop-blur-md flex flex-col items-center justify-center p-4 sm:p-8"
            role="dialog"
            aria-modal="true"
            aria-label="Full-screen wedding gallery photo"
          >
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="Close lightbox"
              className="fixed top-5 right-5 z-10 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <motion.div
              key={currentGalleryPhoto.id}
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              transition={{ duration: 0.25 }}
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-4xl max-h-[82dvh] w-full flex flex-col items-center gap-4"
            >
              <InvitePhoto
                src={currentGalleryPhoto.url}
                alt={currentGalleryPhoto.caption || invite.coupleTitle}
                accent={theme.accent}
                bg={theme.coverBg}
                className="max-h-[72dvh] w-auto max-w-full rounded-xl object-contain border border-[#DFBA77]/50 shadow-2xl"
              />
              {currentGalleryPhoto.caption && (
                <p
                  className="text-sm sm:text-base italic text-[#F6E6CA] text-center"
                  style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
                >
                  {currentGalleryPhoto.caption}
                </p>
              )}
            </motion.div>

            {gallery.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setGalleryIndex((i) => (i - 1 + gallery.length) % gallery.length);
                  }}
                  aria-label="Previous photo"
                  className="fixed left-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25 cursor-pointer"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setGalleryIndex((i) => (i + 1) % gallery.length);
                  }}
                  aria-label="Next photo"
                  className="fixed right-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25 cursor-pointer"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      </div>
    </div>
  );
};
