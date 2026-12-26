import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export type ExternalMediaProviderId = 'cloudinary' | 'cloudflare-r2' | 'imagekit';

export interface FirebaseAppletConfig {
  apiKey?: string;
  projectId?: string;
  firestoreDatabaseId?: string;
  authDomain?: string;
  storageBucket?: string;
  appId?: string;
}

export interface WhatsAppCloudConfig {
  token: string;
  phoneNumberId: string;
  templateName?: string;
  templateLang: string;
}

export interface VercelRequestLike {
  method?: string;
  url?: string;
  headers: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
  on?: (event: string, listener: (...args: unknown[]) => void) => unknown;
}

export interface VercelResponseLike {
  statusCode: number;
  setHeader: (name: string, value: string | string[]) => unknown;
  status?: (code: number) => VercelResponseLike;
  json?: (body: unknown) => unknown;
  send?: (body: unknown) => unknown;
  end: (chunk?: unknown) => unknown;
}

export const DEFAULT_BOOTSTRAPPED_OWNERS = [
  'alibrary.in@gmail.com',
  'hashcracker444@gmail.com',
];

export const BOOTSTRAPPED_OWNER_EMAILS = Array.from(
  new Set([
    ...DEFAULT_BOOTSTRAPPED_OWNERS,
    ...(process.env.FIREBASE_OWNER_EMAILS || '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  ])
);

export const STAFF_ROLES = new Set([
  'Store Owner',
  'Outlet Manager',
  'Kitchen Lead',
  'POS Cashier',
]);

export const MEDIA_UPLOADER_ROLES = new Set(['Store Owner', 'Outlet Manager']);

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']);
const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
const ALLOWED_DOC_MIMES = new Set(['application/pdf']);
const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB
const MAX_DOC_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_PDF_BYTES = 8 * 1024 * 1024; // 8 MB

let cachedFirebaseConfig: FirebaseAppletConfig | null = null;

export function loadFirebaseAppletConfig(): FirebaseAppletConfig {
  if (cachedFirebaseConfig) return cachedFirebaseConfig;
  const candidates: string[] = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(process.cwd(), '..', 'firebase-applet-config.json'),
  ];
  try {
    const moduleDir = path.dirname(fileURLToPath(import.meta.url));
    candidates.push(path.resolve(moduleDir, '..', '..', '..', 'firebase-applet-config.json'));
    candidates.push(path.resolve(moduleDir, '..', '..', 'firebase-applet-config.json'));
  } catch {
    // ignore if import.meta.url unavailable in CJS bundle
  }
  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf8');
        cachedFirebaseConfig = JSON.parse(raw) as FirebaseAppletConfig;
        return cachedFirebaseConfig;
      }
    } catch {
      // try next candidate
    }
  }
  cachedFirebaseConfig = {};
  return cachedFirebaseConfig;
}

export function getHeader(req: VercelRequestLike, name: string): string {
  const lower = name.toLowerCase();
  const direct = req.headers[name] ?? req.headers[lower];
  if (typeof direct === 'string') return direct;
  if (Array.isArray(direct) && direct.length > 0) return String(direct[0] ?? '');
  for (const [k, v] of Object.entries(req.headers)) {
    if (k.toLowerCase() === lower) {
      if (typeof v === 'string') return v;
      if (Array.isArray(v) && v.length > 0) return String(v[0] ?? '');
    }
  }
  return '';
}

export function getQueryParam(req: VercelRequestLike, name: string): string {
  if (req.query && req.query[name] !== undefined) {
    const val = req.query[name];
    return Array.isArray(val) ? String(val[0] ?? '') : String(val ?? '');
  }
  if (req.url) {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      return parsed.searchParams.get(name) ?? '';
    } catch {
      return '';
    }
  }
  return '';
}

export function setNoStoreHeaders(res: VercelResponseLike): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

export function sendJson(res: VercelResponseLike, status: number, payload: unknown): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.statusCode = status;
  if (typeof res.status === 'function') {
    res.status(status);
  }
  if (typeof res.json === 'function') {
    res.json(payload);
    return;
  }
  res.end(JSON.stringify(payload));
}

export function sendText(
  res: VercelResponseLike,
  status: number,
  body: string,
  contentType = 'text/plain; charset=utf-8'
): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', contentType);
  res.statusCode = status;
  if (typeof res.status === 'function') {
    res.status(status);
  }
  if (typeof res.send === 'function') {
    res.send(body);
    return;
  }
  res.end(body);
}

