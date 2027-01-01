import { useEffect, useMemo, useRef, useState } from 'react';
import { Lock, Timer, Volume2 } from 'lucide-react';
import { OrderDateTimeBadge } from '../components/OrderDateTimeBadge';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import { Customer, NewOrderBellSound, Order, OrderChannel, OrderStatus } from '../types/oms';
import {
  NEW_ORDER_BELL_OPTIONS,
  normalizeBellVolumePercent,
  playNewOrderBell,
  playOrderLockSound,
} from '../utils/kitchenSounds';
import {
  formatEditWindowBadge,
  getEffectiveNowMs,
  getOrderLockState,
} from '../utils/orderLockTimer';
import { OrderCakeSpecCard } from '../components/cake/OrderCakeSpecCard';
import {
  buildCatalogImageLookup,
  OrderItemThumbnail,
  resolveOrderItemImage,
} from '../components/OrderItemThumbnail';
import { resolveOrderItemCakeSpec } from '../utils/customerCakeStorage';
import { downloadOrdersA4ReportPdf } from '../utils/pdfReportEngine';

const STATUS_TABS: ('All' | OrderStatus)[] = [
  'All',
  'Queued',
  'Preparing',
  'Ready',
  'Delivering',
  'Completed',
  'Cancelled',
];

const STATUS_PRIORITY: Record<OrderStatus, number> = {
  Queued: 0,
  Preparing: 1,
  Ready: 2,
  Delivering: 3,
  Completed: 4,
  Cancelled: 5,
};

const STAGE_STYLES: Record<
  Exclude<OrderStatus, 'Completed' | 'Cancelled'>,
  {
    shortTitle: string;
    headerGrad: string;
    cardBg: string;
    cardBorder: string;
    progressBar: string;
    ctaClass: string;
    kpiTint: string;
    kpiActiveBg: string;
    laneBg: string;
    icon: string;
  }
