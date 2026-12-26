import {
  ensureMethod,
  sendJson,
  setNoStoreHeaders,
  type VercelRequestLike,
  type VercelResponseLike,
} from './_lib/shared.js';

export default function handler(req: VercelRequestLike, res: VercelResponseLike) {
  if (!ensureMethod(req, res, ['GET'])) return;
  const nowMs = Date.now();
  setNoStoreHeaders(res);
  sendJson(res, 200, {
    ok: true,
    nowMs,
    iso: new Date(nowMs).toISOString(),
    timezone: 'Asia/Kolkata',
    offsetMinutes: 330,
  });
}
