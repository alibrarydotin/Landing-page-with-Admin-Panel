import { doc, increment, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';

/**
 * Reference free-tier daily limits (Firestore Enterprise Edition Spark / Free Tier DB).
 * NOTE: Live project eligibility (`freeTier: true` and `databaseEdition`) must be
 * verified by the project owner in Google Cloud Console before treating these caps
 * as authoritative billing guarantees.
 */
export const FIREBASE_FREE_LIMITS = {
  readsPerDay: 50_000, // Legacy alias -> Enterprise Read Units (4 KiB tranches)
  readUnitsPerDay: 50_000,
  writesPerDay: 40_000, // Enterprise Write Units (1 KiB tranches; includes deletes)
  writeUnitsPerDay: 40_000,
  deletesPerDay: 40_000, // No separate delete pool on Enterprise; deletes use Write Units
  realtimeUpdateUnitsPerDay: 50_000, // Separate Enterprise 4 KiB real-time push pool
  storageGb: 1, // Firestore stored data free tier (1 GiB, not Cloud Storage 5 GiB)
} as const;

export const FIREBASE_BILLING_MODEL_META = {
  editionAssumed: 'Enterprise Edition (verify in Cloud Console)',
  eligibilityVerified: false,
  resetTimezone: 'America/Los_Angeles',
  readUnitBytes: 4096,
  writeUnitBytes: 1024,
  realtimeUnitBytes: 4096,
} as const;

/**
 * Indicative baseline reference rates ONLY (exact rates vary by database locationId).
 * Verify actual SKUs at https://cloud.google.com/firestore/pricing
 */
export const FIREBASE_OVERAGE_USD_PER_100K = {
  reads: 0.005, // Indicative $0.05 / 1M read units (region-dependent)
  writes: 0.026, // Indicative $0.26 / 1M write units (region-dependent)
  deletes: 0.0, // Enterprise deletes consume Write Units (no separate delete SKU)
  realtimeUpdates: 0.03, // Indicative $0.30 / 1M real-time update units (region-dependent)
} as const;

export const DEFAULT_USD_TO_INR = 92.95;
export const DEFAULT_AUTO_CUTOFF_READS = 45_000;
export const DEFAULT_RATE_LIMIT_MAX_PER_MIN = 15;
export const DEFAULT_SHIELD_QUERY_LIMIT = 20;
export const DEFAULT_ALERT_READS_THRESHOLD = 10_000;
export const DEFAULT_ALERT_BLOCKED_THRESHOLD = 10;
export const RATE_LIMIT_MAX_PER_MINUTE = DEFAULT_RATE_LIMIT_MAX_PER_MIN;
export const SHIELDED_QUERY_LIMIT = DEFAULT_SHIELD_QUERY_LIMIT;
export const INDIA_GST_RATE = 0.18;

export const PACIFIC_TIMEZONE = 'America/Los_Angeles';
const LOCAL_BREAKDOWN_STORAGE_KEY = 'oms_enterprise_quota_breakdown_v1';
const MAX_LOCAL_HISTORY_DAYS = 14;

export type FirewallEventCode = 'kill_switch' | 'read_only' | 'auto_cutoff' | 'rate_limit';

export type EnterpriseOpKind =
  | 'readUnits'
  | 'writeUnits'
  | 'deleteUnits'
  | 'realtimeUpdateUnits'
  | 'realtimeUpdateReadUnits'
  | 'restApiReadUnits'
  | 'blockedRequests'
  | 'rateLimitedRequests';

export interface CollectionUsageBucket {
  readUnits: number;
  writeUnits: number;
  deleteUnits: number;
  realtimeUpdateUnits: number;
  ops: number;
}

export interface DailyEnterpriseBreakdown {
  dateKey: string; // Pacific Time YYYY_MM_DD
  readUnits: number;
  writeUnits: number;
  deleteUnits: number;
  realtimeUpdateUnits: number;
  realtimeUpdateReadUnits: number;
  restApiReadUnits: number;
  blockedRequests: number;
  rateLimitedRequests: number;
  byCollection: Record<string, CollectionUsageBucket>;
  byOperation: Record<string, number>;
  updatedAtIso: string;
}

export interface DailyQuotaStats {
  dateKey: string;
  reads: number;
  writes: number;
  deletes: number;
  storageMb: number;
  blockedRequests: number;
  rateLimitedRequests: number;
}

export interface IndiaBillingEstimate {
  billableReads: number;
  billableWrites: number;
  billableDeletes: number;
  billableRealtimeUpdates: number;
  readsUsd: number;
  writesUsd: number;
  deletesUsd: number;
  realtimeUsd: number;
  totalUsd: number;
  usdToInrRate: number;
  baseInr: number;
  gstInr: number;
  totalPayableInr: number;
  isWithinFreeTier: boolean;
}

export interface PacificResetInfo {
  pacificDateKey: string;
  nextResetUtcMs: number;
  nextResetIso: string;
  msUntilReset: number;
  pacificOffsetLabel: string; // PST or PDT
  istResetTimeLabel: string; // e.g. "1:30 PM IST" (PST) or "12:30 PM IST" (PDT)
}

// ---------------------------------------------------------------------------
// Timezone-Aware Pacific Time (America/Los_Angeles) Date & DST Utilities
// ---------------------------------------------------------------------------
function getZonedParts(date: Date, timeZone: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  tzName: string;
} {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZoneName: 'short',
  });
  const parts = fmt.formatToParts(date);
  const num = (type: string) => Number(parts.find((p) => p.type === type)?.value || '0');
  const tzName = parts.find((p) => p.type === 'timeZoneName')?.value || 'PT';
  return {
    year: num('year'),
    month: num('month'),
    day: num('day'),
    hour: num('hour') === 24 ? 0 : num('hour'),
    minute: num('minute'),
    second: num('second'),
    tzName,
  };
}