> = {
  Queued: {
    shortTitle: 'NEW ORDER',
    headerGrad: 'from-[#9F1239] via-[#B41440] to-[#881337]',
    cardBg: 'bg-[#FFF9FA]',
    cardBorder: 'border-[#FDA4AF]',
    progressBar: 'bg-[#BE123C]',
    ctaClass: 'bg-[#9F1239] hover:bg-[#881337] text-white',
    kpiTint: 'bg-[#FFE4E6] text-[#9F1239]',
    kpiActiveBg: 'bg-[#9F1239] text-white border-[#9F1239]',
    laneBg: 'bg-[#FFF5F7] border-[#FDA4AF]/70',
    icon: 'notifications_active',
  },
  Preparing: {
    shortTitle: 'IN KITCHEN',
    headerGrad: 'from-[#92400E] via-[#B45309] to-[#78350F]',
    cardBg: 'bg-[#FFFDF7]',
    cardBorder: 'border-[#FCD34D]',
    progressBar: 'bg-[#D97706]',
    ctaClass: 'bg-[#B45309] hover:bg-[#92400E] text-white',
    kpiTint: 'bg-[#FEF3C7] text-[#92400E]',
    kpiActiveBg: 'bg-[#B45309] text-white border-[#B45309]',
    laneBg: 'bg-[#FFFBF2] border-[#FCD34D]/75',
    icon: 'skillet',
  },
  Ready: {
    shortTitle: 'READY',
    headerGrad: 'from-[#065F46] via-[#047857] to-[#064E3B]',
    cardBg: 'bg-[#F7FDFB]',
    cardBorder: 'border-[#6EE7B7]',
    progressBar: 'bg-[#059669]',
    ctaClass: 'bg-[#047857] hover:bg-[#065F46] text-white',
    kpiTint: 'bg-[#D1FAE5] text-[#065F46]',
    kpiActiveBg: 'bg-[#047857] text-white border-[#047857]',
    laneBg: 'bg-[#F2FBF7] border-[#6EE7B7]/75',
    icon: 'takeout_dining',
  },
  Delivering: {
    shortTitle: 'ON THE WAY',
    headerGrad: 'from-[#1E40AF] via-[#1D4ED8] to-[#1E3A8A]',
    cardBg: 'bg-[#F7FAFF]',
    cardBorder: 'border-[#93C5FD]',
    progressBar: 'bg-[#2563EB]',
    ctaClass: 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white',
    kpiTint: 'bg-[#DBEAFE] text-[#1E40AF]',
    kpiActiveBg: 'bg-[#1D4ED8] text-white border-[#1D4ED8]',
    laneBg: 'bg-[#F3F8FF] border-[#93C5FD]/75',
    icon: 'local_shipping',
  },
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

function normalizePhone10(raw?: string): string {
  const digits = (raw ?? '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function findMatchedCustomer(order: Order, customers: Customer[]): Customer | undefined {
  const orderPhone = normalizePhone10(order.customerPhone);
  if (orderPhone.length === 10) {
    const byPhone = customers.find((c) => normalizePhone10(c.phone) === orderPhone);
    if (byPhone) return byPhone;
  }
  const cleanName = order.customerName.trim().toLowerCase();
  if (cleanName && cleanName !== 'walk-in guest') {
    return customers.find((c) => c.name.trim().toLowerCase() === cleanName);
  }
  return undefined;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'OM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getNextStepForOrder(
  order: Order
): { label: string; targetStatus: OrderStatus } | null {
  switch (order.status) {
    case 'Queued':
      return { label: 'Accept & Start Prep →', targetStatus: 'Preparing' };
    case 'Preparing':
      return {
        label: order.fulfillment === 'delivery' ? 'Mark Ready →' : 'Mark Ready (Pickup) →',
        targetStatus: 'Ready',
      };
    case 'Ready':
      return order.fulfillment === 'delivery'
        ? { label: 'Dispatch Rider →', targetStatus: 'Delivering' }
        : { label: 'Hand Over & Done ✓', targetStatus: 'Completed' };
    case 'Delivering':
      return { label: 'Mark Delivered ✓', targetStatus: 'Completed' };
    default:
      return null;
  }
}

function CustomerMiniAvatar({
  name,
  avatarUrl,
  size = 'md',
}: {
  name: string;
  avatarUrl?: string;
  size?: 'sm' | 'md';
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [avatarUrl]);

  const dim = size === 'sm' ? 'w-7 h-7 text-[10px]' : 'w-9 h-9 text-xs';

  if (avatarUrl && !failed) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${dim} rounded-full object-cover border border-[#D7C2B9] shrink-0 bg-[#F9F1E6]`}
      />
    );
  }

  return (
    <div
      className={`${dim} rounded-full bg-[#F5ECE1] border border-[#D7C2B9] text-[#411902] font-display font-bold flex items-center justify-center shrink-0`}
    >
      {getInitials(name)}
    </div>
  );
}

export function OrdersKitchenScreen() {
  const { userProfile } = useAuth();
  const {
    orders,
    outlets,
    customers,
    lockedCakeDesigns,
    menuItems,
    decorItems,
    giftItems,
    selectedOutletId,
    selectedOrderId,
    settings,
    advanceOrderStatus,
    setSelectedOrderId,
    setPosTargetOrderId,
    setPosTargetMode,
    setActiveModule,
    updateSettings,
    showToast,
  } = useOms();

  const itemImageLookup = useMemo(
    () => buildCatalogImageLookup(menuItems, decorItems, giftItems),
    [menuItems, decorItems, giftItems]
  );

  const [statusFilter, setStatusFilter] = useState<'All' | OrderStatus>('All');
  const [channelFilter, setChannelFilter] = useState<'All' | OrderChannel>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'priority' | 'board'>('priority');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [bellMenuOpen, setBellMenuOpen] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [justArrivedIds, setJustArrivedIds] = useState<string[]>([]);
  const [nowMs, setNowMs] = useState(() => getEffectiveNowMs());

  const activeBellSound: NewOrderBellSound = settings.newOrderBellSound ?? 'dual-chime';
  const activeBellVolume = normalizeBellVolumePercent(settings.newOrderBellVolume);
  const [draftBellVolume, setDraftBellVolume] = useState<number>(activeBellVolume);

  useEffect(() => {
    setDraftBellVolume(activeBellVolume);
  }, [activeBellVolume]);

  const seenOrderIdsRef = useRef<Set<string> | null>(null);
  const openModifyIdsRef = useRef<Set<string>>(new Set());
  const lockSoundedIdsRef = useRef<Set<string>>(new Set());
  const bellPopoverRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const wasDrawerOpenRef = useRef(false);

  // Immediately focus Search ID / guest / phone input when opening Orders & Kitchen Display
  useEffect(() => {
    const focusSearch = () => {
      searchInputRef.current?.focus({ preventScroll: true });
    };
    const rafId = window.requestAnimationFrame(focusSearch);
    const timerId = window.setTimeout(focusSearch, 80);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  }, []);

  // Restore focus to search input when closing the Order Detail Drawer
  useEffect(() => {
    if (selectedOrderId) {
      wasDrawerOpenRef.current = true;
    } else if (wasDrawerOpenRef.current) {
      wasDrawerOpenRef.current = false;
      const rafId = window.requestAnimationFrame(() => {
        searchInputRef.current?.focus({ preventScroll: true });
      });
      return () => window.cancelAnimationFrame(rafId);
    }
  }, [selectedOrderId]);

  // Live 1-second timer tick & pleasant auto-lock chime when an active order's window hits 00:00
  useEffect(() => {
    const tickId = window.setInterval(() => {
      setNowMs(getEffectiveNowMs());
    }, 1000);
    return () => window.clearInterval(tickId);
  }, []);

  useEffect(() => {
    if (!bellMenuOpen) return;
    const handleClickOutside = (ev: MouseEvent) => {
      if (bellPopoverRef.current && !bellPopoverRef.current.contains(ev.target as Node)) {
        setBellMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [bellMenuOpen]);

  useEffect(() => {
    const nextOpenIds = new Set<string>();
    const newlyExpiredIds: string[] = [];

    orders.forEach((o) => {
      if (o.status === 'Cancelled' || o.status === 'Completed') return;
      const st = getOrderLockState(o, settings, nowMs);
      if (!st.isLocked) {
        nextOpenIds.add(o.id);
      } else if (
        st.reason === 'expired' &&
        openModifyIdsRef.current.has(o.id) &&
        !lockSoundedIdsRef.current.has(o.id)
      ) {
        lockSoundedIdsRef.current.add(o.id);
        newlyExpiredIds.push(o.id);
      }
    });

    openModifyIdsRef.current = nextOpenIds;
    if (newlyExpiredIds.length > 0) {
      if (soundEnabled) {
        playOrderLockSound(activeBellVolume);
      }
      showToast(
        `${newlyExpiredIds[0]} modify window ended — Bill is now Locked (View & Print only)`
      );
    }
  }, [orders, settings, nowMs, soundEnabled, activeBellVolume, showToast]);

  // Detect brand-new live orders arriving from Storefront / App / POS and chime + highlight
  useEffect(() => {
    const currentIds = new Set(orders.map((o) => o.id));
    if (seenOrderIdsRef.current === null) {
      seenOrderIdsRef.current = currentIds;
      return;
    }
    const newlyArrived = orders.filter(
      (o) =>
        !seenOrderIdsRef.current!.has(o.id) &&
        o.status !== 'Completed' &&
        o.status !== 'Cancelled'
    );
    seenOrderIdsRef.current = currentIds;

    if (newlyArrived.length > 0) {
      const freshIds = newlyArrived.map((o) => o.id);
      setJustArrivedIds((prev) => Array.from(new Set([...freshIds, ...prev])));
      if (soundEnabled) {
        playNewOrderBell(activeBellSound, activeBellVolume);
      }
      const timer = window.setTimeout(() => {
        setJustArrivedIds((prev) => prev.filter((id) => !freshIds.includes(id)));
      }, 45000);
      return () => window.clearTimeout(timer);
    }
  }, [orders, soundEnabled, activeBellSound, activeBellVolume]);

  const scopedOrders = useMemo(
    () => orders.filter((o) => selectedOutletId === 'all' || o.outletId === selectedOutletId),
    [orders, selectedOutletId]
  );

  const filteredOrders = useMemo(() => {
    return scopedOrders.filter((o) => {
      if (statusFilter !== 'All' && o.status !== statusFilter) return false;
      if (channelFilter !== 'All' && o.channel !== channelFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          o.id.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          (o.customerPhone && o.customerPhone.toLowerCase().includes(q)) ||
          o.itemsSummary.toLowerCase().includes(q) ||
          (o.address && o.address.toLowerCase().includes(q)) ||
          o.items.some((it) => it.customCakeLockCode?.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [scopedOrders, statusFilter, channelFilter, searchQuery]);

  const statusCounts = useMemo(
    () => ({
      Queued: scopedOrders.filter((o) => o.status === 'Queued').length,
      Preparing: scopedOrders.filter((o) => o.status === 'Preparing').length,
      Ready: scopedOrders.filter((o) => o.status === 'Ready').length,
      Delivering: scopedOrders.filter((o) => o.status === 'Delivering').length,
      Completed: scopedOrders.filter((o) => o.status === 'Completed').length,
      Cancelled: scopedOrders.filter((o) => o.status === 'Cancelled').length,
    }),
    [scopedOrders]
  );

  // Always sort active kitchen tickets by urgency: New/Queued FIRST -> Preparing -> Ready -> Delivering
  const activeTickets = useMemo(() => {
    return filteredOrders
      .filter((o) => o.status !== 'Completed' && o.status !== 'Cancelled')
      .slice()
      .sort((a, b) => STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status]);
  }, [filteredOrders]);

  const latestQueuedOrder = useMemo(
    () => scopedOrders.find((o) => o.status === 'Queued'),
    [scopedOrders]
  );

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

  const renderTicketCard = (order: Order, compactMode = false) => {
    if (order.status === 'Completed' || order.status === 'Cancelled') return null;
    const stage = STAGE_STYLES[order.status];
    const outlet = outlets.find((o) => o.id === order.outletId);
    const matchedCustomer = findMatchedCustomer(order, customers);
    const nextStep = getNextStepForOrder(order);
    const isFreshArrival = justArrivedIds.includes(order.id);
    const totalQty = order.items.reduce((sum, it) => sum + it.qty, 0);
    const lockState = getOrderLockState(order, settings, nowMs);

    const progressSteps: OrderStatus[] =
      order.fulfillment === 'delivery'
        ? ['Queued', 'Preparing', 'Ready', 'Delivering']
        : ['Queued', 'Preparing', 'Ready'];
    const currentIdx = Math.max(0, progressSteps.indexOf(order.status));

    return (
      <article
        key={order.id}
        className={`rounded-2xl overflow-hidden border ${stage.cardBorder} ${stage.cardBg} shadow-[0_10px_28px_-20px_rgba(29,27,23,0.35)] hover:shadow-[0_14px_34px_-18px_rgba(29,27,23,0.45)] transition-all flex flex-col justify-between ${
          isFreshArrival ? 'ring-2 ring-[#BE123C]/55' : ''
        }`}
      >
        <div>
          {/* COLOR-CODED TOP STAGE HEADER BAND */}
          <div
            className={`bg-gradient-to-r ${stage.headerGrad} text-white px-4 py-2.5 flex items-center justify-between gap-2`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="material-symbols-outlined text-base text-white/95 shrink-0" aria-hidden="true">
                {getChannelIcon(order.channel)}
              </span>
              <button
                type="button"
                onClick={() => setSelectedOrderId(order.id)}
                className="font-mono text-sm font-bold text-white hover:underline tabular-nums truncate cursor-pointer"
              >
                {order.id}
              </button>
              {isFreshArrival && (
                <span className="px-1.5 py-0.5 rounded bg-white text-[#9F1239] font-mono text-[10px] font-extrabold tracking-wide whitespace-nowrap shrink-0">
                  JUST IN
                </span>
              )}
            </div>
            <div className="inline-flex items-center gap-1 text-[11px] font-bold tracking-[0.08em] text-white whitespace-nowrap shrink-0">
              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                {stage.icon}
              </span>
              <span>{stage.shortTitle}</span>
            </div>
          </div>

          {/* CARD BODY */}
          <div className={`${compactMode ? 'p-3.5' : 'p-4'} flex flex-col gap-3`}>
            {/* Channel + Fulfillment + Live Date/Time Strip */}
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-[#52443D]">
              <div className="flex flex-wrap items-center gap-1.5 font-medium">
                <span className="text-[#1D1B17] font-semibold">{order.channel}</span>
                <span aria-hidden="true" className="text-[#C9B3A8]">
                  ·
                </span>
                <span
                  className={
                    order.fulfillment === 'delivery'
                      ? 'text-[#1D4ED8] font-semibold'
                      : 'text-[#52443D]'
                  }
                >
                  {order.fulfillment === 'delivery' ? 'Dry-Ice Delivery' : 'Counter Pickup'}
                </span>
                {selectedOutletId === 'all' && outlet && (
                  <>
                    <span aria-hidden="true" className="text-[#C9B3A8]">
                      ·
                    </span>
                    <span className="font-mono text-[11px] text-[#7A6961]">{outlet.code}</span>
                  </>
                )}
              </div>
              <OrderDateTimeBadge value={order.createdAt} recordId={order.id} />
            </div>

            {order.isMorningPreOrder && (
              !order.preOrderConfirmedAtIso ? (
                <div className="px-2.5 py-1.5 rounded-lg bg-amber-100 border border-amber-300 text-amber-950 text-[11px] font-bold flex items-center justify-between gap-2">
                  <span className="truncate">🌅 Morning Pre-Order • Call to Confirm</span>
                  {order.preOrderOpenAtIso && (
                    <span className="font-mono text-[10px] font-semibold text-amber-900 shrink-0">
                      Opens{' '}
                      {new Date(order.preOrderOpenAtIso).toLocaleTimeString('en-IN', {
                        hour: 'numeric',
                        minute: '2-digit',
                        hour12: true,
                      })}
                    </span>
                  )}
                </div>
              ) : (
                <div className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-[10.5px] font-semibold">
                  Morning Pre-Order Confirmed{order.preOrderConfirmedBy ? ` · ${order.preOrderConfirmedBy}` : ''}
                </div>
              )
            )}

            {/* Live Bill Modify Countdown / Cute Security Lock Strip */}
            <div className="flex items-center justify-between gap-2 text-[11px]">
              {lockState.isLocked ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F5EFE6] border border-[#D7C2B9] text-[#52443D] font-semibold">
                  <Lock className="w-3 h-3 text-[#7A6961] shrink-0" />
                  <span>Bill Locked</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFF8EB] border border-[#C98A1A]/40 text-[#92400E] font-mono font-bold tabular-nums">
                  <Timer className="w-3 h-3 text-[#B45309] shrink-0" />
                  <span>Edit Order • {formatEditWindowBadge(lockState, order.preOrderOpenAtIso)}</span>
                </span>
              )}
              <span className="text-[10.5px] text-[#7A6961] truncate">
                {lockState.isLocked ? 'View · Print · Track only' : 'POS Admin edit open'}
              </span>
            </div>

            {/* Customer Row with Real Profile Photo */}
            <div className="flex items-center justify-between gap-2.5 pt-2 border-t border-black/[0.07]">
              <button
                type="button"
                onClick={() => setSelectedOrderId(order.id)}
                className="flex items-center gap-2.5 min-w-0 text-left group cursor-pointer"
              >
                <CustomerMiniAvatar
                  name={order.customerName}
                  avatarUrl={matchedCustomer?.avatarUrl}
                  size="md"
                />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#1D1B17] group-hover:text-[#411902] truncate">
                    {order.customerName}
                  </p>
                  <p className="font-mono text-[11px] text-[#7A6961] truncate tabular-nums">
                    {order.customerPhone || (matchedCustomer ? `${matchedCustomer.tier} Tier` : 'Guest Order')}
                  </p>
                </div>
              </button>

              {order.promoCode && (
                <span className="font-mono text-[11px] font-semibold text-[#1E6B43] shrink-0">
                  {order.promoCode}
                </span>
              )}
            </div>

            {order.address && (
              <p className="text-xs text-[#9F1239] bg-white/80 border border-[#FDA4AF]/45 rounded-lg px-2.5 py-1.5 flex items-start gap-1.5 leading-snug">
                <span className="material-symbols-outlined text-sm shrink-0 mt-0.5" aria-hidden="true">
                  location_on
                </span>
                <span className="line-clamp-2 font-medium">{order.address}</span>
              </p>
            )}

            {/* 4-Stage Visual Progress Rail */}
            <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${progressSteps.length}, minmax(0, 1fr))` }}>
              {progressSteps.map((stepStatus, idx) => (
                <div key={stepStatus} className="flex flex-col gap-1">
                  <div
                    className={`h-1.5 rounded-full ${
                      idx <= currentIdx ? stage.progressBar : 'bg-black/10'
                    }`}
                  />
                  <span
                    className={`text-[10px] font-semibold truncate ${
                      idx === currentIdx
                        ? 'text-[#1D1B17]'
                        : idx < currentIdx
                          ? 'text-[#6B5A52]'
                          : 'text-[#A89A92]'
                    }`}
                  >
                    {stepStatus === 'Queued'
                      ? '1. New'
                      : stepStatus === 'Preparing'
                        ? '2. Prep'
                        : stepStatus === 'Ready'
                          ? '3. Ready'
                          : '4. Delivery'}
                  </span>
                </div>
              ))}
            </div>

            {/* Structured Kitchen Items Checklist */}
            <ul className="rounded-xl bg-white/90 border border-black/[0.08] divide-y divide-black/[0.06] px-3 py-1">
              {order.items.map((it, idx) => {
                const cakeSpec = resolveOrderItemCakeSpec(it, lockedCakeDesigns);
                const itemImg = resolveOrderItemImage(it, itemImageLookup, cakeSpec);
                return (
                  <li key={idx} className="py-2 flex flex-col gap-1.5">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-2 min-w-0">
                        <OrderItemThumbnail
                          src={itemImg}
                          alt={it.name}
                          size="sm"
                          isCake={Boolean(cakeSpec)}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-md bg-[#F6EFE6] border border-[#D7C2B9]/80 font-mono text-[10.5px] font-bold text-[#411902] tabular-nums shrink-0">
                              {it.qty}×
                            </span>
                            <p className="text-[13.5px] font-semibold text-[#1D1B17] leading-snug truncate">
                              {it.name}
                            </p>
                          </div>
                          {!cakeSpec && it.notes && (
                            <p className="text-[11px] text-[#92400E] font-medium mt-0.5">
                              Note: {it.notes}
                            </p>
                          )}
                        </div>
                      </div>
                      <span className="font-mono text-xs font-semibold text-[#52443D] tabular-nums shrink-0 pt-0.5">
                        ₹{(it.qty * it.unitPrice).toLocaleString('en-IN')}
                      </span>
                    </div>
                    {cakeSpec && (
                      <OrderCakeSpecCard
                        spec={cakeSpec}
                        order={order}
                        outlet={outlets.find((o) => o.id === order.outletId)}
                        settings={settings}
                        itemQty={it.qty}
                        itemUnitPrice={it.unitPrice}
                        compact
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {/* STAGE-MATCHED ACTION FOOTER */}
        <div className="px-4 py-3 bg-white/95 border-t border-black/[0.08] flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0">
            <p className="font-mono text-lg font-bold text-[#1D1B17] leading-none tabular-nums">
              ₹{order.total.toLocaleString('en-IN')}
            </p>
            <p className="text-[11px] text-[#7A6961] mt-1 tabular-nums">
              {totalQty} item{totalQty === 1 ? '' : 's'} · {order.paymentMethod}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSelectedOrderId(order.id)}
              className="px-3.5 py-2 rounded-full border border-[#D7C2B9] bg-white hover:bg-[#F6EFE6] font-label text-xs font-semibold text-[#411902] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Details
            </button>
            {nextStep && (
              <button
                type="button"
                onClick={() => advanceOrderStatus(order.id, nextStep.targetStatus)}
                className={`px-4 py-2 rounded-full font-label text-xs font-semibold shadow-xs transition-all cursor-pointer whitespace-nowrap shrink-0 ${stage.ctaClass}`}
              >
                {nextStep.label}
              </button>
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* LIVE NEW-ORDER ATTENTION BAR (Visible whenever New/Queued orders need kitchen start) */}
      {statusCounts.Queued > 0 && (
        <div className="rounded-2xl bg-gradient-to-r from-[#9F1239] via-[#B41440] to-[#881337] text-white px-5 py-3.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-lg text-white" aria-hidden="true">
                notifications_active
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold leading-snug">
                {statusCounts.Queued} New Order{statusCounts.Queued === 1 ? '' : 's'} Waiting for Kitchen Start
              </p>
              <p className="text-xs text-white/85 truncate">
                {latestQueuedOrder
                  ? `Latest: ${latestQueuedOrder.id} · ${latestQueuedOrder.customerName} (₹${latestQueuedOrder.total.toLocaleString('en-IN')}) — Red cards need immediate acceptance`
                  : 'Red cards indicate fresh incoming orders requiring immediate preparation.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {latestQueuedOrder && (
              <button
                type="button"
                onClick={() => setSelectedOrderId(latestQueuedOrder.id)}
                className="px-3.5 py-2 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                Inspect {latestQueuedOrder.id}
              </button>
            )}
            <button
              type="button"
              onClick={() => setStatusFilter(statusFilter === 'Queued' ? 'All' : 'Queued')}
              className="px-4 py-2 rounded-full bg-white text-[#9F1239] hover:bg-[#FFF5F7] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              {statusFilter === 'Queued' ? 'Show All Active' : `Focus New Orders (${statusCounts.Queued})`}
            </button>
          </div>
        </div>
      )}

      {/* COLOR-CODED LIVE QUEUE KPI STRIP */}
      <section aria-label="Kitchen Queue Summary" className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        {(
          [
            {
              status: 'Queued' as const,
              label: '1. New / Queued',
              sub: 'Needs immediate start',
              count: statusCounts.Queued,
            },
            {
              status: 'Preparing' as const,
              label: '2. In Kitchen Prep',
              sub: 'Scooping & packing',
              count: statusCounts.Preparing,
            },
            {
              status: 'Ready' as const,
              label: '3. Ready for Handoff',
              sub: 'Pickup or rider ready',
              count: statusCounts.Ready,
            },
            {
              status: 'Delivering' as const,
              label: '4. Out for Delivery',
              sub: 'Rider en route',
              count: statusCounts.Delivering,
            },
          ] as const
        ).map((tile) => {
          const style = STAGE_STYLES[tile.status];
          const isSelected = statusFilter === tile.status;
          return (
            <button
              key={tile.status}
              type="button"
              onClick={() => setStatusFilter(isSelected ? 'All' : tile.status)}
              className={`text-left rounded-2xl p-4 border shadow-xs transition-all flex items-start justify-between gap-2 cursor-pointer ${
                isSelected
                  ? style.kpiActiveBg
                  : `${style.cardBg} ${style.cardBorder} text-[#1D1B17] hover:shadow-sm`
              }`}
            >
              <div className="min-w-0">
                <p
                  className={`font-label text-xs font-bold truncate ${
                    isSelected ? 'text-white/95' : 'text-[#4A3D36]'
                  }`}
                >
                  {tile.label}
                </p>
                <p className="font-display text-3xl font-bold tabular-nums mt-1 leading-none">
                  {tile.count}
                </p>
                <p
                  className={`text-[11px] mt-1.5 truncate ${
                    isSelected ? 'text-white/80' : 'text-[#7A6961]'
                  }`}
                >
                  {tile.sub}
                </p>
              </div>
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  isSelected ? 'bg-white/20 text-white' : style.kpiTint
                }`}
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  {style.icon}
                </span>
              </div>
            </button>
          );
        })}
      </section>

      {/* CONTROL & FILTER TOOLBAR */}
      <div className="rounded-2xl bg-[#FFFDF9] p-4 border border-[#D7C2B9]/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F5EFE6]">
          {STATUS_TABS.map((tab) => {
            const count =
              tab === 'All'
                ? scopedOrders.length
                : statusCounts[tab];
            const active = statusFilter === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1.5 rounded-lg font-label text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#411902] text-white shadow-xs'
                    : 'text-[#52443D] hover:text-[#1D1B17]'
                }`}
              >
                <span>{tab === 'Queued' ? 'New' : tab}</span>
                <span
                  className={`ml-1.5 font-mono text-[11px] tabular-nums ${
                    active ? 'text-[#E6B980]' : 'text-[#8C7A72]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* View Mode Toggle: Priority Grid vs Stage Board */}
          <div className="flex items-center p-1 rounded-xl bg-[#F5EFE6]">
            <button
              type="button"
              onClick={() => setViewMode('priority')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'priority'
                  ? 'bg-white text-[#411902] shadow-xs'
                  : 'text-[#6B5A52] hover:text-[#1D1B17]'
              }`}
            >
              Priority Grid
            </button>
            <button
              type="button"
              onClick={() => setViewMode('board')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'board'
                  ? 'bg-white text-[#411902] shadow-xs'
                  : 'text-[#6B5A52] hover:text-[#1D1B17]'
              }`}
            >
              Stage Board
            </button>
          </div>

          {/* Kitchen Bell Sound Toggle + Tone & Volume Selector */}
          <div className="relative flex items-center gap-1.5" ref={bellPopoverRef}>
            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) playNewOrderBell(activeBellSound, activeBellVolume);
              }}
              title={soundEnabled ? 'Mute incoming order chime' : 'Enable incoming order chime'}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                soundEnabled
                  ? 'border-[#1E6B43]/35 bg-[#ECFDF5] text-[#1E6B43]'
                  : 'border-[#D7C2B9] bg-white text-[#7A6961]'
              }`}
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                {soundEnabled ? 'volume_up' : 'volume_off'}
              </span>
              <span>{soundEnabled ? `Bell · ${draftBellVolume}%` : 'Muted'}</span>
            </button>

            <button
              type="button"
              onClick={() => setBellMenuOpen((prev) => !prev)}
              title="Choose new-order attention chime and adjust volume"
              aria-expanded={bellMenuOpen}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-[#D7C2B9] bg-white hover:bg-[#FAF4EC] text-xs font-semibold text-[#411902] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Volume2 className="w-3.5 h-3.5 text-[#411902]" />
              <span>Tone</span>
            </button>

            {bellMenuOpen && (
              <div className="absolute right-0 top-full mt-2 z-40 w-72 rounded-2xl bg-[#FFFDF9] border border-[#D7C2B9] shadow-xl p-3.5 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <p className="font-label text-xs font-bold text-[#411902]">
                    Order Bell Tone &amp; Volume
                  </p>
                  <span className="font-mono text-xs font-bold text-[#1E6B43] tabular-nums">
                    {draftBellVolume}%
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={draftBellVolume}
                    aria-label="Kitchen bell volume"
                    onChange={(e) => setDraftBellVolume(Number(e.target.value))}
                    onMouseUp={(e) => {
                      const vol = Number((e.target as HTMLInputElement).value);
                      setSoundEnabled(true);
                      updateSettings({ ...settings, newOrderBellVolume: vol });
                      playNewOrderBell(activeBellSound, vol);
                    }}
                    onTouchEnd={(e) => {
                      const vol = Number((e.target as HTMLInputElement).value);
                      setSoundEnabled(true);
                      updateSettings({ ...settings, newOrderBellVolume: vol });
                      playNewOrderBell(activeBellSound, vol);
                    }}
                    onKeyUp={(e) => {
                      const vol = Number((e.target as HTMLInputElement).value);
                      setSoundEnabled(true);
                      updateSettings({ ...settings, newOrderBellVolume: vol });
                      playNewOrderBell(activeBellSound, vol);
                    }}
                    className="flex-1 accent-[#411902] cursor-pointer"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  {NEW_ORDER_BELL_OPTIONS.map((opt) => {
                    const selected = activeBellSound === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setSoundEnabled(true);
                          updateSettings({
                            ...settings,
                            newOrderBellSound: opt.id,
                            newOrderBellVolume: draftBellVolume,
                          });
                          playNewOrderBell(opt.id, draftBellVolume);
                        }}
                        className={`w-full px-2.5 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#411902] text-white border-[#411902]'
                            : 'bg-white text-[#1D1B17] border-[#D7C2B9]/80 hover:bg-[#FAF4EC]'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">{opt.label}</p>
                          <p
                            className={`text-[10.5px] truncate ${
                              selected ? 'text-white/80' : 'text-[#7A6961]'
                            }`}
                          >
                            {opt.hint}
                          </p>
                        </div>
                        <span className="material-symbols-outlined text-base shrink-0" aria-hidden="true">
                          {selected ? 'graphic_eq' : 'play_circle'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value as 'All' | OrderChannel)}
            aria-label="Filter by order channel"
            className="h-9 px-3 rounded-xl border border-[#D7C2B9] bg-white font-label text-xs font-semibold text-[#1D1B17]"
          >
            <option value="All">All Channels</option>
            <option value="Android App">Android App</option>
            <option value="Website">Website</option>
            <option value="Walk-in POS">Walk-in POS</option>
          </select>

          <div className="relative">
            <span
              className="material-symbols-outlined text-base text-[#8C7A72] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              ref={searchInputRef}
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && searchQuery) {
                  setSearchQuery('');
                }
              }}
              placeholder="Search ID, guest, phone..."
              aria-label="Search by Order ID, guest name, or phone"
              className="h-9 pl-9 pr-8 rounded-[12px] border border-[#D7C2B9] bg-white font-body text-xs text-[#1D1B17] w-56 focus:outline-none focus:border-[#411902] focus:ring-2 focus:ring-[#411902]/15 transition-shadow"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  searchInputRef.current?.focus({ preventScroll: true });
                }}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full text-[#8C7A72] hover:text-[#1D1B17] hover:bg-[#F5EFE6] flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  close
                </span>
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={exportingPdf}
            onClick={handleExportOrdersPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#411902]/35 bg-[#FAF4EC] text-[#411902] font-label text-xs font-semibold hover:bg-[#411902] hover:text-white transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              picture_as_pdf
            </span>
            <span>{exportingPdf ? 'Exporting...' : 'Orders A4 PDF'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveModule('pos')}
            className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white font-label text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              add
            </span>
            <span>New POS Order</span>
          </button>
        </div>
      </div>

      {/* ACTIVE KITCHEN & DISPATCH DISPLAY */}
      {activeTickets.length > 0 && (
        <section aria-label="Active Kitchen Tickets" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-title text-lg font-bold text-[#1D1B17]">
                Live Kitchen &amp; Dispatch Board ({activeTickets.length} Active)
              </h2>
              <p className="text-xs text-[#6B5A52]">
                Color guide: <strong className="text-[#9F1239]">Red = New Order</strong> ·{' '}
                <strong className="text-[#B45309]">Amber = Preparing</strong> ·{' '}
                <strong className="text-[#047857]">Green = Ready</strong> ·{' '}
                <strong className="text-[#1D4ED8]">Blue = Out for Delivery</strong>
              </p>
            </div>
            <span className="text-xs text-[#6B5A52]">
              Auto-syncs live with storefront tracker
            </span>
          </div>

          {viewMode === 'priority' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {activeTickets.map((order) => renderTicketCard(order, false))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-4 gap-4 items-start">
              {(['Queued', 'Preparing', 'Ready', 'Delivering'] as const).map((laneStatus) => {
                const laneOrders = activeTickets.filter((o) => o.status === laneStatus);
                const style = STAGE_STYLES[laneStatus];
                const laneTitles: Record<typeof laneStatus, string> = {
                  Queued: '1. New / Queued',
                  Preparing: '2. Preparing',
                  Ready: '3. Ready for Handoff',
                  Delivering: '4. Out for Delivery',
                };
                return (
                  <div
                    key={laneStatus}
                    className={`rounded-2xl border p-3 flex flex-col gap-3 ${style.laneBg}`}
                  >
                    <div className="flex items-center justify-between px-1">
                      <span className="text-xs font-bold text-[#1D1B17]">
                        {laneTitles[laneStatus]}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full font-mono text-xs font-bold tabular-nums ${style.kpiTint}`}>
                        {laneOrders.length}
                      </span>
                    </div>
                    {laneOrders.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-black/15 py-6 px-3 text-center text-xs text-[#7A6961] bg-white/55">
                        No orders in this stage
                      </div>
                    ) : (
                      <div className="flex flex-col gap-3">
                        {laneOrders.map((order) => renderTicketCard(order, true))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* FULL ORDER LEDGER TABLE */}
      <section aria-label="All Orders Ledger" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-title text-lg font-bold text-[#1D1B17]">
            Order Ledger ({filteredOrders.length})
          </h2>
          {statusFilter !== 'All' && (
            <button
              type="button"
              onClick={() => setStatusFilter('All')}
              className="text-xs font-semibold text-[#A5374F] hover:underline cursor-pointer"
            >
              Show all statuses
            </button>
          )}
        </div>

        {filteredOrders.length === 0 ? (
          <div className="rounded-2xl bg-[#FFFDF9] p-10 border border-[#D7C2B9]/80 text-center flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-4xl text-[#8C7A72]" aria-hidden="true">
              receipt_long
            </span>
            <p className="font-title text-base font-bold text-[#1D1B17]">
              No orders match current filters
            </p>
            <button
              type="button"
              onClick={() => {
                setStatusFilter('All');
                setChannelFilter('All');
                setSearchQuery('');
              }}
              className="px-5 py-2 rounded-full bg-[#411902] text-white font-label text-xs font-semibold cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="w-full rounded-2xl bg-[#FFFDF9] border border-[#D7C2B9]/80 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#F6EFE6] border-b border-[#D7C2B9]/70">
                <tr>
                  <th className="px-4 py-3 font-label text-xs font-bold text-[#52443D]">
                    Order ID &amp; Time
                  </th>
                  <th className="px-4 py-3 font-label text-xs font-bold text-[#52443D]">
                    Channel &amp; Mode
                  </th>
                  <th className="px-4 py-3 font-label text-xs font-bold text-[#52443D]">
                    Customer
                  </th>
                  <th className="px-4 py-3 font-label text-xs font-bold text-[#52443D]">
                    Items
                  </th>
                  <th className="px-4 py-3 font-label text-xs font-bold text-[#52443D]">
                    Total
                  </th>
                  <th className="px-4 py-3 font-label text-xs font-bold text-[#52443D]">
                    Status
                  </th>
                  <th className="px-4 py-3 font-label text-xs font-bold text-[#52443D] text-right">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D7C2B9]/45">
                {filteredOrders.map((order) => {
                  const matchedCustomer = findMatchedCustomer(order, customers);
                  const nextStep = getNextStepForOrder(order);
                  const stageClass =
                    order.status === 'Completed' || order.status === 'Cancelled'
                      ? ''
                      : STAGE_STYLES[order.status].ctaClass;

                  return (
                    <tr
                      key={order.id}
                      onClick={() => setSelectedOrderId(order.id)}
                      className={`transition-colors cursor-pointer ${
                        order.status === 'Cancelled'
                          ? 'bg-[#FEF2F2]/65 hover:bg-[#FEE2E2]/55 opacity-85'
                          : order.status === 'Queued'
                            ? 'bg-[#FFF5F7]/70 hover:bg-[#FFE4E6]/50'
                            : 'hover:bg-[#FAF4EC]/75'
                      }`}
                    >
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-mono text-xs font-bold text-[#411902] tabular-nums">
                          {order.id}
                        </p>
                        <div className="mt-0.5 text-[11px]">
                          <OrderDateTimeBadge value={order.createdAt} recordId={order.id} />
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#52443D] whitespace-nowrap">
                        <span className="font-semibold text-[#1D1B17]">{order.channel}</span>
                        <span className="mx-1 text-[#C9B3A8]">·</span>
                        <span>{order.fulfillment === 'delivery' ? 'Delivery' : 'Pickup'}</span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <CustomerMiniAvatar
                            name={order.customerName}
                            avatarUrl={matchedCustomer?.avatarUrl}
                            size="sm"
                          />
                          <div>
                            <p className="text-xs font-semibold text-[#1D1B17]">
                              {order.customerName}
                            </p>
                            {order.customerPhone && (
                              <p className="font-mono text-[11px] text-[#7A6961] tabular-nums">
                                {order.customerPhone}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#52443D] max-w-[280px]">
                        <div className="flex items-center gap-2 min-w-0">
                          {order.items.length > 0 && (
                            <div className="flex -space-x-2 shrink-0">
                              {order.items.slice(0, 3).map((it, tIdx) => {
                                const cSpec = resolveOrderItemCakeSpec(it, lockedCakeDesigns);
                                const img = resolveOrderItemImage(it, itemImageLookup, cSpec);
                                return (
                                  <OrderItemThumbnail
                                    key={tIdx}
                                    src={img}
                                    alt={it.name}
                                    size="xs"
                                    isCake={Boolean(cSpec)}
                                    className="ring-1 ring-white"
                                  />
                                );
                              })}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="truncate">{order.itemsSummary}</p>
                            {order.status === 'Cancelled' && order.cancelReason && (
                              <span className="block text-[11px] text-[#991B1B] truncate">
                                Reason: {order.cancelReason}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-bold text-[#1D1B17] tabular-nums whitespace-nowrap">
                        <span className={order.status === 'Cancelled' ? 'line-through text-[#991B1B]' : ''}>
                          ₹{order.total.toLocaleString('en-IN')}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <StatusBadge status={order.status} />
                          {order.isMorningPreOrder && order.status !== 'Cancelled' && !order.preOrderConfirmedAtIso && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-950 text-[9.5px] font-bold">
                              🌅 Pre-Order • Call
                            </span>
                          )}
                          {(() => {
                            const rowLock = getOrderLockState(order, settings, nowMs);
                            return rowLock.isLocked ? (
                              <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#7A6961]">
                                <Lock className="w-3 h-3 shrink-0" />
                                <span>Locked</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 font-mono text-[10.5px] font-bold text-[#92400E] tabular-nums">
                                <Timer className="w-3 h-3 shrink-0" />
                                <span>{formatEditWindowBadge(rowLock, order.preOrderOpenAtIso)}</span>
                              </span>
                            );
                          })()}
                        </div>
                      </td>
                      <td
                        className="px-4 py-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setPosTargetMode('bill');
                              setPosTargetOrderId(order.id);
                              setActiveModule('pos');
                            }}
                            title="Generate or reprint bill in POS"
                            className="px-2.5 py-1.5 rounded-full border border-[#D7C2B9] bg-white hover:bg-[#FAF4EC] font-label text-[11px] font-semibold text-[#411902] cursor-pointer whitespace-nowrap"
                          >
                            POS Bill
                          </button>
                          {nextStep ? (
                            <button
                              type="button"
                              onClick={() => advanceOrderStatus(order.id, nextStep.targetStatus)}
                              className={`px-3.5 py-1.5 rounded-full font-label text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${stageClass}`}
                            >
                              {nextStep.label}
                            </button>
                          ) : order.status === 'Cancelled' ? (
                            <span className="font-label text-[11px] font-semibold text-[#991B1B]">
                              Audit Saved
                            </span>
                          ) : (
                            <span className="font-label text-xs font-medium text-[#7A6961]">
                              Archived
                            </span>
                          )}
                        </div>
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
