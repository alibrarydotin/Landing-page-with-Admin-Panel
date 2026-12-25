import { useEffect, useState } from 'react';
import { doc, serverTimestamp } from 'firebase/firestore';
import { deleteDoc, setDoc } from '../utils/trackedFirestore';
import { auth, db, logFirestoreError, OperationType } from '../firebase';
import {
  MasterCataloguePageDoc,
  RecycleBinEntryDoc,
  RetiredPageNotice,
} from '../types/oms';

export const SUNSET_DURATION_MS = 48 * 60 * 60 * 1000; // 48 hours
const LS_BIN_KEY = 'oms_recycle_bin_v1';
const LS_VISITED_PAGES_KEY = 'oms_visited_custom_pages_v1';

const binListeners = new Set<(entries: RecycleBinEntryDoc[]) => void>();
let storageListenerAttached = false;

export function readRecycleBin(): RecycleBinEntryDoc[] {
  try {
    const raw = window.localStorage.getItem(LS_BIN_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as RecycleBinEntryDoc[]).sort(
      (a, b) => new Date(b.deletedAtIso).getTime() - new Date(a.deletedAtIso).getTime()
    );
  } catch {
    return [];
  }
}

function writeRecycleBin(entries: RecycleBinEntryDoc[]): void {
  try {
    window.localStorage.setItem(LS_BIN_KEY, JSON.stringify(entries));
  } catch {
    // ignore storage quota errors
  }
}

function emitRecycleBin(entries: RecycleBinEntryDoc[]): void {
  const sorted = [...entries].sort(
    (a, b) => new Date(b.deletedAtIso).getTime() - new Date(a.deletedAtIso).getTime()
  );
  writeRecycleBin(sorted);
  binListeners.forEach((cb) => cb(sorted));
}

function ensureStorageListener(): void {
  if (storageListenerAttached || typeof window === 'undefined') return;
  storageListenerAttached = true;
  window.addEventListener('storage', (e) => {
    if (e.key === LS_BIN_KEY) {
      const next = readRecycleBin();
      binListeners.forEach((cb) => cb(next));
    }
  });
}

export function subscribeRecycleBin(
  onData: (entries: RecycleBinEntryDoc[]) => void
): () => void {
  ensureStorageListener();
  binListeners.add(onData);
  onData(readRecycleBin());
  return () => {
    binListeners.delete(onData);
  };
}

export function computeSunsetExpiryIso(deletedAtIso: string): string {
  const base = new Date(deletedAtIso).getTime();
  const safeBase = Number.isFinite(base) ? base : Date.now();
  return new Date(safeBase + SUNSET_DURATION_MS).toISOString();
}

function sanitizeUndefined(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeUndefined(item));
  }
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const clean: Record<string, unknown> = {};
    Object.entries(value as Record<string, unknown>).forEach(([k, v]) => {
      if (v !== undefined) {
        clean[k] = sanitizeUndefined(v);
      }
    });
    return clean;
  }
  return value;
}

