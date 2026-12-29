/**
 * Lightweight zero-read cross-tab cache invalidation & sync bus.
 * Uses BroadcastChannel when available with a localStorage `storage` event
 * fallback so sibling tabs stay consistent after creates, edits, or deletes.
 */

export type CacheSyncScope =
  | 'masterCatalogue'
  | 'vendors'
  | 'venues'
  | 'equipmentAssets'
  | 'quotations'
  | 'paymentLedger'
  | 'eventProjects'
  | 'quotaBreakdown';

interface CacheSyncMessage {
  eventId?: string;
  scope: CacheSyncScope;
  senderId: string;
  ts: number;
}

const CHANNEL_NAME = 'oms_cache_sync_v1';
const STORAGE_KEY = 'oms_cache_sync_signal_v1';
const TAB_ID = `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
const MAX_SEEN_EVENT_IDS = 200;

type Listener = (msg: CacheSyncMessage) => void;
const scopeListeners = new Map<CacheSyncScope, Set<Listener>>();
const seenEventIdSet = new Set<string>();
const seenEventIdQueue: string[] = [];

let broadcastChannel: BroadcastChannel | null = null;
let initialized = false;

function markEventSeen(eventId: string): boolean {
  if (seenEventIdSet.has(eventId)) return false;
  seenEventIdSet.add(eventId);
  seenEventIdQueue.push(eventId);
  if (seenEventIdQueue.length > MAX_SEEN_EVENT_IDS) {
    const oldest = seenEventIdQueue.shift();
    if (oldest) seenEventIdSet.delete(oldest);
  }
  return true;
}

function dispatchIncoming(msg: CacheSyncMessage | null | undefined): void {
  if (!msg || typeof msg !== 'object') return;
  if (msg.senderId === TAB_ID) return;
  if (msg.eventId && !markEventSeen(msg.eventId)) return;
  const set = scopeListeners.get(msg.scope);
  if (!set || set.size === 0) return;
  set.forEach((cb) => {
    try {
      cb(msg);
    } catch {
      // ignore subscriber errors
    }
  });
}

function ensureInitialized(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      broadcastChannel = new BroadcastChannel(CHANNEL_NAME);
      broadcastChannel.addEventListener('message', (event: MessageEvent<CacheSyncMessage>) => {
        dispatchIncoming(event.data);
      });
    } catch {
      broadcastChannel = null;
    }
  }

  window.addEventListener('storage', (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    try {
      dispatchIncoming(JSON.parse(event.newValue) as CacheSyncMessage);
    } catch {
      // ignore malformed payloads
    }
  });
}

export function broadcastCacheChange(scope: CacheSyncScope): void {
  if (typeof window === 'undefined') return;
  ensureInitialized();
  const eventId = `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  const msg: CacheSyncMessage = {
    eventId,
    scope,
    senderId: TAB_ID,
    ts: Date.now(),
  };

  if (broadcastChannel) {
    try {
      broadcastChannel.postMessage(msg);
    } catch {
      // fall through to storage signal
    }
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(msg));
  } catch {
    // ignore storage quota errors
  }
}

export function subscribeCacheChange(
  scope: CacheSyncScope,
  onRemoteChange: () => void
): () => void {
  ensureInitialized();
  let set = scopeListeners.get(scope);
  if (!set) {
    set = new Set();
    scopeListeners.set(scope, set);
  }
  const wrapped: Listener = () => onRemoteChange();
  set.add(wrapped);

  return () => {
    const current = scopeListeners.get(scope);
    if (!current) return;
    current.delete(wrapped);
    if (current.size === 0) {
      scopeListeners.delete(scope);
    }
  };
}
