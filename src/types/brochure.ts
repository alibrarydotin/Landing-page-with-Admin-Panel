import type { Timestamp } from 'firebase/firestore';
import type { CloudStorageProviderId } from './oms';

export type BrochureStorageProvider = 'cloudinary' | 'imagekit' | 'r2' | 'gcs';
export type BrochureAccessType = 'FREE' | 'PAID';
export type BrochureFileFormat = 'pdf' | 'epub';
export type BrochureVideoHotspotMode =
  | 'autoplay_on_open'
  | 'subtle_blink_overlay'
  | 'custom_button';

export type BrochureVideoButtonShape =
  | 'circle_solid'
  | 'outline_ring'
  | 'rounded_pill'
  | 'rounded_square'
  | 'glass_circle';

export type BrochureVideoButtonSize = 'sm' | 'md' | 'lg';

export function normalizeVideoHotspotMode(raw?: string | null): BrochureVideoHotspotMode {
  if (raw === 'autoplay_on_open' || raw === 'inline_embed') return 'autoplay_on_open';
  if (raw === 'subtle_blink_overlay') return 'subtle_blink_overlay';
  return 'custom_button';
}

export function normalizeVideoButtonShape(raw?: string | null): BrochureVideoButtonShape {
  switch (raw) {
    case 'outline_ring':
    case 'rounded_pill':
    case 'rounded_square':
    case 'glass_circle':
    case 'circle_solid':
      return raw;
    default:
      return 'circle_solid';
  }
}

export function normalizeVideoButtonSize(raw?: string | null): BrochureVideoButtonSize {
  if (raw === 'sm' || raw === 'lg' || raw === 'md') return raw;
  return 'md';
}

export interface BrochureVideoHotspot {
  id: string;
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
  youtubeUrl: string;
  youtubeId: string;
  label: string;
  mode: BrochureVideoHotspotMode;
  accentColor: string;
  buttonShape?: BrochureVideoButtonShape;
  buttonSize?: BrochureVideoButtonSize;
}

export const BROCHURE_CATEGORIES = [
  'Corporate',
  'Product Catalog',
  'Real Estate',
  'Event',
  'Menu & Catering',
  'Annual Report',
  'Lookbook',
] as const;

export interface BrochureRecord {
  id: string;
  title: string;
  subtitle?: string;
  author?: string;
  description?: string;
  category: string;
  published: boolean;
  featured: boolean;
  fileFormat?: BrochureFileFormat;
  fileUrl: string;
  fileName?: string;
  fileSizeBytes?: number;
  storageProvider: BrochureStorageProvider;
  providerFileId?: string;
  resourceType?: 'image' | 'video' | 'raw';
  totalPages: number;
  isLinearized?: boolean;
  coverThumbnailUrl?: string;
  accessType?: BrochureAccessType;
  allowDownload?: boolean;
  freePreviewRanges: string;
  blurTeaserPages: string;
  hardLockAfterPage: number;
  allowAccessibleView: boolean;
  watermarkEnabled: boolean;
  dynamicWatermark?: boolean;
  videoHotspots?: BrochureVideoHotspot[];
  createdByUid: string;
  updatedByUid: string;
  createdAtIso: string;
  updatedAtIso: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface BrochureFormDraft {
  id?: string;
  title: string;
  subtitle: string;
  author: string;
  description: string;
  category: string;
  published: boolean;
  featured: boolean;
  fileFormat: BrochureFileFormat;
  fileUrl: string;
  fileName: string;
  fileSizeBytes: number;
  storageProvider: BrochureStorageProvider;
  providerFileId: string;
  resourceType: 'image' | 'video' | 'raw';
  totalPages: number;
  isLinearized: boolean;
  coverThumbnailUrl: string;
  accessType: BrochureAccessType;
  allowDownload: boolean;
  freePreviewRanges: string;
  blurTeaserPages: string;
  hardLockAfterPage: number;
  allowAccessibleView: boolean;
  watermarkEnabled: boolean;
  dynamicWatermark: boolean;
  videoHotspots: BrochureVideoHotspot[];
}

export function getEffectiveAccessType(
  brochure: Pick<BrochureRecord, 'accessType' | 'freePreviewRanges' | 'blurTeaserPages' | 'hardLockAfterPage'>
): BrochureAccessType {
  if (brochure.accessType === 'PAID' || brochure.accessType === 'FREE') {
    return brochure.accessType;
  }
  // Backward compatibility for legacy records without explicit accessType
  if (
    (brochure.hardLockAfterPage || 0) > 0 ||
    Boolean(brochure.blurTeaserPages?.trim()) ||
    Boolean(brochure.freePreviewRanges?.trim())
  ) {
    return 'PAID';
  }
  return 'FREE';
}

export function isDynamicWatermarkActive(
  brochure: Pick<BrochureRecord, 'dynamicWatermark' | 'watermarkEnabled'>
): boolean {
  return Boolean(brochure.dynamicWatermark || brochure.watermarkEnabled);
}

export function getBrochureFileFormat(
  brochure: Pick<BrochureRecord, 'fileFormat' | 'fileName' | 'fileUrl'>
): BrochureFileFormat {
  if (brochure.fileFormat === 'epub') return 'epub';
  if (brochure.fileFormat === 'pdf') return 'pdf';
  const name = (brochure.fileName || '').toLowerCase();
  const url = (brochure.fileUrl || '').split('?')[0].toLowerCase();
  if (name.endsWith('.epub') || url.endsWith('.epub')) return 'epub';
  return 'pdf';
}

export function toCloudRouterProvider(provider: BrochureStorageProvider): CloudStorageProviderId {
  switch (provider) {
    case 'r2':
      return 'cloudflare-r2';
    case 'gcs':
      return 'google-bucket';
    case 'imagekit':
      return 'imagekit';
    case 'cloudinary':
    default:
      return 'cloudinary';
  }
}

export function fromCloudRouterProvider(provider: CloudStorageProviderId): BrochureStorageProvider {
  switch (provider) {
    case 'cloudflare-r2':
      return 'r2';
    case 'google-bucket':
      return 'gcs';
    case 'imagekit':
      return 'imagekit';
    case 'cloudinary':
    default:
      return 'cloudinary';
  }
}

export function getBrochureProviderLabel(provider: BrochureStorageProvider): string {
  switch (provider) {
    case 'cloudinary':
      return 'Cloudinary';
    case 'imagekit':
      return 'ImageKit';
    case 'r2':
      return 'Cloudflare R2';
    case 'gcs':
      return 'Google Cloud Bucket';
  }
}
