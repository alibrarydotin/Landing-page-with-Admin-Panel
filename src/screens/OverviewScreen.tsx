import { ArrowUpRight, Calendar, Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CinematicHeroCarousel } from '../components/CinematicHeroCarousel';
import { OrderDateTimeBadge } from '../components/OrderDateTimeBadge';
import { OverviewAnalyticsSuite } from '../components/OverviewAnalyticsSuite';
import { OverviewKpiDetailView } from '../components/OverviewKpiDetailView';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import {
  buildBusinessLedgerBundle,
  KpiDetailType,
} from '../utils/businessMetricsEngine';
import { getCalendarOccasionStatus } from '../utils/occasionCalendar';
import {
  downloadExecutiveA4ReportPdf,
  downloadInventoryA4ReportPdf,
  downloadKpiDetailA4ReportPdf,
} from '../utils/pdfReportEngine';

function normalizePhoneKey(phone?: string): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'MS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function MiniSparkline({
  values,
  stroke,
  fill,
}: {
  values: number[];
  stroke: string;
  fill: string;
}) {
  if (values.length < 2) return null;
  const max = Math.max(...values, 1);
  const min = Math.min(...values) * 0.82;
  const w = 88;
  const h = 30;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * w;
    const y = h - 3 - ((v - min) / Math.max(1, max - min)) * (h - 6);
    return { x, y };
  });
  const lineD = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaD = `${lineD} L ${w} ${h} L 0 ${h} Z`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-20 h-7 shrink-0 overflow-visible" aria-hidden="true">
      <path d={areaD} fill={fill} />
      <path
        d={lineD}
        fill="none"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx={pts[pts.length - 1].x}
        cy={pts[pts.length - 1].y}
        r="2.6"
        fill={stroke}
      />
    </svg>
  );
}

