import crypto from 'node:crypto';
import {
  buildR2PresignedUrl,
  ensureMethod,
  getCloudinaryEnv,
  getImageKitEnv,
  getR2Env,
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
    if (!authCheck.isOwner) {
      sendJson(res, 403, {
        ok: false,
        error: 'Only the Store Owner can permanently delete files from cloud storage.',
      });
      return;
    }

    const parsed = await parseJsonBody<{
      provider?: unknown;
      providerFileId?: unknown;
      resourceType?: unknown;
    }>(req, 16 * 1024);

    if (!parsed.ok) {
      sendJson(res, parsed.status, { ok: false, error: parsed.error });
      return;
    }

    const body = parsed.data;
    const provider = String(body.provider || '').trim().toLowerCase() as ExternalMediaProviderId;
    const providerFileId = String(body.providerFileId || '').trim();
    if (!providerFileId || providerFileId.length > 300 || providerFileId.includes('..')) {
      sendJson(res, 400, { ok: false, error: 'Valid provider file ID is required.' });
      return;
    }

    if (provider === 'cloudinary') {
      const env = getCloudinaryEnv();
      if (!env.configured) {
        sendJson(res, 503, { ok: false, error: 'Cloudinary server secrets are missing.' });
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
      const delJson = (await delRes.json().catch(() => ({}))) as {
        result?: string;
        error?: { message?: string };
      };
      if (!delRes.ok || (delJson.result !== 'ok' && delJson.result !== 'not found')) {
        sendJson(res, 502, {
          ok: false,
          error: delJson.error?.message || 'Cloudinary refused to delete this file.',
        });
        return;
      }
      sendJson(res, 200, { ok: true, result: delJson.result });
      return;
    }

    if (provider === 'cloudflare-r2') {
      const env = getR2Env();
      if (!env.configured) {
        sendJson(res, 503, { ok: false, error: 'Cloudflare R2 server secrets are missing.' });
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
        sendJson(res, 502, {
          ok: false,
          error: `Cloudflare R2 delete failed with HTTP ${delRes.status}.`,
        });
        return;
      }
      sendJson(res, 200, { ok: true, result: 'deleted' });
      return;
    }

    if (provider === 'imagekit') {
      const env = getImageKitEnv();
      if (!env.configured) {
        sendJson(res, 503, { ok: false, error: 'ImageKit server secrets are missing.' });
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
        sendJson(res, 502, {
          ok: false,
          error: `ImageKit delete failed with HTTP ${delRes.status}.`,
        });
        return;
      }
      sendJson(res, 200, { ok: true, result: 'deleted' });
      return;
    }

    sendJson(res, 400, { ok: false, error: 'Unsupported provider for remote delete.' });
  } catch (err) {
    console.error('Cloud media delete error:', err);
    sendJson(res, 500, { ok: false, error: 'Failed to delete file from cloud provider.' });
  }
}
