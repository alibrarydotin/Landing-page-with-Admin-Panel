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
import type {
  CakeBottomBorderStyle,
  CakeDripPlacement,
  CakeDripStyle,
  CakeGarnishScatter,
  CakeSideTexture,
  CakeSurfaceFinish,
  CakeTopBorderStyle,
} from '../../utils/customerCakeStorage';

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
  topAccentColorHex?: string;
  bottomAccentColorHex?: string;
  dripPlacement?: CakeDripPlacement;
  dripStyle?: CakeDripStyle;
  topBorderStyle?: CakeTopBorderStyle;
  bottomBorderStyle?: CakeBottomBorderStyle;
  sideTexture?: CakeSideTexture;
  surfaceFinish?: CakeSurfaceFinish;
  garnishScatter?: CakeGarnishScatter;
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

function validHex(raw: string | undefined, fallback: string): string {
  return raw && /^#[0-9A-Fa-f]{6}$/.test(raw) ? raw.toUpperCase() : fallback;
}

function renderDripPath(
  x: number,
  y: number,
  width: number,
  style: CakeDripStyle
): string {
  if (style === 'Metallic Ribbon') {
    return `M${x} ${y + 6} L${x + width} ${y + 6} L${x + width} ${y} L${x} ${y} Z`;
  }
  const depth = style === 'Thick Ganache' ? 18 : 11;
  const s = width / 6;
  return [
    `M${x} ${y}`,
    `L${x} ${y + 5}`,
    `Q${x + s * 0.5} ${y + depth + 2} ${x + s} ${y + 6}`,
    `Q${x + s * 1.5} ${y + depth - 3} ${x + s * 2} ${y + 8}`,
    `Q${x + s * 2.5} ${y + depth + 5} ${x + s * 3} ${y + 6}`,
    `Q${x + s * 3.5} ${y + depth - 2} ${x + s * 4} ${y + 9}`,
    `Q${x + s * 4.5} ${y + depth + 3} ${x + s * 5} ${y + 6}`,
    `Q${x + s * 5.5} ${y + depth - 4} ${x + width} ${y + 5}`,
    `L${x + width} ${y} Z`,
  ].join(' ');
}

function renderTierTexture(
  tierKey: string,
  x: number,
  y: number,
  w: number,
  h: number,
  texture: CakeSideTexture,
  accent: string
) {
  if (texture === 'Horizontal Combs') {
    const lines = [];
    for (let ly = y + 8; ly < y + h - 5; ly += 6) {
      lines.push(
        <line
          key={`${tierKey}-hc-${ly}`}
          x1={x + 4}
          y1={ly}
          x2={x + w - 4}
          y2={ly}
          stroke="#B99E89"
          strokeWidth="0.9"
          opacity="0.45"
        />
      );
    }
    return <g>{lines}</g>;
  }
  if (texture === 'Rustic Palette') {
    return (
      <g opacity="0.28" stroke="#A88A73" strokeWidth="1.2" fill="none">
        <path d={`M${x + 6} ${y + h * 0.35} Q${x + w * 0.3} ${y + h * 0.25} ${x + w * 0.55} ${y + h * 0.4} T${x + w - 6} ${y + h * 0.32}`} />
        <path d={`M${x + 8} ${y + h * 0.65} Q${x + w * 0.35} ${y + h * 0.78} ${x + w * 0.65} ${y + h * 0.6} T${x + w - 8} ${y + h * 0.7}`} />
      </g>
    );
  }
  if (texture === 'Quilted Diamond') {
    const step = 16;
    const elems = [];
    for (let dx = x + 4; dx < x + w - 4; dx += step) {
      elems.push(
        <line
          key={`${tierKey}-q1-${dx}`}
          x1={dx}
          y1={y + 4}
          x2={Math.min(x + w - 4, dx + step * 1.4)}
          y2={y + h - 4}
          stroke="#C5AB96"
          strokeWidth="0.7"
          opacity="0.5"
        />
      );
      elems.push(
        <line
          key={`${tierKey}-q2-${dx}`}
          x1={Math.min(x + w - 4, dx + step * 1.4)}
          y1={y + 4}
          x2={dx}
          y2={y + h - 4}
          stroke="#C5AB96"
          strokeWidth="0.7"
          opacity="0.5"
        />
      );
    }
    return <g>{elems}</g>;
  }
  if (texture === 'Ombre Fade') {
    return (
      <rect
        x={x}
        y={y + h * 0.45}
        width={w}
        height={h * 0.55}
        rx={4}
        fill={accent}
        opacity="0.22"
      />
    );
  }
  return null;
}

