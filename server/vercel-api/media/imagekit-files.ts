import {
  ensureMethod,
  getImageKitEnv,
  sendJson,
  setNoStoreHeaders,
  verifyStaffRequest,
  type VercelRequestLike,
  type VercelResponseLike,
} from '../_lib/shared.js';

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  if (!ensureMethod(req, res, ['GET'])) return;
  setNoStoreHeaders(res);

  try {
    const authCheck = await verifyStaffRequest(req);
    if (!authCheck.ok) {
      sendJson(res, authCheck.status, { ok: false, error: authCheck.error });
      return;
    }

    const env = getImageKitEnv();
    if (!env.configured) {
      sendJson(res, 503, {
        ok: false,
        error: 'ImageKit is not configured on the server.',
      });
      return;
    }

    const basicAuth = Buffer.from(`${env.privateKey}:`).toString('base64');
    const listRes = await fetch('https://api.imagekit.io/v1/files?sort=DESC_CREATED&limit=100', {
      headers: { Authorization: `Basic ${basicAuth}` },
    });
    const raw = (await listRes.json().catch(() => null)) as
      | Array<{
          fileId?: string;
          name?: string;
          filePath?: string;
          url?: string;
          size?: number;
          mime?: string;
          fileType?: string;
          width?: number;
          height?: number;
          createdAt?: string;
        }>
      | { message?: string }
      | null;

    if (!listRes.ok || !Array.isArray(raw)) {
      sendJson(res, 502, {
        ok: false,
        error:
          (raw && !Array.isArray(raw) && raw.message) || 'Could not list files from ImageKit.',
      });
      return;
    }

    const files = raw
      .filter((f) => f && f.fileId && f.url && String(f.url).startsWith('https://'))
      .map((f) => {
        const mime = (f.mime || '').toLowerCase();
        const nameLower = (f.name || '').toLowerCase();
        const fileKind: 'image' | 'video' | 'document' =
          mime.startsWith('video/') || /\.(mp4|webm|mov)$/i.test(nameLower)
            ? 'video'
            : mime === 'application/pdf' || nameLower.endsWith('.pdf')
              ? 'document'
              : 'image';
        const folderParts = String(f.filePath || '').split('/').filter(Boolean);
        const category =
          folderParts.length >= 3 && folderParts[0] === 'one-more-scoop'
            ? folderParts[1]
            : 'general';
        return {
          providerFileId: String(f.fileId),
          fileName: String(f.name || 'imagekit-file'),
          publicUrl: String(f.url),
          sizeBytes: Math.max(1, Number(f.size || 1)),
          mimeType:
            mime ||
            (fileKind === 'video'
              ? 'video/mp4'
              : fileKind === 'document'
                ? 'application/pdf'
                : nameLower.endsWith('.png')
                  ? 'image/png'
                  : nameLower.endsWith('.webp')
                    ? 'image/webp'
                    : 'image/jpeg'),
          fileKind,
          category,
          width: typeof f.width === 'number' && f.width > 0 ? f.width : undefined,
          height: typeof f.height === 'number' && f.height > 0 ? f.height : undefined,
          createdAtIso: f.createdAt || new Date().toISOString(),
        };
      });

    sendJson(res, 200, { ok: true, files });
  } catch (err) {
    console.error('ImageKit list files error:', err);
    sendJson(res, 500, { ok: false, error: 'Failed to fetch files from ImageKit.' });
  }
}
