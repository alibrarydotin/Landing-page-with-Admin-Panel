import React, { useEffect, useMemo, useState } from 'react';
import {
  Cake,
  CheckCircle2,
  Gift,
  Minus,
  PartyPopper,
  Plus,
  ShoppingBag,
  Sparkles,
  Store,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  Campaign,
  Customer,
  EventDecorItem,
  GiftCatalogItem,
  LandingThemeSettings,
  MenuItem,
  Outlet,
  StoreSettings,
} from '../../types/oms';
import {
  CartItem,
  CustomerProfile,
  LOCAL_AREAS,
  STORE_LOCATION,
} from '../../types/storefront';
import {
  calculateEarnedPoints,
  calculateLoyaltyDiscountRupees,
  clampRedeemPoints,
  computeRedemptionAllowance,
  resolveLoyaltyRules,
} from '../../utils/loyaltyRules';
import { normalizePhoneKey, phonesMatch } from '../../utils/occasionCalendar';
import { OutletOperatingStatus } from '../../utils/outletHours';
import { resolvePickupSlots } from '../../utils/storefrontLists';
import {
  cleanBaseAddress,
  formatDeliveryAddress,
  normalizeServiceAreaLabel,
  validatePromoForCart,
} from '../../utils/storefrontStorage';
import { StoreClosedNoticeCard } from './StoreClosedNoticeCard';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  promoCode: string;
  campaigns: Campaign[];
  profile: CustomerProfile;
  customers?: Customer[];
  settings?: Partial<StoreSettings>;
  serviceAreas?: string[];
  packagingFeeInr?: number;
  outlet?: Outlet | null;
  outletStatus?: OutletOperatingStatus;
  theme?: LandingThemeSettings;
  menuItems?: MenuItem[];
  decorItems?: EventDecorItem[];
  giftItems?: GiftCatalogItem[];
  onClose: () => void;
  onUpdateQty: (cartItemId: string, delta: number) => void;
  onRemoveItem: (cartItemId: string) => void;
  onApplyPromo: (code: string) => void;
  onClearPromo: () => void;
  onPlaceOrder: (payload: {
    fulfillment: 'delivery' | 'pickup';
    pickupSlot?: string;
    customerName: string;
    customerPhone: string;
    address: string;
    rawAddress?: string;
    locality?: string;
    paymentMethod: 'UPI' | 'Card' | 'Cash';
    promoCode?: string;
    discountAmount: number;
    pointsRedeemed: number;
    loyaltyDiscount: number;
    packagingFee: number;
    subtotal: number;
    total: number;
    isMorningPreOrder?: boolean;
    preOrderOpenAtIso?: string;
  }) => void;
  onBrowseMenu: () => void;
}

