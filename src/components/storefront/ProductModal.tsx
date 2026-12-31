import { useEffect, useMemo, useState } from 'react';
import { Check, Minus, Plus, X } from 'lucide-react';
import { MenuItem } from '../../types/oms';
import { CartAddonSelection, CartItem, ProductVariantOption } from '../../types/storefront';
import { getMenuVariants } from '../../utils/storefrontStorage';
import { MenuThumbnail } from '../MenuThumbnail';

interface ProductModalProps {
  item: MenuItem | null;
  onClose: () => void;
  onAddConfiguredItem: (cartItem: CartItem) => void;
}

export function ProductModal({ item, onClose, onAddConfiguredItem }: ProductModalProps) {
  const variants = useMemo(() => (item ? getMenuVariants(item) : []), [item]);
  const [selectedVariant, setSelectedVariant] = useState<ProductVariantOption>(
    () => variants[0] ?? { label: 'Standard', priceDelta: 0 }
  );
  const [selectedAddons, setSelectedAddons] = useState<CartAddonSelection[]>([]);
  const [giftNote, setGiftNote] = useState('');
  const [qty, setQty] = useState(1);

  useEffect(() => {
    if (!item) return;
    const nextVariants = getMenuVariants(item);
    setSelectedVariant(nextVariants[0] ?? { label: 'Standard', priceDelta: 0 });
    setSelectedAddons([]);
    setGiftNote('');
    setQty(1);
  }, [item]);

  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  if (!item) return null;

  const addonsList = item.addons ?? [];
  const addonsUnitSum = selectedAddons.reduce((s, a) => s + a.price, 0);
  const unitPrice = item.price + selectedVariant.priceDelta + addonsUnitSum;
  const lineTotal = unitPrice * qty;

  const toggleAddon = (addon: { name: string; price: number }) => {
    setSelectedAddons((prev) =>
      prev.some((a) => a.name === addon.name)
        ? prev.filter((a) => a.name !== addon.name)
        : [...prev, addon]
    );
  };

  const handleConfirm = () => {
    const addonKey = selectedAddons
      .map((a) => a.name)
      .sort()
      .join('|');
    const noteClean = giftNote.trim().slice(0, 60);
    const cartItemId = `${item.id}::${selectedVariant.label}::${addonKey}::${noteClean}`;

    onAddConfiguredItem({
      cartItemId,
      menuItemId: item.id,
      name: item.name,
      category: item.category,
      image: item.image,
      basePrice: item.price,
      selectedVariant,
      selectedAddons,
      giftNote: noteClean || undefined,
      qty,
      unitPrice,
      kind: 'menu',
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Customise ${item.name}`}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end md:items-center justify-center p-0 md:p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#FFF8F0] border-t md:border border-[#D7C2B9] rounded-t-3xl md:rounded-3xl max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-2xl flex flex-col oms-safe-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Image Banner */}
        <div className="relative h-52 sm:h-60 bg-[#F9F3EB] shrink-0 overflow-hidden rounded-t-3xl">
          <MenuThumbnail item={item} className="w-full h-full" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product modal"
            className="absolute top-3.5 right-3.5 w-9 h-9 rounded-full bg-white/95 text-[#411902] shadow-md flex items-center justify-center hover:bg-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-6 flex flex-col gap-5">
          <div>
            <p className="text-xs font-semibold text-[#A5374F]">
              {item.category}
              {item.dietary.length > 0 && (
                <>
                  <span className="text-[#85746C] mx-1.5">·</span>
                  <span className="text-[#85746C]">{item.dietary.join(' · ')}</span>
                </>
              )}
            </p>
            <h2 className="font-display text-2xl font-bold text-[#1D1B17] mt-1">
              {item.name}
            </h2>
            <p className="text-xs sm:text-sm text-[#52443D] mt-1 leading-relaxed">
              {item.description}
            </p>
          </div>

          {/* Size / Portion Variant Selector */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#411902]">
              Select Portion / Size
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {variants.map((variant) => {
                const active = selectedVariant.label === variant.label;
                return (
                  <button
                    key={variant.label}
                    type="button"
                    onClick={() => setSelectedVariant(variant)}
                    className={`p-3 rounded-xl border text-left flex items-center justify-between gap-2 transition-all cursor-pointer ${
                      active
                        ? 'bg-[#411902] text-white border-[#411902]'
                        : 'bg-white text-[#1D1B17] border-[#D7C2B9] hover:border-[#411902]/60'
                    }`}
                  >
                    <span className="text-xs font-semibold">{variant.label}</span>
                    <span
                      className={`font-mono text-xs font-bold tabular-nums ${
                        active ? 'text-[#FEB693]' : 'text-[#52443D]'
                      }`}
                    >
                      {variant.priceDelta > 0
                        ? `+₹${variant.priceDelta}`
                        : `₹${item.price}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Multi-Select Add-ons */}
          {addonsList.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#411902]">
                Artisanal Add-ons (Optional)
              </span>
              <div className="flex flex-col gap-1.5">
                {addonsList.map((addon) => {
                  const active = selectedAddons.some((a) => a.name === addon.name);
                  return (
                    <button
                      key={addon.name}
                      type="button"
                      onClick={() => toggleAddon(addon)}
                      className={`px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#F9F3EB] border-[#411902]'
                          : 'bg-white border-[#D7C2B9]/80 hover:border-[#D7C2B9]'
                      }`}
                    >
                      <span className="flex items-center gap-2 text-xs font-medium text-[#1D1B17]">
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center border ${
                            active
                              ? 'bg-[#411902] border-[#411902] text-white'
                              : 'border-[#D7C2B9]'
                          }`}
                        >
                          {active && <Check className="w-3 h-3" />}
                        </span>
                        <span>{addon.name}</span>
                      </span>
                      <span className="font-mono text-xs font-semibold text-[#52443D] tabular-nums">
                        +₹{addon.price}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Gift / Plaque Note (Max 60 chars) */}
          <label className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#411902]">
              <span>Gift / Cake Plaque Note (Optional)</span>
              <span className="font-mono text-[11px] font-normal text-[#85746C] tabular-nums">
                {giftNote.length}/60
              </span>
            </div>
            <input
              type="text"
              maxLength={60}
              value={giftNote}
              onChange={(e) => setGiftNote(e.target.value)}
              placeholder="e.g. Happy Birthday Ananya! / Less sugar please"
              className="h-10 px-3.5 rounded-xl border border-[#D7C2B9] bg-white text-sm text-[#1D1B17] focus:outline-none focus:border-[#411902]"
            />
          </label>

          {/* Footer Qty Stepper + Add to Cart */}
          <div className="pt-3 border-t border-[#D7C2B9]/70 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-3">
            <div className="inline-flex items-center gap-1 sm:gap-2 rounded-full border border-[#D7C2B9] bg-white px-1.5 sm:px-2 py-1 shrink-0">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="w-7 h-7 rounded-full hover:bg-[#F3EDE5] flex items-center justify-center text-[#411902] cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono text-sm font-bold w-5 sm:w-6 text-center tabular-nums">
                {qty}
              </span>
              <button
                type="button"
                onClick={() => setQty((q) => Math.min(20, q + 1))}
                aria-label="Increase quantity"
                className="w-7 h-7 rounded-full hover:bg-[#F3EDE5] flex items-center justify-center text-[#411902] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleConfirm}
              className="flex-1 min-w-[168px] py-2.5 sm:py-3 px-4 sm:px-6 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors cursor-pointer font-mono tabular-nums whitespace-nowrap text-center"
            >
              Add to Cart · ₹{lineTotal.toLocaleString('en-IN')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
