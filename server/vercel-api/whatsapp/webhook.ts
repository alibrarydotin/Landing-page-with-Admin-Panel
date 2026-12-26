import crypto from 'node:crypto';
import {
  ensureMethod,
  getHeader,
  getQueryParam,
  readRawBody,
  sendJson,
  sendText,
  type VercelRequestLike,
  type VercelResponseLike,
} from '../_lib/shared.js';

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  if (!ensureMethod(req, res, ['GET', 'POST'])) return;

  if ((req.method || 'GET').toUpperCase() === 'GET') {
    const expectedToken = (process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || '').trim();
    const mode = getQueryParam(req, 'hub.mode');
    const token = getQueryParam(req, 'hub.verify_token');
    const challenge = getQueryParam(req, 'hub.challenge');

    if (!expectedToken) {
      sendText(res, 503, 'WHATSAPP_WEBHOOK_VERIFY_TOKEN is not configured.');
      return;
    }

    const tokenBuf = Buffer.from(token);
    const expectedBuf = Buffer.from(expectedToken);
    const tokenMatches =
      tokenBuf.length === expectedBuf.length && crypto.timingSafeEqual(tokenBuf, expectedBuf);

    if (mode === 'subscribe' && tokenMatches && challenge) {
      sendText(res, 200, challenge, 'text/plain; charset=utf-8');
      return;
    }

    sendText(res, 403, 'Webhook verification failed.');
    return;
  }

  try {
    const rawBody = await readRawBody(req, 2 * 1024 * 1024);
    const appSecret = (process.env.WHATSAPP_APP_SECRET || '').trim();

    if (appSecret) {
      const signatureHeader = getHeader(req, 'x-hub-signature-256');
      const expectedSignature = `sha256=${crypto
        .createHmac('sha256', appSecret)
        .update(rawBody)
        .digest('hex')}`;
      const sigBuf = Buffer.from(signatureHeader);
      const expBuf = Buffer.from(expectedSignature);
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        sendJson(res, 401, { ok: false, error: 'Invalid webhook signature.' });
        return;
      }
    }

    const payload = JSON.parse(rawBody.toString('utf8') || '{}') as { object?: string };
    if (payload.object !== 'whatsapp_business_account') {
      sendJson(res, 404, { ok: false });
      return;
    }

    sendJson(res, 200, { ok: true, received: true });
  } catch (err) {
    if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
      sendJson(res, 413, { ok: false, error: 'Webhook payload too large.' });
      return;
    }
    sendJson(res, 400, { ok: false, error: 'Invalid webhook payload.' });
  }
}
