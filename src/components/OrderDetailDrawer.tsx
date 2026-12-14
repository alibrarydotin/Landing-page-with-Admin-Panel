import { useOms } from '../context/OmsContext';
import { OrderStatus } from '../types/oms';
import { OrderDateTimeBadge } from './OrderDateTimeBadge';
import { StatusBadge } from './StatusBadge';

const NEXT_LABEL: Record<OrderStatus, string | null> = {
  Queued: 'Start Preparing',
  Preparing: 'Mark Ready for Pickup',
  Ready: 'Dispatch Order',
  Delivering: 'Mark Completed',
  Completed: null,
};

export function OrderDetailDrawer() {
  const { selectedOrderId, setSelectedOrderId, orders, outlets, advanceOrderStatus } = useOms();
  if (!selectedOrderId) return null;

  const order = orders.find((o) => o.id === selectedOrderId);
  if (!order) return null;

  const outlet = outlets.find((o) => o.id === order.outletId);
  const nextActionLabel = NEXT_LABEL[order.status];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-light-on-surface/35 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-drawer-title"
    >
      <div className="fixed inset-0" onClick={() => setSelectedOrderId(null)} />
      <aside className="relative w-full max-w-md bg-light-surface-container-lowest border-l border-light-outline-variant/60 h-full shadow-2xl flex flex-col justify-between z-10 overflow-y-auto">
        <div>
          <div className="px-gutter-xl py-gutter-lg bg-light-surface-container-low border-b border-light-outline-variant/60 flex items-center justify-between">
            <div>
              <div className="flex items-center gap-gutter-sm">
                <h2 id="order-drawer-title" className="font-mono text-title-lg text-light-on-surface tabular-nums">
                  {order.id}
                </h2>
                <StatusBadge status={order.status} />
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5 flex flex-wrap items-baseline gap-x-1">
                <span>
                  {order.channel} · {order.fulfillment === 'delivery' ? 'Dry-Ice Delivery' : 'Renukoot Flagship Pickup'} ·
                </span>
                <OrderDateTimeBadge value={order.createdAt} recordId={order.id} />
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedOrderId(null)}
              className="p-1.5 rounded-md text-light-on-surface-variant hover:bg-light-surface-container"
              aria-label="Close order details"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                close
              </span>
            </button>
          </div>

          <div className="p-gutter-xl flex flex-col gap-gutter-xl">
            <div className="rounded-md bg-light-surface-container-low p-gutter-lg flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-light-on-surface-variant">Customer</span>
                {order.promoCode && (
                  <span className="font-mono text-label-sm px-2 py-0.5 rounded bg-success-container text-on-success-container">
                    Promo: {order.promoCode}
                  </span>
                )}
              </div>
              <span className="font-title text-title-md text-light-on-surface">{order.customerName}</span>
              {order.customerPhone && (
                <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                  {order.customerPhone}
                </span>
              )}
              {order.address && (
                <span className="font-body text-body-sm text-light-on-surface mt-1">
                  {order.address}
                </span>
              )}
              <span className="font-body text-body-sm text-light-on-surface-variant mt-1">
                {outlet ? `${outlet.code}: ${outlet.name}` : 'Renukoot Flagship'}
              </span>
            </div>

            <div>
              <h3 className="font-label text-label-md text-light-on-surface-variant mb-3">
                Order Items
              </h3>
              <div className="divide-y divide-light-outline-variant/40 border border-light-outline-variant/50 rounded-md">
                {order.items.map((item, idx) => (
                  <div key={idx} className="px-gutter-lg py-gutter-md flex items-center justify-between gap-2">
                    <div>
                      <p className="font-body text-body-md text-light-on-surface">
                        <span className="font-semibold tabular-nums">{item.qty}×</span> {item.name}
                      </p>
                      {item.notes && (
                        <p className="font-body text-body-sm text-light-on-surface-variant">{item.notes}</p>
                      )}
                    </div>
                    <span className="font-mono text-mono-md text-light-on-surface tabular-nums">
                      ₹{(item.qty * item.unitPrice).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {(order.loyaltyDiscount ?? 0) > 0 && (
              <div className="rounded-md bg-success-container/35 border border-success/30 px-gutter-lg py-gutter-sm flex items-center justify-between text-body-sm text-success font-semibold">
                <span>Scoop Points Redeemed ({order.pointsRedeemed ?? 0} pts)</span>
                <span className="font-mono tabular-nums">
                  −₹{(order.loyaltyDiscount ?? 0).toLocaleString('en-IN')}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between pt-gutter-md border-t border-light-outline-variant/50">
              <div>
                <p className="font-label text-label-sm text-light-on-surface-variant">Payment Method</p>
                <p className="font-body text-body-md text-light-on-surface">{order.paymentMethod}</p>
              </div>
              <div className="text-right">
                <p className="font-label text-label-sm text-light-on-surface-variant">Total Amount</p>
                <p className="font-display text-headline-md text-light-primary tabular-nums">
                  ₹{order.total.toLocaleString('en-IN')}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="p-gutter-xl border-t border-light-outline-variant/60 bg-light-surface-container-low flex items-center justify-between gap-gutter-md">
          <button
            type="button"
            onClick={() => setSelectedOrderId(null)}
            className="px-gutter-lg py-gutter-sm rounded-full border border-light-outline-variant font-label text-label-md text-light-on-surface hover:bg-light-surface-container"
          >
            Close
          </button>
          {nextActionLabel && (
            <button
              type="button"
              onClick={() => advanceOrderStatus(order.id)}
              className="flex-1 px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container transition-colors"
            >
              {nextActionLabel}
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}
