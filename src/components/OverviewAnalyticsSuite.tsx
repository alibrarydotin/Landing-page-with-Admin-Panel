import React, { useMemo, useState } from 'react';
import {
  Campaign,
  Customer,
  CustomerReview,
  Ingredient,
  MenuItem,
  ModuleId,
  Order,
  Outlet,
} from '../types/oms';

interface WeeklyPoint {
  day: string;
  revenue: number;
  orders: number;
}

interface OverviewAnalyticsSuiteProps {
  outlets: Outlet[];
  scopedOutlets: Outlet[];
  selectedOutletId: string;
  orders: Order[];
  ingredients: Ingredient[];
  menuItems: MenuItem[];
  customers: Customer[];
  reviews: CustomerReview[];
  campaigns: Campaign[];
  weekly: WeeklyPoint[];
  totalSales: number;
  totalOrders: number;
  appOrders: number;
  webOrders: number;
  posOrders: number;
  onNavigate: (module: ModuleId) => void;
  onSelectOutlet?: (outletId: string) => void;
}

const CATEGORY_PALETTE = [
  { key: 'Ice Cream', label: 'Ice Cream & Gelato', pct: 34, color: '#411902' },
  { key: 'Cold Coffee', label: 'Cold Coffee & Shakes', pct: 24, color: '#A5374F' },
  { key: 'Pasta', label: 'Café Pasta Kitchen', pct: 18, color: '#C98A2E' },
  { key: 'Cakes & Pastries', label: 'Cakes & Pastries', pct: 14, color: '#1E6B43' },
  { key: 'Waffles & Brownies', label: 'Waffles & Brownies', pct: 10, color: '#1D5B79' },
];

const PEAK_HOURS_BASE = [
  { label: '12 PM', weight: 0.068, rush: false },
  { label: '2 PM', weight: 0.092, rush: false },
  { label: '4 PM', weight: 0.118, rush: false },
  { label: '6 PM', weight: 0.152, rush: false },
  { label: '8 PM', weight: 0.224, rush: true },
  { label: '10 PM', weight: 0.236, rush: true },
  { label: '12 AM', weight: 0.11, rush: false },
];

function formatCompactInr(value: number): string {
  if (value >= 100000) return `₹${(value / 100000).toFixed(1)}L`;
  if (value >= 1000) return `₹${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k`;
  return `₹${Math.round(value)}`;
}

/**
 * Generates a smooth cubic Bézier SVG path through an array of (x, y) coordinates.
 */