export async function moveToRecycleBin(
  input: Omit<RecycleBinEntryDoc, 'id' | 'deletedAtIso'> & {
    id?: string;
    deletedAtIso?: string;
  }
): Promise<RecycleBinEntryDoc> {
  const deletedAtIso = input.deletedAtIso || new Date().toISOString();
  const isLivePage = input.entityType === 'page' && input.wasPublished === true;
  const expiresAtIso = input.expiresAtIso || (isLivePage ? computeSunsetExpiryIso(deletedAtIso) : undefined);
  const currentUid = auth.currentUser?.uid || '';

  const entry = sanitizeUndefined({
    ...input,
    id: input.id || `bin_${input.entityType}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    deletedAtIso,
    deletedByUid: currentUid || input.deletedByUid || 'local_admin',
    ...(expiresAtIso ? { expiresAtIso } : {}),
  }) as RecycleBinEntryDoc;

  const current = readRecycleBin();
  // Replace if same entityType + entityId already deleted (prevents duplicate rows on rapid re-delete)
  const filtered = current.filter(
    (item) => !(item.entityType === entry.entityType && item.entityId === entry.entityId)
  );
  emitRecycleBin([entry, ...filtered]);

  if (!currentUid) return entry;

  // Best-effort Firestore cloud backup (gracefully falls back to local + settings mirror if rules aren't deployed)
  try {
    await setDoc(doc(db, 'recycleBin', entry.id), {
      ...entry,
      deletedByUid: currentUid,
      deletedAt: serverTimestamp(),
    });
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `recycleBin/${entry.id}`);
  }

  return entry;
}

export async function removeRecycleBinEntry(entryId: string): Promise<RecycleBinEntryDoc | null> {
  const current = readRecycleBin();
  const target = current.find((e) => e.id === entryId) || null;
  emitRecycleBin(current.filter((e) => e.id !== entryId));

  if (!auth.currentUser) return target;

  try {
    await deleteDoc(doc(db, 'recycleBin', entryId));
  } catch (err) {
    logFirestoreError(err, OperationType.DELETE, `recycleBin/${entryId}`);
  }

  return target;
}

export async function emptyAllRecycleBinEntries(): Promise<void> {
  const current = readRecycleBin();
  emitRecycleBin([]);

  if (!auth.currentUser) return;

  for (const item of current) {
    try {
      await deleteDoc(doc(db, 'recycleBin', item.id));
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, `recycleBin/${item.id}`);
    }
  }
}

export function buildRetiredPageNoticesFromBin(
  entries: RecycleBinEntryDoc[],
  nowMs: number = Date.now()
): RetiredPageNotice[] {
  const notices: RetiredPageNotice[] = [];
  for (const entry of entries) {
    if (entry.entityType !== 'page' || !entry.wasPublished || !entry.expiresAtIso) continue;
    const expiresMs = new Date(entry.expiresAtIso).getTime();
    if (!Number.isFinite(expiresMs) || expiresMs <= nowMs) continue;

    const payloadPage = (entry.payload?.page || null) as Partial<MasterCataloguePageDoc> | null;
    if (!payloadPage?.slug) continue;

    notices.push({
      pageId: entry.entityId,
      slug: payloadPage.slug,
      title: payloadPage.title || entry.title,
      buttonLabel: payloadPage.buttonLabel || payloadPage.title || entry.title,
      categoryLabel: payloadPage.categoryLabel || entry.categoryLabel || 'Service Page',
      pageCode: payloadPage.pageCode,
      icon: payloadPage.icon || entry.icon || 'auto_awesome',
      iconSizePx: payloadPage.iconSizePx,
      bannerImageUrl: payloadPage.bannerImageUrl || entry.thumbnailUrl,
      deletedAtIso: entry.deletedAtIso,
      expiresAtIso: entry.expiresAtIso,
      showInStorefrontNav: payloadPage.showInStorefrontNav !== false,
      showInCatalogueHub: payloadPage.showInCatalogueHub !== false,
    });
  }
  return notices;
}

export function mergeActiveRetiredPageNotices(
  settingsNotices: RetiredPageNotice[] | undefined,
  binEntries: RecycleBinEntryDoc[],
  nowMs: number = Date.now()
): RetiredPageNotice[] {
  const map = new Map<string, RetiredPageNotice>();
  (settingsNotices || []).forEach((n) => {
    const exp = new Date(n.expiresAtIso).getTime();
    if (Number.isFinite(exp) && exp > nowMs) {
      map.set(n.slug, n);
    }
  });
  buildRetiredPageNoticesFromBin(binEntries, nowMs).forEach((n) => {
    map.set(n.slug, n);
  });
  return Array.from(map.values()).sort(
    (a, b) => new Date(a.expiresAtIso).getTime() - new Date(b.expiresAtIso).getTime()
  );
}

export interface CountdownParts {
  expired: boolean;
  remainingMs: number;
  hours: number;
  minutes: number;
  seconds: number;
  label: string;
  compactLabel: string;
  /** 0..100 percent of 48h window remaining */
  remainingPct: number;
}

export function formatRemainingCountdown(
  expiresAtIso: string | undefined,
  nowMs: number = Date.now()
): CountdownParts {
  if (!expiresAtIso) {
    return {
      expired: true,
      remainingMs: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      label: 'Expired',
      compactLabel: '0m',
      remainingPct: 0,
    };
  }
  const expiresMs = new Date(expiresAtIso).getTime();
  const remainingMs = Math.max(0, expiresMs - nowMs);
  if (!Number.isFinite(expiresMs) || remainingMs <= 0) {
    return {
      expired: true,
      remainingMs: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      label: '00h 00m 00s',
      compactLabel: 'Removed',
      remainingPct: 0,
    };
  }

  const totalSec = Math.floor(remainingMs / 1000);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');

  return {
    expired: false,
    remainingMs,
    hours,
    minutes,
    seconds,
    label: `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`,
    compactLabel: hours > 0 ? `${hours}h ${pad(minutes)}m` : `${minutes}m ${pad(seconds)}s`,
    remainingPct: Math.min(100, Math.max(0, (remainingMs / SUNSET_DURATION_MS) * 100)),
  };
}

export function recordVisitedCustomPage(slug: string): void {
  if (!slug || typeof window === 'undefined') return;
  try {
    const existing = getVisitedCustomPages();
    const next = Array.from(new Set([slug, ...existing])).slice(0, 80);
    window.localStorage.setItem(LS_VISITED_PAGES_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function getVisitedCustomPages(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LS_VISITED_PAGES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((s): s is string => typeof s === 'string') : [];
  } catch {
    return [];
  }
}

/** Ticks every `intervalMs` only while `active` is true to keep UI lean when no timers are live. */
export function useNowTick(active: boolean, intervalMs = 1000): number {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!active) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [active, intervalMs]);

  return nowMs;
}
