import { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Cake,
  Calendar,
  Check,
  Copy,
  Download,
  Expand,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import type { LockedCakeDesign, Order, Outlet, StoreSettings } from '../../types/oms';
import {
  CakeSpecBillSummary,
  downloadCakeSpecA4Pdf,
} from '../../utils/cakeSpecPdfEngine';
import {
  formatCakeKg,
  getMinWeightForTiers,
  normalizeCakeTierWeightRules,
} from '../../utils/cakeWeightRules';

interface OrderCakeSpecCardProps {
  spec: LockedCakeDesign;
  order?: Order;
  outlet?: Outlet;
  settings?: Partial<StoreSettings>;
  itemQty?: number;
  itemUnitPrice?: number;
  audience?: 'admin' | 'customer';
  billSummary?: CakeSpecBillSummary;
  compact?: boolean;
}

export function OrderCakeSpecCard({
  spec,
  order,
  outlet,
  settings,
  itemQty,
  itemUnitPrice,
  audience = 'admin',
  billSummary,
  compact = false,
}: OrderCakeSpecCardProps) {
  const [zoomOpen, setZoomOpen] = useState(false);
  const blueprintSrc = spec.snapshotDataUrl || '';
  const photoSrc =
    (spec.aiPhotoUrl && spec.aiPhotoUrl !== blueprintSrc ? spec.aiPhotoUrl : '') ||
    (spec.referenceImageUrl && spec.referenceImageUrl !== blueprintSrc ? spec.referenceImageUrl : '');
  const hasDualViews = Boolean(blueprintSrc && photoSrc);
  const [lightboxMode, setLightboxMode] = useState<'3d' | 'photo'>(photoSrc && spec.aiPhotoUrl ? 'photo' : '3d');
  const activeThumbSrc = photoSrc && spec.aiPhotoUrl ? photoSrc : blueprintSrc || photoSrc;
  const activeLightboxSrc =
    hasDualViews
      ? (lightboxMode === 'photo' ? photoSrc : blueprintSrc)
      : (blueprintSrc || photoSrc);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfStatus, setPdfStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const frostHex = (spec.frostingColorHex || '#FFF4E6').toUpperCase();
  const topHex = (spec.topAccentColorHex || spec.accentColorHex || '#C98A1A').toUpperCase();
  const bottomHex = (spec.bottomAccentColorHex || spec.accentColorHex || '#C98A1A').toUpperCase();

  const handleCopyHex = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleDownloadA4Pdf = async () => {
    if (pdfBusy) return;
    setPdfBusy(true);
    setPdfStatus(null);
    try {
      const result = await downloadCakeSpecA4Pdf(spec, {
        order,
        outlet,
        settings,
        itemQty,
        itemUnitPrice,
        audience,
        billSummary,
      });
      setPdfStatus({
        ok: true,
        text: result.photoEmbedded
          ? 'A4 PDF saved with photo!'
          : spec.referenceImageUrl
            ? 'A4 PDF saved (view photo online)'
            : 'A4 PDF saved!',
      });
      window.setTimeout(() => setPdfStatus(null), 3500);
    } catch {
      setPdfStatus({ ok: false, text: 'Could not generate PDF. Try again.' });
      window.setTimeout(() => setPdfStatus(null), 3500);
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <>
      <div
        className={`mt-2 rounded-xl border border-[#C98A1A]/40 bg-gradient-to-br from-[#FFFBF4] to-[#F8EFE3] overflow-hidden ${
          compact ? 'p-2.5' : 'p-3.5'
        } flex flex-col gap-2.5`}
      >
        <div className="flex items-start gap-2.5">
          {activeThumbSrc ? (
            <button
              type="button"
              onClick={() => setZoomOpen(true)}
              title="Click to inspect full cake preview"
              className={`relative rounded-lg overflow-hidden border border-[#D7C2B9] bg-[#E2D6BF] shrink-0 group cursor-pointer ${
                compact ? 'w-16 h-16' : 'w-20 h-20'
              }`}
            >
              <img
                src={activeThumbSrc}
                alt={spec.title}
                referrerPolicy="no-referrer"
                className={`w-full h-full ${activeThumbSrc === blueprintSrc ? 'object-contain' : 'object-cover'}`}
              />
              <span className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-center justify-center">
                <Expand className="w-4 h-4 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
              </span>
            </button>
          ) : (
            <div
              className={`rounded-lg border border-dashed border-[#D7C2B9] bg-white text-[#85746C] flex flex-col items-center justify-center text-center shrink-0 ${
                compact ? 'w-16 h-16' : 'w-20 h-20'
              }`}
            >
              <Cake className="w-5 h-5" />
              <span className="text-[9px] font-medium mt-0.5">No Photo</span>
            </div>
          )}

          <div className="min-w-0 flex-1 flex flex-col gap-1">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#411902] text-[#F5D8A8] font-mono text-[10px] font-bold">
                <Sparkles className="w-2.5 h-2.5" />
                {spec.lockCode}
              </span>
              {activeThumbSrc && (
                <button
                  type="button"
                  onClick={() => setZoomOpen(true)}
                  className="text-[10.5px] font-semibold text-[#A5374F] hover:underline cursor-pointer"
                >
                  {hasDualViews ? 'View 3D & Photo' : 'View Preview'}
                </button>
              )}
            </div>
            <p className="text-xs font-bold text-[#1D1B17] leading-snug">
              {spec.title} · {spec.weightKg} kg · {spec.tiers}{' '}
              {spec.tiers === 1 ? 'Tier' : 'Tiers'} · {spec.shape}
            </p>
            {(() => {
              const weightRules = normalizeCakeTierWeightRules(settings?.cakeTierWeightRules);
              const minReq = getMinWeightForTiers(spec.tiers, weightRules);
              if (spec.tiers > 1 && spec.weightKg < minReq) {
                return (
                  <p className="text-[10.5px] font-semibold text-[#92400E] bg-[#FEF3C7] border border-[#F59E0B]/40 rounded px-1.5 py-0.5 w-fit">
                    Below {spec.tiers}-Tier min ({formatCakeKg(minReq)} kg) — verify structure
                  </p>
                );
              }
              return null;
            })()}
            <p className="text-[11px] text-[#411902]">
              <strong>Plaque:</strong> &ldquo;{spec.inscriptionText || 'None'}&rdquo; (
              {spec.inscriptionStyle})
            </p>
            <p className="text-[10.5px] text-[#6E5C53] flex items-center gap-1 flex-wrap">
              <Calendar className="w-3 h-3 text-[#A5374F] shrink-0" />
              <span>
                {spec.eventDate} · {spec.eventSlot} · {spec.dietaryPreference}
              </span>
            </p>
          </div>
        </div>

        {/* Exact 3-Tone Colour Formula Swatches */}
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { key: 'frost', label: 'Frosting', hex: frostHex },
            { key: 'top', label: 'Top Accent', hex: topHex },
            { key: 'bot', label: 'Bottom Pipe', hex: bottomHex },
          ].map((sw) => (
            <button
              key={sw.key}
              type="button"
              onClick={() => void handleCopyHex(sw.key, sw.hex)}
              title={`Copy ${sw.label} hex ${sw.hex}`}
              className="rounded-lg border border-[#D7C2B9]/80 bg-white px-2 py-1.5 flex items-center gap-1.5 text-left hover:border-[#411902] transition-colors cursor-pointer min-w-0"
            >
              <span
                className="w-4 h-4 rounded-full border border-black/15 shrink-0"
                style={{ backgroundColor: sw.hex }}
              />
              <div className="min-w-0 flex-1">
                <p className="text-[8.5px] font-semibold uppercase tracking-wide text-[#85746C] truncate">
                  {sw.label}
                </p>
                <p className="font-mono text-[10px] font-bold text-[#1D1B17] truncate inline-flex items-center gap-0.5">
                  <span>{sw.hex}</span>
                  {copiedKey === sw.key ? (
                    <Check className="w-2.5 h-2.5 text-[#1E6B43]" />
                  ) : (
                    !compact && <Copy className="w-2.5 h-2.5 text-[#85746C]" />
                  )}
                </p>
              </div>
            </button>
          ))}
        </div>

        {/* Decoration & Piping Matrix */}
        <div className="rounded-lg bg-white border border-[#E6D5C3] px-2.5 py-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[10.5px] text-[#52443D]">
          <p className="truncate">
            <strong className="text-[#411902]">Drip:</strong> {spec.dripPlacement || 'All Tiers'} (
            {spec.dripStyle || 'Classic Glossy'})
          </p>
          <p className="truncate">
            <strong className="text-[#411902]">Top Crown:</strong> {spec.topBorderStyle || 'Pearls'}
          </p>
          <p className="truncate">
            <strong className="text-[#411902]">Bottom Trim:</strong>{' '}
            {spec.bottomBorderStyle || 'Pearl Beading'}
          </p>
          <p className="truncate">
            <strong className="text-[#411902]">Side Texture:</strong>{' '}
            {spec.sideTexture || 'Smooth Velvet'}
          </p>
          <p className="truncate">
            <strong className="text-[#411902]">Finish:</strong>{' '}
            {spec.surfaceFinish || 'Matte Satin'}
          </p>
          <p className="truncate">
            <strong className="text-[#411902]">Garnish:</strong> {spec.garnishScatter || 'None'}
          </p>
        </div>

        {(spec.priceBreakdown && spec.priceBreakdown.length > 0) ||
        typeof spec.signatureBasePrice === 'number' ? (
          <div className="rounded-lg bg-[#FFFDF8] border border-[#E6D5C3] px-2.5 py-2 space-y-1 text-[10.5px] text-[#52443D]">
            <p className="font-bold text-[#411902]">
              {typeof spec.signatureBasePrice === 'number'
                ? 'Signature Cake Additive Pricing'
                : 'Itemized Price Breakdown'}
            </p>
            {typeof spec.signatureBasePrice === 'number' && spec.signatureBaseTitle && (
              <div className="rounded bg-[#FFF5DF] border border-[#D4AF37]/40 px-2 py-1 space-y-0.5 text-[#411902]">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-semibold">
                    Signature Base Cake ({spec.signatureBaseTitle})
                  </span>
                  <span className="font-mono font-bold tabular-nums shrink-0">
                    ₹{spec.signatureBasePrice.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-2 text-[#8E5B08]">
                  <span className="truncate font-semibold">
                    + Extra Toppings &amp; Customizations
                  </span>
                  <span className="font-mono font-bold tabular-nums shrink-0">
                    +₹{(spec.signatureExtrasTotal ?? 0).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            )}
            {spec.priceBreakdown?.map((line) => (
              <div key={line.id} className="flex items-baseline justify-between gap-2">
                <span className="truncate">
                  {line.label}
                  {line.detail ? ` (${line.detail})` : ''}
                </span>
                <span className="font-mono font-semibold text-[#1D1B17] tabular-nums shrink-0">
                  {typeof spec.signatureBasePrice === 'number' && line.id !== 'signature-base'
                    ? '+'
                    : ''}
                  ₹{line.amount.toLocaleString('en-IN')}
                </span>
              </div>
            ))}
            <div className="pt-1 border-t border-[#E6D5C3] flex items-baseline justify-between font-bold text-[#411902]">
              <span>
                {typeof spec.signatureBasePrice === 'number' ? 'Total' : 'Estimated Total'}
              </span>
              <span className="font-mono tabular-nums">
                ₹{spec.estimatedTotal.toLocaleString('en-IN')}
              </span>
            </div>
          </div>
        ) : null}

        {spec.toppings3D && spec.toppings3D.length > 0 && (
          <div className="rounded-lg bg-white border border-[#E6D5C3] px-2.5 py-2 text-[10.5px] text-[#52443D]">
            <strong className="text-[#411902]">3D Dropped Toppings ({spec.toppings3D.length}): </strong>
            <span>
              {Object.entries(
                spec.toppings3D.reduce<Record<string, number>>((acc, t) => {
                  acc[t.label] = (acc[t.label] || 0) + 1;
                  return acc;
                }, {})
              )
                .map(([label, count]) => `${count}× ${label}`)
                .join(' · ')}
            </span>
          </div>
        )}

        {!compact && spec.materialsSnapshot && spec.materialsSnapshot.length > 0 && (
          <div className="rounded-lg bg-white border border-[#E6D5C3] px-2.5 py-2 text-[10.5px] text-[#52443D]">
            <p className="font-bold text-[#411902] mb-1">
              Ingredient Brands &amp; Layers ({spec.materialsSnapshot.length})
            </p>
            <div className="flex flex-wrap gap-1.5">
              {spec.materialsSnapshot.map((m) => (
                <span
                  key={m.id}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FAF3EA] border border-[#E6D5C3] text-[10px] font-medium text-[#411902]"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                    style={{ backgroundColor: m.swatchColor }}
                  />
                  {m.name} ({m.brandName})
                </span>
              ))}
            </div>
          </div>
        )}

        {spec.chefNotes && (
          <p className="text-[11px] text-[#92400E] bg-[#FEF3C7]/80 border border-[#F59E0B]/30 rounded-lg px-2.5 py-1.5 font-medium">
            <strong>{audience === 'customer' ? 'Special Instructions:' : 'Chef Instructions:'}</strong>{' '}
            {spec.chefNotes}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-0.5">
          {pdfStatus && (
            <span
              className={`text-[10.5px] font-semibold ${
                pdfStatus.ok ? 'text-[#1E6B43]' : 'text-[#B91C1C]'
              }`}
            >
              {pdfStatus.text}
            </span>
          )}
          <button
            type="button"
            disabled={pdfBusy}
            onClick={() => void handleDownloadA4Pdf()}
            className={`inline-flex items-center gap-1.5 rounded-full bg-[#411902] hover:bg-[#5A2405] disabled:opacity-60 text-[#F5D8A8] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              compact ? 'px-2.5 py-1 text-[10px]' : 'px-3.5 py-1.5 text-[11px]'
            }`}
          >
            {pdfBusy ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Download className="w-3 h-3" />
            )}
            <span>
              {pdfBusy
                ? 'Generating A4 PDF...'
                : audience === 'customer'
                  ? 'Download A4 Cake & Bill PDF'
                  : 'Save A4 PDF'}
            </span>
          </button>
        </div>
      </div>

      {/* Full-Resolution Photo Lightbox for Kitchen Chefs */}
      {zoomOpen &&
        activeLightboxSrc &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Cake photo ${spec.lockCode}`}
            onClick={() => setZoomOpen(false)}
            className="fixed inset-0 z-[130] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-3xl bg-white overflow-hidden shadow-2xl border border-[#D7C2B9]"
            >
              <div className="relative h-[52vh] max-h-[480px] bg-[#E2D6BF] shrink-0">
                <img
                  src={activeLightboxSrc}
                  alt={spec.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
                <span className="absolute top-3 left-3 px-3 py-1 rounded-full bg-black/75 text-white font-mono text-xs font-bold">
                  {spec.lockCode}
                </span>
                {hasDualViews && (
                  <div className="absolute bottom-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-0.5 p-0.5 rounded-full bg-[#2C150D]/90 border border-[#C98A1A]/50 shadow-md">
                    <button
                      type="button"
                      onClick={() => setLightboxMode('3d')}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                        lightboxMode === '3d'
                          ? 'bg-[#D4AF37] text-[#231207]'
                          : 'text-[#F5E7CE] hover:text-white'
                      }`}
                    >
                      45° 3D View
                    </button>
                    <button
                      type="button"
                      onClick={() => setLightboxMode('photo')}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                        lightboxMode === 'photo'
                          ? 'bg-[#D4AF37] text-[#231207]'
                          : 'text-[#F5E7CE] hover:text-white'
                      }`}
                    >
                      {spec.aiPhotoUrl ? 'Real Photo' : 'Ref Photo'}
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setZoomOpen(false)}
                  aria-label="Close cake photo lightbox"
                  className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#411902]">
                <div>
                  <p className="font-bold text-sm">{spec.title}</p>
                  <p className="text-[#6E5C53]">
                    Plaque: &ldquo;{spec.inscriptionText}&rdquo; · Frosting {frostHex} · Top{' '}
                    {topHex} · Bottom {bottomHex}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={pdfBusy}
                    onClick={() => void handleDownloadA4Pdf()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#411902] text-[#F5D8A8] font-semibold cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>Save A4 PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoomOpen(false)}
                    className="px-4 py-1.5 rounded-full border border-[#D7C2B9] font-semibold cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