export function CakeBlueprintPreview({
  title,
  occasion,
  weightKg,
  shape,
  tiers,
  frostingColorHex,
  accentColorHex,
  topAccentColorHex,
  bottomAccentColorHex,
  dripPlacement = 'All Tiers',
  dripStyle = 'Classic Glossy',
  topBorderStyle = 'Pearls',
  bottomBorderStyle = 'Pearl Beading',
  sideTexture = 'Smooth Velvet',
  surfaceFinish = 'Matte Satin',
  garnishScatter = 'None',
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
  const safeFrost = validHex(frostingColorHex, '#FFF4E6');
  const safeAccent = validHex(accentColorHex, '#C98A1A');
  const safeTopAccent = validHex(topAccentColorHex, safeAccent);
  const safeBottomAccent = validHex(bottomAccentColorHex, safeAccent);

  const readinessPct =
    readinessTotal && readinessTotal > 0
      ? Math.round(((readinessDone ?? 0) / readinessTotal) * 100)
      : null;

  const showDripOnTier = (tierRole: 'top' | 'middle' | 'bottom') => {
    if (dripPlacement === 'None') return false;
    if (dripPlacement === 'All Tiers') return true;
    if (dripPlacement === 'Top Tier Only') return tierRole === 'top' || (tiers === 1 && tierRole === 'bottom');
    if (dripPlacement === 'Bottom Tier Only') return tierRole === 'bottom';
    return false;
  };

  const topTierY = tiers === 3 ? 38 : tiers === 2 ? 68 : 82;
  const topTierX = tiers === 3 ? 88 : tiers === 2 ? 70 : 50;
  const topTierW = tiers === 3 ? 64 : tiers === 2 ? 100 : 140;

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

      {/* Live Blueprint Readiness Meter */}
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

            {/* Fully Customizable Layered Cake Vector Elevation */}
            <svg
              viewBox="0 0 240 168"
              className="w-full max-w-[230px] h-44 my-1 drop-shadow-[0_10px_14px_rgba(65,25,2,0.12)]"
              aria-label={`${tiers}-tier ${shape} bespoke cake preview`}
            >
              <defs>
                <linearGradient id="cakeGloss" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#000000" stopOpacity="0.06" />
                  <stop offset="28%" stopColor="#FFFFFF" stopOpacity={surfaceFinish === 'Pearl Lustre' ? '0.42' : '0.22'} />
                  <stop offset="55%" stopColor="#FFFFFF" stopOpacity={surfaceFinish === 'Pearl Lustre' ? '0.16' : '0.05'} />
                  <stop offset="100%" stopColor="#000000" stopOpacity="0.1" />
                </linearGradient>
                <linearGradient id="standGold" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#D6BA98" />
                  <stop offset="50%" stopColor="#F5E5CF" />
                  <stop offset="100%" stopColor="#C49F78" />
                </linearGradient>
              </defs>

              {/* Soft ambient sparkle stars (stronger on Gold Dust / Pearl Lustre) */}
              <g
                fill={surfaceFinish === 'Edible Gold Dust' ? '#D99E16' : '#D8A133'}
                opacity={surfaceFinish === 'Matte Satin' ? 0.35 : 0.85}
              >
                <circle cx="42" cy="48" r="1.8" />
                <circle cx="198" cy="64" r="1.8" />
                <circle cx="34" cy="112" r="1.4" />
                <circle cx="206" cy="118" r="2.1" />
                {surfaceFinish === 'Edible Gold Dust' && (
                  <>
                    <circle cx="62" cy="34" r="1.5" />
                    <circle cx="178" cy="42" r="1.6" />
                    <circle cx="52" cy="78" r="1.2" />
                    <circle cx="188" cy="96" r="1.3" />
                  </>
                )}
              </g>

              {/* Pedestal Stand */}
              <ellipse cx="120" cy="147" rx="80" ry="8" fill="url(#standGold)" stroke="#B79E85" strokeWidth="1" />
              <rect x="110" y="149" width="20" height="10" rx="3" fill="url(#standGold)" />
              <ellipse cx="120" cy="159" rx="38" ry="4" fill="#D6C3AE" />

              {/* Bottom Tier */}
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
                {renderTierTexture(
                  'bot',
                  50,
                  tiers === 1 ? 82 : 104,
                  140,
                  tiers === 1 ? 62 : 40,
                  sideTexture,
                  safeBottomAccent
                )}
                <rect
                  x="50"
                  y={tiers === 1 ? 82 : 104}
                  width="140"
                  height={tiers === 1 ? 62 : 40}
                  rx={shape === 'Square' ? 2 : shape === 'Hexagon' ? 5 : shape === 'Heart' ? 14 : 10}
                  fill="url(#cakeGloss)"
                />
                {showDripOnTier('bottom') && (
                  <path
                    d={renderDripPath(50, tiers === 1 ? 82 : 104, 140, dripStyle)}
                    fill={tiers === 1 ? safeTopAccent : safeBottomAccent}
                    opacity={dripStyle === 'Metallic Ribbon' ? 0.96 : 0.9}
                  />
                )}
                {/* Bottom Border Piping */}
                {bottomBorderStyle === 'Pearl Beading' && (
                  <g fill={safeBottomAccent} stroke="#FFFFFF" strokeWidth="0.7">
                    {[58, 70, 82, 94, 106, 118, 130, 142, 154, 166, 178].map((cx) => (
                      <circle key={`pb-${cx}`} cx={cx} cy={142} r="3" />
                    ))}
                  </g>
                )}
                {bottomBorderStyle === 'Shell Border' && (
                  <g fill={safeBottomAccent} opacity="0.95">
                    {[56, 70, 84, 98, 112, 126, 140, 154, 168, 182].map((cx) => (
                      <ellipse key={`sh-${cx}`} cx={cx} cy={142} rx="6" ry="3.2" />
                    ))}
                  </g>
                )}
                {bottomBorderStyle === 'Ruffle Trim' && (
                  <path
                    d="M52 141 Q64 134 76 141 T100 141 T124 141 T148 141 T172 141 T188 141 L188 145 L52 145 Z"
                    fill={safeBottomAccent}
                    opacity="0.9"
                  />
                )}
                {bottomBorderStyle === 'Ribbon Band' && (
                  <rect x="50" y="136" width="140" height="8" rx="1.5" fill={safeBottomAccent} opacity="0.95" />
                )}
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
                  {renderTierTexture('mid', 70, 68, 100, 36, sideTexture, safeTopAccent)}
                  <rect
                    x="70"
                    y="68"
                    width="100"
                    height="36"
                    rx={shape === 'Square' ? 2 : shape === 'Hexagon' ? 4 : shape === 'Heart' ? 12 : 9}
                    fill="url(#cakeGloss)"
                  />
                  {showDripOnTier(tiers === 2 ? 'top' : 'middle') && (
                    <path
                      d={renderDripPath(70, 68, 100, dripStyle)}
                      fill={safeTopAccent}
                      opacity={dripStyle === 'Metallic Ribbon' ? 0.96 : 0.9}
                    />
                  )}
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
                  {renderTierTexture('top', 88, 38, 64, 30, sideTexture, safeTopAccent)}
                  <rect
                    x="88"
                    y="38"
                    width="64"
                    height="30"
                    rx={shape === 'Square' ? 2 : shape === 'Hexagon' ? 4 : shape === 'Heart' ? 10 : 8}
                    fill="url(#cakeGloss)"
                  />
                  {showDripOnTier('top') && (
                    <path
                      d={renderDripPath(88, 38, 64, dripStyle)}
                      fill={safeTopAccent}
                      opacity={dripStyle === 'Metallic Ribbon' ? 0.96 : 0.92}
                    />
                  )}
                </g>
              )}

              {/* Top Border / Crown Decoration */}
              {topBorderStyle === 'Pearls' && (
                <g fill={safeTopAccent} stroke="#FFFFFF" strokeWidth="0.6">
                  {Array.from({ length: Math.max(5, Math.floor(topTierW / 12)) }).map((_, i, arr) => (
                    <circle
                      key={`tp-${i}`}
                      cx={topTierX + 8 + ((topTierW - 16) * i) / Math.max(1, arr.length - 1)}
                      cy={topTierY}
                      r="2.6"
                    />
                  ))}
                </g>
              )}
              {topBorderStyle === 'Swirl Rosettes' && (
                <g>
                  {Array.from({ length: Math.max(4, Math.floor(topTierW / 16)) }).map((_, i, arr) => {
                    const cx = topTierX + 9 + ((topTierW - 18) * i) / Math.max(1, arr.length - 1);
                    return (
                      <g key={`sr-${i}`}>
                        <circle cx={cx} cy={topTierY - 2} r="5" fill={safeTopAccent} stroke="#FFFFFF" strokeWidth="0.8" />
                        <circle cx={cx} cy={topTierY - 2} r="2" fill="#FFFFFF" opacity="0.6" />
                      </g>
                    );
                  })}
                </g>
              )}
              {topBorderStyle === 'Gold Leaf Flakes' && (
                <g fill="#E3AB2C">
                  <polygon points={`${topTierX + 12},${topTierY - 5} ${topTierX + 18},${topTierY + 1} ${topTierX + 12},${topTierY + 6} ${topTierX + 7},${topTierY}`} />
                  <polygon points={`${topTierX + topTierW - 14},${topTierY - 6} ${topTierX + topTierW - 8},${topTierY} ${topTierX + topTierW - 14},${topTierY + 5} ${topTierX + topTierW - 20},${topTierY - 1}`} />
                  <circle cx={120} cy={topTierY - 2} r="3" />
                </g>
              )}
              {topBorderStyle === 'Fresh Berries' && (
                <g>
                  <circle cx={topTierX + 14} cy={topTierY - 2} r="4.5" fill={secondaryColor} />
                  <circle cx={topTierX + 24} cy={topTierY - 3} r="3.5" fill="#E11D48" />
                  <circle cx={topTierX + topTierW - 15} cy={topTierY - 2} r="4.5" fill={secondaryColor} />
                  <circle cx={topTierX + topTierW - 25} cy={topTierY - 3} r="3.2" fill="#1E6B43" />
                </g>
              )}
              {topBorderStyle === 'Macaron Crown' && (
                <g>
                  <ellipse cx={topTierX + 18} cy={topTierY - 3} rx="6" ry="3.8" fill={safeTopAccent} stroke="#FFFFFF" strokeWidth="0.8" />
                  <ellipse cx={topTierX + topTierW - 18} cy={topTierY - 3} rx="6" ry="3.8" fill={safeBottomAccent} stroke="#FFFFFF" strokeWidth="0.8" />
                  <ellipse cx={120} cy={topTierY - 4} rx="5.5" ry="3.5" fill="#F9C6D2" stroke="#FFFFFF" strokeWidth="0.8" />
                </g>
              )}

              {/* Garnish Scatter */}
              {garnishScatter === 'Gold Sugar Pearls' && (
                <g fill="#DFA42B">
                  <circle cx="80" cy="126" r="1.9" />
                  <circle cx="152" cy="130" r="1.6" />
                  <circle cx="112" cy="118" r="1.8" />
                  {tiers >= 2 && <circle cx="96" cy="88" r="1.6" />}
                  {tiers >= 2 && <circle cx="148" cy="82" r="1.5" />}
                </g>
              )}
              {garnishScatter === 'Edible Petals' && (
                <g fill="#EC6A8C" opacity="0.85">
                  <ellipse cx="78" cy="126" rx="3.4" ry="1.8" transform="rotate(-20 78 126)" />
                  <ellipse cx="160" cy="122" rx="3.2" ry="1.6" transform="rotate(28 160 122)" />
                  {tiers >= 2 && <ellipse cx="122" cy="88" rx="3" ry="1.5" transform="rotate(14 122 88)" />}
                </g>
              )}
              {garnishScatter === 'Confetti Mix' && (
                <g>
                  <circle cx="76" cy="128" r="1.8" fill="#E11D48" />
                  <circle cx="102" cy="122" r="1.6" fill="#2563EB" />
                  <circle cx="142" cy="130" r="1.8" fill="#D99E16" />
                  <circle cx="166" cy="120" r="1.6" fill="#16A34A" />
                  {tiers >= 2 && <circle cx="112" cy="88" r="1.5" fill="#A855F7" />}
                </g>
              )}

              {/* Subtle hints for selected luxury materials */}
              {hasGoldDecor && topBorderStyle !== 'Gold Leaf Flakes' && (
                <g fill="#E0A72C">
                  <polygon points="95,98 98,101 95,104 92,101" />
                  <polygon points="145,120 148,123 145,126 142,123" />
                </g>
              )}
              {hasFloralOrBerry && topBorderStyle !== 'Fresh Berries' && (
                <g>
                  <circle cx={topTierX + 12} cy={topTierY - 2} r="3.5" fill={secondaryColor} />
                  <circle cx={topTierX + topTierW - 12} cy={topTierY - 2} r="3.2" fill="#E88B9D" />
                </g>
              )}

              {/* Celebration Topper Stem */}
              <g>
                <line
                  x1="120"
                  y1={topTierY}
                  x2="120"
                  y2={Math.max(12, topTierY - 22)}
                  stroke="#B88424"
                  strokeWidth="2"
                />
                <circle
                  cx="120"
                  cy={Math.max(10, topTierY - 25)}
                  r="6.5"
                  fill="none"
                  stroke="#C98A1A"
                  strokeWidth="2"
                />
                <path
                  d={`M116 ${Math.max(10, topTierY - 25)} L120 ${Math.max(6, topTierY - 29)} L124 ${Math.max(10, topTierY - 25)} L120 ${Math.max(14, topTierY - 21)} Z`}
                  fill={safeTopAccent}
                />
              </g>
            </svg>

            {/* Live Piped Name Plaque */}
            <div
              className="w-full rounded-xl px-3 py-2 border shadow-xs"
              style={{
                backgroundColor: '#FFFFFF',
                borderColor: `${safeTopAccent}65`,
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

        {/* 3-Tone Exact Colour Formula Strip */}
        <div className="grid grid-cols-3 gap-2">
          {[
            { label: 'Outer Frosting', hex: safeFrost },
            { label: 'Top Drip/Crown', hex: safeTopAccent },
            { label: 'Bottom Piping', hex: safeBottomAccent },
          ].map((sw) => (
            <div
              key={sw.label}
              className="rounded-xl border border-[#D7C2B9]/75 bg-[#FFFBF5] px-2.5 py-2 flex items-center gap-2 min-w-0"
            >
              <span
                className="w-6 h-6 rounded-full border-2 border-black/10 shadow-inner shrink-0"
                style={{ backgroundColor: sw.hex }}
              />
              <div className="min-w-0">
                <p className="text-[9.5px] font-semibold uppercase tracking-wide text-[#85746C] truncate">
                  {sw.label}
                </p>
                <p className="font-mono text-[11px] font-bold text-[#1D1B17] uppercase truncate">
                  {sw.hex}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Live Decoration Matrix Summary */}
        <div className="rounded-2xl border border-[#E7D8C9] bg-[#FAF4EC]/75 px-3.5 py-2.5 grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1.5 text-[10.5px]">
          <p className="text-[#52443D] truncate">
            <strong className="text-[#411902]">Drip:</strong> {dripPlacement} ({dripStyle})
          </p>
          <p className="text-[#52443D] truncate">
            <strong className="text-[#411902]">Top:</strong> {topBorderStyle}
          </p>
          <p className="text-[#52443D] truncate">
            <strong className="text-[#411902]">Bottom:</strong> {bottomBorderStyle}
          </p>
          <p className="text-[#52443D] truncate">
            <strong className="text-[#411902]">Texture:</strong> {sideTexture}
          </p>
          <p className="text-[#52443D] truncate">
            <strong className="text-[#411902]">Finish:</strong> {surfaceFinish}
          </p>
          <p className="text-[#52443D] truncate">
            <strong className="text-[#411902]">Garnish:</strong> {garnishScatter}
          </p>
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
                <span>100% Pure Veg Eggless Craft Guarantee · {eventSlot}</span>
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
