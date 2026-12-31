import React, { useMemo, useState } from 'react';
import { CalendarPlus, Check, ChevronRight, Minus, Plus, ShoppingBag, Sparkles, X } from 'lucide-react';
import {
  formatMasterPricingUnit,
} from '../../services/masterCatalogueService';
import {
  CatalogueItemDoc,
  MasterCataloguePageDoc,
  MasterInteractionMode,
} from '../../types/oms';
import { EventEnquiryBasketItem } from '../../types/storefront';

interface CatalogueItemDetailModalProps {
  item: CatalogueItemDoc;
  page?: MasterCataloguePageDoc | null;
  categoryName: string;
  subcategoryName: string;
  onClose: () => void;
  onBackToCatalogue?: () => void;
  onAddToQuickCart?: (payload: {
    item: CatalogueItemDoc;
    qty: number;
    selectedVariantLabel?: string;
    finalUnitPrice: number;
    specialInstructions?: string;
  }) => void;
  onAddToEnquiryBasket: (basketItem: EventEnquiryBasketItem) => void;
}

const FUNCTION_OPTIONS = [
  'Wedding / Reception',
  'Haldi Ceremony',
  'Mehendi Function',
  'Sangeet Night',
  'Engagement / Roka',
  'Birthday Party',
  'Corporate Event',
];

