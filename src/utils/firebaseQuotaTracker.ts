import { doc, increment, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { broadcastCacheChange, subscribeCacheChange } from './cacheSync';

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
  realtimeTrackingScope: 'browser_local' as const,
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

export type FirewallEventCode =
  | 'kill_switch'
  | 'read_only'
  | 'auto_cutoff'
  | 'rate_limit'
  | 'suspicious_probe'
  | 'auth_denied';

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
const pendingLocalDeltas: Record<string, DailyEnterpriseBreakdown> = {};
let breakdownSaveTimer: ReturnType<typeof setTimeout> | null = null;
let breakdownSyncBound = false;
const breakdownListeners = new Set<(b: DailyEnterpriseBreakdown) => void>();

function readRawBreakdownFromStorage(): Record<string, DailyEnterpriseBreakdown> {
  const out: Record<string, DailyEnterpriseBreakdown> = {};
  if (typeof window === 'undefined') return out;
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
  return out;
}

function mergeBreakdownInto(target: DailyEnterpriseBreakdown, delta: DailyEnterpriseBreakdown): void {
  target.readUnits += delta.readUnits;
  target.writeUnits += delta.writeUnits;
  target.deleteUnits += delta.deleteUnits;
  target.realtimeUpdateUnits += delta.realtimeUpdateUnits;
  target.realtimeUpdateReadUnits += delta.realtimeUpdateReadUnits;
  target.restApiReadUnits += delta.restApiReadUnits;
  target.blockedRequests += delta.blockedRequests;
  target.rateLimitedRequests += delta.rateLimitedRequests;
  if (delta.updatedAtIso > target.updatedAtIso) {
    target.updatedAtIso = delta.updatedAtIso;
  }
  Object.entries(delta.byCollection || {}).forEach(([col, b]) => {
    const existing = target.byCollection[col] ?? {
      readUnits: 0,
      writeUnits: 0,
      deleteUnits: 0,
      realtimeUpdateUnits: 0,
      ops: 0,
    };
    target.byCollection[col] = {
      readUnits: existing.readUnits + b.readUnits,
      writeUnits: existing.writeUnits + b.writeUnits,
      deleteUnits: existing.deleteUnits + b.deleteUnits,
      realtimeUpdateUnits: existing.realtimeUpdateUnits + b.realtimeUpdateUnits,
      ops: existing.ops + b.ops,
    };
  });
  Object.entries(delta.byOperation || {}).forEach(([op, count]) => {
    target.byOperation[op] = (target.byOperation[op] || 0) + count;
  });
}

function ensureBreakdownSyncListener(): void {
  if (breakdownSyncBound || typeof window === 'undefined') return;
  breakdownSyncBound = true;
  subscribeCacheChange('quotaBreakdown', () => {
    const latest = readRawBreakdownFromStorage();
    // Preserve any un-flushed in-memory deltas from this tab on top of sibling updates
    Object.entries(pendingLocalDeltas).forEach(([dk, delta]) => {
      if (!latest[dk]) latest[dk] = createEmptyBreakdown(dk);
      mergeBreakdownInto(latest[dk], delta);
    });
    breakdownStore = latest;
    notifyBreakdownListeners();
  });
}

function loadBreakdownStore(): Record<string, DailyEnterpriseBreakdown> {
  ensureBreakdownSyncListener();
  if (breakdownStore) return breakdownStore;
  breakdownStore = readRawBreakdownFromStorage();
  return breakdownStore;
}

function pruneOldBreakdowns(store: Record<string, DailyEnterpriseBreakdown>): void {
  const keys = Object.keys(store).sort();
  while (keys.length > MAX_LOCAL_HISTORY_DAYS) {
    const oldest = keys.shift();
    if (oldest) delete store[oldest];
  }
}

function commitBreakdownFlush(): void {
  const deltaKeys = Object.keys(pendingLocalDeltas);
  if (deltaKeys.length === 0) return;

  // Read-merge-write against the latest localStorage snapshot so concurrent tabs
  // never overwrite each other's counters.
  const latest = readRawBreakdownFromStorage();
  deltaKeys.forEach((dk) => {
    const delta = pendingLocalDeltas[dk];
    if (!delta) return;
    if (!latest[dk]) latest[dk] = createEmptyBreakdown(dk);
    mergeBreakdownInto(latest[dk], delta);
  });
  pruneOldBreakdowns(latest);

  try {
    window.localStorage.setItem(LOCAL_BREAKDOWN_STORAGE_KEY, JSON.stringify(latest));
    deltaKeys.forEach((dk) => {
      delete pendingLocalDeltas[dk];
    });
    breakdownStore = latest;
    broadcastCacheChange('quotaBreakdown');
  } catch {
    // Leave pendingLocalDeltas intact so failed writes can be retried.
  }
}

function flushBreakdownToStorageNow(): void {
  if (typeof window === 'undefined') return;
  if (Object.keys(pendingLocalDeltas).length === 0) return;

  const locks = (typeof navigator !== 'undefined' && 'locks' in navigator)
    ? navigator.locks
    : undefined;

  if (locks && typeof locks.request === 'function') {
    void locks.request('oms_quota_breakdown_lock', () => {
      commitBreakdownFlush();
    }).catch(() => {
      commitBreakdownFlush();
    });
    return;
  }

  commitBreakdownFlush();
}

function scheduleBreakdownSave(): void {
  if (typeof window === 'undefined' || breakdownSaveTimer !== null) return;
  breakdownSaveTimer = setTimeout(() => {
    breakdownSaveTimer = null;
    flushBreakdownToStorageNow();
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
  ensureBreakdownSyncListener();
  breakdownListeners.add(listener);
  listener(getTodayEnterpriseBreakdown());
  return () => {
    breakdownListeners.delete(listener);
  };
}

// ---------------------------------------------------------------------------
// Batched Atomic Quota Counter (Flushes max once per 30s to save writes!)
// Bucketed by Pacific Time dateKey so deltas logged before 00:00 PT never
// spill into the next day's system_stats document.
// Rules-safe: writes ONLY existing firestore.rules-approved keys to system_stats.
// ---------------------------------------------------------------------------
interface PendingDelta {
  reads: number;
  writes: number;
  deletes: number;
  blockedRequests: number;
  rateLimitedRequests: number;
}

const pendingByDateKey: Record<string, PendingDelta> = {};

function getOrCreatePendingBucket(dateKey: string): PendingDelta {
  if (!pendingByDateKey[dateKey]) {
    pendingByDateKey[dateKey] = {
      reads: 0,
      writes: 0,
      deletes: 0,
      blockedRequests: 0,
      rateLimitedRequests: 0,
    };
  }
  return pendingByDateKey[dateKey];
}

let flushTimer: ReturnType<typeof setTimeout> | null = null;
let canFlushToCloud = false;
let isFlushing = false;
let lifecycleListenersAttached = false;
const FLUSH_INTERVAL_MS = 30_000;
const pendingListeners = new Set<(total: number) => void>();

function getPendingTotal(): number {
  return Object.values(pendingByDateKey).reduce(
    (sum, p) =>
      sum + p.reads + p.writes + p.deletes + p.blockedRequests + p.rateLimitedRequests,
    0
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
    if (breakdownSaveTimer !== null) {
      clearTimeout(breakdownSaveTimer);
      breakdownSaveTimer = null;
    }
    flushBreakdownToStorageNow();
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

  const dateKeys = Object.keys(pendingByDateKey).filter((dk) => {
    const p = pendingByDateKey[dk];
    return (
      p &&
      (p.reads > 0 ||
        p.writes > 0 ||
        p.deletes > 0 ||
        p.blockedRequests > 0 ||
        p.rateLimitedRequests > 0)
    );
  });
  if (dateKeys.length === 0) return;

  const snapshots: Array<{ dateKey: string; delta: PendingDelta }> = dateKeys.map((dk) => {
    const d = pendingByDateKey[dk];
    delete pendingByDateKey[dk];
    return { dateKey: dk, delta: { ...d } };
  });
  notifyPendingListeners();

  isFlushing = true;
  try {
    for (const { dateKey, delta } of snapshots) {
      const docId = getDailyStatsDocId(dateKey);
      try {
        // Raw setDoc (not trackedFirestore) prevents recursive quota tracking.
        // Payload keys strictly match firestore.rules isValidDailyQuotaStat allow-list.
        await setDoc(
          doc(db, 'system_stats', docId),
          {
            dateKey,
            reads: increment(delta.reads),
            writes: increment(delta.writes),
            deletes: increment(delta.deletes),
            blockedRequests: increment(delta.blockedRequests),
            rateLimitedRequests: increment(delta.rateLimitedRequests),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch {
        // Re-queue quietly under original PT dateKey so transient errors never drop or drift counts
        const bucket = getOrCreatePendingBucket(dateKey);
        bucket.reads += delta.reads;
        bucket.writes += delta.writes;
        bucket.deletes += delta.deletes;
        bucket.blockedRequests += delta.blockedRequests;
        bucket.rateLimitedRequests += delta.rateLimitedRequests;
      }
    }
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
  if (!pendingLocalDeltas[dateKey]) {
    pendingLocalDeltas[dateKey] = createEmptyBreakdown(dateKey);
  }
  const deltaBucket = pendingLocalDeltas[dateKey];
  const nowIso = new Date().toISOString();

  const applyTo = (target: DailyEnterpriseBreakdown) => {
    target[params.kind] += count;
    target.updatedAtIso = nowIso;
    const existingCol = target.byCollection[col] ?? {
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
    target.byCollection[col] = existingCol;
    target.byOperation[op] = (target.byOperation[op] || 0) + count;
  };

  applyTo(bucket);
  applyTo(deltaBucket);

  scheduleBreakdownSave();
  notifyBreakdownListeners();

  // Queue ONLY compatible top-level counters to system_stats (exact PT dateKey bucket).
  // Realtime Update Units stay strictly in their separate local Enterprise counter
  // so Read Units are never overstated.
  const pendingBucket = getOrCreatePendingBucket(dateKey);
  if (params.kind === 'readUnits' || params.kind === 'restApiReadUnits') {
    pendingBucket.reads += count;
  } else if (params.kind === 'writeUnits') {
    pendingBucket.writes += count;
  } else if (params.kind === 'deleteUnits') {
    pendingBucket.deletes += count;
  } else if (params.kind === 'blockedRequests') {
    pendingBucket.blockedRequests += count;
  } else if (params.kind === 'rateLimitedRequests') {
    pendingBucket.rateLimitedRequests += count;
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
