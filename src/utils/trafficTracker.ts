/**
 * Lightweight zero-Firestore-cost client traffic & hosting origin tracker.
 * Sends compact beacons to `/api/analytics/collect` (persisted server-side)
 * and `/api/hosting/heartbeat` so live traffic and running hosting platforms
 * are recorded accurately with ZERO Firestore read/write consumption.
 */

const LS_VISITOR_ID = 'oms_analytics_vid_v1';
const SS_SESSION_ID = 'oms_analytics_sid_v1';
const SS_SESSION_TS = 'oms_analytics_sts_v1';
const SESSION_TIMEOUT_MS = 30 * 60 * 1000;

function randomId(prefix: string): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    }
  } catch {
    // fallback below
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function getVisitorId(): string {
  try {
    let vid = window.localStorage.getItem(LS_VISITOR_ID);
    if (!vid || vid.length < 6) {
      vid = randomId('v');
      window.localStorage.setItem(LS_VISITOR_ID, vid);
    }
    return vid;
  } catch {
    return randomId('vt');
  }
}

function getSessionId(): string {
  try {
    const now = Date.now();
    const prevTs = Number(window.sessionStorage.getItem(SS_SESSION_TS) || '0');
    let sid = window.sessionStorage.getItem(SS_SESSION_ID);
    if (!sid || sid.length < 6 || !prevTs || now - prevTs > SESSION_TIMEOUT_MS) {
      sid = randomId('s');
      window.sessionStorage.setItem(SS_SESSION_ID, sid);
    }
    window.sessionStorage.setItem(SS_SESSION_TS, String(now));
    return sid;
  } catch {
    return randomId('st');
  }
}

function detectDevice(): 'mobile' | 'tablet' | 'desktop' {
  const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
  if (w < 640) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

function getUtmParams(): { utmSource?: string; utmMedium?: string; utmCampaign?: string } {
  try {
    const params = new URLSearchParams(window.location.search);
    const utmSource = params.get('utm_source')?.trim() || undefined;
    const utmMedium = params.get('utm_medium')?.trim() || undefined;
    const utmCampaign = params.get('utm_campaign')?.trim() || undefined;
    return { utmSource, utmMedium, utmCampaign };
  } catch {
    return {};
  }
}

function resolveAnalyticsApiBase(): { base: string; isCrossOrigin: boolean } {
  const raw = String(import.meta.env.VITE_ANALYTICS_API_BASE || '').trim().replace(/\/+$/, '');
  if (!raw || typeof window === 'undefined') {
    return { base: '', isCrossOrigin: false };
  }
  try {
    const parsed = new URL(raw);
    if (
      parsed.protocol !== 'https:' &&
      parsed.hostname !== 'localhost' &&
      parsed.hostname !== '127.0.0.1'
    ) {
      return { base: '', isCrossOrigin: false };
    }
    const cleanBase = parsed.origin;
    const isCrossOrigin = cleanBase.toLowerCase() !== window.location.origin.toLowerCase();
    return { base: isCrossOrigin ? cleanBase : '', isCrossOrigin };
  } catch {
    return { base: '', isCrossOrigin: false };
  }
}

function postBeacon(path: string, payload: Record<string, unknown>): void {
  if (typeof window === 'undefined') return;
  try {
    const { base, isCrossOrigin } = resolveAnalyticsApiBase();
    const url = `${base}${path}`;
    const body = JSON.stringify(payload);
    if (
      !isCrossOrigin &&
      typeof navigator !== 'undefined' &&
      typeof navigator.sendBeacon === 'function'
    ) {
      const blob = new Blob([body], { type: 'application/json' });
      if (navigator.sendBeacon(url, blob)) return;
    }
    void fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
      mode: isCrossOrigin ? 'cors' : 'same-origin',
    }).catch(() => {
      // swallow network failures silently
    });
  } catch {
    // ignore beacon errors
  }
}

let lastTrackedPath = '';
let lastTrackedAt = 0;

export function trackPageView(params: {
  path: string;
  pageTitle?: string;
  zone: 'storefront' | 'admin';
}): void {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  const normalizedPath = (params.path || '/').slice(0, 140);
  // Dedupe rapid double-effects in dev StrictMode within 1.5s
  if (lastTrackedPath === `${params.zone}:${normalizedPath}` && now - lastTrackedAt < 1500) {
    return;
  }
  lastTrackedPath = `${params.zone}:${normalizedPath}`;
  lastTrackedAt = now;

  const utm = getUtmParams();
  postBeacon('/api/analytics/collect', {
    eventType: 'pageview',
    zone: params.zone,
    path: normalizedPath,
    pageTitle: (params.pageTitle || document.title || normalizedPath).slice(0, 100),
    referrer: document.referrer || '',
    origin: window.location.origin,
    device: detectDevice(),
    visitorId: getVisitorId(),
    sessionId: getSessionId(),
    ...utm,
  });
}

export function trackAnalyticsEvent(
  eventName: string,
  options?: { path?: string; zone?: 'storefront' | 'admin' }
): void {
  if (typeof window === 'undefined') return;
  postBeacon('/api/analytics/collect', {
    eventType: 'event',
    eventName: eventName.slice(0, 60),
    zone: options?.zone ?? 'storefront',
    path: (options?.path || window.location.pathname || '/').slice(0, 140),
    origin: window.location.origin,
    device: detectDevice(),
    visitorId: getVisitorId(),
    sessionId: getSessionId(),
  });
}

export function sendAnalyticsHeartbeat(zone: 'storefront' | 'admin', path: string): void {
  if (typeof window === 'undefined' || document.visibilityState !== 'visible') return;
  const sessionId = getSessionId();
  postBeacon('/api/analytics/collect', {
    eventType: 'heartbeat',
    zone,
    path: (path || '/').slice(0, 140),
    origin: window.location.origin,
    device: detectDevice(),
    visitorId: getVisitorId(),
    sessionId,
  });
}
