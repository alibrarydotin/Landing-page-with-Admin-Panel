import {
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Copy,
  Download,
  Loader2,
  Lock,
  MessageCircle,
  Package,
  Pencil,
  Phone,
  ShoppingBag,
  Sparkles,
  Store,
  Timer,
  Truck,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { LockedCakeDesign, Order, Outlet, StaffMember, StoreSettings } from '../../types/oms';
import { OrderRecord, STORE_LOCATION, StorefrontRoute } from '../../types/storefront';
import {
  downloadCakeSpecA4Pdf,
  downloadCustomerOrderBillA4Pdf,
} from '../../utils/cakeSpecPdfEngine';
import {
  readSavedCustomerCakeDesigns,
  resolveOrderItemCakeSpec,
} from '../../utils/customerCakeStorage';
import { playOrderLockSound } from '../../utils/kitchenSounds';
import { calculateEarnedPoints } from '../../utils/loyaltyRules';
import { normalizeIndianPhoneForWhatsapp } from '../../utils/occasionCalendar';
import {
  formatEditWindowBadge,
  getEffectiveNowMs,
  getOrderLockState,
} from '../../utils/orderLockTimer';
import { OrderCakeSpecCard } from '../cake/OrderCakeSpecCard';
import { OrderDateTimeBadge } from '../OrderDateTimeBadge';

interface OrderTrackingViewProps {
  orders: OrderRecord[];
  activeOrderId: string | null;
  outlets?: Outlet[];
  settings?: StoreSettings;
  staff?: StaffMember[];
  lockedCakeDesigns?: LockedCakeDesign[];
  isAdminPreview?: boolean;
  onSelectOrder: (orderId: string) => void;
  onSimulateNextStage: (orderId: string) => void;
  onEditOrder?: (order: OrderRecord) => void;
  onNavigate: (route: StorefrontRoute) => void;
}

const DELIVERY_STAGES = [
  { step: 1, title: 'Order Confirmed', desc: 'Received by Renukoot kitchen', icon: CheckCircle2 },
  { step: 2, title: 'Freshly Preparing', desc: 'Scooping & packing chilled tubs', icon: ChefHat },
  { step: 3, title: 'Out for Chilled Delivery', desc: 'Dry-ice insulated rider en route', icon: Truck },
  { step: 4, title: 'Delivered with Smiles', desc: 'Enjoy your One More Scoop treats', icon: Sparkles },
] as const;

const PICKUP_STAGES = [
  { step: 1, title: 'Order Confirmed', desc: 'Queued at Hindalco Mall outlet', icon: CheckCircle2 },
  { step: 2, title: 'Freshly Preparing', desc: 'Waffles & scoops freshly crafted', icon: ChefHat },
  { step: 3, title: 'Ready at Counter', desc: 'Collect from Shop No. 2 counter', icon: Store },
  { step: 4, title: 'Picked Up', desc: 'Completed — thank you for visiting', icon: Sparkles },
] as const;

function buildSyntheticOmsOrder(order: OrderRecord): Order {
  const status =
    order.status ??
    (order.statusStep >= 4
      ? 'Completed'
      : order.statusStep === 3
        ? order.fulfillment === 'pickup'
          ? 'Ready'
          : 'Delivering'
        : order.statusStep === 2
          ? 'Preparing'
          : 'Queued');
  return {
    id: order.id.startsWith('#') ? order.id : `#${order.id}`,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    outletId: order.outletId || 'outlet-01',
    channel: order.channel || 'Website',
    fulfillment: order.fulfillment,
    status,
    paymentMethod: order.paymentMethod,
    total: order.total,
    createdAt: order.createdAt,
    items: [],
    itemsSummary: order.items.map((i) => `${i.qty}× ${i.name}`).join(', '),
    prepMinutesElapsed: 0,
    modifyWindowMinutes: order.modifyWindowMinutes,
    modifyDeadlineIso: order.modifyDeadlineIso,
    modifyLocked: order.modifyLocked,
    modifyLockedAtIso: order.modifyLockedAtIso,
    isMorningPreOrder: order.isMorningPreOrder,
    preOrderOpenAtIso: order.preOrderOpenAtIso,
    preOrderConfirmedAtIso: order.preOrderConfirmedAtIso,
    preOrderConfirmedBy: order.preOrderConfirmedBy,
  };
}

export function OrderTrackingView({
  orders,
  activeOrderId,
  outlets = [],
  settings,
  staff = [],
  lockedCakeDesigns = [],
  isAdminPreview = false,
  onSelectOrder,
  onSimulateNextStage,
  onEditOrder,
  onNavigate,
}: OrderTrackingViewProps) {
  const flagship = outlets[0];
  const flagshipAddress = flagship?.address || STORE_LOCATION.address;
  const activeOrder = orders.find((o) => o.id === activeOrderId) ?? orders[0] ?? null;

  const [nowMs, setNowMs] = useState<number>(() => getEffectiveNowMs());
  const [copiedCashier, setCopiedCashier] = useState(false);
  const [downloadingBill, setDownloadingBill] = useState(false);
  const [billFeedback, setBillFeedback] = useState<string | null>(null);
  const prevLockMapRef = useRef<Record<string, boolean>>({});

  const mergedCakePool = useMemo(() => {
    const localSaved = readSavedCustomerCakeDesigns();
    const seen = new Set<string>();
    const combined: LockedCakeDesign[] = [];
    for (const d of [...lockedCakeDesigns, ...localSaved]) {
      const key = (d.lockCode || d.id).toUpperCase();
      if (!seen.has(key)) {
        seen.add(key);
        combined.push(d);
      }
    }
    return combined;
  }, [lockedCakeDesigns, activeOrder?.id]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(getEffectiveNowMs());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const lockState = useMemo(() => {
    if (!activeOrder) return null;
    return getOrderLockState(buildSyntheticOmsOrder(activeOrder), settings, nowMs);
  }, [activeOrder, settings, nowMs]);

  useEffect(() => {
    if (!activeOrder || !lockState) return;
    const prevLocked = prevLockMapRef.current[activeOrder.id];
    if (prevLocked === false && lockState.isLocked && lockState.reason === 'expired') {
      playOrderLockSound(settings?.newOrderBellVolume ?? 80);
    }
    prevLockMapRef.current[activeOrder.id] = lockState.isLocked;
  }, [activeOrder, lockState, settings?.newOrderBellVolume]);

  // Resolve POS Cashier Name & Mobile Number (independent of Flagship Owner desk number)
  const cashierDesk = useMemo(() => {
    const activeOutletName =
      outlets.find((o) => o.id === activeOrder?.outletId)?.name ?? flagship?.name;
    const outletCashier = staff.find(
      (s) =>
        s.role === 'POS Cashier' &&
        s.active &&
        activeOutletName &&
        s.outletName === activeOutletName
    );
    const anyActiveCashier =
      outletCashier ??
      staff.find((s) => s.role === 'POS Cashier' && s.active) ??
      staff.find((s) => s.role === 'POS Cashier');

    const phone =
      settings?.posCashierPhone?.trim() || anyActiveCashier?.phone?.trim() || '';
    const name =
      settings?.posCashierName?.trim() || anyActiveCashier?.name || 'POS Cashier';
    const waDigits = phone ? normalizeIndianPhoneForWhatsapp(phone) : '';
    const initials = name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('');

    return {
      name,
      phone,
      waDigits,
      avatarUrl: anyActiveCashier?.avatarUrl,
      initials: initials || 'PC',
    };
  }, [staff, outlets, activeOrder?.outletId, flagship?.name, settings?.posCashierName, settings?.posCashierPhone]);

  const handleCopyCashierPhone = async () => {
    if (!cashierDesk.phone) return;
    try {
      await navigator.clipboard.writeText(cashierDesk.phone);
      setCopiedCashier(true);
      window.setTimeout(() => setCopiedCashier(false), 2000);
    } catch {
      // Ignore clipboard failure in constrained contexts
    }
  };

  if (!activeOrder || !lockState) {
    return (
      <div className="py-20 relative z-[1]">
        <div className="max-w-xl mx-auto px-4 text-center flex flex-col items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-[#F9F3EB] border border-[#D7C2B9] text-[#411902] flex items-center justify-center">
            <Package className="w-7 h-7" />
          </div>
          <h1 className="font-display text-3xl font-bold text-[#1D1B17]">
            No Active Orders Yet
          </h1>
          <p className="text-sm text-[#52443D] leading-relaxed">
            Place an order from our handcrafted menu to track kitchen preparation, chilled delivery
            rider progress, or flagship pickup readiness in real time.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('menu')}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-xs font-semibold cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Explore Menu &amp; Order</span>
          </button>
        </div>
      </div>
    );
  }

  const stages = activeOrder.fulfillment === 'pickup' ? PICKUP_STAGES : DELIVERY_STAGES;
  const totalWindowMs = Math.max(1, lockState.totalWindowMinutes) * 60_000;
  const progressPct = lockState.isLocked
    ? 0
    : Math.min(100, Math.max(2, (lockState.remainingMs / totalWindowMs) * 100));
  const isUrgentWindow = !lockState.isLocked && lockState.remainingMs <= 3 * 60_000;

  return (
    <div className="py-12 sm:py-16 relative z-[1]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#A5374F]">
              Live Kitchen &amp; Dispatch Progress
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#1D1B17] mt-1">
              Track Your Order
            </h1>
          </div>

          {isAdminPreview && activeOrder.status !== 'Cancelled' && activeOrder.statusStep < 4 && (
            <button
              type="button"
              onClick={() => onSimulateNextStage(activeOrder.id)}
              className="px-5 py-2.5 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-xs font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Simulate Next Stage →
            </button>
          )}
        </div>

        {/* Order Switcher Pills */}
        {orders.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {orders.slice(0, 8).map((ord) => {
              const selected = ord.id === activeOrder.id;
              return (
                <button
                  key={ord.id}
                  type="button"
                  onClick={() => onSelectOrder(ord.id)}
                  className={`px-4 py-2 rounded-full font-mono text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                    selected
                      ? 'bg-[#411902] text-white border-[#411902]'
                      : 'bg-white text-[#411902] border-[#D7C2B9] hover:bg-[#F9F3EB]'
                  }`}
                >
                  #{ord.id}
                </button>
              );
            })}
          </div>
        )}

        {/* 4-Stage Stepper Card + Live Bill Modify Timer */}
        <section className="rounded-3xl bg-white border border-[#D7C2B9] p-6 sm:p-8 shadow-sm flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#D7C2B9]/55">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-mono text-sm font-bold text-[#411902]">
                  Order #{activeOrder.id}
                </p>
                {activeOrder.lastEditedAtIso && activeOrder.status !== 'Cancelled' && (
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E]">
                    Bill Updated via #OMS
                  </span>
                )}
              </div>
              <p className="text-xs text-[#85746C] mt-0.5 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span className="inline-flex flex-wrap items-baseline gap-x-1">
                  <span>Placed</span>
                  <OrderDateTimeBadge
                    value={activeOrder.createdAt}
                    recordId={activeOrder.id}
                    variant="storefront"
                  />
                  <span>
                    · {activeOrder.fulfillment === 'pickup' ? 'Flagship Pickup' : 'Chilled Delivery'}
                  </span>
                </span>
              </p>
            </div>

            {activeOrder.status === 'Cancelled' ? (
              <span className="text-xs font-semibold px-3 py-1 rounded-full bg-[#FEE2E2] text-[#991B1B] whitespace-nowrap">
                Cancelled · Audit Retained
              </span>
            ) : (
              <span className="text-xs font-semibold px-3 py-1 rounded-full bg-[#F9F3EB] text-[#1E6B43] whitespace-nowrap">
                {stages[activeOrder.statusStep - 1]?.title}
              </span>
            )}
          </div>

          {activeOrder.status === 'Cancelled' ? (
            <div className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-5 text-sm text-[#991B1B] flex flex-col gap-1.5">
              <p className="font-bold">This order/bill was cancelled by the Store Owner.</p>
              {activeOrder.cancelReason && (
                <p className="text-xs">Reason: {activeOrder.cancelReason}</p>
              )}
              <p className="text-xs text-[#7F1D1D]/85">
                Full order history &amp; itemized receipt are retained below for your reference.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              {stages.map((st) => {
                const Icon = st.icon;
                const completed = activeOrder.statusStep > st.step;
                const current = activeOrder.statusStep === st.step;
                return (
                  <div
                    key={st.step}
                    className={`rounded-2xl p-4 border transition-all flex flex-col gap-2.5 ${
                      current
                        ? 'bg-[#411902] text-white border-[#411902] shadow-md'
                        : completed
                          ? 'bg-[#ECFDF5] border-[#1E6B43]/30 text-[#1D1B17]'
                          : 'bg-[#F9F3EB]/60 border-[#D7C2B9]/60 text-[#85746C]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold tabular-nums">
                        0{st.step}
                      </span>
                      <Icon
                        className={`w-5 h-5 ${
                          current
                            ? 'text-[#FEB693]'
                            : completed
                              ? 'text-[#1E6B43]'
                              : 'text-[#85746C]'
                        }`}
                      />
                    </div>
                    <div>
                      <p className="text-sm font-bold">{st.title}</p>
                      <p
                        className={`text-xs mt-0.5 leading-snug ${
                          current ? 'text-white/80' : 'text-[#52443D]'
                        }`}
                      >
                        {st.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Morning Pre-Order Banner */}
          {activeOrder.isMorningPreOrder && activeOrder.status !== 'Cancelled' && (
            !activeOrder.preOrderConfirmedAtIso ? (
              <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <p className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                    <span>🌅 Morning Pre-Order • Call to Confirm</span>
                  </p>
                  <p className="text-xs text-amber-900/85 leading-relaxed">
                    Your online payment is reserved! Our POS Cashier will call you when we open
                    {activeOrder.preOrderOpenAtIso
                      ? ` (${new Date(activeOrder.preOrderOpenAtIso).toLocaleTimeString('en-IN', {
                          hour: 'numeric',
                          minute: '2-digit',
                          hour12: true,
                        })})`
                      : ' tomorrow morning'}{' '}
                    to confirm your delivery/pickup slot. You can edit this order until 25 minutes after opening.
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-300 px-4 py-3 flex items-center gap-2 text-xs font-semibold text-emerald-900">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
                <span>
                  Morning Pre-Order confirmed by {activeOrder.preOrderConfirmedBy || 'POS Cashier'}.
                </span>
              </div>
            )
          )}

          {/* Customer Live Bill-Modify Timer & Auto-Lock Strip */}
          {activeOrder.status !== 'Cancelled' && (
            !lockState.isLocked ? (
              <div
                className={`rounded-2xl border p-4 sm:p-5 flex flex-col gap-3 transition-colors ${
                  isUrgentWindow
                    ? 'bg-[#FFF5EE] border-[#C2410C]/35'
                    : 'bg-[#FFFBF4] border-[#C98A1A]/35'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        isUrgentWindow
                          ? 'bg-[#FFEDD5] text-[#9A3412]'
                          : 'bg-[#FEF3C7] text-[#92400E]'
                      }`}
                    >
                      <Timer className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#1D1B17]">
                        {activeOrder.isMorningPreOrder
                          ? `Edit Order Window Open (${formatEditWindowBadge(lockState, activeOrder.preOrderOpenAtIso)})`
                          : `Edit Order Window Open (${lockState.totalWindowMinutes} min)`}
                      </p>
                      <p className="text-xs text-[#52443D] leading-relaxed mt-0.5">
                        Need to update quantities or notes on{' '}
                        <span className="font-mono font-semibold text-[#411902]">
                          #{activeOrder.id}
                        </span>
                        ? Edit right here or call our POS Cashier before this window locks.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {onEditOrder && (
                      <button
                        type="button"
                        onClick={() => onEditOrder(activeOrder)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Pencil className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Edit Order • {formatEditWindowBadge(lockState, activeOrder.preOrderOpenAtIso)}
                        </span>
                      </button>
                    )}
                    <div
                      className={`px-3.5 py-2 rounded-xl font-mono text-sm font-bold tabular-nums inline-flex items-center gap-1.5 shrink-0 ${
                        isUrgentWindow
                          ? 'bg-[#9A3412] text-white'
                          : 'bg-[#411902] text-white'
                      }`}
                      aria-live="polite"
                    >
                      <Clock className="w-4 h-4 shrink-0 text-[#FEB693]" />
                      <span>{lockState.formattedCountdown} left</span>
                    </div>
                  </div>
                </div>

                <div className="h-1.5 w-full rounded-full bg-[#EFE4D6] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-700 ${
                      isUrgentWindow ? 'bg-[#C2410C]' : 'bg-[#C98A1A]'
                    }`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-[#F9F3EB] border border-[#D7C2B9] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#411902] text-white flex items-center justify-center shrink-0">
                    <Lock className="w-4 h-4 text-[#FEB693]" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#1D1B17]">
                      Order Bill Locked
                    </p>
                    <p className="text-xs text-[#52443D] leading-relaxed mt-0.5">
                      {lockState.reason === 'completed'
                        ? 'Order completed — itemized receipt & history remain available below.'
                        : activeOrder.preOrderConfirmedAtIso
                          ? 'Confirmed by POS Cashier — order is now locked and queued for preparation.'
                          : `${lockState.totalWindowMinutes}-minute edit window ended. Bill total is sealed while live tracking & receipt view remain active.`}
                    </p>
                  </div>
                </div>

                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white border border-[#D7C2B9] font-mono text-xs font-bold text-[#411902] whitespace-nowrap shrink-0">
                  <Lock className="w-3.5 h-3.5 text-[#A5374F]" />
                  <span>Locked · 00:00</span>
                </span>
              </div>
            )
          )}
        </section>

        {/* Receipt & Delivery Details */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Itemized Receipt */}
          <section className="lg:col-span-7 rounded-3xl bg-white border border-[#D7C2B9] p-6 sm:p-7 flex flex-col gap-4">
            {(() => {
              const activeOutlet = outlets.find((o) => o.id === activeOrder.outletId) ?? flagship;
              const syntheticOrder = {
                ...buildSyntheticOmsOrder(activeOrder),
                address: activeOrder.address,
              };
              const billSummary = {
                subtotal: activeOrder.subtotal,
                discountAmount: activeOrder.discountAmount,
                promoCode: activeOrder.promoCode,
                loyaltyDiscount: activeOrder.loyaltyDiscount,
                pointsRedeemed: activeOrder.pointsRedeemed,
                packagingFee: activeOrder.packagingFee,
                total: activeOrder.total,
                paymentMethod: activeOrder.paymentMethod,
                earnedPoints:
                  activeOrder.status !== 'Cancelled' && activeOrder.total > 0
                    ? calculateEarnedPoints(activeOrder.total, settings)
                    : 0,
              };
              const firstCakeEntry = activeOrder.items
                .map((it) => ({
                  item: it,
                  spec: resolveOrderItemCakeSpec(
                    {
                      menuItemId: it.menuItemId,
                      name: it.name,
                      qty: it.qty,
                      unitPrice: it.unitPrice,
                      notes: it.giftNote,
                      customCakeLockCode: it.customCakeLockCode,
                      customCakeSpec: it.customCakeSpec,
                    },
                    mergedCakePool
                  ),
                }))
                .find((x) => Boolean(x.spec));

              const handleDownloadReceiptPdf = async () => {
                if (downloadingBill) return;
                setDownloadingBill(true);
                setBillFeedback(null);
                try {
                  if (firstCakeEntry?.spec) {
                    const res = await downloadCakeSpecA4Pdf(firstCakeEntry.spec, {
                      order: syntheticOrder,
                      outlet: activeOutlet,
                      settings,
                      itemQty: firstCakeEntry.item.qty,
                      itemUnitPrice: firstCakeEntry.item.unitPrice,
                      audience: 'customer',
                      billSummary,
                    });
                    setBillFeedback(
                      res.photoEmbedded
                        ? 'A4 Cake & Bill PDF downloaded!'
                        : 'A4 PDF downloaded!'
                    );
                  } else {
                    await downloadCustomerOrderBillA4Pdf(activeOrder, {
                      outlet: activeOutlet,
                      settings,
                    });
                    setBillFeedback('A4 Bill PDF downloaded!');
                  }
                  window.setTimeout(() => setBillFeedback(null), 3500);
                } catch {
                  setBillFeedback('Could not generate PDF. Please try again.');
                  window.setTimeout(() => setBillFeedback(null), 3500);
                } finally {
                  setDownloadingBill(false);
                }
              };

              return (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-xl font-bold text-[#1D1B17]">
                        Itemized Receipt
                      </h2>
                      {billFeedback && (
                        <p className="text-[11px] font-semibold text-[#1E6B43] mt-0.5">
                          {billFeedback}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={downloadingBill}
                      onClick={() => void handleDownloadReceiptPdf()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#411902] hover:bg-[#5C2E14] disabled:opacity-60 text-[#F5D8A8] text-xs font-semibold shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {downloadingBill ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {downloadingBill
                          ? 'Preparing A4 PDF...'
                          : firstCakeEntry?.spec
                            ? 'Download A4 Cake & Bill PDF'
                            : 'Download A4 Bill PDF'}
                      </span>
                    </button>
                  </div>

                  <div className="flex flex-col divide-y divide-[#D7C2B9]/50">
                    {activeOrder.items.map((item) => {
                      const cakeSpec = resolveOrderItemCakeSpec(
                        {
                          menuItemId: item.menuItemId,
                          name: item.name,
                          qty: item.qty,
                          unitPrice: item.unitPrice,
                          notes: item.giftNote,
                          customCakeLockCode: item.customCakeLockCode,
                          customCakeSpec: item.customCakeSpec,
                        },
                        mergedCakePool
                      );
                      return (
                        <div key={item.cartItemId} className="py-3 flex flex-col gap-2">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#1D1B17]">
                                {item.qty}× {item.name}
                              </p>
                              <p className="text-xs text-[#85746C]">
                                {item.selectedVariant.label}
                                {item.selectedAddons.length > 0
                                  ? ` · + ${item.selectedAddons.map((a) => a.name).join(', ')}`
                                  : ''}
                              </p>
                              {!cakeSpec && item.giftNote && (
                                <p className="text-xs italic text-[#A5374F] mt-0.5 break-words">
                                  Note: &ldquo;{item.giftNote}&rdquo;
                                </p>
                              )}
                            </div>
                            <span className="font-mono text-sm font-semibold text-[#1D1B17] tabular-nums shrink-0">
                              ₹{(item.unitPrice * item.qty).toLocaleString('en-IN')}
                            </span>
                          </div>
                          {cakeSpec && (
                            <OrderCakeSpecCard
                              spec={cakeSpec}
                              order={syntheticOrder}
                              outlet={activeOutlet}
                              settings={settings}
                              itemQty={item.qty}
                              itemUnitPrice={item.unitPrice}
                              audience="customer"
                              billSummary={billSummary}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              );
            })()}

            <div className="pt-3 border-t border-[#D7C2B9] flex flex-col gap-1.5 text-xs text-[#52443D]">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">
                  ₹{activeOrder.subtotal.toLocaleString('en-IN')}
                </span>
              </div>
              {activeOrder.discountAmount > 0 && (
                <div className="flex justify-between text-[#1E6B43] font-semibold">
                  <span>
                    Promo Savings {activeOrder.promoCode ? `(${activeOrder.promoCode})` : ''}
                  </span>
                  <span className="font-mono tabular-nums">
                    −₹{activeOrder.discountAmount.toLocaleString('en-IN')}
                  </span>
                </div>
              )}
              {(activeOrder.loyaltyDiscount ?? 0) > 0 && (
                <div className="flex justify-between text-[#1E6B43] font-semibold">
                  <span>
                    Scoop Points Redeemed ({activeOrder.pointsRedeemed ?? 0} pts)
                  </span>
                  <span className="font-mono tabular-nums">
                    −₹{(activeOrder.loyaltyDiscount ?? 0).toLocaleString('en-IN')}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span>
                  {activeOrder.fulfillment === 'pickup'
                    ? 'Chilled Carry Packing'
                    : 'Dry-Ice Delivery Fee'}
                </span>
                <span className="font-mono tabular-nums">
                  ₹{activeOrder.packagingFee.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#D7C2B9]/55 text-base font-bold text-[#1D1B17]">
                <span>Total ({activeOrder.paymentMethod})</span>
                <span className="font-mono tabular-nums">
                  ₹{activeOrder.total.toLocaleString('en-IN')}
                </span>
              </div>
              {activeOrder.status !== 'Cancelled' && activeOrder.total > 0 && (
                <div className="flex justify-between text-[11px] font-medium text-[#1E6B43]">
                  <span>Scoop Club Points Earned</span>
                  <span className="font-mono font-semibold tabular-nums">
                    +{calculateEarnedPoints(activeOrder.total, settings)} pts
                  </span>
                </div>
              )}
            </div>
          </section>

          {/* Delivery / Pickup & POS Cashier Counter Desk */}
          <section className="lg:col-span-5 rounded-3xl bg-[#F9F3EB] border border-[#D7C2B9] p-6 sm:p-7 flex flex-col justify-between gap-5">
            <div className="flex flex-col gap-4">
              <h2 className="font-display text-xl font-bold text-[#1D1B17]">
                {activeOrder.fulfillment === 'pickup' ? 'Pickup Details' : 'Delivery Details'}
              </h2>
              <div className="flex flex-col gap-3 text-xs text-[#52443D]">
                <div>
                  <span className="text-[#85746C] block">Guest Name</span>
                  <span className="text-sm font-semibold text-[#1D1B17]">
                    {activeOrder.customerName}
                  </span>
                </div>
                <div>
                  <span className="text-[#85746C] block">Contact Phone</span>
                  <span className="font-mono text-sm font-semibold text-[#1D1B17] tabular-nums">
                    {activeOrder.customerPhone || 'Walk-in Guest'}
                  </span>
                </div>
                <div>
                  <span className="text-[#85746C] block">
                    {activeOrder.fulfillment === 'pickup' ? 'Pickup Slot & Outlet' : 'Delivery Address'}
                  </span>
                  <span className="text-sm font-medium text-[#1D1B17] leading-relaxed block mt-0.5">
                    {activeOrder.fulfillment === 'pickup'
                      ? `${activeOrder.pickupSlot || 'Ready in 20 mins'} · ${flagshipAddress}`
                      : activeOrder.address}
                  </span>
                </div>
              </div>
            </div>

            {/* Dedicated POS Cashier Contact Card */}
            <div className="rounded-2xl bg-white border border-[#D7C2B9] p-4 sm:p-5 flex flex-col gap-3.5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#A5374F]">
                  Billing &amp; POS Counter Desk
                </p>
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#F9F3EB] border border-[#D7C2B9]/70 text-[#411902] whitespace-nowrap">
                  POS Cashier
                </span>
              </div>

              <div className="flex items-center gap-3">
                {cashierDesk.avatarUrl ? (
                  <img
                    src={cashierDesk.avatarUrl}
                    alt={cashierDesk.name}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-full object-cover border border-[#D7C2B9] shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-[#411902] text-white flex items-center justify-center font-mono text-xs font-bold shrink-0">
                    {cashierDesk.initials}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#1D1B17] truncate">
                    {cashierDesk.name}
                  </p>
                  {cashierDesk.phone ? (
                    <p className="font-mono text-sm font-bold text-[#411902] tabular-nums mt-0.5">
                      {cashierDesk.phone}
                    </p>
                  ) : (
                    <p className="text-xs text-[#85746C] mt-0.5">
                      POS Cashier number will appear once updated by store counter
                    </p>
                  )}
                </div>
              </div>

              <p className="text-xs text-[#52443D] leading-relaxed">
                {activeOrder.status !== 'Cancelled' && !lockState.isLocked
                  ? 'Call POS Cashier directly to add items on your same #OMS bill, update delivery notes, or check counter status.'
                  : 'Need bill reprint, PDF copy, or delivery assistance? Reach our Billing & POS desk directly.'}
              </p>

              {cashierDesk.phone && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <a
                    href={`tel:${cashierDesk.phone.replace(/\s+/g, '')}`}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                  >
                    <Phone className="w-3.5 h-3.5 shrink-0" />
                    <span>Call POS Cashier</span>
                  </a>

                  {cashierDesk.waDigits && (
                    <a
                      href={`https://wa.me/${cashierDesk.waDigits}?text=${encodeURIComponent(
                        `Hello ${cashierDesk.name}, regarding my order #${activeOrder.id}`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-full border border-[#1E6B43]/35 bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#1E6B43] text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                    >
                      <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>WhatsApp</span>
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleCopyCashierPhone()}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-full border border-[#D7C2B9] bg-[#FAF4EC] hover:bg-[#F3E7D8] text-[#411902] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedCashier ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#1E6B43] shrink-0" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 shrink-0" />
                        <span>Copy No.</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
