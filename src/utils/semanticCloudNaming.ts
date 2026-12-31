/**
 * Context-Aware Semantic Cloud Folder & Filename Renaming Utilities.
 *
 * Ensures every file uploaded to ImageKit, Cloudinary, R2, or Google Storage is
 * neatly organized into a clean module folder (`/one-more-scoop/<section-slug>/`)
 * and renamed from the active UI header/item title (e.g. `wedding-planning-and-management.jpg`
 * or `wedding-planning-and-management-20261231-042015.jpg` on intentional replace).
 */

export interface SemanticCloudFolderInfo {
  folderSlug: string;
  fullFolderPath: string;
  displayPath: string;
}

export interface SemanticCloudFileNameResult {
  baseFileName: string;
  finalFileName: string;
  stem: string;
  ext: string;
  semanticTitleProvided: boolean;
}

export interface CloudAssetDisplayInfo {
  fileName: string;
  folderPath: string;
  fullPath: string;
  isCloudUrl: boolean;
  providerLabel: string;
}

function safeDecode(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function stripDiacritics(raw: string): string {
  try {
    return raw.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  } catch {
    return raw;
  }
}

/**
 * Converts a UI heading or section title into a clean, cloud-safe slug.
 * - `mode: 'file'` turns `&` into `and` (`Wedding Planning & Management` -> `wedding-planning-and-management`).
 * - `mode: 'folder'` drops standalone `&` for compact paths (`Page Banner & Header Studio` -> `page-banner-header-studio`).
 */
export function slugifyCloudSegment(
  raw: string | undefined | null,
  fallback = 'asset',
  maxLen = 64,
  mode: 'file' | 'folder' = 'file'
): string {
  const input = stripDiacritics(String(raw || '').trim());
  if (!input) return fallback;

  const ampersandNormalized =
    mode === 'folder'
      ? input.replace(/\s*&\s*/g, ' ')
      : input.replace(/\s*&\s*/g, ' and ');

  const cleaned = ampersandNormalized
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLen)
    .replace(/-+$/g, '');

  return cleaned || fallback;
}

/**
 * Infers a clean lowercase file extension (without leading dot), normalizing `.jpeg` -> `.jpg`.
 */
export function resolveNormalizedExtension(fileName: string, mimeHint?: string): string {
  const leaf = safeDecode(String(fileName || '').trim()).split(/[\\/]/).pop() || '';
  const dotIdx = leaf.lastIndexOf('.');
  let ext = dotIdx > 0 ? leaf.slice(dotIdx + 1).toLowerCase().trim() : '';
  if (ext === 'jpeg') ext = 'jpg';
  if (ext === 'tif') ext = 'tiff';
  if (ext === 'htm') ext = 'html';
  // Guard against weird non-extension suffixes
  if (ext && !/^[a-z0-9]{2,6}$/.test(ext)) {
    ext = '';
  }

  if (!ext && mimeHint) {
    const m = mimeHint.toLowerCase().split(';')[0].trim();
    if (m.includes('jpeg') || m.includes('jpg')) ext = 'jpg';
    else if (m.includes('png')) ext = 'png';
    else if (m.includes('webp')) ext = 'webp';
    else if (m.includes('svg')) ext = 'svg';
    else if (m.includes('gif')) ext = 'gif';
    else if (m.includes('avif')) ext = 'avif';
    else if (m.includes('mp4')) ext = 'mp4';
    else if (m.includes('webm')) ext = 'webm';
    else if (m.includes('quicktime')) ext = 'mov';
    else if (m.includes('epub')) ext = 'epub';
    else if (m.includes('pdf')) ext = 'pdf';
  }
  return ext;
}

/**
 * Builds a clean, traversal-safe cloud folder path rooted under `one-more-scoop/`.
 */
export function buildSemanticCloudFolder(
  sectionTitle?: string | null,
  fallbackCategory?: string | null
): SemanticCloudFolderInfo {
  const raw = String(sectionTitle || '').trim() || String(fallbackCategory || '').trim() || 'general';
  // Strip any pre-existing root prefix so we never produce double prefixes
  const withoutRoot = raw
    .replace(/^\/+/, '')
    .replace(/^one-more-scoop\/+/i, '')
    .replace(/\/+$/, '');

  const parts = withoutRoot
    .split('/')
    .map((segment) => slugifyCloudSegment(segment, '', 48, 'folder'))
    .filter((segment) => Boolean(segment) && segment !== '.' && segment !== '..')
    .slice(0, 3);

  const folderSlug = parts.length > 0 ? parts.join('/') : slugifyCloudSegment(fallbackCategory, 'general', 48, 'folder');
  const fullFolderPath = `one-more-scoop/${folderSlug}`;
  return {
    folderSlug,
    fullFolderPath,
    displayPath: `/${fullFolderPath}/`,
  };
}

function formatReadableTimestampSuffix(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const yyyy = now.getFullYear();
  const mm = pad(now.getMonth() + 1);
  const dd = pad(now.getDate());
  const hh = pad(now.getHours());
  const min = pad(now.getMinutes());
  const ss = pad(now.getSeconds());
  return `${yyyy}${mm}${dd}-${hh}${min}${ss}`;
}

