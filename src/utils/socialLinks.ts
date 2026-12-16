import { SocialChannel } from '../types/oms';

export type SocialPlatform = SocialChannel['platform'];

export function normalizeSocialUrl(
  rawUrl?: string,
  platform?: SocialPlatform | string,
  handle?: string
): string {
  const candidate = (rawUrl || '').trim();
  const handleClean = (handle || '').trim();
  const source = candidate || handleClean;
  if (!source) return '';

  // Direct mailto/tel or already http(s)
  if (/^https?:\/\//i.test(source)) {
    return source.replace(/\s+/g, '');
  }
  if (/^(wa\.me|instagram\.com|www\.instagram\.com|facebook\.com|www\.facebook\.com|fb\.com|youtube\.com|www\.youtube\.com|youtu\.be|maps\.app\.goo\.gl|g\.page|goo\.gl|google\.com|www\.google\.com)/i.test(source)) {
    return `https://${source.replace(/^\/+/, '')}`;
  }

  const plat = (platform || '').toLowerCase();
  if (plat.includes('whatsapp')) {
    const digits = source.replace(/[^\d]/g, '');
    if (digits.length >= 10) {
      const normalizedDigits = digits.length === 10 ? `91${digits}` : digits;
      return `https://wa.me/${normalizedDigits}`;
    }
  }

  const slug = source.replace(/^@+/, '').replace(/^\/+/, '');
  if (!slug) return '';

  if (plat.includes('instagram')) {
    return `https://instagram.com/${slug}`;
  }
  if (plat.includes('facebook')) {
    return `https://facebook.com/${slug}`;
  }
  if (plat.includes('youtube')) {
    return source.startsWith('@')
      ? `https://youtube.com/${source}`
      : `https://youtube.com/@${slug}`;
  }

  if (source.includes('.') && !source.includes(' ')) {
    return `https://${source}`;
  }

  return '';
}

export function extractDisplayDomain(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.hostname.replace(/^www\./, '') + (parsed.pathname !== '/' ? parsed.pathname : '');
  } catch {
    return url;
  }
}
