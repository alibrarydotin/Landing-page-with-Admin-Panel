import {
  ensureMethod,
  isAllowedProviderPublicUrl,
  parseJsonBody,
  sendJson,
  setNoStoreHeaders,
  verifyStaffRequest,
  type ExternalMediaProviderId,
  type VercelRequestLike,
  type VercelResponseLike,
} from '../_lib/shared.js';

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  if (!ensureMethod(req, res, ['POST'])) return;
  setNoStoreHeaders(res);

  try {
    const authCheck = await verifyStaffRequest(req);
    if (!authCheck.ok) {
      sendJson(res, authCheck.status, { ok: false, error: authCheck.error });
      return;
    }

    const parsed = await parseJsonBody<{ provider?: unknown; publicUrl?: unknown }>(req, 16 * 1024);
    if (!parsed.ok) {
      sendJson(res, parsed.status, { ok: false, error: parsed.error });
      return;
    }

    const provider = String(parsed.data.provider || '').trim().toLowerCase() as
      | ExternalMediaProviderId
      | 'google-bucket';
    const publicUrl = String(parsed.data.publicUrl || '').trim();

    if (!isAllowedProviderPublicUrl(publicUrl, provider)) {
      sendJson(res, 400, {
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
        sendJson(res, 200, {
          ok: true,
          verified: false,
          httpStatus: headRes.status,
          warning: `Upload returned URL, but verification received HTTP ${headRes.status}. Check bucket public access.`,
        });
        return;
      }

      sendJson(res, 200, {
        ok: true,
        verified: true,
        httpStatus: headRes.status,
        contentType: headRes.headers.get('content-type') || '',
      });
    } catch {
      sendJson(res, 200, {
        ok: true,
        verified: false,
        httpStatus: 0,
        warning: 'URL domain matches provider, but HEAD check timed out or was blocked by CDN.',
      });
    }
  } catch (err) {
    console.error('Cloud media verify-upload error:', err);
    sendJson(res, 500, { ok: false, error: 'Failed to verify uploaded media URL.' });
  }
}
