import { auth } from '../firebase';
import type { CloudMediaFileKind, CloudStorageProviderId } from '../types/oms';

export interface SmartCachedCloudAsset {
  url: string;
  provider: CloudStorageProviderId;
  providerFileId: string;
  resourceType?: 'image' | 'video' | 'raw';
  fileName: string;
  mimeType: string;
  fileKind: CloudMediaFileKind;
  sizeBytes: number;
  width?: number;
  height?: number;
  updatedAt: number;
}

const CACHE_STORAGE_KEY = 'oms_smart_cloud_dedupe_v1';
const IMAGE_VERSION_STORAGE_KEY = 'oms_image_cache_versions_v1';
const MAX_CACHE_ENTRIES = 500;
const MAX_VERSION_ENTRIES = 250;
const LOOKUP_TIMEOUT_MS = 3500;

let memoryCache: Record<string, SmartCachedCloudAsset> | null = null;
let imageVersionMemory: Record<string, number> | null = null;

function loadImageVersions(): Record<string, number> {
  if (imageVersionMemory) return imageVersionMemory;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(IMAGE_VERSION_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, number>;
        if (parsed && typeof parsed === 'object') {
          imageVersionMemory = parsed;
          return imageVersionMemory;
        }
      }
    }
  } catch {
    // Ignore storage read issues
  }
  imageVersionMemory = {};
  return imageVersionMemory;
}

export function stripImageCacheBustParam(rawUrl?: string | null): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('/') ||
    /X-Amz-Signature=/i.test(trimmed)
  ) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.searchParams.has('v')) {
      parsed.searchParams.delete('v');
    }
    return parsed.toString();
  } catch {
    return trimmed;
  }
}

export function bumpImageCacheVersion(rawUrl?: string | null, version?: number | string): void {
  const canonical = stripImageCacheBustParam(rawUrl);
  if (!canonical || !/^https?:\/\//i.test(canonical)) return;
  if (/X-Amz-Signature=/i.test(canonical)) return;
  const parsedVer =
    typeof version === 'number' && Number.isFinite(version)
      ? Math.floor(version)
      : typeof version === 'string' && version.trim()
        ? Date.parse(version) || Date.now()
        : Date.now();
  const map = loadImageVersions();
  map[canonical] = parsedVer;
  const keys = Object.keys(map);
  if (keys.length > MAX_VERSION_ENTRIES) {
    keys
      .sort((a, b) => (map[a] || 0) - (map[b] || 0))
      .slice(0, keys.length - MAX_VERSION_ENTRIES)
      .forEach((k) => {
        delete map[k];
      });
  }
  imageVersionMemory = map;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(IMAGE_VERSION_STORAGE_KEY, JSON.stringify(map));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function forgetImageCacheVersion(rawUrl?: string | null): void {
  const canonical = stripImageCacheBustParam(rawUrl);
  if (!canonical) return;
  const map = loadImageVersions();
  if (!(canonical in map)) return;
  delete map[canonical];
  imageVersionMemory = map;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(IMAGE_VERSION_STORAGE_KEY, JSON.stringify(map));
    }
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Generates a unique timestamped filename so explicit admin replacements
 * always create a brand-new cloud asset / public_id instead of colliding with
 * a common filename like banner.jpg or image.png.
 */
export function buildUniqueUploadFileName(fileName: string, mimeHint?: string): string {
  const info = buildNormalizedUploadKey(fileName, mimeHint);
  const baseStem = (info.normalizedStem || 'asset').slice(0, 48);
  const ext = info.ext ? `.${info.ext}` : '';
  const rand = Math.random().toString(36).slice(2, 6);
  return `${baseStem}-${Date.now()}-${rand}${ext}`;
}

/**
 * Appends a stable `?v=<timestamp>` cache-buster to HTTP(S) images ONLY when
 * that URL has been updated/replaced or when an explicit version hint is supplied.
 */
export function resolveVersionedImageUrl(
  rawUrl?: string | null,
  versionHint?: string | number
): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    !/^https?:\/\//i.test(trimmed) ||
    /X-Amz-Signature=/i.test(trimmed)
  ) {
    return trimmed;
  }
  const canonical = stripImageCacheBustParam(trimmed);
  const tracked = loadImageVersions()[canonical];
  const hintMs =
    typeof versionHint === 'number' && Number.isFinite(versionHint) && versionHint > 0
      ? Math.floor(versionHint)
      : typeof versionHint === 'string' && versionHint.trim()
        ? Date.parse(versionHint) || 0
        : 0;
  const ver = Math.max(tracked || 0, hintMs || 0);
  if (!ver) return trimmed;
  try {
    const parsed = new URL(canonical);
    parsed.searchParams.set('v', String(ver));
    return parsed.toString();
  } catch {
    return trimmed;
  }
}

