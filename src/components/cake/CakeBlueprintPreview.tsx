import { useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Circle,
  Expand,
  Heart,
  Hexagon,
  ImagePlus,
  Lock,
  Sparkles,
  Square,
  Unlock,
  X,
} from 'lucide-react';
import { CakeMaterialCategory, CakeMaterialItem } from '../../types/oms';

export type CakeShapeOption = 'Round' | 'Heart' | 'Square' | 'Hexagon';

export function CakeShapeIcon({
  shape,
  className = 'w-3.5 h-3.5 shrink-0',
}: {
  shape: CakeShapeOption;
  className?: string;
}) {
  switch (shape) {
    case 'Heart':
      return <Heart className={className} aria-hidden="true" />;
    case 'Square':
      return <Square className={className} aria-hidden="true" />;
    case 'Hexagon':
      return <Hexagon className={className} aria-hidden="true" />;
    case 'Round':
    default:
      return <Circle className={className} aria-hidden="true" />;
  }
}

export interface CakeBlueprintPreviewProps {
  title: string;
  occasion: string;
  weightKg: number;
  shape: CakeShapeOption;
  tiers: 1 | 2 | 3;
  frostingColorHex: string;
  accentColorHex: string;
  inscriptionText: string;
  inscriptionStyle: 'Royal Script' | 'Classic Serif' | 'Modern Clean';
  referenceImageUrl?: string;
  referenceImageName?: string;
  dietaryPreference: string;
  eventDate: string;
  eventSlot: string;
  selectedMaterials: CakeMaterialItem[];
  estimatedTotal: number;
  locked: boolean;
  lockCode?: string;
  primaryColor?: string;
  secondaryColor?: string;
  readinessDone?: number;
  readinessTotal?: number;
}

const CATEGORY_TITLES: Record<CakeMaterialCategory, string> = {
  base: 'Sponge Base',
  filling: 'Signature Filling',
  frosting: 'Frosting Finish',
  decor: 'Special Decoration',
  topper: 'Topper & Plaque',
};

