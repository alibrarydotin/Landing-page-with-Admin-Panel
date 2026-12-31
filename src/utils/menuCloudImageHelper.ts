import { auth } from '../firebase';
import { saveCloudMediaRecord } from '../services/cloudMediaLibraryService';
import type { CloudStorageProviderId } from '../types/oms';
import {
  fetchCloudProviderStatus,
  resolveDefaultMediaProvider,
  smartCloudUpload,
} from './cloudMediaRouter';

export function isPublicCloudHttpsUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  return /^https:\/\/[^\s]+/i.test(trimmed);
}

function guessExtensionFromMime(mime: string): string {
  const lower = mime.toLowerCase();
  if (lower.includes('png')) return 'png';
  if (lower.includes('webp')) return 'webp';
  if (lower.includes('svg')) return 'svg';
  return 'jpg';
}

function sanitizeFileSlug(title: string): string {
  const cleaned = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return cleaned || 'menu-item';
}

function dataUrlToBlob(dataUrl: string): { blob: Blob; mimeType: string } {
  const match = dataUrl.match(/^data:([^;,]+)?(;base64)?,(.*)$/s);
  if (!match) {
    throw new Error('Invalid local image data format.');
  }
  const mimeType = (match[1] || 'image/jpeg').trim().toLowerCase();
  const isBase64 = Boolean(match[2]);
  const payload = match[3] || '';

  if (isBase64) {
    const binary = atob(payload);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return { blob: new Blob([bytes], { type: mimeType }), mimeType };
  }
  const decoded = decodeURIComponent(payload);
  return { blob: new Blob([decoded], { type: mimeType }), mimeType };
}

export async function dataOrLocalUrlToFile(
  sourceUrl: string,
  itemTitle: string
): Promise<File> {
  const trimmed = sourceUrl.trim();
  let blob: Blob;
  let mimeType = 'image/jpeg';

  if (trimmed.startsWith('data:')) {
    const converted = dataUrlToBlob(trimmed);
    blob = converted.blob;
    mimeType = converted.mimeType;
  } else {
    const res = await fetch(trimmed);
    if (!res.ok) {
      throw new Error(`Could not read local image (HTTP ${res.status}).`);
    }
    blob = await res.blob();
    mimeType = blob.type || 'image/jpeg';
  }

  // Normalize unsupported mime types to jpeg/png
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'].includes(mimeType)) {
    mimeType = 'image/jpeg';
  }

  const ext = guessExtensionFromMime(mimeType);
  const fileName = `${sanitizeFileSlug(itemTitle)}.${ext}`;
  return new File([blob], fileName, { type: mimeType, lastModified: Date.now() });
}

export async function resolvePreferredImageCloudProvider(): Promise<CloudStorageProviderId> {
  const status = await fetchCloudProviderStatus();
  if (!status.ok) {
    throw new Error(
      status.error || 'Could not reach cloud storage. Please sign in as Admin and try again.'
    );
  }
  const configured = status.providers.filter((p) => p.configured).map((p) => p.id);
  if (configured.length === 0) {
    throw new Error(
      'No cloud storage provider (ImageKit / Cloudinary) is configured. Connect one in Media Library first.'
    );
  }
  const policyProvider = resolveDefaultMediaProvider('image', 'products');
  if (configured.includes(policyProvider)) return policyProvider;
  if (configured.includes('imagekit')) return 'imagekit';
  if (configured.includes('cloudinary')) return 'cloudinary';
  if (configured.includes('cloudflare-r2')) return 'cloudflare-r2';
  return configured[0];
}

export async function uploadMenuImageFileToCloud(params: {
  file: File;
  itemTitle: string;
  forceFreshUpload?: boolean;
  sectionTitle?: string;
}): Promise<{ url: string; provider: CloudStorageProviderId }> {
  const provider = await resolvePreferredImageCloudProvider();
  const result = await smartCloudUpload(params.file, {
    provider,
    category: 'products',
    sectionTitle: params.sectionTitle || 'Menu & Product Catalogue',
    itemTitle: params.itemTitle || params.file.name,
    forceFreshUpload: Boolean(params.forceFreshUpload),
  });

  if (!isPublicCloudHttpsUrl(result.publicUrl)) {
    throw new Error('Cloud upload did not return a valid public https:// URL.');
  }

  // Best-effort registration in Media Library (non-fatal)
  try {
    const activeUser = auth.currentUser;
    if (activeUser) {
      await saveCloudMediaRecord({
        fileName: result.cloudFileName || params.file.name,
        publicUrl: result.publicUrl,
        provider: result.provider,
        providerFileId: result.providerFileId,
        resourceType: result.resourceType,
        mimeType: result.mimeType,
        fileKind: result.fileKind,
        category: 'products',
        sizeBytes: result.sizeBytes,
        width: result.width,
        height: result.height,
        verified: result.verified,
        uploadedByUid: activeUser.uid,
        uploadedByEmail: activeUser.email || '',
      });
    }
  } catch {
    // Non-fatal: the product itself already has the public https:// URL
  }

  return {
    url: result.publicUrl.trim(),
    provider: result.provider,
  };
}

export async function ensureMenuImageOnCloud(params: {
  imageUrl: string;
  itemTitle: string;
  forceFreshUpload?: boolean;
  sectionTitle?: string;
}): Promise<{ url: string; uploaded: boolean; provider?: CloudStorageProviderId }> {
  const trimmed = (params.imageUrl || '').trim();
  if (!trimmed) {
    throw new Error('No image URL provided.');
  }

  if (isPublicCloudHttpsUrl(trimmed)) {
    return { url: trimmed, uploaded: false };
  }

  const file = await dataOrLocalUrlToFile(trimmed, params.itemTitle);
  const uploaded = await uploadMenuImageFileToCloud({
    file,
    itemTitle: params.itemTitle,
    forceFreshUpload: params.forceFreshUpload,
    sectionTitle: params.sectionTitle,
  });

  return {
    url: uploaded.url,
    uploaded: true,
    provider: uploaded.provider,
  };
}
