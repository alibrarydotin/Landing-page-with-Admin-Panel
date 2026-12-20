import { useEffect, useState } from 'react';

export const IST_TIMEZONE = 'Asia/Kolkata';
export const IST_OFFSET_MINUTES = 330; // +05:30
export const IST_OFFSET_MS = IST_OFFSET_MINUTES * 60_000;

interface ServerClockAnchor {
  serverNowMs: number;
  perfMs: number;
  syncedAtWallMs: number;
  source: 'api' | 'http-date';
}

const RESYNC_INTERVAL_MS = 5 * 60 * 1000; // Re-sync every 5 minutes
const SYNC_TIMEOUT_MS = 5000;

let anchor: ServerClockAnchor | null = null;
let lastAttemptWallMs = 0;
let inFlightSync: Promise<number> | null = null;
const listeners = new Set<() => void>();

function readPerfNow(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function notifyListeners(): void {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  });
}

function storeAnchor(serverNowMs: number, source: 'api' | 'http-date'): number {
  if (!Number.isFinite(serverNowMs) || serverNowMs <= 1_577_836_800_000) {
    return getServerNowMs();
  }
  anchor = {
    serverNowMs,
    perfMs: readPerfNow(),
    syncedAtWallMs: Date.now(),
    source,
  };
  notifyListeners();
  return serverNowMs;
}

/**
 * Returns the best available epoch ms anchored monotonically to the server clock.
 * Changing the user's PC/phone clock or timezone after sync cannot alter this value.
 */
export function getServerNowMs(): number {
  if (!anchor) {
    return Date.now();
  }
  const elapsedMs = Math.max(0, readPerfNow() - anchor.perfMs);
  return anchor.serverNowMs + elapsedMs;
}

export function isServerTimeSynced(): boolean {
  return anchor !== null;
}

/**
 * Synchronizes the local monotonic clock against GET /api/server-time
 * with RTT midpoint compensation. Falls back to HTTP Date header on same-origin
 * static deployments, and keeps local time only if completely offline.
 */
export function syncServerTime(force = false): Promise<number> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return Promise.resolve(getServerNowMs());
  }
  const nowWall = Date.now();
  if (!force && anchor && nowWall - anchor.syncedAtWallMs < RESYNC_INTERVAL_MS) {
    return Promise.resolve(getServerNowMs());
  }
  if (!force && inFlightSync) {
    return inFlightSync;
  }
  if (!force && lastAttemptWallMs > 0 && nowWall - lastAttemptWallMs < 15_000 && !anchor) {
    return Promise.resolve(getServerNowMs());
  }

  lastAttemptWallMs = nowWall;

  const task = (async () => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller
      ? window.setTimeout(() => controller.abort(), SYNC_TIMEOUT_MS)
      : null;
    try {
      const t0 = readPerfNow();
      const res = await fetch(`/api/server-time?_=${Date.now()}`, {
        method: 'GET',
        cache: 'no-store',
        signal: controller?.signal,
      });
      const t1 = readPerfNow();
      if (res.ok) {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const data = (await res.json()) as { nowMs?: number };
          if (typeof data?.nowMs === 'number' && Number.isFinite(data.nowMs)) {
            const halfRtt = Math.max(0, (t1 - t0) / 2);
            return storeAnchor(data.nowMs + halfRtt, 'api');
          }
        }
        const dateHeader = res.headers.get('date');
        const headerMs = dateHeader ? Date.parse(dateHeader) : NaN;
        if (Number.isFinite(headerMs)) {
          const halfRtt = Math.max(0, (t1 - t0) / 2);
          return storeAnchor(headerMs + halfRtt, 'http-date');
        }
      }
    } catch {
      // Fallback below
    } finally {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
    }

    // Fallback: try same-origin HEAD request for HTTP Date header
    try {
      const t0 = readPerfNow();
      const headRes = await fetch(`/?_ts=${Date.now()}`, {
        method: 'HEAD',
        cache: 'no-store',
      });
      const t1 = readPerfNow();
      const dateHeader = headRes.headers.get('date');
      const headerMs = dateHeader ? Date.parse(dateHeader) : NaN;
      if (Number.isFinite(headerMs)) {
        const halfRtt = Math.max(0, (t1 - t0) / 2);
        return storeAnchor(headerMs + halfRtt, 'http-date');
      }
    } catch {
      // Offline — keep existing anchor or local fallback
    }

    return getServerNowMs();
  })().finally(() => {
    inFlightSync = null;
  });

  inFlightSync = task;
  return task;
}

