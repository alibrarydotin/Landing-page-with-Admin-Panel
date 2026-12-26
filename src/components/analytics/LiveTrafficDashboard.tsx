import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Download,
  Globe,
  Monitor,
  MousePointerClick,
  RefreshCw,
  Server,
  Smartphone,
  Tablet,
  Trash2,
  TrendingUp,
  Users,
} from 'lucide-react';
import { auth } from '../../firebase';

type AnalyticsRange = 'today' | '7d' | '30d' | '90d' | 'all';
type AnalyticsScope = 'storefront' | 'all';

interface AnalyticsSummaryResponse {
  ok: boolean;
  range: AnalyticsRange;
  scope: AnalyticsScope;
  todayKeyIst: string;
  startedAtIso: string;
  generatedAtIso: string;
  kpis: {
    liveVisitorsNow: number;
    liveAllZones: number;
    pageviews: number;
    storefrontPageviews: number;
    adminPageviews: number;
    uniqueVisitors: number;
    sessions: number;
    avgPagesPerSession: number;
    conversions: number;
    botHits: number;
    allTimeStorefrontViews: number;
    allTimeAdminViews: number;
  };
  trend: Array<{
    dateKey: string;
    pageviews: number;
    adminViews: number;
    uniqueVisitors: number;
    sessions: number;
    conversions: number;
    botHits: number;
  }>;
  todayHourlyIst: number[];
  sources: Array<{ source: string; views: number }>;
  devices: { mobile: number; desktop: number; tablet: number };
  browsers: Array<{ name: string; count: number }>;
  oses: Array<{ name: string; count: number }>;
  topPages: Array<{
    path: string;
    title: string;
    zone: 'storefront' | 'admin';
    views: number;
    events: number;
    lastSeenIso: string;
  }>;
  hosts: Array<{ host: string; platform: string; views: number }>;
  events: Array<{ name: string; count: number }>;
  campaigns: Array<{
    key: string;
    source: string;
    medium: string;
    campaign: string;
    visits: number;
    conversions: number;
  }>;
  liveVisitors: Array<{
    zone: 'storefront' | 'admin';
    path: string;
    device: 'mobile' | 'desktop' | 'tablet';
    source: string;
    host: string;
    platform: string;
    secondsAgo: number;
  }>;
  error?: string;
}

interface LiveTrafficDashboardProps {
  isOwner: boolean;
  onNotify?: (msg: string) => void;
}

