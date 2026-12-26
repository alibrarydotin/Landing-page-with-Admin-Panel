import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response, type Router } from 'express';
import {
  parseValidatedPdfPayload,
  sanitizePdfFilename,
  verifyStaffRequest,
  type VercelRequestLike,
} from './_lib/shared.js';

const IS_VERCEL = process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);
const BASE_WRITABLE_DIR = IS_VERCEL ? '/tmp' : process.cwd();

const INVOICE_STORE_DIR = path.resolve(BASE_WRITABLE_DIR, '.tmp_invoices');
const INVOICE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const MAX_STORED_INVOICES = 400;
const TOKEN_REGEX = /^[A-Za-z0-9_-]{20,64}$/;

const CAKE_DIR = path.resolve(BASE_WRITABLE_DIR, '.tmp_cake_designs');
const CAKE_SUBMISSIONS_FILE = path.join(CAKE_DIR, 'submissions.json');
const PUBLIC_ENQUIRIES_FILE = path.join(CAKE_DIR, 'public_enquiries_inbox.json');

// Lightweight in-memory fallback if filesystem is unexpectedly unavailable
const memoryInvoices = new Map<string, { buffer: Buffer; filename: string; createdAt: number }>();
let memoryCakeSubmissions: Array<Record<string, unknown>> = [];
let memoryPublicEnquiries: Array<Record<string, unknown>> = [];

function ensureDirSafe(dir: string): boolean {
  try {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    return true;
  } catch {
    return false;
  }
}

function pruneOldHostedInvoices(): void {
  try {
    if (!ensureDirSafe(INVOICE_STORE_DIR)) return;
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
          // ignore
        }
        try {
          fs.unlinkSync(path.join(INVOICE_STORE_DIR, `${token}.json`));
        } catch {
          // ignore
        }
      }
    });
  } catch {
    // non-fatal cleanup error
  }
}

