import type { Timestamp } from 'firebase/firestore';
import type { CloudStorageProviderId } from './oms';

export type BrochureStorageProvider = 'cloudinary' | 'imagekit' | 'r2' | 'gcs';
export type BrochureAccessType = 'FREE' | 'PAID';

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
  description?: string;
  category: string;
  published: boolean;
  featured: boolean;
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
  description: string;
  category: string;
  published: boolean;
  featured: boolean;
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
