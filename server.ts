import 'dotenv/config';
import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseAppletConfig {
  apiKey?: string;
  projectId?: string;
  firestoreDatabaseId?: string;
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
  | { ok: true; uid: string; email: string }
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
    return { ok: true, uid: user.localId, email };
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

  return { ok: true, uid: user.localId, email };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  ensureInvoiceStoreDir();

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

  app.post(
    '/api/cake-designs/host-image',
    express.json({ limit: '4mb' }),
    (req: Request, res: Response) => {
      try {
        const body = req.body as { dataUrl?: unknown; filename?: unknown };
        const dataUrl = typeof body?.dataUrl === 'string' ? body.dataUrl.trim() : '';
        const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i);
        if (!match) {
          res.status(400).json({ ok: false, error: 'Please upload a valid PNG, JPG, or WEBP cake image.' });
          return;
        }
        const mime = match[1].toLowerCase();
        const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
        const imgBuffer = Buffer.from(match[2], 'base64');
        if (imgBuffer.length < 100 || imgBuffer.length > 3 * 1024 * 1024) {
          res.status(400).json({ ok: false, error: 'Cake image size must be under 3 MB.' });
          return;
        }
        ensureCakeDir();
        const token = crypto.randomBytes(16).toString('hex');
        const safeName = `cake_${token}.${ext}`;
        fs.writeFileSync(path.join(CAKE_DIR, safeName), imgBuffer);
        res.json({
          ok: true,
          imageUrl: `/api/cake-designs/image/${safeName}`,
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
    const filePath = path.join(CAKE_DIR, rawName);
    if (!fs.existsSync(filePath)) {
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

void startServer();
