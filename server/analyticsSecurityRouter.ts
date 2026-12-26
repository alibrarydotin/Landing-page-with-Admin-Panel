import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response, type Router } from 'express';
import fs from 'fs';
import path from 'path';

export interface StaffAuthResult {
  ok: true;
  uid: string;
  email: string;
  role: string;
  isOwner: boolean;
}
export interface StaffAuthFailure {
  ok: false;
  status: number;
  error: string;
}

export type VerifyStaffFn = (req: Request) => Promise<StaffAuthResult | StaffAuthFailure>;

const IS_VERCEL = process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);
const DATA_DIR = path.resolve(IS_VERCEL ? '/tmp' : process.cwd(), '.tmp_analytics');
const ANALYTICS_FILE = path.join(DATA_DIR, 'traffic-analytics.json');
const MAX_DAYS_RETAINED = 90;
const MAX_TRACKED_PAGES = 120;
const MAX_TRACKED_CAMPAIGNS = 80;
const MAX_DAILY_VISITORS_STORED = 2000;
const ACTIVE_WINDOW_MS = 5 * 60 * 1000; // 5 minutes for live visitors
const HOSTING_ACTIVE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes for active hosting origins
const MAX_FIREWALL_ALERTS = 200;
const MAX_HOSTING_ORIGINS = 60;

export type HostingPlatformName =
  | 'AI Studio Dev (Cloud Run)'
  | 'AI Studio Preview (Cloud Run)'
  | 'Google Cloud Run'
  | 'Vercel'
  | 'Netlify'
  | 'Firebase Hosting'
  | 'GitHub Pages'
  | 'Localhost'
  | 'Custom Domain';

export function classifyHostingPlatform(rawHostOrOrigin: string): {
  host: string;
  platform: HostingPlatformName;
} {
  let host = rawHostOrOrigin.trim().toLowerCase();
  try {
    if (host.includes('://')) {
      host = new URL(host).host.toLowerCase();
    } else {
      host = host.split('/')[0];
    }
  } catch {
    host = host.split('/')[0];
  }
  host = host.replace(/[^a-z0-9.:-]/g, '').slice(0, 140) || 'unknown-host';
  const hostname = host.split(':')[0];

  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0') {
    return { host, platform: 'Localhost' };
  }
  if (hostname.startsWith('ais-dev-') && hostname.endsWith('.run.app')) {
    return { host, platform: 'AI Studio Dev (Cloud Run)' };
  }
  if (hostname.startsWith('ais-pre-') && hostname.endsWith('.run.app')) {
    return { host, platform: 'AI Studio Preview (Cloud Run)' };
  }
  if (hostname.endsWith('.run.app')) {
    return { host, platform: 'Google Cloud Run' };
  }
  if (hostname.endsWith('.vercel.app')) {
    return { host, platform: 'Vercel' };
  }
  if (hostname.endsWith('.netlify.app')) {
    return { host, platform: 'Netlify' };
  }
  if (hostname.endsWith('.web.app') || hostname.endsWith('.firebaseapp.com')) {
    return { host, platform: 'Firebase Hosting' };
  }
  if (hostname.endsWith('.github.io')) {
    return { host, platform: 'GitHub Pages' };
  }
  return { host, platform: 'Custom Domain' };
}

function getClientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  const raw = Array.isArray(xff) ? xff[0] : typeof xff === 'string' ? xff.split(',')[0] : '';
  const ip = (raw || req.socket.remoteAddress || 'unknown').trim();
  return ip.replace(/[^\w.:-]/g, '').slice(0, 64) || 'unknown';
}

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen);
}

function parseAllowedExternalOrigins(): Set<string> {
  const raw = String(process.env.ANALYTICS_ALLOWED_ORIGINS || '').trim();
  const out = new Set<string>();
  if (!raw) return out;
  for (const part of raw.split(',')) {
    const trimmed = part.trim().replace(/\/+$/, '');
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
        out.add(parsed.origin.toLowerCase());
      }
    } catch {
      // Ignore malformed origin entries
    }
  }
  return out;
}

const INGEST_PATHS = new Set([
  '/api/analytics/collect',
  '/api/hosting/heartbeat',
  '/api/firewall/report-event',
]);

function getIstDateKey(tsMs = Date.now()): string {
  // Format YYYY-MM-DD in Asia/Kolkata (IST)
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(tsMs));
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

function getIstHour(tsMs = Date.now()): number {
  const h = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    hour12: false,
  }).format(new Date(tsMs));
  const parsed = Number.parseInt(h, 10);
  if (!Number.isFinite(parsed)) return 0;
  return parsed % 24;
}

function isBotUserAgent(ua: string): boolean {
  if (!ua) return false;
  return /bot|crawl|spider|slurp|facebookexternalhit|whatsapp|headlesschrome|lighthouse|curl|wget|python-requests|go-http-client|uptime/i.test(
    ua
  );
}

function parseBrowserOs(ua: string): { browser: string; os: string } {
  const lower = ua.toLowerCase();
  let browser = 'Other';
  if (lower.includes('edg/')) browser = 'Edge';
  else if (lower.includes('opr/') || lower.includes('opera')) browser = 'Opera';
  else if (lower.includes('chrome/') && !lower.includes('edg/')) browser = 'Chrome';
  else if (lower.includes('safari/') && !lower.includes('chrome/')) browser = 'Safari';
  else if (lower.includes('firefox/')) browser = 'Firefox';

  let os = 'Other';
  if (lower.includes('android')) os = 'Android';
  else if (lower.includes('iphone') || lower.includes('ipad') || lower.includes('ipod')) os = 'iOS';
  else if (lower.includes('windows')) os = 'Windows';
  else if (lower.includes('mac os x') || lower.includes('macintosh')) os = 'macOS';
  else if (lower.includes('linux')) os = 'Linux';
  return { browser, os };
}

