import type { AppBrandingConfig, StoreSettings } from '../types/oms';

export const DEFAULT_APP_ICON_URL = '/icons/icon-512.png';
export const DEFAULT_APP_ICON_192 = '/icons/icon-192.png';
export const DEFAULT_APP_ICON_MASKABLE_512 = '/icons/icon-maskable-512.png';
export const DEFAULT_APPLE_TOUCH_ICON = '/icons/apple-touch-icon.png';
export const DEFAULT_APP_ICON_BG_HEX = '#b50b12';

export const DEFAULT_APP_BRANDING: AppBrandingConfig = {
  appName: 'One More Scoop',
  appTagline: 'Install our official app for instant catalog access, recipes & offline reading',
  appIconUrl: DEFAULT_APP_ICON_URL,
  showHomeDownloadBanner: true,
};

function sanitizeIconUrl(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  // Never accept inline Base64 data URIs or temporary blob URLs in persisted branding config
  if (/^(data|blob):/i.test(trimmed)) return fallback;
  if (trimmed.startsWith('/') || /^https:\/\//i.test(trimmed) || /^http:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

function sanitizeOptionalIconUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || /^(data|blob):/i.test(trimmed)) return '';
  if (trimmed.startsWith('/') || /^https:\/\//i.test(trimmed) || /^http:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return '';
}

export function resolveAppBranding(
  settings?: Pick<StoreSettings, 'appBranding'> | null
): AppBrandingConfig {
  const raw = settings?.appBranding;
  if (!raw) return DEFAULT_APP_BRANDING;
  const appIconUrl = sanitizeIconUrl(raw.appIconUrl, DEFAULT_APP_ICON_URL);
  const usingCustomIcon = appIconUrl !== DEFAULT_APP_ICON_URL;

  const explicitSquircle = sanitizeOptionalIconUrl(raw.iosSquircleIconUrl);
  const explicitCircle = sanitizeOptionalIconUrl(raw.androidCircleIconUrl);

  const rawApple = sanitizeOptionalIconUrl(raw.appleTouchIconUrl);
  const rawMaskable = sanitizeOptionalIconUrl(raw.iconMaskable512Url);

  // Back-compat only for legacy records created before explicit shape keys existed
  const iosSquircleIconUrl =
    raw.iosSquircleIconUrl !== undefined
      ? explicitSquircle
      : rawApple && rawApple !== DEFAULT_APPLE_TOUCH_ICON && rawApple !== appIconUrl
        ? rawApple
        : '';
  const androidCircleIconUrl =
    raw.androidCircleIconUrl !== undefined
      ? explicitCircle
      : rawMaskable && rawMaskable !== DEFAULT_APP_ICON_MASKABLE_512 && rawMaskable !== appIconUrl
        ? rawMaskable
        : '';

  const primaryFallback = iosSquircleIconUrl || (usingCustomIcon ? appIconUrl : '');
  const maskableFallback = androidCircleIconUrl || (usingCustomIcon ? appIconUrl : '');

  return {
    appName: (raw.appName || '').trim().slice(0, 48) || DEFAULT_APP_BRANDING.appName,
    appTagline:
      (raw.appTagline || '').trim().slice(0, 180) || DEFAULT_APP_BRANDING.appTagline,
    appIconUrl,
    iosSquircleIconUrl,
    androidCircleIconUrl,
    icon192Url: sanitizeIconUrl(
      raw.icon192Url,
      primaryFallback || DEFAULT_APP_ICON_192
    ),
    icon512Url: sanitizeIconUrl(
      raw.icon512Url,
      primaryFallback || DEFAULT_APP_ICON_URL
    ),
    iconMaskable512Url: sanitizeIconUrl(
      raw.iconMaskable512Url,
      maskableFallback || DEFAULT_APP_ICON_MASKABLE_512
    ),
    appleTouchIconUrl: sanitizeIconUrl(
      raw.appleTouchIconUrl,
      primaryFallback || DEFAULT_APPLE_TOUCH_ICON
    ),
    showHomeDownloadBanner: raw.showHomeDownloadBanner !== false,
    ...(raw.updatedAtIso ? { updatedAtIso: raw.updatedAtIso } : {}),
  };
}

export const DEFAULT_RED_BRAND_LOGO_URL = DEFAULT_APP_ICON_MASKABLE_512;

/**
 * Returns an ordered, deduplicated list of circular red One More Scoop brand
 * logo URLs: prefers the custom Android Circle PWA icon saved in App Icon
 * Manager / Firestore (`appBranding.androidCircleIconUrl`), then custom
 * maskable icon, and falls back to the bundled full-bleed crimson-red & gold
 * "ONE MORE SCOOP · ICE CREAM" assets.
 */
export function resolveBrandCircleIconCandidates(
  settings?: Pick<StoreSettings, 'appBranding'> | null
): string[] {
  const branding = resolveAppBranding(settings);
  const rawList = [
    branding.androidCircleIconUrl || '',
    branding.iconMaskable512Url && branding.iconMaskable512Url !== DEFAULT_APP_ICON_MASKABLE_512
      ? branding.iconMaskable512Url
      : '',
    DEFAULT_APP_ICON_MASKABLE_512,
    DEFAULT_APP_ICON_URL,
    '/assets/aistudio/One_More_Scoop_Logo_App_6c5af35c.png',
  ];
  return Array.from(new Set(rawList.filter(Boolean)));
}

function toAbsoluteUrl(src: string): string {
  if (typeof window === 'undefined') return src;
  try {
    return new URL(src, window.location.origin).href;
  } catch {
    return src;
  }
}

function inferImageMimeType(url: string): string {
  const lower = url.toLowerCase().split('?')[0];
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  return 'image/png';
}

function buildShortName(name: string): string {
  const clean = name.trim();
  if (clean.length <= 12) return clean;
  if (/one more scoop/i.test(clean)) return 'OMS App';
  return clean.slice(0, 12).trim();
}

let activeManifestBlobUrl: string | null = null;
let lastAppliedSignature = '';

/**
 * Dynamically syncs `<link rel="apple-touch-icon">`, `<link rel="icon">`,
 * `<meta name="apple-mobile-web-app-title">`, and a Blob-URL `manifest.webmanifest`
 * so custom Admin-uploaded app icons appear directly on the user's home screen.
 */
export function syncDynamicPwaHeadAndManifest(branding: AppBrandingConfig): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  const icon192 = toAbsoluteUrl(
    branding.icon192Url || branding.iosSquircleIconUrl || branding.appIconUrl || DEFAULT_APP_ICON_192
  );
  const icon512 = toAbsoluteUrl(
    branding.icon512Url || branding.iosSquircleIconUrl || branding.appIconUrl || DEFAULT_APP_ICON_URL
  );
  const iconMaskable = toAbsoluteUrl(
    branding.iconMaskable512Url ||
      branding.androidCircleIconUrl ||
      branding.appIconUrl ||
      DEFAULT_APP_ICON_MASKABLE_512
  );
  const appleIcon = toAbsoluteUrl(
    branding.appleTouchIconUrl ||
      branding.iosSquircleIconUrl ||
      branding.appIconUrl ||
      DEFAULT_APPLE_TOUCH_ICON
  );

  const signature = JSON.stringify({
    name: branding.appName,
    desc: branding.appTagline,
    icon192,
    icon512,
    iconMaskable,
    appleIcon,
    updatedAtIso: branding.updatedAtIso || '',
  });
  if (signature === lastAppliedSignature) return;
  lastAppliedSignature = signature;

  // 1. Update Apple touch icon & iOS app title
  const appleLink = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
  if (appleLink) {
    appleLink.href = appleIcon;
  } else {
    const link = document.createElement('link');
    link.rel = 'apple-touch-icon';
    link.sizes = '180x180';
    link.href = appleIcon;
    document.head.appendChild(link);
  }

  const appleTitle = document.querySelector<HTMLMetaElement>(
    'meta[name="apple-mobile-web-app-title"]'
  );
  if (appleTitle) {
    appleTitle.content = branding.appName;
  }

  // 2. Update browser favicons
  const iconLinks = document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]');
  iconLinks.forEach((link) => {
    const type = (link.getAttribute('type') || '').toLowerCase();
    if (type === 'image/svg+xml') return;
    if (link.getAttribute('sizes') === '512x512') {
      link.href = icon512;
      link.type = inferImageMimeType(icon512);
    } else {
      link.href = icon192;
      link.type = inferImageMimeType(icon192);
    }
  });

  // 3. Build dynamic Blob-URL manifest.webmanifest whenever any branding or shape icon differs from default
  const hasCustomOverride =
    branding.appIconUrl !== DEFAULT_APP_ICON_URL ||
    Boolean(branding.iosSquircleIconUrl) ||
    Boolean(branding.androidCircleIconUrl) ||
    (Boolean(branding.icon192Url) && branding.icon192Url !== DEFAULT_APP_ICON_192) ||
    (Boolean(branding.icon512Url) && branding.icon512Url !== DEFAULT_APP_ICON_URL) ||
    (Boolean(branding.iconMaskable512Url) &&
      branding.iconMaskable512Url !== DEFAULT_APP_ICON_MASKABLE_512) ||
    (Boolean(branding.appleTouchIconUrl) &&
      branding.appleTouchIconUrl !== DEFAULT_APPLE_TOUCH_ICON) ||
    branding.appName !== DEFAULT_APP_BRANDING.appName ||
    branding.appTagline !== DEFAULT_APP_BRANDING.appTagline;

  const manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
  if (!manifestLink) return;

  if (!hasCustomOverride) {
    if (activeManifestBlobUrl) {
      URL.revokeObjectURL(activeManifestBlobUrl);
      activeManifestBlobUrl = null;
    }
    manifestLink.href = '/manifest.webmanifest';
    return;
  }

  const origin = window.location.origin;
  const manifestObj = {
    id: `${origin}/`,
    name: branding.appName,
    short_name: buildShortName(branding.appName),
    description: branding.appTagline,
    start_url: `${origin}/`,
    scope: `${origin}/`,
    display: 'standalone',
    orientation: 'any',
    theme_color: '#24262e',
    background_color: '#24262e',
    categories: ['books', 'food', 'lifestyle', 'shopping'],
    icons: [
      {
        src: icon192,
        sizes: '192x192',
        type: inferImageMimeType(icon192),
        purpose: 'any',
      },
      {
        src: icon512,
        sizes: '512x512',
        type: inferImageMimeType(icon512),
        purpose: 'any',
      },
      {
        src: iconMaskable,
        sizes: '512x512',
        type: inferImageMimeType(iconMaskable),
        purpose: 'maskable',
      },
    ],
  };

  try {
    const blob = new Blob([JSON.stringify(manifestObj, null, 2)], {
      type: 'application/manifest+json',
    });
    const nextUrl = URL.createObjectURL(blob);
    if (activeManifestBlobUrl) {
      URL.revokeObjectURL(activeManifestBlobUrl);
    }
    activeManifestBlobUrl = nextUrl;
    manifestLink.href = nextUrl;
  } catch {
    manifestLink.href = '/manifest.webmanifest';
  }
}