function resolvePublicOrigin(req: Request): string {
  const forwardedHost = (req.get('x-forwarded-host') || req.get('host') || '')
    .split(',')[0]
    .trim();
  const forwardedProto = (req.get('x-forwarded-proto') || req.protocol || 'https')
    .split(',')[0]
    .trim();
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

function readCakeSubmissions(): Array<Record<string, unknown>> {
  try {
    if (ensureDirSafe(CAKE_DIR) && fs.existsSync(CAKE_SUBMISSIONS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CAKE_SUBMISSIONS_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        memoryCakeSubmissions = parsed as Array<Record<string, unknown>>;
        return memoryCakeSubmissions;
      }
    }
  } catch {
    // fall back to in-memory copy
  }
  return memoryCakeSubmissions;
}

function writeCakeSubmissions(nextList: Array<Record<string, unknown>>): void {
  const trimmed = nextList.slice(0, 80);
  memoryCakeSubmissions = trimmed;
  try {
    if (ensureDirSafe(CAKE_DIR)) {
      fs.writeFileSync(CAKE_SUBMISSIONS_FILE, JSON.stringify(trimmed), 'utf8');
    }
  } catch {
    // keep in-memory copy
  }
}

function readPublicEnquiryInbox(): Array<Record<string, unknown>> {
  try {
    if (ensureDirSafe(CAKE_DIR) && fs.existsSync(PUBLIC_ENQUIRIES_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(PUBLIC_ENQUIRIES_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        memoryPublicEnquiries = parsed as Array<Record<string, unknown>>;
        return memoryPublicEnquiries;
      }
    }
  } catch {
    // fall back to in-memory copy
  }
  return memoryPublicEnquiries;
}

function writePublicEnquiryInbox(nextList: Array<Record<string, unknown>>): void {
  const trimmed = nextList.slice(0, 200);
  memoryPublicEnquiries = trimmed;
  try {
    if (ensureDirSafe(CAKE_DIR)) {
      fs.writeFileSync(PUBLIC_ENQUIRIES_FILE, JSON.stringify(trimmed), 'utf8');
    }
  } catch {
    // keep in-memory copy
  }
}

export function attachExtraApiRoutes(app: Router): void {
  // Store generated A4 PDF invoice and return direct HTTPS link for WhatsApp dispatch & download
  app.post(
    '/api/invoices/host-pdf',
    express.json({ limit: '12mb' }),
    async (req: Request, res: Response) => {
      try {
        const authResult = await verifyStaffRequest(req as unknown as VercelRequestLike);
        if (!authResult.ok) {
          res.status(authResult.status).json({ ok: false, error: authResult.error });
          return;
        }

        const body = (req.body || {}) as {
          filename?: unknown;
          pdfBase64?: unknown;
        };

        const parsedPdf = parseValidatedPdfPayload(body.pdfBase64);
        if (!parsedPdf.ok) {
          res.status(400).json({ ok: false, error: parsedPdf.error });
          return;
        }

        const filename = sanitizePdfFilename(body.filename);
        const token = crypto.randomBytes(24).toString('base64url');
        const createdAt = Date.now();

        let savedToDisk = false;
        try {
          if (ensureDirSafe(INVOICE_STORE_DIR)) {
            fs.writeFileSync(path.join(INVOICE_STORE_DIR, `${token}.pdf`), parsedPdf.buffer);
            fs.writeFileSync(
              path.join(INVOICE_STORE_DIR, `${token}.json`),
              JSON.stringify({ filename, createdAt })
            );
            pruneOldHostedInvoices();
            savedToDisk = true;
          }
        } catch {
          savedToDisk = false;
        }

        if (!savedToDisk) {
          memoryInvoices.set(token, { buffer: parsedPdf.buffer, filename, createdAt });
          if (memoryInvoices.size > 40) {
            const oldestKey = memoryInvoices.keys().next().value;
            if (oldestKey) memoryInvoices.delete(oldestKey);
          }
        }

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
      res.status(400).json({ ok: false, error: 'Invalid invoice reference.' });
      return;
    }

    let safeFilename = sanitizePdfFilename(req.params.filename);
    const pdfPath = path.join(INVOICE_STORE_DIR, `${token}.pdf`);
    if (fs.existsSync(pdfPath)) {
      try {
        const metaPath = path.join(INVOICE_STORE_DIR, `${token}.json`);
        if (fs.existsSync(metaPath)) {
          const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as { filename?: string };
          if (meta.filename) safeFilename = sanitizePdfFilename(meta.filename);
        }
      } catch {
        // use sanitized URL filename
      }
      const disposition = req.query.download === '1' ? 'attachment' : 'inline';
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `${disposition}; filename="${safeFilename}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.sendFile(pdfPath);
      return;
    }

    const mem = memoryInvoices.get(token);
    if (mem) {
      safeFilename = sanitizePdfFilename(mem.filename);
      const disposition = req.query.download === '1' ? 'attachment' : 'inline';
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `${disposition}; filename="${safeFilename}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.status(200).send(mem.buffer);
      return;
    }

    res
      .status(404)
      .json({ ok: false, error: 'This A4 invoice PDF link has expired or does not exist.' });
  });

  // Serve fallback local cake reference image if present
  app.get('/api/cake-designs/image/:filename', (req: Request, res: Response) => {
    const rawName = String(req.params.filename || '').trim();
    if (!/^cake_[a-f0-9]{16,64}\.(png|jpg|webp)$/i.test(rawName)) {
      res.status(400).json({ ok: false, error: 'Invalid cake image filename.' });
      return;
    }
    const filePath = path.resolve(CAKE_DIR, rawName);
    if (!filePath.startsWith(CAKE_DIR + path.sep) || !fs.existsSync(filePath)) {
      res.status(404).json({ ok: false, error: 'Cake image not found.' });
      return;
    }
    const ext = path.extname(rawName).toLowerCase();
    const mime =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(filePath);
  });

  // Cake design blueprint submissions (public GET + POST, matching server.ts)
  app.get('/api/cake-designs/submissions', (_req: Request, res: Response) => {
    res.json({ ok: true, designs: readCakeSubmissions() });
  });

  app.post(
    '/api/cake-designs/submissions',
    express.json({ limit: '4mb' }),
    (req: Request, res: Response) => {
      try {
        const body = (req.body || {}) as { design?: Record<string, unknown> };
        const design = body.design;
        if (
          !design ||
          typeof design !== 'object' ||
          typeof design.id !== 'string' ||
          typeof design.lockCode !== 'string'
        ) {
          res.status(400).json({ ok: false, error: 'Invalid cake design payload.' });
          return;
        }
        const existing = readCakeSubmissions();
        const filtered = existing.filter(
          (entry) => entry.id !== design.id && entry.lockCode !== design.lockCode
        );
        writeCakeSubmissions([design, ...filtered]);
        res.json({ ok: true, design });
      } catch (err) {
        console.error('Cake design submission error:', err);
        res.status(500).json({ ok: false, error: 'Unable to save cake blueprint.' });
      }
    }
  );

  // Public Storefront Multi-Service Event Enquiry Inbox (Visitor Bridge -> Staff Inbox Sync)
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
          enquiryCode: String(
            body.enquiryCode || `ENQ-${Math.floor(1000 + Math.random() * 9000)}`
          ).slice(0, 40),
          source: 'storefront_basket',
          customerUid: String(
            body.customerUid || `guest_${crypto.randomBytes(4).toString('hex')}`
          ).slice(0, 120),
          customerName,
          customerPhone,
          ...(body.customerEmail
            ? { customerEmail: String(body.customerEmail).trim().slice(0, 254) }
            : {}),
          eventTitle,
          eventType: String(body.eventType || 'Wedding').trim().slice(0, 80),
          eventStartDate: String(body.eventStartDate || nowIso.slice(0, 10)).slice(0, 40),
          venueText: String(body.venueText || 'Venue TBD').trim().slice(0, 240),
          estimatedGuestCount: Math.max(
            1,
            Math.min(100000, Number(body.estimatedGuestCount || 100))
          ),
          items,
          estimatedTotalInr: Math.max(0, Number(body.estimatedTotalInr || 0)),
          notes: String(body.notes || '').trim().slice(0, 2000),
          status: 'New',
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
        };

        const existing = readPublicEnquiryInbox().filter((e) => e.id !== enquiry.id);
        writePublicEnquiryInbox([enquiry, ...existing]);
        res.json({ ok: true, enquiry });
      } catch (err) {
        console.error('Public enquiry submit error:', err);
        res.status(500).json({ ok: false, error: 'Unable to submit enquiry.' });
      }
    }
  );

  app.get('/api/enquiries/public-inbox', async (req: Request, res: Response) => {
    const authCheck = await verifyStaffRequest(req as unknown as VercelRequestLike);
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
      const authCheck = await verifyStaffRequest(req as unknown as VercelRequestLike);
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
      writePublicEnquiryInbox(updated);
      res.json({ ok: true });
    }
  );
}
