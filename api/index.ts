import express, { type NextFunction, type Request, type Response } from 'express';
import { createAnalyticsSecurityController } from '../server/analyticsSecurityRouter.js';
import { createAttendanceRouter } from '../server/attendanceRouter.js';
import { createAudiobookRouter } from '../server/audiobookRouter.js';
import {
  BOOTSTRAPPED_OWNER_EMAILS,
  verifyStaffRequest,
  type VercelRequestLike,
  type VercelResponseLike,
} from '../server/vercel-api/_lib/shared.js';
import { attachExtraApiRoutes } from '../server/vercel-api/extraRoutes.js';
import serverTimeHandler from '../server/vercel-api/server-time.js';
import mediaProvidersStatusHandler from '../server/vercel-api/media/providers/status.js';
import mediaSignUploadHandler from '../server/vercel-api/media/sign-upload.js';
import mediaVerifyUploadHandler from '../server/vercel-api/media/verify-upload.js';
import mediaDeleteHandler from '../server/vercel-api/media/delete.js';
import mediaImageKitFilesHandler from '../server/vercel-api/media/imagekit-files.js';
import mediaCloudinaryFilesHandler from '../server/vercel-api/media/cloudinary-files.js';
import mediaLookupExistingHandler from '../server/vercel-api/media/lookup-existing.js';
import cakeDesignsHostImageHandler from '../server/vercel-api/cake-designs/host-image.js';
import vaultEnvInventoryHandler from '../server/vercel-api/vault/env-inventory.js';
import vaultFirestoreRulesHandler from '../server/vercel-api/vault/firestore-rules.js';
import vaultFxRateHandler from '../server/vercel-api/vault/fx-rate.js';
import whatsappStatusHandler from '../server/vercel-api/whatsapp/status.js';
import whatsappWebhookHandler from '../server/vercel-api/whatsapp/webhook.js';
import whatsappSendInvoicePdfHandler from '../server/vercel-api/whatsapp/send-invoice-pdf.js';

export const config = {
  api: {
    // Keep raw stream intact so /api/whatsapp/webhook HMAC verification works
    // and route-specific express.json() / parseJsonBody() handle JSON routes cleanly.
    bodyParser: false,
  },
};

type LegacyApiHandler = (req: VercelRequestLike, res: VercelResponseLike) => Promise<void> | void;

function wrapHandler(fn: LegacyApiHandler) {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      Promise.resolve(
        fn(req as unknown as VercelRequestLike, res as unknown as VercelResponseLike)
      ).catch(next);
    } catch (err) {
      next(err);
    }
  };
}

function sendSafeJsonError(
  res: VercelResponseLike,
  status: number,
  code: string,
  errorMessage: string
): void {
  const nodeRes = res as unknown as Response & { headersSent?: boolean; writableEnded?: boolean };
  if (nodeRes.headersSent || nodeRes.writableEnded) return;
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
  } catch {
    // ignore header mutation errors
  }
  res.statusCode = status;
  if (typeof res.status === 'function') {
    res.status(status);
  }
  const payload = { ok: false, code, error: errorMessage };
  if (typeof res.json === 'function') {
    res.json(payload);
    return;
  }
  res.end(JSON.stringify(payload));
}

function buildApiApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  const analyticsSecurity = createAnalyticsSecurityController(async (req) =>
    verifyStaffRequest(req as unknown as VercelRequestLike)
  );

  // Zero-Firestore-cost firewall probe detection, CORS allowlisting & active hosting monitor
  app.use(analyticsSecurity.securityAndHostingMiddleware);

  // Core clock & WhatsApp Cloud API (webhook stays raw-body for HMAC verification)
  app.all('/api/server-time', wrapHandler(serverTimeHandler));
  app.all('/api/whatsapp/status', wrapHandler(whatsappStatusHandler));
  app.all('/api/whatsapp/webhook', wrapHandler(whatsappWebhookHandler));
  app.all('/api/whatsapp/send-invoice-pdf', wrapHandler(whatsappSendInvoicePdfHandler));

  // Media routing & vault APIs
  app.all('/api/media/providers/status', wrapHandler(mediaProvidersStatusHandler));
  app.all('/api/media/sign-upload', wrapHandler(mediaSignUploadHandler));
  app.all('/api/media/verify-upload', wrapHandler(mediaVerifyUploadHandler));
  app.all('/api/media/delete', wrapHandler(mediaDeleteHandler));
  app.all('/api/media/imagekit-files', wrapHandler(mediaImageKitFilesHandler));
  app.all('/api/media/cloudinary-files', wrapHandler(mediaCloudinaryFilesHandler));
  app.all('/api/media/lookup-existing', wrapHandler(mediaLookupExistingHandler));
  app.all('/api/cake-designs/host-image', wrapHandler(cakeDesignsHostImageHandler));
  app.all('/api/vault/env-inventory', wrapHandler(vaultEnvInventoryHandler));
  app.all('/api/vault/firestore-rules', wrapHandler(vaultFirestoreRulesHandler));
  app.all('/api/vault/fx-rate', wrapHandler(vaultFxRateHandler));

  // Invoices, local cake-design fallback image, cake blueprint submissions & public enquiry inbox
  attachExtraApiRoutes(app);

  // Firewall alerts, hosting monitor & live traffic analytics routes
  analyticsSecurity.attachRoutes(app);

  // Face Attendance, admin security lock & payroll router (37 routes)
  app.use(
    '/api/attendance',
    createAttendanceRouter({
      verifyStaffRequest: (req) => verifyStaffRequest(req as unknown as VercelRequestLike),
      bootstrappedOwnerEmails: BOOTSTRAPPED_OWNER_EMAILS,
    })
  );

  // AI Hindi & English Audio Book Narrator translation API (server-side Gemini)
  app.use('/api/audiobook', createAudiobookRouter());

  // Guaranteed JSON 404 for unknown /api/* routes (never HTML fallback)
  app.use('/api', (req: Request, res: Response) => {
    sendSafeJsonError(
      res as unknown as VercelResponseLike,
      404,
      'API_NOT_FOUND',
      `API endpoint not found: ${req.method} ${req.path}`
    );
  });

  // Also guarantee JSON 404 if invoked at root path
  app.use((req: Request, res: Response) => {
    sendSafeJsonError(
      res as unknown as VercelResponseLike,
      404,
      'API_NOT_FOUND',
      `API endpoint not found: ${req.method} ${req.path}`
    );
  });

  // Guaranteed JSON error handler (handles malformed JSON SyntaxError as 400 JSON, never HTML)
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const errObj = (err || {}) as {
      status?: number;
      statusCode?: number;
      type?: string;
      code?: string;
      message?: string;
    };
    const isBodyParserSyntax =
      err instanceof SyntaxError && errObj.type === 'entity.parse.failed';
    const isTooLarge = errObj.type === 'entity.too.large';

    if (res.headersSent) {
      return;
    }

    if (isTooLarge) {
      sendSafeJsonError(
        res as unknown as VercelResponseLike,
        413,
        'PAYLOAD_TOO_LARGE',
        'Request payload is too large.'
      );
      return;
    }
    if (isBodyParserSyntax) {
      sendSafeJsonError(
        res as unknown as VercelResponseLike,
        400,
        'MALFORMED_JSON',
        'Malformed JSON request body.'
      );
      return;
    }

    const status =
      typeof errObj.status === 'number' && errObj.status >= 400 && errObj.status < 600
        ? errObj.status
        : typeof errObj.statusCode === 'number' &&
            errObj.statusCode >= 400 &&
            errObj.statusCode < 600
          ? errObj.statusCode
          : 500;

    console.error(`Unhandled API error at ${req.method} ${req.originalUrl || req.url}:`, err);
    sendSafeJsonError(
      res as unknown as VercelResponseLike,
      status,
      typeof errObj.code === 'string' && errObj.code ? errObj.code : 'INTERNAL_API_ERROR',
      status >= 500
        ? `Internal server error (${err instanceof Error ? err.name : 'Error'}).`
        : errObj.message || 'Request failed.'
    );
  });

  return app;
}

let cachedApp: ReturnType<typeof buildApiApp> | null = null;
function getApp() {
  if (!cachedApp) {
    cachedApp = buildApiApp();
  }
  return cachedApp;
}

function getHeaderValue(
  headers: Record<string, string | string[] | undefined> | undefined,
  name: string
): string {
  if (!headers) return '';
  const lower = name.toLowerCase();
  const val = headers[name] ?? headers[lower];
  if (typeof val === 'string') return val;
  if (Array.isArray(val) && val.length > 0) return String(val[0] ?? '');
  return '';
}

