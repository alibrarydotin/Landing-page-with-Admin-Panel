import {
  StoreSettings,
  StorefrontServiceConfig,
  StorefrontServiceRouteKey,
} from '../types/oms';
import { StorefrontRoute } from '../types/storefront';

export const SUSPEND_REASON_PRESETS: string[] = [
  'Scheduled kitchen & blast-freezer servicing in progress.',
  'Temporary equipment maintenance — resuming freshly shortly.',
  'Heavy wedding & corporate event rush — online slots paused.',
  'Artisanal single-origin batch restocking underway.',
];

export const DEFAULT_STOREFRONT_SERVICES: StorefrontServiceConfig[] = [
  {
    id: 'svc-menu',
    name: 'Online Menu & Café Delivery',
    tagline:
      'Small-batch gelato scoops, warm Belgian waffles, cold coffee & artisanal pasta delivered chilled across Renukoot.',
    category: 'Core Storefront',
    routeKey: 'menu',
    status: 'active',
    suspendReason: 'Temporary freezer defrost & cold-chain calibration in progress.',
    resumeLabel: 'Resuming shortly',
    isBuiltIn: true,
  },
  {
    id: 'svc-cake-studio',
    name: 'Custom Cake Design & Lock Studio',
    tagline:
      'Upload any reference photo, inspect luxury ingredients & lock bespoke celebration cakes with #OMS code.',
    category: 'Celebration & Events',
    routeKey: 'cake-studio',
    status: 'active',
    suspendReason: 'Pastry oven maintenance underway — pre-locked #OMS orders remain on schedule.',
    resumeLabel: 'Next baking slot opens tomorrow morning',
    isBuiltIn: true,
  },
  {
    id: 'svc-gifts-decor',
    name: 'Party Decor Gallery & Curated Gift Studio',
    tagline:
      'Complete balloon arch backdrops, age-wise birthday hampers, student study kits & celebration bundles.',
    category: 'Celebration & Events',
    routeKey: 'gifts-decor',
    status: 'active',
    suspendReason: 'Fresh balloon arch & festive gift hamper inventory replenishing.',
    resumeLabel: 'Back online within a few hours',
    isBuiltIn: true,
  },
  {
    id: 'svc-catering',
    name: 'Live Event Catering & Gelato Carts',
    tagline:
      'Illuminated wedding gelato carts, waffle counters & full hospitality setup across Sonbhadra & Singrauli.',
    category: 'Celebration & Events',
    routeKey: 'catering',
    status: 'active',
    suspendReason: 'Catering event bookings are temporarily paused for fleet maintenance.',
    resumeLabel: 'Booking desk reopens tomorrow at 10:30 AM',
    isBuiltIn: true,
  },
  {
    id: 'svc-food-exhibition',
    name: 'Food Exhibition & Culinary Showcase',
    tagline:
      'Partner food stalls, guest master-chefs, live recipe voting & tasting arena registration.',
    category: 'Celebration & Events',
    routeKey: 'food-exhibition',
    status: 'active',
    suspendReason: 'Next culinary exhibition lineup is currently being curated.',
    resumeLabel: 'Next showcase schedule announces soon',
    isBuiltIn: true,
  },
  {
    id: 'svc-events',
    name: 'Celebration Events Gallery',
    tagline:
      'Browse recent Renukoot birthday, school carnival & reception dessert counter setups.',
    category: 'Celebration & Events',
    routeKey: 'events',
    status: 'active',
    suspendReason: 'Event gallery showcase is updating with new wedding reels.',
    resumeLabel: 'Back live shortly',
    isBuiltIn: true,
  },
  {
    id: 'svc-live-american-candies',
    name: 'Live "American Candies" Studio',
    tagline:
      'Watch our sugar artisans hand-pull, fold & slice glossy American hard candies and swirled ribbon drops LIVE on YouTube—pre-book warm, freshly poured jars for birthdays, return gifts & sweet cravings.',
    category: 'Upcoming Live Studio',
    routeKey: 'custom',
    status: 'coming-soon',
    suspendReason: 'Sugar pulling copper kettle setup in final tasting.',
    resumeAtIso: '',
    resumeLabel: 'Grand Premiere · Live Daily Batch @ 6:00 PM IST',
    youtubeUrl: 'https://www.youtube.com/@OneMoreScoopEvents',
    posterImageUrl: '/src/assets/images/event_party_decor_kit_1797146816747.jpg',
    preBookEnabled: true,
    batchPriceInr: 299,
    preBookUnitLabel: '250g Sealed Artisanal Candy Jar',
    highlightNote: '100% Pure Veg · Natural Fruit & Mint Pull · Custom Name Colours for Bulk Orders',
    isBuiltIn: true,
  },
];