export const CatalogueItemDetailModal: React.FC<CatalogueItemDetailModalProps> = ({
  item,
  page,
  categoryName,
  subcategoryName,
  onClose,
  onBackToCatalogue,
  onAddToQuickCart,
  onAddToEnquiryBasket,
}) => {
  const gallery = useMemo(
    () =>
      Array.from(new Set([item.mainImageUrl, ...(item.galleryImages || [])].filter(Boolean))),
    [item]
  );

  const activeVariants = (item.variants || []).filter((v) => v.active);
  const defaultVariant = activeVariants.find((v) => v.isDefault) || activeVariants[0] || null;
  const activeAddons = (item.addons || []).filter((a) => a.active);

  const [selectedImage, setSelectedImage] = useState(gallery[0] || '');
  const [selectedVariantId, setSelectedVariantId] = useState(defaultVariant?.id || '');
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [qty, setQty] = useState<number>(Math.max(1, item.minQty || 1));
  const [functionPref, setFunctionPref] = useState<string>('Wedding / Reception');
  const [notes, setNotes] = useState('');

  const selectedVariant = activeVariants.find((v) => v.id === selectedVariantId) || null;
  const effectiveUnitPrice = useMemo(() => {
    const base = Number(item.basePrice || 0);
    if (!selectedVariant) return base;
    if (selectedVariant.pricingMode === 'override') {
      return Number(selectedVariant.priceDelta || base);
    }
    return Math.max(0, base + Number(selectedVariant.priceDelta || 0));
  }, [item.basePrice, selectedVariant]);

  const addonsTotal = useMemo(
    () =>
      activeAddons
        .filter((a) => selectedAddonIds.includes(a.id))
        .reduce((sum, a) => sum + Number(a.price || 0), 0),
    [activeAddons, selectedAddonIds]
  );

  const estimatedTotal = effectiveUnitPrice * qty + addonsTotal;

  const effectiveMode: MasterInteractionMode =
    item.interactionMode === 'inherit_page'
      ? page?.defaultInteractionMode || 'event_enquiry'
      : item.interactionMode;

  const handleAddEnquiry = () => {
    const chosenAddons = activeAddons
      .filter((a) => selectedAddonIds.includes(a.id))
      .map((a) => ({ id: a.id, title: a.title, price: a.price, qty: 1 }));

    onAddToEnquiryBasket({
      basketItemId: `eb_${item.id}_${Date.now().toString(36)}`,
      catalogueItemId: item.id,
      pageId: item.pageId,
      pageTitle: page?.title || 'Master Catalogue',
      categoryName,
      subcategoryName,
      title: item.title,
      image: selectedImage || item.mainImageUrl,
      basePrice: item.basePrice,
      selectedVariantId: selectedVariant?.id,
      selectedVariantLabel: selectedVariant?.label,
      selectedAddons: chosenAddons,
      qty,
      unitPrice: effectiveUnitPrice,
      pricingType: item.pricingType,
      unitLabel: formatMasterPricingUnit(item.pricingType, item.unitLabel),
      functionPreference: functionPref,
      specialInstructions: notes.trim() || undefined,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-end md:items-center justify-center p-0 md:p-5">
      <div className="bg-[#FFFDF9] rounded-t-3xl md:rounded-2xl max-w-4xl w-full max-h-[92vh] overflow-hidden shadow-2xl border-t md:border border-[#D7C2B9] flex flex-col oms-safe-bottom">
        <div className="md:hidden w-10 h-1.5 rounded-full bg-[#D7C2B9] mx-auto mt-2.5 mb-0.5 shrink-0" aria-hidden="true" />
        <div className="px-4 md:px-5 py-3.5 border-b border-[#E7D8CD] bg-[#FFF8F0] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <nav
              aria-label="Service breadcrumb"
              className="flex flex-wrap items-center gap-1 text-[11px] font-medium text-[#7D6557] mb-0.5"
            >
              {onBackToCatalogue ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onBackToCatalogue();
                  }}
                  className="hover:text-[#A5374F] transition-colors cursor-pointer"
                >
                  All Collections
                </button>
              ) : (
                <span>All Collections</span>
              )}
              <ChevronRight className="w-3 h-3 text-[#C7B2A5] shrink-0" aria-hidden="true" />
              <span className="truncate max-w-[160px]">{page?.title || 'Master Catalogue'}</span>
              <ChevronRight className="w-3 h-3 text-[#C7B2A5] shrink-0" aria-hidden="true" />
              <span className="truncate max-w-[160px]">{categoryName}</span>
              <ChevronRight className="w-3 h-3 text-[#C7B2A5] shrink-0" aria-hidden="true" />
              <span className="font-semibold text-[#A5374F] truncate max-w-[180px]">{subcategoryName}</span>
            </nav>
            <h2 className="font-headline text-xl font-bold text-[#411902] truncate">
              {item.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white border border-[#D7C2B9] text-[#411902] cursor-pointer"
            aria-label="Close service details"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* Gallery */}
          <div className="md:col-span-5 space-y-3">
            <div className="aspect-[4/3] rounded-xl overflow-hidden bg-[#FFF8F0] border border-[#E7D8CD]">
              {selectedImage ? (
                <img
                  src={selectedImage}
                  alt={item.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xs text-[#6E5B4F]">
                  No preview image
                </div>
              )}
            </div>
            {gallery.length > 1 && (
              <div className="flex flex-wrap gap-2">
                {gallery.map((url, idx) => (
                  <button
                    key={`${url}-${idx}`}
                    type="button"
                    onClick={() => setSelectedImage(url)}
                    className={`w-14 h-14 rounded-lg overflow-hidden border-2 cursor-pointer ${
                      selectedImage === url ? 'border-[#411902]' : 'border-transparent'
                    }`}
                  >
                    <img src={url} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            {(item.specifications || []).length > 0 && (
              <div className="rounded-xl bg-[#FFF8F0] border border-[#E7D8CD] p-3 space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#411902] block">
                  Key Specifications
                </span>
                {item.specifications!.map((sp, i) => (
                  <div key={i} className="flex justify-between text-xs">
                    <span className="text-[#6E5B4F]">{sp.label}</span>
                    <span className="font-semibold text-[#1D1B17]">{sp.value}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Details & Options */}
          <div className="md:col-span-7 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-[#E7D8CD]">
              <div>
                <p className="font-mono text-2xl font-bold text-[#411902] tabular-nums">
                  {item.pricingType === 'custom_quotation'
                    ? 'Custom Quotation'
                    : `₹${effectiveUnitPrice.toLocaleString('en-IN')}`}
                </p>
                <span className="text-xs text-[#6E5B4F]">
                  {formatMasterPricingUnit(item.pricingType, item.unitLabel)} •{' '}
                  {item.gstConfig?.applicable
                    ? `GST ${item.gstConfig.gstRatePercent}% (${item.gstConfig.taxMode})`
                    : 'Zero GST'}
                </span>
              </div>
              <span className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 text-xs font-semibold capitalize">
                {(item.availabilityStatus || 'available').replace('_', ' ')}
              </span>
            </div>

            <p className="text-sm text-[#3F3128] leading-relaxed">
              {item.detailedDescription || item.shortDescription}
            </p>

            {/* Variants */}
            {activeVariants.length > 0 && (
              <div className="space-y-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#411902] block">
                  Select Tier / Option
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {activeVariants.map((v) => {
                    const active = selectedVariant?.id === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedVariantId(v.id)}
                        className={`p-2.5 rounded-xl border text-left text-xs transition cursor-pointer ${
                          active
                            ? 'border-[#411902] bg-[#411902] text-white'
                            : 'border-[#D7C2B9] bg-white text-[#1D1B17] hover:bg-[#FFF8F0]'
                        }`}
                      >
                        <div className="font-semibold">{v.label}</div>
                        <div className="font-mono text-[11px] opacity-85 mt-0.5">
                          {v.priceDelta === 0
                            ? 'Base Rate'
                            : `${v.priceDelta > 0 ? '+' : ''}₹${v.priceDelta.toLocaleString('en-IN')}`}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Add-ons */}
            {activeAddons.length > 0 && (
              <div className="space-y-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#411902] block">
                  Optional Add-Ons
                </span>
                <div className="space-y-1.5">
                  {activeAddons.map((a) => {
                    const checked = selectedAddonIds.includes(a.id);
                    return (
                      <label
                        key={a.id}
                        className={`flex items-center justify-between p-2.5 rounded-xl border text-xs cursor-pointer ${
                          checked
                            ? 'border-[#A5374F] bg-[#FFF2F5]'
                            : 'border-[#E7D8CD] bg-white'
                        }`}
                      >
                        <span className="flex items-center gap-2 font-medium text-[#1D1B17]">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedAddonIds((prev) =>
                                prev.includes(a.id)
                                  ? prev.filter((x) => x !== a.id)
                                  : [...prev, a.id]
                              )
                            }
                          />
                          {a.title}
                        </span>
                        <span className="font-mono font-semibold text-[#411902]">
                          +₹{a.price.toLocaleString('en-IN')}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quantity & Function Preference */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div>
                <label className="block text-xs font-semibold text-[#411902] mb-1">
                  Quantity (Min {item.minQty} • Max {item.maxQty})
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.max(item.minQty || 1, q - 1))}
                    className="p-2 rounded-lg border border-[#D7C2B9] bg-white cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="number"
                    min={item.minQty || 1}
                    max={item.maxQty || 100000}
                    value={qty}
                    onChange={(e) =>
                      setQty(
                        Math.max(
                          item.minQty || 1,
                          Math.min(item.maxQty || 100000, Number(e.target.value) || 1)
                        )
                      )
                    }
                    className="w-24 text-center py-1.5 rounded-lg border border-[#D7C2B9] font-mono text-sm font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.min(item.maxQty || 100000, q + 1))}
                    className="p-2 rounded-lg border border-[#D7C2B9] bg-white cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#411902] mb-1">
                  Preferred Function / Occasion
                </label>
                <select
                  value={functionPref}
                  onChange={(e) => setFunctionPref(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs font-medium"
                >
                  {FUNCTION_OPTIONS.map((fn) => (
                    <option key={fn} value={fn}>
                      {fn}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#411902] mb-1">
                Custom Notes / Color Theme Preference (Optional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Ivory & marigold theme, evening slot at 7 PM..."
                className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] text-xs"
              />
            </div>

            {/* Dual CTA Footer */}
            <div className="pt-3 border-t border-[#E7D8CD] flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-[11px] uppercase tracking-wider text-[#6E5B4F] block">
                  Estimated Value
                </span>
                <span className="font-mono text-xl font-bold text-[#411902] tabular-nums">
                  {item.pricingType === 'custom_quotation'
                    ? 'On Request'
                    : `₹${estimatedTotal.toLocaleString('en-IN')}`}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {(effectiveMode === 'direct_purchase' || effectiveMode === 'both') &&
                  onAddToQuickCart && (
                    <button
                      type="button"
                      onClick={() => {
                        onAddToQuickCart({
                          item,
                          qty,
                          selectedVariantLabel: selectedVariant?.label,
                          finalUnitPrice: effectiveUnitPrice,
                          specialInstructions: notes.trim() || undefined,
                        });
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border-2 border-[#411902] bg-white text-[#411902] text-xs font-bold hover:bg-[#FFF8F0] cursor-pointer"
                    >
                      <ShoppingBag className="w-4 h-4" />
                      Add to Quick Cart
                    </button>
                  )}

                <button
                  type="button"
                  onClick={handleAddEnquiry}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#411902] text-white text-xs font-bold hover:bg-[#5B2606] cursor-pointer shadow-sm"
                >
                  <CalendarPlus className="w-4 h-4" />
                  Add to Event Plan Basket
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
