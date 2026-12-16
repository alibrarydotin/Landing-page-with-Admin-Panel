import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  Download,
  IndianRupee,
  Layers,
  ReceiptText,
  Search,
  ShoppingBag,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { Order, Outlet, StoreSettings } from '../types/oms';
import {
  BusinessLedgerBundle,
  DailyBusinessRow,
  DatePresetId,
  formatDateKeyPretty,
  KpiDetailType,
} from '../utils/businessMetricsEngine';
import { downloadKpiDetailA4ReportPdf } from '../utils/pdfReportEngine';

interface OverviewKpiDetailViewProps {
  activeView: KpiDetailType;
  onChangeView: (view: KpiDetailType) => void;
  onBack: () => void;
  bundle: BusinessLedgerBundle;
  scopedOrders: Order[];
  scopedOutlets: Outlet[];
  selectedOutletId: string;
  settings: StoreSettings;
  preparedBy: string;
  onSelectOrder: (orderId: string) => void;
  onNotify: (msg: string) => void;
}

type ExtendedPreset = DatePresetId | '90d' | 'month';

function formatInrUi(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `₹${safe.toLocaleString('en-IN')}`;
}

function formatCompactInr(amount: number): string {
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(2)}L`;
  if (amount >= 1000) return `₹${(amount / 1000).toFixed(1)}k`;
  return `₹${Math.round(amount)}`;
}

export const OverviewKpiDetailView: React.FC<OverviewKpiDetailViewProps> = ({
  activeView,
  onChangeView,
  onBack,
  bundle,
  scopedOrders,
  scopedOutlets,
  selectedOutletId,
  settings,
  preparedBy,
  onSelectOrder,
  onNotify,
}) => {
  const [preset, setPreset] = useState<ExtendedPreset>('this-month');
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(bundle.currentMonthKey);
  const [fromDate, setFromDate] = useState<string>(() => {
    const firstOfMonth = bundle.dailyRows.find((r) => r.monthKey === bundle.currentMonthKey);
    const oldestInMonth = [...bundle.dailyRows]
      .reverse()
      .find((r) => r.monthKey === bundle.currentMonthKey);
    return oldestInMonth?.dateKey ?? firstOfMonth?.dateKey ?? bundle.todayDateKey;
  });
  const [toDate, setToDate] = useState<string>(bundle.todayDateKey);
  const [tableSearch, setTableSearch] = useState<string>('');
  const [orderSearch, setOrderSearch] = useState<string>('');
  const [channelFilter, setChannelFilter] = useState<'ALL' | Order['channel']>('ALL');
  const [hoveredMonthKey, setHoveredMonthKey] = useState<string | null>(null);
  const [hoveredDateKey, setHoveredDateKey] = useState<string | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);

  const scopeLabel =
    selectedOutletId === 'all'
      ? `All Outlets (${scopedOutlets.length})`
      : scopedOutlets[0]?.name || 'Selected Outlet';

  // Sync date range helpers
  const applyPreset = (next: ExtendedPreset) => {
    setPreset(next);
    const latest = bundle.todayDateKey;
    if (next === 'today') {
      setFromDate(latest);
      setToDate(latest);
    } else if (next === '7d') {
      const target = bundle.dailyRows[Math.min(6, bundle.dailyRows.length - 1)];
      setFromDate(target?.dateKey ?? latest);
      setToDate(latest);
    } else if (next === 'this-month') {
      const monthRows = bundle.dailyRows.filter((r) => r.monthKey === bundle.currentMonthKey);
      const oldest = monthRows[monthRows.length - 1];
      setFromDate(oldest?.dateKey ?? latest);
      setToDate(latest);
      setSelectedMonthKey(bundle.currentMonthKey);
    } else if (next === '30d') {
      const target = bundle.dailyRows[Math.min(29, bundle.dailyRows.length - 1)];
      setFromDate(target?.dateKey ?? latest);
      setToDate(latest);
    } else if (next === '90d') {
      const target = bundle.dailyRows[bundle.dailyRows.length - 1];
      setFromDate(target?.dateKey ?? latest);
      setToDate(latest);
    }
  };

  const applyMonthFilter = (monthKey: string) => {
    setSelectedMonthKey(monthKey);
    const matching = bundle.dailyRows.filter((r) => r.monthKey === monthKey);
    if (matching.length > 0) {
      setPreset('month');
      setFromDate(matching[matching.length - 1].dateKey);
      setToDate(matching[0].dateKey);
    } else {
      // Selected an older month beyond 90-day daily ledger — keep highlighting it in monthly view
      setPreset('month');
    }
  };

  // Filtered Date-Wise rows
  const filteredDailyRows = useMemo<DailyBusinessRow[]>(() => {
    let base: DailyBusinessRow[];
    if (preset === 'today') {
      base = bundle.dailyRows.slice(0, 1);
    } else if (preset === '7d') {
      base = bundle.dailyRows.slice(0, 7);
    } else if (preset === 'this-month') {
      base = bundle.dailyRows.filter((r) => r.monthKey === bundle.currentMonthKey);
    } else if (preset === '30d') {
      base = bundle.dailyRows.slice(0, 30);
    } else if (preset === '90d') {
      base = bundle.dailyRows;
    } else if (preset === 'month') {
      const byMonth = bundle.dailyRows.filter((r) => r.monthKey === selectedMonthKey);
      base = byMonth.length > 0 ? byMonth : bundle.dailyRows.slice(0, 30);
    } else {
      const minKey = fromDate <= toDate ? fromDate : toDate;
      const maxKey = fromDate <= toDate ? toDate : fromDate;
      base = bundle.dailyRows.filter((r) => r.dateKey >= minKey && r.dateKey <= maxKey);
    }
    return base.length > 0 ? base : [bundle.todayRow];
  }, [bundle.dailyRows, bundle.currentMonthKey, bundle.todayRow, preset, selectedMonthKey, fromDate, toDate]);

  const searchedDailyRows = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    if (!q) return filteredDailyRows;
    return filteredDailyRows.filter(
      (r) =>
        r.dateLabel.toLowerCase().includes(q) ||
        r.dayName.toLowerCase().includes(q) ||
        r.dateKey.includes(q)
    );
  }, [filteredDailyRows, tableSearch]);

  const periodLabel = useMemo(() => {
    if (preset === 'today') return `Today (${formatDateKeyPretty(bundle.todayDateKey)})`;
    if (preset === '7d') return 'Last 7 Days';
    if (preset === 'this-month') return `${bundle.currentMonthRow.monthLabel} (Month-to-Date)`;
    if (preset === '30d') return 'Last 30 Days';
    if (preset === '90d') return 'Last 90 Days';
    if (preset === 'month') {
      const found = bundle.monthlyRows.find((m) => m.monthKey === selectedMonthKey);
      return found ? `${found.monthLabel} Ledger` : selectedMonthKey;
    }
    return `${formatDateKeyPretty(fromDate)} – ${formatDateKeyPretty(toDate)}`;
  }, [preset, bundle.todayDateKey, bundle.currentMonthRow.monthLabel, bundle.monthlyRows, selectedMonthKey, fromDate, toDate]);

  // Period aggregate metrics
  const periodTotals = useMemo(() => {
    const revenue = filteredDailyRows.reduce((s, r) => s + r.revenue, 0);
    const gst = filteredDailyRows.reduce((s, r) => s + r.gstAmount, 0);
    const net = filteredDailyRows.reduce((s, r) => s + r.netRevenue, 0);
    const orders = filteredDailyRows.reduce((s, r) => s + r.orders, 0);
    const appOrders = filteredDailyRows.reduce((s, r) => s + r.appOrders, 0);
    const webOrders = filteredDailyRows.reduce((s, r) => s + r.webOrders, 0);
    const posOrders = filteredDailyRows.reduce((s, r) => s + r.posOrders, 0);
    const upi = filteredDailyRows.reduce((s, r) => s + r.upiAmount, 0);
    const card = filteredDailyRows.reduce((s, r) => s + r.cardAmount, 0);
    const cash = filteredDailyRows.reduce((s, r) => s + r.cashAmount, 0);
    const days = Math.max(1, filteredDailyRows.length);
    const aov = Math.round(revenue / Math.max(1, orders));
    const avgDailyRev = Math.round(revenue / days);
    const avgDailyOrders = Math.round(orders / days);
    const chanTotal = Math.max(1, appOrders + webOrders + posOrders);
    return {
      revenue,
      gst,
      net,
      orders,
      appOrders,
      webOrders,
      posOrders,
      upi,
      card,
      cash,
      days,
      aov,
      avgDailyRev,
      avgDailyOrders,
      appPct: Math.round((appOrders / chanTotal) * 100),
      webPct: Math.round((webOrders / chanTotal) * 100),
      posPct: Math.round((posOrders / chanTotal) * 100),
      upiPct: Math.round((upi / Math.max(1, revenue)) * 100),
      cardPct: Math.round((card / Math.max(1, revenue)) * 100),
      cashPct: Math.round((cash / Math.max(1, revenue)) * 100),
    };
  }, [filteredDailyRows]);

  const monthlyTotals = useMemo(() => {
    const revenue = bundle.monthlyRows.reduce((s, m) => s + m.revenue, 0);
    const gst = bundle.monthlyRows.reduce((s, m) => s + m.gstAmount, 0);
    const net = bundle.monthlyRows.reduce((s, m) => s + m.netRevenue, 0);
    const orders = bundle.monthlyRows.reduce((s, m) => s + m.orders, 0);
    const aov = Math.round(revenue / Math.max(1, orders));
    return { revenue, gst, net, orders, aov };
  }, [bundle.monthlyRows]);

  const filteredLiveOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return scopedOrders.filter((o) => {
      if (channelFilter !== 'ALL' && o.channel !== channelFilter) return false;
      if (!q) return true;
      return (
        o.id.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.itemsSummary.toLowerCase().includes(q) ||
        o.status.toLowerCase().includes(q)
      );
    });
  }, [scopedOrders, orderSearch, channelFilter]);

  const activeMonthInspect = useMemo(() => {
    const targetKey = hoveredMonthKey || selectedMonthKey || bundle.currentMonthKey;
    return bundle.monthlyRows.find((m) => m.monthKey === targetKey) ?? bundle.currentMonthRow;
  }, [hoveredMonthKey, selectedMonthKey, bundle.currentMonthKey, bundle.monthlyRows, bundle.currentMonthRow]);

  const chartDailyRows = useMemo(() => {
    return [...filteredDailyRows].slice(0, 30).reverse();
  }, [filteredDailyRows]);

  const activeDateInspect = useMemo(() => {
    if (hoveredDateKey) {
      const found = chartDailyRows.find((d) => d.dateKey === hoveredDateKey);
      if (found) return found;
    }
    return chartDailyRows[chartDailyRows.length - 1] ?? bundle.todayRow;
  }, [hoveredDateKey, chartDailyRows, bundle.todayRow]);

  const handleExportPdf = async () => {
    setIsExportingPdf(true);
    try {
      const { filename, refCode } = await downloadKpiDetailA4ReportPdf({
        viewType: activeView,
        bundle,
        filteredDailyRows,
        periodLabel,
        outlets: scopedOutlets,
        orders: filteredLiveOrders,
        settings,
        selectedOutletId,
        preparedBy,
      });
      onNotify(`Branded A4 PDF ready: ${filename} (Ref: ${refCode})`);
    } catch {
      onNotify('Could not generate the A4 PDF report. Please retry.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const viewMeta: Record<KpiDetailType, { crumb: string; title: string; subtitle: string; pdfLabel: string }> = {
    revenue: {
      crumb: 'Date-Wise & Monthly Business',
      title: 'Date-Wise Total Business & Monthly Revenue',
      subtitle: 'Complete calendar-day sales ledger, GST settlement breakdown, and 12-month revenue performance.',
      pdfLabel: 'Export Business A4 PDF',
    },
    orders: {
      crumb: 'Orders & Channel Volume',
      title: 'Orders Volume, Channel Mix & Fulfillment Ledger',
      subtitle: 'Date-wise order velocity across Android App, Website & POS Counter with hourly rush and live register.',
      pdfLabel: 'Export Orders A4 PDF',
    },
    aov: {
      crumb: 'Average Order Value & Basket',
      title: 'Average Order Value (AOV) & Basket Intelligence',
      subtitle: 'Ticket size trajectory, basket value tiers, channel/payment AOV lift, and top high-value menu items.',
      pdfLabel: 'Export AOV A4 PDF',
    },
  };

  const maxMonthlyRev = Math.max(1, ...bundle.monthlyRows.map((m) => m.revenue));
  const maxDailyOrders = Math.max(1, ...chartDailyRows.map((d) => d.orders));
  const maxHourlyOrders = Math.max(1, ...bundle.hourlyOrders.map((h) => h.orders));
  const minMonthlyAov = Math.min(...bundle.monthlyRows.map((m) => m.aov));
  const maxMonthlyAov = Math.max(...bundle.monthlyRows.map((m) => m.aov));
  const aovSpan = Math.max(20, maxMonthlyAov - minMonthlyAov);

  const highValueBasketShare = bundle.basketTiers
    .filter((t) => t.id === 't3' || t.id === 't4')
    .reduce((s, t) => s + t.sharePct, 0);
  const topDriver = bundle.topAovDrivers[0];
  const peakHour = bundle.hourlyOrders.reduce(
    (best, curr) => (curr.orders > best.orders ? curr : best),
    bundle.hourlyOrders[0]
  );

  return (
    <div className="space-y-6">
      {/* 1. CLEAN 3-ZONE EXECUTIVE HEADER BAR */}
      <section className="rounded-2xl border border-[#E5D7CA] bg-[#FFFDF9] p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          {/* Left: Back + Breadcrumb + Title */}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#7D5E4A]">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5D7CA] bg-[#FAF4EC] px-2.5 py-1 font-medium text-[#411902] transition hover:border-[#411902] hover:bg-[#F3E9DD]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Overview
              </button>
              <span className="text-[#C7B4A2]">/</span>
              <span>Overview</span>
              <span className="text-[#C7B4A2]">/</span>
              <span className="font-semibold text-[#411902]">{viewMeta[activeView].crumb}</span>
              <span className="text-[#C7B4A2]">·</span>
              <span>{scopeLabel}</span>
            </div>
            <h1 className="mt-2.5 font-serif text-2xl font-bold tracking-tight text-[#2B1205]">
              {viewMeta[activeView].title}
            </h1>
            <p className="mt-0.5 text-sm text-[#7D5E4A]">{viewMeta[activeView].subtitle}</p>
          </div>

          {/* Center: 3-Tile Detail Switcher */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-xl border border-[#E5D7CA] bg-[#FAF4EC] p-1">
              {(
                [
                  { id: 'revenue', label: 'Revenue & Monthly', icon: IndianRupee },
                  { id: 'orders', label: 'Orders & Channels', icon: ShoppingBag },
                  { id: 'aov', label: 'Avg Order Value', icon: Layers },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeView === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onChangeView(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'bg-[#411902] text-[#FFFDF9]'
                        : 'text-[#6D4C37] hover:text-[#2B1205]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Right: Primary Branded A4 PDF Export */}
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={isExportingPdf}
              className="inline-flex items-center gap-2 rounded-xl bg-[#411902] px-4 py-2.5 text-xs font-semibold text-[#FFFDF9] transition hover:bg-[#5B2505] disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              {isExportingPdf ? 'Generating A4 PDF...' : viewMeta[activeView].pdfLabel}
            </button>
          </div>
        </div>

        {/* 2. DATE-WISE & MONTH FILTER TOOLBAR */}
        <div className="mt-5 flex flex-col gap-3 border-t border-[#EFE4D8] pt-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#8A6B56]">
              <Calendar className="h-3.5 w-3.5" />
              Date Scope
            </span>
            {(
              [
                { id: 'today', label: 'Today' },
                { id: '7d', label: 'Last 7 Days' },
                { id: 'this-month', label: 'This Month' },
                { id: '30d', label: 'Last 30 Days' },
                { id: '90d', label: 'Last 90 Days' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => applyPreset(btn.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  preset === btn.id
                    ? 'border-[#411902] bg-[#411902] text-[#FFFDF9]'
                    : 'border-[#E5D7CA] bg-[#FFFDF9] text-[#5C3D28] hover:border-[#C99A44] hover:bg-[#FAF4EC]'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Direct Month Selector */}
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5D7CA] bg-[#FAF4EC] px-2.5 py-1.5 text-xs text-[#5C3D28]">
              <span className="font-semibold text-[#8A6B56]">Month</span>
              <select
                value={selectedMonthKey}
                onChange={(e) => applyMonthFilter(e.target.value)}
                className="bg-transparent font-mono text-xs font-semibold text-[#2B1205] outline-none"
              >
                {[...bundle.monthlyRows].reverse().map((m) => (
                  <option key={m.monthKey} value={m.monthKey}>
                    {m.monthLabel} ({formatCompactInr(m.revenue)})
                  </option>
                ))}
              </select>
            </label>

            {/* Custom From - To Date Pickers */}
            <div className="flex items-center gap-1.5 rounded-lg border border-[#E5D7CA] bg-[#FFFDF9] px-2.5 py-1 text-xs text-[#5C3D28]">
              <span className="text-[11px] font-medium text-[#8A6B56]">From</span>
              <input
                type="date"
                value={fromDate}
                min={bundle.dailyRows[bundle.dailyRows.length - 1]?.dateKey}
                max={bundle.todayDateKey}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPreset('custom');
                }}
                className="bg-transparent font-mono text-xs font-medium text-[#2B1205] outline-none"
              />
              <span className="text-[#C7B4A2]">–</span>
              <span className="text-[11px] font-medium text-[#8A6B56]">To</span>
              <input
                type="date"
                value={toDate}
                min={bundle.dailyRows[bundle.dailyRows.length - 1]?.dateKey}
                max={bundle.todayDateKey}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPreset('custom');
                }}
                className="bg-transparent font-mono text-xs font-medium text-[#2B1205] outline-none"
              />
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* VIEW 1: REVENUE — DATE-WISE TOTAL BUSINESS & MONTHLY REVENUE LEDGER   */}
      {/* ===================================================================== */}
      {activeView === 'revenue' && (
        <>
          {/* 4-Column Executive KPI Strip */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-[#E5D7CA] bg-[#FFFDF9] p-5">
              <p className="text-xs font-medium text-[#7D5E4A]">Selected Period Business</p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#2B1205]">
                {formatInrUi(periodTotals.revenue)}
              </p>
              <p className="mt-2 text-xs text-[#7D5E4A]">
                <span className="font-mono font-semibold text-[#411902]">
                  {periodTotals.orders.toLocaleString('en-IN')}
                </span>{' '}
                orders · Avg{' '}
                <span className="font-mono font-semibold text-[#411902]">
                  {formatInrUi(periodTotals.avgDailyRev)}
                </span>
                /day
              </p>
            </div>

            <div className="rounded-2xl border border-[#E5D7CA] bg-[#FFFDF9] p-5">
              <p className="text-xs font-medium text-[#7D5E4A]">
                Net Ex-GST & Est. GST ({settings.gstRatePercent}%)
              </p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#2B1205]">
                {formatInrUi(periodTotals.net)}
              </p>
              <p className="mt-2 text-xs text-[#7D5E4A]">
                GST Liability:{' '}
                <span className="font-mono font-semibold text-[#A5374F]">
                  {formatInrUi(periodTotals.gst)}
                </span>{' '}
                · {periodTotals.days} day(s)
              </p>
            </div>

            <div className="rounded-2xl border border-[#E5D7CA] bg-[#FFFDF9] p-5">
              <p className="text-xs font-medium text-[#7D5E4A]">
                {bundle.currentMonthRow.monthLabel} (Current Month)
              </p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#2B1205]">
                {formatInrUi(bundle.currentMonthRow.revenue)}
              </p>
              <p className="mt-2 flex items-center gap-1 text-xs">
                {bundle.currentMonthRow.momGrowthPct >= 0 ? (
                  <TrendingUp className="h-3.5 w-3.5 text-[#1E6B43]" />
                ) : (
                  <TrendingDown className="h-3.5 w-3.5 text-[#B91C1C]" />
                )}
                <span
                  className={`font-mono font-semibold ${
                    bundle.currentMonthRow.momGrowthPct >= 0 ? 'text-[#1E6B43]' : 'text-[#B91C1C]'
                  }`}
                >
                  {bundle.currentMonthRow.momGrowthPct >= 0 ? '+' : ''}
                  {bundle.currentMonthRow.momGrowthPct}%
                </span>
                <span className="text-[#7D5E4A]">
                  daily pace vs {bundle.prevMonthRow.shortMonth}
                </span>
              </p>
            </div>

            <div className="rounded-2xl border border-[#E5D7CA] bg-[#FFFDF9] p-5">
              <p className="text-xs font-medium text-[#7D5E4A]">
                Year-to-Date ({new Date().getFullYear()}) Business
              </p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#2B1205]">
                {formatInrUi(bundle.ytdRevenue)}
              </p>
              <p className="mt-2 text-xs text-[#7D5E4A]">
                Peak Month:{' '}
                <span className="font-semibold text-[#411902]">{bundle.bestMonth.monthLabel}</span>{' '}
                <span className="font-mono text-[#1E6B43]">
                  ({formatCompactInr(bundle.bestMonth.revenue)})
                </span>
              </p>
            </div>
          </section>

          {/* 12-Month Revenue Trajectory + Payment Settlement Breakdown */}
          <section className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            {/* 12-Month Interactive Bar Chart */}
            <div className="rounded-2xl border border-[#E5D7CA] bg-[#FFFDF9] p-5 xl:col-span-8">
              <div className="flex flex-col gap-3 border-b border-[#EFE4D8] pb-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2 className="font-serif text-lg font-bold text-[#2B1205]">
                    12-Month Gross Revenue Trajectory
                  </h2>
                  <p className="text-xs text-[#7D5E4A]">
                    Hover or click any month column to inspect GST, net intake, and peak day
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8A6B56]">
                    {activeMonthInspect.monthLabel}
                    {activeMonthInspect.isCurrentMonth ? ' · MTD' : ''}
                  </p>
                  <p className="font-mono text-lg font-bold tabular-nums text-[#2B1205]">
                    {formatInrUi(activeMonthInspect.revenue)}
                  </p>
                  <p className="text-xs text-[#7D5E4A]">
                    {activeMonthInspect.orders.toLocaleString('en-IN')} orders · AOV{' '}
                    <span className="font-mono font-semibold text-[#411902]">
                      {formatInrUi(activeMonthInspect.aov)}
                    </span>{' '}
                    · Peak {activeMonthInspect.peakDayLabel}
                  </p>
                </div>
              </div>

              <div className="mt-5">
                <div className="flex h-56 items-end gap-2 sm:gap-3">
                  {bundle.monthlyRows.map((m) => {
                    const heightPct = Math.max(8, Math.round((m.revenue / maxMonthlyRev) * 100));
                    const isSelected = activeMonthInspect.monthKey === m.monthKey;
                    const isBest = m.monthKey === bundle.bestMonth.monthKey;
                    return (
                      <button
                        key={m.monthKey}
                        type="button"
                        onMouseEnter={() => setHoveredMonthKey(m.monthKey)}
                        onMouseLeave={() => setHoveredMonthKey(null)}
                        onClick={() => applyMonthFilter(m.monthKey)}
                        className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5 focus:outline-none"
                        title={`${m.monthLabel}: ${formatInrUi(m.revenue)} (${m.orders} orders)`}
                      >
                        <span
                          className={`font-mono text-[10px] tabular-nums transition ${
                            isSelected
                              ? 'font-bold text-[#2B1205]'
                              : 'text-[#8A6B56] opacity-80 group-hover:opacity-100'
                          }`}
                        >
                          {formatCompactInr(m.revenue).replace('₹', '')}
                        </span>
                        <div className="flex h-44 w-full items-end rounded-t-lg bg-[#FAF4EC] p-0.5">
                          <div
                            className="w-full rounded-t-md transition-all duration-200"
                            style={{
                              height: `${heightPct}%`,
                              backgroundColor: isSelected
                                ? '#A5374F'
                                : isBest
                                ? '#411902'
                                : m.isCurrentMonth
                                ? '#C98A2E'
                                : '#8B5A3C',
                            }}
                          />
                        </div>
                        <span
                          className={`text-[11px] font-medium ${
                            isSelected ? 'font-bold text-[#411902]' : 'text-[#7D5E4A]'
                          }`}
                        >
                          {m.shortMonth}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE4D8] pt-3 text-xs text-[#7D5E4A]">
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-[#411902]" />
                      Peak Month ({bundle.bestMonth.shortMonth})
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-[#C98A2E]" />
                      Current Month (MTD)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-[#A5374F]" />
                      Selected / Inspected
                    </span>
                  </div>
                  <span className="font-mono font-semibold text-[#2B1205]">
                    12-Month Total: {formatInrUi(monthlyTotals.revenue)}
                  </span>
                </div>
              </div>
            </div>

            {/* Selected Period Payment Settlement & Tax Summary */}
            <div className="flex flex-col justify-between rounded-2xl border border-[#E5D7CA] bg-[#FFFDF9] p-5 xl:col-span-4">
              <div>
                <h2 className="font-serif text-lg font-bold text-[#2B1205]">
                  Settlement & Channel Mix
                </h2>
                <p className="text-xs text-[#7D5E4A]">{periodLabel}</p>

                {/* Stacked Proportional Bar */}
                <div className="mt-4 flex h-3 w-full overflow-hidden rounded-full bg-[#EFE4D8]">
                  <div
                    style={{ width: `${periodTotals.upiPct}%` }}
                    className="bg-[#1E6B43]"
                    title={`UPI ${periodTotals.upiPct}%`}
                  />
                  <div
                    style={{ width: `${periodTotals.cardPct}%` }}
                    className="bg-[#1D5B79]"
                    title={`Card ${periodTotals.cardPct}%`}
                  />
                  <div
                    style={{ width: `${Math.max(0, 100 - periodTotals.upiPct - periodTotals.cardPct)}%` }}
                    className="bg-[#C98A2E]"
                    title={`Cash ${periodTotals.cashPct}%`}
                  />
                </div>

                <div className="mt-4 divide-y divide-[#EFE4D8]">
                  {[
                    { label: 'UPI & QR Settlements', amount: periodTotals.upi, pct: periodTotals.upiPct, dot: '#1E6B43' },
                    { label: 'Card & Online Gateway', amount: periodTotals.card, pct: periodTotals.cardPct, dot: '#1D5B79' },
                    { label: 'Cash Counter Drawer', amount: periodTotals.cash, pct: periodTotals.cashPct, dot: '#C98A2E' },
                  ].map((row) => (
                    <div key={row.label} className="flex items-center justify-between py-2.5 text-sm">
                      <span className="inline-flex items-center gap-2 text-[#4A2E1B]">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: row.dot }} />
                        {row.label}
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-[#2B1205]">
                        {formatInrUi(row.amount)}{' '}
                        <span className="text-xs font-normal text-[#8A6B56]">({row.pct}%)</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Best Day Callout (flat structural block, single elevation) */}
              <div className="mt-5 rounded-xl border border-[#E5D7CA] bg-[#FAF4EC] p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8A6B56]">
                    Highest Business Day (30d)
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#A5374F]">
                    {bundle.bestDayLast30.dateLabel}
                  </span>
                </div>
                <div className="mt-1.5 flex items-baseline justify-between">
                  <span className="font-mono text-xl font-bold tabular-nums text-[#2B1205]">
                    {formatInrUi(bundle.bestDayLast30.revenue)}
                  </span>
                  <span className="text-xs text-[#6D4C37]">
                    {bundle.bestDayLast30.orders} orders · AOV {formatInrUi(bundle.bestDayLast30.aov)}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* 12-Month Business & GST Ledger Table */}
          <section className="overflow-hidden rounded-2xl border border-[#E5D7CA] bg-[#FFFDF9]">
            <div className="flex flex-col gap-2 border-b border-[#EFE4D8] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-serif text-lg font-bold text-[#2B1205]">
                  Monthly Revenue & GST Summary Ledger
                </h2>
                <p className="text-xs text-[#7D5E4A]">
                  12-month chronological performance · Click any recent month to filter date-wise rows below
                </p>
              </div>
              <span className="font-mono text-xs font-semibold text-[#6D4C37]">
                {bundle.monthlyRows.length} Months · GST Rate {settings.gstRatePercent}%
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E5D7CA] bg-[#FAF4EC] text-[11px] font-semibold uppercase tracking-wider text-[#7D5E4A]">
                    <th className="px-5 py-3">Month</th>
                    <th className="px-4 py-3 text-right">Days</th>
                    <th className="px-4 py-3 text-right">Orders</th>
                    <th className="px-4 py-3 text-center">App / Web / POS</th>
                    <th className="px-4 py-3 text-right">Gross Business</th>
                    <th className="px-4 py-3 text-right">Est. GST</th>
                    <th className="px-4 py-3 text-right">Net Ex-GST</th>
                    <th className="px-4 py-3 text-right">Avg Ticket</th>
                    <th className="px-4 py-3 text-right">MoM Pace</th>
                    <th className="px-5 py-3 text-right">Peak Day</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE4D8] text-sm">
                  {[...bundle.monthlyRows].reverse().map((m) => {
                    const isSelected = m.monthKey === selectedMonthKey && preset === 'month';
                    return (
                      <tr
                        key={m.monthKey}
                        onClick={() => applyMonthFilter(m.monthKey)}
                        className={`cursor-pointer transition hover:bg-[#FAF4EC]/80 ${
                          isSelected ? 'bg-[#FAF4EC]' : ''
                        }`}
                      >
                        <td className="px-5 py-3 font-semibold text-[#2B1205]">
                          {m.monthLabel}
                          {m.isCurrentMonth && (
                            <span className="ml-2 font-mono text-[11px] font-medium text-[#A5374F]">
                              MTD
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#6D4C37]">
                          {m.daysCount}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-medium tabular-nums text-[#2B1205]">
                          {m.orders.toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3 text-center font-mono text-xs tabular-nums text-[#7D5E4A]">
                          {m.appOrders} / {m.webOrders} / {m.posOrders}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-[#2B1205]">
                          {formatInrUi(m.revenue)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#A5374F]">
                          {formatInrUi(m.gstAmount)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#4A2E1B]">
                          {formatInrUi(m.netRevenue)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#4A2E1B]">
                          {formatInrUi(m.aov)}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-mono font-semibold tabular-nums ${
                            m.momGrowthPct >= 0 ? 'text-[#1E6B43]' : 'text-[#B91C1C]'
                          }`}
                        >
                          {m.momGrowthPct >= 0 ? '+' : ''}
                          {m.momGrowthPct}%
                        </td>
                        <td className="px-5 py-3 text-right font-mono text-xs tabular-nums text-[#6D4C37]">
                          {m.peakDayLabel} · {formatCompactInr(m.peakDayRevenue)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-[#D7C3B0] bg-[#FAF4EC] text-sm font-bold text-[#2B1205]">
                    <td className="px-5 py-3.5">12-Month Cumulative Total</td>
                    <td className="px-4 py-3.5 text-right font-mono">—</td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                      {monthlyTotals.orders.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3.5 text-center font-mono text-xs text-[#7D5E4A]">All Channels</td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                      {formatInrUi(monthlyTotals.revenue)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#A5374F]">
                      {formatInrUi(monthlyTotals.gst)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                      {formatInrUi(monthlyTotals.net)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                      {formatInrUi(monthlyTotals.aov)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono">—</td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs text-[#6D4C37]">
                      Peak: {bundle.bestMonth.shortMonth}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          {/* Date-Wise Business Ledger Table */}
          <section className="overflow-hidden rounded-2xl border border-[#E5D7CA] bg-[#FFFDF9]">
            <div className="flex flex-col gap-3 border-b border-[#EFE4D8] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-serif text-lg font-bold text-[#2B1205]">
                  Date-Wise Total Business Ledger
                </h2>
                <p className="text-xs text-[#7D5E4A]">
                  Showing {searchedDailyRows.length} calendar date(s) · {periodLabel}
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8A6B56]" />
                <input
                  type="text"
                  value={tableSearch}
                  onChange={(e) => setTableSearch(e.target.value)}
                  placeholder="Search date or day (e.g. 15 Dec, Sun)"
                  className="w-full rounded-xl border border-[#E5D7CA] bg-[#FAF4EC] py-2 pl-8 pr-3 text-xs text-[#2B1205] placeholder:text-[#9A7D68] focus:border-[#411902] focus:bg-[#FFFDF9] focus:outline-none"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E5D7CA] bg-[#FAF4EC] text-[11px] font-semibold uppercase tracking-wider text-[#7D5E4A]">
                    <th className="px-5 py-3">Date</th>
                    <th className="px-3 py-3">Day</th>
                    <th className="px-3 py-3 text-right">Orders</th>
                    <th className="px-3 py-3 text-center">App / Web / POS</th>
                    <th className="px-3 py-3 text-right">UPI</th>
                    <th className="px-3 py-3 text-right">Card</th>
                    <th className="px-3 py-3 text-right">Cash</th>
                    <th className="px-4 py-3 text-right">Gross Business</th>
                    <th className="px-3 py-3 text-right">Est. GST</th>
                    <th className="px-3 py-3 text-right">Net Ex-GST</th>
                    <th className="px-5 py-3 text-right">AOV</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE4D8] text-sm">
                  {searchedDailyRows.map((r) => (
                    <tr key={r.dateKey} className="transition hover:bg-[#FAF4EC]/70">
                      <td className="px-5 py-2.5 font-mono text-xs font-semibold tabular-nums text-[#2B1205]">
                        {r.dateLabel}
                        {r.dateKey === bundle.todayDateKey && (
                          <span className="ml-2 font-sans text-[11px] font-semibold text-[#1E6B43]">
                            Today
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-[#6D4C37]">{r.dayName}</td>
                      <td className="px-3 py-2.5 text-right font-mono font-medium tabular-nums text-[#2B1205]">
                        {r.orders}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono text-xs tabular-nums text-[#7D5E4A]">
                        {r.appOrders} / {r.webOrders} / {r.posOrders}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[#4A2E1B]">
                        {formatInrUi(r.upiAmount)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[#4A2E1B]">
                        {formatInrUi(r.cardAmount)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[#4A2E1B]">
                        {formatInrUi(r.cashAmount)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums text-[#2B1205]">
                        {formatInrUi(r.revenue)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[#A5374F]">
                        {formatInrUi(r.gstAmount)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[#4A2E1B]">
                        {formatInrUi(r.netRevenue)}
                      </td>
                      <td className="px-5 py-2.5 text-right font-mono text-xs font-semibold tabular-nums text-[#411902]">
                        {formatInrUi(r.aov)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-[#D7C3B0] bg-[#FAF4EC] text-sm font-bold text-[#2B1205]">
                    <td className="px-5 py-3.5" colSpan={2}>
                      Selected Period Total ({periodTotals.days} day{periodTotals.days === 1 ? '' : 's'})
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums">
                      {periodTotals.orders.toLocaleString('en-IN')}
                    </td>
                    <td className="px-3 py-3.5 text-center font-mono text-xs tabular-nums text-[#6D4C37]">
                      {periodTotals.appOrders} / {periodTotals.webOrders} / {periodTotals.posOrders}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs tabular-nums">
                      {formatInrUi(periodTotals.upi)}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs tabular-nums">
                      {formatInrUi(periodTotals.card)}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs tabular-nums">
                      {formatInrUi(periodTotals.cash)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                      {formatInrUi(periodTotals.revenue)}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs tabular-nums text-[#A5374F]">
                      {formatInrUi(periodTotals.gst)}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs tabular-nums">
                      {formatInrUi(periodTotals.net)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums">
                      {formatInrUi(periodTotals.aov)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>
        </>
      )}

      {/* ===================================================================== */}
      {/* VIEW 2: ORDERS — ORDERS VOLUME, CHANNELS & FULFILLMENT DETAIL PAGE    */}
      {/* ===================================================================== */}
      {activeView === 'orders' && (
        <>
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-[#E5D7CA] bg-[#FFFDF9] p-5">
              <p className="text-xs font-medium text-[#7D5E4A]">Selected Period Orders</p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#2B1205]">
                {periodTotals.orders.toLocaleString('en-IN')}
              </p>
              <p className="mt-2 text-xs text-[#7D5E4A]">
                Avg{' '}
                <span className="font-mono font-semibold text-[#411902]">
                  {periodTotals.avgDailyOrders}
                </span>{' '}
                orders/day across {periodTotals.days} day(s)
              </p>
            </div>

            <div className="rounded-2xl border border-[#E5D7CA] bg-[#FFFDF9] p-5">
              <p className="text-xs font-medium text-[#7D5E4A]">Channel Mix (App · Web · POS)</p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#2B1205]">
                {periodTotals.appPct}% · {periodTotals.webPct}% · {periodTotals.posPct}%
              </p>
              <p className="mt-2 font-mono text-xs tabular-nums text-[#7D5E4A]">
                App {periodTotals.appOrders} · Web {periodTotals.webOrders} · POS {periodTotals.posOrders}
              </p>
            </div>

            <div className="rounded-2xl border border-[#E5D7CA] bg-[#FFFDF9] p-5">
              <p className="text-xs font-medium text-[#7D5E4A]">Peak Rush Hour Slot</p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#A5374F]">
                {peakHour?.label ?? '9 PM'}
              </p>
              <p className="mt-2 text-xs text-[#7D5E4A]">
                ~<span className="font-mono font-semibold text-[#2B1205]">{peakHour?.orders ?? 38}</span>{' '}
                orders/slot · Evening dessert surge
              </p>
            </div>

            <div className="rounded-2xl border border-[#E5D7CA] bg-[#FFFDF9] p-5">
              <p className="text-xs font-medium text-[#7D5E4A]">Live Tracked Orders</p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#2B1205]">
                {scopedOrders.length}
              </p>
              <p className="mt-2 text-xs text-[#7D5E4A]">
                {scopedOrders.filter((o) => o.status === 'Completed' || o.status === 'Ready').length}{' '}
                fulfilled · Click any order below for invoice
              </p>
            </div>
          </section>

          {/* Date-Wise Order Velocity Bar Chart + Hourly Rush */}
          <section className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            <div className="rounded-2xl border border-[#E5D7CA] bg-[#FFFDF9] p-5 xl:col-span-7">
              <div className="flex flex-col gap-2 border-b border-[#EFE4D8] pb-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2 className="font-serif text-lg font-bold text-[#2B1205]">
                    Date-Wise Order Volume Velocity
                  </h2>
                  <p className="text-xs text-[#7D5E4A]">
                    Daily order counts across the selected window ({chartDailyRows.length} day{chartDailyRows.length === 1 ? '' : 's'})
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8A6B56]">
                    {activeDateInspect.dateLabel} ({activeDateInspect.dayName})
                  </p>
                  <p className="font-mono text-lg font-bold tabular-nums text-[#2B1205]">
                    {activeDateInspect.orders} Orders
                  </p>
                  <p className="font-mono text-xs text-[#7D5E4A]">
                    App {activeDateInspect.appOrders} · Web {activeDateInspect.webOrders} · POS{' '}
                    {activeDateInspect.posOrders}
                  </p>
                </div>
              </div>

              <div className="mt-5 flex h-52 items-end gap-1.5">
                {chartDailyRows.map((d) => {
                  const pct = Math.max(8, Math.round((d.orders / maxDailyOrders) * 100));
                  const isActive = activeDateInspect.dateKey === d.dateKey;
                  return (
                    <button
                      key={d.dateKey}
                      type="button"
                      onMouseEnter={() => setHoveredDateKey(d.dateKey)}
                      onMouseLeave={() => setHoveredDateKey(null)}
                      className="flex h-full flex-1 flex-col items-center justify-end gap-1.5 focus:outline-none"
                      title={`${d.dateLabel}: ${d.orders} orders (${formatInrUi(d.revenue)})`}
                    >
                      <div className="flex h-40 w-full items-end rounded-t-md bg-[#FAF4EC] p-0.5">
                        <div
                          className="w-full rounded-t-sm transition-all duration-150"
                          style={{
                            height: `${pct}%`,
                            backgroundColor: isActive ? '#411902' : '#A5374F',
                          }}
                        />
                      </div>
                      {chartDailyRows.length <= 15 ? (
                        <span className="font-mono text-[10px] text-[#7D5E4A]">
                          {d.shortDate.split(' ')[0]}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
              {chartDailyRows.length > 15 && (
                <div className="mt-2 flex justify-between font-mono text-[11px] text-[#8A6B56]">
                  <span>{chartDailyRows[0]?.shortDate}</span>
                  <span>{chartDailyRows[Math.floor(chartDailyRows.length / 2)]?.shortDate}</span>
                  <span>{chartDailyRows[chartDailyRows.length - 1]?.shortDate}</span>
                </div>
              )}
            </div>

            {/* Hourly Demand & Status Pipeline */}
            <div className="rounded-2xl border border-[#E5D7CA] bg-[#FFFDF9] p-5 xl:col-span-5">
              <h2 className="font-serif text-lg font-bold text-[#2B1205]">
                Hourly Rush & Channel Split
              </h2>
              <p className="text-xs text-[#7D5E4A]">
                Average order distribution across parlour operating hours
              </p>

              <div className="mt-4 space-y-2.5">
                {bundle.hourlyOrders.map((slot) => {
                  const pct = Math.max(8, Math.round((slot.orders / maxHourlyOrders) * 100));
                  return (
                    <div key={slot.label} className="grid grid-cols-12 items-center gap-2 text-xs">
                      <span className="col-span-2 font-mono font-medium text-[#5C3D28]">
                        {slot.label}
                      </span>
                      <div className="col-span-7 h-2.5 overflow-hidden rounded-full bg-[#FAF4EC]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: slot.isPeak ? '#A5374F' : '#8B5A3C',
                          }}
                        />
                      </div>
                      <span className="col-span-3 text-right font-mono font-semibold tabular-nums text-[#2B1205]">
                        {slot.orders} ord
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Status Summary Strip */}
              <div className="mt-5 grid grid-cols-3 sm:grid-cols-6 gap-1.5 border-t border-[#EFE4D8] pt-4 text-center">
                {bundle.statusBreakdown.map((st) => (
                  <div key={st.status} className="rounded-lg bg-[#FAF4EC] px-1.5 py-2">
                    <p className="font-mono text-base font-bold tabular-nums text-[#2B1205]">
                      {st.count}
                    </p>
                    <p className="mt-0.5 truncate text-[10px] font-medium text-[#6D4C37]">
                      {st.status}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Date-Wise Orders Table */}
          <section className="overflow-hidden rounded-2xl border border-[#E5D7CA] bg-[#FFFDF9]">
            <div className="flex flex-col gap-2 border-b border-[#EFE4D8] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-serif text-lg font-bold text-[#2B1205]">
                  Date-Wise Orders & Channel Register
                </h2>
                <p className="text-xs text-[#7D5E4A]">{periodLabel}</p>
              </div>
              <span className="font-mono text-xs font-semibold text-[#6D4C37]">
                {filteredDailyRows.length} Dates · {periodTotals.orders.toLocaleString('en-IN')} Total Orders
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E5D7CA] bg-[#FAF4EC] text-[11px] font-semibold uppercase tracking-wider text-[#7D5E4A]">
                    <th className="px-5 py-3">Date</th>
                    <th className="px-3 py-3">Day</th>
                    <th className="px-4 py-3 text-right">Total Orders</th>
                    <th className="px-4 py-3 text-right">Android App</th>
                    <th className="px-4 py-3 text-right">Website</th>
                    <th className="px-4 py-3 text-right">Walk-in POS</th>
                    <th className="px-4 py-3 text-right">Revenue</th>
                    <th className="px-5 py-3 text-right">Avg Ticket</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE4D8] text-sm">
                  {filteredDailyRows.map((r) => (
                    <tr key={r.dateKey} className="transition hover:bg-[#FAF4EC]/70">
                      <td className="px-5 py-2.5 font-mono text-xs font-semibold text-[#2B1205]">
                        {r.dateLabel}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-[#6D4C37]">{r.dayName}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums text-[#2B1205]">
                        {r.orders}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#4A2E1B]">
                        {r.appOrders}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#A5374F]">
                        {r.webOrders}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#8C5200]">
                        {r.posOrders}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-[#2B1205]">
                        {formatInrUi(r.revenue)}
                      </td>
                      <td className="px-5 py-2.5 text-right font-mono tabular-nums text-[#6D4C37]">
                        {formatInrUi(r.aov)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-[#D7C3B0] bg-[#FAF4EC] text-sm font-bold text-[#2B1205]">
                    <td className="px-5 py-3.5" colSpan={2}>
                      Period Total ({periodTotals.days} day{periodTotals.days === 1 ? '' : 's'})
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                      {periodTotals.orders.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                      {periodTotals.appOrders.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                      {periodTotals.webOrders.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                      {periodTotals.posOrders.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                      {formatInrUi(periodTotals.revenue)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums">
                      {formatInrUi(periodTotals.aov)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          {/* Searchable Live Orders Register (clicks into OrderDetailDrawer) */}
          <section className="overflow-hidden rounded-2xl border border-[#E5D7CA] bg-[#FFFDF9]">
            <div className="flex flex-col gap-3 border-b border-[#EFE4D8] px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="font-serif text-lg font-bold text-[#2B1205]">
                  Live Orders Fulfillment Register
                </h2>
                <p className="text-xs text-[#7D5E4A]">
                  Click any order to open its detailed invoice, items & kitchen timeline
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(['ALL', 'Android App', 'Website', 'Walk-in POS'] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setChannelFilter(ch)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                      channelFilter === ch
                        ? 'border-[#411902] bg-[#411902] text-[#FFFDF9]'
                        : 'border-[#E5D7CA] bg-[#FFFDF9] text-[#6D4C37] hover:bg-[#FAF4EC]'
                    }`}
                  >
                    {ch === 'ALL' ? 'All Channels' : ch}
                  </button>
                ))}
                <div className="relative w-full sm:w-56">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8A6B56]" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Order ID or customer..."
                    className="w-full rounded-lg border border-[#E5D7CA] bg-[#FAF4EC] py-1.5 pl-8 pr-3 text-xs text-[#2B1205] placeholder:text-[#9A7D68] focus:border-[#411902] focus:bg-[#FFFDF9] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E5D7CA] bg-[#FAF4EC] text-[11px] font-semibold uppercase tracking-wider text-[#7D5E4A]">
                    <th className="px-5 py-3">Order ID</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Channel</th>
                    <th className="px-4 py-3">Items Summary</th>
                    <th className="px-4 py-3">Payment</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE4D8] text-sm">
                  {filteredLiveOrders.slice(0, 20).map((o) => (
                    <tr
                      key={o.id}
                      onClick={() => onSelectOrder(o.id)}
                      className="cursor-pointer transition hover:bg-[#FAF4EC]/80"
                    >
                      <td className="px-5 py-3 font-mono text-xs font-semibold text-[#411902]">
                        {o.id}
                      </td>
                      <td className="px-4 py-3 font-medium text-[#2B1205]">{o.customerName}</td>
                      <td className="px-4 py-3 text-xs text-[#6D4C37]">{o.channel}</td>
                      <td className="max-w-[260px] truncate px-4 py-3 text-xs text-[#6D4C37]">
                        {o.itemsSummary}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#6D4C37]">{o.paymentMethod}</td>
                      <td className="px-4 py-3 text-xs font-semibold text-[#411902]">{o.status}</td>
                      <td className="px-5 py-3 text-right font-mono font-bold tabular-nums text-[#2B1205]">
                        {formatInrUi(o.total)}
                      </td>
                    </tr>
                  ))}
                  {filteredLiveOrders.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-5 py-8 text-center text-sm text-[#7D5E4A]">
                        No live orders match the current filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* ===================================================================== */}
      {/* VIEW 3: AOV — AVERAGE ORDER VALUE & BASKET INTELLIGENCE DETAIL PAGE   */}
      {/* ===================================================================== */}
      {activeView === 'aov' && (
        <>
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-[#E5D7CA] bg-[#FFFDF9] p-5">
              <p className="text-xs font-medium text-[#7D5E4A]">Selected Period AOV</p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#2B1205]">
                {formatInrUi(periodTotals.aov)}
              </p>
              <p className="mt-2 text-xs text-[#7D5E4A]">
                Across{' '}
                <span className="font-mono font-semibold text-[#411902]">
                  {periodTotals.orders.toLocaleString('en-IN')}
                </span>{' '}
                orders ({periodTotals.days}d)
              </p>
            </div>

            <div className="rounded-2xl border border-[#E5D7CA] bg-[#FFFDF9] p-5">
              <p className="text-xs font-medium text-[#7D5E4A]">Year-to-Date Blended AOV</p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#2B1205]">
                {formatInrUi(bundle.ytdAov)}
              </p>
              <p className="mt-2 text-xs text-[#7D5E4A]">
                {bundle.currentMonthRow.monthLabel}:{' '}
                <span className="font-mono font-semibold text-[#1E6B43]">
                  {formatInrUi(bundle.currentMonthRow.aov)}
                </span>
              </p>
            </div>

            <div className="rounded-2xl border border-[#E5D7CA] bg-[#FFFDF9] p-5">
              <p className="text-xs font-medium text-[#7D5E4A]">High-Value Baskets (₹500+)</p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#1E6B43]">
                {highValueBasketShare}%
              </p>
              <p className="mt-2 text-xs text-[#7D5E4A]">
                Family boxes, waffle combos & celebration cakes
              </p>
            </div>

            <div className="rounded-2xl border border-[#E5D7CA] bg-[#FFFDF9] p-5">
              <p className="text-xs font-medium text-[#7D5E4A]">Top Ticket-Lifting Item</p>
              <p className="mt-2 truncate font-serif text-lg font-bold text-[#2B1205]">
                {topDriver?.name ?? 'Signature Gelato Tub'}
              </p>
              <p className="mt-1.5 text-xs text-[#7D5E4A]">
                Unit{' '}
                <span className="font-mono font-semibold text-[#411902]">
                  {formatInrUi(topDriver?.unitPrice ?? 450)}
                </span>{' '}
                · Total{' '}
                <span className="font-mono font-semibold text-[#1E6B43]">
                  {formatInrUi(topDriver?.revenue ?? 0)}
                </span>
              </p>
            </div>
          </section>

          {/* 12-Month AOV Line Trajectory + Basket Value Tiers */}
          <section className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            {/* 12-Month AOV SVG Line Chart */}
            <div className="rounded-2xl border border-[#E5D7CA] bg-[#FFFDF9] p-5 xl:col-span-7">
              <div className="flex flex-col gap-2 border-b border-[#EFE4D8] pb-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2 className="font-serif text-lg font-bold text-[#2B1205]">
                    12-Month Average Order Value Trend
                  </h2>
                  <p className="text-xs text-[#7D5E4A]">
                    Monthly blended basket ticket value across all parlour channels
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8A6B56]">
                    {activeMonthInspect.monthLabel}
                  </p>
                  <p className="font-mono text-lg font-bold tabular-nums text-[#1E6B43]">
                    {formatInrUi(activeMonthInspect.aov)}
                  </p>
                  <p className="text-xs text-[#7D5E4A]">
                    {activeMonthInspect.orders.toLocaleString('en-IN')} orders
                  </p>
                </div>
              </div>

              <div className="mt-5">
                <svg viewBox="0 0 640 210" className="h-52 w-full overflow-visible">
                  {/* Horizontal Grid Lines */}
                  {[0, 0.33, 0.66, 1].map((t) => {
                    const yPos = 18 + t * 144;
                    const labelVal = Math.round(maxMonthlyAov - t * aovSpan);
                    return (
                      <g key={t}>
                        <line
                          x1="44"
                          x2="626"
                          y1={yPos}
                          y2={yPos}
                          stroke="#EFE4D8"
                          strokeWidth="1"
                        />
                        <text
                          x="36"
                          y={yPos + 4}
                          textAnchor="end"
                          fill="#8A6B56"
                          fontSize="10"
                          fontFamily="monospace"
                        >
                          ₹{labelVal}
                        </text>
                      </g>
                    );
                  })}

                  {/* Area & Polyline */}
                  {(() => {
                    const pts = bundle.monthlyRows.map((m, idx) => {
                      const x = 56 + (idx / Math.max(1, bundle.monthlyRows.length - 1)) * 556;
                      const norm = (m.aov - minMonthlyAov) / aovSpan;
                      const y = 162 - norm * 136;
                      return { x, y, m };
                    });
                    const linePath = pts
                      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
                      .join(' ');
                    const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} 166 L ${pts[0].x.toFixed(1)} 166 Z`;

                    return (
                      <>
                        <defs>
                          <linearGradient id="aovAreaGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#1E6B43" stopOpacity="0.22" />
                            <stop offset="100%" stopColor="#1E6B43" stopOpacity="0.01" />
                          </linearGradient>
                        </defs>
                        <path d={areaPath} fill="url(#aovAreaGrad)" />
                        <path
                          d={linePath}
                          fill="none"
                          stroke="#1E6B43"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        {pts.map(({ x, y, m }) => {
                          const isSelected = activeMonthInspect.monthKey === m.monthKey;
                          return (
                            <g
                              key={m.monthKey}
                              className="cursor-pointer"
                              onMouseEnter={() => setHoveredMonthKey(m.monthKey)}
                              onMouseLeave={() => setHoveredMonthKey(null)}
                              onClick={() => applyMonthFilter(m.monthKey)}
                            >
                              <circle
                                cx={x}
                                cy={y}
                                r={isSelected ? 6 : 4}
                                fill={isSelected ? '#411902' : '#FFFDF9'}
                                stroke="#1E6B43"
                                strokeWidth="2.5"
                              />
                              <text
                                x={x}
                                y="190"
                                textAnchor="middle"
                                fill={isSelected ? '#2B1205' : '#7D5E4A'}
                                fontSize="11"
                                fontWeight={isSelected ? '700' : '500'}
                              >
                                {m.shortMonth}
                              </text>
                            </g>
                          );
                        })}
                      </>
                    );
                  })()}
                </svg>
              </div>
            </div>

            {/* Basket Value Tiers */}
            <div className="rounded-2xl border border-[#E5D7CA] bg-[#FFFDF9] p-5 xl:col-span-5">
              <h2 className="font-serif text-lg font-bold text-[#2B1205]">
                Basket Value Tiers
              </h2>
              <p className="text-xs text-[#7D5E4A]">
                Distribution of ticket brackets and average spend per tier
              </p>

              <div className="mt-4 space-y-4">
                {bundle.basketTiers.map((tier) => (
                  <div key={tier.id}>
                    <div className="flex items-baseline justify-between text-xs">
                      <div>
                        <span className="font-semibold text-[#2B1205]">{tier.label}</span>
                        <span className="ml-2 font-mono text-[#7D5E4A]">{tier.rangeText}</span>
                      </div>
                      <div className="font-mono tabular-nums text-[#2B1205]">
                        <span className="font-bold">{tier.sharePct}%</span>
                        <span className="ml-2 text-[#7D5E4A]">({tier.orders} ord)</span>
                      </div>
                    </div>
                    <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#FAF4EC]">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${Math.max(5, tier.sharePct)}%`, backgroundColor: tier.color }}
                      />
                    </div>
                    <div className="mt-1 flex justify-between font-mono text-[11px] text-[#8A6B56]">
                      <span>Avg Ticket: {formatInrUi(tier.avgTicket)}</span>
                      <span>Contribution: {formatInrUi(tier.revenue)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Channel & Payment AOV Comparison + Top Menu Drivers */}
          <section className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            {/* Channel & Payment AOV */}
            <div className="rounded-2xl border border-[#E5D7CA] bg-[#FFFDF9] p-5 xl:col-span-5">
              <h2 className="font-serif text-lg font-bold text-[#2B1205]">
                AOV by Channel & Payment Mode
              </h2>
              <p className="text-xs text-[#7D5E4A]">
                Digital channels typically lift average ticket value via add-ons & combos
              </p>

              <div className="mt-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8A6B56]">
                  Order Channels
                </p>
                <div className="mt-2 divide-y divide-[#EFE4D8]">
                  {bundle.channelAov.map((c) => (
                    <div key={c.channel} className="flex items-center justify-between py-2.5 text-sm">
                      <div>
                        <p className="font-medium text-[#2B1205]">{c.channel}</p>
                        <p className="font-mono text-xs text-[#7D5E4A]">
                          {c.orders} orders · {c.sharePct}% share
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <p className="font-bold text-[#2B1205]">{formatInrUi(c.aov)}</p>
                        <p className="text-xs text-[#7D5E4A]">{formatInrUi(c.revenue)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-5 border-t border-[#EFE4D8] pt-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8A6B56]">
                  Payment Methods
                </p>
                <div className="mt-2 divide-y divide-[#EFE4D8]">
                  {bundle.paymentAov.map((p) => (
                    <div key={p.method} className="flex items-center justify-between py-2.5 text-sm">
                      <div>
                        <p className="font-medium text-[#2B1205]">{p.method}</p>
                        <p className="font-mono text-xs text-[#7D5E4A]">{p.sharePct}% of value</p>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <p className="font-bold text-[#2B1205]">{formatInrUi(p.aov)}</p>
                        <p className="text-xs text-[#7D5E4A]">{formatInrUi(p.revenue)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Top Menu Items Lifting AOV */}
            <div className="overflow-hidden rounded-2xl border border-[#E5D7CA] bg-[#FFFDF9] xl:col-span-7">
              <div className="border-b border-[#EFE4D8] px-5 py-4">
                <h2 className="font-serif text-lg font-bold text-[#2B1205]">
                  Top High-Value Menu Drivers
                </h2>
                <p className="text-xs text-[#7D5E4A]">
                  Items generating the strongest ticket value lift across active orders
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[540px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#E5D7CA] bg-[#FAF4EC] text-[11px] font-semibold uppercase tracking-wider text-[#7D5E4A]">
                      <th className="px-5 py-3">#</th>
                      <th className="px-3 py-3">Menu Item</th>
                      <th className="px-3 py-3 text-right">Price</th>
                      <th className="px-3 py-3 text-right">Units</th>
                      <th className="px-4 py-3 text-right">Revenue</th>
                      <th className="px-5 py-3 text-right">Share</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE4D8] text-sm">
                    {bundle.topAovDrivers.map((item, idx) => (
                      <tr key={item.name} className="transition hover:bg-[#FAF4EC]/70">
                        <td className="px-5 py-3 font-mono text-xs text-[#8A6B56]">
                          {String(idx + 1).padStart(2, '0')}
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-semibold text-[#2B1205]">{item.name}</p>
                          <p className="text-xs text-[#7D5E4A]">{item.category}</p>
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-[#4A2E1B]">
                          {formatInrUi(item.unitPrice)}
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-[#4A2E1B]">
                          {item.unitsSold}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-[#2B1205]">
                          {formatInrUi(item.revenue)}
                        </td>
                        <td className="px-5 py-3 text-right font-mono text-xs font-semibold tabular-nums text-[#1E6B43]">
                          {item.sharePct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* Date-Wise AOV Ledger */}
          <section className="overflow-hidden rounded-2xl border border-[#E5D7CA] bg-[#FFFDF9]">
            <div className="flex flex-col gap-2 border-b border-[#EFE4D8] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-serif text-lg font-bold text-[#2B1205]">
                  Date-Wise Average Order Value Ledger
                </h2>
                <p className="text-xs text-[#7D5E4A]">{periodLabel}</p>
              </div>
              <span className="font-mono text-xs font-semibold text-[#6D4C37]">
                Period Avg: {formatInrUi(periodTotals.aov)}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E5D7CA] bg-[#FAF4EC] text-[11px] font-semibold uppercase tracking-wider text-[#7D5E4A]">
                    <th className="px-5 py-3">Date</th>
                    <th className="px-3 py-3">Day</th>
                    <th className="px-4 py-3 text-right">Orders</th>
                    <th className="px-4 py-3 text-right">Gross Business</th>
                    <th className="px-4 py-3 text-right">Daily AOV</th>
                    <th className="px-5 py-3 text-right">vs Period Avg</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE4D8] text-sm">
                  {filteredDailyRows.map((r) => {
                    const diff = r.aov - periodTotals.aov;
                    return (
                      <tr key={r.dateKey} className="transition hover:bg-[#FAF4EC]/70">
                        <td className="px-5 py-2.5 font-mono text-xs font-semibold text-[#2B1205]">
                          {r.dateLabel}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-[#6D4C37]">{r.dayName}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#4A2E1B]">
                          {r.orders}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#2B1205]">
                          {formatInrUi(r.revenue)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums text-[#2B1205]">
                          {formatInrUi(r.aov)}
                        </td>
                        <td
                          className={`px-5 py-2.5 text-right font-mono text-xs font-semibold tabular-nums ${
                            diff >= 0 ? 'text-[#1E6B43]' : 'text-[#A5374F]'
                          }`}
                        >
                          {diff >= 0 ? `+₹${diff}` : `-₹${Math.abs(diff)}`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* Subtle Footer Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5D7CA] bg-[#FAF4EC] px-5 py-3.5 text-xs text-[#6D4C37]">
        <div className="inline-flex items-center gap-2">
          <ReceiptText className="h-4 w-4 text-[#411902]" />
          <span>
            All figures sync automatically with POS Billing, App/Web Orders, and Outlet GST ({settings.gstRatePercent}%).
          </span>
        </div>
        <button
          type="button"
          onClick={handleExportPdf}
          disabled={isExportingPdf}
          className="inline-flex items-center gap-1.5 font-semibold text-[#411902] transition hover:text-[#A5374F]"
        >
          Download Official Branded A4 Report
          <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
