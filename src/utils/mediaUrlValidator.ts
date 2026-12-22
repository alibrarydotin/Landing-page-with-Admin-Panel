export type MediaUrlKind = 'image' | 'video';

export type MediaUrlValidationResult =
  | {
      ok: true;
      url: string;
      providerLabel: string;
    }
  | {
      ok: false;
      error: string;
    };

export function isGoogleDriveUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'drive.google.com' ||
      host.endsWith('.drive.google.com') ||
      host === 'docs.google.com' ||
      host === 'drive.usercontent.google.com'
    );
  } catch {
    return /(^|\/\/|\.)(drive|docs)\.google\.com(\/|$)/i.test(rawUrl);
  }
}

export function detectMediaProviderLabel(url: string): string {
  if (url.startsWith('/')) {
    return 'Site Public Folder';
  }
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (host.includes('res.cloudinary.com') || host.includes('cloudinary.com')) {
      return 'Cloudinary';
    }
    if (host.endsWith('.r2.dev') || host.includes('cloudflarestorage.com')) {
      return 'Cloudflare R2';
    }
    if (host.includes('ik.imagekit.io') || host.includes('imagekit.io')) {
      return 'ImageKit';
    }
    if (host.includes('i.ibb.co') || host.includes('imgbb.com')) {
      return 'ImgBB';
    }
    if (host.includes('postimages.org') || host.includes('postimg.cc')) {
      return 'Postimages';
    }
    if (host.includes('raw.githubusercontent.com') || host.includes('cdn.jsdelivr.net')) {
      return 'GitHub CDN';
    }
    return host.replace(/^www\./, '');
  } catch {
    return 'External URL';
  }
}

/**
 * Validates external HTTPS or local /public/ media URLs (Cloudinary, Cloudflare R2,
 * ImageKit, ImgBB, GitHub/Vercel static files, etc.) while explicitly rejecting
 * Google Drive share links and non-direct webpage video URLs.
 */
export function validateExternalMediaUrl(
  rawUrl: string,
  kind: MediaUrlKind = 'image'
): MediaUrlValidationResult {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return {
      ok: false,
      error:
        kind === 'video'
          ? 'Please paste a direct video URL (Cloudinary, Cloudflare R2, ImageKit or .mp4/.webm).'
          : 'Please paste an image URL (Cloudinary, Cloudflare R2, ImageKit or /images/...).',
    };
  }

  // Allow relative local assets served from Vercel / GitHub public/ folder
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || /\s/.test(trimmed)) {
      return {
        ok: false,
        error: 'Invalid local path. Example: /images/banner.webp',
      };
    }
    return { ok: true, url: trimmed, providerLabel: 'Site Public Folder' };
  }

  if (isGoogleDriveUrl(trimmed)) {
    return {
      ok: false,
      error: "Google Drive links aren't supported. Use Cloudinary, R2, ImageKit, or ImgBB.",
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      error: 'Enter a valid https:// URL or a local /images/... path.',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      ok: false,
      error: 'Only secure https:// URLs are allowed.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (kind === 'video') {
    if (
      host === 'youtube.com' ||
      host.endsWith('.youtube.com') ||
      host === 'youtu.be' ||
      host === 'vimeo.com' ||
      host.endsWith('.vimeo.com') ||
      host === 'instagram.com' ||
      host.endsWith('.instagram.com')
    ) {
      return {
        ok: false,
        error: 'Use a direct .mp4 / .webm video URL from Cloudinary, R2, or ImageKit.',
      };
    }
  }

  const providerLabel = detectMediaProviderLabel(parsed.toString());
  return {
    ok: true,
    url: parsed.toString(),
    providerLabel,
  };
}
