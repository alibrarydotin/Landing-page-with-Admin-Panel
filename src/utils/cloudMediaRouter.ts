import { deleteObject, getStorage, ref } from 'firebase/storage';
import { app, auth } from '../firebase';
import type {
  CloudMediaFileKind,
  CloudMediaRecord,
  CloudStorageProviderId,
} from '../types/oms';
import {
  getResolvedGoogleBucketConfig,
  isGoogleBucketActive,
  uploadMediaToGoogleBucket,
} from './googleBucketStorage';

export interface CloudProviderStatus {
  id: CloudStorageProviderId;
  name: string;
  configured: boolean;
  verifiedMode: string;
  missingEnvVars: string[];
  storageHint: string;
  maxFileSizeMb: {
    image: number;
    video: number;
    document: number;
  };
  publicHostHint: string;
  optional: boolean;
}

export interface CloudProvidersStatusResponse {
  ok: boolean;
  canUpload: boolean;
  canDelete: boolean;
  providers: CloudProviderStatus[];
  error?: string;
}

export interface VerifiedCloudUploadResult {
  provider: CloudStorageProviderId;
  publicUrl: string;
  providerFileId: string;
  resourceType?: 'image' | 'video' | 'raw';
  mimeType: string;
  fileKind: CloudMediaFileKind;
  sizeBytes: number;
  width?: number;
  height?: number;
  verified: boolean;
  verificationWarning?: string;
}

export interface CloudMediaCategoryOption {
  value: string;
  label: string;
}

export const CLOUD_MEDIA_CATEGORIES: CloudMediaCategoryOption[] = [
  { value: 'products', label: 'Products & Menu Items' },
  { value: 'hero-banners', label: 'Hero Banners & Slides' },
  { value: 'logos', label: 'Logos & Brand Icons' },
  { value: 'cake-studio', label: 'Cake Studio & Designs' },
  { value: 'events-catering', label: 'Catering & Events' },
  { value: 'decor-gifts', label: 'Gifts & Party Decor' },
  { value: 'food-exhibition', label: 'Food Exhibition' },
  { value: 'venues-equipment', label: 'Venues, Halls & Equipment' },
  { value: 'certifications-pdf', label: 'Licences, Awards & PDFs' },
  { value: 'brochures-pdf', label: 'Company Brochures & PDFs' },
  { value: 'general', label: 'General Library' },
];

export const ALLOWED_MEDIA_ACCEPT =
  '.jpg,.jpeg,.png,.webp,.svg,.mp4,.webm,.mov,.pdf,.epub';

const IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']);
const VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
const DOC_MIMES = new Set(['application/pdf', 'application/epub+zip']);

const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
const MAX_DOC_BYTES = 25 * 1024 * 1024;

export function getProviderDisplayName(provider: CloudStorageProviderId): string {
  switch (provider) {
    case 'cloudinary':
      return 'Cloudinary';
    case 'cloudflare-r2':
      return 'Cloudflare R2';
    case 'imagekit':
      return 'ImageKit';
    case 'google-bucket':
      return 'Google Cloud Storage Bucket';
  }
}

export function formatFileBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export const CAKE_ORDER_IMAGE_CATEGORIES = new Set([
  'cake-orders',
  'cake-order',
  'customer-cake',
  'customer-cake-order',
  'cake-reference',
]);

export function isCakeOrderCategory(category?: string): boolean {
  if (!category) return false;
  const norm = category.trim().toLowerCase();
  return CAKE_ORDER_IMAGE_CATEGORIES.has(norm) || norm.includes('cake-order');
}

/**
 * Brand storage routing policy:
 * - Cloudinary: Video files, PDF documents, and Customer Cake Order images
 * - ImageKit: All other images (configurable/changeable later)
 */
export function resolveDefaultMediaProvider(
  fileKind: CloudMediaFileKind,
  category?: string
): 'cloudinary' | 'imagekit' {
  if (fileKind === 'video' || fileKind === 'document') {
    return 'cloudinary';
  }
  if (fileKind === 'image' && isCakeOrderCategory(category)) {
    return 'cloudinary';
  }
  return 'imagekit';
}

export function getMediaRoutingPolicyLabel(
  fileKind?: CloudMediaFileKind | 'all',
  category?: string
): string {
  if (fileKind === 'video') return 'Video → Cloudinary';
  if (fileKind === 'document') return 'PDF → Cloudinary';
  if (fileKind === 'image' && isCakeOrderCategory(category)) {
    return 'Cake Order Image → Cloudinary';
  }
  if (fileKind === 'image') return 'Image → ImageKit';
  return 'Images → ImageKit · Videos, PDFs & Cake Orders → Cloudinary';
}

