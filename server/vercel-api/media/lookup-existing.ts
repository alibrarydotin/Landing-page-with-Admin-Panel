import {
  allowLookupRequest,
  findExistingFileInConnectedClouds,
} from '../_lib/cloudLookup.js';
import {
  ensureMethod,
  getHeader,
  parseJsonBody,
  sendJson,
  setNoStoreHeaders,
  type VercelRequestLike,
  type VercelResponseLike,
} from '../_lib/shared.js';

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  if (!ensureMethod(req, res, ['POST'])) return;
  setNoStoreHeaders(res);

  try {
    const forwarded = getHeader(req, 'x-forwarded-for');
    const clientIp = (forwarded.split(',')[0] || '').trim() || 'local';
    if (!allowLookupRequest(clientIp, 45)) {
      sendJson(res, 200, { ok: true, found: false });
      return;
    }

    const parsed = await parseJsonBody<{
      fileName?: unknown;
      mimeType?: unknown;
      preferredProvider?: unknown;
    }>(req, 16 * 1024);

    if (!parsed.ok) {
      sendJson(res, 200, { ok: true, found: false });
      return;
    }

    const fileName = String(parsed.data.fileName || '').trim();
    const mimeType = String(parsed.data.mimeType || '').trim();
    const preferredProvider = String(parsed.data.preferredProvider || '').trim().toLowerCase();

    if (!fileName || fileName.length > 260) {
      sendJson(res, 200, { ok: true, found: false });
      return;
    }

    const match = await findExistingFileInConnectedClouds({
      fileName,
      mimeType,
      preferredProvider,
    });

    if (!match) {
      sendJson(res, 200, { ok: true, found: false });
      return;
    }

    // Return only the matched asset metadata (never credentials or folder listings)
    sendJson(res, 200, {
      ok: true,
      found: true,
      asset: {
        provider: match.provider,
        publicUrl: match.publicUrl,
        providerFileId: match.providerFileId,
        resourceType: match.resourceType,
        fileName: match.fileName,
        mimeType: match.mimeType,
        fileKind: match.fileKind,
        sizeBytes: match.sizeBytes,
        width: match.width,
        height: match.height,
        createdAtIso: match.createdAtIso,
      },
    });
  } catch {
    // Fail-safe: silently fall back to normal upload without blocking the user
    sendJson(res, 200, { ok: true, found: false });
  }
}