export interface GeneratedPwaIconAsset {
  key: 'icon192' | 'icon512' | 'maskable512' | 'appleTouch';
  filename: string;
  label: string;
  size: number;
  purpose: 'any' | 'maskable' | 'apple';
  blob: Blob;
  previewUrl: string;
  file: File;
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  const attempt = (url: string): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('load_error'));
      img.src = url;
    });

  return attempt(src).catch(() => {
    if (/^https?:\/\//i.test(src)) {
      const sep = src.includes('?') ? '&' : '?';
      return attempt(`${src}${sep}_pwa_cors=${Date.now()}`);
    }
    throw new Error(
      'Could not load image for resizing. If using an external URL, make sure it allows CORS or upload the file directly.'
    );
  }).catch(() => {
    throw new Error(
      'Could not load image for resizing. If using an external URL, make sure it allows CORS or upload the file directly.'
    );
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Canvas PNG export failed.'));
          return;
        }
        resolve(blob);
      },
      'image/png',
      1
    );
  });
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${clamp(r).toString(16).padStart(2, '0')}${clamp(g).toString(16).padStart(2, '0')}${clamp(b).toString(16).padStart(2, '0')}`;
}

function isDarkSlateOrBlack(r: number, g: number, b: number): boolean {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const sat = max === 0 ? 0 : (max - min) / max;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  // Never pick dark slate (#24262e) or near-black outer rim pixels as the icon backdrop
  return (lum < 0.24 && sat < 0.35) || lum < 0.08;
}

/**
 * Samples the outer edge/corner background color from an uploaded logo image.
 * Skips transparent pixels and dark slate/black artifacts, defaulting to rich
 * brand crimson `#b50b12` so generated icons always bleed cleanly edge-to-edge.
 */