export function inferMimeFromFile(file: File): string {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.epub')) return 'application/epub+zip';
  if (file.type && file.type.trim() && file.type.trim().toLowerCase() !== 'application/octet-stream') {
    return file.type.trim().toLowerCase().split(';')[0];
  }
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.mov')) return 'video/quicktime';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  return '';
}

export function validateMediaFileClient(
  file: File
):
  | { ok: true; mimeType: string; fileKind: CloudMediaFileKind; maxBytes: number }
  | { ok: false; error: string } {
  const mimeType = inferMimeFromFile(file);
  if (IMAGE_MIMES.has(mimeType)) {
    if (file.size <= 0) return { ok: false, error: 'Selected image file is empty.' };
    if (file.size > MAX_IMAGE_BYTES) {
      return { ok: false, error: `Image exceeds 15 MB limit (${formatFileBytes(file.size)}).` };
    }
    return { ok: true, mimeType, fileKind: 'image', maxBytes: MAX_IMAGE_BYTES };
  }
  if (VIDEO_MIMES.has(mimeType)) {
    if (file.size <= 0) return { ok: false, error: 'Selected video file is empty.' };
    if (file.size > MAX_VIDEO_BYTES) {
      return { ok: false, error: `Video exceeds 100 MB limit (${formatFileBytes(file.size)}).` };
    }
    return { ok: true, mimeType, fileKind: 'video', maxBytes: MAX_VIDEO_BYTES };
  }
  if (DOC_MIMES.has(mimeType)) {
    const label = mimeType === 'application/epub+zip' ? 'EPUB eBook' : 'PDF document';
    if (file.size <= 0) return { ok: false, error: `Selected ${label} is empty.` };
    if (file.size > MAX_DOC_BYTES) {
      return { ok: false, error: `${label} exceeds 25 MB limit (${formatFileBytes(file.size)}).` };
    }
    return { ok: true, mimeType, fileKind: 'document', maxBytes: MAX_DOC_BYTES };
  }
  return {
    ok: false,
    error: `Unsupported file type for "${file.name}". Allowed: JPG, PNG, WEBP, SVG, MP4, WEBM, MOV, PDF, EPUB.`,
  };
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to the Admin console to use cloud uploads.');
  }
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
}

export async function fetchCloudProviderStatus(): Promise<CloudProvidersStatusResponse> {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch('/api/media/providers/status', {
      method: 'GET',
      headers,
      cache: 'no-store',
    });
    const data = (await res.json().catch(() => ({}))) as CloudProvidersStatusResponse;
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        canUpload: false,
        canDelete: false,
        providers: [],
        error: data.error || `Unable to check cloud providers (HTTP ${res.status}).`,
      };
    }

    const gcsCfg = getResolvedGoogleBucketConfig();
    const gcsActive = isGoogleBucketActive(gcsCfg);
    const mergedProviders = data.providers.map((p) => {
      if (p.id !== 'google-bucket') return p;
      return {
        ...p,
        configured: gcsActive,
        verifiedMode: gcsActive
          ? 'Optional Google Bucket active (manual selection only)'
          : 'Disabled in Settings → Google Bucket card (optional)',
        missingEnvVars: gcsActive ? [] : ['Enable inside existing Google Bucket settings card'],
        publicHostHint: gcsCfg.bucketName || p.publicHostHint,
      };
    });

    return {
      ...data,
      providers: mergedProviders,
    };
  } catch (err) {
    return {
      ok: false,
      canUpload: false,
      canDelete: false,
      providers: [],
      error: err instanceof Error ? err.message : 'Network error checking cloud providers.',
    };
  }
}

interface SignUploadResponse {
  ok: boolean;
  error?: string;
  provider: Exclude<CloudStorageProviderId, 'google-bucket'>;
  fileKind: CloudMediaFileKind;
  method: 'POST' | 'PUT';
  uploadUrl: string;
  resourceType?: 'image' | 'video' | 'raw';
  fields?: Record<string, string>;
  headers?: Record<string, string>;
  objectKey?: string;
  publicUrl?: string;
}

function sendXhrUpload(params: {
  method: 'POST' | 'PUT';
  url: string;
  body: FormData | File;
  headers?: Record<string, string>;
  onProgress?: (percent: number) => void;
}): Promise<{ status: number; responseText: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(params.method, params.url, true);
    if (params.headers) {
      for (const [k, v] of Object.entries(params.headers)) {
        xhr.setRequestHeader(k, v);
      }
    }
    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        const pct = Math.min(92, Math.max(5, Math.round((evt.loaded / evt.total) * 92)));
        params.onProgress?.(pct);
      }
    };
    xhr.onload = () => {
      resolve({ status: xhr.status, responseText: xhr.responseText || '' });
    };
    xhr.onerror = () => {
      reject(new Error('Network or CORS error while uploading directly to cloud provider. Check provider CORS settings.'));
    };
    xhr.ontimeout = () => {
      reject(new Error('Upload timed out. Please try a smaller file or check your internet connection.'));
    };
    xhr.timeout = 180000;
    xhr.send(params.body);
  });
}

