/**
 * Ref-counted shared subscription hub for Firestore onSnapshot listeners.
 *
 * Prevents duplicate reads when multiple components subscribe to the same
 * Firestore query or when users rapidly switch tabs/modals:
 * - Only ONE underlying listener is opened per unique channel key.
 * - New subscribers immediately receive the last cached snapshot (if any).
 * - When the last subscriber unmounts, teardown is deferred by a short idle
 *   grace period so fast tab switches incur ZERO extra initial reads.
 * - Dispatching `oms-before-signout` immediately tears down all listeners
 *   and clears cached payloads so nothing leaks across accounts.
 */

export interface SharedChannelStats {
  activeChannels: number;
  pendingTeardowns: number;
  totalSubscribers: number;
  channels: Record<string, { subscribers: number; hasValue: boolean; idleTimerActive: boolean }>;
}

interface ChannelEntry<T> {
  key: string;
  subscribers: Set<(value: T) => void>;
  hasValue: boolean;
  lastValue: T | undefined;
  unsubscribeSource: (() => void) | null;
  idleTimer: ReturnType<typeof setTimeout> | null;
  graceMs: number;
}

const DEFAULT_GRACE_MS = 30_000;
const channels = new Map<string, ChannelEntry<unknown>>();
let signOutHookBound = false;

function teardownChannel(key: string): void {
  const entry = channels.get(key);
  if (!entry) return;
  if (entry.idleTimer !== null) {
    clearTimeout(entry.idleTimer);
    entry.idleTimer = null;
  }
  const unsub = entry.unsubscribeSource;
  entry.unsubscribeSource = null;
  entry.hasValue = false;
  entry.lastValue = undefined;
  channels.delete(key);
  if (unsub) {
    try {
      unsub();
    } catch {
      // ignore teardown errors
    }
  }
}

export function resetAllSharedChannels(): void {
  const keys = Array.from(channels.keys());
  keys.forEach((key) => teardownChannel(key));
}

function ensureSignOutHook(): void {
  if (signOutHookBound || typeof window === 'undefined') return;
  signOutHookBound = true;
  window.addEventListener('oms-before-signout', () => {
    resetAllSharedChannels();
  });
}

export function subscribeSharedChannel<T>(
  key: string,
  startSource: (emit: (value: T) => void) => () => void,
  onData: (value: T) => void,
  options?: { graceMs?: number; initialValue?: T; skipEmitIfNoInitial?: boolean }
): () => void {
  ensureSignOutHook();

  const graceMs = options?.graceMs ?? DEFAULT_GRACE_MS;
  let entry = channels.get(key) as ChannelEntry<T> | undefined;

  if (!entry) {
    entry = {
      key,
      subscribers: new Set(),
      hasValue: false,
      lastValue: undefined,
      unsubscribeSource: null,
      idleTimer: null,
      graceMs,
    };
    channels.set(key, entry as ChannelEntry<unknown>);
  }

  // Cancel pending idle teardown if a subscriber re-mounts within the grace window
  if (entry.idleTimer !== null) {
    clearTimeout(entry.idleTimer);
    entry.idleTimer = null;
  }

  entry.subscribers.add(onData);

  // Immediately deliver cached value or fallback initialValue
  if (entry.hasValue) {
    onData(entry.lastValue as T);
  } else if (options && 'initialValue' in options && !options.skipEmitIfNoInitial) {
    onData(options.initialValue as T);
  }

  // Start underlying Firestore listener only once per active channel
  if (!entry.unsubscribeSource) {
    const channelRef = entry;
    const emit = (value: T) => {
      if (channels.get(key) !== (channelRef as ChannelEntry<unknown>)) return;
      channelRef.hasValue = true;
      channelRef.lastValue = value;
      channelRef.subscribers.forEach((cb) => {
        cb(value);
      });
    };
    channelRef.unsubscribeSource = startSource(emit);
  }

  let unsubscribed = false;
  return () => {
    if (unsubscribed) return;
    unsubscribed = true;
    const current = channels.get(key) as ChannelEntry<T> | undefined;
    if (!current) return;
    current.subscribers.delete(onData);

    if (current.subscribers.size === 0 && current.idleTimer === null) {
      if (current.graceMs <= 0) {
        teardownChannel(key);
      } else {
        current.idleTimer = setTimeout(() => {
          current.idleTimer = null;
          if (current.subscribers.size === 0) {
            teardownChannel(key);
          }
        }, current.graceMs);
      }
    }
  };
}

export function getSharedChannelStats(): SharedChannelStats {
  const details: SharedChannelStats['channels'] = {};
  let pendingTeardowns = 0;
  let totalSubscribers = 0;
  channels.forEach((entry, key) => {
    if (entry.idleTimer !== null) pendingTeardowns += 1;
    totalSubscribers += entry.subscribers.size;
    details[key] = {
      subscribers: entry.subscribers.size,
      hasValue: entry.hasValue,
      idleTimerActive: entry.idleTimer !== null,
    };
  });
  return {
    activeChannels: channels.size,
    pendingTeardowns,
    totalSubscribers,
    channels: details,
  };
}

export function getSharedChannelValue<T>(key: string): T | undefined {
  const entry = channels.get(key) as ChannelEntry<T> | undefined;
  return entry?.hasValue ? entry.lastValue : undefined;
}

export function updateSharedChannelValue<T>(key: string, value: T): void {
  const entry = channels.get(key) as ChannelEntry<T> | undefined;
  if (!entry) return;
  entry.hasValue = true;
  entry.lastValue = value;
  entry.subscribers.forEach((cb) => {
    cb(value);
  });
}

