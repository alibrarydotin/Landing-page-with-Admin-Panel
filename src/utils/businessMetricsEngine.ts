import { MenuItem, Order, Outlet } from '../types/oms';

export type KpiDetailType = 'revenue' | 'orders' | 'aov';
export type DatePresetId = 'today' | '7d' | 'this-month' | '30d' | 'custom';

export interface DailyBusinessRow {
  dateKey: string; // YYYY-MM-DD
  dateLabel: string; // e.g., 15 Dec 2026
  shortDate: string; // e.g., 15 Dec
  dayName: string; // e.g., Tue
  monthKey: string; // YYYY-MM
  orders: number;
  appOrders: number;
  webOrders: number;
  posOrders: number;
  revenue: number;
  gstAmount: number;
  netRevenue: number;
  aov: number;
  upiAmount: number;
  cardAmount: number;
  cashAmount: number;
  liveOrderCount: number;
  liveRevenue: number;
}

export interface MonthlyBusinessRow {
  monthKey: string; // YYYY-MM
  monthLabel: string; // e.g., Dec 2026
  shortMonth: string; // e.g., Dec
  year: number;
  monthIndex: number; // 0-11
  daysCount: number;
  orders: number;
  appOrders: number;
  webOrders: number;
  posOrders: number;
  revenue: number;
  gstAmount: number;
  netRevenue: number;
  aov: number;
  momGrowthPct: number;
  isCurrentMonth: boolean;
  peakDayLabel: string;
  peakDayRevenue: number;
}

export interface BasketTierRow {
  id: string;
  label: string;
  rangeText: string;
  orders: number;
  revenue: number;
  sharePct: number;
  avgTicket: number;
  color: string;
}

export interface TopAovDriverRow {
  name: string;
  category: string;
  unitsSold: number;
  unitPrice: number;
  revenue: number;
  sharePct: number;
}