function classifyReferrer(rawRef: string, currentHost: string): string {
  if (!rawRef) return 'Direct';
  try {
    const parsed = new URL(rawRef);
    const refHost = parsed.hostname.toLowerCase();
    const cleanCurr = currentHost.split(':')[0].toLowerCase();
    if (!refHost || refHost === cleanCurr) return 'Direct';
    if (refHost.includes('google.')) return 'Google Search';
    if (refHost.includes('bing.')) return 'Bing Search';
    if (refHost.includes('instagram.')) return 'Instagram';
    if (refHost.includes('facebook.') || refHost.includes('fb.com') || refHost.includes('fb.me')) {
      return 'Facebook';
    }
    if (refHost.includes('whatsapp.') || refHost.includes('wa.me')) return 'WhatsApp';
    if (refHost.includes('youtube.') || refHost.includes('youtu.be')) return 'YouTube';
    if (refHost.includes('t.co') || refHost.includes('twitter.') || refHost.includes('x.com')) {
      return 'X / Twitter';
    }
    if (refHost.includes('linkedin.')) return 'LinkedIn';
    return refHost.replace(/^www\./, '').slice(0, 48);
  } catch {
    return 'Direct';
  }
}

function hashShort(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex').slice(0, 16);
}

type FirewallEventKind =
  | 'kill_switch'
  | 'read_only'
  | 'auto_cutoff'
  | 'rate_limit'
  | 'suspicious_probe'
  | 'auth_denied';

interface FirewallAlertEvent {
  id: string;
  eventType: FirewallEventKind;
  path: string;
  detail: string;
  ip: string;
  userAgent: string;
  count: number;
  timestampIso: string;
  lastSeenMs: number;
}

interface DailyTrafficBucket {
  dateKey: string;
  pageviews: number;
  adminViews: number;
  botHits: number;
  sessions: number;
  uniqueHashes: string[]; // capped at MAX_DAILY_VISITORS_STORED
  uniqueOverflow: number;
  conversions: number;
  devices: { mobile: number; desktop: number; tablet: number };
  sources: Record<string, number>;
  hourly: number[]; // 24 entries (IST)
}

interface PageStatBucket {
  path: string;
  title: string;
  zone: 'storefront' | 'admin';
  views: number;
  events: number;
  lastSeenIso: string;
}

interface CampaignStatBucket {
  key: string;
  source: string;
  medium: string;
  campaign: string;
  visits: number;
  conversions: number;
}

interface PersistedAnalyticsStore {
  version: number;
  startedAtIso: string;
  totals: {
    storefrontPageviews: number;
    adminPageviews: number;
    sessions: number;
    conversions: number;
    botHits: number;
  };
  days: Record<string, DailyTrafficBucket>;
  pages: Record<string, PageStatBucket>;
  sources: Record<string, number>;
  devices: { mobile: number; desktop: number; tablet: number };
  browsers: Record<string, number>;
  oses: Record<string, number>;
  events: Record<string, number>;
  campaigns: Record<string, CampaignStatBucket>;
  hosts: Record<string, number>;
}

interface LiveSessionEntry {
  sessionId: string;
  visitorHash: string;
  zone: 'storefront' | 'admin';
  path: string;
  device: 'mobile' | 'desktop' | 'tablet';
  source: string;
  host: string;
  platform: HostingPlatformName;
  lastSeenMs: number;
}

interface HostingOriginRecord {
  host: string;
  platform: HostingPlatformName;
  firstSeenIso: string;
  lastSeenIso: string;
  lastSeenMs: number;
  totalHits: number;
  activeSessionIds: Map<string, number>;
}

function createEmptyDailyBucket(dateKey: string): DailyTrafficBucket {
  return {
    dateKey,
    pageviews: 0,
    adminViews: 0,
    botHits: 0,
    sessions: 0,
    uniqueHashes: [],
    uniqueOverflow: 0,
    conversions: 0,
    devices: { mobile: 0, desktop: 0, tablet: 0 },
    sources: {},
    hourly: new Array<number>(24).fill(0),
  };
}

function createEmptyStore(): PersistedAnalyticsStore {
  return {
    version: 1,
    startedAtIso: new Date().toISOString(),
    totals: {
      storefrontPageviews: 0,
      adminPageviews: 0,
      sessions: 0,
      conversions: 0,
      botHits: 0,
    },
    days: {},
    pages: {},
    sources: {},
    devices: { mobile: 0, desktop: 0, tablet: 0 },
    browsers: {},
    oses: {},
    events: {},
    campaigns: {},
    hosts: {},
  };
}