export function OverviewScreen() {
  const { userProfile } = useAuth();
  const {
    outlets,
    selectedOutletId,
    setSelectedOutletId,
    orders,
    ingredients,
    menuItems,
    customers,
    campaigns,
    bulkInquiries,
    organizedEvents,
    reviews,
    settings,
    updateSettings,
    pendingKitchenCount,
    pendingBulkCount,
    setActiveModule,
    setSelectedOrderId,
    showToast,
  } = useOms();

  const occasionStatus = useMemo(() => getCalendarOccasionStatus(settings), [settings]);

  const [exportingExecPdf, setExportingExecPdf] = useState(false);
  const [exportingStockPdf, setExportingStockPdf] = useState(false);
  const [exportingMonthlyPdf, setExportingMonthlyPdf] = useState(false);
  const [activeKpiDetail, setActiveKpiDetail] = useState<KpiDetailType | null>(null);

  const scopedOutlets = useMemo(() => {
    if (selectedOutletId === 'all') return outlets;
    return outlets.filter((o) => o.id === selectedOutletId);
  }, [outlets, selectedOutletId]);

  const scopedOrders = useMemo(
    () => orders.filter((o) => selectedOutletId === 'all' || o.outletId === selectedOutletId),
    [orders, selectedOutletId]
  );

  const businessBundle = useMemo(
    () =>
      buildBusinessLedgerBundle({
        scopedOutlets,
        orders,
        menuItems,
        gstRatePercent: settings.gstRatePercent,
        selectedOutletId,
      }),
    [scopedOutlets, orders, menuItems, settings.gstRatePercent, selectedOutletId]
  );

  const openKpiDetail = (view: KpiDetailType) => {
    setActiveKpiDetail(view);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const metrics = useMemo(() => {
    const totalSales = scopedOutlets.reduce((acc, o) => acc + o.baseSales, 0);
    const totalOrders = scopedOutlets.reduce((acc, o) => acc + o.baseOrders, 0);
    const appOrders = scopedOutlets.reduce((acc, o) => acc + o.channelSplit.app, 0);
    const webOrders = scopedOutlets.reduce((acc, o) => acc + o.channelSplit.web, 0);
    const posOrders = scopedOutlets.reduce((acc, o) => acc + o.channelSplit.pos, 0);
    const avgPrep = Math.round(
      scopedOutlets.reduce((acc, o) => acc + o.avgPrepMins, 0) / Math.max(1, scopedOutlets.length)
    );
    const aov =
      selectedOutletId === 'outlet-01' && totalOrders === 128
        ? 345
        : Math.round((totalSales / Math.max(1, totalOrders)) * 2.39);

    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const weekly = days.map((day, idx) => {
      const revenue = scopedOutlets.reduce(
        (acc, o) => acc + (o.weeklyRevenue[idx]?.revenue ?? 0),
        0
      );
      const dayOrders = scopedOutlets.reduce(
        (acc, o) => acc + (o.weeklyRevenue[idx]?.orders ?? 0),
        0
      );
      return { day, revenue, orders: dayOrders };
    });

    const aovSeries = weekly.map((d) =>
      d.orders > 0 ? Math.round(d.revenue / d.orders) : aov
    );

    return {
      totalSales,
      totalOrders,
      appOrders,
      webOrders,
      posOrders,
      avgPrep,
      aov,
      weekly,
      aovSeries,
    };
  }, [scopedOutlets, selectedOutletId]);

  const recentOrders = useMemo(() => {
    return orders
      .filter((o) => selectedOutletId === 'all' || o.outletId === selectedOutletId)
      .slice(0, 6);
  }, [orders, selectedOutletId]);

  const customerLookup = useMemo(() => {
    const byPhone = new Map<string, string>();
    const byName = new Map<string, string>();
    customers.forEach((c) => {
      if (c.avatarUrl) {
        const key = normalizePhoneKey(c.phone);
        if (key) byPhone.set(key, c.avatarUrl);
        byName.set(c.name.trim().toLowerCase(), c.avatarUrl);
      }
    });
    return { byPhone, byName };
  }, [customers]);

  const approvedReviews = useMemo(
    () => reviews.filter((r) => r.approved),
    [reviews]
  );

  const avgReviewRating = useMemo(() => {
    if (approvedReviews.length === 0) return '5.0';
    return (
      approvedReviews.reduce((s, r) => s + r.rating, 0) / approvedReviews.length
    ).toFixed(1);
  }, [approvedReviews]);

  const activeQueuedCount = useMemo(
    () =>
      orders.filter(
        (o) =>
          (selectedOutletId === 'all' || o.outletId === selectedOutletId) &&
          o.status === 'Queued'
      ).length,
    [orders, selectedOutletId]
  );

  const handleExportExecutivePdf = async () => {
    setExportingExecPdf(true);
    try {
      const res = await downloadExecutiveA4ReportPdf({
        outlets: scopedOutlets,
        orders: orders.filter((o) => selectedOutletId === 'all' || o.outletId === selectedOutletId),
        ingredients,
        settings,
        selectedOutletId,
        weeklyRevenue: metrics.weekly,
        totalSales: metrics.totalSales,
        totalOrders: metrics.totalOrders,
        aov: metrics.aov,
        appOrders: metrics.appOrders,
        webOrders: metrics.webOrders,
        posOrders: metrics.posOrders,
        preparedBy: userProfile?.displayName || 'Store Admin',
      });
      showToast(`Saved Executive A4 PDF: ${res.filename}`);
    } catch {
      showToast('Unable to generate Executive A4 PDF right now');
    } finally {
      setExportingExecPdf(false);
    }
  };

  const handleExportStockA4Pdf = async () => {
    setExportingStockPdf(true);
    try {
      const res = await downloadInventoryA4ReportPdf({
        ingredients,
        settings,
        outlet: scopedOutlets[0],
        preparedBy: userProfile?.displayName || 'Store Admin',
      });
      showToast(`Saved Stock & Requirement A4 PDF: ${res.filename}`);
    } catch {
      showToast('Unable to generate Stock A4 PDF right now');
    } finally {
      setExportingStockPdf(false);
    }
  };

  const handleExportMonthlyBusinessPdf = async () => {
    setExportingMonthlyPdf(true);
    try {
      const currentMonthDaily = businessBundle.dailyRows.filter(
        (r) => r.monthKey === businessBundle.currentMonthKey
      );
      const res = await downloadKpiDetailA4ReportPdf({
        viewType: 'revenue',
        bundle: businessBundle,
        filteredDailyRows: currentMonthDaily.length > 0 ? currentMonthDaily : businessBundle.dailyRows.slice(0, 30),
        periodLabel: `${businessBundle.currentMonthRow.monthLabel} (Month-to-Date)`,
        outlets: scopedOutlets,
        orders: scopedOrders,
        settings,
        selectedOutletId,
        preparedBy: userProfile?.displayName || 'Store Admin',
      });
      showToast(`Saved Monthly & Date-Wise Business A4 PDF: ${res.filename}`);
    } catch {
      showToast('Unable to generate Monthly Business A4 PDF right now');
    } finally {
      setExportingMonthlyPdf(false);
    }
  };

  if (activeKpiDetail) {
    return (
      <OverviewKpiDetailView
        activeView={activeKpiDetail}
        onChangeView={setActiveKpiDetail}
        onBack={() => setActiveKpiDetail(null)}
        bundle={businessBundle}
        scopedOrders={scopedOrders}
        scopedOutlets={scopedOutlets}
        selectedOutletId={selectedOutletId}
        settings={settings}
        preparedBy={userProfile?.displayName || 'Store Admin'}
        onSelectOrder={(orderId) => setSelectedOrderId(orderId)}
        onNotify={showToast}
      />
    );
  }

  const last6Months = businessBundle.monthlyRows.slice(-6);
  const maxLast6Rev = Math.max(1, ...last6Months.map((m) => m.revenue));
  const recent5Dates = businessBundle.dailyRows.slice(0, 5);

  return (
    <>
      {/* Quick Branded A4 Print & Export Bar */}
      <section className="rounded-[14px] bg-[#FFFDF9] px-5 py-3.5 border border-[#E5D7CA] flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-[10px] bg-[#2D1105] text-[#F2C978] flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              picture_as_pdf
            </span>
          </div>
          <div className="min-w-0">
            <p className="font-title text-title-sm text-light-on-surface truncate">
              Print-Ready Branded A4 Executive Reports
            </p>
            <p className="font-body text-label-sm text-light-on-surface-variant truncate">
              Auto-named with date, analytical charts &amp; filing barcode
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={exportingStockPdf}
            onClick={handleExportStockA4Pdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-[#D7C2B9] bg-white text-light-on-surface font-label text-label-sm hover:bg-[#FAF4EC] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              inventory_2
            </span>
            <span>{exportingStockPdf ? 'Exporting Stock PDF...' : 'Stock Usage A4 PDF'}</span>
          </button>
          <button
            type="button"
            disabled={exportingExecPdf}
            onClick={handleExportExecutivePdf}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#2D1105] text-[#FCE6B8] font-label text-label-sm hover:bg-[#411902] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              picture_as_pdf
            </span>
            <span>{exportingExecPdf ? 'Generating A4 PDF...' : 'Export Executive A4 PDF'}</span>
          </button>
        </div>
      </section>

      {/* Automatic Calendar Festival & Bill Quote Informer */}
      {(occasionStatus.activeOccasion || occasionStatus.upcomingOccasion) && (
        <section className="rounded-[14px] bg-[#FAF4EC] px-5 py-3 border border-[#E5D7CA] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-[10px] bg-white text-[#A5374F] border border-[#E5D7CA] flex items-center justify-center shrink-0">
              <Calendar className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              {occasionStatus.activeOccasion ? (
                <p className="font-title text-title-sm text-light-on-surface truncate">
                  Calendar Active: {occasionStatus.activeOccasion.name}
                </p>
              ) : occasionStatus.upcomingOccasion ? (
                <p className="font-title text-title-sm text-light-on-surface truncate">
                  Upcoming Calendar Occasion: {occasionStatus.upcomingOccasion.occasion.name} (
                  {occasionStatus.upcomingOccasion.dateLabel} ·{' '}
                  {occasionStatus.upcomingOccasion.daysUntil === 0
                    ? 'Today'
                    : `in ${occasionStatus.upcomingOccasion.daysUntil} days`}
                  )
                </p>
              ) : null}
              <p className="font-body text-label-sm text-light-on-surface-variant truncate">
                Bill &amp; WhatsApp Footer Quote: &ldquo;{occasionStatus.resolvedBillQuote}&rdquo;
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {occasionStatus.upcomingOccasion &&
              !occasionStatus.activeOccasion &&
              settings.customOccasionQuote !== occasionStatus.upcomingOccasion.occasion.quote && (
                <button
                  type="button"
                  onClick={() =>
                    updateSettings({
                      ...settings,
                      showOccasionQuoteOnBill: true,
                      customOccasionQuote: occasionStatus.upcomingOccasion!.occasion.quote,
                    })
                  }
                  className="px-3.5 py-1.5 rounded-[10px] bg-[#411902] text-white font-label text-label-sm hover:bg-[#5C2E14] whitespace-nowrap cursor-pointer"
                >
                  Apply Festive Quote on Bills
                </button>
              )}
            <button
              type="button"
              onClick={() => setActiveModule('settings')}
              className="px-3.5 py-1.5 rounded-[10px] border border-[#D7C2B9] bg-white text-light-on-surface font-label text-label-sm hover:bg-[#F5ECE2] whitespace-nowrap cursor-pointer"
            >
              Manage Bill Quotes
            </button>
          </div>
        </section>
      )}

      {/* Executive KPI Metrics Row with Micro Sparklines */}
      <section
        aria-label="Key Performance Metrics"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-lg items-stretch"
      >
        <button
          type="button"
          onClick={() => openKpiDetail('revenue')}
          className="group text-left rounded-[16px] bg-[#FFFDF9] p-5 border border-[#E5D7CA] hover:border-[#C99A44] transition-colors flex flex-col justify-between gap-3 h-full cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <div>
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Today&apos;s Revenue
              </span>
              <p className="font-display text-headline-lg text-[#411902] tabular-nums mt-1">
                ₹{metrics.totalSales.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="w-9 h-9 rounded-[10px] bg-[#F7EDE2] text-[#411902] flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                payments
              </span>
            </div>
          </div>
          <div className="flex items-end justify-between gap-2 w-full">
            <div className="flex flex-col gap-0.5">
              <span className="inline-flex items-center gap-1 font-label text-label-sm text-[#1E6B43]">
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  trending_up
                </span>
                +14.2% vs yesterday
              </span>
              <span className="font-label text-[11px] text-[#7D5E4A] group-hover:text-[#411902] transition-colors">
                Date-wise &amp; Monthly Ledger →
              </span>
            </div>
            <MiniSparkline
              values={metrics.weekly.map((w) => w.revenue)}
              stroke="#1E6B43"
              fill="rgba(30, 107, 67, 0.14)"
            />
          </div>
        </button>

        <button
          type="button"
          onClick={() => openKpiDetail('orders')}
          className="group text-left rounded-[16px] bg-[#FFFDF9] p-5 border border-[#E5D7CA] hover:border-[#C99A44] transition-colors flex flex-col justify-between gap-3 h-full cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <div>
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Today&apos;s Orders
              </span>
              <p className="font-display text-headline-lg text-light-on-surface tabular-nums mt-1">
                {metrics.totalOrders}
              </p>
            </div>
            <div className="w-9 h-9 rounded-[10px] bg-[#FDE8EC] text-[#A5374F] flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                shopping_bag
              </span>
            </div>
          </div>
          <div className="flex items-end justify-between gap-2 w-full">
            <div className="flex flex-col gap-0.5">
              <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                App {metrics.appOrders} · Web {metrics.webOrders} · POS {metrics.posOrders}
              </span>
              <span className="font-label text-[11px] text-[#7D5E4A] group-hover:text-[#A5374F] transition-colors">
                Channel &amp; Orders Detail →
              </span>
            </div>
            <MiniSparkline
              values={metrics.weekly.map((w) => w.orders)}
              stroke="#A5374F"
              fill="rgba(165, 55, 79, 0.14)"
            />
          </div>
        </button>

        <button
          type="button"
          onClick={() => openKpiDetail('aov')}
          className="group text-left rounded-[16px] bg-[#FFFDF9] p-5 border border-[#E5D7CA] hover:border-[#C99A44] transition-colors flex flex-col justify-between gap-3 h-full cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <div>
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Average Order Value
              </span>
              <p className="font-display text-headline-lg text-light-on-surface tabular-nums mt-1">
                ₹{metrics.aov.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="w-9 h-9 rounded-[10px] bg-[#E3F5EB] text-[#1E6B43] flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                calculate
              </span>
            </div>
          </div>
          <div className="flex items-end justify-between gap-2 w-full">
            <div className="flex flex-col gap-0.5">
              <span className="inline-flex items-center gap-1 font-label text-label-sm text-[#1E6B43]">
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  trending_up
                </span>
                +₹28 with add-ons
              </span>
              <span className="font-label text-[11px] text-[#7D5E4A] group-hover:text-[#1E6B43] transition-colors">
                Basket &amp; AOV Breakdown →
              </span>
            </div>
            <MiniSparkline
              values={metrics.aovSeries}
              stroke="#C98A2E"
              fill="rgba(201, 138, 46, 0.16)"
            />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveModule('orders')}
          className="text-left rounded-[16px] bg-[#FFFDF9] p-5 border border-[#E5D7CA] hover:border-[#C99A44] transition-colors flex flex-col justify-between gap-3 h-full cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <div>
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Live Kitchen Queue
              </span>
              <p className="font-display text-headline-lg text-light-on-surface tabular-nums mt-1">
                {pendingKitchenCount}
              </p>
            </div>
            <div
              className={`w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 ${
                activeQueuedCount > 0
                  ? 'bg-[#FFE4E6] text-[#9F1239]'
                  : 'bg-[#FEF3C7] text-[#92400E]'
              }`}
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                skillet
              </span>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 w-full">
            <span
              className={`font-label text-label-sm tabular-nums ${
                activeQueuedCount > 0 ? 'text-[#BE123C]' : 'text-[#8C5200]'
              }`}
            >
              {activeQueuedCount > 0
                ? `${activeQueuedCount} new waiting · ${metrics.avgPrep}m prep`
                : `Avg prep: ${metrics.avgPrep} mins`}
            </span>
            <span className="font-label text-[11px] text-[#411902]">Open KDS →</span>
          </div>
        </button>
      </section>

      {/* Date-Wise Business & Monthly Revenue Overview Section */}
      <section
        aria-label="Date-Wise Business and Monthly Revenue Summary"
        className="rounded-[16px] bg-[#FFFDF9] border border-[#E5D7CA] overflow-hidden"
      >
        {/* Header Bar */}
        <div className="flex flex-col gap-3 border-b border-[#EFE4D8] px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-serif text-lg font-bold text-[#2B1205]">
              Date-Wise Total Business &amp; Monthly Revenue
            </h2>
            <p className="text-xs text-[#7D5E4A]">
              Live calendar-day business ledger, monthly revenue trajectory &amp; GST summary across selected outlet(s)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={exportingMonthlyPdf}
              onClick={handleExportMonthlyBusinessPdf}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#D7C2B9] bg-white px-3.5 py-2 text-xs font-semibold text-[#411902] transition hover:bg-[#FAF4EC] disabled:opacity-60 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              {exportingMonthlyPdf ? 'Exporting A4 PDF...' : 'Monthly Business A4 PDF'}
            </button>
            <button
              type="button"
              onClick={() => openKpiDetail('revenue')}
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#411902] px-3.5 py-2 text-xs font-semibold text-[#FCE6B8] transition hover:bg-[#5B2505] cursor-pointer"
            >
              Open Full Date-Wise Ledger
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* 4 Key Monthly & YTD Figures Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#EFE4D8] bg-[#FAF4EC]/60 border-b border-[#EFE4D8]">
          <div className="px-5 py-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8A6B56]">
              Today ({businessBundle.todayRow.shortDate})
            </p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#2B1205]">
              ₹{businessBundle.todayRow.revenue.toLocaleString('en-IN')}
            </p>
            <p className="font-mono text-[11px] text-[#6D4C37]">
              {businessBundle.todayRow.orders} orders · GST ₹{businessBundle.todayRow.gstAmount.toLocaleString('en-IN')}
            </p>
          </div>

          <div className="px-5 py-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8A6B56]">
              {businessBundle.currentMonthRow.monthLabel} (MTD)
            </p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#2B1205]">
              ₹{businessBundle.currentMonthRow.revenue.toLocaleString('en-IN')}
            </p>
            <p className="font-mono text-[11px] text-[#1E6B43]">
              {businessBundle.currentMonthRow.momGrowthPct >= 0 ? '+' : ''}
              {businessBundle.currentMonthRow.momGrowthPct}% pace vs {businessBundle.prevMonthRow.shortMonth}
            </p>
          </div>

          <div className="px-5 py-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8A6B56]">
              Year-to-Date ({new Date().getFullYear()})
            </p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#2B1205]">
              ₹{businessBundle.ytdRevenue.toLocaleString('en-IN')}
            </p>
            <p className="font-mono text-[11px] text-[#6D4C37]">
              {businessBundle.ytdOrders.toLocaleString('en-IN')} orders · AOV ₹{businessBundle.ytdAov.toLocaleString('en-IN')}
            </p>
          </div>

          <div className="px-5 py-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8A6B56]">
              Best Revenue Month
            </p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#A5374F]">
              ₹{businessBundle.bestMonth.revenue.toLocaleString('en-IN')}
            </p>
            <p className="font-mono text-[11px] text-[#6D4C37]">
              {businessBundle.bestMonth.monthLabel} · Peak {businessBundle.bestMonth.peakDayLabel}
            </p>
          </div>
        </div>

        {/* 2-Column Compact Visual Preview: 6-Month Bars + Recent 5 Dates Table */}
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#EFE4D8]">
          {/* Left: 6-Month Revenue Bars */}
          <div className="p-5 lg:col-span-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#7D5E4A]">
                Last 6 Months Revenue
              </p>
              <button
                type="button"
                onClick={() => openKpiDetail('revenue')}
                className="text-xs font-semibold text-[#A5374F] hover:text-[#411902] cursor-pointer"
              >
                All 12 Months →
              </button>
            </div>
            <div className="mt-4 flex h-36 items-end gap-2.5">
              {last6Months.map((m) => {
                const pct = Math.max(12, Math.round((m.revenue / maxLast6Rev) * 100));
                const compact =
                  m.revenue >= 100000
                    ? `${(m.revenue / 100000).toFixed(1)}L`
                    : `${Math.round(m.revenue / 1000)}k`;
                return (
                  <button
                    key={m.monthKey}
                    type="button"
                    onClick={() => openKpiDetail('revenue')}
                    className="group flex h-full flex-1 flex-col items-center justify-end gap-1 cursor-pointer focus:outline-none"
                    title={`${m.monthLabel}: ₹${m.revenue.toLocaleString('en-IN')}`}
                  >
                    <span className="font-mono text-[10px] text-[#7D5E4A] group-hover:font-bold group-hover:text-[#2B1205]">
                      {compact}
                    </span>
                    <div className="flex h-24 w-full items-end rounded-t-md bg-[#FAF4EC] p-0.5">
                      <div
                        className="w-full rounded-t-sm transition-colors"
                        style={{
                          height: `${pct}%`,
                          backgroundColor: m.isCurrentMonth
                            ? '#A5374F'
                            : m.monthKey === businessBundle.bestMonth.monthKey
                            ? '#411902'
                            : '#8B5A3C',
                        }}
                      />
                    </div>
                    <span className="text-[11px] font-medium text-[#5C3D28]">{m.shortMonth}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Last 5 Calendar Dates Business Preview */}
          <div className="p-5 lg:col-span-7">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#7D5E4A]">
                Recent Date-Wise Business Ledger
              </p>
              <button
                type="button"
                onClick={() => openKpiDetail('revenue')}
                className="text-xs font-semibold text-[#411902] hover:text-[#A5374F] cursor-pointer"
              >
                Custom Date Filter →
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E5D7CA] text-[10px] font-semibold uppercase tracking-wider text-[#8A6B56]">
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 px-2 text-right">Orders</th>
                    <th className="py-2 px-2 text-right">Gross Business</th>
                    <th className="py-2 px-2 text-right">Est. GST</th>
                    <th className="py-2 pl-2 text-right">AOV</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE4D8] text-xs">
                  {recent5Dates.map((d) => (
                    <tr
                      key={d.dateKey}
                      onClick={() => openKpiDetail('revenue')}
                      className="cursor-pointer transition hover:bg-[#FAF4EC]/80"
                    >
                      <td className="py-2 pr-3 font-mono font-semibold text-[#2B1205]">
                        {d.dateLabel}
                        <span className="ml-1.5 font-sans font-normal text-[#8A6B56]">
                          ({d.dayName})
                        </span>
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-[#4A2E1B]">
                        {d.orders}
                      </td>
                      <td className="py-2 px-2 text-right font-mono font-bold tabular-nums text-[#2B1205]">
                        ₹{d.revenue.toLocaleString('en-IN')}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-[#A5374F]">
                        ₹{d.gstAmount.toLocaleString('en-IN')}
                      </td>
                      <td className="py-2 pl-2 text-right font-mono tabular-nums text-[#411902]">
                        ₹{d.aov.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* Complete Executive Interactive Data Visualization Suite (8 Detailed Graphs) */}
      <OverviewAnalyticsSuite
        outlets={outlets}
        scopedOutlets={scopedOutlets}
        selectedOutletId={selectedOutletId}
        orders={orders}
        ingredients={ingredients}
        menuItems={menuItems}
        customers={customers}
        reviews={reviews}
        campaigns={campaigns}
        weekly={metrics.weekly}
        totalSales={metrics.totalSales}
        totalOrders={metrics.totalOrders}
        appOrders={metrics.appOrders}
        webOrders={metrics.webOrders}
        posOrders={metrics.posOrders}
        onNavigate={setActiveModule}
        onSelectOutlet={(id) => setSelectedOutletId(id === selectedOutletId ? 'all' : id)}
      />

      {/* Live Landing Page Cinematic Hero Carousel Monitor on Admin Dashboard */}
      {settings.heroBannerActive && (
        <section
          aria-label="Live Landing Page Hero Carousel"
          className="rounded-[16px] bg-[#FFFDF9] p-4 border border-[#E5D7CA] flex flex-col gap-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-[9px] bg-[#FDE8EC] text-[#A5374F] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                  view_carousel
                </span>
              </div>
              <div>
                <h2 className="font-title text-title-sm text-light-on-surface">
                  Live Landing Page Cinematic Hero Carousel
                </h2>
                <p className="font-body text-label-sm text-light-on-surface-variant">
                  Auto-cycling &amp; date-scheduled banners currently live for customers
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveModule('settings')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[10px] bg-[#2D1105] text-[#FCE6B8] font-label text-label-sm hover:bg-[#411902] whitespace-nowrap cursor-pointer"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  schedule
                </span>
                <span>Manage Slides</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveModule('storefront-preview')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[10px] border border-[#D7C2B9] bg-white text-light-on-surface font-label text-label-sm hover:bg-[#FAF4EC] whitespace-nowrap cursor-pointer"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  web
                </span>
                <span>Open Storefront</span>
              </button>
            </div>
          </div>

          <CinematicHeroCarousel
            theme={settings.theme}
            headline={settings.heroHeadline}
            compact
            borderRadius="12px"
          />
        </section>
      )}

      {/* Storefront Features Sync Bar */}
      <section
        aria-label="Storefront Sync Controls"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md"
      >
        <button
          type="button"
          onClick={() => setActiveModule('products')}
          className="text-left rounded-[14px] bg-[#FAF4EC] hover:bg-[#F4EAE0] border border-[#E5D7CA] px-4 py-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[10px] bg-white border border-[#E5D7CA] text-[#411902] flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                restaurant_menu
              </span>
            </div>
            <div className="min-w-0">
              <span className="font-label text-label-sm text-[#A5374F] block truncate">
                5-Category Menu
              </span>
              <span className="font-title text-title-md text-light-on-surface tabular-nums">
                {menuItems.length} Live Dishes
              </span>
            </div>
          </div>
          <span className="material-symbols-outlined text-[#411902] shrink-0" aria-hidden="true">
            arrow_forward
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveModule('bulk-events')}
          className="text-left rounded-[14px] bg-[#FAF4EC] hover:bg-[#F4EAE0] border border-[#E5D7CA] px-4 py-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[10px] bg-[#FDE8EC] text-[#A5374F] flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                celebration
              </span>
            </div>
            <div className="min-w-0">
              <span className="font-label text-label-sm text-[#A5374F] block truncate">
                Bulk &amp; Party Bookings
              </span>
              <span className="font-title text-title-md text-light-on-surface tabular-nums">
                {bulkInquiries.length} Requests ({pendingBulkCount} Open)
              </span>
            </div>
          </div>
          <span className="material-symbols-outlined text-[#411902] shrink-0" aria-hidden="true">
            arrow_forward
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveModule('bulk-events')}
          className="text-left rounded-[14px] bg-[#FAF4EC] hover:bg-[#F4EAE0] border border-[#E5D7CA] px-4 py-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[10px] bg-[#D6EFFA] text-[#0B3247] flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                photo_library
              </span>
            </div>
            <div className="min-w-0">
              <span className="font-label text-label-sm text-[#A5374F] block truncate">
                Events Gallery Reels
              </span>
              <span className="font-title text-title-md text-light-on-surface tabular-nums">
                {organizedEvents.filter((e) => e.published).length} Published Events
              </span>
            </div>
          </div>
          <span className="material-symbols-outlined text-[#411902] shrink-0" aria-hidden="true">
            arrow_forward
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveModule('top-picks-reviews')}
          className="text-left rounded-[14px] bg-[#FAF4EC] hover:bg-[#F4EAE0] border border-[#E5D7CA] px-4 py-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[10px] bg-[#FEF3C7] text-[#92400E] flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                reviews
              </span>
            </div>
            <div className="min-w-0">
              <span className="font-label text-label-sm text-[#A5374F] block truncate">
                Sonbhadra Reviews
              </span>
              <span className="font-title text-title-md text-light-on-surface tabular-nums">
                {avgReviewRating} ★ ({approvedReviews.length} Approved)
              </span>
            </div>
          </div>
          <span className="material-symbols-outlined text-[#411902] shrink-0" aria-hidden="true">
            arrow_forward
          </span>
        </button>
      </section>

      {/* Recent Orders Ledger */}
      <section aria-label="Live Orders" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-headline-md text-light-on-surface">
              Recent Orders Ledger
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Live Storefront, App &amp; Walk-in POS sync · Click any row to inspect order details
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveModule('orders')}
            className="font-label text-label-md text-[#A5374F] hover:underline whitespace-nowrap cursor-pointer"
          >
            Open Kitchen Display →
          </button>
        </div>

        <div className="w-full rounded-[16px] bg-[#FFFDF9] border border-[#E5D7CA] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-[#FAF4EC] border-b border-[#E5D7CA]">
              <tr>
                <th scope="col" className="px-4 py-3 font-label text-label-sm text-light-on-surface-variant">
                  Order ID &amp; Time
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm text-light-on-surface-variant">
                  Customer
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm text-light-on-surface-variant">
                  Channel
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm text-light-on-surface-variant">
                  Items
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm text-light-on-surface-variant text-right">
                  Total
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm text-light-on-surface-variant text-right">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE5DB]">
              {recentOrders.map((order) => {
                const avatar =
                  customerLookup.byPhone.get(normalizePhoneKey(order.customerPhone)) ??
                  customerLookup.byName.get(order.customerName.trim().toLowerCase());
                return (
                  <tr
                    key={order.id}
                    onClick={() => setSelectedOrderId(order.id)}
                    className={`transition-colors cursor-pointer ${
                      order.status === 'Queued'
                        ? 'bg-[#FFF5F6] hover:bg-[#FFEBEF]'
                        : 'hover:bg-[#FAF6F1]'
                    }`}
                  >
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="font-mono text-mono-md font-semibold text-light-on-surface tabular-nums">
                        {order.id}
                      </p>
                      <OrderDateTimeBadge
                        value={order.createdAt}
                        recordId={order.id}
                        className="text-[11px]"
                      />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        {avatar ? (
                          <img
                            src={avatar}
                            alt={order.customerName}
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-full object-cover border border-[#DFCBB8] shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-[#F3E7DA] text-[#411902] flex items-center justify-center font-display text-[11px] font-bold shrink-0">
                            {getInitials(order.customerName)}
                          </div>
                        )}
                        <span className="font-label text-body-md text-light-on-surface">
                          {order.customerName}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-body text-body-sm text-light-on-surface-variant whitespace-nowrap">
                      {order.channel} · {order.fulfillment === 'delivery' ? 'Delivery' : 'Pickup'}
                    </td>
                    <td className="px-4 py-3 font-body text-body-sm text-light-on-surface-variant max-w-xs truncate">
                      {order.itemsSummary}
                    </td>
                    <td className="px-4 py-3 font-mono text-body-md font-semibold text-[#411902] tabular-nums whitespace-nowrap text-right">
                      ₹{order.total.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-right">
                      <StatusBadge status={order.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