export interface BusinessLedgerBundle {
  todayDateKey: string;
  currentMonthKey: string;
  dailyRows: DailyBusinessRow[]; // Last 90 days up to today (newest first)
  monthlyRows: MonthlyBusinessRow[]; // Last 12 months up to current month (chronological)
  todayRow: DailyBusinessRow;
  yesterdayRow: DailyBusinessRow;
  currentMonthRow: MonthlyBusinessRow;
  prevMonthRow: MonthlyBusinessRow;
  ytdRevenue: number;
  ytdOrders: number;
  ytdGst: number;
  ytdAov: number;
  bestMonth: MonthlyBusinessRow;
  bestDayLast30: DailyBusinessRow;
  basketTiers: BasketTierRow[];
  topAovDrivers: TopAovDriverRow[];
  channelAov: Array<{
    channel: string;
    orders: number;
    revenue: number;
    aov: number;
    sharePct: number;
    color: string;
  }>;
  paymentAov: Array<{
    method: string;
    orders: number;
    revenue: number;
    aov: number;
    sharePct: number;
    color: string;
  }>;
  hourlyOrders: Array<{
    label: string;
    orders: number;
    revenue: number;
    aov: number;
    isPeak: boolean;
  }>;
  statusBreakdown: Array<{
    status: Order['status'];
    count: number;
    revenue: number;
    sharePct: number;
    color: string;
  }>;
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SEASONAL_FACTORS = [0.76, 0.81, 0.94, 1.12, 1.24, 1.18, 0.92, 0.95, 1.02, 1.16, 1.08, 1.21];

export function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatDateKeyPretty(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateKey;
  const [y, m, d] = parts;
  return `${String(d).padStart(2, '0')} ${MONTH_SHORT[(m - 1 + 12) % 12]} ${y}`;
}

export function formatShortDateKey(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateKey;
  const [, m, d] = parts;
  return `${String(d).padStart(2, '0')} ${MONTH_SHORT[(m - 1 + 12) % 12]}`;
}

function deterministicJitter(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Resolves any Order.createdAt string into a YYYY-MM-DD date key.
 */
export function resolveOrderDateKey(order: Order, referenceDate: Date): string {
  const raw = (order.createdAt || '').trim();
  const todayKey = toDateKey(referenceDate);

  if (!raw || /^today/i.test(raw) || /just now|mins? ago|hrs? ago/i.test(raw)) {
    return todayKey;
  }

  if (/^yesterday/i.test(raw)) {
    const yest = new Date(referenceDate);
    yest.setDate(yest.getDate() - 1);
    return toDateKey(yest);
  }

  const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  const parsed = Date.parse(raw);
  if (!Number.isNaN(parsed)) {
    return toDateKey(new Date(parsed));
  }

  return todayKey;
}

function calcGst(gross: number, gstRatePercent: number): number {
  if (gross <= 0 || gstRatePercent <= 0) return 0;
  return Math.round((gross * gstRatePercent) / (100 + gstRatePercent));
}

export function buildBusinessLedgerBundle(params: {
  scopedOutlets: Outlet[];
  orders: Order[];
  menuItems: MenuItem[];
  gstRatePercent: number;
  selectedOutletId: string;
}): BusinessLedgerBundle {
  const { scopedOutlets, orders, menuItems, gstRatePercent, selectedOutletId } = params;

  const now = new Date();
  const todayKey = toDateKey(now);
  const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const scopedOrders = orders.filter(
    (o) => selectedOutletId === 'all' || o.outletId === selectedOutletId
  );
  const activeScopedOrders = scopedOrders.filter((o) => o.status !== 'Cancelled');

  const baseDailyRevenue = Math.max(
    1800,
    scopedOutlets.reduce((s, o) => s + o.baseSales, 0)
  );
  const baseDailyOrders = Math.max(
    8,
    scopedOutlets.reduce((s, o) => s + o.baseOrders, 0)
  );
  const baseApp = scopedOutlets.reduce((s, o) => s + o.channelSplit.app, 0);
  const baseWeb = scopedOutlets.reduce((s, o) => s + o.channelSplit.web, 0);
  const basePos = scopedOutlets.reduce((s, o) => s + o.channelSplit.pos, 0);
  const baseChanTotal = Math.max(1, baseApp + baseWeb + basePos);
  const appRatio = baseApp / baseChanTotal;
  const webRatio = baseWeb / baseChanTotal;

  // Weekly weekday profile from outlets (Mon=0..Sun=6)
  const weekdayProfile = [0, 1, 2, 3, 4, 5, 6].map((idx) => {
    const rev = scopedOutlets.reduce((s, o) => s + (o.weeklyRevenue[idx]?.revenue ?? 0), 0);
    const ord = scopedOutlets.reduce((s, o) => s + (o.weeklyRevenue[idx]?.orders ?? 0), 0);
    return { rev, ord };
  });
  const avgWeekdayRev =
    weekdayProfile.reduce((s, d) => s + d.rev, 0) / Math.max(1, weekdayProfile.length) ||
    baseDailyRevenue;

  // Group real live orders by dateKey (excluding Cancelled bills)
  const liveByDate = new Map<
    string,
    {
      orders: number;
      revenue: number;
      app: number;
      web: number;
      pos: number;
      upi: number;
      card: number;
      cash: number;
    }
  >();

  activeScopedOrders.forEach((o) => {
    const key = resolveOrderDateKey(o, now);
    const bucket = liveByDate.get(key) ?? {
      orders: 0,
      revenue: 0,
      app: 0,
      web: 0,
      pos: 0,
      upi: 0,
      card: 0,
      cash: 0,
    };
    bucket.orders += 1;
    bucket.revenue += o.total;
    if (o.channel === 'Android App') bucket.app += 1;
    else if (o.channel === 'Website') bucket.web += 1;
    else bucket.pos += 1;

    if (o.paymentMethod === 'Cash') bucket.cash += o.total;
    else if (o.paymentMethod === 'Card') bucket.card += o.total;
    else bucket.upi += o.total;

    liveByDate.set(key, bucket);
  });

  // Build 90-day daily ledger (newest first) so date-wise filtering (Today, 7d, This Month, 30d, Custom) is instant & complete
  const dailyRows: DailyBusinessRow[] = [];
  for (let offset = 0; offset < 90; offset++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
    const dateKey = toDateKey(d);
    const jsDay = d.getDay(); // 0=Sun..6=Sat
    const monFirstIdx = (jsDay + 6) % 7;
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const live = liveByDate.get(dateKey);

    let revenue = 0;
    let totalOrders = 0;
    let appOrders = 0;
    let webOrders = 0;
    let posOrders = 0;
    let upiAmount = 0;
    let cardAmount = 0;
    let cashAmount = 0;

    if (offset === 0) {
      // Today aligns exactly with Overview KPI tile figures
      revenue = baseDailyRevenue;
      totalOrders = baseDailyOrders;
      appOrders = baseApp;
      webOrders = baseWeb;
      posOrders = basePos;
      const liveTotal = live?.revenue ?? 0;
      const nonLive = Math.max(0, revenue - liveTotal);
      upiAmount = Math.round(nonLive * 0.56) + (live?.upi ?? 0);
      cardAmount = Math.round(nonLive * 0.19) + (live?.card ?? 0);
      cashAmount = Math.max(0, revenue - upiAmount - cardAmount);
    } else {
      const seed = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
      const jitter = 0.88 + deterministicJitter(seed) * 0.24;
      const weekdayFactor =
        avgWeekdayRev > 0
          ? (weekdayProfile[monFirstIdx]?.rev || avgWeekdayRev) / avgWeekdayRev
          : 1;
      const seasonal = SEASONAL_FACTORS[d.getMonth()] / SEASONAL_FACTORS[now.getMonth()];
      const syntheticRev = Math.round(baseDailyRevenue * weekdayFactor * seasonal * jitter);
      const syntheticOrd = Math.max(
        5,
        Math.round(baseDailyOrders * weekdayFactor * seasonal * (0.9 + deterministicJitter(seed + 7) * 0.2))
      );

      revenue = syntheticRev + (live?.revenue ?? 0);
      totalOrders = syntheticOrd + (live?.orders ?? 0);
      appOrders = Math.round(syntheticOrd * appRatio) + (live?.app ?? 0);
      webOrders = Math.round(syntheticOrd * webRatio) + (live?.web ?? 0);
      posOrders = Math.max(0, totalOrders - appOrders - webOrders);

      const upiPct = 0.52 + deterministicJitter(seed + 13) * 0.1;
      const cardPct = 0.17 + deterministicJitter(seed + 29) * 0.06;
      upiAmount = Math.round(syntheticRev * upiPct) + (live?.upi ?? 0);
      cardAmount = Math.round(syntheticRev * cardPct) + (live?.card ?? 0);
      cashAmount = Math.max(0, revenue - upiAmount - cardAmount);
    }

    const gstAmount = calcGst(revenue, gstRatePercent);
    const netRevenue = Math.max(0, revenue - gstAmount);
    const aov = Math.round(revenue / Math.max(1, totalOrders));

    dailyRows.push({
      dateKey,
      dateLabel: formatDateKeyPretty(dateKey),
      shortDate: formatShortDateKey(dateKey),
      dayName: DAY_SHORT[jsDay],
      monthKey,
      orders: totalOrders,
      appOrders,
      webOrders,
      posOrders,
      revenue,
      gstAmount,
      netRevenue,
      aov,
      upiAmount,
      cardAmount,
      cashAmount,
      liveOrderCount: live?.orders ?? 0,
      liveRevenue: live?.revenue ?? 0,
    });
  }

  // Build 12-month chronological ledger ending on current month
  const monthlyRaw: Omit<MonthlyBusinessRow, 'momGrowthPct'>[] = [];
  for (let mOffset = 11; mOffset >= 0; mOffset--) {
    const dt = new Date(now.getFullYear(), now.getMonth() - mOffset, 1);
    const year = dt.getFullYear();
    const monthIndex = dt.getMonth();
    const monthKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
    const isCurrentMonth = monthKey === currentMonthKey;
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const elapsedDays = isCurrentMonth ? now.getDate() : daysInMonth;

    // Aggregate actual dailyRows if present for this month
    const matchingDaily = dailyRows.filter((r) => r.monthKey === monthKey);

    let monthRevenue = 0;
    let monthOrders = 0;
    let appOrders = 0;
    let webOrders = 0;
    let posOrders = 0;
    let peakDayLabel = `14 ${MONTH_SHORT[monthIndex]}`;
    let peakDayRevenue = 0;

    if (matchingDaily.length >= elapsedDays) {
      matchingDaily.forEach((r) => {
        monthRevenue += r.revenue;
        monthOrders += r.orders;
        appOrders += r.appOrders;
        webOrders += r.webOrders;
        posOrders += r.posOrders;
        if (r.revenue > peakDayRevenue) {
          peakDayRevenue = r.revenue;
          peakDayLabel = r.shortDate;
        }
      });
    } else {
      const seed = year * 100 + (monthIndex + 1);
      const seasonal = SEASONAL_FACTORS[monthIndex] / SEASONAL_FACTORS[now.getMonth()];
      const variance = 0.92 + deterministicJitter(seed) * 0.16;
      const missingDays = Math.max(0, elapsedDays - matchingDaily.length);
      const existingRev = matchingDaily.reduce((s, r) => s + r.revenue, 0);
      const existingOrd = matchingDaily.reduce((s, r) => s + r.orders, 0);
      const existingApp = matchingDaily.reduce((s, r) => s + r.appOrders, 0);
      const existingWeb = matchingDaily.reduce((s, r) => s + r.webOrders, 0);

      const estDailyRev = baseDailyRevenue * seasonal * variance;
      const estDailyOrd = baseDailyOrders * seasonal * (0.94 + deterministicJitter(seed + 5) * 0.12);

      monthRevenue = existingRev + Math.round(estDailyRev * missingDays);
      monthOrders = existingOrd + Math.round(estDailyOrd * missingDays);
      appOrders = existingApp + Math.round(estDailyOrd * missingDays * appRatio);
      webOrders = existingWeb + Math.round(estDailyOrd * missingDays * webRatio);
      posOrders = Math.max(0, monthOrders - appOrders - webOrders);

      const peakDayNum = Math.min(elapsedDays, 8 + Math.floor(deterministicJitter(seed + 19) * 18));
      peakDayLabel = `${String(peakDayNum).padStart(2, '0')} ${MONTH_SHORT[monthIndex]}`;
      peakDayRevenue = Math.round(estDailyRev * 1.38);
      matchingDaily.forEach((r) => {
        if (r.revenue > peakDayRevenue) {
          peakDayRevenue = r.revenue;
          peakDayLabel = r.shortDate;
        }
      });
    }

    const gstAmount = calcGst(monthRevenue, gstRatePercent);
    const netRevenue = Math.max(0, monthRevenue - gstAmount);
    const aov = Math.round(monthRevenue / Math.max(1, monthOrders));

    monthlyRaw.push({
      monthKey,
      monthLabel: `${MONTH_SHORT[monthIndex]} ${year}`,
      shortMonth: MONTH_SHORT[monthIndex],
      year,
      monthIndex,
      daysCount: elapsedDays,
      orders: monthOrders,
      appOrders,
      webOrders,
      posOrders,
      revenue: monthRevenue,
      gstAmount,
      netRevenue,
      aov,
      isCurrentMonth,
      peakDayLabel,
      peakDayRevenue,
    });
  }

  const monthlyRows: MonthlyBusinessRow[] = monthlyRaw.map((row, idx) => {
    if (idx === 0) return { ...row, momGrowthPct: 6.4 };
    const prev = monthlyRaw[idx - 1];
    // Compare normalized daily run-rate when current month is mid-month
    const currRate = row.revenue / Math.max(1, row.daysCount);
    const prevRate = prev.revenue / Math.max(1, prev.daysCount);
    const growth = prevRate > 0 ? Number((((currRate - prevRate) / prevRate) * 100).toFixed(1)) : 0;
    return { ...row, momGrowthPct: growth };
  });

  const todayRow = dailyRows[0];
  const yesterdayRow = dailyRows[1] ?? dailyRows[0];
  const currentMonthRow = monthlyRows[monthlyRows.length - 1];
  const prevMonthRow = monthlyRows[monthlyRows.length - 2] ?? currentMonthRow;

  const currentYear = now.getFullYear();
  const ytdMonths = monthlyRows.filter((m) => m.year === currentYear);
  const ytdRevenue = ytdMonths.reduce((s, m) => s + m.revenue, 0);
  const ytdOrders = ytdMonths.reduce((s, m) => s + m.orders, 0);
  const ytdGst = ytdMonths.reduce((s, m) => s + m.gstAmount, 0);
  const ytdAov = Math.round(ytdRevenue / Math.max(1, ytdOrders));

  const bestMonth = monthlyRows.reduce(
    (best, curr) => (curr.revenue > best.revenue ? curr : best),
    monthlyRows[0]
  );

  const last30 = dailyRows.slice(0, 30);
  const bestDayLast30 = last30.reduce(
    (best, curr) => (curr.revenue > best.revenue ? curr : best),
    last30[0]
  );

  // Basket Value Tiers for AOV Intelligence (combining live orders + scaled distribution)
  const tierDefs = [
    { id: 't1', label: 'Quick Scoop', rangeText: 'Under ₹250', min: 0, max: 249, color: '#8C5200', baseWeight: 0.24 },
    { id: 't2', label: 'Classic Treat', rangeText: '₹250 – ₹499', min: 250, max: 499, color: '#411902', baseWeight: 0.38 },
    { id: 't3', label: 'Family & Cafe Box', rangeText: '₹500 – ₹999', min: 500, max: 999, color: '#A5374F', baseWeight: 0.27 },
    { id: 't4', label: 'Celebration & Bulk', rangeText: '₹1,000+', min: 1000, max: Infinity, color: '#1E6B43', baseWeight: 0.11 },
  ];

  const liveTierCounts = tierDefs.map((t) => {
    const matched = activeScopedOrders.filter((o) => o.total >= t.min && o.total <= t.max);
    return {
      count: matched.length,
      revenue: matched.reduce((s, o) => s + o.total, 0),
    };
  });

  const nonLiveOrders = Math.max(0, baseDailyOrders - activeScopedOrders.length);
  const tierMidpoints = [185, 375, 710, 1480];
  const basketTiersRaw = tierDefs.map((t, idx) => {
    const synOrders = Math.round(nonLiveOrders * t.baseWeight);
    const synRev = synOrders * tierMidpoints[idx];
    const ordersTotal = synOrders + liveTierCounts[idx].count;
    const revTotal = synRev + liveTierCounts[idx].revenue;
    return {
      id: t.id,
      label: t.label,
      rangeText: t.rangeText,
      orders: ordersTotal,
      revenue: revTotal,
      avgTicket: Math.round(revTotal / Math.max(1, ordersTotal)),
      color: t.color,
    };
  });
  const totalTierOrders = Math.max(1, basketTiersRaw.reduce((s, r) => s + r.orders, 0));
  const basketTiers: BasketTierRow[] = basketTiersRaw.map((r) => ({
    ...r,
    sharePct: Math.round((r.orders / totalTierOrders) * 100),
  }));

  // Top AOV Driving Menu Items
  const itemSalesMap = new Map<string, { name: string; category: string; units: number; unitPrice: number; revenue: number }>();
  const menuByName = new Map(menuItems.map((m) => [m.name.toLowerCase(), m]));
  activeScopedOrders.forEach((o) => {
    o.items.forEach((it) => {
      const key = it.name.toLowerCase();
      const foundMenu = menuByName.get(key);
      const prev = itemSalesMap.get(key) ?? {
        name: it.name,
        category: foundMenu?.category || 'Artisanal Menu',
        units: 0,
        unitPrice: it.unitPrice,
        revenue: 0,
      };
      prev.units += it.qty;
      prev.revenue += it.qty * it.unitPrice;
      itemSalesMap.set(key, prev);
    });
  });

  // Backfill top popular items if live order list is small
  if (itemSalesMap.size < 6) {
    menuItems
      .filter((m) => m.available)
      .sort((a, b) => b.price - a.price)
      .slice(0, 8)
      .forEach((m, idx) => {
        const key = m.name.toLowerCase();
        if (!itemSalesMap.has(key)) {
          const estUnits = Math.max(4, 18 - idx * 2);
          itemSalesMap.set(key, {
            name: m.name,
            category: m.category,
            units: estUnits,
            unitPrice: m.price,
            revenue: estUnits * m.price,
          });
        }
      });
  }

  const sortedDrivers = Array.from(itemSalesMap.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 7);
  const driversTotalRev = Math.max(1, sortedDrivers.reduce((s, d) => s + d.revenue, 0));
  const topAovDrivers: TopAovDriverRow[] = sortedDrivers.map((d) => ({
    name: d.name,
    category: d.category,
    unitsSold: d.units,
    unitPrice: d.unitPrice,
    revenue: d.revenue,
    sharePct: Math.round((d.revenue / driversTotalRev) * 100),
  }));

  // Channel AOV Breakdown
  const blendedAov = Math.round(baseDailyRevenue / Math.max(1, baseDailyOrders));
  const channelDefs = [
    { channel: 'Android App', orders: baseApp, aovMult: 1.12, color: '#411902' },
    { channel: 'Website Storefront', orders: baseWeb, aovMult: 1.06, color: '#A5374F' },
    { channel: 'Walk-in POS Counter', orders: basePos, aovMult: 0.89, color: '#C98A2E' },
  ];
  const rawChanRev = channelDefs.map((c) => Math.round(c.orders * blendedAov * c.aovMult));
  const rawChanSum = Math.max(1, rawChanRev.reduce((s, v) => s + v, 0));
  const channelAov = channelDefs.map((c, idx) => {
    const rev = Math.round((rawChanRev[idx] / rawChanSum) * baseDailyRevenue);
    return {
      channel: c.channel,
      orders: c.orders,
      revenue: rev,
      aov: Math.round(rev / Math.max(1, c.orders)),
      sharePct: Math.round((c.orders / Math.max(1, baseDailyOrders)) * 100),
      color: c.color,
    };
  });

  // Payment AOV Breakdown
  const paymentDefs = [
    { method: 'UPI / QR Scan', amount: todayRow.upiAmount, orderPct: 0.56, color: '#1E6B43' },
    { method: 'Card & Online', amount: todayRow.cardAmount, orderPct: 0.18, color: '#1D5B79' },
    { method: 'Cash Counter', amount: todayRow.cashAmount, orderPct: 0.26, color: '#C98A2E' },
  ];
  const paymentAov = paymentDefs.map((p) => {
    const ord = Math.max(1, Math.round(baseDailyOrders * p.orderPct));
    return {
      method: p.method,
      orders: ord,
      revenue: p.amount,
      aov: Math.round(p.amount / ord),
      sharePct: Math.round((p.amount / Math.max(1, todayRow.revenue)) * 100),
      color: p.color,
    };
  });

  // Hourly Orders Velocity
  const hourWeights = [
    { label: '11 AM', w: 0.045, isPeak: false },
    { label: '1 PM', w: 0.075, isPeak: false },
    { label: '3 PM', w: 0.095, isPeak: false },
    { label: '5 PM', w: 0.13, isPeak: false },
    { label: '7 PM', w: 0.185, isPeak: true },
    { label: '9 PM', w: 0.235, isPeak: true },
    { label: '10 PM', w: 0.155, isPeak: true },
    { label: '11 PM', w: 0.08, isPeak: false },
  ];
  const hourlyOrders = hourWeights.map((slot) => {
    const ord = Math.max(2, Math.round(baseDailyOrders * slot.w));
    const slotAov = Math.round(blendedAov * (slot.isPeak ? 1.08 : 0.94));
    return {
      label: slot.label,
      orders: ord,
      revenue: ord * slotAov,
      aov: slotAov,
      isPeak: slot.isPeak,
    };
  });

  // Order Status Breakdown
  const statusDefs: Array<{ status: Order['status']; color: string }> = [
    { status: 'Completed', color: '#166534' },
    { status: 'Ready', color: '#059669' },
    { status: 'Preparing', color: '#D97706' },
    { status: 'Queued', color: '#E11D48' },
    { status: 'Delivering', color: '#2563EB' },
    { status: 'Cancelled', color: '#B91C1C' },
  ];
  const totalLive = Math.max(1, scopedOrders.length);
  const statusBreakdown = statusDefs.map((st) => {
    const matched = scopedOrders.filter((o) => o.status === st.status);
    return {
      status: st.status,
      count: matched.length,
      revenue: matched.reduce((s, o) => s + o.total, 0),
      sharePct: Math.round((matched.length / totalLive) * 100),
      color: st.color,
    };
  });

  return {
    todayDateKey: todayKey,
    currentMonthKey,
    dailyRows,
    monthlyRows,
    todayRow,
    yesterdayRow,
    currentMonthRow,
    prevMonthRow,
    ytdRevenue,
    ytdOrders,
    ytdGst,
    ytdAov,
    bestMonth,
    bestDayLast30,
    basketTiers,
    topAovDrivers,
    channelAov,
    paymentAov,
    hourlyOrders,
    statusBreakdown,
  };
}
