import {
  ensureMethod,
  getCloudinaryEnv,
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

    const env = getCloudinaryEnv();
    if (!env.configured) {
      sendJson(res, 503, {
        ok: false,
        error: `Cloudinary is not configured on the server. Missing: ${env.missing.join(', ')}.`,
      });
      return;
    }

    const basicAuth = Buffer.from(`${env.apiKey}:${env.apiSecret}`).toString('base64');
    const resourceTypes: Array<'image' | 'video' | 'raw'> = ['image', 'video', 'raw'];
    const results = await Promise.all(
      resourceTypes.map(async (rt) => {
        const url = `https://api.cloudinary.com/v1_1/${encodeURIComponent(env.cloudName)}/resources/${rt}?max_results=100`;
        const r = await fetch(url, { headers: { Authorization: `Basic ${basicAuth}` } });
        if (!r.ok) return [] as Array<Record<string, unknown>>;
        const json = (await r.json().catch(() => ({}))) as {
          resources?: Array<Record<string, unknown>>;
        };
        return Array.isArray(json.resources) ? json.resources : [];
      })
    );

    const isBuiltInSample = (publicId: string) => {
      const lower = publicId.toLowerCase();
      return (
        lower === 'sample' ||
        lower === 'main-sample' ||
        lower.startsWith('samples/') ||
        lower.startsWith('cld-sample')
      );
    };

    const files = results
      .flat()
      .filter((f) => {
        const pid = String(f.public_id || '');
        const secureUrl = String(f.secure_url || '');
        return Boolean(pid) && secureUrl.startsWith('https://') && !isBuiltInSample(pid);
      })
      .map((f) => {
        const publicId = String(f.public_id || '');
        const rtRaw = String(f.resource_type || 'image');
        const resourceType: 'image' | 'video' | 'raw' =
          rtRaw === 'video' ? 'video' : rtRaw === 'raw' ? 'raw' : 'image';
        const format = String(f.format || '').toLowerCase();
        const fileKind: 'image' | 'video' | 'document' =
          resourceType === 'video' ? 'video' : resourceType === 'raw' ? 'document' : 'image';
        const parts = publicId.split('/').filter(Boolean);
        const rawName = parts[parts.length - 1] || 'cloudinary-file';
        const fileName =
          format && !rawName.toLowerCase().endsWith(`.${format}`)
            ? `${rawName}.${format}`
            : rawName;
        const folderParts = String(f.asset_folder || f.folder || '')
          .split('/')
          .filter(Boolean);
        const category =
          folderParts.length >= 2 && folderParts[0] === 'one-more-scoop'
            ? folderParts[1]
            : parts.length >= 3 && parts[0] === 'one-more-scoop'
              ? parts[1]
              : 'general';
        const mimeType =
          fileKind === 'video'
            ? format === 'webm'
              ? 'video/webm'
              : format === 'mov'
                ? 'video/quicktime'
                : 'video/mp4'
            : fileKind === 'document'
              ? 'application/pdf'
              : format === 'png'
                ? 'image/png'
                : format === 'webp'
                  ? 'image/webp'
                  : format === 'svg'
                    ? 'image/svg+xml'
                    : 'image/jpeg';

        return {
          providerFileId: publicId,
          resourceType,
          fileName,
          publicUrl: String(f.secure_url || ''),
          sizeBytes: Math.max(1, Number(f.bytes || 1)),
          mimeType,
          fileKind,
          category,
          width: typeof f.width === 'number' && f.width > 0 ? f.width : undefined,
          height: typeof f.height === 'number' && f.height > 0 ? f.height : undefined,
          createdAtIso: String(f.created_at || new Date().toISOString()),
        };
      })
      .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));

    sendJson(res, 200, { ok: true, files });
  } catch (err) {
    console.error('Cloudinary list files error:', err);
    sendJson(res, 500, { ok: false, error: 'Failed to fetch files from Cloudinary.' });
  }
}
