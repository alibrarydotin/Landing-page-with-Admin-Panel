import { useMemo, useState } from 'react';
import { OrderDateTimeBadge } from '../components/OrderDateTimeBadge';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import { OrderChannel, OrderStatus } from '../types/oms';
import { downloadOrdersA4ReportPdf } from '../utils/pdfReportEngine';

const STATUS_TABS: ('All' | OrderStatus)[] = [
  'All',
  'Queued',
  'Preparing',
  'Ready',
  'Delivering',
  'Completed',
];

const NEXT_ACTION: Record<OrderStatus, string | null> = {
  Queued: 'Step 2: Scooped & Packed',
  Preparing: 'Step 3: Out / Ready',
  Ready: 'Dispatch Order',
  Delivering: 'Step 4: Delivered / Picked Up',
  Completed: null,
};

function getChannelIcon(channel: OrderChannel): string {
  switch (channel) {
    case 'Android App':
      return 'smartphone';
    case 'Website':
      return 'language';
    case 'Walk-in POS':
      return 'point_of_sale';
    default:
      return 'receipt_long';
  }
}

export function OrdersKitchenScreen() {
  const { userProfile } = useAuth();
  const {
    orders,
    outlets,
    selectedOutletId,
    settings,
    advanceOrderStatus,
    setSelectedOrderId,
    setActiveModule,
    showToast,
  } = useOms();

  const [statusFilter, setStatusFilter] = useState<'All' | OrderStatus>('All');
  const [channelFilter, setChannelFilter] = useState<'All' | OrderChannel>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [exportingPdf, setExportingPdf] = useState(false);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (selectedOutletId !== 'all' && o.outletId !== selectedOutletId) return false;
      if (statusFilter !== 'All' && o.status !== statusFilter) return false;
      if (channelFilter !== 'All' && o.channel !== channelFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          o.id.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          o.itemsSummary.toLowerCase().includes(q) ||
          (o.address && o.address.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [orders, selectedOutletId, statusFilter, channelFilter, searchQuery]);

  const scopedOrders = useMemo(
    () => orders.filter((o) => selectedOutletId === 'all' || o.outletId === selectedOutletId),
    [orders, selectedOutletId]
  );

  const statusCounts = useMemo(
    () => ({
      Queued: scopedOrders.filter((o) => o.status === 'Queued').length,
      Preparing: scopedOrders.filter((o) => o.status === 'Preparing').length,
      Ready: scopedOrders.filter((o) => o.status === 'Ready').length,
      Delivering: scopedOrders.filter((o) => o.status === 'Delivering').length,
    }),
    [scopedOrders]
  );

  const activeTickets = filteredOrders.filter((o) => o.status !== 'Completed');

  const handleExportOrdersPdf = async () => {
    setExportingPdf(true);
    try {
      const res = await downloadOrdersA4ReportPdf({
        orders: filteredOrders,
        outlets,
        settings,
        selectedOutletId,
        preparedBy: userProfile?.displayName || 'Store Admin',
      });
      showToast(`Saved Orders & Kitchen A4 PDF: ${res.filename}`);
    } catch {
      showToast('Unable to generate Orders A4 PDF right now');
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="flex flex-col gap-gutter-xl">
      {/* Live Queue Status KPI Strip */}
      <section aria-label="Kitchen Queue Summary" className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        {(
          [
            {
              status: 'Queued' as OrderStatus,
              label: 'New / Queued',
              count: statusCounts.Queued,
              icon: 'hourglass_top',
              tint: 'bg-warning-container text-on-warning-container',
            },
            {
              status: 'Preparing' as OrderStatus,
              label: 'Scooping & Prep',
              count: statusCounts.Preparing,
              icon: 'skillet',
              tint: 'bg-light-secondary-container text-light-on-secondary-container',
            },
            {
              status: 'Ready' as OrderStatus,
              label: 'Ready for Counter',
              count: statusCounts.Ready,
              icon: 'takeout_dining',
              tint: 'bg-success-container text-on-success-container',
            },
            {
              status: 'Delivering' as OrderStatus,
              label: 'Out for Delivery',
              count: statusCounts.Delivering,
              icon: 'local_shipping',
              tint: 'bg-info-container text-on-info-container',
            },
          ] as const
        ).map((tile) => {
          const isSelected = statusFilter === tile.status;
          return (
            <button
              key={tile.status}
              type="button"
              onClick={() => setStatusFilter(isSelected ? 'All' : tile.status)}
              className={`text-left rounded-lg p-gutter-lg border shadow-sm transition-colors flex items-start justify-between gap-2 cursor-pointer ${
                isSelected
                  ? 'bg-light-primary text-light-on-primary border-light-primary'
                  : 'bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant/60 hover:bg-light-surface-container-low'
              }`}
            >
              <div>
                <p
                  className={`font-label text-label-sm ${
                    isSelected ? 'text-light-on-primary-container' : 'text-light-on-surface-variant'
                  }`}
                >
                  {tile.label}
                </p>
                <p className="font-display text-headline-md tabular-nums mt-0.5">{tile.count}</p>
              </div>
              <div
                className={`w-10 h-10 rounded-md flex items-center justify-center shrink-0 ${
                  isSelected ? 'bg-light-on-primary/15 text-light-on-primary' : tile.tint
                }`}
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  {tile.icon}
                </span>
              </div>
            </button>
          );
        })}
      </section>

      {/* Top Action & Filter Bar */}
      <div className="rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-light-outline-variant/60 flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-md bg-light-surface-container-low">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-gutter-md py-gutter-xs rounded-sm font-label text-label-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-gutter-md">
          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value as 'All' | OrderChannel)}
            aria-label="Filter by order channel"
            className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-label text-label-md text-light-on-surface"
          >
            <option value="All">All Channels</option>
            <option value="Android App">Android App</option>
            <option value="Website">Website</option>
            <option value="Walk-in POS">Walk-in POS</option>
          </select>

          <div className="relative">
            <span
              className="material-symbols-outlined text-title-md text-light-outline absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ID, guest, locality..."
              className="pl-9 pr-3 py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md text-light-on-surface w-56 focus:outline-none focus:ring-2 focus:ring-light-primary"
            />
          </div>

          <button
            type="button"
            disabled={exportingPdf}
            onClick={handleExportOrdersPdf}
            className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-sm rounded-full border border-light-primary/40 bg-light-surface-container-low text-light-primary font-label text-label-md hover:bg-light-primary hover:text-light-on-primary transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              picture_as_pdf
            </span>
            <span>{exportingPdf ? 'Exporting A4...' : 'Export Orders A4 PDF'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveModule('pos')}
            className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-full bg-light-secondary text-light-on-secondary font-label text-label-md hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              add
            </span>
            <span>New POS Order</span>
          </button>
        </div>
      </div>

      {/* Live Kitchen Tickets Grid */}
      {activeTickets.length > 0 && (
        <section aria-label="Active Kitchen Tickets" className="flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-md bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  skillet
                </span>
              </div>
              <h2 className="font-title text-title-lg text-light-on-surface">
                Active Kitchen &amp; Dispatch Queue ({activeTickets.length})
              </h2>
            </div>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Synced with storefront 4-stage live order tracker (#tracking)
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-lg">
            {activeTickets.map((order) => {
              const outlet = outlets.find((o) => o.id === order.outletId);
              const nextBtn = NEXT_ACTION[order.status];
              return (
                <article
                  key={order.id}
                  className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col justify-between gap-gutter-md"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-9 h-9 rounded-md bg-light-surface-container-low text-light-primary flex items-center justify-center shrink-0">
                          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                            {getChannelIcon(order.channel)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedOrderId(order.id)}
                          className="font-mono text-title-md text-light-primary hover:underline tabular-nums truncate cursor-pointer"
                        >
                          {order.id}
                        </button>
                      </div>
                      <StatusBadge status={order.status} />
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface-variant mb-1 flex flex-wrap items-baseline gap-x-1">
                      <span>
                        {order.channel} · {order.fulfillment === 'delivery' ? 'Dry-Ice Delivery' : 'Renukoot Pickup'} ·
                      </span>
                      <OrderDateTimeBadge value={order.createdAt} recordId={order.id} />
                      {selectedOutletId === 'all' && outlet ? <span>· {outlet.code}</span> : null}
                    </p>
                    {order.address && (
                      <p className="font-body text-body-sm text-light-secondary mb-2 flex items-center gap-1 truncate">
                        <span className="material-symbols-outlined text-body-md shrink-0" aria-hidden="true">
                          location_on
                        </span>
                        <span className="truncate">{order.address}</span>
                      </p>
                    )}
                    <div className="flex items-center justify-between mb-2">
                      <p className="font-title text-title-md text-light-on-surface flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-body-lg text-light-on-surface-variant" aria-hidden="true">
                          person
                        </span>
                        <span>{order.customerName}</span>
                      </p>
                      {order.promoCode && (
                        <span className="font-mono text-label-sm px-2 py-0.5 rounded bg-success-container text-on-success-container">
                          {order.promoCode}
                        </span>
                      )}
                    </div>
                    <ul className="divide-y divide-light-outline-variant/30 border-t border-b border-light-outline-variant/30 py-1">
                      {order.items.map((it, idx) => (
                        <li
                          key={idx}
                          className="py-1.5 flex items-center justify-between font-body text-body-md text-light-on-surface"
                        >
                          <span>
                            <strong className="tabular-nums">{it.qty}×</strong> {it.name}
                          </span>
                          <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                            ₹{(it.qty * it.unitPrice).toLocaleString('en-IN')}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex items-center justify-between gap-gutter-md pt-1">
                    <span className="font-mono text-title-md text-light-on-surface tabular-nums">
                      ₹{order.total.toLocaleString('en-IN')}
                    </span>
                    <div className="flex items-center gap-gutter-sm">
                      <button
                        type="button"
                        onClick={() => setSelectedOrderId(order.id)}
                        className="px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low"
                      >
                        Details
                      </button>
                      {nextBtn && (
                        <button
                          type="button"
                          onClick={() => advanceOrderStatus(order.id)}
                          className="px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container transition-colors whitespace-nowrap"
                        >
                          {nextBtn}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Full Order Ledger Table */}
      <section aria-label="All Orders Ledger" className="flex flex-col gap-gutter-md">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-md bg-light-surface-container-low text-light-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              receipt_long
            </span>
          </div>
          <h2 className="font-title text-title-lg text-light-on-surface">
            Order Ledger ({filteredOrders.length})
          </h2>
        </div>

        {filteredOrders.length === 0 ? (
          <div className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 text-center flex flex-col items-center gap-gutter-md">
            <span className="material-symbols-outlined text-display-md text-light-outline" aria-hidden="true">
              receipt_long
            </span>
            <p className="font-title text-title-md text-light-on-surface">No orders match current filters</p>
            <button
              type="button"
              onClick={() => {
                setStatusFilter('All');
                setChannelFilter('All');
                setSearchQuery('');
              }}
              className="px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-md"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant/60">
                <tr>
                  <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-variant">
                    Order ID
                  </th>
                  <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-variant">
                    Channel &amp; Mode
                  </th>
                  <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-variant">
                    Customer
                  </th>
                  <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-variant">
                    Items
                  </th>
                  <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-variant">
                    Total
                  </th>
                  <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-variant">
                    Status
                  </th>
                  <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-variant text-right">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant/40">
                {filteredOrders.map((order) => {
                  const nextBtn = NEXT_ACTION[order.status];
                  return (
                    <tr
                      key={order.id}
                      onClick={() => setSelectedOrderId(order.id)}
                      className="hover:bg-light-surface-bright transition-colors cursor-pointer"
                    >
                      <td className="px-gutter-lg py-gutter-md font-mono text-mono-md text-light-on-surface tabular-nums whitespace-nowrap">
                        {order.id}
                      </td>
                      <td className="px-gutter-lg py-gutter-md font-body text-body-md text-light-on-surface-variant whitespace-nowrap">
                        {order.channel} · {order.fulfillment === 'delivery' ? 'Delivery' : 'Pickup'}
                      </td>
                      <td className="px-gutter-lg py-gutter-md font-body text-body-md text-light-on-surface whitespace-nowrap">
                        {order.customerName}
                      </td>
                      <td className="px-gutter-lg py-gutter-md font-body text-body-md text-light-on-surface-variant">
                        {order.itemsSummary}
                      </td>
                      <td className="px-gutter-lg py-gutter-md font-body text-body-md text-light-on-surface tabular-nums whitespace-nowrap">
                        ₹{order.total.toLocaleString('en-IN')}
                      </td>
                      <td className="px-gutter-lg py-gutter-md whitespace-nowrap">
                        <StatusBadge status={order.status} />
                      </td>
                      <td
                        className="px-gutter-lg py-gutter-md text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {nextBtn ? (
                          <button
                            type="button"
                            onClick={() => advanceOrderStatus(order.id)}
                            className="px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container"
                          >
                            {nextBtn}
                          </button>
                        ) : (
                          <span className="font-label text-label-sm text-light-outline">Archived</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