export function resolveStorefrontServices(
  settings?: Pick<StoreSettings, 'storefrontServices'> | null
): StorefrontServiceConfig[] {
  const saved = settings?.storefrontServices;
  if (!Array.isArray(saved) || saved.length === 0) {
    return DEFAULT_STOREFRONT_SERVICES.map((svc) => ({ ...svc }));
  }

  const savedById = new Map(saved.map((svc) => [svc.id, svc]));
  const merged: StorefrontServiceConfig[] = saved.map((svc) => {
    const seed = DEFAULT_STOREFRONT_SERVICES.find((d) => d.id === svc.id);
    return seed ? { ...seed, ...svc, isBuiltIn: true } : { ...svc };
  });

  // Ensure any newly introduced built-in services (e.g. Live American Candies) appear seamlessly
  DEFAULT_STOREFRONT_SERVICES.forEach((seed) => {
    if (!savedById.has(seed.id)) {
      merged.push({ ...seed });
    }
  });

  return merged;
}

export function getServiceControlByRoute(
  services: StorefrontServiceConfig[],
  route: StorefrontRoute
): StorefrontServiceConfig | undefined {
  return services.find(
    (svc) => svc.routeKey !== 'custom' && (svc.routeKey as string) === route
  );
}

export function formatServiceResumeDisplay(
  svc: Pick<StorefrontServiceConfig, 'resumeAtIso' | 'resumeLabel'>
): string {
  const rawIso = (svc.resumeAtIso ?? '').trim();
  if (rawIso) {
    const parsed = new Date(rawIso);
    if (!Number.isNaN(parsed.getTime())) {
      const formatted = parsed.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
      return svc.resumeLabel?.trim()
        ? `${formatted} (${svc.resumeLabel.trim()})`
        : formatted;
    }
  }
  return svc.resumeLabel?.trim() || 'Resuming shortly — check back soon';
}

export type InlineMediaMode =
  | 'youtube-video'
  | 'youtube-channel-live'
  | 'youtube-playlist'
  | 'direct-video'
  | 'channel-handle-only'
  | 'none';

export interface ParsedYouTubeMedia {
  hasUrl: boolean;
  mode: InlineMediaMode;
  videoId: string | null;
  channelId: string | null;
  playlistId: string | null;
  embedUrl: string | null;
  autoplayEmbedUrl: string | null;
  fallbackUploadsEmbedUrl: string | null;
  thumbnailUrl: string | null;
  watchUrl: string;
}

