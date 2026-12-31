import { deleteObject, getDownloadURL, getStorage, ref, uploadBytes } from 'firebase/storage';
import { app, FIREBASE_STORAGE_BUCKET } from '../firebase';
import type { GoogleBucketConfig } from '../types/oms';
import {
  inferDedupeFileKind,
  lookupCloudAssetInLocalCache,
  registerCloudUploadInCache,
} from './smartCloudDedupe';

const GOOGLE_BUCKET_RUNTIME_KEY = 'oms_google_bucket_config_v1';
const DEFAULT_BUCKET_FOLDER = 'one-more-scoop';

export interface GoogleBucketUploadResult {
  downloadUrl: string;
  objectPath: string;
  bytes: number;
  contentType: string;
}

export function dispatchGoogleBucketWarning(message: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('oms:google-bucket-warning', {
      detail: { message },
    })
  );
}

export function normalizeBucketName(raw?: string | null): string {
  const cleaned = (raw ?? '').trim().replace(/^gs:\/\//i, '').replace(/\/+$/, '');
  return cleaned;
}

function getEnvGoogleBucketDefaults(): GoogleBucketConfig {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  const bucketName = normalizeBucketName(FIREBASE_STORAGE_BUCKET);
  const folder =
    (env.VITE_GOOGLE_BUCKET_FOLDER ?? DEFAULT_BUCKET_FOLDER).trim().replace(/^\/+|\/+$/g, '') ||
    DEFAULT_BUCKET_FOLDER;
  const envEnabled = String(env.VITE_GOOGLE_STORAGE_ENABLED ?? '').toLowerCase() === 'true';

  return {
    enabled: envEnabled && Boolean(bucketName),
    bucketName,
    folder,
  };
}

export function sanitizeGoogleBucketConfig(
  raw?: Partial<GoogleBucketConfig> | null
): GoogleBucketConfig {
  const envDefaults = getEnvGoogleBucketDefaults();
  const bucketName = normalizeBucketName(raw?.bucketName) || envDefaults.bucketName;
  const folder =
    (raw?.folder ?? envDefaults.folder ?? DEFAULT_BUCKET_FOLDER)
      .trim()
      .replace(/^\/+|\/+$/g, '') || DEFAULT_BUCKET_FOLDER;
  const enabled = Boolean(raw?.enabled ?? envDefaults.enabled) && Boolean(bucketName);

  return {
    enabled,
    bucketName,
    folder,
  };
}

export function setRuntimeGoogleBucketConfig(config?: Partial<GoogleBucketConfig> | null): void {
  const normalized = sanitizeGoogleBucketConfig(config);
  try {
    localStorage.setItem(GOOGLE_BUCKET_RUNTIME_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage access errors in private browsing
  }
}

export function getResolvedGoogleBucketConfig(): GoogleBucketConfig {
  try {
    const raw = localStorage.getItem(GOOGLE_BUCKET_RUNTIME_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GoogleBucketConfig>;
      return sanitizeGoogleBucketConfig(parsed);
    }
  } catch {
    // Fall back to defaults
  }
  return getEnvGoogleBucketDefaults();
}

export function isGoogleBucketActive(override?: Partial<GoogleBucketConfig> | null): boolean {
  const cfg = override ? sanitizeGoogleBucketConfig(override) : getResolvedGoogleBucketConfig();
  return Boolean(cfg.enabled && cfg.bucketName);
}

export function isGoogleBucketUrl(url?: string | null): boolean {
  return Boolean(
    url &&
      (/https?:\/\/firebasestorage\.googleapis\.com\//i.test(url) ||
        /https?:\/\/storage\.googleapis\.com\//i.test(url))
  );
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64 = ''] = dataUrl.split(',');
  const mimeMatch = header.match(/data:([^;]+)/i);
  const mime = mimeMatch?.[1] || 'image/jpeg';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function inferExtensionFromMime(mime: string, fileName?: string): string {
  if (fileName && /\.[a-z0-9]{2,5}$/i.test(fileName)) {
    return fileName.match(/(\.[a-z0-9]{2,5})$/i)?.[1]?.toLowerCase() ?? '.bin';
  }
  const lower = mime.toLowerCase();
  if (lower.includes('webp')) return '.webp';
  if (lower.includes('png')) return '.png';
  if (lower.includes('jpeg') || lower.includes('jpg')) return '.jpg';
  if (lower.includes('mp4')) return '.mp4';
  if (lower.includes('webm')) return '.webm';
  if (lower.includes('quicktime')) return '.mov';
  return '.bin';
}

function sanitizeSafeFileStem(fileName?: string): string {
  const stem = (fileName ?? 'media')
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return stem || 'asset';
}

function formatGoogleBucketError(err: unknown, bucketName: string): string {
  const code = (err as { code?: string })?.code ?? '';
  const msg = err instanceof Error ? err.message : String(err);
  if (code === 'storage/unauthorized' || /permission|unauthorized/i.test(msg)) {
    return `Storage permission denied on "${bucketName}". Sign in with an Admin account and deploy storage.rules in Firebase Console → Storage → Rules.`;
  }
  if (code === 'storage/bucket-not-found' || code === 'storage/project-not-found') {
    return `Bucket "${bucketName}" not found or Firebase Storage is not initialized yet. Switch to Blaze Plan and click Storage → Get Started in Firebase Console.`;
  }
  if (code === 'storage/retry-limit-exceeded') {
    return 'Google Bucket upload timed out. Please check internet connectivity and try again.';
  }
  return msg || 'Google Bucket upload failed.';
}

export async function uploadMediaToGoogleBucket(
  input: string | File | Blob,
  options: {
    subfolder?: string;
    fileName?: string;
    configOverride?: Partial<GoogleBucketConfig> | null;
  }
): Promise<GoogleBucketUploadResult> {
  const cfg = options.configOverride
    ? sanitizeGoogleBucketConfig(options.configOverride)
    : getResolvedGoogleBucketConfig();

  if (!cfg.bucketName) {
    throw new Error('Google / Firebase Storage Bucket name is required.');
  }

  if (options.fileName && options.subfolder !== 'connection-test') {
    const cachedHit = lookupCloudAssetInLocalCache(options.fileName);
    if (cachedHit) {
      return {
        downloadUrl: cachedHit.url,
        objectPath: cachedHit.providerFileId,
        bytes: cachedHit.sizeBytes,
        contentType: cachedHit.mimeType,
      };
    }
  }

  const filePayload: Blob =
    typeof input === 'string'
      ? input.startsWith('data:')
        ? dataUrlToBlob(input)
        : await fetch(input).then((r) => {
            if (!r.ok) throw new Error('Could not read source media.');
            return r.blob();
          })
      : input;

  const contentType =
    filePayload.type ||
    (options.fileName && /\.png$/i.test(options.fileName)
      ? 'image/png'
      : 'application/octet-stream');
  const ext = inferExtensionFromMime(contentType, options.fileName);
  const stem = sanitizeSafeFileStem(options.fileName);
  const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const cleanSubfolder = (options.subfolder ?? '')
    .trim()
    .replace(/^\/+|\/+$/g, '');
  const rootFolder = cfg.folder || DEFAULT_BUCKET_FOLDER;
  const objectPath = cleanSubfolder
    ? `${rootFolder}/${cleanSubfolder}/${stem}-${uniqueSuffix}${ext}`
    : `${rootFolder}/${stem}-${uniqueSuffix}${ext}`;

  const bucketStorage = getStorage(app, `gs://${cfg.bucketName}`);
  const objectRef = ref(bucketStorage, objectPath);

  try {
    const snap = await uploadBytes(objectRef, filePayload, {
      contentType,
      cacheControl: 'public, max-age=31536000',
    });
    const downloadUrl = await getDownloadURL(snap.ref);
    const finalBytes = snap.metadata.size ?? filePayload.size;
    const finalContentType = snap.metadata.contentType ?? contentType;
    if (options.fileName && options.subfolder !== 'connection-test') {
      const kind = inferDedupeFileKind(ext, finalContentType);
      registerCloudUploadInCache({
        fileName: options.fileName,
        url: downloadUrl,
        provider: 'google-bucket',
        providerFileId: objectPath,
        resourceType: kind === 'video' ? 'video' : kind === 'document' ? 'raw' : 'image',
        mimeType: finalContentType,
        fileKind: kind,
        sizeBytes: finalBytes,
      });
    }
    return {
      downloadUrl,
      objectPath,
      bytes: finalBytes,
      contentType: finalContentType,
    };
  } catch (err) {
    throw new Error(formatGoogleBucketError(err, cfg.bucketName));
  }
}

export async function testGoogleBucketConnection(
  config: Partial<GoogleBucketConfig>
): Promise<{ ok: true; bucketName: string; downloadUrl: string } | { ok: false; error: string }> {
  const cfg = sanitizeGoogleBucketConfig({ ...config, enabled: true });
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 4;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#5B1A33';
      ctx.fillRect(0, 0, 4, 4);
    }
    const testPng = canvas.toDataURL('image/png');
    const uploaded = await uploadMediaToGoogleBucket(testPng, {
      subfolder: 'connection-test',
      fileName: `oms-bucket-test-${Date.now()}.png`,
      configOverride: cfg,
    });

    // Clean up test object silently so bucket stays neat
    try {
      const bucketStorage = getStorage(app, `gs://${cfg.bucketName}`);
      await deleteObject(ref(bucketStorage, uploaded.objectPath));
    } catch {
      // Ignore cleanup permission issues if delete rule is admin-restricted
    }

    return {
      ok: true,
      bucketName: cfg.bucketName,
      downloadUrl: uploaded.downloadUrl,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not connect to Google Storage Bucket.',
    };
  }
}

const SKIP_MIGRATION_KEYS = new Set(['trustCredentials', 'pdfDataUrl']);

export function countInlineMediaDataUrls(value: unknown, keyName?: string): number {
  if (keyName && SKIP_MIGRATION_KEYS.has(keyName)) return 0;
  if (typeof value === 'string') {
    return value.startsWith('data:image/') || value.startsWith('data:video/') ? 1 : 0;
  }
  if (Array.isArray(value)) {
    return value.reduce((sum, item) => sum + countInlineMediaDataUrls(item), 0);
  }
  if (value && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>).reduce(
      (sum, [k, v]) => sum + countInlineMediaDataUrls(v, k),
      0
    );
  }
  return 0;
}