/**
 * Resolves the exact UTC timestamp of 00:00:00 local time on (year, month, day)
 * in the target IANA timezone, handling PST/PDT transitions accurately.
 */
function zonedMidnightToUtcMs(year: number, month: number, day: number, timeZone: string): number {
  const guessUtcMs = Date.UTC(year, month - 1, day, 8, 0, 0, 0);
  const probe = getZonedParts(new Date(guessUtcMs), timeZone);
  const probeLocalAsUtc = Date.UTC(
    probe.year,
    probe.month - 1,
    probe.day,
    probe.hour,
    probe.minute,
    probe.second
  );
  const targetLocalAsUtc = Date.UTC(year, month - 1, day, 0, 0, 0);
  const deltaMs = targetLocalAsUtc - probeLocalAsUtc;
  let resultMs = guessUtcMs + deltaMs;
  // Refine once across DST spring-forward/fall-back boundaries
  const check = getZonedParts(new Date(resultMs), timeZone);
  const checkLocalAsUtc = Date.UTC(
    check.year,
    check.month - 1,
    check.day,
    check.hour,
    check.minute,
    check.second
  );
  resultMs += targetLocalAsUtc - checkLocalAsUtc;
  return resultMs;
}

/**
 * Returns YYYY_MM_DD in Pacific Time (America/Los_Angeles), matching Google's
 * daily Firestore quota reset window automatically across PST and PDT.
 */
export function getTodayDateKey(now: Date = new Date()): string {
  const pt = getZonedParts(now, PACIFIC_TIMEZONE);
  return `${pt.year}_${String(pt.month).padStart(2, '0')}_${String(pt.day).padStart(2, '0')}`;
}

export function getDailyStatsDocId(dateKey = getTodayDateKey()): string {
  return `daily_${dateKey}`;
}

export function getPacificResetInfo(now: Date = new Date()): PacificResetInfo {
  const pt = getZonedParts(now, PACIFIC_TIMEZONE);
  const pacificDateKey = `${pt.year}_${String(pt.month).padStart(2, '0')}_${String(pt.day).padStart(2, '0')}`;
  // Compute next calendar day in Pacific Time
  const nextLocalDate = new Date(Date.UTC(pt.year, pt.month - 1, pt.day + 1, 12, 0, 0));
  const nextResetUtcMs = zonedMidnightToUtcMs(
    nextLocalDate.getUTCFullYear(),
    nextLocalDate.getUTCMonth() + 1,
    nextLocalDate.getUTCDate(),
    PACIFIC_TIMEZONE
  );
  const istResetTimeLabel =
    new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })
      .format(new Date(nextResetUtcMs))
      .toUpperCase() + ' IST';

  return {
    pacificDateKey,
    nextResetUtcMs,
    nextResetIso: new Date(nextResetUtcMs).toISOString(),
    msUntilReset: Math.max(0, nextResetUtcMs - now.getTime()),
    pacificOffsetLabel: pt.tzName.includes('PDT') ? 'PDT' : 'PST',
    istResetTimeLabel,
  };
}

