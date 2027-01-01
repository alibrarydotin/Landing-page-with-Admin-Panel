import 'dotenv/config';
import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { createAttendanceRouter } from './server/attendanceRouter.js';
import { createAudiobookRouter } from './server/audiobookRouter.js';
import { createCakeStudioRouter } from './server/cakeStudioRouter.js';
import { createAnalyticsSecurityController } from './server/analyticsSecurityRouter.js';
import {
  allowLookupRequest,
  findExistingFileInConnectedClouds,
} from './server/vercel-api/_lib/cloudLookup.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseAppletConfig {
  apiKey?: string;
  projectId?: string;
  firestoreDatabaseId?: string;
  authDomain?: string;
  storageBucket?: string;
  appId?: string;
}

interface WhatsAppCloudConfig {
  token: string;
  phoneNumberId: string;
  templateName?: string;
  templateLang: string;
}

const DEFAULT_BOOTSTRAPPED_OWNERS = ['alibrary.in@gmail.com', 'hashcracker444@gmail.com'];
const BOOTSTRAPPED_OWNER_EMAILS = Array.from(
  new Set([
    ...DEFAULT_BOOTSTRAPPED_OWNERS,
    ...(process.env.FIREBASE_OWNER_EMAILS || '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  ])
);
const STAFF_ROLES = new Set(['Store Owner', 'Outlet Manager', 'Kitchen Lead', 'POS Cashier']);
const MAX_PDF_BYTES = 8 * 1024 * 1024; // 8 MB
const INVOICE_STORE_DIR = path.resolve(__dirname, '.tmp_invoices');
const INVOICE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const MAX_STORED_INVOICES = 400;
const TOKEN_REGEX = /^[A-Za-z0-9_-]{20,64}$/;

function ensureInvoiceStoreDir(): void {
  if (!fs.existsSync(INVOICE_STORE_DIR)) {
    fs.mkdirSync(INVOICE_STORE_DIR, { recursive: true });
  }
}

function pruneOldHostedInvoices(): void {
  try {
    ensureInvoiceStoreDir();
    const entries = fs
      .readdirSync(INVOICE_STORE_DIR)
      .filter((f) => f.endsWith('.pdf'))
      .map((f) => {
        const fullPath = path.join(INVOICE_STORE_DIR, f);
        const stat = fs.statSync(fullPath);
        return { file: f, fullPath, mtimeMs: stat.mtimeMs };
      })
      .sort((a, b) => b.mtimeMs - a.mtimeMs);

    const now = Date.now();
    entries.forEach((entry, index) => {
      if (index >= MAX_STORED_INVOICES || now - entry.mtimeMs > INVOICE_TTL_MS) {
        const token = entry.file.replace(/\.pdf$/, '');
        try {
          fs.unlinkSync(entry.fullPath);
        } catch {
          // ignore cleanup failure
        }
        try {
          fs.unlinkSync(path.join(INVOICE_STORE_DIR, `${token}.json`));
        } catch {
          // ignore cleanup failure
        }
      }
    });

    const printEntries = fs
      .readdirSync(INVOICE_STORE_DIR)
      .filter((f) => f.startsWith('print_') && f.endsWith('.png'))
      .map((f) => {
        const fullPath = path.join(INVOICE_STORE_DIR, f);
        const stat = fs.statSync(fullPath);
        return { file: f, fullPath, mtimeMs: stat.mtimeMs };
      })
      .sort((a, b) => b.mtimeMs - a.mtimeMs);

    const PRINT_TTL_MS = 6 * 60 * 60 * 1000;
    printEntries.forEach((entry, index) => {
      if (index >= 120 || now - entry.mtimeMs > PRINT_TTL_MS) {
        try {
          fs.unlinkSync(entry.fullPath);
        } catch {
          // ignore
        }
        try {
          fs.unlinkSync(entry.fullPath.replace(/\.png$/, '.json'));
        } catch {
          // ignore
        }
      }
    });
  } catch {
    // non-fatal cleanup error
  }
}

function loadFirebaseAppletConfig(): FirebaseAppletConfig {
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
    return JSON.parse(raw) as FirebaseAppletConfig;
  } catch {
    return {};
  }
}

const firebaseConfig = loadFirebaseAppletConfig();

function getWhatsAppConfig(): WhatsAppCloudConfig | null {
  const token = (process.env.WHATSAPP_CLOUD_TOKEN || '').trim();
  const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  if (!token || !phoneNumberId || !/^\d{5,25}$/.test(phoneNumberId)) {
    return null;
  }
  const templateName = (process.env.WHATSAPP_INVOICE_TEMPLATE_NAME || '').trim() || undefined;
  const templateLang = (process.env.WHATSAPP_INVOICE_TEMPLATE_LANG || 'en').trim() || 'en';
  return { token, phoneNumberId, templateName, templateLang };
}

function normalizeWhatsAppPhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return null;
}

function sanitizePdfFilename(raw: unknown): string {
  const base = typeof raw === 'string' ? path.basename(raw.trim()) : '';
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 110);
  if (!cleaned) return 'OneMoreScoop-A4-Invoice.pdf';
  return cleaned.toLowerCase().endsWith('.pdf') ? cleaned : `${cleaned}.pdf`;
}

function parseValidatedPdfPayload(rawBase64: unknown): { ok: true; buffer: Buffer } | { ok: false; error: string } {
  if (typeof rawBase64 !== 'string' || rawBase64.length < 100) {
    return { ok: false, error: 'Missing A4 PDF document payload.' };
  }
  const cleanBase64 = rawBase64.replace(/^data:application\/pdf;base64,/, '').trim();
  const pdfBuffer = Buffer.from(cleanBase64, 'base64');
  if (pdfBuffer.length < 100 || pdfBuffer.length > MAX_PDF_BYTES) {
    return { ok: false, error: 'A4 PDF file size is invalid (max 8 MB).' };
  }
  if (pdfBuffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
    return { ok: false, error: 'Invalid PDF document format.' };
  }
  return { ok: true, buffer: pdfBuffer };
}