export function ensureMethod(
  req: VercelRequestLike,
  res: VercelResponseLike,
  allowed: string[]
): boolean {
  const method = (req.method || 'GET').toUpperCase();
  if (allowed.includes(method)) return true;
  res.setHeader('Allow', allowed.join(', '));
  sendJson(res, 405, { ok: false, error: `Method ${method} not allowed.` });
  return false;
}

export async function readRawBody(req: VercelRequestLike, maxBytes = 12 * 1024 * 1024): Promise<Buffer> {
  if (Buffer.isBuffer(req.body)) {
    if (req.body.length > maxBytes) {
      throw new Error('PAYLOAD_TOO_LARGE');
    }
    return req.body;
  }
  if (typeof req.body === 'string') {
    const buf = Buffer.from(req.body, 'utf8');
    if (buf.length > maxBytes) {
      throw new Error('PAYLOAD_TOO_LARGE');
    }
    return buf;
  }
  if (typeof req.on !== 'function') {
    return Buffer.from('');
  }
  return await new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;
    req.on?.('data', (chunk: unknown) => {
      if (settled) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
      total += buf.length;
      if (total > maxBytes) {
        settled = true;
        reject(new Error('PAYLOAD_TOO_LARGE'));
        return;
      }
      chunks.push(buf);
    });
    req.on?.('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks));
    });
    req.on?.('error', (err: unknown) => {
      if (settled) return;
      settled = true;
      reject(err instanceof Error ? err : new Error('READ_BODY_ERROR'));
    });
  });
}

export async function parseJsonBody<T = Record<string, unknown>>(
  req: VercelRequestLike,
  maxBytes = 4 * 1024 * 1024
): Promise<{ ok: true; data: T } | { ok: false; status: number; error: string }> {
  try {
    if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
      return { ok: true, data: req.body as T };
    }
    const raw = await readRawBody(req, maxBytes);
    const text = raw.toString('utf8').trim();
    if (!text) {
      return { ok: true, data: {} as T };
    }
    const parsed = JSON.parse(text) as T;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, status: 400, error: 'Invalid JSON request body.' };
    }
    return { ok: true, data: parsed };
  } catch (err) {
    if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
      return { ok: false, status: 413, error: 'Request payload is too large.' };
    }
    return { ok: false, status: 400, error: 'Malformed JSON request body.' };
  }
}

export type StaffAuthResult =
  | { ok: true; uid: string; email: string; role: string; isOwner: boolean }
  | { ok: false; status: number; error: string };

