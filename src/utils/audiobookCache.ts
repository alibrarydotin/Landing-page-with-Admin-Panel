export type AudiobookLanguageCode = 'hi' | 'en';
export type AudiobookNarratorStyle = 'storyteller' | 'calm';

export interface CachedStudioAudioRecord {
  key: string;
  bookId: string;
  pageNumber: number;
  language: AudiobookLanguageCode;
  style: AudiobookNarratorStyle;
  speedAtSave: number;
  voice: string;
  mimeType: string;
  blob: Blob;
  sizeBytes: number;
  scriptParagraphs?: string[][];
  updatedAt: number;
}

const DB_NAME = 'oms_audiobook_studio_db';
const DB_VERSION = 1;
const STORE_NAME = 'studio_clips';
const MAX_CACHED_CLIPS = 45;
const MAX_TOTAL_BYTES = 80 * 1024 * 1024; // 80 MB LRU budget

const memoryFallbackCache = new Map<string, CachedStudioAudioRecord>();
let dbPromise: Promise<IDBDatabase | null> | null = null;

export function makeStudioAudioCacheKey(
  bookId: string,
  pageNumber: number,
  language: AudiobookLanguageCode,
  style: AudiobookNarratorStyle
): string {
  return `${bookId}::p${pageNumber}::${language}::${style}`;
}

function openStudioAudioDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' });
          store.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
      req.onblocked = () => {
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

function trimMemoryCache(): void {
  let totalBytes = 0;
  for (const rec of memoryFallbackCache.values()) totalBytes += rec.sizeBytes || 0;
  while (memoryFallbackCache.size > 12 || totalBytes > 24 * 1024 * 1024) {
    const oldestKey = memoryFallbackCache.keys().next().value;
    if (!oldestKey) break;
    const removed = memoryFallbackCache.get(oldestKey);
    totalBytes -= removed?.sizeBytes || 0;
    memoryFallbackCache.delete(oldestKey);
  }
}

export async function readCachedStudioAudio(
  bookId: string,
  pageNumber: number,
  language: AudiobookLanguageCode,
  style: AudiobookNarratorStyle
): Promise<CachedStudioAudioRecord | null> {
  const key = makeStudioAudioCacheKey(bookId, pageNumber, language, style);

  const memHit = memoryFallbackCache.get(key);
  if (memHit) {
    memoryFallbackCache.delete(key);
    memoryFallbackCache.set(key, { ...memHit, updatedAt: Date.now() });
    return memHit;
  }

  const db = await openStudioAudioDb();
  if (!db) return null;

  return new Promise<CachedStudioAudioRecord | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(key);
      getReq.onsuccess = () => {
        const record = getReq.result as CachedStudioAudioRecord | undefined;
        if (!record || !(record.blob instanceof Blob) || record.blob.size === 0) {
          resolve(null);
          return;
        }
        // Keep hot clip in memory for zero-latency repeat
        memoryFallbackCache.set(key, record);
        trimMemoryCache();
        resolve(record);
      };
      getReq.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function pruneIndexedDbIfNeeded(db: IDBDatabase): Promise<void> {
  return new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const allReq = store.getAll();
      allReq.onsuccess = () => {
        const rows = (allReq.result as CachedStudioAudioRecord[]) || [];
        rows.sort((a, b) => (a.updatedAt || 0) - (b.updatedAt || 0));
        let totalBytes = rows.reduce((sum, r) => sum + (r.sizeBytes || r.blob?.size || 0), 0);
        let remaining = rows.length;
        for (const row of rows) {
          if (remaining <= MAX_CACHED_CLIPS && totalBytes <= MAX_TOTAL_BYTES) break;
          store.delete(row.key);
          totalBytes -= row.sizeBytes || row.blob?.size || 0;
          remaining -= 1;
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function saveCachedStudioAudio(params: {
  bookId: string;
  pageNumber: number;
  language: AudiobookLanguageCode;
  style: AudiobookNarratorStyle;
  speedAtSave: number;
  voice: string;
  mimeType: string;
  blob: Blob;
  scriptParagraphs?: string[][];
}): Promise<CachedStudioAudioRecord> {
  const key = makeStudioAudioCacheKey(
    params.bookId,
    params.pageNumber,
    params.language,
    params.style
  );
  const record: CachedStudioAudioRecord = {
    key,
    bookId: params.bookId,
    pageNumber: params.pageNumber,
    language: params.language,
    style: params.style,
    speedAtSave: params.speedAtSave,
    voice: params.voice,
    mimeType: params.mimeType || params.blob.type || 'audio/wav',
    blob: params.blob,
    sizeBytes: params.blob.size,
    scriptParagraphs: params.scriptParagraphs,
    updatedAt: Date.now(),
  };

  memoryFallbackCache.set(key, record);
  trimMemoryCache();

  const db = await openStudioAudioDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
    void pruneIndexedDbIfNeeded(db);
  }

  return record;
}

export function base64ToAudioBlob(base64: string, mimeType = 'audio/wav'): Blob {
  const clean = base64.includes(',') ? base64.split(',').pop() || '' : base64;
  const binary = window.atob(clean);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}
