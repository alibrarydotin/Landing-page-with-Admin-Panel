import { doc, serverTimestamp } from 'firebase/firestore';
import { getDoc, setDoc } from './trackedFirestore';
import { db, isQuotaExceededError } from '../firebase';

export type WorkspaceModuleKey =
  | 'outlets'
  | 'menu'
  | 'orders'
  | 'inventory'
  | 'customers'
  | 'marketing'
  | 'catering'
  | 'reviews'
  | 'staffRoles'
  | 'seoSocial'
  | 'settings';

export const ALL_WORKSPACE_MODULE_KEYS: WorkspaceModuleKey[] = [
  'outlets',
  'menu',
  'orders',
  'inventory',
  'customers',
  'marketing',
  'catering',
  'reviews',
  'staffRoles',
  'seoSocial',
  'settings',
];

export const STAFF_WRITABLE_MODULE_KEYS: WorkspaceModuleKey[] = [
  'orders',
  'menu',
  'inventory',
  'customers',
  'catering',
  'reviews',
];

export const MEDIA_REF_PREFIX = 'oms-media://';
const INLINE_DATA_URL_THRESHOLD = 10_000;
const MAX_MEDIA_ASSET_CHARS = 320_000;
const LOCAL_MEDIA_CACHE_PREFIX = 'oms_media_cache_v1_';
const UPLOADED_IDS_STORAGE_KEY = 'oms_media_uploaded_ids_v1';
const MAX_PERSISTED_UPLOADED_IDS = 300;
const IDB_NAME = 'oms_media_assets_idb_v1';
const IDB_STORE = 'assets';

const mediaDataCache = new Map<string, string>();
const uploadedAssetIds = new Set<string>(loadPersistedUploadedAssetIds());
const inFlightMediaGets = new Map<string, Promise<string>>();
let mediaQuotaExhausted = false;
let idbPromise: Promise<IDBDatabase | null> | null = null;

function loadPersistedUploadedAssetIds(): string[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(UPLOADED_IDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string' && x.length > 0).slice(-MAX_PERSISTED_UPLOADED_IDS)
      : [];
  } catch {
    return [];
  }
}

function markAssetUploadedPersisted(assetId: string): void {
  if (!assetId) return;
  uploadedAssetIds.add(assetId);
  try {
    if (typeof localStorage === 'undefined') return;
    const arr = Array.from(uploadedAssetIds).slice(-MAX_PERSISTED_UPLOADED_IDS);
    localStorage.setItem(UPLOADED_IDS_STORAGE_KEY, JSON.stringify(arr));
  } catch {
    // ignore storage errors
  }
}

function openMediaIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (idbPromise) return idbPromise;
  idbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const database = req.result;
        if (!database.objectStoreNames.contains(IDB_STORE)) {
          database.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return idbPromise;
}

async function readIdbMediaCache(assetId: string): Promise<string | null> {
  try {
    const database = await openMediaIdb();
    if (!database) return null;
    return await new Promise<string | null>((resolve) => {
      const tx = database.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(assetId);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function writeIdbMediaCache(assetId: string, dataUrl: string): Promise<void> {
  try {
    const database = await openMediaIdb();
    if (!database) return;
    await new Promise<void>((resolve) => {
      const tx = database.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(dataUrl, assetId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore IndexedDB quota/private-mode errors
  }
}

const MAX_LOCAL_MEDIA_CACHE_ENTRIES = 12;
const MAX_LOCAL_MEDIA_CACHE_ITEM_CHARS = 120_000;

export function pruneLocalMediaCache(keepNewest = 0): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(LOCAL_MEDIA_CACHE_PREFIX)) {
        keys.push(k);
      }
    }
    const removeCount = Math.max(0, keys.length - keepNewest);
    for (let i = 0; i < removeCount; i += 1) {
      localStorage.removeItem(keys[i]);
    }
  } catch {
    // Ignore storage access errors
  }
}

function readLocalMediaCache(assetId: string): string | null {
  try {
    return localStorage.getItem(`${LOCAL_MEDIA_CACHE_PREFIX}${assetId}`);
  } catch {
    return null;
  }
}

function writeLocalMediaCache(assetId: string, dataUrl: string): void {
  void writeIdbMediaCache(assetId, dataUrl);
  try {
    if (dataUrl.length <= MAX_LOCAL_MEDIA_CACHE_ITEM_CHARS) {
      pruneLocalMediaCache(MAX_LOCAL_MEDIA_CACHE_ENTRIES - 1);
      localStorage.setItem(`${LOCAL_MEDIA_CACHE_PREFIX}${assetId}`, dataUrl);
    }
  } catch {
    // Evict auxiliary cache silently if browser localStorage is tight (IndexedDB keeps full copy)
    pruneLocalMediaCache(0);
  }
}

async function compactOversizedImageDataUrl(dataUrl: string, maxChars: number): Promise<string> {
  if (dataUrl.length <= maxChars || !dataUrl.startsWith('data:image/')) {
    return dataUrl;
  }
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = dataUrl;
    });

    let width = img.naturalWidth || 960;
    let height = img.naturalHeight || 640;
    const maxDim = 960;
    if (width > maxDim || height > maxDim) {
      const scale = Math.min(maxDim / width, maxDim / height);
      width = Math.max(1, Math.round(width * scale));
      height = Math.max(1, Math.round(height * scale));
    }

    for (const quality of [0.76, 0.66, 0.56]) {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) break;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      const next = canvas.toDataURL('image/jpeg', quality);
      if (next.length <= maxChars) return next;
      width = Math.max(320, Math.round(width * 0.8));
      height = Math.max(180, Math.round(height * 0.8));
    }
  } catch {
    // Fall through if canvas unavailable
  }
  return dataUrl;
}

