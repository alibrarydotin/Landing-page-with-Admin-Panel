import crypto from 'node:crypto';
import {
  buildR2PresignedUrl,
  classifyMediaMime,
  ensureMethod,
  getCloudinaryEnv,
  getImageKitEnv,
  getR2Env,
  MEDIA_UPLOADER_ROLES,
  parseJsonBody,
  sanitizeMediaFolder,
  sanitizeMediaSegment,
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
    if (!authCheck.isOwner && !MEDIA_UPLOADER_ROLES.has(authCheck.role)) {
      sendJson(res, 403, {
        ok: false,
        error: 'Only Store Owner or Outlet Manager can upload files to cloud storage.',
      });
      return;
    }

    const parsed = await parseJsonBody<{
      provider?: unknown;
      fileName?: unknown;
      mimeType?: unknown;
      fileSizeBytes?: unknown;
      category?: unknown;
    }>(req, 64 * 1024);

    if (!parsed.ok) {
      sendJson(res, parsed.status, { ok: false, error: parsed.error });
      return;
    }

    const body = parsed.data;
    const provider = String(body.provider || '').trim().toLowerCase() as ExternalMediaProviderId;
    if (!['cloudinary', 'cloudflare-r2', 'imagekit'].includes(provider)) {
      sendJson(res, 400, {
        ok: false,
        error: 'Invalid storage provider selected for server-signed upload.',
      });
      return;
    }

    const mimeCheck = classifyMediaMime(String(body.mimeType || ''));
    if (!mimeCheck.ok) {
      sendJson(res, 400, { ok: false, error: mimeCheck.error });
      return;
    }

    const fileSizeBytes = Number(body.fileSizeBytes || 0);
    if (!Number.isFinite(fileSizeBytes) || fileSizeBytes <= 0) {
      sendJson(res, 400, { ok: false, error: 'File appears to be empty.' });
      return;
    }
    if (fileSizeBytes > mimeCheck.maxBytes) {
      const maxMb = Math.round(mimeCheck.maxBytes / (1024 * 1024));
      sendJson(res, 400, {
        ok: false,
        error: `File exceeds the ${maxMb} MB limit for ${mimeCheck.kind} uploads.`,
      });
      return;
    }

    const stem = sanitizeMediaSegment(body.fileName, 'asset');
    const folder = sanitizeMediaFolder(body.category);
    const uniqueId = `${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
    const finalFileName = `${stem}-${uniqueId}${mimeCheck.ext}`;

    if (provider === 'cloudinary') {
      const env = getCloudinaryEnv();
      if (!env.configured) {
        sendJson(res, 503, {
          ok: false,
          error: `Cloudinary is not configured on the server. Missing: ${env.missing.join(', ')}.`,
        });
        return;
      }
      const resourceType =
        mimeCheck.kind === 'video' ? 'video' : mimeCheck.kind === 'document' ? 'raw' : 'image';
      const timestamp = Math.floor(Date.now() / 1000);
      const publicId =
        resourceType === 'raw' ? `${stem}-${uniqueId}${mimeCheck.ext}` : `${stem}-${uniqueId}`;
      const signBase = `folder=${folder}&public_id=${publicId}&timestamp=${timestamp}${env.apiSecret}`;
      const signature = crypto.createHash('sha1').update(signBase).digest('hex');

      sendJson(res, 200, {
        ok: true,
        provider: 'cloudinary',
        fileKind: mimeCheck.kind,
        method: 'POST',
        uploadUrl: `https://api.cloudinary.com/v1_1/${encodeURIComponent(env.cloudName)}/${resourceType}/upload`,
        resourceType,
        fields: {
          api_key: env.apiKey,
          timestamp: String(timestamp),
          signature,
          folder,
          public_id: publicId,
        },
      });
      return;
    }

    if (provider === 'cloudflare-r2') {
      const env = getR2Env();
      if (!env.configured) {
        sendJson(res, 503, {
          ok: false,
          error: `Cloudflare R2 is not configured on the server. Missing: ${env.missing.join(', ')}.`,
        });
        return;
      }
      const objectKey = `${folder}/${finalFileName}`;
      const signed = buildR2PresignedUrl({
        method: 'PUT',
        accountId: env.accountId,
        accessKeyId: env.accessKeyId,
        secretAccessKey: env.secretAccessKey,
        bucketName: env.bucketName,
        objectKey,
        expiresInSec: 300,
      });
      const publicUrl = `${env.publicBaseUrl}/${objectKey
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`;

      sendJson(res, 200, {
        ok: true,
        provider: 'cloudflare-r2',
        fileKind: mimeCheck.kind,
        method: 'PUT',
        uploadUrl: signed.url,
        objectKey,
        publicUrl,
        headers: {
          'Content-Type': String(body.mimeType || 'application/octet-stream'),
        },
      });
      return;
    }

    if (provider === 'imagekit') {
      const env = getImageKitEnv();
      if (!env.configured) {
        sendJson(res, 503, {
          ok: false,
          error: `ImageKit is not configured on the server. Missing: ${env.missing.join(', ')}.`,
        });
        return;
      }
      const token = crypto.randomUUID();
      const expire = Math.floor(Date.now() / 1000) + 300;
      const signature = crypto
        .createHmac('sha1', env.privateKey)
        .update(`${token}${expire}`)
        .digest('hex');

      sendJson(res, 200, {
        ok: true,
        provider: 'imagekit',
        fileKind: mimeCheck.kind,
        method: 'POST',
        uploadUrl: 'https://upload.imagekit.io/api/v1/files/upload',
        fields: {
          publicKey: env.publicKey,
          token,
          expire: String(expire),
          signature,
          fileName: finalFileName,
          folder: `/${folder}`,
          useUniqueFileName: 'false',
        },
      });
      return;
    }
  } catch (err) {
    console.error('Cloud media sign-upload error:', err);
    sendJson(res, 500, {
      ok: false,
      error: 'Could not generate secure upload credentials. Please try again.',
    });
  }
}