export function calculateIndiaBillingEstimate(
  stats: Pick<DailyQuotaStats, 'reads' | 'writes' | 'deletes'> & {
    realtimeUpdateUnits?: number;
  },
  usdToInrRate = DEFAULT_USD_TO_INR
): IndiaBillingEstimate {
  const safeRate =
    Number.isFinite(usdToInrRate) && usdToInrRate > 0 ? usdToInrRate : DEFAULT_USD_TO_INR;
  const effectiveWriteUnits = Math.floor(stats.writes) + Math.floor(stats.deletes);
  const billableReads = Math.max(0, Math.floor(stats.reads) - FIREBASE_FREE_LIMITS.readUnitsPerDay);
  const billableWrites = Math.max(0, effectiveWriteUnits - FIREBASE_FREE_LIMITS.writeUnitsPerDay);
  const billableDeletes = 0; // Included in Enterprise Write Units pool
  const billableRealtimeUpdates = Math.max(
    0,
    Math.floor(stats.realtimeUpdateUnits || 0) - FIREBASE_FREE_LIMITS.realtimeUpdateUnitsPerDay
  );

  const readsUsd = (billableReads / 100_000) * FIREBASE_OVERAGE_USD_PER_100K.reads;
  const writesUsd = (billableWrites / 100_000) * FIREBASE_OVERAGE_USD_PER_100K.writes;
  const deletesUsd = 0;
  const realtimeUsd =
    (billableRealtimeUpdates / 100_000) * FIREBASE_OVERAGE_USD_PER_100K.realtimeUpdates;
  const totalUsd = readsUsd + writesUsd + deletesUsd + realtimeUsd;

  const baseInr = totalUsd * safeRate;
  const gstInr = baseInr * INDIA_GST_RATE;
  const totalPayableInr = baseInr + gstInr;

  return {
    billableReads,
    billableWrites,
    billableDeletes,
    billableRealtimeUpdates,
    readsUsd,
    writesUsd,
    deletesUsd,
    realtimeUsd,
    totalUsd,
    usdToInrRate: safeRate,
    baseInr,
    gstInr,
    totalPayableInr,
    isWithinFreeTier: totalUsd === 0,
  };
}

// ---------------------------------------------------------------------------
// Local Persisted Enterprise Breakdown (Rules-safe: avoids changing firestore.rules)
// ---------------------------------------------------------------------------
function createEmptyBreakdown(dateKey: string): DailyEnterpriseBreakdown {
  return {
    dateKey,
    readUnits: 0,
    writeUnits: 0,
    deleteUnits: 0,
    realtimeUpdateUnits: 0,
    realtimeUpdateReadUnits: 0,
    restApiReadUnits: 0,
    blockedRequests: 0,
    rateLimitedRequests: 0,
    byCollection: {},
    byOperation: {},
    updatedAtIso: new Date().toISOString(),
  };
}

let breakdownStore: Record<string, DailyEnterpriseBreakdown> | null = null;
let breakdownSaveTimer: ReturnType<typeof setTimeout> | null = null;
const breakdownListeners = new Set<(b: DailyEnterpriseBreakdown) => void>();

function loadBreakdownStore(): Record<string, DailyEnterpriseBreakdown> {
  if (breakdownStore) return breakdownStore;
  const out: Record<string, DailyEnterpriseBreakdown> = {};
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(LOCAL_BREAKDOWN_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, DailyEnterpriseBreakdown>;
        if (parsed && typeof parsed === 'object') {
          Object.entries(parsed).forEach(([k, v]) => {
            if (v && typeof v === 'object') out[k] = v;
          });
        }
      }
    } catch {
      // ignore storage errors
    }
  }
  breakdownStore = out;
  return out;
}

