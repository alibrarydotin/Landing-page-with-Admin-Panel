import React, { useEffect, useMemo } from 'react';
import {
  Check,
  Clock,
  Info,
  Leaf,
  Sparkles,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {
  CateringOccasionInclusion,
  CateringOccasionRate,
  CateringTraditionConfig,
} from '../../types/oms';
import { OptimizedImage } from '../OptimizedImage';

interface OccasionDetailModalProps {
  occasion: CateringOccasionRate | null;
  guestCount: number;
  discountPct?: number;
  isSelected?: boolean;
  previewMode?: boolean;
  onClose: () => void;
  onSelect?: (label: string) => void;
}

const BREAKDOWN_SWATCHES = ['#411902', '#8B4513', '#B4652A', '#D4A373', '#6E5A4F'];

export function OccasionDetailModal({
  occasion,
  guestCount,
  discountPct = 0,
  isSelected = false,
  previewMode = false,
  onClose,
  onSelect,
}: OccasionDetailModalProps) {
  useEffect(() => {
    if (!occasion) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [occasion, onClose]);

  const groupedInclusions = useMemo(() => {
    const map = new Map<string, CateringOccasionInclusion[]>();
    (occasion?.inclusions || []).forEach((item) => {
      const cat = item.category || 'Included Highlights';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(item);
    });
    return Array.from(map.entries());
  }, [occasion]);

  const breakdownSum = useMemo(() => {
    if (!occasion?.rateBreakdown || occasion.rateBreakdown.length === 0) return 0;
    return occasion.rateBreakdown.reduce((sum, item) => sum + Math.max(0, Number(item.amount) || 0), 0);
  }, [occasion]);

  if (!occasion) return null;

  const safeGuests = Math.max(10, Math.round(guestCount || 100));
  const rawSubtotal = safeGuests * occasion.basePerPlate;
  const discountValue = Math.round((rawSubtotal * Math.max(0, discountPct)) / 100);
  const netSubtotal = Math.max(0, rawSubtotal - discountValue);

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-[#1D1612]/70 backdrop-blur-[3px] p-0 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="occasion-detail-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl max-h-[94vh] sm:max-h-[90vh] bg-[#FFFDF9] text-[#1D1B17] rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-2xl border border-[#D7C2B9]/80 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Hero Image Header */}
        <div className="relative h-52 sm:h-64 shrink-0 overflow-hidden bg-[#2C180E]">
          {occasion.imageUrl ? (
            <OptimizedImage
              src={occasion.imageUrl}
              alt={occasion.label}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#411902] via-[#5E2810] to-[#231005]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#1A0D06]/92 via-[#1A0D06]/42 to-[#1A0D06]/15" />

          <button
            type="button"
            onClick={onClose}
            aria-label="Close package details"
            className="absolute top-3.5 right-3.5 h-10 w-10 rounded-full bg-white/92 text-[#1D1B17] hover:bg-white flex items-center justify-center shadow-md cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#F1CBA0]">
                {previewMode ? 'Customer Preview · ' : ''}
                {occasion.badge || 'Curated Catering Package'}
              </p>
              <h2
                id="occasion-detail-title"
                className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight mt-1 text-balance"
              >
                {occasion.label}
              </h2>
              <p className="text-xs sm:text-sm text-white/85 mt-1 max-w-xl leading-relaxed">
                {occasion.desc}
              </p>
            </div>
            <div className="shrink-0 sm:text-right">
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#F1CBA0]">
                Starting Base Rate
              </p>
              <p className="font-display text-3xl sm:text-4xl font-bold text-white tabular-nums leading-none mt-1">
                ₹{occasion.basePerPlate.toLocaleString('en-IN')}
                <span className="font-sans text-sm font-normal text-white/80 ml-1">/guest</span>
              </p>
            </div>
          </div>
        </div>

        {/* Quiet Metadata Strip */}
        <div className="px-5 sm:px-7 py-3 bg-[#FAF4EC] border-b border-[#D7C2B9]/65 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[#52443D] shrink-0">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Users className="w-3.5 h-3.5 text-[#8B4513]" />
            <span>{occasion.idealGuests || `Min ${occasion.minGuests || 25} Guests`}</span>
          </span>
          <span className="text-[#D7C2B9]" aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Clock className="w-3.5 h-3.5 text-[#8B4513]" />
            <span>{occasion.serviceDuration || '4–5 hrs live service'}</span>
          </span>
          {occasion.setupLeadTime && (
            <>
              <span className="text-[#D7C2B9]" aria-hidden="true">·</span>
              <span>{occasion.setupLeadTime}</span>
            </>
          )}
          {occasion.dietaryNote && (
            <>
              <span className="text-[#D7C2B9] hidden md:inline" aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5 text-[#1E6B43] font-medium">
                <Leaf className="w-3.5 h-3.5 shrink-0" />
                <span className="line-clamp-1">{occasion.dietaryNote}</span>
              </span>
            </>
          )}
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-6 space-y-8">
          {/* Editorial Overview */}
          {occasion.overview && (
            <div className="max-w-3xl">
              <p className="text-sm sm:text-[15px] text-[#3F342E] leading-relaxed">
                {occasion.overview}
              </p>
            </div>
          )}

          {/* Transparent Per-Guest ₹ Breakdown */}
          {occasion.rateBreakdown && occasion.rateBreakdown.length > 0 && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E7DCD5] pb-2.5">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#A5374F]">
                    Transparent Pricing
                  </p>
                  <h3 className="font-display text-xl font-bold text-[#1D1B17] mt-0.5">
                    Where Your ₹{occasion.basePerPlate.toLocaleString('en-IN')}/guest Goes
                  </h3>
                </div>
                <span className="text-xs font-mono text-[#6E5D55] tabular-nums">
                  Total Allocated: ₹{breakdownSum.toLocaleString('en-IN')}/guest
                </span>
              </div>

              {/* Proportional Bar */}
              <div className="h-3 w-full rounded-full overflow-hidden flex bg-[#F0E6DC]">
                {occasion.rateBreakdown.map((item, idx) => {
                  const total = breakdownSum || occasion.basePerPlate || 1;
                  const pct = Math.max(4, (item.amount / total) * 100);
                  return (
                    <div
                      key={`${item.label}-${idx}`}
                      title={`${item.label}: ₹${item.amount}/guest`}
                      style={{
                        width: `${pct}%`,
                        backgroundColor: BREAKDOWN_SWATCHES[idx % BREAKDOWN_SWATCHES.length],
                      }}
                      className="h-full transition-all"
                    />
                  );
                })}
              </div>

              {/* Breakdown Rows */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3">
                {occasion.rateBreakdown.map((item, idx) => {
                  const pct = breakdownSum > 0 ? Math.round((item.amount / breakdownSum) * 100) : 0;
                  return (
                    <div
                      key={`${item.label}-${idx}`}
                      className="flex items-start justify-between gap-3 py-2 border-b border-[#EFE6DE]"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-sm mt-1 shrink-0"
                          style={{
                            backgroundColor: BREAKDOWN_SWATCHES[idx % BREAKDOWN_SWATCHES.length],
                          }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#1D1B17] leading-snug">
                            {item.label}
                          </p>
                          {item.note && (
                            <p className="text-xs text-[#6E5D55] mt-0.5 leading-relaxed">
                              {item.note}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono text-sm font-bold text-[#411902] tabular-nums">
                          ₹{item.amount}
                        </p>
                        <p className="text-[11px] font-mono text-[#85746C] tabular-nums">{pct}%</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* What's Included in Base Rate */}
          {groupedInclusions.length > 0 && (
            <section className="space-y-4">
              <div className="border-b border-[#E7DCD5] pb-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#1E6B43]">
                  Guaranteed Inclusions
                </p>
                <h3 className="font-display text-xl font-bold text-[#1D1B17] mt-0.5">
                  What&apos;s Included in This Rate
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {groupedInclusions.map(([category, items]) => (
                  <div key={category} className="space-y-2.5">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#6E5D55]">
                      {category}
                    </p>
                    <ul className="space-y-2.5">
                      {items.map((inc) => (
                        <li key={inc.id} className="flex items-start gap-2.5">
                          <Check className="w-4 h-4 text-[#1E6B43] shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#1D1B17] leading-snug">
                              {inc.title}
                            </p>
                            {inc.detail && (
                              <p className="text-xs text-[#6E5D55] mt-0.5 leading-relaxed">
                                {inc.detail}
                              </p>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Sample Menu Highlights */}
          {occasion.sampleMenu && occasion.sampleMenu.length > 0 && (
            <section className="space-y-3.5">
              <div className="border-b border-[#E7DCD5] pb-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8B4513]">
                  Taste Preview
                </p>
                <h3 className="font-display text-xl font-bold text-[#1D1B17] mt-0.5 flex items-center gap-2">
                  <UtensilsCrossed className="w-4 h-4 text-[#8B4513]" />
                  <span>Sample Menu &amp; Counter Highlights</span>
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {occasion.sampleMenu.map((dish, idx) => (
                  <div
                    key={`${dish}-${idx}`}
                    className="flex items-baseline gap-2.5 py-1.5 text-sm text-[#3F342E] border-b border-dashed border-[#E4D8CE]"
                  >
                    <span className="font-mono text-xs text-[#A5374F] tabular-nums shrink-0">
                      0{idx + 1}.
                    </span>
                    <span className="leading-snug">{dish}</span>
                  </div>
                ))}
              </div>
              <p className="text-xs text-[#85746C]">
                You can customize your exact dishes, dietary preferences, and additional live counters in Step 02.
              </p>
            </section>
          )}

          {/* What's Not Included (Full Clarity) */}
          {occasion.exclusions && occasion.exclusions.length > 0 && (
            <section className="rounded-xl bg-[#FAF4EC] border border-[#E5D5C8] p-4 sm:p-5 space-y-2.5">
              <div className="flex items-center gap-2">
                <Info className="w-4 h-4 text-[#8B4513] shrink-0" />
                <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#411902]">
                  Not Included in Base Rate (Optional Upgrades / Separate)
                </h3>
              </div>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {occasion.exclusions.map((ex, idx) => (
                  <li key={`${ex}-${idx}`} className="text-xs text-[#5A4B43] leading-relaxed flex items-start gap-2">
                    <span className="text-[#8B4513] mt-0.5 shrink-0">—</span>
                    <span>{ex}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Live Recommended Add-Ons Hint */}
          {occasion.recommendedAddons && occasion.recommendedAddons.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#6E5D55]">
              <Sparkles className="w-3.5 h-3.5 text-[#A5374F] shrink-0" />
              <span className="font-semibold text-[#411902]">Popular pairings:</span>
              <span>{occasion.recommendedAddons.join(' · ')}</span>
            </div>
          )}
        </div>

        {/* Sticky Action Footer with Live Estimate */}
        <div className="px-5 sm:px-7 py-4 bg-white border-t border-[#D7C2B9]/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div>
            <p className="text-[11px] uppercase tracking-[0.12em] text-[#85746C]">
              Base Estimate for {safeGuests.toLocaleString('en-IN')} Guests
              {discountPct > 0 ? ` · ${discountPct}% Bulk Savings` : ''}
            </p>
            <div className="flex items-baseline gap-2.5 mt-0.5">
              <span className="font-display text-2xl font-bold text-[#411902] tabular-nums">
                ₹{netSubtotal.toLocaleString('en-IN')}
              </span>
              {discountValue > 0 && (
                <span className="text-xs font-mono text-[#85746C] line-through tabular-nums">
                  ₹{rawSubtotal.toLocaleString('en-IN')}
                </span>
              )}
              <span className="text-xs text-[#6E5D55]">menu base only</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-full border border-[#D7C2B9] text-xs font-semibold text-[#52443D] hover:bg-[#FAF4EC] cursor-pointer transition-colors"
            >
              Close
            </button>
            {!previewMode && onSelect && (
              <button
                type="button"
                onClick={() => {
                  onSelect(occasion.label);
                  onClose();
                }}
                className="px-6 py-2.5 rounded-full bg-[#411902] text-white text-xs font-semibold hover:bg-[#5B2505] cursor-pointer transition-colors inline-flex items-center gap-2 shadow-sm"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{isSelected ? 'Selected — Continue' : `Select ${occasion.label}`}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

interface TraditionDetailModalProps {
  tradition: CateringTraditionConfig | null;
  isSelected?: boolean;
  previewMode?: boolean;
  onClose: () => void;
  onSelect?: (id: CateringTraditionConfig['id']) => void;
}

export function TraditionDetailModal({
  tradition,
  isSelected = false,
  previewMode = false,
  onClose,
  onSelect,
}: TraditionDetailModalProps) {
  useEffect(() => {
    if (!tradition) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [tradition, onClose]);

  if (!tradition) return null;

  const palette = tradition.colorPalette && tradition.colorPalette.length > 0
    ? tradition.colorPalette
    : ['#411902', '#B45309', '#FAF4EC', '#1D1B17'];

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-[#1D1612]/70 backdrop-blur-[3px] p-0 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tradition-detail-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] bg-[#FFFDF9] text-[#1D1B17] rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-2xl border border-[#D7C2B9]/80 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Palette Band */}
        <div className="h-2.5 w-full flex shrink-0">
          {palette.map((hex, i) => (
            <div key={`${hex}-${i}`} className="flex-1 h-full" style={{ backgroundColor: hex }} />
          ))}
        </div>

        {/* Header */}
        <div className="px-5 sm:px-7 pt-5 pb-4 bg-[#FAF4EC] border-b border-[#E5D5C8] flex items-start justify-between gap-4 shrink-0">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#A5374F]">
              {previewMode ? 'Customer Preview · ' : ''}Gate-to-Stage Styling Guide
            </p>
            <h2
              id="tradition-detail-title"
              className="font-display text-2xl sm:text-3xl font-bold text-[#1D1B17] mt-1"
            >
              {tradition.label}
            </h2>
            {tradition.tagline && (
              <p className="text-sm text-[#5A4B43] mt-1 italic">{tradition.tagline}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tradition guide"
            className="h-9 w-9 rounded-full border border-[#D7C2B9] bg-white hover:bg-[#FAF4EC] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4 text-[#411902]" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-6 space-y-6">
          <p className="text-sm text-[#3F342E] leading-relaxed">{tradition.setupNote}</p>

          {/* Swatch Row */}
          <div className="flex flex-wrap items-center gap-3 pb-4 border-b border-[#EFE6DE]">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6E5D55]">
              Suggested Colour Palette
            </span>
            <div className="flex items-center gap-2">
              {palette.map((hex, idx) => (
                <div key={`${hex}-${idx}`} className="flex items-center gap-1.5">
                  <span
                    className="w-5 h-5 rounded-full border border-black/15"
                    style={{ backgroundColor: hex }}
                    title={hex}
                  />
                  <span className="font-mono text-[11px] text-[#6E5D55] hidden sm:inline">
                    {hex}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {tradition.gateDecor && tradition.gateDecor.length > 0 && (
              <section className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#411902]">
                  Entry Gate &amp; Welcome
                </h3>
                <ul className="space-y-2">
                  {tradition.gateDecor.map((line, i) => (
                    <li key={i} className="text-xs sm:text-sm text-[#4A3D36] flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#1E6B43] shrink-0 mt-0.5" />
                      <span className="leading-snug">{line}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {tradition.stageMandap && tradition.stageMandap.length > 0 && (
              <section className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#411902]">
                  Stage, Mandap &amp; Altar
                </h3>
                <ul className="space-y-2">
                  {tradition.stageMandap.map((line, i) => (
                    <li key={i} className="text-xs sm:text-sm text-[#4A3D36] flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#1E6B43] shrink-0 mt-0.5" />
                      <span className="leading-snug">{line}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          {tradition.seatingAndFlow && tradition.seatingAndFlow.length > 0 && (
            <section className="space-y-2.5 pt-2 border-t border-[#EFE6DE]">
              <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#411902]">
                Seating &amp; Service Flow
              </h3>
              <ul className="space-y-2">
                {tradition.seatingAndFlow.map((line, i) => (
                  <li key={i} className="text-xs sm:text-sm text-[#4A3D36] flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-[#1E6B43] shrink-0 mt-0.5" />
                    <span className="leading-snug">{line}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {tradition.dietaryProtocol && (
            <div className="rounded-xl bg-[#F3F8F5] border border-[#CBE0D3] p-4 flex items-start gap-2.5">
              <Leaf className="w-4 h-4 text-[#1E6B43] shrink-0 mt-0.5" />
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#1E6B43]">
                  Dietary &amp; Kitchen Protocol
                </p>
                <p className="text-xs sm:text-sm text-[#244333] mt-0.5 leading-relaxed">
                  {tradition.dietaryProtocol}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-7 py-4 bg-white border-t border-[#E5D5C8] flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full border border-[#D7C2B9] text-xs font-semibold text-[#52443D] hover:bg-[#FAF4EC] cursor-pointer"
          >
            Close
          </button>
          {!previewMode && onSelect && (
            <button
              type="button"
              onClick={() => {
                onSelect(tradition.id);
                onClose();
              }}
              className="px-5 py-2 rounded-full bg-[#411902] text-white text-xs font-semibold hover:bg-[#5B2505] cursor-pointer inline-flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{isSelected ? 'Tradition Selected' : 'Apply This Tradition'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
