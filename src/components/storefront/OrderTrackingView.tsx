import {
  CheckCircle2,
  ChefHat,
  Clock,
  MapPin,
  Package,
  Phone,
  ShoppingBag,
  Sparkles,
  Store,
  Truck,
} from 'lucide-react';
import { Outlet } from '../../types/oms';
import { OrderRecord, STORE_LOCATION, StorefrontRoute } from '../../types/storefront';
import { OrderDateTimeBadge } from '../OrderDateTimeBadge';

interface OrderTrackingViewProps {
  orders: OrderRecord[];
  activeOrderId: string | null;
  outlets?: Outlet[];
  isAdminPreview?: boolean;
  onSelectOrder: (orderId: string) => void;
  onSimulateNextStage: (orderId: string) => void;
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

export function OrderTrackingView({
  orders,
  activeOrderId,
  outlets = [],
  isAdminPreview = false,
  onSelectOrder,
  onSimulateNextStage,
  onNavigate,
}: OrderTrackingViewProps) {
  const flagship = outlets[0];
  const flagshipPhone = flagship?.phone || STORE_LOCATION.phone;
  const flagshipAddress = flagship?.address || STORE_LOCATION.address;
  const activeOrder =
    orders.find((o) => o.id === activeOrderId) ?? orders[0] ?? null;

  if (!activeOrder) {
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
              className="px-5 py-2.5 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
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
                  className={`px-4 py-2 rounded-full font-mono text-xs font-semibold border transition-colors cursor-pointer ${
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

        {/* 4-Stage Stepper Card */}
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
                <Clock className="w-3.5 h-3.5" />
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
              <span className="text-xs font-semibold px-3 py-1 rounded-full bg-[#FEE2E2] text-[#991B1B]">
                Cancelled · Audit Retained
              </span>
            ) : (
              <span className="text-xs font-semibold px-3 py-1 rounded-full bg-[#F9F3EB] text-[#1E6B43]">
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
        </section>

        {/* Receipt & Delivery Details */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Itemized Receipt */}
          <section className="lg:col-span-7 rounded-3xl bg-white border border-[#D7C2B9] p-6 sm:p-7 flex flex-col gap-4">
            <h2 className="font-display text-xl font-bold text-[#1D1B17]">
              Itemized Receipt
            </h2>

            <div className="flex flex-col divide-y divide-[#D7C2B9]/50">
              {activeOrder.items.map((item) => (
                <div
                  key={item.cartItemId}
                  className="py-3 flex items-start justify-between gap-3"
                >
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
                    {item.giftNote && (
                      <p className="text-xs italic text-[#A5374F] mt-0.5">
                        Note: &ldquo;{item.giftNote}&rdquo;
                      </p>
                    )}
                  </div>
                  <span className="font-mono text-sm font-semibold text-[#1D1B17] tabular-nums shrink-0">
                    ₹{(item.unitPrice * item.qty).toLocaleString('en-IN')}
                  </span>
                </div>
              ))}
            </div>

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
            </div>
          </section>

          {/* Delivery / Pickup Details Card */}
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
                  <span className="font-mono text-sm font-semibold text-[#1D1B17]">
                    {activeOrder.customerPhone}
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

            <div className="rounded-2xl bg-white border border-[#D7C2B9]/75 p-4 flex flex-col gap-2">
              <p className="text-xs font-bold text-[#411902] flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#A5374F]" />
                <span>Need order assistance?</span>
              </p>
              <a
                href={`tel:${flagshipPhone.replace(/\s+/g, '')}`}
                className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#411902] hover:underline"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Call Flagship Desk · {flagshipPhone}</span>
              </a>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