function CartItemThumbnail({
  src,
  alt,
  kind,
}: {
  src: string;
  alt: string;
  kind: CartItem['kind'];
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const cleanSrc = src.trim();

  if (cleanSrc && failedSrc !== cleanSrc) {
    return (
      <div className="w-[68px] h-[68px] sm:w-[74px] sm:h-[74px] rounded-[12px] overflow-hidden bg-[#F9F3EB] border border-[#D7C2B9]/65 shrink-0">
        <img
          src={cleanSrc}
          alt={alt}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(cleanSrc)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div className="w-[68px] h-[68px] sm:w-[74px] sm:h-[74px] rounded-[12px] bg-[#F9F3EB] border border-[#D7C2B9]/65 flex items-center justify-center text-[#85746C] shrink-0">
      {kind === 'custom-cake' ? (
        <Cake className="w-6 h-6 text-[#A5374F]" />
      ) : kind === 'decor' ? (
        <PartyPopper className="w-6 h-6 text-[#A5374F]" />
      ) : kind === 'gift' ? (
        <Gift className="w-6 h-6 text-[#A5374F]" />
      ) : (
        <ShoppingBag className="w-6 h-6 text-[#85746C]" />
      )}
    </div>
  );
}

export function CartDrawer({
  open,
  items,
  promoCode,
  campaigns,
  profile,
  customers = [],
  settings,
  serviceAreas,
  packagingFeeInr = 30,
  outlet,
  outletStatus,
  theme,
  menuItems = [],
  decorItems = [],
  giftItems = [],
  onClose,
  onUpdateQty,
  onRemoveItem,
  onApplyPromo,
  onClearPromo,
  onPlaceOrder,
  onBrowseMenu,
}: CartDrawerProps) {
  const imageFallbackById = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of menuItems) {
      if (m.image?.trim()) map.set(m.id, m.image.trim());
    }
    for (const d of decorItems) {
      if (d.image?.trim()) map.set(d.id, d.image.trim());
    }
    for (const g of giftItems) {
      if (g.image?.trim()) map.set(g.id, g.image.trim());
    }
    return map;
  }, [menuItems, decorItems, giftItems]);

  const pickupSlotOptions = useMemo(() => resolvePickupSlots(settings), [settings?.pickupSlots]);
  const localityOptions = useMemo(() => {
    const raw =
      Array.isArray(serviceAreas) && serviceAreas.length > 0 ? serviceAreas : [...LOCAL_AREAS];
    return Array.from(new Set(raw.map((a) => normalizeServiceAreaLabel(a))));
  }, [serviceAreas]);

  const [fulfillment, setFulfillment] = useState<'delivery' | 'pickup'>('delivery');
  const [pickupSlot, setPickupSlot] = useState(() => pickupSlotOptions[0] || 'Ready in 20 mins');
  const [promoInput, setPromoInput] = useState(promoCode);
  const [customerName, setCustomerName] = useState(profile.name || '');
  const [customerPhone, setCustomerPhone] = useState(profile.phone || '');
  const [locality, setLocality] = useState(
    normalizeServiceAreaLabel(profile.locality || localityOptions[0])
  );
  const [address, setAddress] = useState(() =>
    cleanBaseAddress(profile.address || '', profile.locality || localityOptions[0])
  );
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'Card' | 'Cash'>('UPI');
  const [redeemPointsEnabled, setRedeemPointsEnabled] = useState(false);
  const [redeemPointsInput, setRedeemPointsInput] = useState(0);
  const [redeemPointsDraft, setRedeemPointsDraft] = useState('');
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  useEffect(() => {
    setPromoInput(promoCode);
  }, [promoCode]);

  useEffect(() => {
    if (profile.name && !customerName) setCustomerName(profile.name);
    if (profile.phone && !customerPhone) setCustomerPhone(profile.phone);
    if (profile.address && !address) {
      setAddress(cleanBaseAddress(profile.address, profile.locality || locality));
    }
    if (profile.locality) setLocality(normalizeServiceAreaLabel(profile.locality));
  }, [profile, customerName, customerPhone, address, locality]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const isOutletOpenForOrders = outletStatus ? outletStatus.isOpen : true;

  // When outlet is closed for the night, force Online Payment (UPI/Card) instead of COD
  useEffect(() => {
    if (!isOutletOpenForOrders && paymentMethod === 'Cash') {
      setPaymentMethod('UPI');
    }
  }, [isOutletOpenForOrders, paymentMethod]);

  if (!open) return null;

  const subtotal = items.reduce((sum, entry) => sum + entry.unitPrice * entry.qty, 0);
  const promoResult = validatePromoForCart(promoCode, items, campaigns);
  const discountAmount = promoResult.valid ? promoResult.discountAmount : 0;
  const deliveryPackagingFee = Math.max(0, packagingFeeInr);
  const pickupPackagingFee = Math.round(deliveryPackagingFee / 2);
  const packagingFee =
    items.length === 0
      ? 0
      : fulfillment === 'pickup'
        ? pickupPackagingFee
        : deliveryPackagingFee;

  // Match available Scoop Points from either entered phone in CRM or active guest profile
  const enteredPhoneKey = normalizePhoneKey(customerPhone);
  const matchedCrmCustomer =
    enteredPhoneKey.length === 10
      ? customers.find((c) => phonesMatch(c.phone, customerPhone)) ?? null
      : null;
  const availablePoints = matchedCrmCustomer ? matchedCrmCustomer.points : profile.scoopPoints;
  const preLoyaltyTotal = Math.max(0, subtotal - discountAmount + packagingFee);
  const loyaltyRules = resolveLoyaltyRules(settings);
  const allowance = computeRedemptionAllowance(
    availablePoints,
    preLoyaltyTotal,
    loyaltyRules
  );
  const maxRedeemablePoints = allowance.maxRedeemablePoints;
  const appliedRedeemPoints =
    redeemPointsEnabled && allowance.eligible
      ? clampRedeemPoints(
          redeemPointsInput || maxRedeemablePoints,
          allowance,
          loyaltyRules
        )
      : 0;
  const loyaltyDiscount = calculateLoyaltyDiscountRupees(
    appliedRedeemPoints,
    loyaltyRules
  );
  const total = Math.max(0, preLoyaltyTotal - loyaltyDiscount);
  const estimatedEarnedPoints = calculateEarnedPoints(total, settings);

  const activePromoCodes = campaigns
    .filter((c) => c.status === 'Active')
    .map((c) => c.offerCode)
    .slice(0, 3);

  const handlePromoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onApplyPromo(promoInput.trim().toUpperCase());
  };

  const handleCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);
    if (!isOutletOpenForOrders && paymentMethod === 'Cash') {
      setCheckoutError(
        'Cash on Delivery (COD) is available during outlet hours. Please select UPI or Card (Online Payment) to reserve your order for tomorrow morning.'
      );
      return;
    }
    if (items.length === 0) return;
    if (!customerName.trim() || !customerPhone.trim()) {
      setCheckoutError('Please enter your name and phone number to confirm your order.');
      return;
    }
    if (fulfillment === 'delivery' && !address.trim()) {
      setCheckoutError('Please enter your delivery house/quarter number or landmark.');
      return;
    }
    const cleanedBase = cleanBaseAddress(address, locality);
    onPlaceOrder({
      fulfillment,
      pickupSlot: fulfillment === 'pickup' ? pickupSlot : undefined,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      address:
        fulfillment === 'pickup'
          ? `${pickupSlot} · ${STORE_LOCATION.address}`
          : formatDeliveryAddress(cleanedBase, locality),
      rawAddress: fulfillment === 'delivery' ? cleanedBase : undefined,
      locality,
      paymentMethod,
      promoCode: promoResult.valid ? promoResult.code : undefined,
      discountAmount,
      pointsRedeemed: appliedRedeemPoints,
      loyaltyDiscount,
      packagingFee,
      subtotal,
      total,
      ...(isOutletOpenForOrders
        ? {}
        : {
            isMorningPreOrder: true,
            preOrderOpenAtIso: outletStatus?.reopenAtIso,
          }),
    });
    setRedeemPointsEnabled(false);
    setRedeemPointsInput(0);
    setRedeemPointsDraft('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Your Celebration Cart"
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end md:items-stretch justify-center md:justify-end"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#FFF8F0] max-h-[90vh] md:max-h-full md:h-full rounded-t-3xl md:rounded-none shadow-2xl border-t md:border-t-0 md:border-l border-[#D7C2B9] flex flex-col oms-safe-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="md:hidden w-10 h-1.5 rounded-full bg-[#D7C2B9] mx-auto mt-2.5 mb-0.5 shrink-0" aria-hidden="true" />
        {/* Header */}
        <div className="px-5 md:px-6 py-3.5 md:py-4 bg-white border-b border-[#D7C2B9]/70 flex items-center justify-between gap-3 shrink-0 rounded-t-3xl md:rounded-none">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#411902] text-white flex items-center justify-center">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#1D1B17]">
                Your Celebration Cart
              </h2>
              <p className="text-[11px] text-[#85746C]">
                Dry-ice insulated chilled packing · Renukoot
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cart drawer"
            className="w-8 h-8 rounded-full hover:bg-[#F3EDE5] flex items-center justify-center text-[#411902] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-5">
          {!isOutletOpenForOrders && outletStatus && outletStatus.state !== 'paused' && (
            <div className="rounded-2xl bg-gradient-to-br from-[#FFF8E8] to-[#FFEFD0] border border-[#D49B3D]/55 px-4 py-3 text-xs text-[#4B2908] leading-relaxed shadow-xs">
              <p className="font-bold text-[#7A3F08] flex items-center gap-1.5 mb-1">
                <span aria-hidden="true">🌅</span>
                <span>Morning Pre-Order Mode Open (24×7 Cart)</span>
              </p>
              <p>
                Opens tomorrow at <strong>{outletStatus.openLabel || '10:30 AM'}</strong>. Add items
                freely and lock your order now via <strong>Online Payment</strong>.
              </p>
            </div>
          )}
          {!isOutletOpenForOrders && outletStatus && outletStatus.state === 'paused' && (
            <StoreClosedNoticeCard
              outlet={outlet}
              status={outletStatus}
              theme={theme}
              compact
            />
          )}
          {items.length === 0 ? (
            <div
              className={`${
                !isOutletOpenForOrders ? 'py-6' : 'py-12'
              } text-center flex flex-col items-center gap-4`}
            >
              <div className="w-16 h-16 rounded-full bg-[#F9F3EB] border border-[#D7C2B9] text-[#411902] flex items-center justify-center">
                <ShoppingBag className="w-7 h-7" />
              </div>
              <div>
                <p className="font-display text-xl font-bold text-[#1D1B17]">
                  Your bag is empty
                </p>
                <p className="text-xs text-[#52443D] mt-1 max-w-xs mx-auto">
                  Add Belgian gelato scoops, sizzling waffles, cold coffees, or party decor kits
                  to check out together.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onBrowseMenu();
                }}
                className="px-6 py-2.5 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-xs font-semibold cursor-pointer"
              >
                Explore Menu
              </button>
            </div>
          ) : (
            <>
              {/* Fulfillment Mode Toggle */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#F3EDE5]">
                <button
                  type="button"
                  onClick={() => setFulfillment('delivery')}
                  className={`py-2 px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    fulfillment === 'delivery'
                      ? 'bg-[#411902] text-white shadow-xs'
                      : 'text-[#52443D]'
                  }`}
                >
                  <Truck className="w-3.5 h-3.5" />
                  <span>Chilled Delivery (₹{deliveryPackagingFee})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFulfillment('pickup')}
                  className={`py-2 px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    fulfillment === 'pickup'
                      ? 'bg-[#411902] text-white shadow-xs'
                      : 'text-[#52443D]'
                  }`}
                >
                  <Store className="w-3.5 h-3.5" />
                  <span>Pickup (₹{pickupPackagingFee})</span>
                </button>
              </div>

              {/* Cart Items */}
              <div className="flex flex-col gap-3">
                {items.map((item) => {
                  const thumbSrc =
                    item.image?.trim() ||
                    item.customCakeSpec?.referenceImageUrl?.trim() ||
                    imageFallbackById.get(item.menuItemId) ||
                    '';
                  return (
                    <div
                      key={item.cartItemId}
                      className="rounded-2xl bg-white border border-[#D7C2B9]/80 p-3 flex items-start gap-3"
                    >
                      <CartItemThumbnail
                        src={thumbSrc}
                        alt={item.name}
                        kind={item.kind}
                      />

                      <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[#1D1B17] leading-snug">
                              {item.name}
                            </p>
                            <p className="text-[11px] text-[#85746C] mt-0.5 leading-snug">
                              {item.kind === 'custom-cake'
                                ? 'Bespoke Cake · '
                                : item.kind === 'decor'
                                  ? 'Party Decor · '
                                  : item.kind === 'gift'
                                    ? 'Gift Box · '
                                    : ''}
                              {item.selectedVariant.label}
                              {item.selectedAddons.length > 0
                                ? ` · + ${item.selectedAddons.map((a) => a.name).join(', ')}`
                                : ''}
                            </p>
                            {item.customCakeLockCode && (
                              <p className="text-[11px] font-mono font-semibold text-[#1E6B43] mt-0.5">
                                Locked Design {item.customCakeLockCode}
                                {item.customCakeSpec?.inscriptionText
                                  ? ` · “${item.customCakeSpec.inscriptionText}”`
                                  : ''}
                              </p>
                            )}
                            {item.giftNote && (
                              <p className="text-[11px] italic text-[#A5374F] mt-0.5 line-clamp-2">
                                Note: &ldquo;{item.giftNote}&rdquo;
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.cartItemId)}
                            aria-label={`Remove ${item.name}`}
                            className="text-[#85746C] hover:text-[#B91C1C] p-1 shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between pt-0.5">
                          <span className="font-mono text-sm font-bold text-[#1D1B17] tabular-nums">
                            ₹{(item.unitPrice * item.qty).toLocaleString('en-IN')}
                          </span>
                          <div className="inline-flex items-center gap-2 rounded-full border border-[#D7C2B9] px-1.5 py-0.5">
                            <button
                              type="button"
                              onClick={() => onUpdateQty(item.cartItemId, -1)}
                              aria-label="Decrease quantity"
                              className="w-6 h-6 rounded-full hover:bg-[#F3EDE5] flex items-center justify-center text-[#411902] cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="font-mono text-xs font-bold w-4 text-center tabular-nums">
                              {item.qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => onUpdateQty(item.cartItemId, 1)}
                              aria-label="Increase quantity"
                              className="w-6 h-6 rounded-full hover:bg-[#F3EDE5] flex items-center justify-center text-[#411902] cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Promo Code Input */}
              <div className="rounded-2xl bg-white border border-[#D7C2B9]/80 p-4 flex flex-col gap-2.5">
                <form onSubmit={handlePromoSubmit} className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="w-3.5 h-3.5 text-[#A5374F] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                      placeholder="Promo code (e.g. SCOOP20)"
                      className="w-full h-9 pl-8 pr-3 rounded-full border border-[#D7C2B9] bg-[#FFF8F0]/50 font-mono text-xs text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                    />
                  </div>
                  {promoCode ? (
                    <button
                      type="button"
                      onClick={() => {
                        setPromoInput('');
                        onClearPromo();
                      }}
                      className="px-4 h-9 rounded-full border border-[#D7C2B9] text-xs font-semibold text-[#52443D] cursor-pointer"
                    >
                      Remove
                    </button>
                  ) : (
                    <button
                      type="submit"
                      className="px-4 h-9 rounded-full bg-[#411902] text-white text-xs font-semibold cursor-pointer"
                    >
                      Apply
                    </button>
                  )}
                </form>

                {promoCode && promoResult.message && (
                  <p
                    className={`text-xs font-medium flex items-center gap-1.5 ${
                      promoResult.valid ? 'text-[#1E6B43]' : 'text-[#A5374F]'
                    }`}
                  >
                    {promoResult.valid && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                    <span>{promoResult.message}</span>
                  </p>
                )}

                {!promoCode && activePromoCodes.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-[#85746C]">Try:</span>
                    {activePromoCodes.map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => {
                          setPromoInput(code);
                          onApplyPromo(code);
                        }}
                        className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-[#F9F3EB] text-[#411902] hover:bg-[#411902] hover:text-white transition-colors cursor-pointer"
                      >
                        {code}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Scoop Club Points Redemption Card */}
              <div className="rounded-2xl bg-white border border-[#1E6B43]/30 p-4 flex flex-col gap-2.5">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#1D1B17] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#1E6B43] shrink-0" />
                      <span>Scoop Club Points</span>
                    </p>
                    <p className="text-[11px] text-[#52443D] mt-0.5 leading-relaxed">
                      {availablePoints > 0 ? (
                        <>
                          Wallet:{' '}
                          <span className="font-mono font-bold text-[#411902] tabular-nums">
                            {availablePoints} pts
                          </span>
                          {allowance.usableBalancePoints > 0 ? (
                            <>
                              {' '}
                              (
                              <span className="font-mono font-bold text-[#1E6B43] tabular-nums">
                                {allowance.usableBalancePoints} pts = ₹{allowance.walletRupeeValue} off
                              </span>
                              {allowance.remainderFromWallet > 0
                                ? ` · ${allowance.remainderFromWallet} pt stays`
                                : ''}
                              )
                            </>
                          ) : null}
                          <span className="block text-[11px] text-[#7A685F] mt-0.5">
                            Rule: {loyaltyRules.redeemPointsPerRupee} pts = ₹1 off · Min{' '}
                            {loyaltyRules.effectiveMinRedeemPoints} pts · Up to{' '}
                            {loyaltyRules.maxBillRedeemPercent}% of bill
                          </span>
                          {!allowance.eligible && allowance.blockedReason && (
                            <span className="block text-[11px] font-medium text-[#92400E] mt-0.5">
                              {allowance.blockedReason}
                            </span>
                          )}
                        </>
                      ) : (
                        `Complete this order to earn +${loyaltyRules.pointsPer100} pts per ₹100 (${loyaltyRules.redeemPointsPerRupee} pts = ₹1 off).`
                      )}
                    </p>
                  </div>

                  {allowance.eligible && maxRedeemablePoints >= loyaltyRules.effectiveMinRedeemPoints && (
                    <button
                      type="button"
                      onClick={() => {
                        if (redeemPointsEnabled) {
                          setRedeemPointsEnabled(false);
                          setRedeemPointsInput(0);
                          setRedeemPointsDraft('');
                        } else {
                          setRedeemPointsEnabled(true);
                          setRedeemPointsInput(maxRedeemablePoints);
                          setRedeemPointsDraft(String(maxRedeemablePoints));
                        }
                      }}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        redeemPointsEnabled
                          ? 'bg-[#1E6B43] text-white border-[#1E6B43]'
                          : 'bg-[#F0FAF4] text-[#1E6B43] border-[#1E6B43]/40 hover:bg-[#1E6B43] hover:text-white'
                      }`}
                    >
                      {redeemPointsEnabled
                        ? `Redeemed −₹${loyaltyDiscount} ✕`
                        : `Redeem −₹${allowance.maxRedeemableRupees}`}
                    </button>
                  )}
                </div>

                {redeemPointsEnabled &&
                  allowance.eligible &&
                  maxRedeemablePoints >= loyaltyRules.effectiveMinRedeemPoints && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#D7C2B9]/50">
                      <div className="flex items-center gap-1.5">
                        {(() => {
                          const halfPts = clampRedeemPoints(
                            Math.floor(maxRedeemablePoints / 2),
                            allowance,
                            loyaltyRules
                          );
                          const presets =
                            halfPts < maxRedeemablePoints
                              ? [
                                  { label: 'Half', pts: halfPts },
                                  { label: 'Max', pts: maxRedeemablePoints },
                                ]
                              : [{ label: 'Max', pts: maxRedeemablePoints }];
                          return presets.map((opt) => (
                            <button
                              key={opt.label}
                              type="button"
                              onClick={() => {
                                setRedeemPointsInput(opt.pts);
                                setRedeemPointsDraft(String(opt.pts));
                              }}
                              className={`px-2.5 py-1 rounded-full font-mono text-[11px] font-semibold border cursor-pointer tabular-nums ${
                                appliedRedeemPoints === opt.pts
                                  ? 'bg-[#1E6B43] text-white border-[#1E6B43]'
                                  : 'bg-[#FFF8F0] text-[#411902] border-[#D7C2B9]'
                              }`}
                            >
                              {opt.label} ({opt.pts} pts)
                            </button>
                          ));
                        })()}
                      </div>
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#52443D]">
                        <span>Custom pts:</span>
                        <input
                          type="number"
                          min={loyaltyRules.effectiveMinRedeemPoints}
                          max={maxRedeemablePoints}
                          step={loyaltyRules.redeemPointsPerRupee}
                          value={redeemPointsDraft}
                          onChange={(e) => {
                            const val = e.target.value;
                            setRedeemPointsDraft(val);
                            const parsed = Math.floor(Number(val));
                            if (
                              val.trim() !== '' &&
                              Number.isFinite(parsed) &&
                              parsed >= loyaltyRules.effectiveMinRedeemPoints
                            ) {
                              setRedeemPointsInput(
                                clampRedeemPoints(parsed, allowance, loyaltyRules)
                              );
                            }
                          }}
                          onBlur={() => {
                            const parsed = Math.floor(Number(redeemPointsDraft));
                            if (
                              redeemPointsDraft.trim() === '' ||
                              !Number.isFinite(parsed) ||
                              parsed < loyaltyRules.effectiveMinRedeemPoints
                            ) {
                              setRedeemPointsInput(appliedRedeemPoints);
                              setRedeemPointsDraft(String(appliedRedeemPoints));
                              return;
                            }
                            const nextClamped = clampRedeemPoints(
                              parsed,
                              allowance,
                              loyaltyRules
                            );
                            setRedeemPointsInput(nextClamped);
                            setRedeemPointsDraft(String(nextClamped));
                          }}
                          className="w-18 px-2.5 py-1.5 rounded-xl border border-[#D7C2B9] bg-[#FFF8F0] font-mono text-[14px] sm:text-sm font-medium text-[#1D1B17] text-right tabular-nums"
                        />
                      </label>
                      {availablePoints - appliedRedeemPoints > 0 && (
                        <p className="w-full text-[11px] text-[#52443D] tabular-nums">
                          Using <span className="font-mono font-semibold">{appliedRedeemPoints} pts</span> (−₹
                          {loyaltyDiscount}) ·{' '}
                          <span className="font-mono font-semibold text-[#411902]">
                            {availablePoints - appliedRedeemPoints} pts
                          </span>{' '}
                          stays in wallet
                        </p>
                      )}
                    </div>
                  )}
              </div>

              {/* Guest Details & Payment Form */}
              <form
                id="oms-cart-checkout-form"
                onSubmit={handleCheckout}
                className="rounded-2xl bg-white border border-[#D7C2B9]/80 p-4 flex flex-col gap-3"
              >
                <p className="text-xs font-bold uppercase tracking-wider text-[#411902]">
                  {fulfillment === 'pickup' ? 'Pickup Details' : 'Delivery Details'}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Your Name *"
                    required
                    className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] text-[14px] sm:text-sm font-medium text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                  />
                  <input
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="WhatsApp / Phone *"
                    required
                    className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] text-[14px] sm:text-sm font-medium text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                  />
                </div>

                {fulfillment === 'pickup' ? (
                  <select
                    value={pickupSlot}
                    onChange={(e) => setPickupSlot(e.target.value)}
                    className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] text-[14px] sm:text-sm font-medium text-[#1D1B17] bg-white focus:outline-none focus:border-[#411902]"
                  >
                    {pickupSlotOptions.map((slot) => (
                      <option key={slot} value={slot}>
                        Pickup Slot: {slot}
                      </option>
                    ))}
                  </select>
                ) : (
                  <>
                    <select
                      value={locality}
                      onChange={(e) => setLocality(e.target.value)}
                      className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] text-[14px] sm:text-sm font-medium text-[#1D1B17] bg-white focus:outline-none focus:border-[#411902]"
                    >
                      {localityOptions.map((area) => (
                        <option key={area} value={area}>
                          Area: {area}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Quarter / House No. & Landmark *"
                      required
                      className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] text-[14px] sm:text-sm font-medium text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                    />
                  </>
                )}

                {!isOutletOpenForOrders && outletStatus && (
                  <div className="rounded-2xl bg-gradient-to-br from-[#FFF8EC] to-[#FFEFD2] border border-[#D49B3D]/60 px-3.5 py-3 text-[11.5px] leading-relaxed text-[#4E2A0B]">
                    <p>
                      We&apos;re currently closed for the night (Opens tomorrow at{' '}
                      <strong>{outletStatus.openLabel || '10:30 AM'}</strong>). You can still place
                      your order via <strong>Online Payment</strong> right now—our POS Cashier will
                      call you tomorrow morning as soon as we open to confirm your delivery/pickup
                      slot!
                    </p>
                  </div>
                )}

                <div className="flex flex-col gap-1.5 pt-1">
                  <span className="text-[11px] font-semibold text-[#52443D]">
                    Payment Mode
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {(['UPI', 'Card', 'Cash'] as const).map((method) => {
                      const codDisabled = !isOutletOpenForOrders && method === 'Cash';
                      return (
                        <button
                          key={method}
                          type="button"
                          disabled={codDisabled}
                          onClick={() => !codDisabled && setPaymentMethod(method)}
                          className={`py-2 rounded-xl text-xs font-semibold border transition-colors ${
                            codDisabled
                              ? 'bg-[#EFE8E1] text-[#9A8980] border-[#D7C2B9]/60 cursor-not-allowed opacity-70'
                              : paymentMethod === method
                                ? 'bg-[#411902] text-white border-[#411902] cursor-pointer'
                                : 'bg-[#FFF8F0] text-[#411902] border-[#D7C2B9] cursor-pointer hover:bg-[#F7ECDD]'
                          }`}
                        >
                          {method === 'Cash' ? 'COD' : method}
                        </button>
                      );
                    })}
                  </div>
                  {!isOutletOpenForOrders && (
                    <p className="text-[10.5px] text-[#8A5A1A] leading-snug">
                      COD is available during outlet hours; use Online Payment to reserve for
                      tomorrow morning.
                    </p>
                  )}
                </div>

                {checkoutError && (
                  <p className="text-xs font-semibold text-[#B91C1C]">{checkoutError}</p>
                )}
              </form>
            </>
          )}
        </div>

        {/* Sticky Checkout Summary Footer */}
        {items.length > 0 && (
          <div className="px-6 py-4 bg-white border-t border-[#D7C2B9]/80 flex flex-col gap-3 shrink-0">
            <div className="flex flex-col gap-1 text-xs text-[#52443D]">
              <div className="flex justify-between">
                <span>Items Subtotal</span>
                <span className="font-mono tabular-nums">
                  ₹{subtotal.toLocaleString('en-IN')}
                </span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-[#1E6B43] font-semibold">
                  <span>Promo ({promoResult.code})</span>
                  <span className="font-mono tabular-nums">
                    −₹{discountAmount.toLocaleString('en-IN')}
                  </span>
                </div>
              )}
              {loyaltyDiscount > 0 && (
                <div className="flex justify-between text-[#1E6B43] font-semibold">
                  <span>Scoop Points ({appliedRedeemPoints} pts)</span>
                  <span className="font-mono tabular-nums">
                    −₹{loyaltyDiscount.toLocaleString('en-IN')}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span>
                  {fulfillment === 'pickup' ? 'Chilled Carry Bag' : 'Dry-Ice Delivery'}
                </span>
                <span className="font-mono tabular-nums">₹{packagingFee}</span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-[#D7C2B9]/55 text-base font-bold text-[#1D1B17]">
                <span>Total Payable</span>
                <span className="font-mono tabular-nums">
                  ₹{total.toLocaleString('en-IN')}
                </span>
              </div>
              {estimatedEarnedPoints > 0 && (
                <div className="flex justify-between text-[11px] text-[#1E6B43] font-medium">
                  <span>You&apos;ll earn after order</span>
                  <span className="font-mono font-semibold tabular-nums">
                    +{estimatedEarnedPoints} pts
                  </span>
                </div>
              )}
            </div>

            {!isOutletOpenForOrders && outletStatus ? (
              <button
                type="submit"
                form="oms-cart-checkout-form"
                className="w-full py-3 px-4 rounded-full bg-gradient-to-r from-[#8C4A0B] to-[#411902] hover:brightness-110 text-white text-sm font-semibold shadow-sm transition-all cursor-pointer text-center"
              >
                Place Morning Pre-Order &amp; Pay Online →
              </button>
            ) : (
              <button
                type="submit"
                form="oms-cart-checkout-form"
                className="w-full py-3 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
              >
                Confirm Order &amp; Track Live →
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