function sampleLogoEdgeColor(img: HTMLImageElement): string {
  try {
    const sampleSize = 64;
    const c = document.createElement('canvas');
    c.width = sampleSize;
    c.height = sampleSize;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return DEFAULT_APP_ICON_BG_HEX;

    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const side = Math.min(iw, ih);
    const sx = Math.max(0, Math.round((iw - side) / 2));
    const sy = Math.max(0, Math.round((ih - side) / 2));
    ctx.drawImage(img, sx, sy, side, side, 0, 0, sampleSize, sampleSize);

    const { data } = ctx.getImageData(0, 0, sampleSize, sampleSize);

    const collectEdgeColors = (
      inset: number,
      skipBottomRight: boolean
    ): Array<[number, number, number]> => {
      const list: Array<[number, number, number]> = [];
      const minP = inset;
      const maxP = sampleSize - 1 - inset;
      for (let p = minP; p <= maxP; p += 1) {
        const coords: Array<[number, number]> = [
          [p, minP],
          [p, maxP],
          [minP, p],
          [maxP, p],
        ];
        for (const [x, y] of coords) {
          if (skipBottomRight && x > sampleSize * 0.8 && y > sampleSize * 0.8) continue;
          const idx = (y * sampleSize + x) * 4;
          if (data[idx + 3] < 220) continue;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          if (isDarkSlateOrBlack(r, g, b)) continue;
          list.push([r, g, b]);
        }
      }
      return list;
    };

    let samples = [...collectEdgeColors(1, true), ...collectEdgeColors(2, true)];
    if (samples.length < 16) {
      samples = [
        ...collectEdgeColors(4, true),
        ...collectEdgeColors(6, true),
        ...collectEdgeColors(8, true),
      ];
    }
    if (samples.length < 8) {
      return DEFAULT_APP_ICON_BG_HEX;
    }

    const rs = samples.map((s) => s[0]).sort((a, b) => a - b);
    const gs = samples.map((s) => s[1]).sort((a, b) => a - b);
    const bs = samples.map((s) => s[2]).sort((a, b) => a - b);
    const mid = Math.floor(samples.length / 2);
    return rgbToHex(rs[mid], gs[mid], bs[mid]);
  } catch {
    return DEFAULT_APP_ICON_BG_HEX;
  }
}