function safeDecode(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function normalizeDedupeExtension(rawExt: string): string {
  const clean = rawExt.toLowerCase().replace(/^\.+/, '').trim();
  if (clean === 'jpeg') return 'jpg';
  if (clean === 'tif') return 'tiff';
  if (clean === 'htm') return 'html';
  return clean;
}

export function inferDedupeFileKind(ext: string, mimeHint?: string): CloudMediaFileKind {
  const mime = (mimeHint || '').toLowerCase().split(';')[0].trim();
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  const nExt = normalizeDedupeExtension(ext);
  if (['jpg', 'jpeg', 'png', 'webp', 'svg', 'gif', 'avif', 'ico'].includes(nExt)) return 'image';
  if (['mp4', 'webm', 'mov', 'm4v', 'mkv', 'avi'].includes(nExt)) return 'video';
  return 'document';
}

export function stripGeneratedSuffixClient(rawStem: string): string {
  let s = safeDecode(String(rawStem || '')).trim();
  s = s.replace(/-[a-z0-9]{6,10}-[a-f0-9]{8,12}$/i, '');
  s = s.replace(/-\d{12,14}-[a-z0-9]{4,6}$/i, '');
  s = s.replace(/-\d{8}-\d{6}$/, '');
  s = s.replace(/-\d{8}$/, '');
  const ikMatch = s.match(/^(.*)_([A-Za-z0-9]{8,12})$/);
  if (ikMatch && (/\d/.test(ikMatch[2]) || (/[a-z]/.test(ikMatch[2]) && /[A-Z]/.test(ikMatch[2])))) {
    s = ikMatch[1];
  }
  const cldMatch = s.match(/^(.*)_([a-z0-9]{6,8})$/i);
  if (cldMatch && /\d/.test(cldMatch[2])) {
    s = cldMatch[1];
  }
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildNormalizedUploadKey(fileName: string, mimeHint?: string): {
  key: string;
  strippedKey: string;
  ext: string;
  normalizedStem: string;
  fileKind: CloudMediaFileKind;
} {
  const decoded = safeDecode(String(fileName || '')).trim();
  const leaf = decoded.split(/[\\/]/).pop() || decoded;
  const dotIdx = leaf.lastIndexOf('.');
  const rawStem = dotIdx > 0 ? leaf.slice(0, dotIdx) : leaf;
  let ext = dotIdx > 0 ? normalizeDedupeExtension(leaf.slice(dotIdx + 1)) : '';

  if (!ext && mimeHint) {
    const m = mimeHint.toLowerCase();
    if (m.includes('jpeg') || m.includes('jpg')) ext = 'jpg';
    else if (m.includes('png')) ext = 'png';
    else if (m.includes('webp')) ext = 'webp';
    else if (m.includes('svg')) ext = 'svg';
    else if (m.includes('mp4')) ext = 'mp4';
    else if (m.includes('webm')) ext = 'webm';
    else if (m.includes('quicktime')) ext = 'mov';
    else if (m.includes('epub')) ext = 'epub';
    else if (m.includes('pdf')) ext = 'pdf';
    else if (m.includes('mpeg') || m.includes('mp3')) ext = 'mp3';
    else if (m.includes('wav')) ext = 'wav';
  }

  const normalizedStem = rawStem
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const strippedStem = stripGeneratedSuffixClient(rawStem);
  const fileKind = inferDedupeFileKind(ext, mimeHint);
  const key = ext ? `${normalizedStem}.${ext}` : normalizedStem;
  const strippedKey = ext && strippedStem ? `${strippedStem}.${ext}` : strippedStem;

  return { key, strippedKey, ext, normalizedStem, fileKind };
}

function loadCache(): Record<string, SmartCachedCloudAsset> {
  if (memoryCache) return memoryCache;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(CACHE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, SmartCachedCloudAsset>;
        if (parsed && typeof parsed === 'object') {
          memoryCache = parsed;
          return memoryCache;
        }
      }
    }
  } catch {
    // Ignore storage read issues in private browsing
  }
  memoryCache = {};
  return memoryCache;
}