function pruneOldBreakdowns(store: Record<string, DailyEnterpriseBreakdown>): void {
  const keys = Object.keys(store).sort();
  while (keys.length > MAX_LOCAL_HISTORY_DAYS) {
    const oldest = keys.shift();
    if (oldest) delete store[oldest];
  }
}

function scheduleBreakdownSave(): void {
  if (typeof window === 'undefined' || breakdownSaveTimer !== null) return;
  breakdownSaveTimer = setTimeout(() => {
    breakdownSaveTimer = null;
    if (!breakdownStore) return;
    try {
      pruneOldBreakdowns(breakdownStore);
      window.localStorage.setItem(LOCAL_BREAKDOWN_STORAGE_KEY, JSON.stringify(breakdownStore));
    } catch {
      // ignore storage quota errors
    }
  }, 1_000);
}

export function getTodayEnterpriseBreakdown(
  dateKey: string = getTodayDateKey()
): DailyEnterpriseBreakdown {
  const store = loadBreakdownStore();
  if (!store[dateKey]) {
    store[dateKey] = createEmptyBreakdown(dateKey);
  }
  return store[dateKey];
}

export function getEnterpriseBreakdownHistory(): DailyEnterpriseBreakdown[] {
  const store = loadBreakdownStore();
  return Object.values(store).sort((a, b) => b.dateKey.localeCompare(a.dateKey));
}

function notifyBreakdownListeners(): void {
  const current = getTodayEnterpriseBreakdown();
  const snapshot: DailyEnterpriseBreakdown = {
    ...current,
    byCollection: { ...current.byCollection },
    byOperation: { ...current.byOperation },
  };
  breakdownListeners.forEach((cb) => {
    try {
      cb(snapshot);
    } catch {
      // ignore subscriber errors
    }
  });
}

export function subscribeLocalQuotaBreakdown(
  listener: (breakdown: DailyEnterpriseBreakdown) => void
): () => void {
  breakdownListeners.add(listener);
  listener(getTodayEnterpriseBreakdown());
  return () => {
    breakdownListeners.delete(listener);
  };
}

// ---------------------------------------------------------------------------
// Batched Atomic Quota Counter (Flushes max once per 30s to save writes!)
// Rules-safe: writes ONLY existing firestore.rules-approved keys to system_stats.
// ---------------------------------------------------------------------------
interface PendingDelta {
  reads: number;
  writes: number;
  deletes: number;
  blockedRequests: number;
  rateLimitedRequests: number;
}

const pending: PendingDelta = {
  reads: 0,
  writes: 0,
  deletes: 0,
  blockedRequests: 0,
  rateLimitedRequests: 0,
};

let flushTimer: ReturnType<typeof setTimeout> | null = null;
let canFlushToCloud = false;
let isFlushing = false;
let lifecycleListenersAttached = false;
const FLUSH_INTERVAL_MS = 30_000;
const pendingListeners = new Set<(total: number) => void>();

function getPendingTotal(): number {
  return (
    pending.reads +
    pending.writes +
    pending.deletes +
    pending.blockedRequests +
    pending.rateLimitedRequests
  );
}

function notifyPendingListeners(): void {
  const total = getPendingTotal();
  pendingListeners.forEach((cb) => {
    try {
      cb(total);
    } catch {
      // ignore subscriber errors
    }
  });
}

export function getPendingQuotaCount(): number {
  return getPendingTotal();
}

export function subscribePendingQuotaCount(listener: (total: number) => void): () => void {
  pendingListeners.add(listener);
  listener(getPendingTotal());
  return () => {
    pendingListeners.delete(listener);
  };
}

function attachLifecycleFlushListeners(): void {
  if (lifecycleListenersAttached || typeof window === 'undefined') return;
  lifecycleListenersAttached = true;

  const flushOnHide = () => {
    if (breakdownStore) {
      try {
        pruneOldBreakdowns(breakdownStore);
        window.localStorage.setItem(LOCAL_BREAKDOWN_STORAGE_KEY, JSON.stringify(breakdownStore));
      } catch {
        // ignore
      }
    }
    if (canFlushToCloud && getPendingTotal() > 0) {
      void flushQuotaDeltas();
    }
  };

  window.addEventListener('pagehide', flushOnHide);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushOnHide();
    }
  });
}