/**
 * Browser HTML5 `<canvas>` helper that auto-generates all 4 spec-compliant PWA
 * PNG icon sizes (`192×192`, `512×512`, `maskable 512×512`, and opaque `180×180`
 * Apple touch icon) edge-to-edge on the logo's sampled background color (default
 * rich brand crimson `#b50b12` — never black or dark slate `#24262e`).
 */
export async function generatePwaIconSizesFromSource(
  source: File | string,
  backgroundHex?: string,
  maskableSource?: File | string
): Promise<GeneratedPwaIconAsset[]> {
  let revokeInput: string | null = null;
  let revokeMaskable: string | null = null;

  const imgUrl =
    typeof source === 'string'
      ? source
      : (() => {
          const url = URL.createObjectURL(source);
          revokeInput = url;
          return url;
        })();

  const hasCustomMaskableSource = Boolean(maskableSource);
  const maskableImgUrl = maskableSource
    ? typeof maskableSource === 'string'
      ? maskableSource
      : (() => {
          const url = URL.createObjectURL(maskableSource);
          revokeMaskable = url;
          return url;
        })()
    : null;

  try {
    const img = await loadHtmlImage(imgUrl);
    const maskableImg = maskableImgUrl ? await loadHtmlImage(maskableImgUrl) : img;

    const normalizedOverride = (backgroundHex || '').trim().toLowerCase();
    const useExplicitOverride =
      Boolean(normalizedOverride) &&
      normalizedOverride !== '#24262e' &&
      normalizedOverride !== '#000000' &&
      normalizedOverride !== '#000';

    const primaryBgHex = useExplicitOverride
      ? backgroundHex!.trim()
      : sampleLogoEdgeColor(img);
    const maskableBgHex = useExplicitOverride
      ? backgroundHex!.trim()
      : sampleLogoEdgeColor(maskableImg);

    const specs: Array<{
      key: GeneratedPwaIconAsset['key'];
      filename: string;
      label: string;
      size: number;
      purpose: GeneratedPwaIconAsset['purpose'];
      innerScale: number;
      cornerRatio: number;
      useMaskableImg?: boolean;
    }> = [
      {
        key: 'icon192',
        filename: 'icon-192.png',
        label: 'Android / Browser (192×192)',
        size: 192,
        purpose: 'any',
        innerScale: 0.9,
        cornerRatio: 0,
      },
      {
        key: 'icon512',
        filename: 'icon-512.png',
        label: 'High-Res Splash (512×512)',
        size: 512,
        purpose: 'any',
        innerScale: 0.9,
        cornerRatio: 0,
      },
      {
        key: 'maskable512',
        filename: 'icon-maskable-512.png',
        label: 'Maskable Safe-Zone (512×512)',
        size: 512,
        purpose: 'maskable',
        // Full-bleed matching edge color (default #b50b12) with logo centered at 88% scale
        // so Android home-screen circular/squircle masks show zero dark outer border ring.
        innerScale: 0.88,
        cornerRatio: hasCustomMaskableSource ? 0.5 : 0,
        useMaskableImg: true,
      },
      {
        key: 'appleTouch',
        filename: 'apple-touch-icon.png',
        label: 'Apple iOS Opaque (180×180)',
        size: 180,
        purpose: 'apple',
        innerScale: 0.9,
        cornerRatio: 0,
      },
    ];

    const results: GeneratedPwaIconAsset[] = [];

    for (const spec of specs) {
      const targetImg = spec.useMaskableImg ? maskableImg : img;
      const canvasBg = spec.useMaskableImg ? maskableBgHex : primaryBgHex;
      const canvas = document.createElement('canvas');
      canvas.width = spec.size;
      canvas.height = spec.size;
      const ctx = canvas.getContext('2d', { alpha: spec.purpose !== 'apple' });
      if (!ctx) throw new Error('HTML5 Canvas 2D context is unavailable.');

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      // Full-bleed edge-to-edge fill matching the logo's background (never black/dark slate)
      ctx.fillStyle = canvasBg;
      ctx.fillRect(0, 0, spec.size, spec.size);

      const drawBox = Math.round(spec.size * spec.innerScale);
      const offset = Math.round((spec.size - drawBox) / 2);

      // Center-crop source image cleanly into a square
      const iw = targetImg.naturalWidth || targetImg.width;
      const ih = targetImg.naturalHeight || targetImg.height;
      const side = Math.min(iw, ih);
      const sx = Math.max(0, Math.round((iw - side) / 2));
      const sy = Math.max(0, Math.round((ih - side) / 2));

      ctx.save();
      if (spec.cornerRatio > 0) {
        drawRoundedRectPath(
          ctx,
          offset,
          offset,
          drawBox,
          drawBox,
          Math.round(drawBox * spec.cornerRatio)
        );
        ctx.clip();
      }
      ctx.drawImage(targetImg, sx, sy, side, side, offset, offset, drawBox, drawBox);
      ctx.restore();

      const blob = await canvasToPngBlob(canvas);
      const previewUrl = URL.createObjectURL(blob);
      const file = new File([blob], spec.filename, { type: 'image/png' });
      results.push({
        key: spec.key,
        filename: spec.filename,
        label: spec.label,
        size: spec.size,
        purpose: spec.purpose,
        blob,
        previewUrl,
        file,
      });
    }

    return results;
  } finally {
    if (revokeInput) URL.revokeObjectURL(revokeInput);
    if (revokeMaskable) URL.revokeObjectURL(revokeMaskable);
  }
}
