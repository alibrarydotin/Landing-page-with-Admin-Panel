import {
  ensureMethod,
  getWhatsAppConfig,
  sendJson,
  setNoStoreHeaders,
  type VercelRequestLike,
  type VercelResponseLike,
} from '../_lib/shared.js';

export default function handler(req: VercelRequestLike, res: VercelResponseLike) {
  if (!ensureMethod(req, res, ['GET'])) return;
  setNoStoreHeaders(res);

  const cfg = getWhatsAppConfig();
  const webhookReady = Boolean((process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || '').trim());
  sendJson(res, 200, {
    configured: Boolean(cfg),
    hasTemplate: Boolean(cfg?.templateName),
    webhookReady,
    mode: cfg ? 'direct-cloud-api' : 'instant-pdf-link',
  });
}