function loadAnalyticsStore(): PersistedAnalyticsStore {
  try {
    if (fs.existsSync(ANALYTICS_FILE)) {
      const raw = fs.readFileSync(ANALYTICS_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedAnalyticsStore>;
      if (parsed && typeof parsed === 'object' && parsed.totals && parsed.days) {
        return {
          ...createEmptyStore(),
          ...parsed,
          totals: {
            storefrontPageviews: Number(parsed.totals.storefrontPageviews || 0),
            adminPageviews: Number(parsed.totals.adminPageviews || 0),
            sessions: Number(parsed.totals.sessions || 0),
            conversions: Number(parsed.totals.conversions || 0),
            botHits: Number(parsed.totals.botHits || 0),
          },
          devices: {
            mobile: Number(parsed.devices?.mobile || 0),
            desktop: Number(parsed.devices?.desktop || 0),
            tablet: Number(parsed.devices?.tablet || 0),
          },
        };
      }
    }
  } catch {
    // start fresh on corrupt file
  }
  return createEmptyStore();
}

const SUSPICIOUS_PROBE_REGEX =
  /(\/\.env|\/\.git|\/wp-admin|\/wp-login|\/xmlrpc\.php|\/phpmyadmin|\/config\.php|\/\.htaccess|\/vendor\/phpunit|\/eval-stdin|\.\.\/|%2e%2e|\/actuator|\/\.aws)/i;

const ALLOWED_FIREWALL_EVENTS = new Set<FirewallEventKind>([
  'kill_switch',
  'read_only',
  'auto_cutoff',
  'rate_limit',
  'suspicious_probe',
  'auth_denied',
]);

export function createAnalyticsSecurityController(verifyStaffRequest: VerifyStaffFn) {
  const serverBootMs = Date.now();
  const serverBootIso = new Date(serverBootMs).toISOString();
  let store: PersistedAnalyticsStore = loadAnalyticsStore();
  let saveTimer: ReturnType<typeof setTimeout> | null = null;

  const liveSessions = new Map<string, LiveSessionEntry>();
  const seenSessions = new Map<string, number>();
  const hostingOrigins = new Map<string, HostingOriginRecord>();
  const collectRateMap = new Map<string, { count: number; windowStartMs: number }>();

  // Firewall attack buffer & cumulative counters
  const firewallAlerts: FirewallAlertEvent[] = [];
  const alertReportRateMap = new Map<string, { count: number; windowStartMs: number }>();
  const cumulativeByType: Record<FirewallEventKind, number> = {
    kill_switch: 0,
    read_only: 0,
    auto_cutoff: 0,
    rate_limit: 0,
    suspicious_probe: 0,
    auth_denied: 0,
  };
  const attackHourly: number[] = new Array<number>(24).fill(0);
  let attackHourlyDateKey = getIstDateKey();

  const persistStoreNow = () => {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      // Prune days > MAX_DAYS_RETAINED
      const keys = Object.keys(store.days).sort();
      while (keys.length > MAX_DAYS_RETAINED) {
        const oldest = keys.shift();
        if (oldest) delete store.days[oldest];
      }
      const tmp = `${ANALYTICS_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(store), 'utf8');
      fs.renameSync(tmp, ANALYTICS_FILE);
    } catch {
      // ignore fs errors on read-only environments
    }
  };

  const scheduleSave = () => {
    if (saveTimer !== null) return;
    saveTimer = setTimeout(() => {
      saveTimer = null;
      persistStoreNow();
    }, 15_000);
  };

  const recordFirewallEvent = (params: {
    eventType: FirewallEventKind;
    path: string;
    detail: string;
    ip: string;
    userAgent: string;
  }) => {
    const now = Date.now();
    const iso = new Date(now).toISOString();
    const todayKey = getIstDateKey(now);
    if (todayKey !== attackHourlyDateKey) {
      attackHourlyDateKey = todayKey;
      attackHourly.fill(0);
    }
    attackHourly[getIstHour(now)] += 1;
    cumulativeByType[params.eventType] += 1;

    const existing = firewallAlerts.find(
      (e) =>
        e.ip === params.ip &&
        e.eventType === params.eventType &&
        e.path === params.path &&
        now - e.lastSeenMs <= 60_000
    );
    if (existing) {
      existing.count += 1;
      existing.detail = params.detail;
      existing.timestampIso = iso;
      existing.lastSeenMs = now;
    } else {
      firewallAlerts.unshift({
        id: `fw_${now}_${Math.random().toString(36).slice(2, 7)}`,
        eventType: params.eventType,
        path: params.path,
        detail: params.detail,
        ip: params.ip,
        userAgent: params.userAgent,
        count: 1,
        timestampIso: iso,
        lastSeenMs: now,
      });
      if (firewallAlerts.length > MAX_FIREWALL_ALERTS) {
        firewallAlerts.length = MAX_FIREWALL_ALERTS;
      }
    }
  };

  const registerHostingHit = (rawHostOrOrigin: string, sessionId?: string) => {
    const now = Date.now();
    const iso = new Date(now).toISOString();
    const { host, platform } = classifyHostingPlatform(rawHostOrOrigin);
    if (!host || host === 'unknown-host') return { host, platform };

    let rec = hostingOrigins.get(host);
    if (!rec) {
      if (hostingOrigins.size >= MAX_HOSTING_ORIGINS) {
        // drop oldest
        let oldestKey = '';
        let oldestMs = Infinity;
        for (const [k, v] of hostingOrigins) {
          if (v.lastSeenMs < oldestMs) {
            oldestMs = v.lastSeenMs;
            oldestKey = k;
          }
        }
        if (oldestKey) hostingOrigins.delete(oldestKey);
      }
      rec = {
        host,
        platform,
        firstSeenIso: iso,
        lastSeenIso: iso,
        lastSeenMs: now,
        totalHits: 0,
        activeSessionIds: new Map<string, number>(),
      };
      hostingOrigins.set(host, rec);
    }
    rec.lastSeenIso = iso;
    rec.lastSeenMs = now;
    rec.totalHits += 1;
    if (sessionId) {
      rec.activeSessionIds.set(sessionId, now);
    }
    // Prune stale sessions on this host
    if (rec.activeSessionIds.size > 200) {
      for (const [sid, ts] of rec.activeSessionIds) {
        if (now - ts > ACTIVE_WINDOW_MS) rec.activeSessionIds.delete(sid);
      }
    }
    return { host, platform };
  };

  const extractRequestHost = (req: Request): string => {
    const xfh = req.headers['x-forwarded-host'];
    const origin = req.headers.origin;
    const raw =
      (typeof origin === 'string' && origin.startsWith('http') ? origin : '') ||
      (Array.isArray(xfh) ? xfh[0] : typeof xfh === 'string' ? xfh.split(',')[0] : '') ||
      (typeof req.headers.host === 'string' ? req.headers.host : '');
    return raw.trim();
  };

  const getOrCreateDay = (dateKey: string): DailyTrafficBucket => {
    if (!store.days[dateKey]) {
      store.days[dateKey] = createEmptyDailyBucket(dateKey);
    }
    return store.days[dateKey];
  };

  // Middleware: observe hosting origins & catch classic exploit/scanner probes with zero Firestore cost
  const securityAndHostingMiddleware = (req: Request, res: Response, next: NextFunction) => {
    const reqPath = sanitizeText(req.path || req.originalUrl || '/', 140);
    const reqHost = extractRequestHost(req);
    if (reqHost) {
      registerHostingHit(reqHost);
    }

    if (SUSPICIOUS_PROBE_REGEX.test(req.originalUrl || '')) {
      recordFirewallEvent({
        eventType: 'suspicious_probe',
        path: reqPath,
        detail: `Blocked scanner/probe request (${req.method})`,
        ip: getClientIp(req),
        userAgent: sanitizeText(req.headers['user-agent'], 100),
      });
      res.status(404).type('text/plain').send('Not Found');
      return;
    }

    // Also record 401/403 denials on /api/* endpoints automatically for attack visibility
    if (reqPath.startsWith('/api/') && reqPath !== '/api/firewall/report-event') {
      res.on('finish', () => {
        if (res.statusCode === 401 || res.statusCode === 403) {
          recordFirewallEvent({
            eventType: 'auth_denied',
            path: reqPath,
            detail: `HTTP ${res.statusCode} denied (${req.method})`,
            ip: getClientIp(req),
            userAgent: sanitizeText(req.headers['user-agent'], 100),
          });
        }
      });
    }

    // Strict allowlisted CORS strictly for public telemetry/hosting/firewall POST ingest routes
    if (INGEST_PATHS.has(reqPath)) {
      const rawOrigin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
      if (rawOrigin) {
        let normalizedOrigin = '';
        let originHost = '';
        try {
          const parsed = new URL(rawOrigin);
          if (parsed.protocol === 'https:' || parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
            normalizedOrigin = parsed.origin.toLowerCase();
            originHost = parsed.host.toLowerCase();
          }
        } catch {
          normalizedOrigin = '';
        }
        const serverHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
          .split(',')[0]
          .trim()
          .toLowerCase();
        const allowList = parseAllowedExternalOrigins();
        const isAllowed =
          Boolean(normalizedOrigin) &&
          (originHost === serverHost || allowList.has(normalizedOrigin));

        if (isAllowed) {
          res.setHeader('Access-Control-Allow-Origin', normalizedOrigin);
          res.setHeader('Vary', 'Origin');
          res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
          res.setHeader('Access-Control-Max-Age', '600');
          if (req.method === 'OPTIONS') {
            res.status(204).end();
            return;
          }
        } else if (req.method === 'OPTIONS') {
          res.status(403).json({ ok: false, error: 'Origin not in ANALYTICS_ALLOWED_ORIGINS.' });
          return;
        }
      } else if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }

    next();
  };

  const checkRate = (
    map: Map<string, { count: number; windowStartMs: number }>,
    key: string,
    maxPerMin: number
  ): boolean => {
    const now = Date.now();
    if (map.size > 1000) {
      for (const [k, v] of map) {
        if (now - v.windowStartMs > 60_000) map.delete(k);
      }
    }
    const bucket = map.get(key);
    if (!bucket || now - bucket.windowStartMs > 60_000) {
      map.set(key, { count: 1, windowStartMs: now });
      return true;
    }
    if (bucket.count >= maxPerMin) return false;
    bucket.count += 1;
    return true;
  };

  const attachRoutes = (router: Router) => {
    // -------------------------------------------------------------
    // 1. Firewall Alert & Full Attack Report APIs (Zero Firestore!)
    // -------------------------------------------------------------
    router.post(
      '/api/firewall/report-event',
      express.json({ limit: '4kb' }),
      (req: Request, res: Response) => {
        try {
          const ip = getClientIp(req);
          if (!checkRate(alertReportRateMap, ip, 25)) {
            res.status(202).json({ ok: true, throttled: true });
            return;
          }
          const eventType = String(req.body?.eventType || '') as FirewallEventKind;
          if (!ALLOWED_FIREWALL_EVENTS.has(eventType)) {
            res.status(400).json({ ok: false, error: 'Invalid firewall eventType.' });
            return;
          }
          const safePath = sanitizeText(req.body?.path, 120) || '/';
          const safeDetail = sanitizeText(req.body?.detail, 200) || eventType;
          const safeUa = sanitizeText(req.headers['user-agent'], 100);
          recordFirewallEvent({ eventType, path: safePath, detail: safeDetail, ip, userAgent: safeUa });
          res.json({ ok: true });
        } catch {
          res.status(500).json({ ok: false, error: 'Failed to record firewall event.' });
        }
      }
    );

    const buildAttackReportPayload = () => {
      const ipMap = new Map<string, { ip: string; hits: number; lastEvent: FirewallEventKind; lastSeenIso: string }>();
      const pathMap = new Map<string, { path: string; hits: number; lastEvent: FirewallEventKind }>();
      let bufferTotal = 0;

      for (const item of firewallAlerts) {
        bufferTotal += item.count;
        const ipRec = ipMap.get(item.ip);
        if (!ipRec) {
          ipMap.set(item.ip, {
            ip: item.ip,
            hits: item.count,
            lastEvent: item.eventType,
            lastSeenIso: item.timestampIso,
          });
        } else {
          ipRec.hits += item.count;
          if (item.timestampIso > ipRec.lastSeenIso) {
            ipRec.lastSeenIso = item.timestampIso;
            ipRec.lastEvent = item.eventType;
          }
        }

        const pRec = pathMap.get(item.path);
        if (!pRec) {
          pathMap.set(item.path, { path: item.path, hits: item.count, lastEvent: item.eventType });
        } else {
          pRec.hits += item.count;
        }
      }

      const cumulativeTotal = Object.values(cumulativeByType).reduce((s, n) => s + n, 0);
      return {
        ok: true,
        alerts: firewallAlerts,
        totalBlocked: Math.max(bufferTotal, cumulativeTotal),
        bufferTotal,
        byType: { ...cumulativeByType },
        uniqueAttackingIps: ipMap.size,
        topIps: Array.from(ipMap.values()).sort((a, b) => b.hits - a.hits).slice(0, 10),
        topPaths: Array.from(pathMap.values()).sort((a, b) => b.hits - a.hits).slice(0, 10),
        hourlyAttackIst: [...attackHourly],
        hourlyDateKeyIst: attackHourlyDateKey,
        maxBuffer: MAX_FIREWALL_ALERTS,
        serverBootIso,
      };
    };

    router.get('/api/firewall/alerts', async (req: Request, res: Response) => {
      try {
        const authCheck = await verifyStaffRequest(req);
        if (!authCheck.ok) {
          res.status(authCheck.status).json({ ok: false, error: authCheck.error });
          return;
        }
        if (!authCheck.isOwner) {
          res.status(403).json({ ok: false, error: 'Store Owner access required.' });
          return;
        }
        res.json(buildAttackReportPayload());
      } catch (err) {
        console.error('Firewall alerts read error:', err);
        res.status(500).json({ ok: false, error: 'Failed to load firewall alerts.' });
      }
    });

    router.delete('/api/firewall/alerts', async (req: Request, res: Response) => {
      try {
        const authCheck = await verifyStaffRequest(req);
        if (!authCheck.ok) {
          res.status(authCheck.status).json({ ok: false, error: authCheck.error });
          return;
        }
        if (!authCheck.isOwner) {
          res.status(403).json({ ok: false, error: 'Store Owner access required.' });
          return;
        }
        firewallAlerts.length = 0;
        (Object.keys(cumulativeByType) as FirewallEventKind[]).forEach((k) => {
          cumulativeByType[k] = 0;
        });
        attackHourly.fill(0);
        res.json({ ok: true });
      } catch (err) {
        console.error('Firewall alerts clear error:', err);
        res.status(500).json({ ok: false, error: 'Failed to clear firewall alerts.' });
      }
    });

    // -------------------------------------------------------------
    // 2. Active Hosting & Platforms Monitor (Zero Firestore!)
    // -------------------------------------------------------------
    router.post(
      '/api/hosting/heartbeat',
      express.json({ limit: '2kb' }),
      (req: Request, res: Response) => {
        const ip = getClientIp(req);
        if (!checkRate(collectRateMap, `hb_${ip}`, 30)) {
          res.status(202).json({ ok: true, throttled: true });
          return;
        }
        const originHint = sanitizeText(req.body?.origin, 180) || extractRequestHost(req);
        const sessionId = sanitizeText(req.body?.sessionId, 64) || undefined;
        registerHostingHit(originHint, sessionId);
        res.json({ ok: true });
      }
    );

    router.get('/api/hosting/active', async (req: Request, res: Response) => {
      try {
        const authCheck = await verifyStaffRequest(req);
        if (!authCheck.ok) {
          res.status(authCheck.status).json({ ok: false, error: authCheck.error });
          return;
        }
        if (!authCheck.isOwner) {
          res.status(403).json({ ok: false, error: 'Store Owner access required.' });
          return;
        }
        const now = Date.now();
        const hosts = Array.from(hostingOrigins.values())
          .map((h) => {
            let activeSessions = 0;
            for (const [sid, ts] of h.activeSessionIds) {
              if (now - ts <= ACTIVE_WINDOW_MS) activeSessions += 1;
              else h.activeSessionIds.delete(sid);
            }
            const isActive = now - h.lastSeenMs <= HOSTING_ACTIVE_WINDOW_MS;
            return {
              host: h.host,
              platform: h.platform,
              firstSeenIso: h.firstSeenIso,
              lastSeenIso: h.lastSeenIso,
              activeSessions,
              totalHits: h.totalHits,
              isActive,
            };
          })
          .sort((a, b) => Number(b.isActive) - Number(a.isActive) || b.activeSessions - a.activeSessions || b.totalHits - a.totalHits);

        const activeHostingCount = hosts.filter((h) => h.isActive).length;
        const platformCounts: Record<string, number> = {};
        for (const h of hosts.filter((x) => x.isActive)) {
          platformCounts[h.platform] = (platformCounts[h.platform] || 0) + 1;
        }

        const serverHostRaw = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost');
        const serverClass = classifyHostingPlatform(serverHostRaw);

        const allowedOrigins = Array.from(parseAllowedExternalOrigins());
        res.json({
          ok: true,
          activeHostingCount,
          totalKnownHostings: hosts.length,
          platformCounts,
          hosts,
          allowedOriginsCount: allowedOrigins.length,
          serverRuntime: {
            host: serverClass.host,
            platform: serverClass.platform,
            nodeEnv: process.env.NODE_ENV || 'development',
            serviceName: process.env.K_SERVICE || process.env.VERCEL_PROJECT_ID || 'node-express',
            region: process.env.K_REVISION ? 'asia-east1 (Cloud Run)' : process.env.VERCEL_REGION || 'local',
            uptimeSeconds: Math.floor((now - serverBootMs) / 1000),
            bootedAtIso: serverBootIso,
          },
        });
      } catch (err) {
        console.error('Hosting active read error:', err);
        res.status(500).json({ ok: false, error: 'Failed to inspect active hostings.' });
      }
    });

    // -------------------------------------------------------------
    // 3. Live Website Traffic Analytics Engine (Zero Firestore!)
    // -------------------------------------------------------------
    router.post(
      '/api/analytics/collect',
      express.json({ limit: '4kb' }),
      (req: Request, res: Response) => {
        try {
          const ip = getClientIp(req);
          if (!checkRate(collectRateMap, `an_${ip}`, 90)) {
            res.status(202).json({ ok: true, throttled: true });
            return;
          }

          const now = Date.now();
          const dateKey = getIstDateKey(now);
          const hour = getIstHour(now);
          const ua = sanitizeText(req.headers['user-agent'], 220);
          const eventType = sanitizeText(req.body?.eventType, 20) || 'pageview';
          const zone: 'storefront' | 'admin' = req.body?.zone === 'admin' ? 'admin' : 'storefront';
          const pagePath = (sanitizeText(req.body?.path, 140) || '/').split('?')[0] || '/';
          const pageTitle = sanitizeText(req.body?.pageTitle, 100) || pagePath;
          const rawRef = sanitizeText(req.body?.referrer, 240);
          const originRaw = sanitizeText(req.body?.origin, 180) || extractRequestHost(req);
          const { host, platform } = registerHostingHit(
            originRaw,
            sanitizeText(req.body?.sessionId, 64) || undefined
          );
          const deviceRaw = sanitizeText(req.body?.device, 16);
          const device: 'mobile' | 'desktop' | 'tablet' =
            deviceRaw === 'mobile' || deviceRaw === 'tablet' ? deviceRaw : 'desktop';
          const visitorId = sanitizeText(req.body?.visitorId, 80) || `${ip}_${ua.slice(0, 24)}`;
          const sessionId = sanitizeText(req.body?.sessionId, 80) || `${visitorId}_${dateKey}`;
          const visitorHash = hashShort(visitorId);

          const day = getOrCreateDay(dateKey);

          if (isBotUserAgent(ua)) {
            store.totals.botHits += 1;
            day.botHits += 1;
            scheduleSave();
            res.json({ ok: true, bot: true });
            return;
          }

          const source = classifyReferrer(rawRef, host);
          const { browser, os } = parseBrowserOs(ua);

          // Update live active visitors map
          liveSessions.set(sessionId, {
            sessionId,
            visitorHash,
            zone,
            path: pagePath,
            device,
            source,
            host,
            platform,
            lastSeenMs: now,
          });
          if (liveSessions.size > 400) {
            for (const [k, v] of liveSessions) {
              if (now - v.lastSeenMs > ACTIVE_WINDOW_MS) liveSessions.delete(k);
            }
          }

          if (eventType === 'heartbeat') {
            res.json({ ok: true });
            return;
          }

          if (eventType === 'event') {
            const eventName = sanitizeText(req.body?.eventName, 60) || 'custom_event';
            store.events[eventName] = (store.events[eventName] || 0) + 1;
            const isConversion = /enquiry|order|whatsapp|cake_order|booking|lead|purchase/i.test(eventName);
            if (isConversion && zone === 'storefront') {
              store.totals.conversions += 1;
              day.conversions += 1;
            }
            const pageKey = `${zone}:${pagePath}`;
            if (store.pages[pageKey]) {
              store.pages[pageKey].events += 1;
            }
            scheduleSave();
            res.json({ ok: true });
            return;
          }

          // Pageview event
          if (zone === 'storefront') {
            store.totals.storefrontPageviews += 1;
            day.pageviews += 1;
            day.hourly[hour] += 1;
            day.devices[device] += 1;
            store.devices[device] += 1;
            day.sources[source] = (day.sources[source] || 0) + 1;
            store.sources[source] = (store.sources[source] || 0) + 1;
            store.browsers[browser] = (store.browsers[browser] || 0) + 1;
            store.oses[os] = (store.oses[os] || 0) + 1;
            store.hosts[host] = (store.hosts[host] || 0) + 1;

            // Unique visitor tracking per day
            if (!day.uniqueHashes.includes(visitorHash)) {
              if (day.uniqueHashes.length < MAX_DAILY_VISITORS_STORED) {
                day.uniqueHashes.push(visitorHash);
              } else {
                day.uniqueOverflow += 1;
              }
            }

            // Session counting (new session if not seen in last 30 mins)
            const lastSessMs = seenSessions.get(sessionId);
            if (!lastSessMs || now - lastSessMs > 30 * 60 * 1000) {
              store.totals.sessions += 1;
              day.sessions += 1;
            }
            seenSessions.set(sessionId, now);
            if (seenSessions.size > 1500) {
              for (const [k, ts] of seenSessions) {
                if (now - ts > 60 * 60 * 1000) seenSessions.delete(k);
              }
            }

            // UTM campaign attribution
            const utmSource = sanitizeText(req.body?.utmSource, 60);
            const utmMedium = sanitizeText(req.body?.utmMedium, 60);
            const utmCampaign = sanitizeText(req.body?.utmCampaign, 80);
            if (utmSource || utmCampaign) {
              const key = `${utmSource || 'direct'}|${utmMedium || 'none'}|${utmCampaign || 'general'}`;
              const existingCamp = store.campaigns[key];
              if (existingCamp) {
                existingCamp.visits += 1;
              } else if (Object.keys(store.campaigns).length < MAX_TRACKED_CAMPAIGNS) {
                store.campaigns[key] = {
                  key,
                  source: utmSource || 'direct',
                  medium: utmMedium || 'none',
                  campaign: utmCampaign || 'general',
                  visits: 1,
                  conversions: 0,
                };
              }
            }
          } else {
            store.totals.adminPageviews += 1;
            day.adminViews += 1;
          }

          // Track page stats
          const pageKey = `${zone}:${pagePath}`;
          const existingPage = store.pages[pageKey];
          if (existingPage) {
            existingPage.views += 1;
            existingPage.title = pageTitle;
            existingPage.lastSeenIso = new Date(now).toISOString();
          } else if (Object.keys(store.pages).length < MAX_TRACKED_PAGES) {
            store.pages[pageKey] = {
              path: pagePath,
              title: pageTitle,
              zone,
              views: 1,
              events: 0,
              lastSeenIso: new Date(now).toISOString(),
            };
          }

          scheduleSave();
          res.json({ ok: true });
        } catch {
          res.status(500).json({ ok: false, error: 'Failed to collect analytics event.' });
        }
      }
    );

    router.get('/api/analytics/summary', async (req: Request, res: Response) => {
      try {
        const authCheck = await verifyStaffRequest(req);
        if (!authCheck.ok) {
          res.status(authCheck.status).json({ ok: false, error: authCheck.error });
          return;
        }
        const range = String(req.query.range || '7d').toLowerCase();
        const scope = String(req.query.scope || 'storefront').toLowerCase() === 'all' ? 'all' : 'storefront';
        const now = Date.now();
        const todayKey = getIstDateKey(now);

        const numDays =
          range === 'today' ? 1 : range === '7d' ? 7 : range === '30d' ? 30 : range === '90d' ? 90 : 0;

        const trend: Array<{
          dateKey: string;
          pageviews: number;
          adminViews: number;
          uniqueVisitors: number;
          sessions: number;
          conversions: number;
          botHits: number;
        }> = [];

        const rangeUniqueSet = new Set<string>();
        let rangeOverflow = 0;
        let rangePageviews = 0;
        let rangeAdminViews = 0;
        let rangeSessions = 0;
        let rangeConversions = 0;
        let rangeBotHits = 0;
        const rangeSources: Record<string, number> = {};
        const rangeDevices = { mobile: 0, desktop: 0, tablet: 0 };

        if (numDays > 0) {
          for (let i = numDays - 1; i >= 0; i -= 1) {
            const dk = getIstDateKey(now - i * 86_400_000);
            const bucket = store.days[dk];
            const pv = bucket ? bucket.pageviews : 0;
            const av = bucket ? bucket.adminViews : 0;
            const uniq = bucket ? bucket.uniqueHashes.length + bucket.uniqueOverflow : 0;
            trend.push({
              dateKey: dk,
              pageviews: scope === 'all' ? pv + av : pv,
              adminViews: av,
              uniqueVisitors: uniq,
              sessions: bucket?.sessions || 0,
              conversions: bucket?.conversions || 0,
              botHits: bucket?.botHits || 0,
            });
            if (bucket) {
              rangePageviews += pv;
              rangeAdminViews += av;
              rangeSessions += bucket.sessions;
              rangeConversions += bucket.conversions;
              rangeBotHits += bucket.botHits;
              rangeOverflow += bucket.uniqueOverflow;
              bucket.uniqueHashes.forEach((h) => rangeUniqueSet.add(h));
              rangeDevices.mobile += bucket.devices.mobile;
              rangeDevices.desktop += bucket.devices.desktop;
              rangeDevices.tablet += bucket.devices.tablet;
              Object.entries(bucket.sources).forEach(([k, v]) => {
                rangeSources[k] = (rangeSources[k] || 0) + v;
              });
            }
          }
        } else {
          // All time
          const sortedKeys = Object.keys(store.days).sort();
          sortedKeys.forEach((dk) => {
            const bucket = store.days[dk];
            trend.push({
              dateKey: dk,
              pageviews: scope === 'all' ? bucket.pageviews + bucket.adminViews : bucket.pageviews,
              adminViews: bucket.adminViews,
              uniqueVisitors: bucket.uniqueHashes.length + bucket.uniqueOverflow,
              sessions: bucket.sessions,
              conversions: bucket.conversions,
              botHits: bucket.botHits,
            });
            rangePageviews += bucket.pageviews;
            rangeAdminViews += bucket.adminViews;
            rangeSessions += bucket.sessions;
            rangeConversions += bucket.conversions;
            rangeBotHits += bucket.botHits;
            rangeOverflow += bucket.uniqueOverflow;
            bucket.uniqueHashes.forEach((h) => rangeUniqueSet.add(h));
            rangeDevices.mobile += bucket.devices.mobile;
            rangeDevices.desktop += bucket.devices.desktop;
            rangeDevices.tablet += bucket.devices.tablet;
            Object.entries(bucket.sources).forEach(([k, v]) => {
              rangeSources[k] = (rangeSources[k] || 0) + v;
            });
          });
        }

        // Prune & gather live visitors
        const liveVisitors: Array<{
          zone: 'storefront' | 'admin';
          path: string;
          device: 'mobile' | 'desktop' | 'tablet';
          source: string;
          host: string;
          platform: HostingPlatformName;
          secondsAgo: number;
        }> = [];
        for (const [k, v] of liveSessions) {
          if (now - v.lastSeenMs > ACTIVE_WINDOW_MS) {
            liveSessions.delete(k);
            continue;
          }
          if (scope === 'storefront' && v.zone !== 'storefront') continue;
          liveVisitors.push({
            zone: v.zone,
            path: v.path,
            device: v.device,
            source: v.source,
            host: v.host,
            platform: v.platform,
            secondsAgo: Math.max(0, Math.round((now - v.lastSeenMs) / 1000)),
          });
        }
        liveVisitors.sort((a, b) => a.secondsAgo - b.secondsAgo);

        const todayBucket = store.days[todayKey] ?? createEmptyDailyBucket(todayKey);
        const topPages = Object.values(store.pages)
          .filter((p) => (scope === 'all' ? true : p.zone === 'storefront'))
          .sort((a, b) => b.views - a.views)
          .slice(0, 15);

        const sourceRows = Object.entries(rangeSources)
          .map(([source, views]) => ({ source, views }))
          .sort((a, b) => b.views - a.views);

        const browserRows = Object.entries(store.browsers)
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 8);

        const osRows = Object.entries(store.oses)
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 8);

        const hostRows = Object.entries(store.hosts)
          .map(([host, views]) => ({
            host,
            platform: classifyHostingPlatform(host).platform,
            views,
          }))
          .sort((a, b) => b.views - a.views)
          .slice(0, 10);

        const eventRows = Object.entries(store.events)
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 12);

        const campaignRows = Object.values(store.campaigns)
          .sort((a, b) => b.visits - a.visits)
          .slice(0, 12);

        const totalSelectedViews = scope === 'all' ? rangePageviews + rangeAdminViews : rangePageviews;
        const uniqueVisitors = rangeUniqueSet.size + rangeOverflow;

        res.json({
          ok: true,
          range,
          scope,
          todayKeyIst: todayKey,
          startedAtIso: store.startedAtIso,
          generatedAtIso: new Date(now).toISOString(),
          kpis: {
            liveVisitorsNow: liveVisitors.length,
            liveAllZones: liveSessions.size,
            pageviews: totalSelectedViews,
            storefrontPageviews: rangePageviews,
            adminPageviews: rangeAdminViews,
            uniqueVisitors,
            sessions: rangeSessions,
            avgPagesPerSession:
              rangeSessions > 0 ? Number((totalSelectedViews / rangeSessions).toFixed(2)) : 0,
            conversions: rangeConversions,
            botHits: rangeBotHits,
            allTimeStorefrontViews: store.totals.storefrontPageviews,
            allTimeAdminViews: store.totals.adminPageviews,
          },
          trend,
          todayHourlyIst: todayBucket.hourly,
          sources: sourceRows,
          devices: rangeDevices,
          browsers: browserRows,
          oses: osRows,
          topPages,
          hosts: hostRows,
          events: eventRows,
          campaigns: campaignRows,
          liveVisitors: liveVisitors.slice(0, 25),
        });
      } catch (err) {
        console.error('Analytics summary error:', err);
        res.status(500).json({ ok: false, error: 'Failed to load traffic analytics.' });
      }
    });

    router.post('/api/analytics/reset', async (req: Request, res: Response) => {
      try {
        const authCheck = await verifyStaffRequest(req);
        if (!authCheck.ok) {
          res.status(authCheck.status).json({ ok: false, error: authCheck.error });
          return;
        }
        if (!authCheck.isOwner) {
          res.status(403).json({ ok: false, error: 'Store Owner access required.' });
          return;
        }
        store = createEmptyStore();
        liveSessions.clear();
        seenSessions.clear();
        persistStoreNow();
        res.json({ ok: true });
      } catch (err) {
        console.error('Analytics reset error:', err);
        res.status(500).json({ ok: false, error: 'Failed to reset analytics.' });
      }
    });
  };

  return {
    securityAndHostingMiddleware,
    attachRoutes,
  };
}