export const LiveTrafficDashboard: React.FC<LiveTrafficDashboardProps> = ({ isOwner, onNotify }) => {
  const [range, setRange] = useState<AnalyticsRange>('7d');
  const [scope, setScope] = useState<AnalyticsScope>('storefront');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<AnalyticsSummaryResponse | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [resetting, setResetting] = useState(false);

  const fetchSummary = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token) {
          setError('Sign in required to load live traffic analytics.');
          setLoading(false);
          setRefreshing(false);
          return;
        }
        const res = await fetch(`/api/analytics/summary?range=${range}&scope=${scope}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        const json = (await res.json().catch(() => ({}))) as AnalyticsSummaryResponse;
        if (!res.ok || !json.ok) {
          setError(json.error || `Failed to load analytics (HTTP ${res.status}).`);
        } else {
          setData(json);
          setError(null);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Network error loading traffic analytics.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [range, scope]
  );

  useEffect(() => {
    void fetchSummary(false);
  }, [fetchSummary]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchSummary(true);
      }
    }, 30_000);
    return () => window.clearInterval(id);
  }, [autoRefresh, fetchSummary]);

  const handleExportCsv = () => {
    if (!data) return;
    const rows = [
      ['Date (IST)', 'Pageviews', 'Unique Visitors', 'Sessions', 'Conversions', 'Bot Hits'],
      ...data.trend.map((d) => [
        d.dateKey,
        String(d.pageviews),
        String(d.uniqueVisitors),
        String(d.sessions),
        String(d.conversions),
        String(d.botHits),
      ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `one-more-scoop-traffic-${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.('Exported live traffic report CSV');
  };

  const handleReset = async () => {
    if (!isOwner || resetting) return;
    const ok = window.confirm(
      'Reset all collected website traffic statistics? This cannot be undone.'
    );
    if (!ok) return;
    setResetting(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/analytics/reset', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        onNotify?.('Traffic analytics reset successfully.');
        await fetchSummary(false);
      } else {
        onNotify?.('Could not reset traffic analytics.');
      }
    } finally {
      setResetting(false);
    }
  };

  const totalDevices = data
    ? Math.max(1, data.devices.mobile + data.devices.desktop + data.devices.tablet)
    : 1;
  const totalSourceViews = data
    ? Math.max(
        1,
        data.sources.reduce((s, r) => s + r.views, 0)
      )
    : 1;
  const maxTrendVal = useMemo(() => {
    if (!data || data.trend.length === 0) return 10;
    return Math.max(1, ...data.trend.map((d) => Math.max(d.pageviews, d.uniqueVisitors)));
  }, [data]);
  const maxHourVal = useMemo(() => {
    if (!data) return 1;
    return Math.max(1, ...data.todayHourlyIst);
  }, [data]);

  const kpis = data?.kpis;

  return (
    <div className="flex flex-col gap-gutter-xl">
      {/* Control Toolbar */}
      <div className="rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-light-outline-variant/60 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <div>
              <h3 className="font-title text-title-md text-light-on-surface leading-tight">
                Live Website Traffic &amp; Visitor Analytics
              </h3>
              <p className="font-body text-[11px] text-light-on-surface-variant">
                Server-side tracking (0 Firestore reads)
                {data?.generatedAtIso
                  ? ` • Updated ${new Date(data.generatedAtIso).toLocaleTimeString('en-IN')}`
                  : ''}
                {data?.startedAtIso
                  ? ` • Recording since ${new Date(data.startedAtIso).toLocaleDateString('en-IN')}`
                  : ''}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Date Range */}
          <div className="inline-flex items-center rounded-md border border-light-outline-variant/60 bg-light-surface-container-low p-0.5">
            {(['today', '7d', '30d', '90d', 'all'] as AnalyticsRange[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold uppercase cursor-pointer transition-colors ${
                  range === r
                    ? 'bg-light-primary text-light-on-primary shadow-sm'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {r === 'all' ? 'All' : r}
              </button>
            ))}
          </div>

          {/* Scope Switch */}
          <div className="inline-flex items-center rounded-md border border-light-outline-variant/60 bg-light-surface-container-low p-0.5">
            <button
              type="button"
              onClick={() => setScope('storefront')}
              className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                scope === 'storefront'
                  ? 'bg-light-secondary text-white shadow-sm'
                  : 'text-light-on-surface-variant'
              }`}
            >
              Customers
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                scope === 'all'
                  ? 'bg-light-secondary text-white shadow-sm'
                  : 'text-light-on-surface-variant'
              }`}
            >
              Incl. Admin
            </button>
          </div>

          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-semibold cursor-pointer ${
              autoRefresh
                ? 'border-emerald-500/40 bg-emerald-50 text-emerald-700'
                : 'border-light-outline-variant bg-white text-light-on-surface-variant'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            {autoRefresh ? 'Live 30s' : 'Paused'}
          </button>

          <button
            type="button"
            disabled={refreshing}
            onClick={() => void fetchSummary(false)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-white text-[11px] font-semibold text-light-on-surface hover:bg-light-surface-container-low cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!data}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-light-primary text-light-on-primary text-[11px] font-semibold hover:bg-light-primary-container cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>

          {isOwner && (
            <button
              type="button"
              disabled={resetting}
              onClick={() => void handleReset()}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-rose-200 text-rose-700 hover:bg-rose-50 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
              title="Reset traffic history"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      )}

      {/* 6 Primary KPI Cards */}
      <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-gutter-md">
        {[
          {
            label: 'Live Visitors (5m)',
            value: kpis ? kpis.liveVisitorsNow.toLocaleString('en-IN') : '—',
            sub: kpis ? `${kpis.liveAllZones} incl. admin` : 'Active sessions',
            icon: Activity,
            accent: 'text-emerald-700 bg-emerald-50 border-emerald-200',
          },
          {
            label: 'Total Pageviews',
            value: kpis ? kpis.pageviews.toLocaleString('en-IN') : '—',
            sub: kpis ? `All-time: ${kpis.allTimeStorefrontViews.toLocaleString('en-IN')}` : 'Loading...',
            icon: Globe,
            accent: 'text-light-primary bg-light-surface-container-low border-light-outline-variant/60',
          },
          {
            label: 'Unique Visitors',
            value: kpis ? kpis.uniqueVisitors.toLocaleString('en-IN') : '—',
            sub: 'Anonymous hashed IDs',
            icon: Users,
            accent: 'text-sky-700 bg-sky-50 border-sky-200',
          },
          {
            label: 'Sessions',
            value: kpis ? kpis.sessions.toLocaleString('en-IN') : '—',
            sub: '30-min inactivity window',
            icon: TrendingUp,
            accent: 'text-indigo-700 bg-indigo-50 border-indigo-200',
          },
          {
            label: 'Pages / Session',
            value: kpis ? String(kpis.avgPagesPerSession) : '—',
            sub: kpis ? `${kpis.botHits.toLocaleString('en-IN')} bots filtered` : 'Engagement depth',
            icon: Monitor,
            accent: 'text-amber-700 bg-amber-50 border-amber-200',
          },
          {
            label: 'Conversion Actions',
            value: kpis ? kpis.conversions.toLocaleString('en-IN') : '—',
            sub: 'Orders / Enquiries / WA',
            icon: MousePointerClick,
            accent: 'text-rose-700 bg-rose-50 border-rose-200',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-4 flex flex-col justify-between gap-2 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-[11px] font-semibold text-light-on-surface-variant">
                  {card.label}
                </span>
                <span className={`w-7 h-7 rounded-md border flex items-center justify-center shrink-0 ${card.accent}`}>
                  <Icon className="w-3.5 h-3.5" />
                </span>
              </div>
              <div>
                <p className="font-display text-headline-md text-light-on-surface tabular-nums leading-tight">
                  {loading && !data ? '...' : card.value}
                </p>
                <p className="font-body text-[11px] text-light-on-surface-variant mt-0.5 truncate">
                  {card.sub}
                </p>
              </div>
            </div>
          );
        })}
      </section>

      {/* Main Trend Chart + Today's Hourly Chart */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
        <article className="lg:col-span-8 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-xl shadow-sm flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-title text-title-lg text-light-on-surface">
                Traffic Trend (Pageviews vs Unique Visitors)
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Real recorded visits grouped by day (IST / Asia/Kolkata)
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1.5 text-light-primary">
                <span className="w-2.5 h-2.5 rounded-sm bg-light-primary" /> Pageviews
              </span>
              <span className="inline-flex items-center gap-1.5 text-sky-600">
                <span className="w-2.5 h-2.5 rounded-sm bg-sky-500" /> Unique Visitors
              </span>
            </div>
          </div>

          {!data || data.trend.length === 0 ? (
            <div className="h-52 flex items-center justify-center rounded-md bg-light-surface-container-low text-xs text-light-on-surface-variant">
              Waiting for visitor pageviews — open the storefront to see live bars update immediately.
            </div>
          ) : (
            <div className="relative flex flex-col gap-2">
              {/* Unclipped hover info bar above scroll container */}
              <div className="min-h-[38px] flex items-center justify-center">
                {hoveredIdx !== null && data.trend[hoveredIdx] ? (
                  <div className="inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 rounded-lg bg-slate-900 text-white px-3.5 py-1.5 text-[11px] shadow-md">
                    <span className="font-bold font-mono text-amber-300">
                      {data.trend[hoveredIdx].dateKey}
                    </span>
                    <span className="tabular-nums">
                      Views: <strong>{data.trend[hoveredIdx].pageviews}</strong>
                    </span>
                    <span className="tabular-nums">
                      Unique: <strong>{data.trend[hoveredIdx].uniqueVisitors}</strong>
                    </span>
                    <span className="tabular-nums">
                      Sessions: <strong>{data.trend[hoveredIdx].sessions}</strong>
                    </span>
                    <span className="tabular-nums">
                      Conv: <strong>{data.trend[hoveredIdx].conversions}</strong>
                    </span>
                  </div>
                ) : (
                  <span className="text-[11px] text-light-on-surface-variant">
                    Hover any day below to inspect views, unique visitors, sessions &amp; conversions
                  </span>
                )}
              </div>

              <div className="h-48 flex items-end gap-1.5 sm:gap-2 overflow-x-auto pb-6 pt-2 px-1">
                {data.trend.map((pt, idx) => {
                  const pvH = Math.max(pt.pageviews > 0 ? 4 : 0, Math.round((pt.pageviews / maxTrendVal) * 100));
                  const uvH = Math.max(pt.uniqueVisitors > 0 ? 4 : 0, Math.round((pt.uniqueVisitors / maxTrendVal) * 100));
                  const isHovered = hoveredIdx === idx;
                  return (
                    <div
                      key={pt.dateKey}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      className={`flex-1 min-w-[26px] h-full flex flex-col items-center justify-end relative group cursor-default rounded-t transition-colors ${
                        isHovered ? 'bg-light-surface-container-low/80' : ''
                      }`}
                    >
                      <div className="w-full h-full flex items-end justify-center gap-0.5 border-b border-light-outline-variant/60">
                        <div
                          className={`w-2.5 sm:w-3.5 rounded-t transition-all ${
                            isHovered ? 'bg-light-secondary' : 'bg-light-primary'
                          }`}
                          style={{ height: `${pvH}%` }}
                        />
                        <div
                          className="w-2 sm:w-2.5 rounded-t bg-sky-500/85 transition-all"
                          style={{ height: `${uvH}%` }}
                        />
                      </div>
                      <span className="absolute -bottom-5 text-[9px] font-mono text-light-on-surface-variant whitespace-nowrap">
                        {pt.dateKey.slice(5)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </article>

        <article className="lg:col-span-4 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-xl shadow-sm flex flex-col justify-between gap-4">
          <div>
            <h3 className="font-title text-title-lg text-light-on-surface">
              Today&apos;s Hourly Traffic (IST)
            </h3>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              {data?.todayKeyIst || 'Today'} • Real storefront pageviews by hour
            </p>
          </div>
          <div className="h-44 flex items-end gap-0.5 pt-2 border-b border-light-outline-variant/60">
            {(data?.todayHourlyIst ?? new Array<number>(24).fill(0)).map((count, hr) => {
              const pct = Math.max(count > 0 ? 5 : 0, Math.round((count / maxHourVal) * 100));
              return (
                <div
                  key={hr}
                  title={`${String(hr).padStart(2, '0')}:00 IST — ${count} views`}
                  className="flex-1 h-full flex flex-col items-center justify-end"
                >
                  <div
                    className={`w-full rounded-t-sm transition-all ${
                      count > 0 ? 'bg-light-secondary hover:bg-light-primary' : 'bg-light-surface-container'
                    }`}
                    style={{ height: `${count > 0 ? pct : 3}%` }}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex justify-between font-mono text-[10px] text-light-on-surface-variant">
            <span>00h</span>
            <span>06h</span>
            <span>12h</span>
            <span>18h</span>
            <span>23h</span>
          </div>
        </article>
      </section>

      {/* Sources, Devices & Hosting Origins */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-lg">
        {/* Traffic Sources */}
        <article className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-xl shadow-sm flex flex-col gap-3">
          <h3 className="font-title text-title-md text-light-on-surface">Traffic Sources</h3>
          {!data || data.sources.length === 0 ? (
            <p className="text-xs text-light-on-surface-variant">
              No referral sources recorded for this range yet.
            </p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {data.sources.slice(0, 7).map((s) => {
                const pct = Math.round((s.views / totalSourceViews) * 100);
                return (
                  <div key={s.source}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-medium text-light-on-surface truncate">{s.source}</span>
                      <span className="font-mono text-light-on-surface-variant tabular-nums shrink-0">
                        {s.views} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-light-surface-container overflow-hidden">
                      <div className="h-2 rounded-full bg-light-primary" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </article>

        {/* Devices + Browser/OS */}
        <article className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-xl shadow-sm flex flex-col gap-4">
          <h3 className="font-title text-title-md text-light-on-surface">Devices, Browser &amp; OS</h3>
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: 'Mobile', count: data?.devices.mobile ?? 0, icon: Smartphone },
              { label: 'Desktop', count: data?.devices.desktop ?? 0, icon: Monitor },
              { label: 'Tablet', count: data?.devices.tablet ?? 0, icon: Tablet },
            ].map((d) => {
              const Icon = d.icon;
              const pct = data ? Math.round((d.count / totalDevices) * 100) : 0;
              return (
                <div
                  key={d.label}
                  className="rounded-md bg-light-surface-container-low border border-light-outline-variant/50 p-2.5 text-center"
                >
                  <Icon className="w-4 h-4 mx-auto text-light-primary mb-1" />
                  <p className="font-mono text-sm font-bold text-light-on-surface tabular-nums">{pct}%</p>
                  <p className="text-[10px] text-light-on-surface-variant">
                    {d.label} ({d.count})
                  </p>
                </div>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-light-outline-variant/40 text-xs">
            <div>
              <p className="font-label text-[10px] uppercase text-light-on-surface-variant mb-1">
                Top Browsers
              </p>
              {(data?.browsers ?? []).slice(0, 4).map((b) => (
                <div key={b.name} className="flex justify-between font-mono text-[11px] py-0.5">
                  <span>{b.name}</span>
                  <span>{b.count}</span>
                </div>
              ))}
              {(!data || data.browsers.length === 0) && (
                <p className="text-[11px] text-light-on-surface-variant">—</p>
              )}
            </div>
            <div>
              <p className="font-label text-[10px] uppercase text-light-on-surface-variant mb-1">
                Top OS
              </p>
              {(data?.oses ?? []).slice(0, 4).map((o) => (
                <div key={o.name} className="flex justify-between font-mono text-[11px] py-0.5">
                  <span>{o.name}</span>
                  <span>{o.count}</span>
                </div>
              ))}
              {(!data || data.oses.length === 0) && (
                <p className="text-[11px] text-light-on-surface-variant">—</p>
              )}
            </div>
          </div>
        </article>

        {/* Hosting Origins Breakdown */}
        <article className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-xl shadow-sm flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <Server className="w-4 h-4 text-light-primary" />
            <h3 className="font-title text-title-md text-light-on-surface">
              Traffic by Hosting Platform
            </h3>
          </div>
          {!data || data.hosts.length === 0 ? (
            <p className="text-xs text-light-on-surface-variant">
              No hosting origins recorded yet.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {data.hosts.map((h) => (
                <div
                  key={h.host}
                  className="rounded-md bg-light-surface-container-low border border-light-outline-variant/40 px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-light-on-surface truncate">{h.platform}</p>
                    <p className="font-mono text-[10px] text-light-on-surface-variant truncate">{h.host}</p>
                  </div>
                  <span className="font-mono text-xs font-bold text-light-primary tabular-nums shrink-0">
                    {h.views}
                  </span>
                </div>
              ))}
            </div>
          )}
        </article>
      </section>

      {/* Top Pages + Live Active Visitors + Campaigns/Events */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
        <article className="lg:col-span-7 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 overflow-x-auto shadow-sm">
          <div className="px-gutter-xl py-gutter-md border-b border-light-outline-variant/50">
            <h3 className="font-title text-title-md text-light-on-surface">
              Top Pages &amp; Landing Performance
            </h3>
          </div>
          {!data || data.topPages.length === 0 ? (
            <p className="p-gutter-xl text-xs text-light-on-surface-variant">
              No pageviews recorded yet.
            </p>
          ) : (
            <table className="w-full text-left border-collapse min-w-[420px]">
              <thead className="bg-light-surface-container-low text-[11px] text-light-on-surface-variant border-b border-light-outline-variant/50">
                <tr>
                  <th className="px-4 py-2.5">Page Path</th>
                  <th className="px-4 py-2.5">Zone</th>
                  <th className="px-4 py-2.5 text-right">Views</th>
                  <th className="px-4 py-2.5 text-right">Events</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant/40 text-xs">
                {data.topPages.map((p) => (
                  <tr key={`${p.zone}:${p.path}`} className="hover:bg-light-surface-bright">
                    <td className="px-4 py-2.5">
                      <div className="font-mono text-[11px] text-light-on-surface">{p.path}</div>
                      {p.title !== p.path && (
                        <div className="text-[10px] text-light-on-surface-variant truncate max-w-[260px]">
                          {p.title}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          p.zone === 'storefront'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {p.zone}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums">{p.views}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-light-on-surface-variant tabular-nums">
                      {p.events}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </article>

        <article className="lg:col-span-5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-xl shadow-sm flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-title text-title-md text-light-on-surface">
              Active Visitors Right Now
            </h3>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
              {data?.liveVisitors.length ?? 0} live
            </span>
          </div>
          {!data || data.liveVisitors.length === 0 ? (
            <p className="text-xs text-light-on-surface-variant">
              No active visitor sessions in the last 5 minutes.
            </p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {data.liveVisitors.map((v, idx) => (
                <div
                  key={`${v.path}-${idx}`}
                  className="rounded-md bg-light-surface-container-low border border-light-outline-variant/40 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] font-semibold text-light-on-surface truncate">
                      {v.path}
                    </p>
                    <p className="text-[10px] text-light-on-surface-variant truncate">
                      {v.device} · {v.source} · {v.platform}
                    </p>
                  </div>
                  <span className="font-mono text-[10px] text-emerald-700 shrink-0">
                    {v.secondsAgo < 10 ? 'just now' : `${v.secondsAgo}s ago`}
                  </span>
                </div>
              ))}
            </div>
          )}

          {data && data.events.length > 0 && (
            <div className="pt-3 border-t border-light-outline-variant/40">
              <p className="font-label text-[10px] uppercase text-light-on-surface-variant mb-1.5">
                Tracked Actions &amp; Conversions
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {data.events.slice(0, 6).map((ev) => (
                  <div
                    key={ev.name}
                    className="rounded bg-light-surface-container-low px-2.5 py-1.5 flex items-center justify-between text-[11px]"
                  >
                    <span className="truncate font-mono">{ev.name}</span>
                    <span className="font-bold text-light-primary tabular-nums">{ev.count}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </article>
      </section>

      {/* UTM Campaigns */}
      {data && data.campaigns.length > 0 && (
        <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 overflow-x-auto shadow-sm">
          <div className="px-gutter-xl py-gutter-md border-b border-light-outline-variant/50">
            <h3 className="font-title text-title-md text-light-on-surface">
              UTM Campaign Attribution
            </h3>
          </div>
          <table className="w-full text-left border-collapse min-w-[460px] text-xs">
            <thead className="bg-light-surface-container-low text-[11px] text-light-on-surface-variant border-b border-light-outline-variant/50">
              <tr>
                <th className="px-4 py-2.5">Source</th>
                <th className="px-4 py-2.5">Medium</th>
                <th className="px-4 py-2.5">Campaign</th>
                <th className="px-4 py-2.5 text-right">Visits</th>
                <th className="px-4 py-2.5 text-right">Conversions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant/40">
              {data.campaigns.map((c) => (
                <tr key={c.key}>
                  <td className="px-4 py-2 font-mono">{c.source}</td>
                  <td className="px-4 py-2 font-mono">{c.medium}</td>
                  <td className="px-4 py-2 font-semibold">{c.campaign}</td>
                  <td className="px-4 py-2 text-right font-mono tabular-nums">{c.visits}</td>
                  <td className="px-4 py-2 text-right font-mono tabular-nums">{c.conversions}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
};