export function parseYouTubeMedia(rawInput?: string): ParsedYouTubeMedia {
  let trimmed = (rawInput ?? '').trim();
  if (!trimmed) {
    return {
      hasUrl: false,
      mode: 'none',
      videoId: null,
      channelId: null,
      playlistId: null,
      embedUrl: null,
      autoplayEmbedUrl: null,
      fallbackUploadsEmbedUrl: null,
      thumbnailUrl: null,
      watchUrl: 'https://www.youtube.com/@OneMoreScoopEvents',
    };
  }

  // Extract src="..." if Admin pasted a full <iframe> snippet from YouTube Share -> Embed
  if (/<iframe/i.test(trimmed)) {
    const srcMatch = trimmed.match(/src=["']([^"']+)["']/i);
    if (srcMatch?.[1]) {
      trimmed = srcMatch[1].trim();
    }
  }

  // Direct MP4 / WebM / MOV / OGG video streams (e.g. Cloudinary / CDN camera feed)
  if (/^https?:\/\/.+\.(mp4|webm|mov|m4v|ogg)(\?.*)?$/i.test(trimmed)) {
    return {
      hasUrl: true,
      mode: 'direct-video',
      videoId: null,
      channelId: null,
      playlistId: null,
      embedUrl: trimmed,
      autoplayEmbedUrl: trimmed,
      fallbackUploadsEmbedUrl: null,
      thumbnailUrl: null,
      watchUrl: trimmed,
    };
  }

  // Direct 24-char Channel ID pasted without full URL (starts with UC)
  if (/^UC[a-zA-Z0-9_-]{20,24}$/.test(trimmed)) {
    const channelId = trimmed;
    const uploadsId = `UU${channelId.slice(2)}`;
    return {
      hasUrl: true,
      mode: 'youtube-channel-live',
      videoId: null,
      channelId,
      playlistId: uploadsId,
      embedUrl: `https://www.youtube.com/embed/live_stream?channel=${channelId}&rel=0&playsinline=1`,
      autoplayEmbedUrl: `https://www.youtube.com/embed/live_stream?channel=${channelId}&rel=0&playsinline=1&autoplay=1&mute=1`,
      fallbackUploadsEmbedUrl: `https://www.youtube.com/embed/videoseries?list=${uploadsId}&rel=0&playsinline=1`,
      thumbnailUrl: null,
      watchUrl: `https://www.youtube.com/channel/${channelId}/live`,
    };
  }

  // Direct 11-char YouTube Video ID pasted raw
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return {
      hasUrl: true,
      mode: 'youtube-video',
      videoId: trimmed,
      channelId: null,
      playlistId: null,
      embedUrl: `https://www.youtube.com/embed/${trimmed}?rel=0&modestbranding=1&playsinline=1`,
      autoplayEmbedUrl: `https://www.youtube.com/embed/${trimmed}?rel=0&modestbranding=1&playsinline=1&autoplay=1&mute=1`,
      fallbackUploadsEmbedUrl: null,
      thumbnailUrl: `https://img.youtube.com/vi/${trimmed}/hqdefault.jpg`,
      watchUrl: `https://www.youtube.com/watch?v=${trimmed}`,
    };
  }

  let normalized = trimmed;
  if (!/^https?:\/\//i.test(normalized)) {
    normalized = `https://${normalized}`;
  }

  let videoId: string | null = null;
  let channelId: string | null = null;
  let playlistId: string | null = null;

  try {
    const u = new URL(normalized);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') {
      const candidate = u.pathname.split('/').filter(Boolean)[0];
      if (candidate && /^[a-zA-Z0-9_-]{11}$/.test(candidate)) {
        videoId = candidate;
      }
    } else if (host.endsWith('youtube.com') || host === 'youtube-nocookie.com') {
      const vParam = u.searchParams.get('v');
      const listParam = u.searchParams.get('list');
      const channelParam = u.searchParams.get('channel');
      if (listParam && /^[a-zA-Z0-9_-]{12,48}$/.test(listParam)) {
        playlistId = listParam;
      }
      if (channelParam && /^UC[a-zA-Z0-9_-]{20,24}$/.test(channelParam)) {
        channelId = channelParam;
      }

      if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) {
        videoId = vParam;
      } else {
        const parts = u.pathname.split('/').filter(Boolean);
        const markerIdx = parts.findIndex((p) =>
          ['live', 'embed', 'shorts', 'v'].includes(p.toLowerCase())
        );
        if (markerIdx !== -1 && parts[markerIdx + 1]) {
          const candidate = parts[markerIdx + 1];
          if (/^[a-zA-Z0-9_-]{11}$/.test(candidate)) {
            videoId = candidate;
          }
        }
        const chIdx = parts.findIndex((p) => p.toLowerCase() === 'channel');
        if (chIdx !== -1 && parts[chIdx + 1] && /^UC[a-zA-Z0-9_-]{20,24}$/.test(parts[chIdx + 1])) {
          channelId = parts[chIdx + 1];
        }
      }
    }
  } catch {
    const match = normalized.match(
      /(?:youtu\.be\/|youtube\.com\/(?:watch\?.*v=|embed\/|live\/|shorts\/))([a-zA-Z0-9_-]{11})/
    );
    if (match?.[1]) {
      videoId = match[1];
    }
  }

  if (videoId) {
    return {
      hasUrl: true,
      mode: 'youtube-video',
      videoId,
      channelId,
      playlistId,
      embedUrl: `https://www.youtube.com/embed/${videoId}?rel=0&modestbranding=1&playsinline=1`,
      autoplayEmbedUrl: `https://www.youtube.com/embed/${videoId}?rel=0&modestbranding=1&playsinline=1&autoplay=1&mute=1`,
      fallbackUploadsEmbedUrl: null,
      thumbnailUrl: `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
      watchUrl: normalized,
    };
  }

  if (channelId) {
    const uploadsId = `UU${channelId.slice(2)}`;
    return {
      hasUrl: true,
      mode: 'youtube-channel-live',
      videoId: null,
      channelId,
      playlistId: uploadsId,
      embedUrl: `https://www.youtube.com/embed/live_stream?channel=${channelId}&rel=0&playsinline=1`,
      autoplayEmbedUrl: `https://www.youtube.com/embed/live_stream?channel=${channelId}&rel=0&playsinline=1&autoplay=1&mute=1`,
      fallbackUploadsEmbedUrl: `https://www.youtube.com/embed/videoseries?list=${uploadsId}&rel=0&playsinline=1`,
      thumbnailUrl: null,
      watchUrl: normalized,
    };
  }

  if (playlistId) {
    return {
      hasUrl: true,
      mode: 'youtube-playlist',
      videoId: null,
      channelId: null,
      playlistId,
      embedUrl: `https://www.youtube.com/embed/videoseries?list=${playlistId}&rel=0&playsinline=1`,
      autoplayEmbedUrl: `https://www.youtube.com/embed/videoseries?list=${playlistId}&rel=0&playsinline=1&autoplay=1&mute=1`,
      fallbackUploadsEmbedUrl: null,
      thumbnailUrl: null,
      watchUrl: normalized,
    };
  }

  return {
    hasUrl: true,
    mode: 'channel-handle-only',
    videoId: null,
    channelId: null,
    playlistId: null,
    embedUrl: null,
    autoplayEmbedUrl: null,
    fallbackUploadsEmbedUrl: null,
    thumbnailUrl: null,
    watchUrl: normalized,
  };
}

export function isRouteOrderingBlocked(
  services: StorefrontServiceConfig[],
  route: StorefrontServiceRouteKey
): StorefrontServiceConfig | undefined {
  return services.find(
    (svc) => svc.routeKey === route && svc.status === 'inactive'
  );
}