export async function verifyStaffRequest(req: VercelRequestLike): Promise<StaffAuthResult> {
  const authHeader = getHeader(req, 'authorization');
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const idToken = match?.[1]?.trim();
  if (!idToken) {
    return {
      ok: false,
      status: 401,
      error: 'Authentication required. Please sign in to the POS console.',
    };
  }

  const firebaseConfig = loadFirebaseAppletConfig();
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
    const missing: string[] = [];
    if (!apiKey) missing.push('VITE_FIREBASE_API_KEY');
    if (!projectId) missing.push('VITE_FIREBASE_PROJECT_ID');
    return {
      ok: false,
      status: 500,
      error: `Firebase authentication configuration is unavailable on server (missing ${missing.join(', ')} or firebase-applet-config.json).`,
    };
  }

  // 1. Verify Firebase ID Token signature and validity via Identity Toolkit
  let lookupRes: Response;
  try {
    lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
  } catch (err) {
    console.error('Firebase Identity Toolkit request failed:', err);
    return {
      ok: false,
      status: 502,
      error: 'Unable to reach Firebase authentication service from server.',
    };
  }
  if (!lookupRes.ok) {
    return {
      ok: false,
      status: 401,
      error: 'Invalid or expired staff session. Please sign in again.',
    };
  }

  let lookupJson: {
    users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
  };
  try {
    lookupJson = (await lookupRes.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
  } catch {
    return {
      ok: false,
      status: 502,
      error: 'Invalid response received from Firebase authentication service.',
    };
  }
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
  let profileRes: Response;
  try {
    profileRes = await fetch(docUrl, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
  } catch (err) {
    console.error('Firestore profile verification request failed:', err);
    return {
      ok: false,
      status: 502,
      error: 'Unable to verify staff role from Firestore.',
    };
  }
  if (!profileRes.ok) {
    return {
      ok: false,
      status: 403,
      error: 'Only authorized POS staff can access this endpoint.',
    };
  }

  let profileJson: { fields?: { role?: { stringValue?: string } } };
  try {
    profileJson = (await profileRes.json()) as {
      fields?: { role?: { stringValue?: string } };
    };
  } catch {
    return {
      ok: false,
      status: 502,
      error: 'Invalid staff profile response from Firestore.',
    };
  }
  const role = profileJson.fields?.role?.stringValue || '';
  if (!STAFF_ROLES.has(role)) {
    return {
      ok: false,
      status: 403,
      error: 'Staff permission required for this operation.',
    };
  }

  return {
    ok: true,
    uid: user.localId,
    email,
    role,
    isOwner: role === 'Store Owner',
  };
}

export function classifyMediaMime(mimeRaw: string):
  | { ok: true; kind: 'image' | 'video' | 'document'; maxBytes: number; ext: string }
  | { ok: false; error: string } {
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
    const ext = mime === 'video/webm' ? '.webm' : mime === 'video/quicktime' ? '.mov' : '.mp4';
    return { ok: true, kind: 'video', maxBytes: MAX_VIDEO_BYTES, ext };
  }
  if (ALLOWED_DOC_MIMES.has(mime)) {
    return { ok: true, kind: 'document', maxBytes: MAX_DOC_BYTES, ext: '.pdf' };
  }
  return {
    ok: false,
    error: 'Unsupported file type. Allowed: JPG, PNG, WEBP, SVG, MP4, WEBM, MOV, and PDF.',
  };
}

export function sanitizeMediaSegment(raw: unknown, fallback: string, maxLen = 48): string {
  const str = typeof raw === 'string' ? path.basename(raw.trim()) : '';
  const cleaned = str
    .toLowerCase()
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLen);
  return cleaned || fallback;
}

export function sanitizeMediaFolder(raw: unknown): string {
  const base = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  const parts = base
    .split('/')
    .map((p) => p.replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32))
    .filter((p) => Boolean(p) && p !== '.' && p !== '..')
    .slice(0, 3);
  return parts.length > 0 ? `one-more-scoop/${parts.join('/')}` : 'one-more-scoop/general';
}

export function getEnvCaseInsensitive(canonicalName: string): string {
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

export function getCloudinaryEnv() {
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

export function getR2Env() {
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

export function getImageKitEnv() {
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

function sha256Hex(data: string): string {
  return crypto.createHash('sha256').update(data, 'utf8').digest('hex');
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (c) =>
    `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

export function buildR2PresignedUrl(params: {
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

  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n');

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

export function isAllowedProviderPublicUrl(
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
    return (
      host === 'res.cloudinary.com' &&
      (!cloud || parsed.pathname.toLowerCase().startsWith(`/${cloud}/`))
    );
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

export function hasValidImageMagicBytes(buf: Buffer, ext: 'png' | 'jpg' | 'webp'): boolean {
  if (buf.length < 12) return false;
  if (ext === 'png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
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
}

export function getWhatsAppConfig(): WhatsAppCloudConfig | null {
  const token = (process.env.WHATSAPP_CLOUD_TOKEN || '').trim();
  const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  if (!token || !phoneNumberId || !/^\d{5,25}$/.test(phoneNumberId)) {
    return null;
  }
  const templateName = (process.env.WHATSAPP_INVOICE_TEMPLATE_NAME || '').trim() || undefined;
  const templateLang = (process.env.WHATSAPP_INVOICE_TEMPLATE_LANG || 'en').trim() || 'en';
  return { token, phoneNumberId, templateName, templateLang };
}

export function normalizeWhatsAppPhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return null;
}

export function sanitizePdfFilename(raw: unknown): string {
  const base = typeof raw === 'string' ? path.basename(raw.trim()) : '';
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 110);
  if (!cleaned) return 'OneMoreScoop-A4-Invoice.pdf';
  return cleaned.toLowerCase().endsWith('.pdf') ? cleaned : `${cleaned}.pdf`;
}

export function parseValidatedPdfPayload(
  rawBase64: unknown
): { ok: true; buffer: Buffer } | { ok: false; error: string } {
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