function buildSmoothSplinePath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export function OverviewAnalyticsSuite({
  outlets,
  scopedOutlets,
  selectedOutletId,
  orders,
  ingredients,
  menuItems,
  customers,
  reviews,
  campaigns,
  weekly,
  totalSales,
  totalOrders,
  appOrders,
  webOrders,
  posOrders,
  onNavigate,
  onSelectOutlet,
}: OverviewAnalyticsSuiteProps) {
  const [trendMode, setTrendMode] = useState<'combined' | 'revenue' | 'orders'>('combined');
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);
  const [hoveredCatIdx, setHoveredCatIdx] = useState<number | null>(null);
  const [hoveredHourIdx, setHoveredHourIdx] = useState<number | null>(null);
  const [mixTab, setMixTab] = useState<'channels' | 'payments'>('channels');

  const scopedOrders = useMemo(
    () =>
      orders.filter(
        (o) => selectedOutletId === 'all' || o.outletId === selectedOutletId
      ),
    [orders, selectedOutletId]
  );

  // 1. Weekly Revenue & Orders Dual-Series Geometry
  const weeklyStats = useMemo(() => {
    const sumRev = weekly.reduce((s, d) => s + d.revenue, 0);
    const sumOrd = weekly.reduce((s, d) => s + d.orders, 0);
    const avgRev = Math.round(sumRev / Math.max(1, weekly.length));
    const maxRev = Math.max(...weekly.map((d) => d.revenue), 1);
    const minRev = Math.max(0, Math.min(...weekly.map((d) => d.revenue)) * 0.65);
    const maxOrd = Math.max(...weekly.map((d) => d.orders), 1);
    const peak = weekly.reduce(
      (best, curr) => (curr.revenue > best.revenue ? curr : best),
      weekly[0] ?? { day: 'Sun', revenue: 0, orders: 0 }
    );

    const chartLeft = 58;
    const chartRight = 612;
    const chartTop = 24;
    const chartBottom = 188;
    const plotW = chartRight - chartLeft;
    const plotH = chartBottom - chartTop;

    const points = weekly.map((item, idx) => {
      const x =
        weekly.length > 1
          ? chartLeft + (idx / (weekly.length - 1)) * plotW
          : chartLeft + plotW / 2;
      const revRatio = (item.revenue - minRev) / Math.max(1, maxRev - minRev);
      const ordRatio = item.orders / maxOrd;
      const revY = chartBottom - revRatio * (plotH - 14) - 6;
      const ordY = chartBottom - ordRatio * (plotH - 22) - 4;
      const barH = Math.max(8, ordRatio * (plotH * 0.68));
      const vsAvgPct = avgRev > 0 ? Math.round(((item.revenue - avgRev) / avgRev) * 100) : 0;
      const dayAov = item.orders > 0 ? Math.round(item.revenue / item.orders) : 0;
      return {
        ...item,
        x,
        revY,
        ordY,
        barH,
        vsAvgPct,
        dayAov,
      };
    });

    const yTicks = [0, 0.33, 0.66, 1].map((t) => ({
      y: chartBottom - t * (plotH - 14) - 6,
      val: Math.round(minRev + t * (maxRev - minRev)),
    }));

    const activeSplineCoords = points.map((p) => ({
      x: p.x,
      y: trendMode === 'orders' ? p.ordY : p.revY,
    }));
    const splinePath = buildSmoothSplinePath(activeSplineCoords);
    const areaPath =
      activeSplineCoords.length > 0
        ? `${splinePath} L ${activeSplineCoords[activeSplineCoords.length - 1].x.toFixed(1)} ${chartBottom} L ${activeSplineCoords[0].x.toFixed(1)} ${chartBottom} Z`
        : '';

    return {
      sumRev,
      sumOrd,
      avgRev,
      peak,
      points,
      yTicks,
      splinePath,
      areaPath,
      chartLeft,
      chartRight,
      chartBottom,
    };
  }, [weekly, trendMode]);

  const activeDayPoint =
    hoveredDayIdx !== null ? weeklyStats.points[hoveredDayIdx] : null;

  // 2. Category-Wise Sales Donut Data (incorporates live menu counts & live orders revenue)
  const categoryData = useMemo(() => {
    const itemCategoryMap = new Map<string, string>();
    menuItems.forEach((m) => itemCategoryMap.set(m.name.toLowerCase(), m.category));

    const liveCatTotals = new Map<string, number>();
    scopedOrders.forEach((o) => {
      o.items.forEach((it) => {
        const cat = itemCategoryMap.get(it.name.toLowerCase());
        if (cat) {
          liveCatTotals.set(cat, (liveCatTotals.get(cat) ?? 0) + it.qty * it.unitPrice);
        }
      });
    });

    const baseRev = Math.max(totalSales, 1);
    const enriched = CATEGORY_PALETTE.map((cat) => {
      const liveExtra = liveCatTotals.get(cat.key) ?? 0;
      const estimatedRev = Math.round((baseRev * cat.pct) / 100 + liveExtra * 0.25);
      const dishCount = menuItems.filter((m) => m.category === cat.key).length;
      return {
        ...cat,
        revenue: estimatedRev,
        dishCount,
      };
    });

    const grand = enriched.reduce((s, c) => s + c.revenue, 0) || 1;
    let cumulative = 0;
    const radius = 64;
    const circumference = 2 * Math.PI * radius;

    return {
      grand,
      radius,
      circumference,
      slices: enriched.map((c) => {
        const share = c.revenue / grand;
        const pct = Math.round(share * 100);
        const dashLength = Math.max(4, share * circumference - 3.5);
        const dashOffset = -cumulative * circumference;
        cumulative += share;
        return {
          ...c,
          pct,
          dashLength,
          dashOffset,
        };
      }),
    };
  }, [menuItems, scopedOrders, totalSales]);

  const activeCategory =
    hoveredCatIdx !== null ? categoryData.slices[hoveredCatIdx] : null;

  // 3. Peak Parlour Rush Hours Histogram
  const peakHours = useMemo(() => {
    const scaleBase = Math.max(totalOrders, 120);
    const avgOrderVal = Math.round(totalSales / Math.max(1, totalOrders));
    const slots = PEAK_HOURS_BASE.map((slot) => {
      const ordersCount = Math.max(4, Math.round(scaleBase * slot.weight));
      return {
        label: slot.label,
        orders: ordersCount,
        revenue: ordersCount * avgOrderVal,
        rush: slot.rush,
      };
    });
    const maxOrders = Math.max(...slots.map((s) => s.orders), 1);
    const peakSlot = slots.reduce(
      (best, curr) => (curr.orders > best.orders ? curr : best),
      slots[0]
    );
    return { slots, maxOrders, peakSlot };
  }, [totalOrders, totalSales]);

  const activeHourSlot =
    hoveredHourIdx !== null ? peakHours.slots[hoveredHourIdx] : null;

  // 4. Channel & Payment Mode Breakdown
  const channelMix = useMemo(() => {
    const total = Math.max(1, appOrders + webOrders + posOrders);
    const rows = [
      {
        label: 'Android App',
        count: appOrders,
        pct: Math.round((appOrders / total) * 100),
        color: '#411902',
      },
      {
        label: 'Direct Website',
        count: webOrders,
        pct: Math.round((webOrders / total) * 100),
        color: '#A5374F',
      },
      {
        label: 'Walk-in POS',
        count: posOrders,
        pct: Math.max(0, 100 - Math.round((appOrders / total) * 100) - Math.round((webOrders / total) * 100)),
        color: '#C98A2E',
      },
    ];
    return { total, rows };
  }, [appOrders, webOrders, posOrders]);

  const paymentMix = useMemo(() => {
    const buckets: Record<string, { count: number; amount: number; color: string }> = {
      UPI: { count: 0, amount: 0, color: '#1E6B43' },
      'Online Paid': { count: 0, amount: 0, color: '#1D5B79' },
      Card: { count: 0, amount: 0, color: '#A5374F' },
      Cash: { count: 0, amount: 0, color: '#C98A2E' },
    };
    scopedOrders.forEach((o) => {
      const key = buckets[o.paymentMethod] ? o.paymentMethod : 'UPI';
      buckets[key].count += 1;
      buckets[key].amount += o.total;
    });
    const totalCount = Math.max(
      1,
      Object.values(buckets).reduce((s, b) => s + b.count, 0)
    );
    const rows = Object.entries(buckets).map(([label, b]) => ({
      label,
      count: b.count,
      amount: b.amount,
      pct: Math.round((b.count / totalCount) * 100),
      color: b.color,
    }));
    return { totalCount, rows };
  }, [scopedOrders]);

  // 5. Live Kitchen & Fulfillment Pipeline Status Breakdown
  const pipelineStats = useMemo(() => {
    const stages: Array<{
      status: Order['status'];
      label: string;
      color: string;
      bgTint: string;
    }> = [
      { status: 'Queued', label: 'New / Queued', color: '#E11D48', bgTint: '#FFF1F2' },
      { status: 'Preparing', label: 'In Kitchen Prep', color: '#D97706', bgTint: '#FFFBEB' },
      { status: 'Ready', label: 'Ready for Handoff', color: '#059669', bgTint: '#ECFDF5' },
      { status: 'Delivering', label: 'Out for Delivery', color: '#2563EB', bgTint: '#EFF6FF' },
      { status: 'Completed', label: 'Completed', color: '#166534', bgTint: '#F0FDF4' },
      { status: 'Cancelled', label: 'Cancelled (Audit)', color: '#B91C1C', bgTint: '#FEF2F2' },
    ];
    const total = Math.max(1, scopedOrders.length);
    const counts = stages.map((st) => {
      const count = scopedOrders.filter((o) => o.status === st.status).length;
      return {
        ...st,
        count,
        pct: Math.round((count / total) * 100),
      };
    });
    const pickupCount = scopedOrders.filter((o) => o.fulfillment === 'pickup').length;
    const deliveryCount = scopedOrders.filter((o) => o.fulfillment === 'delivery').length;
    const pickupPct = Math.round((pickupCount / total) * 100);
    return {
      total: scopedOrders.length,
      counts,
      pickupCount,
      deliveryCount,
      pickupPct,
      deliveryPct: Math.max(0, 100 - pickupPct),
    };
  }, [scopedOrders]);

  // 6. Multi-Outlet Comparison
  const outletComparison = useMemo(() => {
    const maxSales = Math.max(...outlets.map((o) => o.baseSales), 1);
    return outlets.map((o) => ({
      ...o,
      salesPct: Math.round((o.baseSales / maxSales) * 100),
      isScoped: selectedOutletId === 'all' || selectedOutletId === o.id,
    }));
  }, [outlets, selectedOutletId]);

  // 7. Inventory Health & Reorder Threshold Graph
  const stockHealth = useMemo(() => {
    const sorted = [...ingredients].sort(
      (a, b) =>
        a.stockQty / Math.max(1, a.reorderLevel) -
        b.stockQty / Math.max(1, b.reorderLevel)
    );
    const lowCount = ingredients.filter((i) => i.stockQty < i.reorderLevel).length;
    const watchCount = ingredients.filter(
      (i) => i.stockQty >= i.reorderLevel && i.stockQty < i.reorderLevel * 1.35
    ).length;
    const healthyCount = Math.max(0, ingredients.length - lowCount - watchCount);

    const rows = sorted.slice(0, 6).map((item) => {
      const ceiling = Math.max(item.reorderLevel * 2.2, item.stockQty * 1.15, 1);
      const fillPct = Math.min(100, Math.round((item.stockQty / ceiling) * 100));
      const thresholdPct = Math.min(92, Math.round((item.reorderLevel / ceiling) * 100));
      const state: 'low' | 'watch' | 'healthy' =
        item.stockQty < item.reorderLevel
          ? 'low'
          : item.stockQty < item.reorderLevel * 1.35
            ? 'watch'
            : 'healthy';
      return {
        ...item,
        shortName: item.name.split(' (')[0],
        fillPct,
        thresholdPct,
        state,
      };
    });

    return { rows, lowCount, watchCount, healthyCount };
  }, [ingredients]);

  // 8. Guest Loyalty, Reviews Histogram & Marketing ROI
  const guestIntelligence = useMemo(() => {
    const approved = reviews.filter((r) => r.approved);
    const totalReviews = approved.length;
    const avgRating =
      totalReviews > 0
        ? (approved.reduce((s, r) => s + r.rating, 0) / totalReviews).toFixed(1)
        : '5.0';
    const ratingBars = [5, 4, 3, 2, 1].map((star) => {
      const count = approved.filter((r) => Math.round(r.rating) === star).length;
      return {
        star,
        count,
        pct: totalReviews > 0 ? Math.round((count / totalReviews) * 100) : 0,
      };
    });

    const goldCount = customers.filter((c) => c.tier === 'Gold Scoop').length;
    const silverCount = customers.filter((c) => c.tier === 'Silver Cone').length;
    const regularCount = customers.filter((c) => c.tier === 'Regular').length;
    const totalCust = Math.max(1, customers.length);

    const campaignRev = campaigns.reduce((s, c) => s + c.revenueGenerated, 0);
    const campaignRedemptions = campaigns.reduce((s, c) => s + c.redemptions, 0);
    const activeCampaignCount = campaigns.filter((c) => c.status === 'Active').length;

    return {
      totalReviews,
      avgRating,
      ratingBars,
      goldCount,
      silverCount,
      regularCount,
      goldPct: Math.round((goldCount / totalCust) * 100),
      silverPct: Math.round((silverCount / totalCust) * 100),
      regularPct: Math.max(
        0,
        100 -
          Math.round((goldCount / totalCust) * 100) -
          Math.round((silverCount / totalCust) * 100)
      ),
      totalCustomers: customers.length,
      campaignRev,
      campaignRedemptions,
      activeCampaignCount,
    };
  }, [reviews, customers, campaigns]);

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* ROW 1: Primary Weekly Revenue & Orders Dual-Series Chart + 5-Category Interactive Donut */}
      <section
        aria-label="Primary Revenue and Category Analytics"
        className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-stretch"
      >
        {/* 8-Col Executive Dual-Series Spline & Volume Chart */}
        <article className="xl:col-span-8 rounded-[16px] bg-[#FFFDF9] p-6 border border-[#E5D7CA] flex flex-col justify-between gap-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-label text-[11px] tracking-[0.14em] text-[#A5374F] uppercase">
                Executive Performance
              </p>
              <h2 className="font-display text-headline-md text-light-on-surface mt-0.5">
                Weekly Revenue &amp; Order Velocity
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {scopedOutlets.length === 1
                  ? `${scopedOutlets[0].name} · Unified App, Web & Walk-in POS`
                  : `All ${scopedOutlets.length} Outlets · Unified App, Web & Walk-in POS`}
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-[10px] bg-[#F4ECE2] shrink-0">
              {(
                [
                  { id: 'combined', label: 'Combined' },
                  { id: 'revenue', label: 'Revenue (₹)' },
                  { id: 'orders', label: 'Orders' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setTrendMode(m.id)}
                  className={`px-3 py-1.5 rounded-[7px] font-label text-[12px] whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    trendMode === m.id
                      ? 'bg-[#2D1105] text-[#FCE6B8] shadow-xs'
                      : 'text-[#5A4439] hover:text-[#2D1105]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive Live Hover Readout Strip */}
          <div className="rounded-[12px] bg-[#FAF4EC] border border-[#EAE0D5] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
            {activeDayPoint ? (
              <>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-display text-title-md text-[#411902]">
                    {activeDayPoint.day}
                  </span>
                  <span className="text-[#C8B5A6]" aria-hidden="true">·</span>
                  <span className="font-mono text-body-md font-semibold text-[#411902] tabular-nums">
                    ₹{activeDayPoint.revenue.toLocaleString('en-IN')}
                  </span>
                  <span className="text-[#C8B5A6]" aria-hidden="true">·</span>
                  <span className="font-mono text-body-sm text-[#A5374F] tabular-nums">
                    {activeDayPoint.orders} orders
                  </span>
                  <span className="text-[#C8B5A6]" aria-hidden="true">·</span>
                  <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                    AOV ₹{activeDayPoint.dayAov.toLocaleString('en-IN')}
                  </span>
                </div>
                <span
                  className={`font-mono text-label-sm tabular-nums ${
                    activeDayPoint.vsAvgPct >= 0 ? 'text-[#1E6B43]' : 'text-[#8C5200]'
                  }`}
                >
                  {activeDayPoint.vsAvgPct >= 0 ? '+' : ''}
                  {activeDayPoint.vsAvgPct}% vs 7-day avg
                </span>
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-4 text-body-sm text-light-on-surface-variant">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-0.5 bg-[#411902] inline-block" aria-hidden="true" />
                    <span>Revenue Spline</span>
                  </span>
                  {trendMode === 'combined' && (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-[3px] bg-[#E5C8B5] inline-block" aria-hidden="true" />
                      <span>Daily Orders Volume</span>
                    </span>
                  )}
                </div>
                <span className="font-body text-[12px] text-light-on-surface-variant">
                  Hover or tap any day to inspect figures
                </span>
              </>
            )}
          </div>

          {/* High-Precision Interactive SVG Chart */}
          <div className="w-full h-56 relative">
            <svg
              viewBox="0 0 640 220"
              className="w-full h-full overflow-visible"
              role="img"
              aria-label="Weekly revenue and order volume chart"
            >
              <defs>
                <linearGradient id="omsExecAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#A5374F" stopOpacity="0.28" />
                  <stop offset="65%" stopColor="#D69C50" stopOpacity="0.1" />
                  <stop offset="100%" stopColor="#FFFDF9" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="omsExecLineGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#411902" />
                  <stop offset="60%" stopColor="#8C2A42" />
                  <stop offset="100%" stopColor="#C98A2E" />
                </linearGradient>
              </defs>

              {/* Horizontal Gridlines + Y-axis labels */}
              {weeklyStats.yTicks.map((tick, i) => (
                <g key={i}>
                  <line
                    x1={weeklyStats.chartLeft}
                    y1={tick.y}
                    x2={weeklyStats.chartRight}
                    y2={tick.y}
                    stroke={i === 0 ? '#D7C2B9' : '#EFE5DB'}
                    strokeWidth={1}
                    strokeDasharray={i === 0 ? undefined : '4 4'}
                  />
                  <text
                    x={weeklyStats.chartLeft - 10}
                    y={tick.y + 4}
                    textAnchor="end"
                    className="fill-[#7A665C] font-mono"
                    fontSize="10.5"
                  >
                    {trendMode === 'orders'
                      ? `${Math.round((i / 3) * Math.max(...weekly.map((d) => d.orders), 1))}`
                      : formatCompactInr(tick.val)}
                  </text>
                </g>
              ))}

              {/* Background Order Volume Columns (shown in Combined mode) */}
              {trendMode === 'combined' &&
                weeklyStats.points.map((pt, idx) => {
                  const isActive = hoveredDayIdx === idx;
                  return (
                    <rect
                      key={`bar-${pt.day}`}
                      x={pt.x - 16}
                      y={weeklyStats.chartBottom - pt.barH}
                      width={32}
                      height={pt.barH}
                      rx={6}
                      fill={isActive ? '#A5374F' : '#E7D4C3'}
                      fillOpacity={isActive ? 0.32 : 0.55}
                      className="transition-all duration-150"
                    />
                  );
                })}

              {/* Smooth Area Fill */}
              <path d={weeklyStats.areaPath} fill="url(#omsExecAreaGrad)" />

              {/* Smooth Spline Stroke */}
              <path
                d={weeklyStats.splinePath}
                fill="none"
                stroke="url(#omsExecLineGrad)"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Interactive Data Points & Hover Hit Targets */}
              {weeklyStats.points.map((pt, idx) => {
                const cy = trendMode === 'orders' ? pt.ordY : pt.revY;
                const isHovered = hoveredDayIdx === idx;
                const isPeak = pt.day === weeklyStats.peak.day;
                return (
                  <g
                    key={pt.day}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredDayIdx(idx)}
                    onMouseLeave={() => setHoveredDayIdx(null)}
                    onClick={() =>
                      setHoveredDayIdx(hoveredDayIdx === idx ? null : idx)
                    }
                  >
                    {isHovered && (
                      <line
                        x1={pt.x}
                        y1={18}
                        x2={pt.x}
                        y2={weeklyStats.chartBottom}
                        stroke="#A5374F"
                        strokeWidth="1.2"
                        strokeDasharray="3 3"
                      />
                    )}
                    <circle
                      cx={pt.x}
                      cy={cy}
                      r={isHovered ? 7.5 : isPeak ? 5.5 : 4.5}
                      fill="#FFFDF9"
                      stroke={isHovered || isPeak ? '#A5374F' : '#411902'}
                      strokeWidth={isHovered ? 3 : 2.5}
                    />
                    <text
                      x={pt.x}
                      y={weeklyStats.chartBottom + 20}
                      textAnchor="middle"
                      fontSize="11.5"
                      fontWeight={isHovered ? 700 : 600}
                      className={isHovered ? 'fill-[#A5374F]' : 'fill-[#5E4A40]'}
                    >
                      {pt.day}
                    </text>
                    {/* Generous invisible hit area */}
                    <rect
                      x={pt.x - 36}
                      y={12}
                      width={72}
                      height={202}
                      fill="transparent"
                    />
                  </g>
                );
              })}
            </svg>
          </div>

          {/* 4-Column Executive Summary Ledger Below Chart */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-[#EDE2D6]">
            <div>
              <p className="font-label text-[11px] text-light-on-surface-variant">7-Day Revenue</p>
              <p className="font-mono text-title-md font-bold text-[#411902] tabular-nums mt-0.5">
                ₹{weeklyStats.sumRev.toLocaleString('en-IN')}
              </p>
            </div>
            <div>
              <p className="font-label text-[11px] text-light-on-surface-variant">7-Day Orders</p>
              <p className="font-mono text-title-md font-bold text-light-on-surface tabular-nums mt-0.5">
                {weeklyStats.sumOrd.toLocaleString('en-IN')}
              </p>
            </div>
            <div>
              <p className="font-label text-[11px] text-light-on-surface-variant">Daily Average</p>
              <p className="font-mono text-title-md font-bold text-light-on-surface tabular-nums mt-0.5">
                ₹{weeklyStats.avgRev.toLocaleString('en-IN')}
              </p>
            </div>
            <div>
              <p className="font-label text-[11px] text-light-on-surface-variant">Peak Day</p>
              <p className="font-mono text-title-md font-bold text-[#A5374F] tabular-nums mt-0.5">
                {weeklyStats.peak.day} · {formatCompactInr(weeklyStats.peak.revenue)}
              </p>
            </div>
          </div>
        </article>

        {/* 4-Col Interactive 5-Category Sales Donut Ring */}
        <article className="xl:col-span-4 rounded-[16px] bg-[#FFFDF9] p-6 border border-[#E5D7CA] flex flex-col justify-between gap-4">
          <div>
            <p className="font-label text-[11px] tracking-[0.14em] text-[#A5374F] uppercase">
              Menu Mix Breakdown
            </p>
            <h2 className="font-display text-headline-md text-light-on-surface mt-0.5">
              Category Sales Share
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Hover a segment to inspect category contribution
            </p>
          </div>

          {/* Interactive SVG Donut Chart */}
          <div className="flex items-center justify-center py-1">
            <div className="relative w-44 h-44">
              <svg
                viewBox="0 0 180 180"
                className="w-full h-full -rotate-90"
                role="img"
                aria-label="Category-wise sales donut chart"
              >
                <circle
                  cx="90"
                  cy="90"
                  r={categoryData.radius}
                  fill="none"
                  stroke="#F1E7DC"
                  strokeWidth="22"
                />
                {categoryData.slices.map((slice, idx) => {
                  const isActive = hoveredCatIdx === idx;
                  return (
                    <circle
                      key={slice.key}
                      cx="90"
                      cy="90"
                      r={categoryData.radius}
                      fill="none"
                      stroke={slice.color}
                      strokeWidth={isActive ? 27 : 22}
                      strokeDasharray={`${slice.dashLength} ${categoryData.circumference}`}
                      strokeDashoffset={slice.dashOffset}
                      strokeLinecap="butt"
                      className="transition-all duration-200 cursor-pointer"
                      opacity={hoveredCatIdx !== null && !isActive ? 0.45 : 1}
                      onMouseEnter={() => setHoveredCatIdx(idx)}
                      onMouseLeave={() => setHoveredCatIdx(null)}
                    />
                  );
                })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
                {activeCategory ? (
                  <>
                    <span className="font-display text-[26px] leading-none text-[#411902] tabular-nums">
                      {activeCategory.pct}%
                    </span>
                    <span className="font-label text-[11px] text-light-on-surface mt-1 line-clamp-1">
                      {activeCategory.key}
                    </span>
                    <span className="font-mono text-[11px] text-[#A5374F] tabular-nums mt-0.5">
                      {formatCompactInr(activeCategory.revenue)}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="font-display text-[22px] leading-none text-[#411902] tabular-nums">
                      {formatCompactInr(categoryData.grand)}
                    </span>
                    <span className="font-label text-[11px] text-light-on-surface-variant mt-1">
                      5 Menu Categories
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Interactive Category Legend */}
          <div className="flex flex-col divide-y divide-[#EFE6DC]">
            {categoryData.slices.map((slice, idx) => {
              const isActive = hoveredCatIdx === idx;
              return (
                <button
                  key={slice.key}
                  type="button"
                  onMouseEnter={() => setHoveredCatIdx(idx)}
                  onMouseLeave={() => setHoveredCatIdx(null)}
                  onClick={() => onNavigate('products')}
                  className={`py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                    isActive ? 'bg-[#FAF2E8] -mx-2 px-2 rounded-[8px]' : ''
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                      style={{ backgroundColor: slice.color }}
                      aria-hidden="true"
                    />
                    <span className="font-label text-[12px] text-light-on-surface truncate">
                      {slice.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 font-mono text-[12px] tabular-nums shrink-0">
                    <span className="text-light-on-surface-variant">
                      {formatCompactInr(slice.revenue)}
                    </span>
                    <span className="font-semibold text-[#411902] w-8 text-right">
                      {slice.pct}%
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </article>
      </section>

      {/* ROW 2: Peak Parlour Rush Hours + Channel/Payment Mix + Live Kitchen Pipeline */}
      <section
        aria-label="Operational Rush Hours, Channels and Pipeline Analytics"
        className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch"
      >
        {/* 4-Col Hourly Rush Histogram */}
        <article className="lg:col-span-4 rounded-[16px] bg-[#FFFDF9] p-6 border border-[#E5D7CA] flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-label text-[11px] tracking-[0.14em] text-[#A5374F] uppercase">
                Traffic Curve
              </p>
              <h3 className="font-display text-headline-md text-light-on-surface mt-0.5">
                Peak Parlour Hours
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {activeHourSlot
                  ? `${activeHourSlot.label}: ${activeHourSlot.orders} orders · ${formatCompactInr(activeHourSlot.revenue)}`
                  : `Peak rush at ${peakHours.peakSlot.label} (${peakHours.peakSlot.orders} orders)`}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 items-end h-44 pt-4">
            {peakHours.slots.map((slot, idx) => {
              const heightPct = Math.max(
                14,
                Math.round((slot.orders / peakHours.maxOrders) * 100)
              );
              const isHovered = hoveredHourIdx === idx;
              return (
                <button
                  key={slot.label}
                  type="button"
                  onMouseEnter={() => setHoveredHourIdx(idx)}
                  onMouseLeave={() => setHoveredHourIdx(null)}
                  className="flex flex-col items-center gap-1.5 h-full justify-end cursor-pointer group"
                >
                  <span
                    className={`font-mono text-[11px] tabular-nums transition-colors ${
                      isHovered
                        ? 'text-[#A5374F] font-bold'
                        : 'text-light-on-surface-variant'
                    }`}
                  >
                    {slot.orders}
                  </span>
                  <div className="w-full max-w-[30px] h-28 rounded-t-[7px] bg-[#F3EAE0] flex items-end overflow-hidden">
                    <div
                      className="w-full rounded-t-[7px] transition-all duration-200"
                      style={{
                        height: `${heightPct}%`,
                        background: slot.rush
                          ? 'linear-gradient(180deg, #A5374F 0%, #6D1D30 100%)'
                          : 'linear-gradient(180deg, #6E3A1E 0%, #411902 100%)',
                        opacity: hoveredHourIdx !== null && !isHovered ? 0.55 : 1,
                      }}
                    />
                  </div>
                  <span className="font-mono text-[10px] text-light-on-surface-variant whitespace-nowrap">
                    {(slot.label || '').replace(' ', '')}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-[#EDE2D6] flex items-center justify-between text-[12px] text-light-on-surface-variant">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[3px] bg-[#A5374F] inline-block" aria-hidden="true" />
              <span>Evening Rush (8–10 PM)</span>
            </span>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="font-label text-[#411902] hover:underline cursor-pointer"
            >
              Full Report →
            </button>
          </div>
        </article>

        {/* 4-Col Channel & Payment Mode Dual Graph */}
        <article className="lg:col-span-4 rounded-[16px] bg-[#FFFDF9] p-6 border border-[#E5D7CA] flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-label text-[11px] tracking-[0.14em] text-[#A5374F] uppercase">
                Acquisition &amp; Tender
              </p>
              <h3 className="font-display text-headline-md text-light-on-surface mt-0.5">
                {mixTab === 'channels' ? 'Order Channel Mix' : 'Payment Mode Split'}
              </h3>
            </div>
            <div className="flex items-center gap-0.5 p-0.5 rounded-[8px] bg-[#F4ECE2] shrink-0">
              <button
                type="button"
                onClick={() => setMixTab('channels')}
                className={`px-2.5 py-1 rounded-[6px] font-label text-[11px] whitespace-nowrap cursor-pointer ${
                  mixTab === 'channels'
                    ? 'bg-[#2D1105] text-[#FCE6B8]'
                    : 'text-[#5A4439]'
                }`}
              >
                Channels
              </button>
              <button
                type="button"
                onClick={() => setMixTab('payments')}
                className={`px-2.5 py-1 rounded-[6px] font-label text-[11px] whitespace-nowrap cursor-pointer ${
                  mixTab === 'payments'
                    ? 'bg-[#2D1105] text-[#FCE6B8]'
                    : 'text-[#5A4439]'
                }`}
              >
                Payments
              </button>
            </div>
          </div>

          {mixTab === 'channels' ? (
            <div className="flex flex-col gap-4">
              {/* Proportional Stacked Ribbon */}
              <div className="w-full h-3.5 rounded-full overflow-hidden flex bg-[#F1E7DC] gap-0.5">
                {channelMix.rows.map((row) => (
                  <div
                    key={row.label}
                    style={{ width: `${row.pct}%`, backgroundColor: row.color }}
                    title={`${row.label}: ${row.pct}%`}
                  />
                ))}
              </div>

              <div className="flex flex-col gap-3">
                {channelMix.rows.map((row) => (
                  <div key={row.label}>
                    <div className="flex items-baseline justify-between gap-2 mb-1">
                      <span className="font-label text-[12px] text-light-on-surface">
                        {row.label}
                      </span>
                      <span className="font-mono text-[12px] tabular-nums text-light-on-surface">
                        {row.count} orders · <strong>{row.pct}%</strong>
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[#F2E9DF] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${row.pct}%`, backgroundColor: row.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="w-full h-3.5 rounded-full overflow-hidden flex bg-[#F1E7DC] gap-0.5">
                {paymentMix.rows.map((row) => (
                  <div
                    key={row.label}
                    style={{ width: `${row.pct}%`, backgroundColor: row.color }}
                    title={`${row.label}: ${row.pct}%`}
                  />
                ))}
              </div>

              <div className="flex flex-col gap-2.5">
                {paymentMix.rows.map((row) => (
                  <div key={row.label}>
                    <div className="flex items-baseline justify-between gap-2 mb-1">
                      <span className="font-label text-[12px] text-light-on-surface">
                        {row.label}
                      </span>
                      <span className="font-mono text-[12px] tabular-nums text-light-on-surface">
                        ₹{row.amount.toLocaleString('en-IN')} · <strong>{row.pct}%</strong>
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[#F2E9DF] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${row.pct}%`, backgroundColor: row.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-[#EDE2D6] flex items-center justify-between text-[12px] text-light-on-surface-variant tabular-nums">
            <span>
              {mixTab === 'channels'
                ? `${channelMix.total} unified orders tracked`
                : `${paymentMix.totalCount} settled & active bills`}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('pos')}
              className="font-label text-[#411902] hover:underline cursor-pointer"
            >
              Open POS →
            </button>
          </div>
        </article>

        {/* 4-Col Live Kitchen Pipeline & Fulfillment Split */}
        <article className="lg:col-span-4 rounded-[16px] bg-[#FFFDF9] p-6 border border-[#E5D7CA] flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-label text-[11px] tracking-[0.14em] text-[#A5374F] uppercase">
                Live KDS Pulse
              </p>
              <h3 className="font-display text-headline-md text-light-on-surface mt-0.5">
                Order Status Pipeline
              </h3>
            </div>
            <span className="font-mono text-[12px] text-light-on-surface-variant tabular-nums">
              {pipelineStats.total} orders
            </span>
          </div>

          {/* Stacked Pipeline Strip */}
          <div className="flex flex-col gap-3">
            <div className="w-full h-3.5 rounded-full overflow-hidden flex bg-[#F1E7DC] gap-0.5">
              {pipelineStats.counts
                .filter((st) => st.count > 0)
                .map((st) => (
                  <div
                    key={st.status}
                    style={{ width: `${Math.max(4, st.pct)}%`, backgroundColor: st.color }}
                    title={`${st.label}: ${st.count}`}
                  />
                ))}
            </div>

            <div className="flex flex-col gap-1.5">
              {pipelineStats.counts.map((st) => (
                <button
                  key={st.status}
                  type="button"
                  onClick={() => onNavigate('orders')}
                  className="w-full px-2.5 py-1.5 rounded-[9px] hover:bg-[#FAF4EC] flex items-center justify-between gap-2 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                      style={{ backgroundColor: st.color }}
                      aria-hidden="true"
                    />
                    <span className="font-label text-[12px] text-light-on-surface truncate">
                      {st.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-[12px] tabular-nums shrink-0">
                    <span className="font-bold text-light-on-surface">{st.count}</span>
                    <span className="text-light-on-surface-variant w-8 text-right">
                      {st.pct}%
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Pickup vs Delivery Split Meter */}
          <div className="pt-3 border-t border-[#EDE2D6] flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[12px] font-label">
              <span className="text-[#411902]">
                Pickup {pipelineStats.pickupPct}% ({pipelineStats.pickupCount})
              </span>
              <span className="text-[#1D5B79]">
                Delivery {pipelineStats.deliveryPct}% ({pipelineStats.deliveryCount})
              </span>
            </div>
            <div className="w-full h-2 rounded-full overflow-hidden flex bg-[#E6EFF4]">
              <div
                className="h-full bg-[#411902]"
                style={{ width: `${pipelineStats.pickupPct}%` }}
              />
              <div
                className="h-full bg-[#1D5B79]"
                style={{ width: `${pipelineStats.deliveryPct}%` }}
              />
            </div>
          </div>
        </article>
      </section>

      {/* ROW 3: Multi-Outlet Performance + Inventory Stock Thresholds + Guest & Campaign Intelligence */}
      <section
        aria-label="Outlets, Inventory Health and Guest Loyalty Analytics"
        className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch"
      >
        {/* 4-Col Multi-Outlet Revenue & Prep Comparison */}
        <article className="lg:col-span-4 rounded-[16px] bg-[#FFFDF9] p-6 border border-[#E5D7CA] flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-label text-[11px] tracking-[0.14em] text-[#A5374F] uppercase">
                Branch Benchmark
              </p>
              <h3 className="font-display text-headline-md text-light-on-surface mt-0.5">
                Multi-Outlet Comparison
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('branches')}
              className="font-label text-[12px] text-[#411902] hover:underline whitespace-nowrap cursor-pointer"
            >
              Branches →
            </button>
          </div>

          <div className="flex flex-col gap-3.5">
            {outletComparison.map((outlet) => (
              <button
                key={outlet.id}
                type="button"
                onClick={() => onSelectOutlet?.(outlet.id)}
                className={`text-left p-3 rounded-[12px] border transition-colors cursor-pointer ${
                  selectedOutletId === outlet.id
                    ? 'bg-[#FAF2E6] border-[#C99A44]'
                    : 'bg-[#FAF7F2] border-[#ECE2D7] hover:border-[#D7C2B9]'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-label text-[13px] text-light-on-surface truncate">
                    {outlet.name}
                  </span>
                  <span className="font-mono text-[13px] font-bold text-[#411902] tabular-nums shrink-0">
                    ₹{outlet.baseSales.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="mt-2 w-full h-2 rounded-full bg-[#ECE2D6] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${outlet.salesPct}%`,
                      background:
                        selectedOutletId === outlet.id
                          ? 'linear-gradient(90deg, #A5374F, #C98A2E)'
                          : '#411902',
                    }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                  <span>{outlet.baseOrders} orders · {outlet.code}</span>
                  <span>{outlet.avgPrepMins}m prep</span>
                </div>
              </button>
            ))}
          </div>
        </article>

        {/* 4-Col Kitchen Inventory Health vs Reorder Threshold Graph */}
        <article className="lg:col-span-4 rounded-[16px] bg-[#FFFDF9] p-6 border border-[#E5D7CA] flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-label text-[11px] tracking-[0.14em] text-[#A5374F] uppercase">
                Kitchen Stock Telemetry
              </p>
              <h3 className="font-display text-headline-md text-light-on-surface mt-0.5">
                Inventory Health Graph
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                {stockHealth.lowCount} low · {stockHealth.watchCount} near reorder · {stockHealth.healthyCount} healthy
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="font-label text-[12px] text-[#411902] hover:underline whitespace-nowrap cursor-pointer"
            >
              Stock →
            </button>
          </div>

          <div className="flex flex-col gap-3">
            {stockHealth.rows.map((item) => {
              const barColor =
                item.state === 'low'
                  ? '#DC2626'
                  : item.state === 'watch'
                    ? '#D97706'
                    : '#1E6B43';
              return (
                <div key={item.id}>
                  <div className="flex items-baseline justify-between gap-2 mb-1">
                    <span className="font-label text-[12px] text-light-on-surface truncate">
                      {item.shortName}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums shrink-0">
                      <strong style={{ color: barColor }}>
                        {item.stockQty} {item.unit}
                      </strong>
                      <span className="text-light-on-surface-variant">
                        {' '}
                        / min {item.reorderLevel}
                      </span>
                    </span>
                  </div>
                  <div className="relative w-full h-2.5 rounded-full bg-[#F1E8DE]">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${item.fillPct}%`, backgroundColor: barColor }}
                    />
                    {/* Reorder Level Marker Line */}
                    <div
                      className="absolute -top-0.5 -bottom-0.5 w-0.5 bg-[#411902]/70 rounded-full"
                      style={{ left: `${item.thresholdPct}%` }}
                      title={`Reorder level: ${item.reorderLevel} ${item.unit}`}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-[#EDE2D6] flex items-center justify-between text-[11px] text-light-on-surface-variant">
            <span>Vertical tick marks reorder threshold</span>
            <span className="font-mono tabular-nums">{ingredients.length} items tracked</span>
          </div>
        </article>

        {/* 4-Col Guest Ratings Histogram, Loyalty Tiers & Campaign ROI */}
        <article className="lg:col-span-4 rounded-[16px] bg-[#FFFDF9] p-6 border border-[#E5D7CA] flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-label text-[11px] tracking-[0.14em] text-[#A5374F] uppercase">
                Guest &amp; Loyalty Pulse
              </p>
              <h3 className="font-display text-headline-md text-light-on-surface mt-0.5">
                Ratings &amp; Scoop Club
              </h3>
            </div>
            <div className="text-right">
              <p className="font-display text-headline-md text-[#411902] tabular-nums leading-none">
                {guestIntelligence.avgRating} ★
              </p>
              <p className="font-mono text-[11px] text-light-on-surface-variant tabular-nums mt-0.5">
                {guestIntelligence.totalReviews} reviews
              </p>
            </div>
          </div>

          {/* 5-Star to 1-Star Rating Histogram */}
          <div className="flex flex-col gap-1.5">
            {guestIntelligence.ratingBars.map((row) => (
              <div key={row.star} className="flex items-center gap-2.5">
                <span className="font-mono text-[11px] text-[#5C4438] w-6 tabular-nums">
                  {row.star}★
                </span>
                <div className="flex-1 h-2 rounded-full bg-[#F1E8DE] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#D1952C]"
                    style={{ width: `${row.pct}%` }}
                  />
                </div>
                <span className="font-mono text-[11px] text-light-on-surface-variant w-10 text-right tabular-nums">
                  {row.count} ({row.pct}%)
                </span>
              </div>
            ))}
          </div>

          {/* Scoop Club Tier Distribution Bar */}
          <div className="pt-3 border-t border-[#EDE2D6] flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-label text-[12px] text-light-on-surface">
                Scoop Club Tiers ({guestIntelligence.totalCustomers} Members)
              </span>
              <button
                type="button"
                onClick={() => onNavigate('customers')}
                className="font-label text-[11px] text-[#411902] hover:underline cursor-pointer"
              >
                Directory →
              </button>
            </div>
            <div className="w-full h-2.5 rounded-full overflow-hidden flex bg-[#F1E8DE] gap-0.5">
              <div
                style={{ width: `${guestIntelligence.goldPct}%`, backgroundColor: '#C98A2E' }}
                title={`Gold Scoop: ${guestIntelligence.goldCount}`}
              />
              <div
                style={{ width: `${guestIntelligence.silverPct}%`, backgroundColor: '#8B7B72' }}
                title={`Silver Cone: ${guestIntelligence.silverCount}`}
              />
              <div
                style={{ width: `${guestIntelligence.regularPct}%`, backgroundColor: '#6B3418' }}
                title={`Regular: ${guestIntelligence.regularCount}`}
              />
            </div>
            <div className="flex items-center justify-between font-mono text-[11px] text-light-on-surface-variant tabular-nums">
              <span>Gold: {guestIntelligence.goldCount}</span>
              <span>Silver: {guestIntelligence.silverCount}</span>
              <span>Regular: {guestIntelligence.regularCount}</span>
            </div>
          </div>

          {/* Marketing Campaign Attributed ROI Strip */}
          <button
            type="button"
            onClick={() => onNavigate('marketing')}
            className="w-full rounded-[12px] bg-[#FAF4EC] hover:bg-[#F4EAE0] border border-[#EAE0D5] px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors cursor-pointer"
          >
            <div className="text-left">
              <p className="font-label text-[11px] text-light-on-surface-variant">
                Marketing ROI · {guestIntelligence.activeCampaignCount} Active Campaigns
              </p>
              <p className="font-mono text-[13px] font-bold text-[#1E6B43] tabular-nums">
                ₹{guestIntelligence.campaignRev.toLocaleString('en-IN')} ·{' '}
                {guestIntelligence.campaignRedemptions} redemptions
              </p>
            </div>
            <span className="material-symbols-outlined text-[#411902] text-title-md shrink-0" aria-hidden="true">
              arrow_forward
            </span>
          </button>
        </article>
      </section>
    </div>
  );
}