export function setQuotaCloudFlushEnabled(enabled: boolean): void {
  canFlushToCloud = enabled;
  if (enabled) {
    attachLifecycleFlushListeners();
    if (flushTimer === null && getPendingTotal() > 0) {
      flushTimer = setTimeout(() => {
        void flushQuotaDeltas();
      }, FLUSH_INTERVAL_MS);
    }
  } else if (flushTimer !== null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
}

export async function flushQuotaDeltas(): Promise<void> {
  if (flushTimer !== null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (!canFlushToCloud || isFlushing) return;

  const snapshot: PendingDelta = { ...pending };
  if (
    snapshot.reads === 0 &&
    snapshot.writes === 0 &&
    snapshot.deletes === 0 &&
    snapshot.blockedRequests === 0 &&
    snapshot.rateLimitedRequests === 0
  ) {
    return;
  }

  pending.reads = 0;
  pending.writes = 0;
  pending.deletes = 0;
  pending.blockedRequests = 0;
  pending.rateLimitedRequests = 0;
  notifyPendingListeners();

  isFlushing = true;
  try {
    const dateKey = getTodayDateKey();
    const docId = getDailyStatsDocId(dateKey);
    // Raw setDoc (not trackedFirestore) prevents recursive quota tracking.
    // Payload keys strictly match firestore.rules isValidDailyQuotaStat allow-list.
    await setDoc(
      doc(db, 'system_stats', docId),
      {
        dateKey,
        reads: increment(snapshot.reads),
        writes: increment(snapshot.writes),
        deletes: increment(snapshot.deletes),
        blockedRequests: increment(snapshot.blockedRequests),
        rateLimitedRequests: increment(snapshot.rateLimitedRequests),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // Re-queue quietly so transient network/permission issues never throw in UI
    pending.reads += snapshot.reads;
    pending.writes += snapshot.writes;
    pending.deletes += snapshot.deletes;
    pending.blockedRequests += snapshot.blockedRequests;
    pending.rateLimitedRequests += snapshot.rateLimitedRequests;
    notifyPendingListeners();
  } finally {
    isFlushing = false;
  }
}

/**
 * Records a granular Enterprise Edition operation into the local persisted
 * breakdown (by collection & operation) and queues rules-safe cloud deltas.
 * Real-time Update Units are NEVER mixed into `reads` (Read Units).
 */
export function trackEnterpriseOp(params: {
  kind: EnterpriseOpKind;
  collection: string;
  operation: string;
  units: number;
}): void {
  const count = Math.floor(params.units);
  if (!Number.isFinite(count) || count <= 0) return;

  const col = (params.collection || 'unknown').trim() || 'unknown';
  const op = (params.operation || params.kind).trim() || params.kind;
  const dateKey = getTodayDateKey();
  const bucket = getTodayEnterpriseBreakdown(dateKey);

  bucket[params.kind] += count;
  bucket.updatedAtIso = new Date().toISOString();

  const existingCol = bucket.byCollection[col] ?? {
    readUnits: 0,
    writeUnits: 0,
    deleteUnits: 0,
    realtimeUpdateUnits: 0,
    ops: 0,
  };
  existingCol.ops += 1;
  if (
    params.kind === 'readUnits' ||
    params.kind === 'restApiReadUnits' ||
    params.kind === 'realtimeUpdateReadUnits'
  ) {
    existingCol.readUnits += count;
  } else if (params.kind === 'writeUnits') {
    existingCol.writeUnits += count;
  } else if (params.kind === 'deleteUnits') {
    existingCol.deleteUnits += count;
  } else if (params.kind === 'realtimeUpdateUnits') {
    existingCol.realtimeUpdateUnits += count;
  }
  bucket.byCollection[col] = existingCol;
  bucket.byOperation[op] = (bucket.byOperation[op] || 0) + count;

  scheduleBreakdownSave();
  notifyBreakdownListeners();

  // Queue ONLY compatible top-level counters to system_stats (PT dateKey).
  // Realtime Update Units stay strictly in their separate local Enterprise counter
  // so Read Units are never overstated.
  if (params.kind === 'readUnits' || params.kind === 'restApiReadUnits') {
    pending.reads += count;
  } else if (params.kind === 'writeUnits') {
    pending.writes += count;
  } else if (params.kind === 'deleteUnits') {
    pending.deletes += count;
  } else if (params.kind === 'blockedRequests') {
    pending.blockedRequests += count;
  } else if (params.kind === 'rateLimitedRequests') {
    pending.rateLimitedRequests += count;
  } else {
    return;
  }

  notifyPendingListeners();
  if (flushTimer === null && canFlushToCloud) {
    flushTimer = setTimeout(() => {
      void flushQuotaDeltas();
    }, FLUSH_INTERVAL_MS);
  }
}

export function trackFirestoreOps(
  kind: 'reads' | 'writes' | 'deletes' | 'blockedRequests' | 'rateLimitedRequests',
  count = 1,
  meta?: { collection?: string; operation?: string }
): void {
  const mapped: EnterpriseOpKind =
    kind === 'reads'
      ? 'readUnits'
      : kind === 'writes'
      ? 'writeUnits'
      : kind === 'deletes'
      ? 'deleteUnits'
      : kind;
  trackEnterpriseOp({
    kind: mapped,
    collection: meta?.collection || 'general',
    operation: meta?.operation || kind,
    units: count,
  });
}

// ---------------------------------------------------------------------------
// Session Rate-Limit Shield & Real-Time Runtime Enforcement
// ---------------------------------------------------------------------------
const sessionTimestamps: number[] = [];
const lastReportAtMs = new Map<FirewallEventCode, number>();
const REPORT_THROTTLE_MS = 10_000;

let runtimeIsAdmin = false;
let runtimeRateLimitShield = false;
let runtimeReadOnlyMode = false;
let runtimeKillSwitch = false;
let runtimeAutoCutoffReads = DEFAULT_AUTO_CUTOFF_READS;
let runtimeRateLimitMax = DEFAULT_RATE_LIMIT_MAX_PER_MIN;
let runtimeShieldQueryLimit = DEFAULT_SHIELD_QUERY_LIMIT;
let runtimeObservedReads = 0;

function clampRuntimeInt(raw: number | undefined, min: number, max: number, fallback: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(raw)));
}

export function setRuntimeUserIsAdmin(isAdmin: boolean): void {
  runtimeIsAdmin = Boolean(isAdmin);
}

export function isRuntimeUserAdmin(): boolean {
  return runtimeIsAdmin;
}

export function resetFirewallRateLimitWindow(): void {
  sessionTimestamps.length = 0;
}

export function getRuntimeFirewallLimits(): {
  rateLimitMaxPerMinute: number;
  shieldQueryLimit: number;
  autoCutoffReadsPerDay: number;
} {
  return {
    rateLimitMaxPerMinute: runtimeRateLimitMax,
    shieldQueryLimit: runtimeShieldQueryLimit,
    autoCutoffReadsPerDay: runtimeAutoCutoffReads,
  };
}

export function syncRuntimeFirewallState(cfg: {
  killSwitchEnabled: boolean;
  rateLimitShieldEnabled: boolean;
  readOnlySafeModeEnabled: boolean;
  autoCutoffReadsPerDay?: number;
  rateLimitMaxPerMinute?: number;
  shieldQueryLimit?: number;
}): void {
  runtimeKillSwitch = Boolean(cfg.killSwitchEnabled);
  runtimeRateLimitShield = Boolean(cfg.rateLimitShieldEnabled);
  runtimeReadOnlyMode = Boolean(cfg.readOnlySafeModeEnabled);
  runtimeAutoCutoffReads = clampRuntimeInt(
    cfg.autoCutoffReadsPerDay,
    1_000,
    500_000,
    runtimeAutoCutoffReads
  );
  runtimeRateLimitMax = clampRuntimeInt(
    cfg.rateLimitMaxPerMinute,
    5,
    200,
    DEFAULT_RATE_LIMIT_MAX_PER_MIN
  );
  runtimeShieldQueryLimit = clampRuntimeInt(
    cfg.shieldQueryLimit,
    5,
    200,
    DEFAULT_SHIELD_QUERY_LIMIT
  );
}

export function syncObservedDailyReads(reads: number): void {
  runtimeObservedReads = Math.max(0, Math.floor(reads));
}

export function getEffectiveQueryLimit(defaultLimit: number): number {
  if (runtimeRateLimitShield) {
    return Math.min(defaultLimit, runtimeShieldQueryLimit);
  }
  return defaultLimit;
}

function reportFirewallEventThrottled(
  eventType: FirewallEventCode,
  path: string | undefined,
  detail: string
): void {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return;
  const now = Date.now();
  const prev = lastReportAtMs.get(eventType) ?? 0;
  if (now - prev < REPORT_THROTTLE_MS) return;
  lastReportAtMs.set(eventType, now);

  void fetch('/api/firewall/report-event', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      eventType,
      path: (path || window.location.pathname || '/').slice(0, 120),
      detail: detail.slice(0, 200),
    }),
  }).catch(() => {
    // Never interrupt caller or throw on best-effort security telemetry
  });
}