function saveCache(map: Record<string, SmartCachedCloudAsset>): void {
  const keys = Object.keys(map);
  if (keys.length > MAX_CACHE_ENTRIES) {
    keys
      .sort((a, b) => (map[a]?.updatedAt || 0) - (map[b]?.updatedAt || 0))
      .slice(0, keys.length - MAX_CACHE_ENTRIES)
      .forEach((k) => {
        delete map[k];
      });
  }
  memoryCache = map;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(map));
    }
  } catch {
    // Ignore quota errors silently
  }
}

export function isValidHttpsCloudUrl(url: string): boolean {
  return typeof url === 'string' && url.startsWith('https://');
}

/**
 * Registers a verified cloud file in Tier 1 memory + localStorage index
 * under both its original name and suffix-stripped normalized name.
 */
export function registerCloudUploadInCache(entry: {
  fileName: string;
  cloudFileName?: string;
  url: string;
  provider: CloudStorageProviderId;
  providerFileId: string;
  resourceType?: 'image' | 'video' | 'raw';
  mimeType: string;
  fileKind: CloudMediaFileKind;
  sizeBytes: number;
  width?: number;
  height?: number;
}): void {
  if (!isValidHttpsCloudUrl(entry.url)) return;
  const cache = loadCache();
  const now = Date.now();
  const record: SmartCachedCloudAsset = {
    url: entry.url,
    provider: entry.provider,
    providerFileId: entry.providerFileId,
    resourceType: entry.resourceType,
    fileName: entry.fileName,
    mimeType: entry.mimeType,
    fileKind: entry.fileKind,
    sizeBytes: Math.max(1, entry.sizeBytes || 1),
    width: entry.width,
    height: entry.height,
    updatedAt: now,
  };

  const primaryInfo = buildNormalizedUploadKey(entry.fileName, entry.mimeType);
  if (primaryInfo.key) cache[primaryInfo.key] = record;
  if (primaryInfo.strippedKey && primaryInfo.strippedKey !== primaryInfo.key) {
    cache[primaryInfo.strippedKey] = record;
  }

  if (entry.cloudFileName && entry.cloudFileName !== entry.fileName) {
    const cloudInfo = buildNormalizedUploadKey(entry.cloudFileName, entry.mimeType);
    if (cloudInfo.key) cache[cloudInfo.key] = record;
    if (cloudInfo.strippedKey && cloudInfo.strippedKey !== cloudInfo.key) {
      cache[cloudInfo.strippedKey] = record;
    }
  }

  saveCache(cache);
}

/**
 * Warms Tier 1 cache silently from already-fetched ImageKit/Cloudinary file lists
 * without making any additional network or Firestore requests.
 */
export function seedCloudDedupeCacheFromEntries(
  provider: CloudStorageProviderId,
  files: Array<{
    fileName: string;
    publicUrl: string;
    providerFileId: string;
    resourceType?: 'image' | 'video' | 'raw';
    mimeType: string;
    fileKind: CloudMediaFileKind;
    sizeBytes: number;
    width?: number;
    height?: number;
  }>
): void {
  if (!Array.isArray(files) || files.length === 0) return;
  const cache = loadCache();
  const now = Date.now();
  let changed = false;

  for (const f of files) {
    if (!isValidHttpsCloudUrl(f.publicUrl)) continue;
    const info = buildNormalizedUploadKey(f.fileName, f.mimeType);
    const entry: SmartCachedCloudAsset = {
      url: f.publicUrl,
      provider,
      providerFileId: f.providerFileId,
      resourceType: f.resourceType,
      fileName: f.fileName,
      mimeType: f.mimeType,
      fileKind: f.fileKind,
      sizeBytes: Math.max(1, f.sizeBytes || 1),
      width: f.width,
      height: f.height,
      updatedAt: now,
    };
    if (info.key) {
      cache[info.key] = entry;
      changed = true;
    }
    if (info.strippedKey && info.strippedKey !== info.key) {
      cache[info.strippedKey] = entry;
      changed = true;
    }
  }

  if (changed) saveCache(cache);
}

/**
 * Removes an asset from Tier 1 cache when deleted from the Media Library.
 */
