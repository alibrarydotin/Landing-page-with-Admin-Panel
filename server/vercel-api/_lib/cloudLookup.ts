import { getCloudinaryEnv, getImageKitEnv } from './shared.js';

export type LookupCloudProviderId = 'imagekit' | 'cloudinary';
export type LookupFileKind = 'image' | 'video' | 'document' | 'audio' | 'other';

export interface NormalizedFileKey {
  rawName: string;
  rawStem: string;
  normalizedStem: string;
  ext: string;
  mimeGroup: LookupFileKind;
  key: string;
}

export interface CloudAssetMatch {
  provider: LookupCloudProviderId;
  publicUrl: string;
  providerFileId: string;
  resourceType: 'image' | 'video' | 'raw';
  fileName: string;
  mimeType: string;
  fileKind: LookupFileKind;
  sizeBytes: number;
  width?: number;
  height?: number;
  createdAtIso: string;
}

const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'svg', 'gif', 'avif', 'ico']);
const VIDEO_EXTS = new Set(['mp4', 'webm', 'mov', 'm4v', 'mkv', 'avi']);
const DOC_EXTS = new Set(['pdf', 'epub', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'txt', 'ppt', 'pptx', 'zip']);
const AUDIO_EXTS = new Set(['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac']);

function safeDecode(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function normalizeExtension(rawExt: string): string {
  const clean = rawExt.toLowerCase().replace(/^\.+/, '').trim();
  if (clean === 'jpeg') return 'jpg';
  if (clean === 'tif') return 'tiff';
  if (clean === 'htm') return 'html';
  return clean;
}

export function inferMimeGroup(ext: string, mimeHint?: string): LookupFileKind {
  const mime = (mimeHint || '').toLowerCase().split(';')[0].trim();
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  if (
    mime === 'application/pdf' ||
    mime === 'application/epub+zip' ||
    mime.includes('document') ||
    mime.includes('spreadsheet') ||
    mime.includes('text/') ||
    mime.includes('zip')
  ) {
    return 'document';
  }
  const nExt = normalizeExtension(ext);
  if (IMAGE_EXTS.has(nExt)) return 'image';
  if (VIDEO_EXTS.has(nExt)) return 'video';
  if (AUDIO_EXTS.has(nExt)) return 'audio';
  if (DOC_EXTS.has(nExt)) return 'document';
  return 'other';
}

function inferMimeFromExt(ext: string, fallback?: string): string {
  const clean = (fallback || '').toLowerCase().split(';')[0].trim();
  if (clean && clean !== 'application/octet-stream') return clean;
  const nExt = normalizeExtension(ext);
  if (nExt === 'jpg') return 'image/jpeg';
  if (nExt === 'png') return 'image/png';
  if (nExt === 'webp') return 'image/webp';
  if (nExt === 'svg') return 'image/svg+xml';
  if (nExt === 'gif') return 'image/gif';
  if (nExt === 'mp4') return 'video/mp4';
  if (nExt === 'webm') return 'video/webm';
  if (nExt === 'mov') return 'video/quicktime';
  if (nExt === 'mp3') return 'audio/mpeg';
  if (nExt === 'wav') return 'audio/wav';
  if (nExt === 'pdf') return 'application/pdf';
  if (nExt === 'epub') return 'application/epub+zip';
  return 'application/octet-stream';
}

export function normalizeCloudFileName(rawName: string, mimeHint?: string): NormalizedFileKey {
  const decoded = safeDecode(String(rawName || '')).trim();
  const leaf = decoded.split(/[\\/]/).pop() || decoded;
  const dotIdx = leaf.lastIndexOf('.');
  let rawStem = dotIdx > 0 ? leaf.slice(0, dotIdx) : leaf;
  let ext = dotIdx > 0 ? normalizeExtension(leaf.slice(dotIdx + 1)) : '';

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

  rawStem = rawStem.trim();
  const normalizedStem = rawStem
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  const mimeGroup = inferMimeGroup(ext, mimeHint);
  const key = ext ? `${normalizedStem}.${ext}` : normalizedStem;
  return {
    rawName: leaf,
    rawStem,
    normalizedStem,
    ext,
    mimeGroup,
    key,
  };
}

/**
 * Strips known cloud/app auto-generated random suffixes from a candidate cloud stem
 * while keeping meaningful trailing words intact (e.g. `_banner` or `-v2`).
 */
export function stripGeneratedCloudSuffix(rawStem: string): string {
  let s = safeDecode(String(rawStem || '')).trim();
  // App sign-upload suffix: -<base36timestamp>-<8or12hex>
  s = s.replace(/-[a-z0-9]{6,10}-[a-f0-9]{8,12}$/i, '');
  // Google Bucket suffix: -<13digits>-<5alnum>
  s = s.replace(/-\d{12,14}-[a-z0-9]{5}$/i, '');
  // ImageKit auto-unique suffix: _<8..12 alnum with at least 1 digit or mixed case>
  const ikMatch = s.match(/^(.*)_([A-Za-z0-9]{8,12})$/);
  if (ikMatch && (/\d/.test(ikMatch[2]) || (/[a-z]/.test(ikMatch[2]) && /[A-Z]/.test(ikMatch[2])))) {
    s = ikMatch[1];
  }
  // Cloudinary random suffix: _<6..8 alnum with at least 1 digit>
  const cldMatch = s.match(/^(.*)_([a-z0-9]{6,8})$/i);
  if (cldMatch && /\d/.test(cldMatch[2])) {
    s = cldMatch[1];
  }
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function doesCandidateMatchTarget(
  target: NormalizedFileKey,
  candidateFileName: string,
  candidateMime?: string,
  candidateFormat?: string
): boolean {
  if (!target.normalizedStem) return false;
  const cand = normalizeCloudFileName(
    candidateFileName,
    candidateFormat ? inferMimeFromExt(candidateFormat, candidateMime) : candidateMime
  );
  const candExt = candidateFormat ? normalizeExtension(candidateFormat) : cand.ext;

  // Strict extension/type protection: logo.png must NEVER match logo.pdf
  if (target.ext && candExt && target.ext !== candExt) {
    return false;
  }
  if (target.mimeGroup !== 'other' && cand.mimeGroup !== 'other' && target.mimeGroup !== cand.mimeGroup) {
    return false;
  }

  // 1. Exact normalized stem match
  if (cand.normalizedStem === target.normalizedStem) return true;

  // 2. Suffix-stripped match (ImageKit / Cloudinary / app timestamp-hex suffix)
  const strippedCandStem = stripGeneratedCloudSuffix(cand.rawStem);
  if (strippedCandStem && strippedCandStem === target.normalizedStem) return true;

  // 3. Handle truncated Cake Design stems (max 36 chars in host-image.ts)
  const truncatedTarget = target.normalizedStem.slice(0, 36).replace(/-+$/g, '');
  if (
    target.normalizedStem.length > 36 &&
    truncatedTarget.length >= 8 &&
    strippedCandStem === truncatedTarget
  ) {
    return true;
  }

  // 4. Handle ImageKit query-style normalized hyphen/underscore variants on raw stem
  const rawLowerCand = cand.rawStem.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (
    rawLowerCand.startsWith(`${target.normalizedStem}-`) &&
    /^([a-z0-9]{6,12}|[a-z0-9]{6,10}-[a-f0-9]{8,12}|\d{12,14}-[a-z0-9]{5})$/i.test(
      rawLowerCand.slice(target.normalizedStem.length + 1)
    )
  ) {
    return true;
  }

  return false;
}

function isSafeProviderUrl(provider: LookupCloudProviderId, url: string, cloudName?: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (provider === 'imagekit') {
      return host === 'ik.imagekit.io';
    }
    if (provider === 'cloudinary') {
      if (host !== 'res.cloudinary.com') return false;
      if (cloudName && !parsed.pathname.toLowerCase().startsWith(`/${cloudName.toLowerCase()}/`)) {
        return false;
      }
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function escapeQueryLiteral(value: string): string {
  return value.replace(/[^a-zA-Z0-9._\- ]/g, '').trim().slice(0, 64);
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 3000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function searchImageKitGlobally(target: NormalizedFileKey): Promise<CloudAssetMatch | null> {
  const env = getImageKitEnv();
  if (!env.configured) return null;

  const basicAuth = Buffer.from(`${env.privateKey}:`).toString('base64');
  const safeStem = escapeQueryLiteral(target.normalizedStem);
  const safeRawStem = escapeQueryLiteral(target.rawStem);
  const safeExactName = escapeQueryLiteral(target.rawName);

  // Build safe ImageKit search queries across ALL folders (no `path` filter)
  const clauses: string[] = [];
  if (safeExactName) clauses.push(`name = "${safeExactName}"`);
  if (safeRawStem && safeRawStem !== safeStem) clauses.push(`name : "${safeRawStem}"`);
  if (safeStem) clauses.push(`name : "${safeStem}"`);
  if (clauses.length === 0) return null;

  const searchQuery = clauses.length === 1 ? clauses[0] : `(${clauses.join(' OR ')})`;
  const url = `https://api.imagekit.io/v1/files?searchQuery=${encodeURIComponent(searchQuery)}&sort=DESC_CREATED&limit=25`;

  try {
    let res = await fetchWithTimeout(url, {
      headers: { Authorization: `Basic ${basicAuth}` },
    });
    if (!res.ok) {
      res = await fetchWithTimeout(
        'https://api.imagekit.io/v1/files?sort=DESC_CREATED&limit=100',
        { headers: { Authorization: `Basic ${basicAuth}` } },
        2800
      );
    }
    if (!res.ok) return null;

    const raw = (await res.json().catch(() => null)) as Array<Record<string, unknown>> | null;
    if (!Array.isArray(raw) || raw.length === 0) return null;

    for (const f of raw) {
      const fileUrl = String(f.url || '');
      const fileId = String(f.fileId || '');
      const fileName = String(f.name || '');
      const mime = String(f.mime || '');
      if (!fileId || !fileUrl || !isSafeProviderUrl('imagekit', fileUrl)) continue;
      if (!doesCandidateMatchTarget(target, fileName, mime)) continue;

      const norm = normalizeCloudFileName(fileName, mime);
      const fileKind = norm.mimeGroup;
      const resourceType: 'image' | 'video' | 'raw' =
        fileKind === 'video' ? 'video' : fileKind === 'document' || fileKind === 'audio' ? 'raw' : 'image';

      return {
        provider: 'imagekit',
        publicUrl: fileUrl,
        providerFileId: fileId,
        resourceType,
        fileName,
        mimeType: inferMimeFromExt(norm.ext, mime),
        fileKind,
        sizeBytes: Math.max(1, Number(f.size || 1)),
        width: typeof f.width === 'number' && f.width > 0 ? f.width : undefined,
        height: typeof f.height === 'number' && f.height > 0 ? f.height : undefined,
        createdAtIso: String(f.createdAt || new Date().toISOString()),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function isBuiltInCloudinarySample(publicId: string): boolean {
  const lower = publicId.toLowerCase();
  return (
    lower === 'sample' ||
    lower === 'main-sample' ||
    lower.startsWith('samples/') ||
    lower.startsWith('cld-sample')
  );
}

function mapCloudinaryResource(
  f: Record<string, unknown>,
  target: NormalizedFileKey,
  cloudName: string
): CloudAssetMatch | null {
  const publicId = String(f.public_id || '');
  const secureUrl = String(f.secure_url || '');
  if (!publicId || !secureUrl || isBuiltInCloudinarySample(publicId)) return null;
  if (!isSafeProviderUrl('cloudinary', secureUrl, cloudName)) return null;

  const rtRaw = String(f.resource_type || 'image');
  const resourceType: 'image' | 'video' | 'raw' =
    rtRaw === 'video' ? 'video' : rtRaw === 'raw' ? 'raw' : 'image';
  const format = String(f.format || '').toLowerCase();
  const parts = publicId.split('/').filter(Boolean);
  const rawName = parts[parts.length - 1] || '';
  const fileName =
    format && !rawName.toLowerCase().endsWith(`.${format}`) ? `${rawName}.${format}` : rawName;

  if (!doesCandidateMatchTarget(target, fileName, undefined, format || undefined)) {
    return null;
  }

  const norm = normalizeCloudFileName(fileName, inferMimeFromExt(format || target.ext));
  const fileKind: LookupFileKind =
    resourceType === 'video' ? 'video' : resourceType === 'raw' ? 'document' : norm.mimeGroup === 'other' ? 'image' : norm.mimeGroup;

  return {
    provider: 'cloudinary',
    publicUrl: secureUrl,
    providerFileId: publicId,
    resourceType,
    fileName,
    mimeType: inferMimeFromExt(format || norm.ext),
    fileKind,
    sizeBytes: Math.max(1, Number(f.bytes || 1)),
    width: typeof f.width === 'number' && f.width > 0 ? f.width : undefined,
    height: typeof f.height === 'number' && f.height > 0 ? f.height : undefined,
    createdAtIso: String(f.created_at || new Date().toISOString()),
  };
}

async function searchCloudinaryGlobally(target: NormalizedFileKey): Promise<CloudAssetMatch | null> {
  const env = getCloudinaryEnv();
  if (!env.configured) return null;

  const basicAuth = Buffer.from(`${env.apiKey}:${env.apiSecret}`).toString('base64');
  const safeStem = escapeQueryLiteral(target.normalizedStem).replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeStem) return null;

  const preferredTypes: Array<'image' | 'video' | 'raw'> =
    target.mimeGroup === 'video'
      ? ['video']
      : target.mimeGroup === 'document' || target.mimeGroup === 'audio'
        ? ['raw', 'image']
        : ['image', 'video', 'raw'];

  // 1. Try Cloudinary Admin Search API across ALL folders
  try {
    const rtClause =
      preferredTypes.length === 1
        ? `resource_type:${preferredTypes[0]}`
        : `(${preferredTypes.map((rt) => `resource_type:${rt}`).join(' OR ')})`;
    const expression = `${rtClause} AND (filename:${safeStem}* OR public_id:*${safeStem}*)`;

    const searchRes = await fetchWithTimeout(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(env.cloudName)}/resources/search`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          expression,
          max_results: 25,
          sort_by: [{ created_at: 'desc' }],
        }),
      },
      3000
    );

    if (searchRes.ok) {
      const json = (await searchRes.json().catch(() => ({}))) as {
        resources?: Array<Record<string, unknown>>;
      };
      const resources = Array.isArray(json.resources) ? json.resources : [];
      for (const r of resources) {
        const mapped = mapCloudinaryResource(r, target, env.cloudName);
        if (mapped) return mapped;
      }
      return null;
    }
  } catch {
    // Fall through to resources list fallback
  }

  // 2. Fallback: List recent resources across ALL folders for matching resource types
  try {
    const results = await Promise.all(
      preferredTypes.map(async (rt) => {
        const url = `https://api.cloudinary.com/v1_1/${encodeURIComponent(env.cloudName)}/resources/${rt}?max_results=100`;
        const r = await fetchWithTimeout(url, { headers: { Authorization: `Basic ${basicAuth}` } }, 2800);
        if (!r.ok) return [] as Array<Record<string, unknown>>;
        const json = (await r.json().catch(() => ({}))) as {
          resources?: Array<Record<string, unknown>>;
        };
        return Array.isArray(json.resources) ? json.resources : [];
      })
    );
    for (const item of results.flat()) {
      const mapped = mapCloudinaryResource(item, target, env.cloudName);
      if (mapped) return mapped;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Searches all configured active cloud providers globally across ALL folders/directories
 * without touching Firestore quotas. Checks `preferredProvider` first.
 */
export async function findExistingFileInConnectedClouds(params: {
  fileName: string;
  mimeType?: string;
  preferredProvider?: string;
}): Promise<CloudAssetMatch | null> {
  const target = normalizeCloudFileName(params.fileName, params.mimeType);
  if (!target.normalizedStem || target.normalizedStem.length < 2) return null;

  const preferred = String(params.preferredProvider || '').trim().toLowerCase();
  const order: LookupCloudProviderId[] = [];
  if (preferred === 'cloudinary' || preferred === 'imagekit') {
    order.push(preferred);
  }
  if (!order.includes('imagekit')) order.push('imagekit');
  if (!order.includes('cloudinary')) order.push('cloudinary');

  for (const provider of order) {
    const match =
      provider === 'imagekit'
        ? await searchImageKitGlobally(target)
        : await searchCloudinaryGlobally(target);
    if (match) return match;
  }
  return null;
}

const lookupRateBuckets = new Map<string, { count: number; resetAtMs: number }>();

export function allowLookupRequest(clientKey: string, maxPerMin = 45): boolean {
  const now = Date.now();
  const existing = lookupRateBuckets.get(clientKey);
  if (!existing || existing.resetAtMs <= now) {
    lookupRateBuckets.set(clientKey, { count: 1, resetAtMs: now + 60_000 });
    if (lookupRateBuckets.size > 1000) {
      for (const [k, v] of lookupRateBuckets.entries()) {
        if (v.resetAtMs <= now) lookupRateBuckets.delete(k);
      }
    }
    return true;
  }
  if (existing.count >= maxPerMin) return false;
  existing.count += 1;
  return true;
}