async function verifyUploadedPublicUrl(
  provider: CloudStorageProviderId,
  publicUrl: string
): Promise<{ verified: boolean; warning?: string }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/media/verify-upload', {
    method: 'POST',
    headers,
    body: JSON.stringify({ provider, publicUrl }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    verified?: boolean;
    warning?: string;
    error?: string;
  };
  if (!res.ok || !json.ok) {
    throw new Error(json.error || 'Uploaded URL failed provider verification check.');
  }
  return {
    verified: Boolean(json.verified),
    warning: json.warning,
  };
}

export async function uploadFileToCloudProvider(
  file: File,
  options: {
    provider: CloudStorageProviderId;
    category: string;
    onProgress?: (percent: number, stageLabel: string) => void;
  }
): Promise<VerifiedCloudUploadResult> {
  const check = validateMediaFileClient(file);
  if (!check.ok) {
    throw new Error(check.error);
  }

  // Strictly manual optional Google Cloud Storage Bucket path (never automatic fallback)
  if (options.provider === 'google-bucket') {
    const cfg = getResolvedGoogleBucketConfig();
    if (!isGoogleBucketActive(cfg)) {
      throw new Error(
        'Google Cloud Storage Bucket is currently disabled. Enable it in Settings → Google Bucket card or choose a configured external provider.'
      );
    }
    if (check.fileKind === 'video' && file.size > 25 * 1024 * 1024) {
      throw new Error('Google Bucket uploads from the library are limited to 25 MB per video.');
    }
    options.onProgress?.(20, 'Uploading to Google Storage Bucket...');
    const res = await uploadMediaToGoogleBucket(file, {
      subfolder: `media-library/${options.category || 'general'}`,
      fileName: file.name,
      configOverride: cfg,
    });
    options.onProgress?.(92, 'Verifying public URL...');
    const verification = await verifyUploadedPublicUrl('google-bucket', res.downloadUrl);
    options.onProgress?.(100, 'Verified & saved');
    return {
      provider: 'google-bucket',
      publicUrl: res.downloadUrl,
      providerFileId: res.objectPath,
      resourceType: check.fileKind === 'video' ? 'video' : check.fileKind === 'document' ? 'raw' : 'image',
      mimeType: check.mimeType,
      fileKind: check.fileKind,
      sizeBytes: res.bytes || file.size,
      verified: verification.verified,
      verificationWarning: verification.warning,
    };
  }

  // External providers (Cloudinary, Cloudflare R2, ImageKit) via server-signed upload
  options.onProgress?.(5, 'Requesting secure upload signature...');
  const authHeaders = await getAuthHeaders();
  const signRes = await fetch('/api/media/sign-upload', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      provider: options.provider,
      fileName: file.name,
      mimeType: check.mimeType,
      fileSizeBytes: file.size,
      category: options.category || 'general',
    }),
  });
  const signed = (await signRes.json().catch(() => ({}))) as SignUploadResponse;
  if (!signRes.ok || !signed.ok) {
    throw new Error(
      signed.error || `${getProviderDisplayName(options.provider)} is not ready for uploads.`
    );
  }

  options.onProgress?.(12, `Uploading directly to ${getProviderDisplayName(options.provider)}...`);

  let publicUrl = '';
  let providerFileId = '';
  let resourceType: 'image' | 'video' | 'raw' =
    signed.resourceType ??
    (check.fileKind === 'video' ? 'video' : check.fileKind === 'document' ? 'raw' : 'image');
  let width: number | undefined;
  let height: number | undefined;
  let sizeBytes = file.size;

  if (signed.provider === 'cloudflare-r2') {
    const putResult = await sendXhrUpload({
      method: 'PUT',
      url: signed.uploadUrl,
      body: file,
      headers: signed.headers,
      onProgress: (pct) =>
        options.onProgress?.(pct, `Uploading to Cloudflare R2 (${pct}%)...`),
    });
    if (putResult.status < 200 || putResult.status >= 300) {
      throw new Error(
        `Cloudflare R2 upload rejected (HTTP ${putResult.status}). Verify bucket CORS allows PUT from this origin.`
      );
    }
    publicUrl = signed.publicUrl || '';
    providerFileId = signed.objectKey || '';
  } else {
    const form = new FormData();
    if (signed.fields) {
      for (const [k, v] of Object.entries(signed.fields)) {
        form.append(k, v);
      }
    }
    form.append('file', file);

    const postResult = await sendXhrUpload({
      method: 'POST',
      url: signed.uploadUrl,
      body: form,
      onProgress: (pct) =>
        options.onProgress?.(
          pct,
          `Uploading to ${getProviderDisplayName(signed.provider)} (${pct}%)...`
        ),
    });

    const parsed = (() => {
      try {
        return JSON.parse(postResult.responseText) as Record<string, unknown>;
      } catch {
        return null;
      }
    })();

    if (postResult.status < 200 || postResult.status >= 300 || !parsed) {
      const errMsg =
        (parsed?.error as { message?: string } | undefined)?.message ||
        (typeof parsed?.message === 'string' ? parsed.message : '') ||
        `${getProviderDisplayName(signed.provider)} upload failed (HTTP ${postResult.status}).`;
      throw new Error(errMsg);
    }

    if (signed.provider === 'cloudinary') {
      publicUrl = String(parsed.secure_url || '');
      providerFileId = String(parsed.public_id || '');
      if (parsed.resource_type === 'image' || parsed.resource_type === 'video' || parsed.resource_type === 'raw') {
        resourceType = parsed.resource_type;
      }
      if (typeof parsed.width === 'number') width = parsed.width;
      if (typeof parsed.height === 'number') height = parsed.height;
      if (typeof parsed.bytes === 'number' && parsed.bytes > 0) sizeBytes = parsed.bytes;
    } else if (signed.provider === 'imagekit') {
      publicUrl = String(parsed.url || '');
      providerFileId = String(parsed.fileId || '');
      if (typeof parsed.width === 'number') width = parsed.width;
      if (typeof parsed.height === 'number') height = parsed.height;
      if (typeof parsed.size === 'number' && parsed.size > 0) sizeBytes = parsed.size;
    }
  }

  if (!publicUrl.startsWith('https://') || !providerFileId) {
    throw new Error(
      `${getProviderDisplayName(options.provider)} did not return a valid HTTPS URL and file ID.`
    );
  }

  options.onProgress?.(95, 'Verifying public delivery URL...');
  const verification = await verifyUploadedPublicUrl(options.provider, publicUrl);
  options.onProgress?.(100, 'Upload verified');

  return {
    provider: options.provider,
    publicUrl,
    providerFileId,
    resourceType,
    mimeType: check.mimeType,
    fileKind: check.fileKind,
    sizeBytes,
    width,
    height,
    verified: verification.verified,
    verificationWarning: verification.warning,
  };
}

