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
  Download,
  FileDown,
  Heart,
  Loader2,
  MapPin,
  Maximize2,
  RotateCcw,
  Sparkles,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import {
  CeremonyMotifIcon,
  GoldFoilMonogramCrest,
  GoldSparkleBurst,
  MandalaCornerFiligree,
  VelvetAtmosphere,
  WeddingCountdownClock,
} from '../components/invites/InviteLuxuryElements';
import { AdaptiveHeroCarousel } from '../components/invites/AdaptiveHeroCarousel';
import {
  BalManuharCard,
  FamilyWelcomeCard,
  InLovingMemoryCard,
} from '../components/invites/IndianWeddingSections';
import {
  applyInviteAmbientCssVars,
  resetInviteAmbientCssVars,
} from '../utils/ambientPalette';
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
import {
  buildGoogleCalendarUrl,
  downloadIcsFile,
} from '../utils/calendarExport';
import { generateMobileKeepsakePdf } from '../utils/weddingKeepsakePdf';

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
  onDownloadIcs: () => void;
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
  onDownloadIcs,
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

            {/* Working Save to Calendar controls */}
            <div className="flex flex-wrap items-center justify-center gap-2.5 mt-4">
              <a
                href={calendarUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-transform active:scale-95 hover:opacity-95"
                style={{
                  backgroundColor: coverBg,
                  color: accentSoft,
                }}
              >
                <CalendarPlus className="w-3.5 h-3.5 shrink-0" />
                <span>Save to Calendar</span>
              </a>
              <button
                type="button"
                onClick={onDownloadIcs}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold border transition-transform active:scale-95 hover:bg-black/5 cursor-pointer"
                style={{
                  borderColor: `${accent}AA`,
                  color: ink,
                }}
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>.ICS</span>
              </button>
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

export const WeddingInviteScreen: React.FC<WeddingInviteScreenProps> = ({
  slug,
  initialInvite,
  isAdminPreview = false,
  onClosePreview,
  onBackToSite,
}) => {
  const prefersReduced = useReducedMotion();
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

  // Floating Keepsake PDF state
  const [pdfGenerating, setPdfGenerating] = useState(false);
  const [pdfTooltipOpen, setPdfTooltipOpen] = useState(false);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);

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

  // Active ambient morphing theme driven by the Hero Carousel
  const [ambientTheme, setAmbientTheme] = useState<WeddingInviteThemePreset | null>(null);
  const theme = ambientTheme || baseTheme;

  // Reset ambient override when invite base theme changes
  useEffect(() => {
    setAmbientTheme(null);
  }, [baseTheme.id, invite?.slug]);

  // Apply root CSS variables whenever active morph theme changes
  useEffect(() => {
    if (!invite) return;
    applyInviteAmbientCssVars(theme);
  }, [invite, theme]);

  // Cleanly remove all invite CSS variables when navigating away from #/invite/:slug
  useEffect(() => {
    return () => {
      resetInviteAmbientCssVars();
    };
  }, []);

  const handleAmbientPaletteChange = useCallback(
    (palette: WeddingInviteThemePreset) => {
      setAmbientTheme((prev) => {
        if (
          prev &&
          prev.coverBg === palette.coverBg &&
          prev.surface === palette.surface &&
          prev.accent === palette.accent
        ) {
          return prev;
        }
        return palette;
      });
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

  const handleDownloadKeepsakePdf = async () => {
    if (!invite || pdfGenerating) return;
    setPdfGenerating(true);
    setPdfNotice(null);
    try {
      await generateMobileKeepsakePdf(invite);
      setPdfNotice('9:16 Keepsake PDF downloaded!');
      window.setTimeout(() => setPdfNotice(null), 2800);
    } catch {
      setPdfNotice('Could not generate PDF right now. Please try again.');
      window.setTimeout(() => setPdfNotice(null), 3200);
    } finally {
      setPdfGenerating(false);
    }
  };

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
        className="min-h-[100dvh] w-full flex flex-col items-center justify-center gap-4 px-6"
        style={{ backgroundColor: '#2B0912', color: '#F3DFB4' }}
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
      <div className="min-h-[100dvh] w-full flex flex-col items-center justify-center gap-5 px-6 bg-[#FBF5EC] text-[#24120C] text-center">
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

  return (
    <div
      className="relative min-h-[100dvh] w-full overflow-x-hidden transition-[background-color,color] duration-[1200ms] ease-in-out"
      style={{
        backgroundColor: `var(--oms-invite-surface, ${theme.surface})`,
        color: `var(--oms-invite-ink, ${theme.ink})`,
        fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
      }}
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

          {/* Top royal kicker */}
          <div className="relative z-10 flex flex-col items-center gap-1.5">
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
          onClick={() => {
            if (isAdminPreview && onClosePreview) {
              onClosePreview();
            } else if (onBackToSite) {
              onBackToSite();
            } else {
              window.location.hash = '#/';
            }
          }}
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

      <main className="relative z-10 pb-20">
        {/* Hero Ambient Media Carousel (Images with Ken Burns + MP4/YouTube Video) & Couple Story */}
        <section className="px-4 sm:px-6 pt-7 pb-4">
          <div className="max-w-lg mx-auto flex flex-col items-center text-center gap-6">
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
          onDownloadIcs={() => downloadIcsFile(calendarEvent, invite.slug)}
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

              <div
                ref={fnScrollRef}
                onScroll={handleFnScroll}
                className="relative z-10 flex gap-4 overflow-x-auto snap-x snap-mandatory px-4 sm:px-8 pb-5 max-w-4xl mx-auto"
                style={{ scrollbarWidth: 'none' }}
              >
                {invite.functions.map((fn, idx) => {
                  const isActiveCard = idx === activeFnIndex;
                  return (
                  <article
                    key={fn.id}
                    onClick={() => handleSelectFunction(idx)}
                    className={`snap-center shrink-0 w-[86vw] max-w-[346px] rounded-[26px] overflow-hidden border bg-[#FFFDF9] shadow-[0_18px_42px_-24px_rgba(36,18,12,0.34)] flex flex-col cursor-pointer transition-[border-color,box-shadow] duration-300 ${
                      isActiveCard ? 'ring-1' : ''
                    }`}
                    style={{
                      borderColor: isActiveCard ? theme.coverBg : `${theme.accent}77`,
                      boxShadow: isActiveCard
                        ? `0 22px 48px -24px ${theme.coverBg}66`
                        : undefined,
                    }}
                  >
                    {fn.imageUrl && (
                      <div className="relative aspect-[16/10] w-full overflow-hidden">
                        <InvitePhoto
                          src={fn.imageUrl}
                          alt={fn.name}
                          accent={theme.accent}
                          bg={theme.coverBg}
                          className="w-full h-full object-cover"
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

        {/* STEP 4B: LUXURY GOLD-BORDERED VENUE & GOOGLE MAPS CARD */}
        <section className="px-4 sm:px-6 py-6">
          <div
            className="max-w-lg mx-auto rounded-[28px] p-7 sm:p-8 text-center space-y-4 border shadow-[0_24px_60px_-28px_rgba(43,9,18,0.55)] relative overflow-hidden"
            style={{
              background: `radial-gradient(circle at 50% 0%, ${theme.coverBg} 0%, ${theme.coverBgDeep} 100%)`,
              color: '#FFF9F0',
              borderColor: `${theme.accent}99`,
            }}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-2.5 rounded-[20px] border"
              style={{ borderColor: `${theme.accent}3D` }}
            />
            <div
              className="relative w-12 h-12 rounded-full mx-auto flex items-center justify-center border"
              style={{
                borderColor: `${theme.accent}99`,
                color: theme.accentSoft,
              }}
            >
              <MapPin className="w-5 h-5" />
            </div>
            <div className="relative space-y-1.5">
              <p
                className="text-[10px] font-semibold uppercase tracking-[0.28em]"
                style={{ color: theme.accentSoft }}
              >
                The Wedding Venue
              </p>
              <h3
                className="text-2xl sm:text-3xl font-bold leading-snug"
                style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
              >
                {invite.venueName}
              </h3>
              <p className="text-xs opacity-85 max-w-sm mx-auto leading-relaxed">
                {invite.venueAddress}
              </p>
            </div>
            {invite.googleMapsUrl && (
              <a
                href={invite.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="relative inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full text-xs font-bold uppercase tracking-[0.14em] transition-transform active:scale-95 hover:opacity-95"
                style={{
                  background: `linear-gradient(135deg, #FFF0C8 0%, ${theme.accent} 100%)`,
                  color: theme.coverBgDeep,
                }}
              >
                <MapPin className="w-4 h-4 shrink-0" />
                <span>Open Venue in Google Maps</span>
              </a>
            )}
            {invite.contactLine && (
              <p className="relative text-[11px] opacity-80 pt-1">{invite.contactLine}</p>
            )}
          </div>
        </section>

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
                          className="py-2.5 px-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer"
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

                <div className="grid grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span
                      className="text-[11px] font-semibold inline-flex items-center gap-1"
                      style={{ color: theme.ink }}
                    >
                      <Users className="w-3 h-3" /> Guests Count
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={guestCount}
                      onChange={(e) =>
                        setGuestCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-white tabular-nums focus:outline-none focus:ring-2"
                      style={{ borderColor: `${theme.accent}77` }}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span
                      className="text-[11px] font-semibold inline-flex items-center gap-1"
                      style={{ color: theme.ink }}
                    >
                      <Utensils className="w-3 h-3" /> Dietary Pref
                    </span>
                    <select
                      value={dietaryPref}
                      onChange={(e) => setDietaryPref(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border text-sm bg-white focus:outline-none focus:ring-2"
                      style={{ borderColor: `${theme.accent}77` }}
                    >
                      <option value="100% Pure Veg">100% Pure Veg</option>
                      <option value="Jain (No Onion/Garlic)">Jain (No Onion/Garlic)</option>
                      <option value="Eggless Desserts Only">Eggless Desserts Only</option>
                      <option value="Vegan / Gluten-Free">Vegan / Gluten-Free</option>
                    </select>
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
                    className="w-full px-3.5 py-2 rounded-xl border text-sm bg-white focus:outline-none focus:ring-2 resize-none"
                    style={{ borderColor: `${theme.accent}77` }}
                  />
                </label>

                {rsvpError && (
                  <p className="text-xs font-medium text-rose-700">{rsvpError}</p>
                )}

                <button
                  type="submit"
                  disabled={rsvpSubmitting}
                  className="w-full py-3 rounded-full text-xs font-bold uppercase tracking-[0.18em] transition-transform active:scale-[0.99] disabled:opacity-60 cursor-pointer"
                  style={{
                    backgroundColor: theme.coverBg,
                    color: theme.accentSoft,
                  }}
                >
                  {rsvpSubmitting ? 'Confirming RSVP…' : 'Confirm RSVP'}
                </button>
              </form>
            )}
          </div>
        </section>
      </main>

      {/* Subtle Branded Footer */}
      <footer
        className="relative z-10 px-6 pt-6 text-center border-t"
        style={{
          borderColor: `${theme.accent}44`,
          paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 72px)',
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
          FLOATING ANIMATED CIRCULAR BUTTON -> 9:16 KEEPSAKE PDF
          ========================================================= */}
      {coverOpened && (
        <div
          className="fixed right-5 z-40 flex items-center gap-2.5"
          style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
        >
          <AnimatePresence>
            {(pdfTooltipOpen || pdfNotice) && (
              <motion.span
                initial={{ opacity: 0, x: 8, scale: 0.95 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 8, scale: 0.95 }}
                transition={{ duration: 0.18 }}
                className="px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap shadow-lg border"
                style={{
                  backgroundColor: theme.coverBgDeep,
                  color: theme.accentSoft,
                  borderColor: `${theme.accent}88`,
                }}
              >
                {pdfNotice || (pdfGenerating ? 'Crafting 9:16 PDF…' : 'Save Keepsake PDF')}
              </motion.span>
            )}
          </AnimatePresence>

          <button
            type="button"
            onClick={handleDownloadKeepsakePdf}
            onMouseEnter={() => setPdfTooltipOpen(true)}
            onMouseLeave={() => setPdfTooltipOpen(false)}
            onFocus={() => setPdfTooltipOpen(true)}
            onBlur={() => setPdfTooltipOpen(false)}
            disabled={pdfGenerating}
            aria-label="Save Keepsake PDF (9:16 Mobile Vertical)"
            className="relative w-12 h-12 rounded-full flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 transition-transform active:scale-90 hover:scale-105 disabled:opacity-75"
            style={{
              boxShadow: `0 8px 26px -4px ${theme.coverBg}AA, 0 0 18px ${theme.accent}66`,
            }}
          >
            {/* Continuous rotating metallic gold ring */}
            <motion.span
              aria-hidden="true"
              animate={prefersReduced ? undefined : { rotate: 360 }}
              transition={
                prefersReduced
                  ? undefined
                  : { duration: 7, repeat: Infinity, ease: 'linear' }
              }
              className="absolute inset-0 rounded-full"
              style={{
                background: `conic-gradient(from 0deg, ${theme.accent}, #FFF4D2, #9A6D22, ${theme.accentSoft}, ${theme.accent})`,
              }}
            />
            {/* Ambient pulse halo */}
            {!prefersReduced && (
              <motion.span
                aria-hidden="true"
                animate={{ scale: [1, 1.24, 1], opacity: [0.45, 0, 0.45] }}
                transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
                className="pointer-events-none absolute inset-0 rounded-full"
                style={{ border: `1.5px solid ${theme.accent}` }}
              />
            )}
            {/* Inner velvet jewel circle */}
            <span
              className="relative z-10 w-[42px] h-[42px] rounded-full flex items-center justify-center"
              style={{
                background: `radial-gradient(circle at 35% 30%, ${theme.coverBg}, ${theme.coverBgDeep})`,
                color: theme.accentSoft,
              }}
            >
              {pdfGenerating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileDown className="w-[18px] h-[18px]" />
              )}
            </span>
          </button>
        </div>
      )}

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
  );
};
