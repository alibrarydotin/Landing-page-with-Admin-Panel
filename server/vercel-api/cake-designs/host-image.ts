import crypto from 'node:crypto';
import {
  buildR2PresignedUrl,
  ensureMethod,
  getCloudinaryEnv,
  getImageKitEnv,
  getR2Env,
  hasValidImageMagicBytes,
  parseJsonBody,
  sendJson,
  setNoStoreHeaders,
  type VercelRequestLike,
  type VercelResponseLike,
} from '../_lib/shared.js';
import { findExistingFileInConnectedClouds } from '../_lib/cloudLookup.js';

const CAKE_ORDER_FOLDER = 'Cake Design Order';

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  if (!ensureMethod(req, res, ['POST'])) return;
  setNoStoreHeaders(res);

  try {
    const parsed = await parseJsonBody<{
      dataUrl?: unknown;
      filename?: unknown;
      preferredProvider?: unknown;
    }>(req, 4 * 1024 * 1024);

    if (!parsed.ok) {
      sendJson(res, parsed.status, { ok: false, error: parsed.error });
      return;
    }

    const body = parsed.data;
    const dataUrl = typeof body.dataUrl === 'string' ? body.dataUrl.trim() : '';
    const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i);
    if (!match) {
      sendJson(res, 400, {
        ok: false,
        error: 'Please upload a valid PNG, JPG, or WEBP cake image.',
      });
      return;
    }

    const rawMime = match[1].toLowerCase();
    const mime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
    const ext: 'png' | 'jpg' | 'webp' = mime.includes('png')
      ? 'png'
      : mime.includes('webp')
        ? 'webp'
        : 'jpg';
    const imgBuffer = Buffer.from(match[2], 'base64');
    if (imgBuffer.length < 100 || imgBuffer.length > 3 * 1024 * 1024) {
      sendJson(res, 400, { ok: false, error: 'Cake image size must be under 3 MB.' });
      return;
    }
    if (!hasValidImageMagicBytes(imgBuffer, ext)) {
      sendJson(res, 400, {
        ok: false,
        error: 'File contents do not match a valid PNG, JPG, or WEBP image.',
      });
      return;
    }

    const rawStem = typeof body.filename === 'string' ? body.filename : 'cake-ref';
    const cleanStem =
      rawStem
        .replace(/\.[^.]+$/, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 36) || 'cake-ref';
    const uniqueSuffix = `${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}`;
    const safeCloudFileName = `${cleanStem}-${uniqueSuffix}.${ext}`;

    const requestedProvider =
      typeof body.preferredProvider === 'string'
        ? body.preferredProvider.trim().toLowerCase()
        : '';
    const candidateOrder: Array<'cloudinary' | 'imagekit' | 'cloudflare-r2'> = [];
    if (
      requestedProvider === 'cloudinary' ||
      requestedProvider === 'imagekit' ||
      requestedProvider === 'cloudflare-r2'
    ) {
      candidateOrder.push(requestedProvider);
    }
    // Policy: Customer Cake Order images -> Cloudinary FIRST
    for (const p of ['cloudinary', 'imagekit', 'cloudflare-r2'] as const) {
      if (!candidateOrder.includes(p)) candidateOrder.push(p);
    }

    // Silent Zero-Duplicate check across all connected cloud folders before uploading
    try {
      const existingCakeAsset = await findExistingFileInConnectedClouds({
        fileName: rawStem,
        mimeType: mime,
        preferredProvider: requestedProvider || 'cloudinary',
      });
      if (existingCakeAsset) {
        sendJson(res, 200, {
          ok: true,
          imageUrl: existingCakeAsset.publicUrl,
          provider: existingCakeAsset.provider,
          folder: CAKE_ORDER_FOLDER,
        });
        return;
      }
    } catch {
      // Fail-safe: silently fall back to standard upload
    }

    for (const provider of candidateOrder) {
      if (provider === 'cloudinary') {
        const env = getCloudinaryEnv();
        if (!env.configured) continue;
        try {
          const timestamp = Math.floor(Date.now() / 1000);
          const publicId = `${cleanStem}-${uniqueSuffix}`;
          const signBase = `folder=${CAKE_ORDER_FOLDER}&public_id=${publicId}&timestamp=${timestamp}${env.apiSecret}`;
          const signature = crypto.createHash('sha1').update(signBase).digest('hex');

          const form = new FormData();
          form.append('file', `data:${mime};base64,${match[2]}`);
          form.append('api_key', env.apiKey);
          form.append('timestamp', String(timestamp));
          form.append('signature', signature);
          form.append('folder', CAKE_ORDER_FOLDER);
          form.append('public_id', publicId);

          const upRes = await fetch(
            `https://api.cloudinary.com/v1_1/${encodeURIComponent(env.cloudName)}/image/upload`,
            { method: 'POST', body: form }
          );
          const upJson = (await upRes.json().catch(() => ({}))) as { secure_url?: string };
          if (
            upRes.ok &&
            typeof upJson.secure_url === 'string' &&
            upJson.secure_url.startsWith('https://')
          ) {
            sendJson(res, 200, {
              ok: true,
              imageUrl: upJson.secure_url,
              provider: 'cloudinary',
              folder: CAKE_ORDER_FOLDER,
            });
            return;
          }
        } catch (cloudErr) {
          console.error('Cloudinary cake order upload failed, trying fallback:', cloudErr);
        }
      }

      if (provider === 'imagekit') {
        const env = getImageKitEnv();
        if (!env.configured) continue;
        try {
          const form = new FormData();
          form.append('file', new Blob([imgBuffer], { type: mime }), safeCloudFileName);
          form.append('fileName', safeCloudFileName);
          form.append('folder', `/${CAKE_ORDER_FOLDER}`);
          form.append('useUniqueFileName', 'false');
          const basicAuth = Buffer.from(`${env.privateKey}:`).toString('base64');
          const upRes = await fetch('https://upload.imagekit.io/api/v1/files/upload', {
            method: 'POST',
            headers: { Authorization: `Basic ${basicAuth}` },
            body: form,
          });
          const upJson = (await upRes.json().catch(() => ({}))) as { url?: string };
          if (upRes.ok && typeof upJson.url === 'string' && upJson.url.startsWith('https://')) {
            sendJson(res, 200, {
              ok: true,
              imageUrl: upJson.url,
              provider: 'imagekit',
              folder: CAKE_ORDER_FOLDER,
            });
            return;
          }
        } catch (cloudErr) {
          console.error('ImageKit cake order upload failed, trying fallback:', cloudErr);
        }
      }

      if (provider === 'cloudflare-r2') {
        const env = getR2Env();
        if (!env.configured) continue;
        try {
          const objectKey = `${CAKE_ORDER_FOLDER}/${safeCloudFileName}`;
          const signed = buildR2PresignedUrl({
            method: 'PUT',
            accountId: env.accountId,
            accessKeyId: env.accessKeyId,
            secretAccessKey: env.secretAccessKey,
            bucketName: env.bucketName,
            objectKey,
            expiresInSec: 300,
          });
          const upRes = await fetch(signed.url, {
            method: 'PUT',
            headers: { 'Content-Type': mime },
            body: imgBuffer,
          });
          if (upRes.ok) {
            const publicUrl = `${env.publicBaseUrl}/${objectKey
              .split('/')
              .map(encodeURIComponent)
              .join('/')}`;
            sendJson(res, 200, {
              ok: true,
              imageUrl: publicUrl,
              provider: 'cloudflare-r2',
              folder: CAKE_ORDER_FOLDER,
            });
            return;
          }
        } catch (cloudErr) {
          console.error('R2 cake order upload failed, trying fallback:', cloudErr);
        }
      }
    }

    sendJson(res, 503, {
      ok: false,
      error:
        'Cloud media storage is not configured on this deployment. Add Cloudinary, ImageKit, or R2 environment variables in Vercel.',
    });
  } catch (err) {
    console.error('Cake reference image upload error:', err);
    sendJson(res, 500, { ok: false, error: 'Unable to save cake reference image.' });
  }
}