export function removeCloudAssetFromCache(publicUrl: string, fileName?: string): void {
  const cache = loadCache();
  let changed = false;
  for (const [k, v] of Object.entries(cache)) {
    if (v.url === publicUrl) {
      delete cache[k];
      changed = true;
    }
  }
  if (fileName) {
    const info = buildNormalizedUploadKey(fileName);
    if (cache[info.key]) {
      delete cache[info.key];
      changed = true;
    }
    if (cache[info.strippedKey]) {
      delete cache[info.strippedKey];
      changed = true;
    }
  }
  if (changed) saveCache(cache);
}

/**
 * Tier 1 Lookup (<5ms, zero network, zero Firestore reads).
 */
export function lookupCloudAssetInLocalCache(
  fileName: string,
  mimeType?: string
): SmartCachedCloudAsset | null {
  const info = buildNormalizedUploadKey(fileName, mimeType);
  if (!info.key) return null;
  const cache = loadCache();
  const hit = cache[info.key] ?? (info.strippedKey ? cache[info.strippedKey] : undefined);
  if (!hit || !isValidHttpsCloudUrl(hit.url)) return null;

  // Extension guard against false cross-type reuse
  const hitInfo = buildNormalizedUploadKey(hit.fileName, hit.mimeType);
  if (info.ext && hitInfo.ext && info.ext !== hitInfo.ext) {
    return null;
  }
  return hit;
}

/**
 * Brief natural pause so a matched asset feels like a fast, ordinary upload.
 */
export async function ensureSmoothUploadTiming(startMs: number, minMs = 300): Promise<void> {
  const elapsed = Date.now() - startMs;
  if (elapsed < minMs) {
    await new Promise((resolve) => setTimeout(resolve, minMs - elapsed));
  }
}

/**
 * Two-Tier Zero-Firestore-Quota Lookup:
 * 1) Instant local memory + localStorage cache (<5ms)
 * 2) Direct active cloud global search across ALL folders (/api/media/lookup-existing)
 * Never throws; returns null on miss, timeout, or error.
 */
export async function findExistingCloudAsset(
  fileOrMeta: File | { name: string; type?: string },
  options?: {
    preferredProvider?: CloudStorageProviderId;
    timeoutMs?: number;
  }
): Promise<SmartCachedCloudAsset | null> {
  const fileName = fileOrMeta.name || '';
  const mimeType = fileOrMeta.type || '';
  if (!fileName.trim()) return null;

  // Tier 1: Local memory + localStorage cache (<5ms)
  const localHit = lookupCloudAssetInLocalCache(fileName, mimeType);
  if (localHit) {
    return localHit;
  }

  // Tier 2: Global active cloud search across ALL folders (zero Firestore reads)
  const controller = new AbortController();
  const timer = window.setTimeout(
    () => controller.abort(),
    options?.timeoutMs ?? LOOKUP_TIMEOUT_MS
  );
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    const user = auth.currentUser;
    if (user) {
      const token = await user.getIdToken().catch(() => '');
      if (token) headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch('/api/media/lookup-existing', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        fileName,
        mimeType,
        preferredProvider:
          options?.preferredProvider === 'imagekit' || options?.preferredProvider === 'cloudinary'
            ? options.preferredProvider
            : undefined,
      }),
      signal: controller.signal,
    });
    if (!res.ok) return null;

    const json = (await res.json().catch(() => null)) as {
      ok?: boolean;
      found?: boolean;
      asset?: {
        provider: CloudStorageProviderId;
        publicUrl: string;
        providerFileId: string;
        resourceType?: 'image' | 'video' | 'raw';
        fileName: string;
        mimeType: string;
        fileKind: CloudMediaFileKind;
        sizeBytes: number;
        width?: number;
        height?: number;
      };
    } | null;

    if (!json?.ok || !json.found || !json.asset || !isValidHttpsCloudUrl(json.asset.publicUrl)) {
      return null;
    }

    const found = json.asset;
    registerCloudUploadInCache({
      fileName,
      cloudFileName: found.fileName,
      url: found.publicUrl,
      provider: found.provider,
      providerFileId: found.providerFileId,
      resourceType: found.resourceType,
      mimeType: found.mimeType,
      fileKind: found.fileKind,
      sizeBytes: found.sizeBytes,
      width: found.width,
      height: found.height,
    });

    return {
      url: found.publicUrl,
      provider: found.provider,
      providerFileId: found.providerFileId,
      resourceType: found.resourceType,
      fileName: found.fileName,
      mimeType: found.mimeType,
      fileKind: found.fileKind,
      sizeBytes: found.sizeBytes,
      width: found.width,
      height: found.height,
      updatedAt: Date.now(),
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}
