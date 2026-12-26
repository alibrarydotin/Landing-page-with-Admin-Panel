import {
  getHeader,
  sendJson,
  setNoStoreHeaders,
  type VercelRequestLike,
  type VercelResponseLike,
} from '../server/vercel-api/_lib/shared';
import serverTimeHandler from '../server/vercel-api/server-time';
import mediaProvidersStatusHandler from '../server/vercel-api/media/providers/status';
import mediaSignUploadHandler from '../server/vercel-api/media/sign-upload';
import mediaVerifyUploadHandler from '../server/vercel-api/media/verify-upload';
import mediaDeleteHandler from '../server/vercel-api/media/delete';
import mediaImageKitFilesHandler from '../server/vercel-api/media/imagekit-files';
import mediaCloudinaryFilesHandler from '../server/vercel-api/media/cloudinary-files';
import cakeDesignsHostImageHandler from '../server/vercel-api/cake-designs/host-image';
import vaultEnvInventoryHandler from '../server/vercel-api/vault/env-inventory';
import vaultFirestoreRulesHandler from '../server/vercel-api/vault/firestore-rules';
import vaultFxRateHandler from '../server/vercel-api/vault/fx-rate';
import whatsappStatusHandler from '../server/vercel-api/whatsapp/status';
import whatsappWebhookHandler from '../server/vercel-api/whatsapp/webhook';
import whatsappSendInvoicePdfHandler from '../server/vercel-api/whatsapp/send-invoice-pdf';

export const config = {
  api: {
    // Keep raw stream intact so /api/whatsapp/webhook HMAC verification works
    // and parseJsonBody() handles JSON routes transparently.
    bodyParser: false,
  },
};

type ApiHandler = (req: VercelRequestLike, res: VercelResponseLike) => Promise<void> | void;

const ROUTES: Record<string, ApiHandler> = {
  '/api/server-time': serverTimeHandler,
  '/api/media/providers/status': mediaProvidersStatusHandler,
  '/api/media/sign-upload': mediaSignUploadHandler,
  '/api/media/verify-upload': mediaVerifyUploadHandler,
  '/api/media/delete': mediaDeleteHandler,
  '/api/media/imagekit-files': mediaImageKitFilesHandler,
  '/api/media/cloudinary-files': mediaCloudinaryFilesHandler,
  '/api/cake-designs/host-image': cakeDesignsHostImageHandler,
  '/api/vault/env-inventory': vaultEnvInventoryHandler,
  '/api/vault/firestore-rules': vaultFirestoreRulesHandler,
  '/api/vault/fx-rate': vaultFxRateHandler,
  '/api/whatsapp/status': whatsappStatusHandler,
  '/api/whatsapp/webhook': whatsappWebhookHandler,
  '/api/whatsapp/send-invoice-pdf': whatsappSendInvoicePdfHandler,
};

function normalizeApiPath(req: VercelRequestLike): string {
  const queryRoute = req.query?.__route;
  if (queryRoute) {
    const rawSeg = Array.isArray(queryRoute) ? queryRoute.join('/') : String(queryRoute);
    const clean = rawSeg.replace(/^\/+|\/+$/g, '');
    if (clean) return `/api/${clean}`;
  }

  const candidateUrl =
    getHeader(req, 'x-vercel-original-url') ||
    getHeader(req, 'x-forwarded-uri') ||
    req.url ||
    '';

  const pathname = candidateUrl.split('?')[0].split('#')[0] || '';
  const trimmed = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (!trimmed || trimmed === '/api' || trimmed === '/api/index' || trimmed === '/api/index.ts') {
    return '/api';
  }
  return trimmed;
}

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  const routePath = normalizeApiPath(req);
  const routeHandler = ROUTES[routePath];

  if (!routeHandler) {
    setNoStoreHeaders(res);
    sendJson(res, 404, { ok: false, error: `API endpoint not found: ${routePath}` });
    return;
  }

  try {
    await routeHandler(req, res);
  } catch (err) {
    console.error(`Unhandled API error at ${routePath}:`, err);
    setNoStoreHeaders(res);
    sendJson(res, 500, { ok: false, error: 'Internal server error.' });
  }
}
