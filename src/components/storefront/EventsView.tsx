import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Pause,
  Play,
  Users,
  X,
} from 'lucide-react';
import { OrganizedEvent, StoreSettings } from '../../types/oms';
import { BulkPrefillState, StorefrontRoute } from '../../types/storefront';
import { resolveSlotLogoInfo } from '../../utils/logoResolver';
import { AdvertisementVideoSection } from './AdvertisementVideoSection';

interface EventsViewProps {
  events: OrganizedEvent[];
  settings: StoreSettings;
  onBookSetup: (prefill: BulkPrefillState) => void;
  onNavigate?: (route: StorefrontRoute) => void;
}

function mapEventTagToType(tag: string): string {
  const lower = tag.toLowerCase();
  if (lower.includes('wedding')) return 'Wedding / Reception';
  if (lower.includes('corporate')) return 'Corporate & Office';
  if (lower.includes('anniversary')) return 'Anniversary Celebration';
  if (lower.includes('carnival') || lower.includes('school')) return 'School / Carnival Fest';
  return 'Birthday Party';
}

export function EventsView({ events, settings, onBookSetup, onNavigate }: EventsViewProps) {
  const publishedEvents = events.filter((e) => e.published);
  const [reelIdx, setReelIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const stripRef = useRef<HTMLDivElement | null>(null);
  const thumbRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const resolvedEventsLogo = resolveSlotLogoInfo(settings.theme, 'eventsPage');
  const logoSrc = resolvedEventsLogo.src;

  const safeReelIdx = publishedEvents.length > 0 ? reelIdx % publishedEvents.length : 0;
  const activeEvent = publishedEvents[safeReelIdx];

  const advanceReel = useCallback(() => {
    if (publishedEvents.length <= 1) return;
    setReelIdx((prev) => (prev + 1) % publishedEvents.length);
  }, [publishedEvents.length]);

  const prevReel = useCallback(() => {
    if (publishedEvents.length <= 1) return;
    setReelIdx((prev) => (prev - 1 + publishedEvents.length) % publishedEvents.length);
  }, [publishedEvents.length]);

  // Smooth auto-advance across photo slides every 5.5s
  useEffect(() => {
    if (!isPlaying || publishedEvents.length <= 1 || lightboxIdx !== null) return;
    const timer = window.setTimeout(() => {
      advanceReel();
    }, 5500);
    return () => window.clearTimeout(timer);
  }, [isPlaying, publishedEvents.length, lightboxIdx, safeReelIdx, advanceReel]);

  // Smoothly slide the bottom thumbnail strip horizontally to keep active event centered
  useEffect(() => {
    const strip = stripRef.current;
    const activeThumb = thumbRefs.current[safeReelIdx];
    if (!strip || !activeThumb) return;
    const targetLeft =
      activeThumb.offsetLeft - strip.clientWidth / 2 + activeThumb.clientWidth / 2;
    strip.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
  }, [safeReelIdx, publishedEvents.length]);

  useEffect(() => {
    if (lightboxIdx === null || publishedEvents.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIdx(null);
      } else if (e.key === 'ArrowRight') {
        setLightboxIdx((prev) =>
          prev === null ? 0 : (prev + 1) % publishedEvents.length
        );
      } else if (e.key === 'ArrowLeft') {
        setLightboxIdx((prev) =>
          prev === null ? 0 : (prev - 1 + publishedEvents.length) % publishedEvents.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIdx, publishedEvents.length]);

  const lightboxEvent =
    lightboxIdx !== null ? publishedEvents[lightboxIdx % publishedEvents.length] : null;

  return (
    <div className="flex flex-col">
      {/* DARK CINEMA KEN BURNS REEL (#15130F) */}
      <section className="bg-[#15130F] text-white py-10 sm:py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex items-center gap-3">
              <div
                className={`bg-white shrink-0 overflow-hidden flex items-center justify-center ${
                  resolvedEventsLogo.shape === 'circle'
                    ? 'w-11 h-11 rounded-full p-0'
                    : resolvedEventsLogo.shape === 'square'
                      ? 'w-11 h-11 rounded-lg p-1'
                      : 'w-14 h-10 rounded-lg p-1'
                }`}
              >
                <img
                  src={logoSrc}
                  alt="One More Scoop Events"
                  referrerPolicy="no-referrer"
                  className={
                    resolvedEventsLogo.shape === 'circle'
                      ? 'w-full h-full object-cover rounded-full'
                      : 'w-full h-full object-contain'
                  }
                />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#FEB693]">
                  Celebrations &amp; Live Catering Showcase
                </p>
                <h1 className="font-display text-2xl sm:text-4xl font-bold mt-0.5">
                  Events Organised by One More Scoop
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlaying ? 'Pause Reel' : 'Play Reel'}</span>
              </button>
              {activeEvent && (
                <button
                  type="button"
                  onClick={() => setLightboxIdx(safeReelIdx)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-white/20 hover:bg-white/10 text-xs font-semibold text-white cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Full View</span>
                </button>
              )}
            </div>
          </div>

          {activeEvent && (
            <div className="relative rounded-3xl overflow-hidden border border-white/12 bg-[#0D0B09] aspect-[16/9] max-h-[520px] w-full">
              {activeEvent.image?.trim() ? (
                <img
                  key={activeEvent.id}
                  src={activeEvent.image}
                  alt={activeEvent.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover animate-oms-ken-burns"
                />
              ) : null}

              <div
                aria-hidden="true"
                className="absolute inset-0 pointer-events-none"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(15,12,9,0.25) 0%, rgba(15,12,9,0.08) 45%, rgba(15,12,9,0.88) 100%)',
                }}
              />

              <div className="absolute bottom-0 inset-x-0 p-6 sm:p-8 flex flex-col md:flex-row md:items-end justify-between gap-4 z-10">
                <div className="max-w-2xl flex flex-col gap-2">
                  <p className="text-xs font-semibold text-[#FEB693] uppercase tracking-wider">
                    {activeEvent.categoryTag} · {activeEvent.venue} · {activeEvent.guestCount}
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                    {activeEvent.title}
                  </h2>
                  <p className="text-sm text-white/85">{activeEvent.setupHighlights}</p>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onBookSetup({
                        eventType: mapEventTagToType(activeEvent.categoryTag),
                        guestTier: activeEvent.guestCount,
                        packageTitle: activeEvent.title,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#FEB693] text-[#411902] text-xs font-bold hover:opacity-95 cursor-pointer"
                  >
                    <CalendarCheck className="w-4 h-4" />
                    <span>Book Similar Setup</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Horizontally Sliding Thumbnail Filmstrip (all published events) */}
          {publishedEvents.length > 0 && (
            <div className="relative flex items-center gap-2">
              {publishedEvents.length > 1 && (
                <button
                  type="button"
                  onClick={prevReel}
                  aria-label="Previous event"
                  className="shrink-0 w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              )}

              <div
                ref={stripRef}
                className="flex-1 flex gap-3 overflow-x-auto scroll-smooth pb-1 no-scrollbar"
                style={{ scrollbarWidth: 'none' }}
              >
                {publishedEvents.map((evt, idx) => {
                  const selected = idx === safeReelIdx;
                  return (
                    <button
                      key={evt.id}
                      ref={(el) => {
                        thumbRefs.current[idx] = el;
                      }}
                      type="button"
                      onClick={() => setReelIdx(idx)}
                      className={`group shrink-0 w-[165px] sm:w-[190px] rounded-xl overflow-hidden border text-left transition-all cursor-pointer ${
                        selected
                          ? 'border-[#FEB693] ring-2 ring-[#FEB693]/55 scale-[1.01]'
                          : 'border-white/15 opacity-75 hover:opacity-100'
                      }`}
                    >
                      <div className="relative aspect-[16/10] bg-black overflow-hidden">
                        {evt.image?.trim() ? (
                          <img
                            src={evt.image}
                            alt={evt.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : null}
                      </div>
                      <div className="p-2 bg-[#1D1A15]">
                        <p className="text-[11px] font-semibold text-white truncate">
                          {evt.categoryTag}
                        </p>
                        <p className="text-[10px] text-white/60 truncate">{evt.guestCount}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {publishedEvents.length > 1 && (
                <button
                  type="button"
                  onClick={advanceReel}
                  aria-label="Next event"
                  className="shrink-0 w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* DEDICATED ADVERTISEMENT & PROMO VIDEOS (right below Events showcase) */}
      <AdvertisementVideoSection
        ads={settings.advertisementVideos ?? []}
        settings={settings}
        variant="warm"
        onNavigate={onNavigate}
      />

      {/* 3-COLUMN EVENT GALLERY GRID (#FFF8F0) */}
      <section className="py-14 sm:py-16 relative z-[1]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#A5374F]">
              Real Celebrations Across Sonbhadra
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1D1B17] mt-1">
              Curated Event Setups &amp; Live Counters
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {publishedEvents.map((evt, idx) => (
              <article
                key={evt.id}
                className="rounded-2xl bg-white border border-[#D7C2B9]/75 overflow-hidden flex flex-col justify-between transition-all hover:-translate-y-0.5 hover:shadow-md"
              >
                <div>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setLightboxIdx(idx)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setLightboxIdx(idx);
                      }
                    }}
                    className="relative aspect-[4/3] overflow-hidden bg-[#15130F] cursor-pointer"
                  >
                    {evt.image?.trim() ? (
                      <img
                        src={evt.image}
                        alt={evt.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : null}
                  </div>

                  <div className="p-5 flex flex-col gap-2">
                    <p className="text-xs font-semibold text-[#A5374F]">
                      {evt.categoryTag}
                      <span className="text-[#85746C] mx-1.5">·</span>
                      <span className="text-[#85746C]">{evt.venue}</span>
                    </p>
                    <h3 className="font-display text-lg font-bold text-[#1D1B17] leading-snug">
                      {evt.title}
                    </h3>
                    <p className="text-xs text-[#52443D] leading-relaxed">
                      {evt.setupHighlights}
                    </p>
                    {evt.clientFeedback && (
                      <p className="text-xs italic text-[#52443D] bg-[#F9F3EB] rounded-xl p-3 mt-1">
                        &ldquo;{evt.clientFeedback}&rdquo;
                      </p>
                    )}
                  </div>
                </div>

                <div className="mx-5 pt-3 pb-4 border-t border-[#D7C2B9]/55 flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-[#52443D]">
                    <Users className="w-3.5 h-3.5 text-[#A5374F]" />
                    <span>{evt.guestCount}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onBookSetup({
                        eventType: mapEventTagToType(evt.categoryTag),
                        guestTier: evt.guestCount,
                        packageTitle: evt.title,
                      })
                    }
                    className="px-4 py-2 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Book Setup
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* FULL-SCREEN DARK LIGHTBOX MODAL (Esc + Arrow Keys) */}
      {lightboxEvent && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxEvent.title}
          className="fixed inset-0 z-50 bg-black/92 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
        >
          <button
            type="button"
            onClick={() => setLightboxIdx(null)}
            aria-label="Close lightbox"
            className="absolute top-5 right-5 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          {publishedEvents.length > 1 && (
            <>
              <button
                type="button"
                onClick={() =>
                  setLightboxIdx((prev) =>
                    prev === null
                      ? 0
                      : (prev - 1 + publishedEvents.length) % publishedEvents.length
                  )
                }
                aria-label="Previous event photo"
                className="absolute left-4 sm:left-6 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setLightboxIdx((prev) =>
                    prev === null ? 0 : (prev + 1) % publishedEvents.length
                  )
                }
                aria-label="Next event photo"
                className="absolute right-4 sm:right-6 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </>
          )}

          <div className="max-w-4xl w-full flex flex-col gap-4">
            <div className="rounded-2xl overflow-hidden bg-black aspect-[16/10] flex items-center justify-center">
              {lightboxEvent.image?.trim() ? (
                <img
                  src={lightboxEvent.image}
                  alt={lightboxEvent.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              ) : null}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-4 text-white px-2">
              <div>
                <p className="text-xs font-semibold text-[#FEB693]">
                  {lightboxEvent.categoryTag} · {lightboxEvent.venue} · {lightboxEvent.guestCount}
                </p>
                <h3 className="font-display text-2xl font-bold mt-0.5">
                  {lightboxEvent.title}
                </h3>
                <p className="text-sm text-white/80 mt-1">{lightboxEvent.setupHighlights}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setLightboxIdx(null);
                  onBookSetup({
                    eventType: mapEventTagToType(lightboxEvent.categoryTag),
                    guestTier: lightboxEvent.guestCount,
                    packageTitle: lightboxEvent.title,
                  });
                }}
                className="px-5 py-2.5 rounded-full bg-[#FEB693] text-[#411902] text-xs font-bold cursor-pointer"
              >
                Book This Setup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
