import React, { useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Play,
  Radio,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import { LandingThemeSettings, StorefrontServiceConfig } from '../../types/oms';
import { formatServiceResumeDisplay, parseYouTubeMedia } from '../../utils/serviceControls';
import { getButtonInlineStyle } from '../../utils/themeEffects';

export interface ComingSoonPreBookPayload {
  serviceId: string;
  serviceName: string;
  customerName: string;
  customerPhone: string;
  packCount: number;
  estimatedAmount: number;
  flavourPreference: string;
  preferredDate: string;
  notes: string;
}

interface ComingSoonShowcaseProps {
  services: StorefrontServiceConfig[];
  theme: LandingThemeSettings;
  defaultCustomerName?: string;
  defaultCustomerPhone?: string;
  onPreBookService: (payload: ComingSoonPreBookPayload) => string;
}

const CANDY_FLAVOUR_OPTIONS = [
  'Assorted American Fruit Swirl',
  'Classic Peppermint Ribbon Pull',
  'Strawberry Berry Crush Rock Candy',
  'Mango Alphonso & Tangy Citrus Drop',
  'Custom Name-Inside Party Batch (Bulk)',
];

export function ComingSoonShowcase({
  services,
  theme,
  defaultCustomerName = '',
  defaultCustomerPhone = '',
  onPreBookService,
}: ComingSoonShowcaseProps) {
  const comingSoonList = services.filter((s) => s.status === 'coming-soon');
  const [channelFeedModeById, setChannelFeedModeById] = useState<
    Record<string, 'live' | 'uploads'>
  >({});
  const [selectedService, setSelectedService] = useState<StorefrontServiceConfig | null>(null);
  const [customerName, setCustomerName] = useState(defaultCustomerName);
  const [customerPhone, setCustomerPhone] = useState(defaultCustomerPhone);
  const [packCount, setPackCount] = useState<number>(2);
  const [flavourPreference, setFlavourPreference] = useState(CANDY_FLAVOUR_OPTIONS[0]);
  const [preferredDate, setPreferredDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [notes, setNotes] = useState('');
  const [bookedConfirmation, setBookedConfirmation] = useState<{
    refId: string;
    serviceName: string;
    amount: number;
  } | null>(null);

  if (comingSoonList.length === 0) return null;

  const headingStyle = { fontFamily: `"${theme.displayFont}", Georgia, serif` };

  const openPreBookModal = (svc: StorefrontServiceConfig) => {
    setBookedConfirmation(null);
    setCustomerName((prev) => prev || defaultCustomerName);
    setCustomerPhone((prev) => prev || defaultCustomerPhone);
    setPackCount(2);
    setSelectedService(svc);
  };

  const handleConfirmPreBook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedService) return;
    const unitPrice = selectedService.batchPriceInr ?? 299;
    const estimatedAmount = unitPrice * Math.max(1, packCount);
    const refId = onPreBookService({
      serviceId: selectedService.id,
      serviceName: selectedService.name,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      packCount,
      estimatedAmount,
      flavourPreference,
      preferredDate,
      notes: notes.trim(),
    });
    setBookedConfirmation({
      refId,
      serviceName: selectedService.name,
      amount: estimatedAmount,
    });
  };

  return (
    <section
      id="coming-soon-live-studios"
      className="py-14 sm:py-16 bg-gradient-to-b from-[#240F05] via-[#341608] to-[#200C04] text-white border-y border-[#F2C978]/20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#F5CD7A]">
              <Radio className="w-4 h-4 text-[#FF6B6B]" />
              <span>Coming Soon · Live Craftsmanship &amp; Early Batch Booking</span>
            </p>
            <h2
              className="font-display text-2xl sm:text-4xl font-bold text-white mt-1.5 leading-tight"
              style={headingStyle}
            >
              Watch It Made Live &amp; Reserve Your Fresh Batch First
            </h2>
            <p className="text-sm text-[#EAD8CC] mt-2 leading-relaxed">
              Get an inside look at our upcoming artisanal studios—watch live candy-pulling right here on the page via YouTube and pre-book first-pour gift jars before batches sell out.
            </p>
          </div>
          <span className="font-mono text-xs text-[#F5CD7A] tabular-nums">
            {comingSoonList.length} Upcoming Live{' '}
            {comingSoonList.length === 1 ? 'Experience' : 'Experiences'}
          </span>
        </div>

        <div className="flex flex-col gap-6">
          {comingSoonList.map((svc) => {
            const yt = parseYouTubeMedia(svc.youtubeUrl);
            const launchLabel = formatServiceResumeDisplay(svc);
            const unitPrice = svc.batchPriceInr ?? 299;
            const channelFeedMode = channelFeedModeById[svc.id] ?? 'live';
            const activeIframeSrc =
              yt.mode === 'youtube-channel-live' &&
              channelFeedMode === 'uploads' &&
              yt.fallbackUploadsEmbedUrl
                ? yt.fallbackUploadsEmbedUrl
                : yt.embedUrl;

            return (
              <article
                key={svc.id}
                className="rounded-3xl bg-[#2E1307]/95 border border-[#F2C978]/30 overflow-hidden grid grid-cols-1 lg:grid-cols-12 shadow-xl"
              >
                {/* Left 7 Cols: Interactive Inline YouTube Live / Video Player */}
                <div className="lg:col-span-7 bg-[#150803] relative min-h-[280px] sm:min-h-[380px] flex flex-col">
                  {yt.mode === 'direct-video' && yt.embedUrl ? (
                    <div className="flex flex-col h-full">
                      <div className="px-4 py-2.5 bg-[#1B0A04] border-b border-white/10 flex items-center justify-between gap-3 text-xs">
                        <span className="inline-flex items-center gap-2 font-semibold text-[#FF8A80]">
                          <span className="w-2 h-2 rounded-full bg-[#FF4D4D] animate-pulse" />
                          <span>Playing Live Studio Feed on Page</span>
                        </span>
                        <span className="font-mono text-[11px] text-[#F5CD7A]">HD Stream</span>
                      </div>
                      <video
                        src={yt.embedUrl}
                        controls
                        autoPlay
                        muted
                        loop
                        playsInline
                        className="w-full flex-1 min-h-[250px] sm:min-h-[340px] object-cover bg-black"
                      />
                    </div>
                  ) : activeIframeSrc ? (
                    <div className="flex flex-col h-full">
                      <div className="px-4 py-2.5 bg-[#1B0A04] border-b border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-2 font-semibold text-[#FF8A80]">
                          <span className="w-2 h-2 rounded-full bg-[#FF4D4D] animate-pulse" />
                          <span>
                            {yt.mode === 'youtube-channel-live'
                              ? 'YouTube Channel Live Stream · Playing on Page'
                              : 'YouTube Video · Playing Inline on Page'}
                          </span>
                        </span>

                        <div className="flex items-center gap-2">
                          {yt.mode === 'youtube-channel-live' && yt.fallbackUploadsEmbedUrl && (
                            <div className="inline-flex items-center rounded-lg bg-white/10 p-0.5 text-[11px]">
                              <button
                                type="button"
                                onClick={() =>
                                  setChannelFeedModeById((prev) => ({
                                    ...prev,
                                    [svc.id]: 'live',
                                  }))
                                }
                                className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer ${
                                  channelFeedMode === 'live'
                                    ? 'bg-[#FF0000] text-white'
                                    : 'text-[#EAD8CC] hover:text-white'
                                }`}
                              >
                                Live Stream
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setChannelFeedModeById((prev) => ({
                                    ...prev,
                                    [svc.id]: 'uploads',
                                  }))
                                }
                                className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer ${
                                  channelFeedMode === 'uploads'
                                    ? 'bg-[#411902] text-[#FCE6B8]'
                                    : 'text-[#EAD8CC] hover:text-white'
                                }`}
                              >
                                Latest Videos
                              </button>
                            </div>
                          )}

                          <a
                            href={yt.watchUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#F5CD7A] hover:underline"
                          >
                            <span>YouTube</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>

                      <iframe
                        key={activeIframeSrc}
                        title={`${svc.name} YouTube Live Stream`}
                        src={activeIframeSrc}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        referrerPolicy="strict-origin-when-cross-origin"
                        allowFullScreen
                        className="w-full flex-1 min-h-[250px] sm:min-h-[340px] border-0 bg-black"
                      />
                    </div>
                  ) : (
                    <div className="relative w-full h-full min-h-[280px] sm:min-h-[360px] flex flex-col justify-between p-6 sm:p-8 overflow-hidden">
                      {svc.posterImageUrl && (
                        <img
                          src={svc.posterImageUrl}
                          alt={svc.name}
                          referrerPolicy="no-referrer"
                          className="absolute inset-0 w-full h-full object-cover opacity-35"
                        />
                      )}
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-tr from-[#1B0903] via-[#2C1106]/85 to-[#7A1E32]/45"
                      />

                      <div className="relative z-10 flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.15em] text-[#FF8A80]">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#FF4D4D] animate-pulse" />
                          <span>YouTube Live Glass Kitchen Stream</span>
                        </span>
                        <span className="font-mono text-xs text-[#F5CD7A] tabular-nums">
                          HD Stream · Renukoot
                        </span>
                      </div>

                      <div className="relative z-10 my-auto py-6 flex flex-col items-start gap-4 max-w-lg">
                        <a
                          href={yt.watchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group inline-flex items-center gap-3.5 text-left cursor-pointer"
                        >
                          <span className="w-14 h-14 rounded-full bg-[#FF0000] group-hover:scale-105 transition-transform text-white flex items-center justify-center shadow-lg shrink-0">
                            <Play className="w-6 h-6 fill-white ml-0.5" />
                          </span>
                          <div>
                            <p className="font-display text-lg sm:text-xl font-bold text-white">
                              Watch Hand-Pulled Making Live on YouTube
                            </p>
                            <p className="text-xs text-[#EAD8CC] mt-0.5">
                              Set a YouTube Live link (`youtube.com/live/...`), video URL, or Channel ID (`UC...`) in Admin → Services &amp; Live Status to stream right inside this frame.
                            </p>
                          </div>
                        </a>
                      </div>

                      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/15 text-xs text-[#EAD8CC]">
                        <span>Copper-kettle batch pulling · Hygienic food-grade marble slab</span>
                        <a
                          href={yt.watchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-[#F5CD7A] hover:underline"
                        >
                          <span>Open YouTube Channel</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                  )}
                </div>

                {/* Right 5 Cols: Story, Schedule & Direct Pre-Book Action */}
                <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between gap-6 bg-gradient-to-br from-[#FFFDF9] to-[#FAF1E4] text-[#1D1B17]">
                  <div className="flex flex-col gap-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-[0.15em] text-[#A5374F]">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Coming Soon Showcase</span>
                      </span>
                      <span className="font-mono font-bold text-[#92400E] tabular-nums">
                        Pre-Book ₹{unitPrice}
                      </span>
                    </div>

                    <h3
                      className="font-display text-2xl sm:text-3xl font-bold text-[#411902] leading-tight"
                      style={headingStyle}
                    >
                      {svc.name}
                    </h3>

                    <p className="text-sm text-[#52443D] leading-relaxed">{svc.tagline}</p>

                    {svc.highlightNote && (
                      <p className="text-xs font-medium text-[#6B4A38] pt-1 border-t border-[#E5D6C5]">
                        {svc.highlightNote}
                      </p>
                    )}

                    <div className="rounded-2xl bg-white border border-[#E5D6C5] p-4 flex flex-col gap-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#411902]">
                          <CalendarClock className="w-4 h-4 text-[#A5374F]" />
                          <span>Launch / Live Show Timing</span>
                        </span>
                        <span className="font-semibold text-[#92400E] tabular-nums text-right">
                          {launchLabel}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F0E6D9]">
                        <span className="text-[#52443D]">
                          {svc.preBookUnitLabel || '1 Sealed Artisanal Batch'}
                        </span>
                        <span className="font-mono text-sm font-bold text-[#411902] tabular-nums">
                          ₹{unitPrice}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    {svc.preBookEnabled !== false && (
                      <button
                        type="button"
                        onClick={() => openPreBookModal(svc)}
                        className="flex-1 min-w-[180px] inline-flex items-center justify-center gap-2 px-5 py-3 text-xs font-bold shadow-sm transition-opacity hover:opacity-95 cursor-pointer"
                        style={getButtonInlineStyle(theme, 'primary')}
                      >
                        <ShoppingBag className="w-4 h-4" />
                        <span>Pre-Book Fresh Batch</span>
                      </button>
                    )}

                    <a
                      href={yt.watchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-full border border-[#D7C2B9] bg-white hover:bg-[#FFF8F0] text-xs font-bold text-[#9F1239] transition-colors"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Watch on YouTube</span>
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Interactive Pre-Book Modal */}
      {selectedService && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Pre-book ${selectedService.name}`}
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedService(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-[#FFFDF9] text-[#1D1B17] border border-[#DFCEBE] shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 bg-[#411902] text-white flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.16em] text-[#FEB693] font-semibold">
                  Early Batch Reservation
                </p>
                <h3 className="font-display text-lg font-bold" style={headingStyle}>
                  Pre-Book: {selectedService.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedService(null)}
                aria-label="Close pre-book modal"
                className="w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {bookedConfirmation ? (
              <div className="p-7 flex flex-col items-center text-center gap-4">
                <div className="w-14 h-14 rounded-full bg-[#ECFDF5] text-[#1E6B43] flex items-center justify-center">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <div>
                  <p className="font-mono text-xs font-bold text-[#A5374F]">
                    RESERVATION REF · {bookedConfirmation.refId}
                  </p>
                  <h4 className="font-display text-2xl font-bold text-[#1D1B17] mt-1">
                    Your Fresh Batch Slot Is Reserved
                  </h4>
                  <p className="text-sm text-[#52443D] mt-2 leading-relaxed">
                    Our Renukoot live kitchen team has received your{' '}
                    <strong>{bookedConfirmation.serviceName}</strong> pre-booking (est.{' '}
                    <span className="font-mono font-bold tabular-nums">
                      ₹{bookedConfirmation.amount.toLocaleString('en-IN')}
                    </span>
                    ). We will WhatsApp your live YouTube batch timing before pouring!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedService(null)}
                  className="px-6 py-2.5 rounded-full bg-[#411902] text-[#FCE6B8] text-xs font-bold cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleConfirmPreBook} className="p-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="text-xs font-semibold text-[#411902]">Your Name *</span>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Enter your name"
                      className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-white text-sm"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-xs font-semibold text-[#411902]">
                      WhatsApp / Mobile *
                    </span>
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="10-digit mobile number"
                      className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-white text-sm tabular-nums"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="text-xs font-semibold text-[#411902]">
                      Select Pack Quantity
                    </span>
                    <select
                      value={packCount}
                      onChange={(e) => setPackCount(Number(e.target.value) || 1)}
                      className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-white text-sm tabular-nums"
                    >
                      <option value={1}>1 Pack (₹{selectedService.batchPriceInr ?? 299})</option>
                      <option value={2}>
                        2 Packs (₹{((selectedService.batchPriceInr ?? 299) * 2).toLocaleString('en-IN')})
                      </option>
                      <option value={5}>
                        5 Party Gift Jars (₹{((selectedService.batchPriceInr ?? 299) * 5).toLocaleString('en-IN')})
                      </option>
                      <option value={15}>
                        15 Custom Monogram Packs (₹{((selectedService.batchPriceInr ?? 299) * 15).toLocaleString('en-IN')})
                      </option>
                    </select>
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="text-xs font-semibold text-[#411902]">Preferred Date</span>
                    <input
                      type="date"
                      value={preferredDate}
                      onChange={(e) => setPreferredDate(e.target.value)}
                      className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-white text-sm tabular-nums"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-[#411902]">
                    Candy Flavour / Style Choice
                  </span>
                  <select
                    value={flavourPreference}
                    onChange={(e) => setFlavourPreference(e.target.value)}
                    className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-white text-sm"
                  >
                    {CANDY_FLAVOUR_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-[#411902]">
                    Custom Name / Event Note (Optional)
                  </span>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. 'Happy Birthday Aarav' or mild mint spice level"
                    className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-white text-sm"
                  />
                </label>

                <div className="pt-2 border-t border-[#E5D6C5] flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] text-[#85746C]">Estimated Pre-Book Total</p>
                    <p className="font-mono text-lg font-bold text-[#411902] tabular-nums">
                      ₹{((selectedService.batchPriceInr ?? 299) * packCount).toLocaleString('en-IN')}
                    </p>
                  </div>
                  <button
                    type="submit"
                    className="px-6 py-3 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-[#FCE6B8] text-xs font-bold shadow-sm cursor-pointer"
                  >
                    Confirm Pre-Book Request
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
