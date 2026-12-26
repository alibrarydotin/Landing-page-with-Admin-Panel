import {
  ensureMethod,
  getQueryParam,
  sendJson,
  setNoStoreHeaders,
  verifyStaffRequest,
  type VercelRequestLike,
  type VercelResponseLike,
} from '../_lib/shared.js';

const FX_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
let fxRateCache: {
  rate: number;
  source: string;
  rateDate: string;
  fetchedAtMs: number;
} | null = null;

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

    const forceRefresh = getQueryParam(req, 'refresh') === '1';
    if (!forceRefresh && fxRateCache && Date.now() - fxRateCache.fetchedAtMs < FX_CACHE_TTL_MS) {
      sendJson(res, 200, { ok: true, ...fxRateCache, cached: true });
      return;
    }

    const providers = [
      {
        url: 'https://open.er-api.com/v6/latest/USD',
        source: 'open.er-api.com',
        parse: (d: Record<string, unknown>) => {
          const rates = (d?.rates ?? {}) as Record<string, unknown>;
          return {
            rate: Number(rates.INR),
            rateDate: String(d?.time_last_update_utc || new Date().toISOString()),
          };
        },
      },
      {
        url: 'https://api.frankfurter.app/latest?from=USD&to=INR',
        source: 'frankfurter.app',
        parse: (d: Record<string, unknown>) => {
          const rates = (d?.rates ?? {}) as Record<string, unknown>;
          return {
            rate: Number(rates.INR),
            rateDate: String(d?.date || new Date().toISOString()),
          };
        },
      },
    ];

    for (const p of providers) {
      try {
        const upstream = await fetch(p.url, { signal: AbortSignal.timeout(5000) });
        if (!upstream.ok) continue;
        const json = (await upstream.json()) as Record<string, unknown>;
        const parsed = p.parse(json);
        if (Number.isFinite(parsed.rate) && parsed.rate >= 50 && parsed.rate <= 200) {
          fxRateCache = {
            rate: Number(parsed.rate.toFixed(2)),
            source: p.source,
            rateDate: parsed.rateDate,
            fetchedAtMs: Date.now(),
          };
          sendJson(res, 200, { ok: true, ...fxRateCache, cached: false });
          return;
        }
      } catch {
        // try next provider
      }
    }

    if (fxRateCache) {
      sendJson(res, 200, { ok: true, ...fxRateCache, cached: true, stale: true });
      return;
    }
    sendJson(res, 200, {
      ok: true,
      rate: 92.95,
      source: 'fallback',
      rateDate: new Date().toISOString(),
      fetchedAtMs: Date.now(),
      cached: false,
      stale: true,
    });
  } catch (err) {
    console.error('Vault fx-rate error:', err);
    sendJson(res, 500, { ok: false, error: 'Failed to fetch live USD/INR exchange rate.' });
  }
}