function resolvePublicOrigin(req: Request): string {
  const forwardedHost = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
  const forwardedProto = (req.get('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
  const isLocalHost = /^(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(forwardedHost);

  if (forwardedHost && !isLocalHost) {
    return `${forwardedProto === 'http' ? 'http' : 'https'}://${forwardedHost}`;
  }

  const envAppUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (envAppUrl && /^https?:\/\//i.test(envAppUrl)) {
    return envAppUrl;
  }

  return `${forwardedProto}://${forwardedHost || 'localhost:3000'}`;
}

async function verifyStaffRequest(req: Request): Promise<
  | { ok: true; uid: string; email: string; role: string; isOwner: boolean }
  | { ok: false; status: number; error: string }
> {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const idToken = match?.[1]?.trim();
  if (!idToken) {
    return { ok: false, status: 401, error: 'Authentication required. Please sign in to the POS console.' };
  }

  const apiKey = (
    process.env.FIREBASE_API_KEY ||
    process.env.VITE_FIREBASE_API_KEY ||
    firebaseConfig.apiKey ||
    ''
  ).trim();
  const envProjectId = (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    ''
  ).trim();
  const projectId = (envProjectId || firebaseConfig.projectId || '').trim();
  const envDbId = (
    process.env.FIREBASE_DATABASE_ID ||
    process.env.VITE_FIREBASE_DATABASE_ID ||
    ''
  ).trim();
  const databaseId =
    envDbId ||
    (envProjectId && envProjectId !== firebaseConfig.projectId
      ? '(default)'
      : (firebaseConfig.firestoreDatabaseId || '(default)').trim());

  if (!apiKey || !projectId) {
    return { ok: false, status: 500, error: 'Firebase authentication configuration is unavailable on server.' };
  }

  // 1. Verify Firebase ID Token signature and validity via Identity Toolkit
  const lookupRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!lookupRes.ok) {
    return { ok: false, status: 401, error: 'Invalid or expired staff session. Please sign in again.' };
  }

  const lookupJson = (await lookupRes.json()) as {
    users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
  };
  const user = lookupJson.users?.[0];
  if (!user?.localId) {
    return { ok: false, status: 401, error: 'Unable to verify staff account.' };
  }

  const email = (user.email || '').trim().toLowerCase();
  if (BOOTSTRAPPED_OWNER_EMAILS.includes(email) && user.emailVerified) {
    return { ok: true, uid: user.localId, email, role: 'Store Owner', isOwner: true };
  }

  // 2. Confirm staff role from the caller's own Firestore user profile document
  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/users/${encodeURIComponent(user.localId)}`;
  const profileRes = await fetch(docUrl, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!profileRes.ok) {
    return { ok: false, status: 403, error: 'Only authorized POS staff can send invoices directly.' };
  }

  const profileJson = (await profileRes.json()) as {
    fields?: { role?: { stringValue?: string } };
  };
  const role = profileJson.fields?.role?.stringValue || '';
  if (!STAFF_ROLES.has(role)) {
    return { ok: false, status: 403, error: 'Staff permission required for direct WhatsApp billing.' };
  }

  return {
    ok: true,
    uid: user.localId,
    email,
    role,
    isOwner: role === 'Store Owner',
  };
}

// ---------------------------------------------------------------------------
// Universal Cloud Media Routing Helpers (Secrets strictly server-side only)
// ---------------------------------------------------------------------------
type ExternalMediaProviderId = 'cloudinary' | 'cloudflare-r2' | 'imagekit';

const MEDIA_UPLOADER_ROLES = new Set(['Store Owner', 'Outlet Manager']);
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']);
const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
const ALLOWED_DOC_MIMES = new Set(['application/pdf', 'application/epub+zip']);
const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB
const MAX_DOC_BYTES = 25 * 1024 * 1024; // 25 MB

function classifyMediaMime(mimeRaw: string): {
  ok: true;
  kind: 'image' | 'video' | 'document';
  maxBytes: number;
  ext: string;
} | { ok: false; error: string } {
  const mime = (mimeRaw || '').trim().toLowerCase().split(';')[0];
  if (ALLOWED_IMAGE_MIMES.has(mime)) {
    const ext =
      mime === 'image/png'
        ? '.png'
        : mime === 'image/webp'
          ? '.webp'
          : mime === 'image/svg+xml'
            ? '.svg'
            : '.jpg';
    return { ok: true, kind: 'image', maxBytes: MAX_IMAGE_BYTES, ext };
  }
  if (ALLOWED_VIDEO_MIMES.has(mime)) {
    const ext =
      mime === 'video/webm' ? '.webm' : mime === 'video/quicktime' ? '.mov' : '.mp4';
    return { ok: true, kind: 'video', maxBytes: MAX_VIDEO_BYTES, ext };
  }
  if (ALLOWED_DOC_MIMES.has(mime)) {
    return {
      ok: true,
      kind: 'document',
      maxBytes: MAX_DOC_BYTES,
      ext: mime === 'application/epub+zip' ? '.epub' : '.pdf',
    };
  }
  return {
    ok: false,
    error: 'Unsupported file type. Allowed: JPG, PNG, WEBP, SVG, MP4, WEBM, MOV, PDF, and EPUB.',
  };
}

function sanitizeMediaSegment(raw: unknown, fallback: string, maxLen = 84): string {
  const str = typeof raw === 'string' ? path.basename(raw.trim()) : '';
  const cleaned = str
    .toLowerCase()
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLen)
    .replace(/-+$/g, '');
  return cleaned || fallback;
}

function sanitizeMediaFolder(raw: unknown): string {
  const base = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  const withoutRoot = base
    .replace(/^\/+/, '')
    .replace(/^one-more-scoop\/+/i, '')
    .replace(/\/+$/, '');
  const parts = withoutRoot
    .split('/')
    .map((p) => p.replace(/[^a-z0-9_-]+/g, '-').replace(/-{2,}/g, '-').replace(/^-+|-+$/g, '').slice(0, 48))
    .filter((p) => Boolean(p) && p !== '.' && p !== '..')
    .slice(0, 4);
  return parts.length > 0 ? `one-more-scoop/${parts.join('/')}` : 'one-more-scoop/general';
}

function getEnvCaseInsensitive(canonicalName: string): string {
  const exact = (process.env[canonicalName] || '').trim();
  if (exact) return exact;
  const target = canonicalName.toLowerCase();
  for (const [key, value] of Object.entries(process.env)) {
    if (key.toLowerCase() === target && typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }
  return '';
}

function getCloudinaryEnv() {
  let cloudName =
    getEnvCaseInsensitive('CLOUDINARY_CLOUD_NAME') || getEnvCaseInsensitive('CLOUD_NAME');
  let apiKey = getEnvCaseInsensitive('CLOUDINARY_API_KEY');
  let apiSecret = getEnvCaseInsensitive('CLOUDINARY_API_SECRET');

  const rawRootKey = getEnvCaseInsensitive('CLOUDINARY_ROOT_KEY');
  const rawSecretKey = getEnvCaseInsensitive('CLOUDINARY_SECRET_KEY');
  const rawUrl = getEnvCaseInsensitive('CLOUDINARY_URL');

  const urlCandidate = [rawUrl, rawRootKey, rawSecretKey].find((v) =>
    v.startsWith('cloudinary://')
  );
  if (urlCandidate) {
    try {
      const parsed = new URL(urlCandidate);
      if (!cloudName && parsed.hostname) cloudName = decodeURIComponent(parsed.hostname).trim();
      if (!apiKey && parsed.username) apiKey = decodeURIComponent(parsed.username).trim();
      if (!apiSecret && parsed.password) apiSecret = decodeURIComponent(parsed.password).trim();
    } catch {
      // ignore malformed URL; missing checks below will report it
    }
  }

  if (!apiKey && rawRootKey && !rawRootKey.startsWith('cloudinary://')) {
    apiKey = rawRootKey;
  }
  if (!apiSecret && rawSecretKey && !rawSecretKey.startsWith('cloudinary://')) {
    apiSecret = rawSecretKey;
  }

  // Guard against accidental whitespace or path separators in cloudName;
  // Cloudinary cloud_name is strictly lowercase in API URLs.
  if (cloudName && !/^[a-zA-Z0-9_-]{2,80}$/.test(cloudName)) {
    cloudName = '';
  } else {
    cloudName = cloudName.toLowerCase();
  }

  const missing: string[] = [];
  if (!cloudName) missing.push('CLOUDINARY_CLOUD_NAME');
  if (!apiKey) missing.push('CLOUDINARY_API_KEY');
  if (!apiSecret) missing.push('CLOUDINARY_API_SECRET');
  return { configured: missing.length === 0, cloudName, apiKey, apiSecret, missing };
}

function getR2Env() {
  const accountId = getEnvCaseInsensitive('R2_ACCOUNT_ID');
  const accessKeyId = getEnvCaseInsensitive('R2_ACCESS_KEY_ID');
  const secretAccessKey = getEnvCaseInsensitive('R2_SECRET_ACCESS_KEY');
  const bucketName = getEnvCaseInsensitive('R2_BUCKET_NAME');
  const publicBaseUrl = getEnvCaseInsensitive('R2_PUBLIC_BASE_URL').replace(/\/+$/, '');
  const missing: string[] = [];
  if (!accountId) missing.push('R2_ACCOUNT_ID');
  if (!accessKeyId) missing.push('R2_ACCESS_KEY_ID');
  if (!secretAccessKey) missing.push('R2_SECRET_ACCESS_KEY');
  if (!bucketName) missing.push('R2_BUCKET_NAME');
  if (!publicBaseUrl) missing.push('R2_PUBLIC_BASE_URL');
  return {
    configured: missing.length === 0,
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    publicBaseUrl,
    missing,
  };
}

function getImageKitEnv() {
  const publicKey = getEnvCaseInsensitive('IMAGEKIT_PUBLIC_KEY');
  const privateKey = getEnvCaseInsensitive('IMAGEKIT_PRIVATE_KEY');
  const urlEndpoint = getEnvCaseInsensitive('IMAGEKIT_URL_ENDPOINT').replace(/\/+$/, '');
  const missing: string[] = [];
  if (!publicKey) missing.push('IMAGEKIT_PUBLIC_KEY');
  if (!privateKey) missing.push('IMAGEKIT_PRIVATE_KEY');
  return { configured: missing.length === 0, publicKey, privateKey, urlEndpoint, missing };
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function sha256HexServer(data: string): string {
  return crypto.createHash('sha256').update(data, 'utf8').digest('hex');
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (c) =>
    `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function buildR2PresignedUrl(params: {
  method: 'PUT' | 'DELETE';
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  objectKey: string;
  expiresInSec?: number;
}): { url: string; host: string; canonicalUri: string } {
  const host = `${params.accountId}.r2.cloudflarestorage.com`;
  const region = 'auto';
  const service = 's3';
  const expires = Math.max(60, Math.min(900, params.expiresInSec ?? 300));
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const scope = `${dateStamp}/${region}/${service}/aws4_request`;
  const canonicalUri = `/${encodeRfc3986(params.bucketName)}/${params.objectKey
    .split('/')
    .map(encodeRfc3986)
    .join('/')}`;

  const queryEntries: Array<[string, string]> = [
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', `${params.accessKeyId}/${scope}`],
    ['X-Amz-Date', amzDate],
    ['X-Amz-Expires', String(expires)],
    ['X-Amz-SignedHeaders', 'host'],
  ];
  queryEntries.sort((a, b) => a[0].localeCompare(b[0]));
  const canonicalQuery = queryEntries
    .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
    .join('&');

  const canonicalHeaders = `host:${host}\n`;
  const canonicalRequest = [
    params.method,
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    scope,
    sha256HexServer(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${params.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto
    .createHmac('sha256', kSigning)
    .update(stringToSign, 'utf8')
    .digest('hex');

  return {
    url: `https://${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`,
    host,
    canonicalUri,
  };
}

function isAllowedProviderPublicUrl(
  rawUrl: string,
  provider: ExternalMediaProviderId | 'google-bucket'
): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '169.254.169.254' ||
    host.endsWith('.local') ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    return false;
  }
  if (provider === 'cloudinary') {
    const cloud = getCloudinaryEnv().cloudName.toLowerCase();
    return host === 'res.cloudinary.com' && (!cloud || parsed.pathname.toLowerCase().startsWith(`/${cloud}/`));
  }
  if (provider === 'imagekit') {
    const endpoint = getImageKitEnv().urlEndpoint;
    if (endpoint) {
      try {
        return host === new URL(endpoint).hostname.toLowerCase();
      } catch {
        return false;
      }
    }
    return host === 'ik.imagekit.io';
  }
  if (provider === 'cloudflare-r2') {
    const base = getR2Env().publicBaseUrl;
    if (base) {
      try {
        return host === new URL(base).hostname.toLowerCase();
      } catch {
        return false;
      }
    }
    return host.endsWith('.r2.dev');
  }
  if (provider === 'google-bucket') {
    return host === 'firebasestorage.googleapis.com' || host === 'storage.googleapis.com';
  }
  return false;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  ensureInvoiceStoreDir();

  // Initialize zero-Firestore-cost Security Attack Report, Hosting Monitor & Live Traffic Analytics
  const analyticsSecurity = createAnalyticsSecurityController(async (req) => verifyStaffRequest(req));
  app.use(analyticsSecurity.securityAndHostingMiddleware);
  analyticsSecurity.attachRoutes(app);

  // Authoritative server clock for Open/Closed hours & scheduled closures (IST / Asia/Kolkata)
  app.get('/api/server-time', (_req: Request, res: Response) => {
    const nowMs = Date.now();
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.json({
      ok: true,
      nowMs,
      iso: new Date(nowMs).toISOString(),
      timezone: 'Asia/Kolkata',
      offsetMinutes: 330,
    });
  });

  // Health & WhatsApp Cloud API readiness status (never exposes secrets)
  app.get('/api/whatsapp/status', (_req: Request, res: Response) => {
    const cfg = getWhatsAppConfig();
    const webhookReady = Boolean((process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || '').trim());
    res.json({
      configured: Boolean(cfg),
      hasTemplate: Boolean(cfg?.templateName),
      webhookReady,
      mode: cfg ? 'direct-cloud-api' : 'instant-pdf-link',
    });
  });

  // Meta WhatsApp Cloud API Webhook Verification (GET /api/whatsapp/webhook)
  app.get('/api/whatsapp/webhook', (req: Request, res: Response) => {
    const expectedToken = (process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || '').trim();
    const mode = typeof req.query['hub.mode'] === 'string' ? req.query['hub.mode'] : '';
    const token = typeof req.query['hub.verify_token'] === 'string' ? req.query['hub.verify_token'] : '';
    const challenge = typeof req.query['hub.challenge'] === 'string' ? req.query['hub.challenge'] : '';

    if (!expectedToken) {
      res.status(503).send('WHATSAPP_WEBHOOK_VERIFY_TOKEN is not configured.');
      return;
    }

    const tokenBuf = Buffer.from(token);
    const expectedBuf = Buffer.from(expectedToken);
    const tokenMatches =
      tokenBuf.length === expectedBuf.length && crypto.timingSafeEqual(tokenBuf, expectedBuf);

    if (mode === 'subscribe' && tokenMatches && challenge) {
      res.status(200).type('text/plain').send(challenge);
      return;
    }

    res.status(403).send('Webhook verification failed.');
  });

  // Meta WhatsApp Cloud API Webhook Event Receiver (POST /api/whatsapp/webhook)
  app.post(
    '/api/whatsapp/webhook',
    express.raw({ type: 'application/json', limit: '2mb' }),
    (req: Request, res: Response) => {
      try {
        const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
        const appSecret = (process.env.WHATSAPP_APP_SECRET || '').trim();

        if (appSecret) {
          const signatureHeader = String(req.headers['x-hub-signature-256'] || '');
          const expectedSignature = `sha256=${crypto
            .createHmac('sha256', appSecret)
            .update(rawBody)
            .digest('hex')}`;
          const sigBuf = Buffer.from(signatureHeader);
          const expBuf = Buffer.from(expectedSignature);
          if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
            res.status(401).json({ ok: false, error: 'Invalid webhook signature.' });
            return;
          }
        }

        const payload = JSON.parse(rawBody.toString('utf8') || '{}') as {
          object?: string;
          entry?: Array<{
            changes?: Array<{
              field?: string;
              value?: {
                messages?: Array<{ id?: string; type?: string }>;
                statuses?: Array<{ id?: string; status?: string }>;
              };
            }>;
          }>;
        };

        if (payload.object !== 'whatsapp_business_account') {
          res.status(404).json({ ok: false });
          return;
        }

        // Acknowledge Meta webhook immediately within 20s timeout requirement
        res.status(200).json({ ok: true, received: true });
      } catch {
        res.status(400).json({ ok: false, error: 'Invalid webhook payload.' });
      }
    }
  );

  // Store generated A4 PDF invoice securely on server and return a direct HTTPS PDF link for 1-click WhatsApp dispatch & download
  app.post(
    '/api/invoices/host-pdf',
    express.json({ limit: '12mb' }),
    async (req: Request, res: Response) => {
      try {
        const authResult = await verifyStaffRequest(req);
        if (!authResult.ok) {
          res.status(authResult.status).json({ ok: false, error: authResult.error });
          return;
        }

        const body = req.body as {
          filename?: unknown;
          pdfBase64?: unknown;
        };

        const parsedPdf = parseValidatedPdfPayload(body?.pdfBase64);
        if (!parsedPdf.ok) {
          res.status(400).json({ ok: false, error: parsedPdf.error });
          return;
        }

        const filename = sanitizePdfFilename(body?.filename);
        const token = crypto.randomBytes(24).toString('base64url');

        ensureInvoiceStoreDir();
        fs.writeFileSync(path.join(INVOICE_STORE_DIR, `${token}.pdf`), parsedPdf.buffer);
        fs.writeFileSync(
          path.join(INVOICE_STORE_DIR, `${token}.json`),
          JSON.stringify({ filename, createdAt: Date.now() })
        );
        pruneOldHostedInvoices();

        const origin = resolvePublicOrigin(req);
        const encodedFilename = encodeURIComponent(filename);
        const pdfUrl = `${origin}/api/invoices/${token}/${encodedFilename}`;
        const downloadUrl = `${pdfUrl}?download=1`;

        res.json({
          ok: true,
          token,
          filename,
          pdfUrl,
          downloadUrl,
        });
      } catch (err) {
        console.error('Host A4 PDF invoice error:', err);
        res.status(500).json({
          ok: false,
          error: 'Unable to prepare hosted A4 PDF invoice link.',
        });
      }
    }
  );

  // Serve hosted A4 PDF invoice directly (inline preview or ?download=1 attachment)
  app.get('/api/invoices/:token/:filename', (req: Request, res: Response) => {
    const token = String(req.params.token || '').trim();
    if (!TOKEN_REGEX.test(token)) {
      res.status(400).send('Invalid invoice reference.');
      return;
    }

    const pdfPath = path.join(INVOICE_STORE_DIR, `${token}.pdf`);
    if (!fs.existsSync(pdfPath)) {
      res.status(404).send('This A4 invoice PDF link has expired or does not exist.');
      return;
    }

    let safeFilename = sanitizePdfFilename(req.params.filename);
    try {
      const metaPath = path.join(INVOICE_STORE_DIR, `${token}.json`);
      if (fs.existsSync(metaPath)) {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as { filename?: string };
        if (meta.filename) {
          safeFilename = sanitizePdfFilename(meta.filename);
        }
      }
    } catch {
      // fall back to sanitized URL filename
    }

    const disposition = req.query.download === '1' ? 'attachment' : 'inline';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${disposition}; filename="${safeFilename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.sendFile(pdfPath);
  });

  // Direct 1-click A4 PDF Invoice delivery to customer WhatsApp via Meta WhatsApp Cloud API (PDF document only — zero text)
  app.post(
    '/api/whatsapp/send-invoice-pdf',
    express.json({ limit: '12mb' }),
    async (req: Request, res: Response) => {
      try {
        const waCfg = getWhatsAppConfig();
        if (!waCfg) {
          res.status(503).json({
            configured: false,
            fallbackAllowed: true,
            error:
              'Direct WhatsApp Cloud API is not configured yet. Add WHATSAPP_CLOUD_TOKEN and WHATSAPP_PHONE_NUMBER_ID in Secrets.',
          });
          return;
        }

        const authResult = await verifyStaffRequest(req);
        if (!authResult.ok) {
          res.status(authResult.status).json({ configured: true, error: authResult.error });
          return;
        }

        const body = req.body as {
          phone?: unknown;
          filename?: unknown;
          pdfBase64?: unknown;
        };

        const recipientPhone = normalizeWhatsAppPhone(body?.phone);
        if (!recipientPhone) {
          res.status(400).json({ configured: true, error: 'Valid 10-digit WhatsApp mobile number is required.' });
          return;
        }

        const parsedPdf = parseValidatedPdfPayload(body?.pdfBase64);
        if (!parsedPdf.ok) {
          res.status(400).json({ configured: true, error: parsedPdf.error });
          return;
        }

        const filename = sanitizePdfFilename(body.filename);

        // Step 1: Upload A4 PDF binary directly to Meta WhatsApp Cloud Media API
        const formData = new FormData();
        formData.append('messaging_product', 'whatsapp');
        formData.append('type', 'application/pdf');
        formData.append(
          'file',
          new Blob([new Uint8Array(parsedPdf.buffer)], { type: 'application/pdf' }),
          filename
        );

        const mediaRes = await fetch(
          `https://graph.facebook.com/v21.0/${waCfg.phoneNumberId}/media`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${waCfg.token}`,
            },
            body: formData,
          }
        );

        const mediaJson = (await mediaRes.json()) as {
          id?: string;
          error?: { message?: string; code?: number };
        };

        if (!mediaRes.ok || !mediaJson.id) {
          res.status(502).json({
            configured: true,
            fallbackAllowed: true,
            error:
              mediaJson.error?.message ||
              'WhatsApp Cloud API rejected the A4 PDF media upload.',
          });
          return;
        }

        // Step 2: Send WhatsApp Document Message (uses approved Utility Document Template if configured, else direct document)
        const messagePayload = waCfg.templateName
          ? {
              messaging_product: 'whatsapp',
              recipient_type: 'individual',
              to: recipientPhone,
              type: 'template',
              template: {
                name: waCfg.templateName,
                language: { code: waCfg.templateLang },
                components: [
                  {
                    type: 'header',
                    parameters: [
                      {
                        type: 'document',
                        document: {
                          id: mediaJson.id,
                          filename,
                        },
                      },
                    ],
                  },
                ],
              },
            }
          : {
              messaging_product: 'whatsapp',
              recipient_type: 'individual',
              to: recipientPhone,
              type: 'document',
              document: {
                id: mediaJson.id,
                filename,
              },
            };

        const msgRes = await fetch(
          `https://graph.facebook.com/v21.0/${waCfg.phoneNumberId}/messages`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${waCfg.token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(messagePayload),
          }
        );

        const msgJson = (await msgRes.json()) as {
          messages?: Array<{ id?: string }>;
          error?: { message?: string; code?: number };
        };

        if (!msgRes.ok) {
          res.status(502).json({
            configured: true,
            fallbackAllowed: true,
            error:
              msgJson.error?.message ||
              'WhatsApp Cloud API could not deliver the A4 PDF bill to this number.',
          });
          return;
        }

        res.json({
          ok: true,
          configured: true,
          messageId: msgJson.messages?.[0]?.id || '',
          to: recipientPhone,
          filename,
        });
      } catch (err) {
        console.error('WhatsApp PDF dispatch error:', err);
        res.status(500).json({
          configured: true,
          fallbackAllowed: true,
          error: 'Unexpected error while dispatching A4 PDF on WhatsApp.',
        });
      }
    }
  );

  // Store & serve customer uploaded reference cake design photos securely (no paid AI API needed)
  const CAKE_DIR = path.resolve(__dirname, '.tmp_cake_designs');
  const CAKE_SUBMISSIONS_FILE = path.join(CAKE_DIR, 'submissions.json');
  const ensureCakeDir = () => {
    if (!fs.existsSync(CAKE_DIR)) {
      fs.mkdirSync(CAKE_DIR, { recursive: true });
    }
  };

  const CAKE_ORDER_FOLDER = 'Cake Design Order';

  const hasValidImageMagicBytes = (buf: Buffer, ext: 'png' | 'jpg' | 'webp'): boolean => {
    if (buf.length < 12) return false;
    if (ext === 'png') {
      return (
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47
      );
    }
    if (ext === 'jpg') {
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }
    if (ext === 'webp') {
      return (
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    }
    return false;
  };

  app.post(
    '/api/cake-designs/host-image',
    express.json({ limit: '4mb' }),
    async (req: Request, res: Response) => {
      try {
        const body = req.body as {
          dataUrl?: unknown;
          filename?: unknown;
          preferredProvider?: unknown;
        };
        const dataUrl = typeof body?.dataUrl === 'string' ? body.dataUrl.trim() : '';
        const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i);
        if (!match) {
          res.status(400).json({ ok: false, error: 'Please upload a valid PNG, JPG, or WEBP cake image.' });
          return;
        }
        const rawMime = match[1].toLowerCase();
        const mime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
        const ext: 'png' | 'jpg' | 'webp' = mime.includes('png')
          ? 'png'
          : mime.includes('webp')
            ? 'webp'
            : 'jpg';
        const imgBuffer = Buffer.from(match[2], 'base64');
        if (imgBuffer.length < 100 || imgBuffer.length > 3 * 1024 * 1024) {
          res.status(400).json({ ok: false, error: 'Cake image size must be under 3 MB.' });
          return;
        }
        if (!hasValidImageMagicBytes(imgBuffer, ext)) {
          res.status(400).json({ ok: false, error: 'File contents do not match a valid PNG, JPG, or WEBP image.' });
          return;
        }

        const rawStem = typeof body?.filename === 'string' ? body.filename : 'cake-ref';
        const cleanStem = rawStem
          .replace(/\.[^.]+$/, '')
          .replace(/[^a-zA-Z0-9_-]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 36) || 'cake-ref';
        const uniqueSuffix = `${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}`;
        const safeCloudFileName = `${cleanStem}-${uniqueSuffix}.${ext}`;

        const requestedProvider =
          typeof body?.preferredProvider === 'string'
            ? body.preferredProvider.trim().toLowerCase()
            : '';
        const candidateOrder: Array<'cloudinary' | 'imagekit' | 'cloudflare-r2'> = [];
        if (
          requestedProvider === 'cloudinary' ||
          requestedProvider === 'imagekit' ||
          requestedProvider === 'cloudflare-r2'
        ) {
          candidateOrder.push(requestedProvider);
        }
        // Policy: Customer Cake Order images -> Cloudinary FIRST
        for (const p of ['cloudinary', 'imagekit', 'cloudflare-r2'] as const) {
          if (!candidateOrder.includes(p)) candidateOrder.push(p);
        }

        // Silent Zero-Duplicate check across all connected cloud folders before uploading
        try {
          const existingCakeAsset = await findExistingFileInConnectedClouds({
            fileName: rawStem,
            mimeType: mime,
            preferredProvider: requestedProvider || 'cloudinary',
          });
          if (existingCakeAsset) {
            res.json({
              ok: true,
              imageUrl: existingCakeAsset.publicUrl,
              provider: existingCakeAsset.provider,
              folder: CAKE_ORDER_FOLDER,
            });
            return;
          }
        } catch {
          // Fail-safe: silently fall back to standard upload
        }

        for (const provider of candidateOrder) {
          if (provider === 'imagekit') {
            const env = getImageKitEnv();
            if (!env.configured) continue;
            try {
              const form = new FormData();
              form.append('file', new Blob([imgBuffer], { type: mime }), safeCloudFileName);
              form.append('fileName', safeCloudFileName);
              form.append('folder', `/${CAKE_ORDER_FOLDER}`);
              form.append('useUniqueFileName', 'false');
              const basicAuth = Buffer.from(`${env.privateKey}:`).toString('base64');
              const upRes = await fetch('https://upload.imagekit.io/api/v1/files/upload', {
                method: 'POST',
                headers: { Authorization: `Basic ${basicAuth}` },
                body: form,
              });
              const upJson = (await upRes.json().catch(() => ({}))) as { url?: string };
              if (upRes.ok && typeof upJson.url === 'string' && upJson.url.startsWith('https://')) {
                res.json({
                  ok: true,
                  imageUrl: upJson.url,
                  provider: 'imagekit',
                  folder: CAKE_ORDER_FOLDER,
                });
                return;
              }
            } catch (cloudErr) {
              console.error('ImageKit cake order upload failed, trying fallback:', cloudErr);
            }
          }

          if (provider === 'cloudinary') {
            const env = getCloudinaryEnv();
            if (!env.configured) continue;
            try {
              const timestamp = Math.floor(Date.now() / 1000);
              const publicId = `${cleanStem}-${uniqueSuffix}`;
              const signBase = `folder=${CAKE_ORDER_FOLDER}&public_id=${publicId}&timestamp=${timestamp}${env.apiSecret}`;
              const signature = crypto.createHash('sha1').update(signBase).digest('hex');

              const form = new FormData();
              form.append('file', `data:${mime};base64,${match[2]}`);
              form.append('api_key', env.apiKey);
              form.append('timestamp', String(timestamp));
              form.append('signature', signature);
              form.append('folder', CAKE_ORDER_FOLDER);
              form.append('public_id', publicId);

              const upRes = await fetch(
                `https://api.cloudinary.com/v1_1/${encodeURIComponent(env.cloudName)}/image/upload`,
                { method: 'POST', body: form }
              );
              const upJson = (await upRes.json().catch(() => ({}))) as { secure_url?: string };
              if (
                upRes.ok &&
                typeof upJson.secure_url === 'string' &&
                upJson.secure_url.startsWith('https://')
              ) {
                res.json({
                  ok: true,
                  imageUrl: upJson.secure_url,
                  provider: 'cloudinary',
                  folder: CAKE_ORDER_FOLDER,
                });
                return;
              }
            } catch (cloudErr) {
              console.error('Cloudinary cake order upload failed, trying fallback:', cloudErr);
            }
          }

          if (provider === 'cloudflare-r2') {
            const env = getR2Env();
            if (!env.configured) continue;
            try {
              const objectKey = `${CAKE_ORDER_FOLDER}/${safeCloudFileName}`;
              const signed = buildR2PresignedUrl({
                method: 'PUT',
                accountId: env.accountId,
                accessKeyId: env.accessKeyId,
                secretAccessKey: env.secretAccessKey,
                bucketName: env.bucketName,
                objectKey,
                expiresInSec: 300,
              });
              const upRes = await fetch(signed.url, {
                method: 'PUT',
                headers: { 'Content-Type': mime },
                body: imgBuffer,
              });
              if (upRes.ok) {
                const publicUrl = `${env.publicBaseUrl}/${objectKey
                  .split('/')
                  .map(encodeURIComponent)
                  .join('/')}`;
                res.json({
                  ok: true,
                  imageUrl: publicUrl,
                  provider: 'cloudflare-r2',
                  folder: CAKE_ORDER_FOLDER,
                });
                return;
              }
            } catch (cloudErr) {
              console.error('R2 cake order upload failed, trying fallback:', cloudErr);
            }
          }
        }

        // Fallback when no cloud provider credentials are configured
        ensureCakeDir();
        const token = crypto.randomBytes(16).toString('hex');
        const safeName = `cake_${token}.${ext}`;
        const destPath = path.resolve(CAKE_DIR, safeName);
        if (!destPath.startsWith(CAKE_DIR + path.sep)) {
          res.status(400).json({ ok: false, error: 'Invalid upload path.' });
          return;
        }
        fs.writeFileSync(destPath, imgBuffer);
        res.json({
          ok: true,
          imageUrl: `/api/cake-designs/image/${safeName}`,
          provider: 'local',
          folder: CAKE_ORDER_FOLDER,
        });
      } catch (err) {
        console.error('Cake reference image upload error:', err);
        res.status(500).json({ ok: false, error: 'Unable to save cake reference image.' });
      }
    }
  );

  app.get('/api/cake-designs/image/:filename', (req: Request, res: Response) => {
    const rawName = String(req.params.filename || '').trim();
    if (!/^cake_[a-f0-9]{16,64}\.(png|jpg|webp)$/i.test(rawName)) {
      res.status(400).send('Invalid cake image filename.');
      return;
    }
    const filePath = path.resolve(CAKE_DIR, rawName);
    if (!filePath.startsWith(CAKE_DIR + path.sep) || !fs.existsSync(filePath)) {
      res.status(404).send('Cake image not found.');
      return;
    }
    const ext = path.extname(rawName).toLowerCase();
    const mime =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(filePath);
  });

  app.get('/api/cake-designs/submissions', (_req: Request, res: Response) => {
    try {
      ensureCakeDir();
      if (!fs.existsSync(CAKE_SUBMISSIONS_FILE)) {
        res.json({ ok: true, designs: [] });
        return;
      }
      const raw = fs.readFileSync(CAKE_SUBMISSIONS_FILE, 'utf8');
      const parsed = JSON.parse(raw) as unknown[];
      res.json({ ok: true, designs: Array.isArray(parsed) ? parsed : [] });
    } catch {
      res.json({ ok: true, designs: [] });
    }
  });

  app.post(
    '/api/cake-designs/submissions',
    express.json({ limit: '4mb' }),
    (req: Request, res: Response) => {
      try {
        const body = req.body as { design?: Record<string, unknown> };
        const design = body?.design;
        if (!design || typeof design !== 'object' || typeof design.id !== 'string' || typeof design.lockCode !== 'string') {
          res.status(400).json({ ok: false, error: 'Invalid cake design payload.' });
          return;
        }
        ensureCakeDir();
        let existing: Array<Record<string, unknown>> = [];
        if (fs.existsSync(CAKE_SUBMISSIONS_FILE)) {
          try {
            const raw = JSON.parse(fs.readFileSync(CAKE_SUBMISSIONS_FILE, 'utf8'));
            if (Array.isArray(raw)) existing = raw;
          } catch {
            existing = [];
          }
        }
        const filtered = existing.filter((entry) => entry.id !== design.id && entry.lockCode !== design.lockCode);
        const nextList = [design, ...filtered].slice(0, 80);
        fs.writeFileSync(CAKE_SUBMISSIONS_FILE, JSON.stringify(nextList));
        res.json({ ok: true, design });
      } catch (err) {
        console.error('Cake design submission error:', err);
        res.status(500).json({ ok: false, error: 'Unable to save cake blueprint.' });
      }
    }
  );

  // Public Storefront Multi-Service Event Enquiry Inbox (Visitor Bridge -> Staff Inbox Sync)
  const PUBLIC_ENQUIRIES_FILE = path.join(CAKE_DIR, 'public_enquiries_inbox.json');

  const readPublicEnquiryInbox = (): Array<Record<string, unknown>> => {
    try {
      ensureCakeDir();
      if (!fs.existsSync(PUBLIC_ENQUIRIES_FILE)) return [];
      const parsed = JSON.parse(fs.readFileSync(PUBLIC_ENQUIRIES_FILE, 'utf8'));
      return Array.isArray(parsed) ? (parsed as Array<Record<string, unknown>>) : [];
    } catch {
      return [];
    }
  };

  app.post(
    '/api/enquiries/submit',
    express.json({ limit: '512kb' }),
    (req: Request, res: Response) => {
      try {
        const body = (req.body || {}) as Record<string, unknown>;
        const customerName = String(body.customerName || '').trim().slice(0, 120);
        const customerPhone = String(body.customerPhone || '').trim().slice(0, 30);
        const eventTitle = String(body.eventTitle || '').trim().slice(0, 160);
        if (customerName.length < 2 || customerPhone.length < 6 || eventTitle.length < 2) {
          res.status(400).json({
            ok: false,
            error: 'Customer name, valid mobile number, and event title are required.',
          });
          return;
        }
        const items = Array.isArray(body.items) ? body.items.slice(0, 60) : [];
        const nowIso = new Date().toISOString();
        const enquiry = {
          id:
            typeof body.id === 'string' && /^[a-zA-Z0-9_-]{4,80}$/.test(body.id)
              ? body.id
              : `enq_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
          enquiryCode: String(body.enquiryCode || `ENQ-${Math.floor(1000 + Math.random() * 9000)}`).slice(0, 40),
          source: 'storefront_basket',
          customerUid: String(body.customerUid || `guest_${crypto.randomBytes(4).toString('hex')}`).slice(0, 120),
          customerName,
          customerPhone,
          ...(body.customerEmail ? { customerEmail: String(body.customerEmail).trim().slice(0, 254) } : {}),
          eventTitle,
          eventType: String(body.eventType || 'Wedding').trim().slice(0, 80),
          eventStartDate: String(body.eventStartDate || nowIso.slice(0, 10)).slice(0, 40),
          venueText: String(body.venueText || 'Venue TBD').trim().slice(0, 240),
          estimatedGuestCount: Math.max(1, Math.min(100000, Number(body.estimatedGuestCount || 100))),
          items,
          estimatedTotalInr: Math.max(0, Number(body.estimatedTotalInr || 0)),
          notes: String(body.notes || '').trim().slice(0, 2000),
          status: 'New',
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
        };

        const existing = readPublicEnquiryInbox().filter((e) => e.id !== enquiry.id);
        fs.writeFileSync(PUBLIC_ENQUIRIES_FILE, JSON.stringify([enquiry, ...existing].slice(0, 200)));
        res.json({ ok: true, enquiry });
      } catch (err) {
        console.error('Public enquiry submit error:', err);
        res.status(500).json({ ok: false, error: 'Unable to submit enquiry.' });
      }
    }
  );

  app.get('/api/enquiries/public-inbox', async (req: Request, res: Response) => {
    const authCheck = await verifyStaffRequest(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    const enquiries = readPublicEnquiryInbox().filter((e) => !e._synced);
    res.json({ ok: true, enquiries });
  });

  app.post(
    '/api/enquiries/mark-synced',
    express.json({ limit: '128kb' }),
    async (req: Request, res: Response) => {
      const authCheck = await verifyStaffRequest(req);
      if (!authCheck.ok) {
        res.status(authCheck.status).json({ ok: false, error: authCheck.error });
        return;
      }
      const ids = Array.isArray((req.body as { ids?: unknown[] })?.ids)
        ? new Set((req.body as { ids: string[] }).ids)
        : new Set<string>();
      const existing = readPublicEnquiryInbox();
      const updated = existing.map((item) =>
        ids.has(String(item.id || '')) ? { ...item, _synced: true } : item
      );
      fs.writeFileSync(PUBLIC_ENQUIRIES_FILE, JSON.stringify(updated));
      res.json({ ok: true });
    }
  );

  // ---------------------------------------------------------------------------
  // Universal Cloud Media Routing API (Cloudinary, Cloudflare R2, ImageKit)
  // Private secrets remain strictly on the server; never returned to client.
  // ---------------------------------------------------------------------------
  app.get('/api/media/providers/status', async (req: Request, res: Response) => {
    const authCheck = await verifyStaffRequest(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    const cloud = getCloudinaryEnv();
    const r2 = getR2Env();
    const ik = getImageKitEnv();
    const gcsBucket = (
      process.env.VITE_FIREBASE_STORAGE_BUCKET ||
      process.env.FIREBASE_STORAGE_BUCKET ||
      ''
    ).trim();

    res.json({
      ok: true,
      canUpload: authCheck.isOwner || MEDIA_UPLOADER_ROLES.has(authCheck.role),
      canDelete: authCheck.isOwner,
      providers: [
        {
          id: 'cloudinary',
          name: 'Cloudinary',
          configured: cloud.configured,
          verifiedMode: cloud.configured ? 'Signed direct upload (SHA-1)' : 'Missing server secrets',
          missingEnvVars: cloud.missing,
          storageHint: 'Free tier: 25 GB credits/mo · Fast auto-optimization CDN',
          maxFileSizeMb: { image: 15, video: 100, document: 25 },
          publicHostHint: cloud.configured ? `res.cloudinary.com/${cloud.cloudName}` : '',
          optional: false,
        },
        {
          id: 'cloudflare-r2',
          name: 'Cloudflare R2',
          configured: r2.configured,
          verifiedMode: r2.configured ? 'AWS SigV4 presigned PUT (5 min)' : 'Missing server secrets',
          missingEnvVars: r2.missing,
          storageHint: 'Free tier: 10 GB storage + zero egress bandwidth fees',
          maxFileSizeMb: { image: 15, video: 100, document: 25 },
          publicHostHint: r2.configured ? r2.publicBaseUrl : '',
          optional: false,
        },
        {
          id: 'imagekit',
          name: 'ImageKit',
          configured: ik.configured,
          verifiedMode: ik.configured ? 'HMAC-SHA1 signed direct upload' : 'Missing server secrets',
          missingEnvVars: ik.missing,
          storageHint: 'Free tier: 20 GB bandwidth/mo · Real-time resize & WebP CDN',
          maxFileSizeMb: { image: 15, video: 100, document: 25 },
          publicHostHint: ik.configured ? (ik.urlEndpoint || 'ik.imagekit.io (auto from upload response)') : '',
          optional: false,
        },
        {
          id: 'google-bucket',
          name: 'Google Cloud Storage Bucket',
          configured: Boolean(gcsBucket),
          verifiedMode: gcsBucket
            ? 'Optional client SDK bucket (only when manually selected)'
            : 'Configured inside Admin Settings → Google Bucket card',
          missingEnvVars: gcsBucket ? [] : ['Google Bucket Settings (optional)'],
          storageHint: 'Optional Blaze Plan bucket — never auto-selected',
          maxFileSizeMb: { image: 15, video: 25, document: 25 },
          publicHostHint: gcsBucket,
          optional: true,
        },
      ],
    });
  });

  app.get('/api/media/imagekit-files', async (req: Request, res: Response) => {
    const authCheck = await verifyStaffRequest(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    const env = getImageKitEnv();
    if (!env.configured) {
      res.status(503).json({
        ok: false,
        error: 'ImageKit is not configured on the server.',
      });
      return;
    }
    try {
      const basicAuth = Buffer.from(`${env.privateKey}:`).toString('base64');
      const listRes = await fetch(
        'https://api.imagekit.io/v1/files?sort=DESC_CREATED&limit=100',
        { headers: { Authorization: `Basic ${basicAuth}` } }
      );
      const raw = (await listRes.json().catch(() => null)) as
        | Array<{
            fileId?: string;
            name?: string;
            filePath?: string;
            url?: string;
            size?: number;
            mime?: string;
            fileType?: string;
            width?: number;
            height?: number;
            createdAt?: string;
          }>
        | { message?: string }
        | null;

      if (!listRes.ok || !Array.isArray(raw)) {
        res.status(502).json({
          ok: false,
          error:
            (raw && !Array.isArray(raw) && raw.message) ||
            'Could not list files from ImageKit.',
        });
        return;
      }

      const files = raw
        .filter((f) => f && f.fileId && f.url && String(f.url).startsWith('https://'))
        .map((f) => {
          const mime = (f.mime || '').toLowerCase();
          const nameLower = (f.name || '').toLowerCase();
          const fileKind: 'image' | 'video' | 'document' =
            mime.startsWith('video/') || /\.(mp4|webm|mov)$/i.test(nameLower)
              ? 'video'
              : mime === 'application/pdf' ||
                  mime === 'application/epub+zip' ||
                  nameLower.endsWith('.pdf') ||
                  nameLower.endsWith('.epub')
                ? 'document'
                : 'image';
          const folderParts = String(f.filePath || '').split('/').filter(Boolean);
          const category =
            folderParts.length >= 3 && folderParts[0] === 'one-more-scoop'
              ? folderParts[1]
              : 'general';
          return {
            providerFileId: String(f.fileId),
            fileName: String(f.name || 'imagekit-file'),
            publicUrl: String(f.url),
            sizeBytes: Math.max(1, Number(f.size || 1)),
            mimeType:
              mime ||
              (fileKind === 'video'
                ? 'video/mp4'
                : fileKind === 'document'
                  ? nameLower.endsWith('.epub')
                    ? 'application/epub+zip'
                    : 'application/pdf'
                  : nameLower.endsWith('.png')
                    ? 'image/png'
                    : nameLower.endsWith('.webp')
                      ? 'image/webp'
                      : 'image/jpeg'),
            fileKind,
            category,
            width: typeof f.width === 'number' && f.width > 0 ? f.width : undefined,
            height: typeof f.height === 'number' && f.height > 0 ? f.height : undefined,
            createdAtIso: f.createdAt || new Date().toISOString(),
          };
        });

      res.json({ ok: true, files });
    } catch (err) {
      console.error('ImageKit list files error:', err);
      res.status(500).json({ ok: false, error: 'Failed to fetch files from ImageKit.' });
    }
  });

  app.get('/api/media/cloudinary-files', async (req: Request, res: Response) => {
    const authCheck = await verifyStaffRequest(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }
    const env = getCloudinaryEnv();
    if (!env.configured) {
      res.status(503).json({
        ok: false,
        error: `Cloudinary is not configured on the server. Missing: ${env.missing.join(', ')}.`,
      });
      return;
    }
    try {
      const basicAuth = Buffer.from(`${env.apiKey}:${env.apiSecret}`).toString('base64');
      const resourceTypes: Array<'image' | 'video' | 'raw'> = ['image', 'video', 'raw'];
      const results = await Promise.all(
        resourceTypes.map(async (rt) => {
          const url = `https://api.cloudinary.com/v1_1/${encodeURIComponent(env.cloudName)}/resources/${rt}?max_results=100`;
          const r = await fetch(url, { headers: { Authorization: `Basic ${basicAuth}` } });
          if (!r.ok) return [] as Array<Record<string, unknown>>;
          const json = (await r.json().catch(() => ({}))) as {
            resources?: Array<Record<string, unknown>>;
          };
          return Array.isArray(json.resources) ? json.resources : [];
        })
      );

      const isBuiltInSample = (publicId: string) => {
        const lower = publicId.toLowerCase();
        return (
          lower === 'sample' ||
          lower === 'main-sample' ||
          lower.startsWith('samples/') ||
          lower.startsWith('cld-sample')
        );
      };

      const files = results
        .flat()
        .filter((f) => {
          const pid = String(f.public_id || '');
          const secureUrl = String(f.secure_url || '');
          return Boolean(pid) && secureUrl.startsWith('https://') && !isBuiltInSample(pid);
        })
        .map((f) => {
          const publicId = String(f.public_id || '');
          const rtRaw = String(f.resource_type || 'image');
          const resourceType: 'image' | 'video' | 'raw' =
            rtRaw === 'video' ? 'video' : rtRaw === 'raw' ? 'raw' : 'image';
          const format = String(f.format || '').toLowerCase();
          const fileKind: 'image' | 'video' | 'document' =
            resourceType === 'video' ? 'video' : resourceType === 'raw' ? 'document' : 'image';
          const parts = publicId.split('/').filter(Boolean);
          const rawName = parts[parts.length - 1] || 'cloudinary-file';
          const fileName =
            format && !rawName.toLowerCase().endsWith(`.${format}`)
              ? `${rawName}.${format}`
              : rawName;
          const folderParts = String(f.asset_folder || f.folder || '')
            .split('/')
            .filter(Boolean);
          const category =
            folderParts.length >= 2 && folderParts[0] === 'one-more-scoop'
              ? folderParts[1]
              : parts.length >= 3 && parts[0] === 'one-more-scoop'
                ? parts[1]
                : 'general';
          const mimeType =
            fileKind === 'video'
              ? format === 'webm'
                ? 'video/webm'
                : format === 'mov'
                  ? 'video/quicktime'
                  : 'video/mp4'
              : fileKind === 'document'
                ? format === 'epub' || rawName.toLowerCase().endsWith('.epub')
                  ? 'application/epub+zip'
                  : 'application/pdf'
                : format === 'png'
                  ? 'image/png'
                  : format === 'webp'
                    ? 'image/webp'
                    : format === 'svg'
                      ? 'image/svg+xml'
                      : 'image/jpeg';

          return {
            providerFileId: publicId,
            resourceType,
            fileName,
            publicUrl: String(f.secure_url || ''),
            sizeBytes: Math.max(1, Number(f.bytes || 1)),
            mimeType,
            fileKind,
            category,
            width: typeof f.width === 'number' && f.width > 0 ? f.width : undefined,
            height: typeof f.height === 'number' && f.height > 0 ? f.height : undefined,
            createdAtIso: String(f.created_at || new Date().toISOString()),
          };
        })
        .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));

      res.json({ ok: true, files });
    } catch (err) {
      console.error('Cloudinary list files error:', err);
      res.status(500).json({ ok: false, error: 'Failed to fetch files from Cloudinary.' });
    }
  });

  app.post(
    '/api/media/lookup-existing',
    express.json({ limit: '16kb' }),
    async (req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      try {
        const clientIp =
          (String(req.headers['x-forwarded-for'] || '').split(',')[0] || '').trim() ||
          req.socket?.remoteAddress ||
          'local';
        if (!allowLookupRequest(clientIp, 45)) {
          res.json({ ok: true, found: false });
          return;
        }
        const body = (req.body || {}) as {
          fileName?: unknown;
          mimeType?: unknown;
          preferredProvider?: unknown;
        };
        const fileName = String(body.fileName || '').trim();
        const mimeType = String(body.mimeType || '').trim();
        const preferredProvider = String(body.preferredProvider || '').trim().toLowerCase();

        if (!fileName || fileName.length > 260) {
          res.json({ ok: true, found: false });
          return;
        }

        const match = await findExistingFileInConnectedClouds({
          fileName,
          mimeType,
          preferredProvider,
        });
        if (!match) {
          res.json({ ok: true, found: false });
          return;
        }
        res.json({
          ok: true,
          found: true,
          asset: {
            provider: match.provider,
            publicUrl: match.publicUrl,
            providerFileId: match.providerFileId,
            resourceType: match.resourceType,
            fileName: match.fileName,
            mimeType: match.mimeType,
            fileKind: match.fileKind,
            sizeBytes: match.sizeBytes,
            width: match.width,
            height: match.height,
            createdAtIso: match.createdAtIso,
          },
        });
      } catch {
        res.json({ ok: true, found: false });
      }
    }
  );

  app.post(
    '/api/media/sign-upload',
    express.json({ limit: '64kb' }),
    async (req: Request, res: Response) => {
      try {
        const authCheck = await verifyStaffRequest(req);
        if (!authCheck.ok) {
          res.status(authCheck.status).json({ ok: false, error: authCheck.error });
          return;
        }
        if (!authCheck.isOwner && !MEDIA_UPLOADER_ROLES.has(authCheck.role)) {
          res.status(403).json({
            ok: false,
            error: 'Only Store Owner or Outlet Manager can upload files to cloud storage.',
          });
          return;
        }

        const body = (req.body || {}) as {
          provider?: unknown;
          fileName?: unknown;
          mimeType?: unknown;
          fileSizeBytes?: unknown;
          category?: unknown;
          folder?: unknown;
          preserveSemanticName?: unknown;
        };

        const provider = String(body.provider || '').trim().toLowerCase() as ExternalMediaProviderId;
        if (!['cloudinary', 'cloudflare-r2', 'imagekit'].includes(provider)) {
          res.status(400).json({
            ok: false,
            error: 'Invalid storage provider selected for server-signed upload.',
          });
          return;
        }

        const mimeCheck = classifyMediaMime(String(body.mimeType || ''));
        if (!mimeCheck.ok) {
          res.status(400).json({ ok: false, error: mimeCheck.error });
          return;
        }

        const fileSizeBytes = Number(body.fileSizeBytes || 0);
        if (!Number.isFinite(fileSizeBytes) || fileSizeBytes <= 0) {
          res.status(400).json({ ok: false, error: 'File appears to be empty.' });
          return;
        }
        if (fileSizeBytes > mimeCheck.maxBytes) {
          const maxMb = Math.round(mimeCheck.maxBytes / (1024 * 1024));
          res.status(400).json({
            ok: false,
            error: `File exceeds the ${maxMb} MB limit for ${mimeCheck.kind} uploads.`,
          });
          return;
        }

        const stem = sanitizeMediaSegment(body.fileName, 'asset', 84);
        const folder = sanitizeMediaFolder(body.folder || body.category);
        const preserveSemantic = body.preserveSemanticName === true;
        const uniqueId = `${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
        const finalFileName = preserveSemantic
          ? `${stem}${mimeCheck.ext}`
          : `${stem}-${uniqueId}${mimeCheck.ext}`;

        if (provider === 'cloudinary') {
          const env = getCloudinaryEnv();
          if (!env.configured) {
            res.status(503).json({
              ok: false,
              error: `Cloudinary is not configured on the server. Missing: ${env.missing.join(', ')}.`,
            });
            return;
          }
          const resourceType =
            mimeCheck.kind === 'video' ? 'video' : mimeCheck.kind === 'document' ? 'raw' : 'image';
          const timestamp = Math.floor(Date.now() / 1000);
          const publicId = preserveSemantic
            ? resourceType === 'raw'
              ? `${stem}${mimeCheck.ext}`
              : stem
            : resourceType === 'raw'
              ? `${stem}-${uniqueId}${mimeCheck.ext}`
              : `${stem}-${uniqueId}`;
          const signBase = `folder=${folder}&public_id=${publicId}&timestamp=${timestamp}${env.apiSecret}`;
          const signature = crypto.createHash('sha1').update(signBase).digest('hex');

          res.json({
            ok: true,
            provider: 'cloudinary',
            fileKind: mimeCheck.kind,
            method: 'POST',
            uploadUrl: `https://api.cloudinary.com/v1_1/${encodeURIComponent(env.cloudName)}/${resourceType}/upload`,
            resourceType,
            fields: {
              api_key: env.apiKey,
              timestamp: String(timestamp),
              signature,
              folder,
              public_id: publicId,
            },
          });
          return;
        }

        if (provider === 'cloudflare-r2') {
          const env = getR2Env();
          if (!env.configured) {
            res.status(503).json({
              ok: false,
              error: `Cloudflare R2 is not configured on the server. Missing: ${env.missing.join(', ')}.`,
            });
            return;
          }
          const objectKey = `${folder}/${finalFileName}`;
          const signed = buildR2PresignedUrl({
            method: 'PUT',
            accountId: env.accountId,
            accessKeyId: env.accessKeyId,
            secretAccessKey: env.secretAccessKey,
            bucketName: env.bucketName,
            objectKey,
            expiresInSec: 300,
          });
          const publicUrl = `${env.publicBaseUrl}/${objectKey
            .split('/')
            .map(encodeURIComponent)
            .join('/')}`;

          res.json({
            ok: true,
            provider: 'cloudflare-r2',
            fileKind: mimeCheck.kind,
            method: 'PUT',
            uploadUrl: signed.url,
            objectKey,
            publicUrl,
            headers: {
              'Content-Type': String(body.mimeType || 'application/octet-stream'),
            },
          });
          return;
        }

        if (provider === 'imagekit') {
          const env = getImageKitEnv();
          if (!env.configured) {
            res.status(503).json({
              ok: false,
              error: `ImageKit is not configured on the server. Missing: ${env.missing.join(', ')}.`,
            });
            return;
          }
          const token = crypto.randomUUID();
          const expire = Math.floor(Date.now() / 1000) + 300;
          const signature = crypto
            .createHmac('sha1', env.privateKey)
            .update(`${token}${expire}`)
            .digest('hex');

          res.json({
            ok: true,
            provider: 'imagekit',
            fileKind: mimeCheck.kind,
            method: 'POST',
            uploadUrl: 'https://upload.imagekit.io/api/v1/files/upload',
            fields: {
              publicKey: env.publicKey,
              token,
              expire: String(expire),
              signature,
              fileName: finalFileName,
              folder: `/${folder}`,
              useUniqueFileName: 'false',
            },
          });
          return;
        }
      } catch (err) {
        console.error('Cloud media sign-upload error:', err);
        res.status(500).json({
          ok: false,
          error: 'Could not generate secure upload credentials. Please try again.',
        });
      }
    }
  );

  // Public rate-limited career resume / photo upload signer (PDF/JPG/PNG/WEBP <= 5 MB)
  const careerSignRateMap = new Map<string, { count: number; resetAt: number }>();
  const CAREER_ALLOWED_MIMES: Record<string, { ext: string; kind: 'image' | 'document' }> = {
    'application/pdf': { ext: '.pdf', kind: 'document' },
    'image/jpeg': { ext: '.jpg', kind: 'image' },
    'image/png': { ext: '.png', kind: 'image' },
    'image/webp': { ext: '.webp', kind: 'image' },
  };
  app.post(
    '/api/careers/sign-upload',
    express.json({ limit: '16kb' }),
    (req: Request, res: Response) => {
      try {
        const ip = String(req.ip || req.socket?.remoteAddress || 'anon').slice(0, 64);
        const now = Date.now();
        const bucket = careerSignRateMap.get(ip);
        if (!bucket || now > bucket.resetAt) {
          careerSignRateMap.set(ip, { count: 1, resetAt: now + 60 * 60 * 1000 });
        } else {
          if (bucket.count >= 12) {
            res.status(429).json({
              ok: false,
              error: 'Too many resume uploads from this device. Please try again shortly.',
            });
            return;
          }
          bucket.count += 1;
        }

        const body = (req.body || {}) as {
          fileName?: unknown;
          mimeType?: unknown;
          fileSizeBytes?: unknown;
        };
        const mime = String(body.mimeType || '').trim().toLowerCase();
        const allowed = CAREER_ALLOWED_MIMES[mime];
        if (!allowed) {
          res.status(400).json({
            ok: false,
            error: 'Only PDF, JPG, PNG, or WEBP files are accepted for resumes.',
          });
          return;
        }
        const size = Number(body.fileSizeBytes || 0);
        if (!Number.isFinite(size) || size <= 0 || size > 5 * 1024 * 1024) {
          res.status(400).json({
            ok: false,
            error: 'Resume file must be between 1 byte and 5 MB.',
          });
          return;
        }

        const stem = sanitizeMediaSegment(body.fileName, 'candidate-resume', 64);
        const uniqueId = `${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
        const finalFileName = `${stem}-${uniqueId}${allowed.ext}`;
        const folder = 'one-more-scoop/company-profile-studio/resumes';

        const ik = getImageKitEnv();
        if (ik.configured) {
          const token = crypto.randomUUID();
          const expire = Math.floor(Date.now() / 1000) + 300;
          const signature = crypto
            .createHmac('sha1', ik.privateKey)
            .update(`${token}${expire}`)
            .digest('hex');
          res.json({
            ok: true,
            provider: 'imagekit',
            uploadUrl: 'https://upload.imagekit.io/api/v1/files/upload',
            fileName: finalFileName,
            fields: {
              publicKey: ik.publicKey,
              token,
              expire: String(expire),
              signature,
              fileName: finalFileName,
              folder: `/${folder}`,
              useUniqueFileName: 'false',
            },
          });
          return;
        }

        const cld = getCloudinaryEnv();
        if (cld.configured) {
          const resourceType = allowed.kind === 'document' ? 'raw' : 'image';
          const timestamp = Math.floor(Date.now() / 1000);
          const publicId =
            resourceType === 'raw' ? `${stem}-${uniqueId}${allowed.ext}` : `${stem}-${uniqueId}`;
          const signBase = `folder=${folder}&public_id=${publicId}&timestamp=${timestamp}${cld.apiSecret}`;
          const signature = crypto.createHash('sha1').update(signBase).digest('hex');
          res.json({
            ok: true,
            provider: 'cloudinary',
            uploadUrl: `https://api.cloudinary.com/v1_1/${encodeURIComponent(cld.cloudName)}/${resourceType}/upload`,
            fileName: finalFileName,
            fields: {
              api_key: cld.apiKey,
              timestamp: String(timestamp),
              signature,
              folder,
              public_id: publicId,
            },
          });
          return;
        }

        res.status(503).json({
          ok: false,
          error: 'No cloud provider (ImageKit or Cloudinary) is configured for resume uploads.',
        });
      } catch (err) {
        console.error('Career sign-upload error:', err);
        res.status(500).json({ ok: false, error: 'Could not initialize resume upload.' });
      }
    }
  );

  app.post(
    '/api/media/verify-upload',
    express.json({ limit: '16kb' }),
    async (req: Request, res: Response) => {
      const authCheck = await verifyStaffRequest(req);
      if (!authCheck.ok) {
        res.status(authCheck.status).json({ ok: false, error: authCheck.error });
        return;
      }
      const body = (req.body || {}) as { provider?: unknown; publicUrl?: unknown };
      const provider = String(body.provider || '').trim().toLowerCase() as
        | ExternalMediaProviderId
        | 'google-bucket';
      const publicUrl = String(body.publicUrl || '').trim();

      if (!isAllowedProviderPublicUrl(publicUrl, provider)) {
        res.status(400).json({
          ok: false,
          error: 'Returned URL did not match the selected cloud storage provider domain.',
        });
        return;
      }

      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        const headRes = await fetch(publicUrl, {
          method: 'HEAD',
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (headRes.status >= 400) {
          res.json({
            ok: true,
            verified: false,
            httpStatus: headRes.status,
            warning: `Upload returned URL, but verification received HTTP ${headRes.status}. Check bucket public access.`,
          });
          return;
        }
        res.json({
          ok: true,
          verified: true,
          httpStatus: headRes.status,
          contentType: headRes.headers.get('content-type') || '',
        });
      } catch {
        res.json({
          ok: true,
          verified: false,
          httpStatus: 0,
          warning: 'URL domain matches provider, but HEAD check timed out or was blocked by CDN.',
        });
      }
    }
  );

  app.post(
    '/api/media/delete',
    express.json({ limit: '16kb' }),
    async (req: Request, res: Response) => {
      try {
        const authCheck = await verifyStaffRequest(req);
        if (!authCheck.ok) {
          res.status(authCheck.status).json({ ok: false, error: authCheck.error });
          return;
        }
        if (!authCheck.isOwner) {
          res.status(403).json({
            ok: false,
            error: 'Only the Store Owner can permanently delete files from cloud storage.',
          });
          return;
        }

        const body = (req.body || {}) as {
          provider?: unknown;
          providerFileId?: unknown;
          resourceType?: unknown;
        };
        const provider = String(body.provider || '').trim().toLowerCase() as ExternalMediaProviderId;
        const providerFileId = String(body.providerFileId || '').trim();
        if (!providerFileId || providerFileId.length > 300 || providerFileId.includes('..')) {
          res.status(400).json({ ok: false, error: 'Valid provider file ID is required.' });
          return;
        }

        if (provider === 'cloudinary') {
          const env = getCloudinaryEnv();
          if (!env.configured) {
            res.status(503).json({ ok: false, error: 'Cloudinary server secrets are missing.' });
            return;
          }
          const resourceType = ['image', 'video', 'raw'].includes(String(body.resourceType))
            ? String(body.resourceType)
            : 'image';
          const timestamp = Math.floor(Date.now() / 1000);
          const signBase = `public_id=${providerFileId}&timestamp=${timestamp}${env.apiSecret}`;
          const signature = crypto.createHash('sha1').update(signBase).digest('hex');

          const form = new URLSearchParams();
          form.set('public_id', providerFileId);
          form.set('api_key', env.apiKey);
          form.set('timestamp', String(timestamp));
          form.set('signature', signature);

          const delRes = await fetch(
            `https://api.cloudinary.com/v1_1/${encodeURIComponent(env.cloudName)}/${resourceType}/destroy`,
            { method: 'POST', body: form }
          );
          const delJson = (await delRes.json().catch(() => ({}))) as { result?: string; error?: { message?: string } };
          if (!delRes.ok || (delJson.result !== 'ok' && delJson.result !== 'not found')) {
            res.status(502).json({
              ok: false,
              error: delJson.error?.message || 'Cloudinary refused to delete this file.',
            });
            return;
          }
          res.json({ ok: true, result: delJson.result });
          return;
        }

        if (provider === 'cloudflare-r2') {
          const env = getR2Env();
          if (!env.configured) {
            res.status(503).json({ ok: false, error: 'Cloudflare R2 server secrets are missing.' });
            return;
          }
          const signed = buildR2PresignedUrl({
            method: 'DELETE',
            accountId: env.accountId,
            accessKeyId: env.accessKeyId,
            secretAccessKey: env.secretAccessKey,
            bucketName: env.bucketName,
            objectKey: providerFileId,
            expiresInSec: 120,
          });
          const delRes = await fetch(signed.url, { method: 'DELETE' });
          if (!delRes.ok && delRes.status !== 404) {
            res.status(502).json({
              ok: false,
              error: `Cloudflare R2 delete failed with HTTP ${delRes.status}.`,
            });
            return;
          }
          res.json({ ok: true, result: 'deleted' });
          return;
        }

        if (provider === 'imagekit') {
          const env = getImageKitEnv();
          if (!env.configured) {
            res.status(503).json({ ok: false, error: 'ImageKit server secrets are missing.' });
            return;
          }
          const basicAuth = Buffer.from(`${env.privateKey}:`).toString('base64');
          const delRes = await fetch(
            `https://api.imagekit.io/v1/files/${encodeURIComponent(providerFileId)}`,
            {
              method: 'DELETE',
              headers: { Authorization: `Basic ${basicAuth}` },
            }
          );
          if (!delRes.ok && delRes.status !== 404) {
            res.status(502).json({
              ok: false,
              error: `ImageKit delete failed with HTTP ${delRes.status}.`,
            });
            return;
          }
          res.json({ ok: true, result: 'deleted' });
          return;
        }

        res.status(400).json({ ok: false, error: 'Unsupported provider for remote delete.' });
      } catch (err) {
        console.error('Cloud media delete error:', err);
        res.status(500).json({ ok: false, error: 'Failed to delete file from cloud provider.' });
      }
    }
  );

  // Store-Owner-Only Pre-Populated Environment Inventory (Masked Values Only)
  app.get('/api/vault/env-inventory', async (req: Request, res: Response) => {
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

      const maskEnvVal = (raw: string | undefined, isPublic: boolean): string => {
        const val = (raw || '').trim();
        if (!val) return '';
        if (isPublic && val.length <= 28) return val;
        if (val.length <= 8) return '••••••••';
        return `••••••••${val.slice(-4)}`;
      };

      const catalog: Array<{
        envVar: string;
        label: string;
        category: string;
        scope: 'Server Env' | 'Public Web Config';
        isPublic?: boolean;
        fallback?: string;
        description: string;
      }> = [
        { envVar: 'GEMINI_API_KEY', label: 'Gemini AI API Key', category: 'AI & LLM Keys', scope: 'Server Env', description: 'Server-side AI & Gemini API integrations.' },
        { envVar: 'FIREBASE_PROJECT_ID', label: 'Firebase Project ID', category: 'Firebase & Cloud', scope: 'Public Web Config', isPublic: true, fallback: firebaseConfig.projectId, description: 'Active Firebase project identifier.' },
        { envVar: 'FIREBASE_DATABASE_ID', label: 'Firestore Database ID', category: 'Firebase & Cloud', scope: 'Public Web Config', isPublic: true, fallback: firebaseConfig.firestoreDatabaseId, description: 'Named Firestore Enterprise database instance.' },
        { envVar: 'VITE_FIREBASE_API_KEY', label: 'Firebase Web API Key', category: 'Firebase & Cloud', scope: 'Public Web Config', fallback: firebaseConfig.apiKey, description: 'Browser Firebase Auth & Firestore web key.' },
        { envVar: 'VITE_FIREBASE_AUTH_DOMAIN', label: 'Firebase Auth Domain', category: 'Firebase & Cloud', scope: 'Public Web Config', isPublic: true, fallback: firebaseConfig.authDomain, description: 'Google Sign-In OAuth domain.' },
        { envVar: 'VITE_FIREBASE_STORAGE_BUCKET', label: 'Firebase Storage Bucket', category: 'Firebase & Cloud', scope: 'Public Web Config', isPublic: true, fallback: firebaseConfig.storageBucket, description: 'Cloud Storage bucket for uploads.' },
        { envVar: 'VITE_FIREBASE_APP_ID', label: 'Firebase Web App ID', category: 'Firebase & Cloud', scope: 'Public Web Config', fallback: firebaseConfig.appId, description: 'Registered Firebase web application ID.' },
        { envVar: 'FIREBASE_OWNER_EMAILS', label: 'Owner Admin Allowlist', category: 'Firebase & Cloud', scope: 'Server Env', isPublic: true, fallback: BOOTSTRAPPED_OWNER_EMAILS.join(', '), description: 'Verified emails granted Store Owner privileges.' },
        { envVar: 'GOOGLE_MAPS_API_KEY', label: 'Google Maps Server Key', category: 'Maps & Delivery', scope: 'Server Env', description: 'Server-side Geocoding & Maps platform key.' },
        { envVar: 'VITE_GOOGLE_MAPS_API_KEY', label: 'Google Maps Browser Key', category: 'Maps & Delivery', scope: 'Public Web Config', description: 'Client-side Store Location & delivery map key.' },
        { envVar: 'RAZORPAY_KEY_ID', label: 'Razorpay Key ID', category: 'Payment Gateway', scope: 'Server Env', description: 'Razorpay checkout & orders API key ID.' },
        { envVar: 'RAZORPAY_KEY_SECRET', label: 'Razorpay Key Secret', category: 'Payment Gateway', scope: 'Server Env', description: 'Razorpay webhook & signature verification secret.' },
        { envVar: 'PHONEPE_MERCHANT_ID', label: 'PhonePe Merchant ID', category: 'Payment Gateway', scope: 'Server Env', description: 'PhonePe UPI/PG merchant identifier.' },
        { envVar: 'CLOUDINARY_CLOUD_NAME', label: 'Cloudinary Cloud Name', category: 'Media & Storage', scope: 'Server Env', isPublic: true, description: 'Cloudinary account cloud name.' },
        { envVar: 'CLOUDINARY_API_KEY', label: 'Cloudinary API Key', category: 'Media & Storage', scope: 'Server Env', description: 'Cloudinary server upload API key.' },
        { envVar: 'CLOUDINARY_API_SECRET', label: 'Cloudinary API Secret', category: 'Media & Storage', scope: 'Server Env', description: 'Cloudinary signed upload/delete secret.' },
        { envVar: 'IMAGEKIT_PUBLIC_KEY', label: 'ImageKit Public Key', category: 'Media & Storage', scope: 'Server Env', description: 'ImageKit media CDN public key.' },
        { envVar: 'IMAGEKIT_PRIVATE_KEY', label: 'ImageKit Private Key', category: 'Media & Storage', scope: 'Server Env', description: 'ImageKit signed upload/delete private key.' },
        { envVar: 'IMAGEKIT_URL_ENDPOINT', label: 'ImageKit URL Endpoint', category: 'Media & Storage', scope: 'Server Env', isPublic: true, description: 'ImageKit HTTPS delivery endpoint URL.' },
        { envVar: 'R2_ACCOUNT_ID', label: 'Cloudflare R2 Account ID', category: 'Media & Storage', scope: 'Server Env', description: 'Cloudflare R2 object storage account ID.' },
        { envVar: 'R2_ACCESS_KEY_ID', label: 'Cloudflare R2 Access Key', category: 'Media & Storage', scope: 'Server Env', description: 'S3-compatible R2 access key ID.' },
        { envVar: 'R2_SECRET_ACCESS_KEY', label: 'Cloudflare R2 Secret Key', category: 'Media & Storage', scope: 'Server Env', description: 'S3-compatible R2 secret access key.' },
        { envVar: 'R2_BUCKET_NAME', label: 'Cloudflare R2 Bucket', category: 'Media & Storage', scope: 'Server Env', isPublic: true, description: 'Target R2 bucket name.' },
        { envVar: 'R2_PUBLIC_BASE_URL', label: 'Cloudflare R2 Public URL', category: 'Media & Storage', scope: 'Server Env', isPublic: true, description: 'Public CDN base URL for R2 media.' },
        { envVar: 'WHATSAPP_CLOUD_TOKEN', label: 'WhatsApp Cloud Token', category: 'Messaging & Social', scope: 'Server Env', description: 'Meta WhatsApp Business Cloud API access token.' },
        { envVar: 'WHATSAPP_PHONE_NUMBER_ID', label: 'WhatsApp Phone Number ID', category: 'Messaging & Social', scope: 'Server Env', isPublic: true, description: 'Verified Meta WhatsApp sender phone ID.' },
        { envVar: 'WHATSAPP_APP_SECRET', label: 'WhatsApp App Secret', category: 'Messaging & Social', scope: 'Server Env', description: 'HMAC-SHA256 webhook verification secret.' },
        { envVar: 'WHATSAPP_WEBHOOK_VERIFY_TOKEN', label: 'WhatsApp Webhook Token', category: 'Messaging & Social', scope: 'Server Env', description: 'Meta webhook handshake verify token.' },
        { envVar: 'SSL_CERTIFICATE_DOMAIN', label: 'SSL / Custom Domain', category: 'HTTPS & SSL', scope: 'Server Env', isPublic: true, description: 'Primary HTTPS domain bound to SSL cert.' },
        { envVar: 'ATTENDANCE_SIGNING_SECRET', label: 'Attendance Signing Secret', category: 'Other API', scope: 'Server Env', description: 'HMAC signing key for face-attendance records.' },
      ];

      const items = catalog.map((item) => {
        const raw = process.env[item.envVar] ?? item.fallback ?? '';
        const configured = Boolean(String(raw).trim());
        return {
          envVar: item.envVar,
          label: item.label,
          category: item.category,
          scope: item.scope,
          configured,
          maskedValue: configured ? maskEnvVal(String(raw), Boolean(item.isPublic)) : 'Not Configured',
          description: item.description,
          serverOnly: item.scope === 'Server Env' && !item.isPublic,
        };
      });

      res.json({
        ok: true,
        scannedAtIso: new Date().toISOString(),
        configuredCount: items.filter((i) => i.configured).length,
        totalCount: items.length,
        items,
      });
    } catch (err) {
      console.error('Vault env inventory error:', err);
      res.status(500).json({ ok: false, error: 'Failed to inspect server environment status.' });
    }
  });

  app.get('/api/vault/firestore-rules', async (req: Request, res: Response) => {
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

      const rulesPath = path.resolve(__dirname, 'firestore.rules');
      if (!fs.existsSync(rulesPath)) {
        res.status(404).json({ ok: false, error: 'firestore.rules file not found.' });
        return;
      }
      const rulesText = fs.readFileSync(rulesPath, 'utf8');
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(rulesText);
    } catch (err) {
      console.error('Vault firestore-rules download error:', err);
      res.status(500).json({ ok: false, error: 'Failed to read firestore.rules.' });
    }
  });

  // Cached live USD -> INR FX rate for India 18% GST billing estimator (Store Owner only)
  const FX_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
  let fxRateCache: {
    rate: number;
    source: string;
    rateDate: string;
    fetchedAtMs: number;
  } | null = null;

  app.get('/api/vault/fx-rate', async (req: Request, res: Response) => {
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

      const forceRefresh = req.query.refresh === '1';
      if (!forceRefresh && fxRateCache && Date.now() - fxRateCache.fetchedAtMs < FX_CACHE_TTL_MS) {
        res.json({ ok: true, ...fxRateCache, cached: true });
        return;
      }

      const providers = [
        {
          url: 'https://open.er-api.com/v6/latest/USD',
          source: 'open.er-api.com',
          parse: (d: any) => ({
            rate: Number(d?.rates?.INR),
            rateDate: String(d?.time_last_update_utc || new Date().toISOString()),
          }),
        },
        {
          url: 'https://api.frankfurter.app/latest?from=USD&to=INR',
          source: 'frankfurter.app',
          parse: (d: any) => ({
            rate: Number(d?.rates?.INR),
            rateDate: String(d?.date || new Date().toISOString()),
          }),
        },
      ];

      for (const p of providers) {
        try {
          const upstream = await fetch(p.url, { signal: AbortSignal.timeout(5000) });
          if (!upstream.ok) continue;
          const json = await upstream.json();
          const parsed = p.parse(json);
          if (Number.isFinite(parsed.rate) && parsed.rate >= 50 && parsed.rate <= 200) {
            fxRateCache = {
              rate: Number(parsed.rate.toFixed(2)),
              source: p.source,
              rateDate: parsed.rateDate,
              fetchedAtMs: Date.now(),
            };
            res.json({ ok: true, ...fxRateCache, cached: false });
            return;
          }
        } catch {
          // Try next provider
        }
      }

      if (fxRateCache) {
        res.json({ ok: true, ...fxRateCache, cached: true, stale: true });
        return;
      }
      res.json({
        ok: true,
        rate: 92.95,
        source: 'fallback',
        rateDate: new Date().toISOString(),
        fetchedAtMs: Date.now(),
        cached: false,
        stale: true,
      });
    } catch (err) {
      console.error('Vault fx-rate error:', err);
      res.status(500).json({ ok: false, error: 'Failed to fetch live USD/INR exchange rate.' });
    }
  });

  // Firewall attack report, active hosting monitor & traffic analytics routes
  // are attached via analyticsSecurityRouter above (zero Firestore cost).

  // Automatic PC Webcam AI Face Recognition Attendance API
  app.use(
    '/api/attendance',
    createAttendanceRouter({
      verifyStaffRequest,
      bootstrappedOwnerEmails: BOOTSTRAPPED_OWNER_EMAILS,
    })
  );

  // AI Hindi & English Audio Book Narrator translation API (server-side Gemini)
  app.use('/api/audiobook', createAudiobookRouter());

  // Hybrid 3D Cake Studio live photorealistic DSLR photo renderer (server-side Gemini)
  app.use('/api/cake-studio', createCakeStudioRouter());

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`One More Scoop server listening on http://0.0.0.0:${PORT}`);
  });
}

const isVercelServerless =
  process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);

if (!isVercelServerless) {
  void startServer();
}