/**
 * Generates a readable semantic filename from the active main header / item title
 * while preserving the original file extension.
 *
 * On intentional replace (`isReplace: true`), appends `-YYYYMMDD-HHMMSS` so CDNs
 * and browsers never serve a stale cached image while keeping the readable name up front.
 */
export function buildSemanticCloudFileName(params: {
  originalFileName: string;
  title?: string | null;
  mimeHint?: string;
  isReplace?: boolean;
  now?: Date;
}): SemanticCloudFileNameResult {
  const ext = resolveNormalizedExtension(params.originalFileName, params.mimeHint);
  const rawTitle = String(params.title || '').trim();
  const leaf = safeDecode(String(params.originalFileName || '')).split(/[\\/]/).pop() || '';
  const dotIdx = leaf.lastIndexOf('.');
  const rawOriginalStem = dotIdx > 0 ? leaf.slice(0, dotIdx) : leaf;

  const semanticTitleProvided = Boolean(rawTitle);
  const baseStem = semanticTitleProvided
    ? slugifyCloudSegment(rawTitle, 'asset', 60, 'file')
    : slugifyCloudSegment(rawOriginalStem, 'asset', 60, 'file');

  const suffix = params.isReplace ? `-${formatReadableTimestampSuffix(params.now || new Date())}` : '';
  const baseFileName = ext ? `${baseStem}.${ext}` : baseStem;
  const finalFileName = ext ? `${baseStem}${suffix}.${ext}` : `${baseStem}${suffix}`;

  return {
    baseFileName,
    finalFileName,
    stem: baseStem,
    ext,
    semanticTitleProvided,
  };
}

/**
 * Extracts clean folder path & filename details from an existing HTTPS cloud URL
 * (ImageKit, Cloudinary, Cloudflare R2, Google Bucket) for Admin UI verification.
 */
export function extractCloudAssetDisplayInfo(
  rawUrl?: string | null,
  fallback?: { sectionTitle?: string; itemTitle?: string; fallbackCategory?: string }
): CloudAssetDisplayInfo {
  const trimmed = String(rawUrl || '').trim();
  const isCloudUrl = /^https:\/\//i.test(trimmed);

  let providerLabel = 'Built-in Preset / Local';
  if (/ik\.imagekit\.io/i.test(trimmed)) providerLabel = 'ImageKit Cloud';
  else if (/res\.cloudinary\.com|cloudinary\.com/i.test(trimmed)) providerLabel = 'Cloudinary Cloud';
  else if (/r2\.dev|cloudflarestorage\.com/i.test(trimmed)) providerLabel = 'Cloudflare R2';
  else if (/firebasestorage\.googleapis\.com|storage\.googleapis\.com/i.test(trimmed)) {
    providerLabel = 'Google Cloud Bucket';
  } else if (isCloudUrl) {
    providerLabel = 'Cloud HTTPS';
  }

  if (isCloudUrl) {
    try {
      const parsed = new URL(trimmed);
      const rawPath = safeDecode(parsed.pathname).replace(/^\/+/, '');
      const segments = rawPath.split('/').filter(Boolean);

      // Find `one-more-scoop` root segment to present the exact organized folder path
      const omsIdx = segments.findIndex((s) => s.toLowerCase() === 'one-more-scoop');
      if (omsIdx >= 0 && segments.length > omsIdx + 1) {
        const relSegments = segments.slice(omsIdx);
        const fileName = relSegments[relSegments.length - 1];
        const folderPath = `/${relSegments.slice(0, -1).join('/')}/`;
        return {
          fileName,
          folderPath,
          fullPath: `${folderPath}${fileName}`,
          isCloudUrl: true,
          providerLabel,
        };
      }

      if (segments.length >= 2) {
        const fileName = segments[segments.length - 1];
        // Clean Cloudinary /upload/v1234567/ prefix when present
        const uploadIdx = segments.findIndex((s) => s === 'upload');
        let folderSegs = segments.slice(0, -1);
        if (uploadIdx >= 0) {
          folderSegs = segments.slice(uploadIdx + 1, -1).filter((s) => !/^v\d{8,}$/.test(s));
        }
        const folderPath = folderSegs.length > 0 ? `/${folderSegs.join('/')}/` : '/';
        return {
          fileName,
          folderPath,
          fullPath: `${folderPath}${fileName}`,
          isCloudUrl: true,
          providerLabel,
        };
      }
    } catch {
      // Fallback below
    }
  }

  const fbFolder = buildSemanticCloudFolder(fallback?.sectionTitle, fallback?.fallbackCategory);
  const fbFile = buildSemanticCloudFileName({
    originalFileName: trimmed || 'image.jpg',
    title: fallback?.itemTitle,
    isReplace: false,
  });
  return {
    fileName: fbFile.finalFileName,
    folderPath: fbFolder.displayPath,
    fullPath: `${fbFolder.displayPath}${fbFile.finalFileName}`,
    isCloudUrl,
    providerLabel,
  };
}
