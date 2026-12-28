export interface ParsedYouTubeVideo {
  videoId: string;
  watchUrl: string;
  embedUrl: string;
  thumbnailUrl: string;
}

const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

/**
 * Safely parses standard YouTube URLs (watch?v=, youtu.be/, shorts/, embed/, live/)
 * and returns a privacy-enhanced youtube-nocookie embed URL plus HQ thumbnail.
 * Returns null for invalid or non-YouTube URLs.
 */
export function parseYouTubeVideo(rawUrl?: string | null): ParsedYouTubeVideo | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let candidateId = '';

  try {
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const url = new URL(normalized);
    const host = url.hostname.replace(/^www\./i, '').toLowerCase();

    if (host === 'youtu.be') {
      candidateId = url.pathname.split('/').filter(Boolean)[0] || '';
    } else if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      if (url.pathname === '/watch') {
        candidateId = url.searchParams.get('v') || '';
      } else {
        const parts = url.pathname.split('/').filter(Boolean);
        if (
          parts.length >= 2 &&
          (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live' || parts[0] === 'v')
        ) {
          candidateId = parts[1];
        }
      }
    }
  } catch {
    return null;
  }

  candidateId = candidateId.slice(0, 11);
  if (!YOUTUBE_ID_REGEX.test(candidateId)) return null;

  return {
    videoId: candidateId,
    watchUrl: `https://www.youtube.com/watch?v=${candidateId}`,
    embedUrl: `https://www.youtube-nocookie.com/embed/${candidateId}?rel=0&modestbranding=1&cc_load_policy=0&iv_load_policy=3`,
    thumbnailUrl: `https://img.youtube.com/vi/${candidateId}/hqdefault.jpg`,
  };
}

export function buildCleanYouTubeEmbedUrl(
  videoId: string,
  options?: {
    autoplay?: boolean;
    mute?: boolean;
    loop?: boolean;
  }
): string {
  const safeId = (videoId || '').slice(0, 11);
  const autoplay = options?.autoplay ? '1' : '0';
  const mute = options?.mute ? '1' : '0';
  const params = new URLSearchParams({
    controls: '0',
    modestbranding: '1',
    rel: '0',
    showinfo: '0',
    cc_load_policy: '0',
    iv_load_policy: '3',
    playsinline: '1',
    disablekb: '1',
    fs: '0',
    enablejsapi: '1',
    autoplay,
    mute,
  });
  if (options?.loop !== false && YOUTUBE_ID_REGEX.test(safeId)) {
    params.set('loop', '1');
    params.set('playlist', safeId);
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    params.set('origin', window.location.origin);
  }
  return `https://www.youtube-nocookie.com/embed/${safeId}?${params.toString()}`;
}