export function CakeBlueprintPreview({
  title,
  occasion,
  weightKg,
  shape,
  tiers,
  frostingColorHex,
  accentColorHex,
  inscriptionText,
  inscriptionStyle,
  referenceImageUrl,
  referenceImageName,
  dietaryPreference,
  eventDate,
  eventSlot,
  selectedMaterials,
  estimatedTotal,
  locked,
  lockCode,
  primaryColor = '#411902',
  secondaryColor = '#A5374F',
  readinessDone,
  readinessTotal,
}: CakeBlueprintPreviewProps) {
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const plaqueFontStyle: React.CSSProperties =
    inscriptionStyle === 'Royal Script'
      ? { fontFamily: 'Georgia, "Playfair Display", serif', fontStyle: 'italic' }
      : inscriptionStyle === 'Classic Serif'
        ? { fontFamily: '"Playfair Display", Georgia, serif', letterSpacing: '0.03em' }
        : { fontFamily: '"Plus Jakarta Sans", sans-serif', letterSpacing: '0.1em', textTransform: 'uppercase' };

  const hasGoldDecor = selectedMaterials.some((m) => m.id.includes('gold'));
  const hasFloralOrBerry = selectedMaterials.some(
    (m) => m.id.includes('rose') || m.id.includes('berr')
  );
  const minServings = Math.max(4, Math.round(weightKg * 8));
  const maxServings = Math.max(6, Math.round(weightKg * 10));
  const safeFrost = /^#[0-9A-Fa-f]{6}$/.test(frostingColorHex) ? frostingColorHex : '#FFF4E6';
  const safeAccent = /^#[0-9A-Fa-f]{6}$/.test(accentColorHex) ? accentColorHex : '#C98A1A';
  const readinessPct =
    readinessTotal && readinessTotal > 0
      ? Math.round(((readinessDone ?? 0) / readinessTotal) * 100)
      : null;

  return (
    <div
      className="rounded-3xl bg-white border border-[#D7C2B9]/85 shadow-[0_20px_50px_-30px_rgba(65,25,2,0.35)] overflow-hidden flex flex-col"
      aria-label="Live bespoke cake blueprint preview"
    >
      {/* Blueprint Header */}
      <div
        className="px-5 py-4 text-white flex flex-wrap items-center justify-between gap-2"
        style={{
          background: `linear-gradient(135deg, ${primaryColor} 0%, #240B03 100%)`,
        }}
      >
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#FEB693]">
            {occasion} · {dietaryPreference}
          </p>
          <h3 className="font-display text-lg font-bold text-white truncate mt-0.5">
            {title.trim() || 'Your Bespoke Celebration Cake'}
          </h3>
        </div>

        {locked && lockCode ? (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1E6B43] text-white font-mono text-xs font-bold shrink-0">
            <Lock className="w-3.5 h-3.5" />
            <span>{lockCode}</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-[#FFE6D8] font-mono text-[11px] font-semibold shrink-0">
            <Unlock className="w-3 h-3" />
            <span>LIVE DRAFT</span>
          </span>
        )}
      </div>

      {/* Live Blueprint Readiness Meter (when not yet locked) */}
      {!locked && readinessPct !== null && (
        <div className="px-5 py-2.5 bg-[#FAF3EA] border-b border-[#E7D8C9] flex items-center justify-between gap-3">
          <span className="text-[11px] font-semibold text-[#52443D] shrink-0">
            Design Readiness:{' '}
            <strong className={readinessPct === 100 ? 'text-[#1E6B43]' : 'text-[#A5374F]'}>
              {readinessDone}/{readinessTotal} Complete
            </strong>
          </span>
          <div className="flex-1 max-w-[160px] h-2 rounded-full bg-[#E5D5C4] overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${readinessPct}%`,
                backgroundColor: readinessPct === 100 ? '#1E6B43' : '#C98A1A',
              }}
            />
          </div>
          <span
            className={`font-mono text-[10.5px] font-bold shrink-0 ${
              readinessPct === 100 ? 'text-[#1E6B43]' : 'text-[#6E5C53]'
            }`}
          >
            {readinessPct}%
          </span>
        </div>
      )}

      {/* Reference Photo + Interactive Tier & Name Blueprint */}
      <div className="p-5 flex flex-col gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
          {/* Reference Photo Box */}
          <div className="rounded-2xl border border-[#D7C2B9]/75 bg-[#FFF8F0] overflow-hidden flex flex-col justify-between">
            <div className="px-3.5 py-2 border-b border-[#D7C2B9]/55 flex items-center justify-between text-[11px] font-semibold text-[#52443D]">
              <span>Uploaded Reference Design</span>
              {referenceImageUrl && (
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  className="inline-flex items-center gap-1 text-[#A5374F] hover:underline cursor-pointer"
                >
                  <Expand className="w-3 h-3" />
                  <span>Zoom</span>
                </button>
              )}
            </div>

            {referenceImageUrl ? (
              <div className="relative flex-1 min-h-[190px] bg-[#F9F3EB]">
                <img
                  src={referenceImageUrl}
                  alt={referenceImageName || 'Uploaded cake design reference'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full max-h-56 object-cover"
                />
                {referenceImageName && (
                  <p className="absolute bottom-2 left-2 right-2 px-2.5 py-1 rounded-lg bg-black/65 text-white text-[10px] font-mono truncate">
                    {referenceImageName}
                  </p>
                )}
              </div>
            ) : (
              <div className="flex-1 min-h-[190px] p-4 flex flex-col items-center justify-center text-center gap-2">
                <div className="w-11 h-11 rounded-full bg-white border border-[#D7C2B9] text-[#A5374F] flex items-center justify-center">
                  <ImagePlus className="w-5 h-5" />
                </div>
                <p className="text-xs font-semibold text-[#411902]">
                  No reference photo uploaded yet
                </p>
                <p className="text-[11px] text-[#85746C] max-w-[180px]">
                  Upload any photo or sketch on the left so our cake chef matches the exact silhouette &amp; look.
                </p>
              </div>
            )}
          </div>

          {/* Interactive Layered Cake + Calligraphy Plaque Card */}
          <div className="rounded-2xl border border-[#D7C2B9]/75 bg-gradient-to-b from-[#FFFDF9] to-[#F7EFE4] p-4 flex flex-col justify-between items-center text-center">
            <div className="w-full flex items-center justify-between gap-2 text-[11px] font-mono text-[#6E5C53]">
              <span className="tabular-nums">
                {weightKg} kg · {tiers} {tiers === 1 ? 'Tier' : 'Tiers'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CakeShapeIcon shape={shape} className="w-3.5 h-3.5 shrink-0" />
                <span>{shape}</span>
              </span>
            </div>

            {/* Layered Cake Vector Elevation */}
            <svg
              viewBox="0 0 240 168"
              className="w-full max-w-[225px] h-40 my-1 drop-shadow-[0_10px_14px_rgba(65,25,2,0.12)]"
              aria-label={`${tiers}-tier ${shape} bespoke cake silhouette`}
            >
              <defs>
                <linearGradient id="cakeGloss" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#000000" stopOpacity="0.06" />
                  <stop offset="28%" stopColor="#FFFFFF" stopOpacity="0.22" />
                  <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.05" />
                  <stop offset="100%" stopColor="#000000" stopOpacity="0.1" />
                </linearGradient>
                <linearGradient id="standGold" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#D6BA98" />
                  <stop offset="50%" stopColor="#F5E5CF" />
                  <stop offset="100%" stopColor="#C49F78" />
                </linearGradient>
              </defs>

              {/* Soft ambient sparkle stars */}
              <g fill="#D8A133" opacity="0.65">
                <circle cx="42" cy="48" r="1.8" />
                <circle cx="198" cy="64" r="1.6" />
                <circle cx="34" cy="112" r="1.3" />
                <circle cx="206" cy="118" r="2" />
              </g>

              {/* Pedestal Stand */}
              <ellipse cx="120" cy="147" rx="80" ry="8" fill="url(#standGold)" stroke="#B79E85" strokeWidth="1" />
              <rect x="110" y="149" width="20" height="10" rx="3" fill="url(#standGold)" />
              <ellipse cx="120" cy="159" rx="38" ry="4" fill="#D6C3AE" />

              {/* Bottom Tier (always visible) */}
              <g>
                <rect
                  x="50"
                  y={tiers === 1 ? 82 : 104}
                  width="140"
                  height={tiers === 1 ? 62 : 40}
                  rx={shape === 'Square' ? 2 : shape === 'Hexagon' ? 5 : shape === 'Heart' ? 14 : 10}
                  fill={safeFrost}
                  stroke="#D7C2B9"
                  strokeWidth="1.2"
                />
                <rect
                  x="50"
                  y={tiers === 1 ? 82 : 104}
                  width="140"
                  height={tiers === 1 ? 62 : 40}
                  rx={shape === 'Square' ? 2 : shape === 'Hexagon' ? 5 : shape === 'Heart' ? 14 : 10}
                  fill="url(#cakeGloss)"
                />
                {/* Accent Drip / Sash */}
                <path
                  d={`M50 ${tiers === 1 ? 88 : 110} Q67 ${tiers === 1 ? 105 : 123} 84 ${tiers === 1 ? 90 : 112} T118 ${tiers === 1 ? 95 : 115} T155 ${tiers === 1 ? 89 : 111} T190 ${tiers === 1 ? 92 : 112} L190 ${tiers === 1 ? 82 : 104} L50 ${tiers === 1 ? 82 : 104} Z`}
                  fill={safeAccent}
                  opacity="0.9"
                />
                {/* Pearl piping base trim */}
                <g fill="#FFFDF8" stroke="#D9C5B2" strokeWidth="0.6">
                  {[60, 72, 84, 96, 108, 120, 132, 144, 156, 168, 180].map((cx) => (
                    <circle key={`b-${cx}`} cx={cx} cy={142} r="2.7" />
                  ))}
                </g>
                {shape === 'Hexagon' && (
                  <g stroke="#CBB39B" strokeWidth="1" opacity="0.75">
                    <line x1="86" y1={tiers === 1 ? 84 : 106} x2="86" y2="143" />
                    <line x1="154" y1={tiers === 1 ? 84 : 106} x2="154" y2="143" />
                  </g>
                )}
              </g>

              {/* Middle Tier */}
              {tiers >= 2 && (
                <g>
                  <rect
                    x="70"
                    y="68"
                    width="100"
                    height="36"
                    rx={shape === 'Square' ? 2 : shape === 'Hexagon' ? 4 : shape === 'Heart' ? 12 : 9}
                    fill={safeFrost}
                    stroke="#D7C2B9"
                    strokeWidth="1.2"
                  />
                  <rect
                    x="70"
                    y="68"
                    width="100"
                    height="36"
                    rx={shape === 'Square' ? 2 : shape === 'Hexagon' ? 4 : shape === 'Heart' ? 12 : 9}
                    fill="url(#cakeGloss)"
                  />
                  <path
                    d="M70 74 Q88 86 105 74 T140 76 T170 74 L170 68 L70 68 Z"
                    fill={safeAccent}
                    opacity="0.9"
                  />
                  {shape === 'Hexagon' && (
                    <g stroke="#CBB39B" strokeWidth="1" opacity="0.75">
                      <line x1="96" y1="69" x2="96" y2="103" />
                      <line x1="144" y1="69" x2="144" y2="103" />
                    </g>
                  )}
                </g>
              )}

              {/* Top Tier */}
              {tiers === 3 && (
                <g>
                  <rect
                    x="88"
                    y="38"
                    width="64"
                    height="30"
                    rx={shape === 'Square' ? 2 : shape === 'Hexagon' ? 4 : shape === 'Heart' ? 10 : 8}
                    fill={safeFrost}
                    stroke="#D7C2B9"
                    strokeWidth="1.2"
                  />
                  <path
                    d="M88 43 Q104 53 120 43 T152 44 L152 38 L88 38 Z"
                    fill={safeAccent}
                    opacity="0.92"
                  />
                </g>
              )}

              {/* Gold Leaf & Botanical Crown Hints */}
              {hasGoldDecor && (
                <g fill="#E0A72C">
                  <polygon points="95,94 99,98 95,102 91,98" />
                  <polygon points="145,118 149,122 145,126 141,122" />
                  <circle cx="118" cy={tiers === 3 ? 52 : tiers === 2 ? 84 : 112} r="2.2" />
                </g>
              )}
              {hasFloralOrBerry && (
                <g>
                  <circle cx="95" cy={tiers === 3 ? 36 : tiers === 2 ? 66 : 80} r="4.5" fill={secondaryColor} />
                  <circle cx="104" cy={tiers === 3 ? 35 : tiers === 2 ? 65 : 79} r="3.5" fill="#E88B9D" />
                  <circle cx="144" cy={tiers === 3 ? 36 : tiers === 2 ? 66 : 80} r="4" fill={secondaryColor} />
                </g>
              )}

              {/* Celebration Topper Stem */}
              <g>
                <line
                  x1="120"
                  y1={tiers === 3 ? 38 : tiers === 2 ? 68 : 82}
                  x2="120"
                  y2={tiers === 3 ? 16 : tiers === 2 ? 42 : 56}
                  stroke="#B88424"
                  strokeWidth="2"
                />
                <circle
                  cx="120"
                  cy={tiers === 3 ? 13 : tiers === 2 ? 39 : 53}
                  r="7"
                  fill="none"
                  stroke="#C98A1A"
                  strokeWidth="2"
                />
                <path
                  d={`M116 ${tiers === 3 ? 13 : tiers === 2 ? 39 : 53} L120 ${tiers === 3 ? 9 : tiers === 2 ? 35 : 49} L124 ${tiers === 3 ? 13 : tiers === 2 ? 39 : 53} L120 ${tiers === 3 ? 17 : tiers === 2 ? 43 : 57} Z`}
                  fill={accentColorHex}
                />
              </g>
            </svg>

            {/* Live Piped Name Plaque */}
            <div
              className="w-full rounded-xl px-3 py-2 border shadow-xs"
              style={{
                backgroundColor: '#FFFFFF',
                borderColor: `${accentColorHex}65`,
              }}
            >
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#85746C]">
                Piped Chocolate Plaque · {inscriptionStyle}
              </p>
              <div
                className="mt-0.5 flex items-center justify-center gap-1.5 min-w-0"
                style={{ color: primaryColor }}
              >
                <CakeShapeIcon shape={shape} className="w-4 h-4 shrink-0" />
                <p
                  className="text-base sm:text-lg font-bold leading-snug line-clamp-2"
                  style={plaqueFontStyle}
                >
                  {inscriptionText.trim() || 'Your Celebration Name Here'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Exact Colour Formula Strip (visible to both Guest & Pastry Chef) */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl border border-[#D7C2B9]/75 bg-[#FFFBF5] px-3 py-2 flex items-center gap-2.5 min-w-0">
            <span
              className="w-7 h-7 rounded-full border-2 border-black/10 shadow-inner shrink-0"
              style={{ backgroundColor: safeFrost }}
            />
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#85746C] truncate">
                Outer Frosting
              </p>
              <p className="font-mono text-xs font-bold text-[#1D1B17] uppercase truncate">
                {safeFrost}
              </p>
            </div>
          </div>
          <div className="rounded-xl border border-[#D7C2B9]/75 bg-[#FFFBF5] px-3 py-2 flex items-center gap-2.5 min-w-0">
            <span
              className="w-7 h-7 rounded-full border-2 border-black/10 shadow-inner shrink-0"
              style={{ backgroundColor: safeAccent }}
            />
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#85746C] truncate">
                Drip &amp; Piping
              </p>
              <p className="font-mono text-xs font-bold text-[#1D1B17] uppercase truncate">
                {safeAccent}
              </p>
            </div>
          </div>
        </div>

        {/* Event Booking & Selected Brands Bill of Materials */}
        <div className="rounded-2xl border border-[#D7C2B9]/75 bg-[#FFFBF5] p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#D7C2B9]/55 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#411902]">
              <Calendar className="w-3.5 h-3.5 text-[#A5374F]" />
              <span>Event:</span>
              <span className="font-mono font-bold tabular-nums">{eventDate || 'Select date'}</span>
            </span>
            <span className="font-mono text-[11px] font-semibold text-[#1E6B43] tabular-nums">
              Serves ~{minServings}–{maxServings} Guests
            </span>
          </div>

          <div className="flex flex-col gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#411902] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#C98A1A]" />
              <span>Verified Ingredient Brands &amp; Special Materials ({selectedMaterials.length})</span>
            </p>

            <div className="divide-y divide-[#E7DACB] rounded-xl bg-white border border-[#D7C2B9]/60 px-3">
              {selectedMaterials.map((mat) => (
                <div
                  key={mat.id}
                  className="py-2 flex items-start justify-between gap-2.5 text-xs"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <span
                      className="w-3 h-3 rounded-full border border-black/15 shrink-0 mt-1"
                      style={{ backgroundColor: mat.swatchColor }}
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-[#1D1B17] leading-snug">
                        <span className="text-[#85746C] font-medium">
                          {CATEGORY_TITLES[mat.category]}:
                        </span>{' '}
                        {mat.name}
                      </p>
                      <p className="text-[11px] font-medium text-[#A5374F] truncate">
                        Brand: {mat.brandName} · {mat.originNote}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] font-bold text-[#411902] tabular-nums shrink-0">
                    {mat.priceDelta > 0 ? `+₹${mat.priceDelta}` : 'Included'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-[#D7C2B9]/60 flex items-center justify-between gap-2">
            <div>
              <span className="text-xs font-semibold text-[#52443D] block">
                Total Bespoke Cake Estimate
              </span>
              <span className="text-[11px] text-[#1E6B43] inline-flex items-center gap-1 font-medium">
                <CheckCircle2 className="w-3 h-3" />
                <span>100% Pure Veg Eggless Craft Guarantee</span>
              </span>
            </div>
            <span className="font-mono text-2xl font-bold text-[#411902] tabular-nums">
              ₹{estimatedTotal.toLocaleString('en-IN')}
            </span>
          </div>
        </div>
      </div>

      {/* Reference Photo Zoom Lightbox */}
      {lightboxOpen && referenceImageUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Cake design reference full preview"
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-2xl w-full rounded-3xl bg-white p-3 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="Close reference photo preview"
              className="absolute top-5 right-5 w-9 h-9 rounded-full bg-white text-[#411902] shadow-md flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={referenceImageUrl}
              alt={referenceImageName || 'Reference cake photo'}
              referrerPolicy="no-referrer"
              className="w-full max-h-[75vh] object-contain rounded-2xl bg-[#FFF8F0]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