export function checkFirewallGuard(options: {
  operation: 'read' | 'write';
  isAdmin?: boolean;
  essential?: boolean;
  path?: string;
  skipReport?: boolean;
}): { allowed: boolean; code?: FirewallEventCode; reason?: string } {
  if (options.isAdmin) return { allowed: true };

  if (runtimeKillSwitch) {
    trackEnterpriseOp({
      kind: 'blockedRequests',
      collection: options.path ? options.path.split('/')[0] : 'firewall',
      operation: 'blocked:kill_switch',
      units: 1,
    });
    const reason = 'Website is temporarily paused for maintenance by the administrator.';
    if (!options.skipReport) {
      reportFirewallEventThrottled(
        'kill_switch',
        options.path,
        `Blocked ${options.operation} (Kill-Switch ON)`
      );
    }
    return { allowed: false, code: 'kill_switch', reason };
  }

  if (options.operation === 'write' && runtimeReadOnlyMode) {
    trackEnterpriseOp({
      kind: 'blockedRequests',
      collection: options.path ? options.path.split('/')[0] : 'firewall',
      operation: 'blocked:read_only',
      units: 1,
    });
    const reason = 'Read-Only Safe Mode is active. New submissions and uploads are paused.';
    if (!options.skipReport) {
      reportFirewallEventThrottled('read_only', options.path, 'Blocked write (Read-Only Safe Mode ON)');
    }
    return { allowed: false, code: 'read_only', reason };
  }

  if (
    options.operation === 'read' &&
    !options.essential &&
    runtimeObservedReads >= runtimeAutoCutoffReads
  ) {
    trackEnterpriseOp({
      kind: 'blockedRequests',
      collection: options.path ? options.path.split('/')[0] : 'firewall',
      operation: 'blocked:auto_cutoff',
      units: 1,
    });
    const reason = 'Daily safety quota cutoff reached. Showing cached data to prevent billing overages.';
    if (!options.skipReport) {
      reportFirewallEventThrottled(
        'auto_cutoff',
        options.path,
        `Blocked read at ${runtimeObservedReads}/${runtimeAutoCutoffReads} read units/day`
      );
    }
    return { allowed: false, code: 'auto_cutoff', reason };
  }

  if (runtimeRateLimitShield) {
    const now = Date.now();
    const cutoff = now - 60_000;
    while (sessionTimestamps.length > 0 && sessionTimestamps[0] < cutoff) {
      sessionTimestamps.shift();
    }
    if (sessionTimestamps.length >= runtimeRateLimitMax) {
      trackEnterpriseOp({
        kind: 'rateLimitedRequests',
        collection: options.path ? options.path.split('/')[0] : 'firewall',
        operation: 'throttled:rate_limit',
        units: 1,
      });
      const reason = `Rate limit active (${runtimeRateLimitMax} requests/min). Please wait a moment.`;
      if (!options.skipReport) {
        reportFirewallEventThrottled(
          'rate_limit',
          options.path,
          `Throttled ${options.operation} above ${runtimeRateLimitMax} req/min`
        );
      }
      return { allowed: false, code: 'rate_limit', reason };
    }
    sessionTimestamps.push(now);
  }

  return { allowed: true };
}