function normalizeIncomingUrl(req: VercelRequestLike): string {
  const rawUrl = req.url || '/';
  let parsed: URL;
  try {
    parsed = new URL(rawUrl, 'http://localhost');
  } catch {
    parsed = new URL('/', 'http://localhost');
  }

  // Prefer Vercel's rewritten __route param so /api/xyz and /api/xyz/subpath both resolve accurately
  const queryRoute = req.query?.__route ?? parsed.searchParams.get('__route') ?? undefined;
  if (queryRoute !== undefined) {
    const rawSeg = Array.isArray(queryRoute) ? queryRoute.join('/') : String(queryRoute);
    const cleanedSeg = rawSeg.replace(/^\/+|\/+$/g, '').replace(/^api\/?/i, '');
    parsed.searchParams.delete('__route');

    // Merge any query params Vercel populated onto req.query that aren't already on parsed.searchParams
    if (req.query && typeof req.query === 'object') {
      for (const [k, v] of Object.entries(req.query)) {
        if (k === '__route' || v === undefined) continue;
        if (!parsed.searchParams.has(k)) {
          if (Array.isArray(v)) {
            v.forEach((item) => parsed.searchParams.append(k, String(item)));
          } else {
            parsed.searchParams.set(k, String(v));
          }
        }
      }
      try {
        delete req.query.__route;
      } catch {
        // read-only query object
      }
    }

    const qs = parsed.searchParams.toString();
    const normalizedPath = cleanedSeg ? `/api/${cleanedSeg}` : '/api';
    return qs ? `${normalizedPath}?${qs}` : normalizedPath;
  }

  // Direct invocation / fallback using forwarded URL headers
  const forwarded =
    getHeaderValue(req.headers, 'x-vercel-original-url') ||
    getHeaderValue(req.headers, 'x-forwarded-uri');
  const candidate = forwarded || rawUrl;
  let candidateParsed: URL;
  try {
    candidateParsed = new URL(candidate, 'http://localhost');
  } catch {
    return '/api';
  }
  const cleanPath =
    candidateParsed.pathname.length > 1
      ? candidateParsed.pathname.replace(/\/+$/, '')
      : candidateParsed.pathname;

  const qs = candidateParsed.searchParams.toString();
  if (!cleanPath || cleanPath === '/' || cleanPath === '/api/index' || cleanPath === '/api/index.ts') {
    return qs ? `/api?${qs}` : '/api';
  }
  const finalPath = cleanPath.startsWith('/api') ? cleanPath : `/api${cleanPath}`;
  return qs ? `${finalPath}?${qs}` : finalPath;
}

// Note: Never call app.listen() here — Vercel manages the HTTP lifecycle for this serverless handler.
export default async function handler(req: VercelRequestLike, res: VercelResponseLike): Promise<void> {
  let app: ReturnType<typeof buildApiApp>;
  try {
    app = getApp();
  } catch (initErr) {
    console.error('Vercel API router initialization failed:', initErr);
    const label = initErr instanceof Error ? initErr.name : 'InitError';
    sendSafeJsonError(
      res,
      500,
      'API_INIT_ERROR',
      `Server API router failed to initialize (${label}).`
    );
    return;
  }

  try {
    req.url = normalizeIncomingUrl(req);

    await new Promise<void>((resolve) => {
      const nodeRes = res as unknown as Response & {
        writableEnded?: boolean;
        once?: (ev: string, cb: () => void) => unknown;
      };
      if (nodeRes.writableEnded) {
        resolve();
        return;
      }
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      if (typeof nodeRes.once === 'function') {
        nodeRes.once('finish', done);
        nodeRes.once('close', done);
      }
      try {
        app(req as unknown as Request, res as unknown as Response, (err?: unknown) => {
          if (err) {
            console.error('Express dispatch fallback error:', err);
            const label = err instanceof Error ? err.name : 'DispatchError';
            sendSafeJsonError(
              res,
              500,
              'API_DISPATCH_ERROR',
              `Internal server error (${label}).`
            );
          }
          done();
        });
      } catch (syncErr) {
        console.error('Synchronous Express dispatch error:', syncErr);
        const label = syncErr instanceof Error ? syncErr.name : 'SyncDispatchError';
        sendSafeJsonError(
          res,
          500,
          'API_DISPATCH_ERROR',
          `Internal server error (${label}).`
        );
        done();
      }
      if (typeof nodeRes.once !== 'function') {
        done();
      }
    });
  } catch (err) {
    console.error('Fatal Vercel API router error:', err);
    const label = err instanceof Error ? err.name : 'UnhandledError';
    sendSafeJsonError(
      res,
      500,
      'API_FATAL_ERROR',
      `Internal server error (${label}).`
    );
  }
}
