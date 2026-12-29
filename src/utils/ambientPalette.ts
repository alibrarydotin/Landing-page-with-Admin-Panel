import { WeddingInviteThemePreset } from '../types/weddingInvite';

export const INVITE_CSS_VARS = [
  '--oms-invite-primary',
  '--oms-invite-deep',
  '--oms-invite-accent',
  '--oms-invite-accent-soft',
  '--oms-invite-surface',
  '--oms-invite-surface-alt',
  '--oms-invite-ink',
  '--oms-invite-muted',
  '--oms-invite-glow',
] as const;

/** Writes the active ambient palette to root CSS custom properties for smooth 1200ms morphing. */
export function applyInviteAmbientCssVars(palette: WeddingInviteThemePreset): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--oms-invite-primary', palette.coverBg);
  root.style.setProperty('--oms-invite-deep', palette.coverBgDeep);
  root.style.setProperty('--oms-invite-accent', palette.accent);
  root.style.setProperty('--oms-invite-accent-soft', palette.accentSoft);
  root.style.setProperty('--oms-invite-surface', palette.surface);
  root.style.setProperty('--oms-invite-surface-alt', palette.surfaceAlt);
  root.style.setProperty('--oms-invite-ink', palette.ink);
  root.style.setProperty('--oms-invite-muted', palette.inkMuted);
  root.style.setProperty('--oms-invite-glow', `${palette.accent}52`);
}

/** Cleans up all invite CSS variables on unmount so zero color bleeds into other routes. */
export function resetInviteAmbientCssVars(): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  for (const v of INVITE_CSS_VARS) {
    root.style.removeProperty(v);
  }
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${clamp(r).toString(16).padStart(2, '0')}${clamp(g).toString(16).padStart(2, '0')}${clamp(b).toString(16).padStart(2, '0')}`;
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

const sampleCache = new Map<string, WeddingInviteThemePreset>();

/**
 * Lightweight offscreen <canvas> dominant palette extractor.
 * Safely falls back to `fallbackTheme` on CORS/tainted canvas/network errors.
 */
export async function sampleDominantAmbientPalette(
  imageUrl: string,
  fallbackTheme: WeddingInviteThemePreset
): Promise<WeddingInviteThemePreset> {
  if (!imageUrl || typeof document === 'undefined') return fallbackTheme;
  const cached = sampleCache.get(imageUrl);
  if (cached) return cached;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    let settled = false;

    const finish = (palette: WeddingInviteThemePreset) => {
      if (settled) return;
      settled = true;
      resolve(palette);
    };

    const timer = window.setTimeout(() => finish(fallbackTheme), 2200);

    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const size = 16;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(fallbackTheme);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        // Favor rich mid-tone chromatic pixels over pure white/black backgrounds
        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let weightSum = 0;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const sat = max === 0 ? 0 : (max - min) / max;
          const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

          if (lum < 0.08 || lum > 0.94) continue;
          const w = 0.25 + sat * 2.2;
          rSum += r * w;
          gSum += g * w;
          bSum += b * w;
          weightSum += w;
        }

        if (weightSum < 1) {
          finish(fallbackTheme);
          return;
        }

        const dom: [number, number, number] = [rSum / weightSum, gSum / weightSum, bSum / weightSum];
        // Build a cohesive royal luxury tint anchored toward deep velvet & warm parchment
        const primaryRgb = mixRgb(dom, [36, 16, 18], 0.42);
        const deepRgb = mixRgb(dom, [18, 9, 10], 0.72);
        const surfaceRgb = mixRgb(dom, [252, 246, 238], 0.91);
        const surfaceAltRgb = mixRgb(dom, [242, 232, 218], 0.85);
        const inkRgb = mixRgb(dom, [34, 18, 12], 0.84);
        const mutedRgb = mixRgb(dom, [104, 82, 70], 0.74);

        const derived: WeddingInviteThemePreset = {
          ...fallbackTheme,
          coverBg: rgbToHex(primaryRgb[0], primaryRgb[1], primaryRgb[2]),
          coverBgDeep: rgbToHex(deepRgb[0], deepRgb[1], deepRgb[2]),
          surface: rgbToHex(surfaceRgb[0], surfaceRgb[1], surfaceRgb[2]),
          surfaceAlt: rgbToHex(surfaceAltRgb[0], surfaceAltRgb[1], surfaceAltRgb[2]),
          ink: rgbToHex(inkRgb[0], inkRgb[1], inkRgb[2]),
          inkMuted: rgbToHex(mutedRgb[0], mutedRgb[1], mutedRgb[2]),
          swatchHex: rgbToHex(dom[0], dom[1], dom[2]),
        };

        sampleCache.set(imageUrl, derived);
        finish(derived);
      } catch {
        finish(fallbackTheme);
      }
    };

    img.onerror = () => {
      window.clearTimeout(timer);
      finish(fallbackTheme);
    };

    img.src = imageUrl;
  });
}

/** Extracts a YouTube video ID from standard watch/short/embed URLs, or returns null. */
export function parseYouTubeVideoId(rawUrl: string): string | null {
  const url = (rawUrl || '').trim();
  if (!url) return null;
  const patterns = [
    /(?:youtube\.com\/watch\?v=)([a-zA-Z0-9_-]{11})/,
    /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
  ];
  for (const re of patterns) {
    const match = url.match(re);
    if (match?.[1]) return match[1];
  }
  return null;
}

/** Heuristic: detect whether a pasted URL is a direct video file or YouTube video. */
export function isLikelyVideoUrl(rawUrl: string): boolean {
  const url = (rawUrl || '').trim().toLowerCase();
  if (!url) return false;
  if (parseYouTubeVideoId(url)) return true;
  return /\.(mp4|webm|mov|m4v)(\?|$|#)/.test(url) || url.includes('/video/upload/');
}
