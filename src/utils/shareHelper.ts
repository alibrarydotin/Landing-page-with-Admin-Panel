import { DEFAULT_APP_ICON_URL } from './appBranding';

export const DEFAULT_BRAND_SHARE_TITLE =
  'One More Scoop — Royal Celebrations & Artisanal Creations';
export const DEFAULT_BRAND_SHARE_DESCRIPTION =
  'Explore our bespoke Digital Wedding Invitations, Royal Catering Menus, and Interactive Brochures.';
export const DEFAULT_DOCUMENT_TITLE =
  'One More Scoop — Artisanal Gelato, Luxury Catering & Digital Invitations';
export const DEFAULT_PUBLIC_SITE_URL =
  'https://landing-page-with-admin-panel.vercel.app';

/**
 * Returns the publicly accessible production origin for shared links.
 * Never leaks internal AI Studio preview domains (`ais-dev-*`, `*.run.app`) or `localhost`.
 */
export function getPublicShareOrigin(): string {
  const configured = (
    (typeof import.meta !== 'undefined' &&
      (import.meta as { env?: Record<string, string | undefined> }).env
        ?.VITE_PUBLIC_SITE_URL) ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');

  if (configured && /^https?:\/\//i.test(configured)) {
    return configured;
  }

  if (typeof window === 'undefined') {
    return DEFAULT_PUBLIC_SITE_URL;
  }

  const host = (window.location.hostname || '').toLowerCase();
  const isInternalHost =
    !host ||
    host.includes('ais-dev') ||
    host.includes('ais-pre') ||
    host.includes('run.app') ||
    host.includes('localhost') ||
    host === '127.0.0.1';

  return isInternalHost ? DEFAULT_PUBLIC_SITE_URL : window.location.origin;
}

/**
 * Converts a share URL or relative path into a public production HTTPS link,
 * swapping out internal preview/dev origins if present.
 */
export function toPublicShareUrl(rawUrl?: string | null): string {
  const publicOrigin = getPublicShareOrigin();
  const raw = (rawUrl || '').trim();
  if (!raw) return publicOrigin;

  try {
    const parsed = new URL(
      raw,
      typeof window !== 'undefined' ? window.location.origin : publicOrigin
    );
    const host = parsed.hostname.toLowerCase();
    const isInternalHost =
      !host ||
      host.includes('ais-dev') ||
      host.includes('ais-pre') ||
      host.includes('run.app') ||
      host.includes('localhost') ||
      host === '127.0.0.1';
    if (isInternalHost) {
      return `${publicOrigin}${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
    return parsed.href;
  } catch {
    return `${publicOrigin}${raw.startsWith('/') ? raw : `/${raw}`}`;
  }
}

export function toAbsoluteShareUrl(rawUrl?: string | null): string {
  const fallback = DEFAULT_APP_ICON_URL;
  const candidate = (rawUrl || '').trim() || fallback;
  if (typeof window === 'undefined') return candidate;
  try {
    return new URL(candidate, window.location.origin).href;
  } catch {
    return `${window.location.origin}${fallback}`;
  }
}

function upsertMetaTag(
  attr: 'property' | 'name',
  key: string,
  content: string
): void {
  if (typeof document === 'undefined') return;
  let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

/**
 * Dynamically updates document title, Open Graph, and Twitter Card tags with
 * clean customer-facing copy and absolute HTTPS/origin image URLs.
 */
export function syncDocumentSocialMeta(opts: {
  title: string;
  description: string;
  imageUrl?: string | null;
}): void {
  if (typeof document === 'undefined') return;
  const absImage = toAbsoluteShareUrl(opts.imageUrl || DEFAULT_APP_ICON_URL);
  document.title = opts.title;
  upsertMetaTag('name', 'description', opts.description);
  upsertMetaTag('property', 'og:site_name', 'One More Scoop');
  upsertMetaTag('property', 'og:title', opts.title);
  upsertMetaTag('property', 'og:description', opts.description);
  upsertMetaTag('property', 'og:image', absImage);
  upsertMetaTag('name', 'twitter:title', opts.title);
  upsertMetaTag('name', 'twitter:description', opts.description);
  upsertMetaTag('name', 'twitter:image', absImage);
}

export function resetDocumentSocialMeta(): void {
  syncDocumentSocialMeta({
    title: DEFAULT_DOCUMENT_TITLE,
    description: DEFAULT_BRAND_SHARE_DESCRIPTION,
    imageUrl: DEFAULT_APP_ICON_URL,
  });
}

function sanitizeShareFilename(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'one-more-scoop'
  );
}

async function fetchImageAsFile(
  urls: string[],
  baseFilename: string
): Promise<File | null> {
  if (typeof File === 'undefined' || typeof fetch === 'undefined') return null;

  for (const url of urls) {
    if (!url || /^(data|blob):/i.test(url)) continue;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    try {
      const res = await fetch(url, { mode: 'cors', signal: controller.signal });
      if (!res.ok) continue;
      const blob = await res.blob();
      if (!blob.type.startsWith('image/') || blob.size === 0) continue;
      const ext = blob.type.includes('jpeg')
        ? 'jpg'
        : blob.type.includes('webp')
          ? 'webp'
          : 'png';
      return new File([blob], `${sanitizeShareFilename(baseFilename)}.${ext}`, {
        type: blob.type,
      });
    } catch {
      // Ignore CORS/network errors and try next fallback URL
    } finally {
      window.clearTimeout(timer);
    }
  }
  return null;
}

export interface RichSharePayload {
  title: string;
  text: string;
  url: string;
  imageUrl?: string | null;
  filename?: string;
}

export type RichShareResult = 'shared' | 'copied' | 'cancelled' | 'whatsapp';

/**
 * Shares a link with an attached cover photo (or Red One More Scoop logo PNG)
 * via native Web Share API when supported, gracefully falling back to text-only
 * Web Share, clipboard copy, or WhatsApp share URL.
 */
export async function shareWithRichPreview(
  payload: RichSharePayload,
  opts?: { fallbackToWhatsApp?: boolean }
): Promise<RichShareResult> {
  const publicUrl = toPublicShareUrl(payload.url);
  const formattedCaptionWithUrl = `${payload.text.trim()}\n\n${publicUrl}`;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const candidates = Array.from(
      new Set(
        [
          payload.imageUrl ? toAbsoluteShareUrl(payload.imageUrl) : '',
          toAbsoluteShareUrl(DEFAULT_APP_ICON_URL),
        ].filter(Boolean)
      )
    );

    const imageFile = await fetchImageAsFile(
      candidates,
      payload.filename || payload.title
    );

    if (imageFile) {
      // Omit `url` alongside `files` so WhatsApp renders ONE unified bubble
      // (cover photo on top + greeting text & clickable link directly underneath).
      const withFile: ShareData = {
        title: payload.title,
        text: formattedCaptionWithUrl,
        files: [imageFile],
      };
      if (
        typeof navigator.canShare !== 'function' ||
        navigator.canShare(withFile)
      ) {
        try {
          await navigator.share(withFile);
          return 'shared';
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            return 'cancelled';
          }
          // Fall through to text-only share
        }
      }
    }

    try {
      await navigator.share({
        title: payload.title,
        text: formattedCaptionWithUrl,
      });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
    }
  }

  if (opts?.fallbackToWhatsApp) {
    const waHref = `https://wa.me/?text=${encodeURIComponent(formattedCaptionWithUrl)}`;
    const link = document.createElement('a');
    link.href = waHref;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    link.remove();
    return 'whatsapp';
  }

  try {
    await navigator.clipboard.writeText(formattedCaptionWithUrl);
    return 'copied';
  } catch {
    return 'cancelled';
  }
}

export function buildInviteShareCopy(params: {
  coupleTitle: string;
  weddingDateDisplay?: string;
  venueName?: string;
}): { title: string; text: string } {
  const details = [params.weddingDateDisplay, params.venueName]
    .map((v) => (v || '').trim())
    .filter(Boolean)
    .join(' · ');
  return {
    title: `${params.coupleTitle} — Wedding Invitation`,
    text: `You are warmly invited to celebrate the wedding of ${params.coupleTitle}!${
      details ? `\n${details}` : ''
    }\n\nOpen your interactive royal invitation by One More Scoop:`,
  };
}

export function buildBrochureShareCopy(params: {
  title: string;
  category?: string;
  pageNumber?: number;
}): { title: string; text: string } {
  const cleanTitle = params.title.replace(/\.(pdf|epub)$/i, '').replace(/_/g, ' ').trim();
  const pageHint = params.pageNumber && params.pageNumber > 1 ? ` (starting at page ${params.pageNumber})` : '';
  const categoryHint = params.category ? ` · ${params.category}` : '';
  return {
    title: `${cleanTitle} — One More Scoop`,
    text: `Explore "${cleanTitle}"${categoryHint} from One More Scoop${pageHint}:`,
  };
}