export interface IstClockParts {
  year: number;
  month: number; // 0-indexed (0 = Jan)
  day: number; // 1-31
  weekday: number; // 0 = Sun ... 6 = Sat
  hour: number; // 0-23
  minute: number; // 0-59
  second: number; // 0-59
  totalMinutes: number; // 0-1439
}

/**
 * Computes calendar & clock parts strictly in IST (Asia/Kolkata, UTC+05:30)
 * regardless of the user's device timezone setting.
 */
export function getIstClockParts(epochMs: number): IstClockParts {
  const shifted = new Date(epochMs + IST_OFFSET_MS);
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    weekday: shifted.getUTCDay(),
    hour,
    minute,
    second: shifted.getUTCSeconds(),
    totalMinutes: hour * 60 + minute,
  };
}

/**
 * Converts an IST wall-clock date/time into exact UTC epoch milliseconds.
 */
export function istWallTimeToEpochMs(
  year: number,
  monthZeroBased: number,
  day: number,
  hour: number,
  minute: number,
  second = 0
): number {
  return Date.UTC(year, monthZeroBased, day, hour, minute, second, 0) - IST_OFFSET_MS;
}

/**
 * Parses a datetime-local string (e.g. "2026-12-25T10:30") strictly as IST (+05:30).
 * Strings that already include an explicit timezone (e.g. "Z" or "+05:30") are respected as-is.
 */
export function parseIstLocalDateTimeMs(isoLike?: string): number | null {
  if (!isoLike || !isoLike.trim()) return null;
  const trimmed = isoLike.trim();

  // Explicit timezone offset or UTC suffix
  if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) {
    const parsed = Date.parse(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }

  // Naive local datetime from <input type="datetime-local"> -> treat as IST (+05:30)
  const match = trimmed.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2}))?)?$/
  );
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    const hour = match[4] !== undefined ? Number(match[4]) : 0;
    const minute = match[5] !== undefined ? Number(match[5]) : 0;
    const second = match[6] !== undefined ? Number(match[6]) : 0;
    if (
      month < 0 ||
      month > 11 ||
      day < 1 ||
      day > 31 ||
      hour < 0 ||
      hour > 23 ||
      minute < 0 ||
      minute > 59 ||
      second < 0 ||
      second > 59
    ) {
      return null;
    }
    return istWallTimeToEpochMs(year, month, day, hour, minute, second);
  }

  const fallback = Date.parse(trimmed);
  return Number.isFinite(fallback) ? fallback : null;
}

/**
 * React hook providing the live server-synced epoch ms (refreshed every intervalMs)
 * and automatic re-sync whenever the user switches back to this browser tab.
 */
export function useServerClock(intervalMs = 30_000): {
  nowMs: number;
  isSynced: boolean;
} {
  const [tick, setTick] = useState<{ nowMs: number; isSynced: boolean }>(() => ({
    nowMs: getServerNowMs(),
    isSynced: isServerTimeSynced(),
  }));

  useEffect(() => {
    const refresh = () => {
      setTick({
        nowMs: getServerNowMs(),
        isSynced: isServerTimeSynced(),
      });
    };

    listeners.add(refresh);
    void syncServerTime();

    const intervalId = window.setInterval(refresh, intervalMs);
    const resyncId = window.setInterval(() => {
      void syncServerTime(true);
    }, RESYNC_INTERVAL_MS);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void syncServerTime();
        refresh();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      listeners.delete(refresh);
      window.clearInterval(intervalId);
      window.clearInterval(resyncId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [intervalMs]);

  return tick;
}