/**
 * Recursively strips undefined values (Firestore rejects undefined) and removes
 * transient blob: URLs while preserving all uploaded data:image/* assets.
 */
export function sanitizeForFirestore<T>(value: T): T {
  if (value === null || value === undefined) {
    return null as unknown as T;
  }
  if (typeof value === 'string') {
    if (value.startsWith('blob:')) return '' as unknown as T;
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue;
      out[k] = sanitizeForFirestore(v);
    }
    return out as T;
  }
  return value;
}

/**
 * Offloads any large data:image/* URLs into dedicated /mediaAssets/{assetId} documents
 * so workspaceModules documents never exceed Firestore's 1 MB limit and uploaded images
 * never get stripped or blanked out on re-login.
 */
export async function offloadMediaAssetsForCloud<T>(value: T, uid: string): Promise<T> {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value === 'string') {
    if (!value.startsWith('data:image/') || value.length <= INLINE_DATA_URL_THRESHOLD) {
      return value;
    }

    const compactUrl = await compactOversizedImageDataUrl(value, MAX_MEDIA_ASSET_CHARS);
    if (compactUrl.length > MAX_MEDIA_ASSET_CHARS) {
      // Cannot fit in a single Firestore document; omit rather than crashing the whole module write
      return '' as unknown as T;
    }

    const hash = await sha256Hex(compactUrl);
    const assetId = `img_${hash.slice(0, 28)}`;
    const mimeMatch = compactUrl.match(/^data:([^;]+);/);
    const mimeType = (mimeMatch?.[1] || 'image/jpeg').slice(0, 60);

    mediaDataCache.set(assetId, compactUrl);
    writeLocalMediaCache(assetId, compactUrl);

    if (!uploadedAssetIds.has(assetId) && !mediaQuotaExhausted) {
      const assetRef = doc(db, 'mediaAssets', assetId);
      let existsRemote = false;
      try {
        const existingSnap = await getDoc(assetRef);
        existsRemote = existingSnap.exists();
      } catch (err) {
        if (isQuotaExceededError(err)) {
          mediaQuotaExhausted = true;
          throw err;
        }
        existsRemote = false;
      }

      if (!existsRemote) {
        try {
          await setDoc(assetRef, {
            assetId,
            dataUrl: compactUrl,
            mimeType,
            byteSize: compactUrl.length,
            updatedBy: uid,
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          if (isQuotaExceededError(err)) {
            mediaQuotaExhausted = true;
          }
          throw err;
        }
      }
      markAssetUploadedPersisted(assetId);
    }

    return `${MEDIA_REF_PREFIX}${assetId}` as unknown as T;
  }

  if (Array.isArray(value)) {
    const mapped = await Promise.all(value.map((item) => offloadMediaAssetsForCloud(item, uid)));
    return mapped as unknown as T;
  }

  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    const out: Record<string, unknown> = {};
    for (const [k, v] of entries) {
      out[k] = await offloadMediaAssetsForCloud(v, uid);
    }
    return out as T;
  }

  return value;
}

async function resolveMediaAssetRef(assetId: string): Promise<string> {
  const memCached = mediaDataCache.get(assetId);
  if (memCached) return memCached;

  const localCached = readLocalMediaCache(assetId);
  if (localCached) {
    mediaDataCache.set(assetId, localCached);
    markAssetUploadedPersisted(assetId);
    void writeIdbMediaCache(assetId, localCached);
    return localCached;
  }

  const idbCached = await readIdbMediaCache(assetId);
  if (idbCached) {
    mediaDataCache.set(assetId, idbCached);
    markAssetUploadedPersisted(assetId);
    return idbCached;
  }

  if (mediaQuotaExhausted) {
    return '';
  }

  const inflight = inFlightMediaGets.get(assetId);
  if (inflight) return inflight;

  const promise = (async () => {
    try {
      const snap = await getDoc(doc(db, 'mediaAssets', assetId));
      if (snap.exists()) {
        const dataUrl = String(snap.data()?.dataUrl ?? '');
        if (dataUrl) {
          mediaDataCache.set(assetId, dataUrl);
          writeLocalMediaCache(assetId, dataUrl);
          markAssetUploadedPersisted(assetId);
          return dataUrl;
        }
      }
    } catch (err) {
      if (isQuotaExceededError(err)) {
        mediaQuotaExhausted = true;
      }
    } finally {
      inFlightMediaGets.delete(assetId);
    }
    return '';
  })();

  inFlightMediaGets.set(assetId, promise);
  return promise;
}

/**
 * Resolves any "oms-media://{assetId}" references inside a Firestore payload back into
 * full data:image/* URLs for immediate display in Admin & Storefront components.
 */
export async function hydrateMediaAssetsFromCloud<T>(value: T): Promise<T> {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value === 'string') {
    if (!value.startsWith(MEDIA_REF_PREFIX)) {
      return value;
    }
    const assetId = value.slice(MEDIA_REF_PREFIX.length).trim();
    if (!assetId) return '' as unknown as T;
    const resolved = await resolveMediaAssetRef(assetId);
    return resolved as unknown as T;
  }

  if (Array.isArray(value)) {
    const mapped = await Promise.all(value.map((item) => hydrateMediaAssetsFromCloud(item)));
    return mapped as unknown as T;
  }

  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    const resolvedEntries = await Promise.all(
      entries.map(async ([k, v]) => [k, await hydrateMediaAssetsFromCloud(v)] as const)
    );
    const out: Record<string, unknown> = {};
    for (const [k, v] of resolvedEntries) {
      out[k] = v;
    }
    return out as T;
  }

  return value;
}

export function fingerprintPayload(payload: unknown): string {
  try {
    return JSON.stringify(payload);
  } catch {
    return String(Date.now());
  }
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
