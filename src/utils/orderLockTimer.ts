import { Order, StoreSettings } from '../types/oms';
import { normalizeLegacyOrderTimestamp } from './occasionCalendar';

const MONOTONIC_CLOCK_HWM_KEY = 'oms_monotonic_clock_hwm_v1';
const TIMER_SECURITY_FLOOR_KEY = 'oms_timer_security_floor_v1';
const ORDER_LOCK_REGISTRY_KEY = 'oms_order_lock_registry_v1';

export const DEFAULT_BILL_MODIFY_MINUTES = 25;

// Anchor monotonic elapsed time at module boot so turning the OS clock backward
// during a session cannot rewind countdown timers or reopen locked bills.
const BOOT_WALL_MS = Date.now();
const BOOT_PERF_MS =
  typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : 0;

let lastSavedClockHwm = 0;

export interface OrderLockSnapshot {
  modifyWindowMinutes: number;
  modifyDeadlineIso: string;
  modifyLocked?: boolean;
  modifyLockedAtIso?: string;
}

export interface OrderLockState {
  isLocked: boolean;
  remainingMs: number;
  totalWindowMinutes: number;
  deadlineMs: number;
  formattedCountdown: string;
  reason: 'open' | 'expired' | 'cancelled' | 'completed';
}

function readStoredClockHwm(): number {
  try {
    const raw = localStorage.getItem(MONOTONIC_CLOCK_HWM_KEY);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function getEffectiveNowMs(): number {
  const perfElapsedMs =
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? Math.max(0, performance.now() - BOOT_PERF_MS)
      : 0;
  const monotonicWallEstimate = BOOT_WALL_MS + perfElapsedMs;
  const storedHwm = readStoredClockHwm();
  const effective = Math.max(Date.now(), monotonicWallEstimate, storedHwm, lastSavedClockHwm);

  if (effective - lastSavedClockHwm >= 2000) {
    lastSavedClockHwm = effective;
    try {
      localStorage.setItem(MONOTONIC_CLOCK_HWM_KEY, String(Math.floor(effective)));
    } catch {
      // Ignore storage quota issues cleanly
    }
  }
  return effective;
}

export function getBillModifyFloorMinutes(currentSettingsMinutes?: number): number {
  let storedFloor = DEFAULT_BILL_MODIFY_MINUTES;
  try {
    const raw = localStorage.getItem(TIMER_SECURITY_FLOOR_KEY);
    const parsed = raw ? Number(raw) : 0;
    if (Number.isFinite(parsed) && parsed >= DEFAULT_BILL_MODIFY_MINUTES) {
      storedFloor = Math.floor(parsed);
    }
  } catch {
    // ignore
  }
  const currentSafe =
    typeof currentSettingsMinutes === 'number' &&
    Number.isFinite(currentSettingsMinutes) &&
    currentSettingsMinutes >= 1
      ? Math.floor(currentSettingsMinutes)
      : DEFAULT_BILL_MODIFY_MINUTES;
  const resolved = Math.max(DEFAULT_BILL_MODIFY_MINUTES, storedFloor, currentSafe);
  try {
    localStorage.setItem(TIMER_SECURITY_FLOOR_KEY, String(resolved));
  } catch {
    // ignore
  }
  return resolved;
}

export function lockBillModifyFloorMinutes(minutes: number): number {
  const floor = Math.max(
    getBillModifyFloorMinutes(),
    Math.min(180, Math.floor(Number(minutes) || DEFAULT_BILL_MODIFY_MINUTES))
  );
  try {
    localStorage.setItem(TIMER_SECURITY_FLOOR_KEY, String(floor));
  } catch {
    // ignore
  }
  return floor;
}

function readOrderLockRegistry(): Record<string, OrderLockSnapshot> {
  try {
    const raw = localStorage.getItem(ORDER_LOCK_REGISTRY_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, OrderLockSnapshot>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeOrderLockRegistry(reg: Record<string, OrderLockSnapshot>): void {
  try {
    const keys = Object.keys(reg);
    if (keys.length > 400) {
      // Trim oldest unlocked/resolved entries while keeping latest 350 orders
      const trimmed: Record<string, OrderLockSnapshot> = {};
      keys.slice(-350).forEach((k) => {
        trimmed[k] = reg[k];
      });
      localStorage.setItem(ORDER_LOCK_REGISTRY_KEY, JSON.stringify(trimmed));
      return;
    }
    localStorage.setItem(ORDER_LOCK_REGISTRY_KEY, JSON.stringify(reg));
  } catch {
    // ignore
  }
}

function normalizeLockOrderKey(orderId: string): string {
  const trimmed = orderId.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('#')) return trimmed;
  if (/^OMS-/i.test(trimmed)) return `#${trimmed}`;
  return trimmed;
}

export function getOrderLockSnapshot(orderId: string): OrderLockSnapshot | undefined {
  if (!orderId) return undefined;
  const reg = readOrderLockRegistry();
  const canonical = normalizeLockOrderKey(orderId);
  const withoutHash = canonical.replace(/^#/, '');
  return reg[canonical] ?? reg[orderId] ?? reg[withoutHash];
}

export function saveOrderLockSnapshot(orderId: string, snapshot: OrderLockSnapshot): void {
  const key = normalizeLockOrderKey(orderId);
  if (!key || !snapshot.modifyDeadlineIso) return;
  const reg = readOrderLockRegistry();
  const prev = reg[key] ?? reg[orderId] ?? reg[key.replace(/^#/, '')];
  // Never allow reducing or extending an already-established deadline, nor unlocking a locked bill
  const mergedDeadlineIso = prev?.modifyDeadlineIso || snapshot.modifyDeadlineIso;
  const mergedWindow = prev?.modifyWindowMinutes || snapshot.modifyWindowMinutes;
  const mergedLocked = Boolean(prev?.modifyLocked || snapshot.modifyLocked);
  const mergedLockedAt = prev?.modifyLockedAtIso || snapshot.modifyLockedAtIso;
  reg[key] = {
    modifyWindowMinutes: mergedWindow,
    modifyDeadlineIso: mergedDeadlineIso,
    ...(mergedLocked ? { modifyLocked: true } : {}),
    ...(mergedLockedAt ? { modifyLockedAtIso: mergedLockedAt } : {}),
  };
  writeOrderLockRegistry(reg);
}

export function hydrateOrderLockMetadata(order: Order, settings?: StoreSettings): Order {
  const snap = getOrderLockSnapshot(order.id);
  const fallbackWindow = Math.max(
    DEFAULT_BILL_MODIFY_MINUTES,
    Math.floor(Number(settings?.billModifyTimerMinutes) || DEFAULT_BILL_MODIFY_MINUTES)
  );
  const modifyWindowMinutes =
    snap?.modifyWindowMinutes ?? order.modifyWindowMinutes ?? fallbackWindow;

  let modifyDeadlineIso = snap?.modifyDeadlineIso ?? order.modifyDeadlineIso;
  if (!modifyDeadlineIso && order.isMorningPreOrder && order.preOrderOpenAtIso) {
    const openMs = Date.parse(order.preOrderOpenAtIso);
    if (!Number.isNaN(openMs)) {
      modifyDeadlineIso = new Date(openMs + modifyWindowMinutes * 60_000).toISOString();
    }
  }
  if (!modifyDeadlineIso) {
    const createdIso = normalizeLegacyOrderTimestamp(order.createdAt || '', order.id);
    const createdMs = Date.parse(createdIso);
    if (!Number.isNaN(createdMs)) {
      modifyDeadlineIso = new Date(createdMs + modifyWindowMinutes * 60_000).toISOString();
    }
  }

  const modifyLocked = Boolean(snap?.modifyLocked || order.modifyLocked || order.preOrderConfirmedAtIso);
  const modifyLockedAtIso = snap?.modifyLockedAtIso ?? order.modifyLockedAtIso;

  return {
    ...order,
    modifyWindowMinutes,
    ...(modifyDeadlineIso ? { modifyDeadlineIso } : {}),
    ...(modifyLocked ? { modifyLocked: true } : {}),
    ...(modifyLockedAtIso ? { modifyLockedAtIso } : {}),
  };
}

export function formatCountdownMs(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getOrderLockState(
  order: Order,
  settings?: StoreSettings,
  nowMs: number = getEffectiveNowMs()
): OrderLockState {
  const snap = getOrderLockSnapshot(order.id);
  const configuredWindow = Math.max(
    DEFAULT_BILL_MODIFY_MINUTES,
    Math.floor(Number(settings?.billModifyTimerMinutes) || DEFAULT_BILL_MODIFY_MINUTES)
  );
  const totalWindowMinutes =
    snap?.modifyWindowMinutes ?? order.modifyWindowMinutes ?? configuredWindow;

  if (order.status === 'Cancelled') {
    return {
      isLocked: true,
      remainingMs: 0,
      totalWindowMinutes,
      deadlineMs: 0,
      formattedCountdown: '00:00',
      reason: 'cancelled',
    };
  }
  if (order.status === 'Completed') {
    return {
      isLocked: true,
      remainingMs: 0,
      totalWindowMinutes,
      deadlineMs: 0,
      formattedCountdown: '00:00',
      reason: 'completed',
    };
  }

  let deadlineMs = 0;
  const isoCandidate = snap?.modifyDeadlineIso || order.modifyDeadlineIso;
  if (isoCandidate) {
    const parsed = Date.parse(isoCandidate);
    if (!Number.isNaN(parsed)) deadlineMs = parsed;
  }
  if (!deadlineMs && order.isMorningPreOrder && order.preOrderOpenAtIso) {
    const openMs = Date.parse(order.preOrderOpenAtIso);
    if (!Number.isNaN(openMs)) {
      deadlineMs = openMs + totalWindowMinutes * 60_000;
    }
  }
  if (!deadlineMs) {
    const createdIso = normalizeLegacyOrderTimestamp(order.createdAt || '', order.id);
    const createdMs = Date.parse(createdIso);
    if (!Number.isNaN(createdMs)) {
      deadlineMs = createdMs + totalWindowMinutes * 60_000;
    }
  }

  if (snap?.modifyLocked || order.modifyLocked || order.preOrderConfirmedAtIso || !deadlineMs) {
    return {
      isLocked: true,
      remainingMs: 0,
      totalWindowMinutes,
      deadlineMs,
      formattedCountdown: '00:00',
      reason: 'expired',
    };
  }

  const remainingMs = Math.max(0, deadlineMs - nowMs);
  if (remainingMs <= 0) {
    saveOrderLockSnapshot(order.id, {
      modifyWindowMinutes: totalWindowMinutes,
      modifyDeadlineIso: new Date(deadlineMs).toISOString(),
      modifyLocked: true,
      modifyLockedAtIso: new Date(nowMs).toISOString(),
    });
    return {
      isLocked: true,
      remainingMs: 0,
      totalWindowMinutes,
      deadlineMs,
      formattedCountdown: '00:00',
      reason: 'expired',
    };
  }

  return {
    isLocked: false,
    remainingMs,
    totalWindowMinutes,
    deadlineMs,
    formattedCountdown: formatCountdownMs(remainingMs),
    reason: 'open',
  };
}

export function formatEditWindowBadge(
  lockState: OrderLockState,
  preOrderOpenAtIso?: string
): string {
  if (lockState.isLocked) return 'Locked';
  const totalSec = Math.max(0, Math.ceil(lockState.remainingMs / 1000));
  if (totalSec > 3600 && preOrderOpenAtIso) {
    const openMs = Date.parse(preOrderOpenAtIso);
    if (!Number.isNaN(openMs)) {
      const deadlineDate = new Date(openMs + lockState.totalWindowMinutes * 60_000);
      const timeLabel = deadlineDate.toLocaleTimeString('en-IN', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      });
      return `Open until ${timeLabel}`;
    }
  }
  if (totalSec >= 60) {
    const minsLeft = Math.ceil(totalSec / 60);
    return `${minsLeft}m left`;
  }
  return `${totalSec}s left`;
}