export async function migrateObjectMediaToGoogleBucket<T>(
  rootValue: T,
  configOverride?: Partial<GoogleBucketConfig> | null
): Promise<{
  migrated: T;
  uploadedCount: number;
  failedCount: number;
  lastError?: string;
}> {
  const dedupeCache = new Map<string, string>();
  let uploadedCount = 0;
  let failedCount = 0;
  let lastError: string | undefined;

  async function walk(val: unknown, keyName?: string): Promise<unknown> {
    if (keyName && SKIP_MIGRATION_KEYS.has(keyName)) return val;

    if (typeof val === 'string') {
      const isImg = val.startsWith('data:image/');
      const isVid = val.startsWith('data:video/');
      if (!isImg && !isVid) return val;

      const existingUrl = dedupeCache.get(val);
      if (existingUrl) return existingUrl;

      try {
        const res = await uploadMediaToGoogleBucket(val, {
          subfolder: isVid ? 'event-videos' : 'migrated',
          configOverride,
        });
        dedupeCache.set(val, res.downloadUrl);
        uploadedCount += 1;
        return res.downloadUrl;
      } catch (err) {
        failedCount += 1;
        lastError = err instanceof Error ? err.message : 'Google Bucket migration failed';
        return val;
      }
    }

    if (Array.isArray(val)) {
      const nextArr: unknown[] = [];
      for (const item of val) {
        nextArr.push(await walk(item));
      }
      return nextArr;
    }

    if (val && typeof val === 'object') {
      const nextObj: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        nextObj[k] = await walk(v, k);
      }
      return nextObj;
    }

    return val;
  }

  const migrated = (await walk(rootValue)) as T;
  return {
    migrated,
    uploadedCount,
    failedCount,
    lastError,
  };
}
