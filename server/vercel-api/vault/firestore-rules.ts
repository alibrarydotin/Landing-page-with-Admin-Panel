import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ensureMethod,
  sendJson,
  sendText,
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
    if (!authCheck.isOwner) {
      sendJson(res, 403, { ok: false, error: 'Store Owner access required.' });
      return;
    }

    const candidates: string[] = [
      path.resolve(process.cwd(), 'firestore.rules'),
      path.resolve(process.cwd(), '..', 'firestore.rules'),
    ];
    try {
      const moduleDir = path.dirname(fileURLToPath(import.meta.url));
      candidates.push(path.resolve(moduleDir, '..', '..', '..', 'firestore.rules'));
      candidates.push(path.resolve(moduleDir, '..', '..', 'firestore.rules'));
    } catch {
      // ignore if import.meta.url unavailable in CJS bundle
    }
    const rulesPath = candidates.find((p) => {
      try {
        return fs.existsSync(p);
      } catch {
        return false;
      }
    });
    if (!rulesPath) {
      sendJson(res, 404, { ok: false, error: 'firestore.rules file not found.' });
      return;
    }

    const rulesText = fs.readFileSync(rulesPath, 'utf8');
    sendText(res, 200, rulesText, 'text/plain; charset=utf-8');
  } catch (err) {
    console.error('Vault firestore-rules download error:', err);
    sendJson(res, 500, { ok: false, error: 'Failed to read firestore.rules.' });
  }
}