export async function deleteFileFromCloudProvider(record: CloudMediaRecord): Promise<void> {
  if (record.provider === 'google-bucket') {
    const cfg = getResolvedGoogleBucketConfig();
    if (!cfg.bucketName) {
      throw new Error('Google Storage Bucket name is unavailable to delete this file.');
    }
    const bucketStorage = getStorage(app, `gs://${cfg.bucketName}`);
    await deleteObject(ref(bucketStorage, record.providerFileId));
    return;
  }

  const headers = await getAuthHeaders();
  const res = await fetch('/api/media/delete', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      provider: record.provider,
      providerFileId: record.providerFileId,
      resourceType: record.resourceType,
    }),
  });
  const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!res.ok || !json.ok) {
    throw new Error(
      json.error || `Could not delete file from ${getProviderDisplayName(record.provider)}.`
    );
  }
}

export interface ImageKitRemoteFile {
  providerFileId: string;
  resourceType?: 'image' | 'video' | 'raw';
  fileName: string;
  publicUrl: string;
  sizeBytes: number;
  mimeType: string;
  fileKind: CloudMediaFileKind;
  category: string;
  width?: number;
  height?: number;
  createdAtIso: string;
}

export async function fetchImageKitRemoteFiles(): Promise<ImageKitRemoteFile[]> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/media/imagekit-files', {
    method: 'GET',
    headers,
    cache: 'no-store',
  });
  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    files?: ImageKitRemoteFile[];
    error?: string;
  };
  if (!res.ok || !json.ok) {
    throw new Error(json.error || 'Could not fetch files from ImageKit.');
  }
  return Array.isArray(json.files) ? json.files : [];
}

export async function fetchCloudinaryRemoteFiles(): Promise<ImageKitRemoteFile[]> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/media/cloudinary-files', {
    method: 'GET',
    headers,
    cache: 'no-store',
  });
  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    files?: ImageKitRemoteFile[];
    error?: string;
  };
  if (!res.ok || !json.ok) {
    throw new Error(json.error || 'Could not fetch files from Cloudinary.');
  }
  return Array.isArray(json.files) ? json.files : [];
}
