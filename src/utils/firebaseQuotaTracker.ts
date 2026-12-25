import { doc, increment, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';

export const FIREBASE_FREE_LIMITS = {
  readsPerDay: 50_000,
  writesPerDay: 20_000,
  deletesPerDay: 20_000,
  storageGb: 5,
} as const;

export const FIREBASE_OVERAGE_USD_PER_100K = {
  reads: 0.06,
  writes: 0.18,
  deletes: 0.02,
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

export type FirewallEventCode = 'kill_switch' | 'read_only' | 'auto_cutoff' | 'rate_limit';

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
  readsUsd: number;
  writesUsd: number;
  deletesUsd: number;
  totalUsd: number;
  usdToInrRate: number;
  baseInr: number;
  gstInr: number;
  totalPayableInr: number;
  isWithinFreeTier: boolean;
}

export function getTodayDateKey(now: Date = new Date()): string {
  // Format in India Standard Time (IST, UTC+5:30)
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');
  return `${y}_${m}_${d}`;
}

export function getDailyStatsDocId(dateKey = getTodayDateKey()): string {
  return `daily_${dateKey}`;
}

export function calculateIndiaBillingEstimate(
  stats: Pick<DailyQuotaStats, 'reads' | 'writes' | 'deletes'>,
  usdToInrRate = DEFAULT_USD_TO_INR
): IndiaBillingEstimate {
  const safeRate = Number.isFinite(usdToInrRate) && usdToInrRate > 0 ? usdToInrRate : DEFAULT_USD_TO_INR;
  const billableReads = Math.max(0, Math.floor(stats.reads) - FIREBASE_FREE_LIMITS.readsPerDay);
  const billableWrites = Math.max(0, Math.floor(stats.writes) - FIREBASE_FREE_LIMITS.writesPerDay);
  const billableDeletes = Math.max(0, Math.floor(stats.deletes) - FIREBASE_FREE_LIMITS.deletesPerDay);

  const readsUsd = (billableReads / 100_000) * FIREBASE_OVERAGE_USD_PER_100K.reads;
  const writesUsd = (billableWrites / 100_000) * FIREBASE_OVERAGE_USD_PER_100K.writes;
  const deletesUsd = (billableDeletes / 100_000) * FIREBASE_OVERAGE_USD_PER_100K.deletes;
  const totalUsd = readsUsd + writesUsd + deletesUsd;

  const baseInr = totalUsd * safeRate;
  const gstInr = baseInr * INDIA_GST_RATE;
  const totalPayableInr = baseInr + gstInr;

  return {
    billableReads,
    billableWrites,
    billableDeletes,
    readsUsd,
    writesUsd,
    deletesUsd,
    totalUsd,
    usdToInrRate: safeRate,
    baseInr,
    gstInr,
    totalPayableInr,
    isWithinFreeTier: totalUsd === 0,
  };
}

// ---------------------------------------------------------------------------
// Batched Atomic Quota Counter (Flushes max once per 15s to save writes!)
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
      }, 25_000);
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

export function trackFirestoreOps(
  kind: 'reads' | 'writes' | 'deletes' | 'blockedRequests' | 'rateLimitedRequests',
  count = 1
): void {
  if (!Number.isFinite(count) || count <= 0) return;
  pending[kind] += Math.floor(count);
  notifyPendingListeners();
  if (flushTimer === null && canFlushToCloud) {
    flushTimer = setTimeout(() => {
      void flushQuotaDeltas();
    }, 25_000);
  }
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
    trackFirestoreOps('blockedRequests', 1);
    const reason = 'Website is temporarily paused for maintenance by the administrator.';
    if (!options.skipReport) {
      reportFirewallEventThrottled('kill_switch', options.path, `Blocked ${options.operation} (Kill-Switch ON)`);
    }
    return { allowed: false, code: 'kill_switch', reason };
  }

  if (options.operation === 'write' && runtimeReadOnlyMode) {
    trackFirestoreOps('blockedRequests', 1);
    const reason = 'Read-Only Safe Mode is active. New submissions and uploads are paused.';
    if (!options.skipReport) {
      reportFirewallEventThrottled('read_only', options.path, 'Blocked write (Read-Only Safe Mode ON)');
    }
    return { allowed: false, code: 'read_only', reason };
  }

  if (options.operation === 'read' && !options.essential && runtimeObservedReads >= runtimeAutoCutoffReads) {
    trackFirestoreOps('blockedRequests', 1);
    const reason = 'Daily safety quota cutoff reached. Showing cached data to prevent billing overages.';
    if (!options.skipReport) {
      reportFirewallEventThrottled(
        'auto_cutoff',
        options.path,
        `Blocked read at ${runtimeObservedReads}/${runtimeAutoCutoffReads} reads/day`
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
      trackFirestoreOps('rateLimitedRequests', 1);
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
