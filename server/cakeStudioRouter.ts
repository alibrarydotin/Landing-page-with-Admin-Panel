import express, { type Request, type Response, type Router } from 'express';
import { GoogleGenAI } from '@google/genai';

const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
const RATE_LIMIT_MAX_PER_IP = 12;
const ipBuckets = new Map<string, number[]>();

let geminiClient: GoogleGenAI | null = null;
let cachedApiKey = '';

function getEnvCaseInsensitive(canonicalName: string): string {
  const exact = (process.env[canonicalName] || '').trim();
  if (exact) return exact;
  const target = canonicalName.toLowerCase();
  for (const [key, value] of Object.entries(process.env)) {
    if (key.toLowerCase() === target && typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }
  return '';
}

function getConfiguredGeminiKey(): string {
  return (
    getEnvCaseInsensitive('GEMINI_API_KEY') ||
    getEnvCaseInsensitive('VITE_GEMINI_API_KEY') ||
    getEnvCaseInsensitive('GOOGLE_GENAI_API_KEY') ||
    getEnvCaseInsensitive('GOOGLE_API_KEY')
  );
}

function getGeminiImageModel(): string {
  return (process.env.GEMINI_IMAGE_MODEL || '').trim() || 'gemini-3.1-flash-lite-image';
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = getConfiguredGeminiKey();
  if (!apiKey) return null;
  if (!geminiClient || cachedApiKey !== apiKey) {
    geminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedApiKey = apiKey;
  }
  return geminiClient;
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const prev = ipBuckets.get(ip) ?? [];
  const recent = prev.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX_PER_IP) {
    ipBuckets.set(ip, recent);
    return false;
  }
  recent.push(now);
  ipBuckets.set(ip, recent);
  if (ipBuckets.size > 500) {
    for (const [k, v] of ipBuckets.entries()) {
      const alive = v.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
      if (alive.length === 0) ipBuckets.delete(k);
      else ipBuckets.set(k, alive);
    }
  }
  return true;
}

function sanitizeText(raw: unknown, maxLen: number, fallback = ''): string {
  if (typeof raw !== 'string') return fallback;
  return raw
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\x20-\x7E\u00A0-\u024F\u0900-\u097F₹•·'"&!.,:/()-]/g, '')
    .trim()
    .slice(0, maxLen) || fallback;
}

function sanitizeHex(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().toUpperCase();
  return /^#[0-9A-F]{6}$/.test(trimmed) ? trimmed : fallback;
}

function describeHexForPrompt(hex: string): string {
  const known: Record<string, string> = {
    '#F8F2E6': 'warm ivory cream',
    '#F3E8D2': 'champagne buttercream',
    '#D4AF37': 'rich 24K metallic gold',
    '#EDF3FC': 'porcelain ice white-blue',
    '#1D4ED8': 'royal sapphire blue',
    '#F5CAD3': 'soft blush damask pink',
    '#A5374F': 'deep berry rose crimson',
    '#FFF4F6': 'petal ivory white',
    '#381C13': 'dark Belgian couverture chocolate',
    '#D8A133': 'antique brushed gold',
    '#DCE5C8': 'soft pistachio sage green',
    '#236B46': 'emerald forest green',
    '#FAF4E8': 'vanilla chantilly cream',
    '#E8C38E': 'warm Lotus Biscoff caramel',
    '#5B2B14': 'dark roasted cocoa',
    '#FFF0D6': 'creamy salted caramel',
  };
  if (known[hex]) return `${known[hex]} (${hex})`;

  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

  if (lum > 0.9) return `soft creamy white (${hex})`;
  if (lum < 0.18) return `deep dark espresso-noir (${hex})`;
  if (r > g + 35 && g > b + 20) return `warm golden caramel-amber (${hex})`;
  if (r > g + 40 && b > g + 10) return `rich berry rose-pink (${hex})`;
  if (r > g + 40 && r > b + 40) return `velvet crimson red (${hex})`;
  if (g > r + 15 && g > b + 15) return `artisan pistachio-emerald green (${hex})`;
  if (b > r + 25 && b > g + 10) return `royal sapphire blue (${hex})`;
  if (r > 180 && g > 145 && b < 110) return `antique metallic gold (${hex})`;
  if (r > g && g > b && lum < 0.55) return `rich milk-to-dark cocoa chocolate (${hex})`;
  return `custom tinted patisserie tone (${hex})`;
}

interface CakeRenderBody {
  title?: unknown;
  occasion?: unknown;
  shape?: unknown;
  tiers?: unknown;
  weightKg?: unknown;
  paletteLabel?: unknown;
  surfaceFinish?: unknown;
  frostingColorHex?: unknown;
  accentColorHex?: unknown;
  pipingColorHex?: unknown;
  dripPlacement?: unknown;
  dripStyle?: unknown;
  topBorderStyle?: unknown;
  bottomBorderStyle?: unknown;
  sideWrap?: unknown;
  crownTopper?: unknown;
  candleNumber?: unknown;
  inscriptionText?: unknown;
  inscriptionStyle?: unknown;
  spongeLabel?: unknown;
  fillingLabel?: unknown;
  dietaryPreference?: unknown;
  toppings?: unknown;
  aspectRatio?: unknown;
}

function buildBakeryPhotoPrompt(body: CakeRenderBody): { prompt: string; summary: string } {
  const rawTiers = Number(body.tiers);
  const tiers = rawTiers === 1 || rawTiers === 2 || rawTiers === 3 ? rawTiers : 3;
  const rawWeight = Number(body.weightKg);
  const weightKg = Number.isFinite(rawWeight) ? Math.min(10, Math.max(0.5, rawWeight)) : 1.5;

  const allowedShapes = new Set(['Round', 'Heart', 'Square', 'Hexagon']);
  const shape = allowedShapes.has(String(body.shape)) ? String(body.shape) : 'Round';

  const surfaceFinish = sanitizeText(body.surfaceFinish, 80, 'Smooth Royal Fondant');
  const paletteLabel = sanitizeText(body.paletteLabel, 60, 'Ivory & Gold');
  const frostingHex = sanitizeHex(body.frostingColorHex, '#F8F2E6');
  const accentHex = sanitizeHex(body.accentColorHex, '#D4AF37');
  const pipingHex = sanitizeHex(body.pipingColorHex, '#F3E8D2');

  const dripPlacement = sanitizeText(body.dripPlacement, 40, 'None');
  const dripStyle = sanitizeText(body.dripStyle, 40, 'Classic Glossy');
  const topBorder = sanitizeText(body.topBorderStyle, 40, 'None');
  const bottomBorder = sanitizeText(body.bottomBorderStyle, 40, 'Pearl Beading');
  const sideWrap = sanitizeText(body.sideWrap, 50, 'clean');
  const crownTopper = sanitizeText(body.crownTopper, 50, 'none');
  const candleNumber = Number.isFinite(Number(body.candleNumber))
    ? Math.max(0, Math.min(99, Math.round(Number(body.candleNumber))))
    : 1;
  const inscriptionText = sanitizeText(body.inscriptionText, 64, 'Happy Birthday!');
  const inscriptionStyle = sanitizeText(body.inscriptionStyle, 40, 'Royal Script');
  const occasion = sanitizeText(body.occasion, 50, 'Celebration');
  const spongeLabel = sanitizeText(body.spongeLabel, 60, 'Vanilla Bean Sponge');
  const fillingLabel = sanitizeText(body.fillingLabel, 60, 'Silky Truffle Cream');
  const dietary = sanitizeText(body.dietaryPreference, 50, '100% Pure Veg Eggless');

  const toppingMap = new Map<string, number>();
  if (Array.isArray(body.toppings)) {
    for (const entry of body.toppings.slice(0, 60)) {
      if (typeof entry === 'string') {
        const clean = sanitizeText(entry, 40);
        if (clean) toppingMap.set(clean, (toppingMap.get(clean) ?? 0) + 1);
      } else if (entry && typeof entry === 'object' && 'label' in entry) {
        const label = sanitizeText((entry as { label?: unknown }).label, 40);
        const countRaw = Number((entry as { count?: unknown }).count ?? 1);
        const count = Number.isFinite(countRaw) ? Math.max(1, Math.min(20, Math.round(countRaw))) : 1;
        if (label) toppingMap.set(label, (toppingMap.get(label) ?? 0) + count);
      }
    }
  }
  const toppingsList = Array.from(toppingMap.entries())
    .map(([label, count]) => `${count} ${label}`)
    .join(', ');

  const finishDescriptions: Record<string, string> = {
    'Smooth Royal Fondant': 'flawlessly smoothed satin-matte royal sugar-paste fondant with whisper-fine organic grain and softly beveled top edges',
    'Rustic Buttercream Swirls': 'artisan hand-troweled whipped buttercream with soft horizontal palette-knife spatula ridges and airy velvety cream sheen',
    'Cream Swirl Rosettes': 'intricately piped horizontal buttercream wave swirls and scalloped rosette texture wrapping every tier wall',
    'Glossy Mirror Glaze': 'ultra-reflective French patisserie mirror ganache glaze with liquid-glass specular studio softbox reflections',
    'Velvet Matte Cocoa': 'luxurious airbrushed cocoa-butter velvet suede spray finish with fine micro-pebbled powdery matte texture',
    'Artisanal Marble Ombre': 'hand-marbled two-tone buttercream ombre blending seamlessly between base frosting and accent hue',
    'Pearlescent Shimmer': 'soft edible mother-of-pearl lustre finish with delicate iridescent satin sheen',
  };
  const finishDetail = finishDescriptions[surfaceFinish] || `${surfaceFinish} patisserie finish`;

  const sideWrapMap: Record<string, string> = {
    'clean': 'clean refined walls showcasing the frosting texture',
    'gold-leaf-wrap': 'organic hand-torn shimmering 24K edible gold leaf foil flakes draped asymmetrically across the side walls of each tier',
    'satin-ribbon-bow': 'a tailored luxury satin ribbon sash tied in a crisp sculpted bow around the base of the tiers',
    'quilted-gold-studs': 'pressed diamond-quilted fondant pattern accented at each intersection with tiny metallic edible gold dragee pearls',
  };
  const sideWrapDetail = sideWrapMap[sideWrap] || sideWrapMap.clean;

  const topperMap: Record<string, string> = {
    'none': '',
    'royal-crown': 'a delicate miniature filigree antique-gold royal crown topper resting atop the highest tier',
    'calligraphy-birthday': 'an elegant mirrored gold acrylic calligraphy topper reading "Happy Birthday"',
    'calligraphy-anniversary': 'an elegant mirrored gold acrylic topper reading "Happy Anniversary"',
    'number-candles': `tasteful slim metallic gold number candles reading "${candleNumber}" glowing gently on the top tier`,
    'rose-bouquet': 'a lush cascading bouquet of fresh ivory and blush garden roses with dark emerald leaves crowning the top tier',
    'photo-frame': 'an ornate gilded sugar-paste oval frame medallion centered gracefully on the top tier',
  };
  const topperDetail = topperMap[crownTopper] || '';

  const dripDetail =
    dripPlacement && dripPlacement !== 'None'
      ? `Natural organic ${dripStyle.toLowerCase()} glaze drips in ${describeHexForPrompt(accentHex)} cascading gracefully along the edges of the ${dripPlacement.toLowerCase()}, catching crisp studio highlights.`
      : 'No glaze drip on the edges.';

  const pipingParts: string[] = [];
  if (topBorder && topBorder !== 'None') pipingParts.push(`hand-piped ${topBorder} along the top rim of each tier`);
  if (bottomBorder && bottomBorder !== 'None') pipingParts.push(`thick artisanal ${bottomBorder} bordering the base of every tier`);
  const pipingDetail = pipingParts.length > 0
    ? `Piping trim: ${pipingParts.join(' and ')} in ${describeHexForPrompt(pipingHex)}.`
    : 'Clean minimalist borderless tier edges.';

  const plaqueDetail = inscriptionText
    ? `Centered cleanly on the front wall of the ${tiers >= 2 ? 'middle' : 'main'} tier is a refined scalloped cream-ivory fondant plaque gently curved to hug the cake, elegantly hand-piped in ${inscriptionStyle} gold lettering reading exactly: "${inscriptionText}".`
    : '';

  const garnishDetail = toppingsList
    ? `Richly decorated with real, appetizing, generously proportioned edible garnishes artfully clustered on the top crown and tier ledges: ${toppingsList}. Every rose shows delicate layered velvet petals and dark emerald serrated leaves; every strawberry glistens with juicy seeds and fresh calyx leaves; macarons have textured ruffled feet; gold leaf shimmers authentically.`
    : 'Finished cleanly with understated luxury bakery minimalism.';

  const prompt = [
    `Commercial luxury bakery editorial DSLR studio photograph of a real handcrafted ${tiers}-tier ${shape.toLowerCase()} ${weightKg} kg ${occasion.toLowerCase()} celebration cake (${paletteLabel} palette, ${dietary}).`,
    `Exact flavor profile inspired look: ${spongeLabel} with ${fillingLabel}.`,
    `Frosting surface: coated in ${describeHexForPrompt(frostingHex)}, featuring ${finishDetail}.`,
    `Side detailing: ${sideWrapDetail}.`,
    dripDetail,
    pipingDetail,
    garnishDetail,
    topperDetail ? `Crown centerpiece: ${topperDetail}.` : '',
    plaqueDetail,
    `Staging & presentation: The cake rests on a crisp scalloped white lace-edged porcelain cake board placed squarely atop an ornate antique-brass vintage pedestal cake stand.`,
    `Setting: Warm champagne-taupe linen-toned studio backdrop with gentle radial vignette and natural stone-travertine tabletop softly reflecting warm brass highlights.`,
    `Photography & lighting: Shot on a professional full-frame DSLR camera with an 85mm f/2.8 macro lens, slight three-quarter hero eye-level angle showcasing all ${tiers} tiers cleanly centered with generous studio breathing room. Soft directional warm softbox key light from upper-left creating crisp yet velvety shadows between stacked tiers and beneath every rose and pearl, delicate warm rim light from rear-right outlining the cake silhouette. Tack-sharp edible micro-texture, natural depth of field, zero plastic CGI look, zero synthetic artifacts, zero watermarks, zero floating text labels or borders outside the cake plaque.`,
  ]
    .filter(Boolean)
    .join(' ');

  const summary = `${tiers}-Tier ${shape} · ${weightKg} kg · ${surfaceFinish} · ${paletteLabel}`;
  return { prompt, summary };
}

export function createCakeStudioRouter(): Router {
  const router = express.Router();

  router.get('/status', (_req: Request, res: Response) => {
    const key = getConfiguredGeminiKey();
    res.json({
      ok: true,
      configured: Boolean(key),
      model: getGeminiImageModel(),
    });
  });

  router.post(
    '/render-photo',
    express.json({ limit: '64kb' }),
    async (req: Request, res: Response) => {
      const clientIp = String(
        req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown'
      )
        .split(',')[0]
        .trim();

      if (!checkRateLimit(clientIp)) {
        res.status(429).json({
          ok: false,
          error: 'Too many studio photo renders in a short time. Please wait a couple of minutes and try again.',
        });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          ok: false,
          error: 'Gemini API key is not configured on the server. Please select or add GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const body = (req.body ?? {}) as CakeRenderBody;
      const { prompt, summary } = buildBakeryPhotoPrompt(body);
      const aspectRatio =
        body.aspectRatio === '4:3' || body.aspectRatio === '1:1' || body.aspectRatio === '3:4'
          ? body.aspectRatio
          : '1:1';
      const model = getGeminiImageModel();

      try {
        const interaction = await ai.interactions.create({
          model,
          input: prompt,
          response_format: {
            type: 'image',
            aspect_ratio: aspectRatio,
          },
          store: false,
        });

        let imgData = interaction.output_image?.data;
        let imgMime = interaction.output_image?.mime_type || 'image/png';

        if (!imgData && Array.isArray(interaction.steps)) {
          for (const step of interaction.steps) {
            if (step.type === 'model_output' && Array.isArray(step.content)) {
              for (const block of step.content) {
                if (block.type === 'image' && block.data) {
                  imgData = block.data;
                  imgMime = block.mime_type || 'image/png';
                  break;
                }
              }
            }
            if (imgData) break;
          }
        }

        if (!imgData) {
          res.status(502).json({
            ok: false,
            error: 'The studio renderer did not return an image. Please try again.',
          });
          return;
        }

        const safeMime =
          imgMime === 'image/jpeg' || imgMime === 'image/webp' || imgMime === 'image/png'
            ? imgMime
            : 'image/png';

        res.json({
          ok: true,
          imageDataUrl: `data:${safeMime};base64,${imgData}`,
          mimeType: safeMime,
          model,
          summary,
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        const status =
          (err as { status?: number; code?: number })?.status ||
          (err as { status?: number; code?: number })?.code ||
          500;

        if (status === 429 || /RESOURCE_EXHAUSTED|quota|limit:\s*0/i.test(message)) {
          console.warn('[cake-studio/render-photo] Gemini quota limit:', status, message);
          const isZeroFreeTier = /limit:\s*0|free\s*tier/i.test(message);
          res.status(429).json({
            ok: false,
            code: isZeroFreeTier ? 'FREE_TIER_LIMIT' : 'RATE_LIMIT',
            error: isZeroFreeTier
              ? `Your current Gemini API key is on the Free Tier (0 image quota for ${model}). Attach a billing-enabled key in Settings > Secrets or upgrade your tier to enable live studio photo rendering.`
              : 'Image generation quota reached for the current API key. Please wait a moment or switch to a billing-enabled key in Settings > Secrets.',
          });
          return;
        }
        if (status === 403 || status === 401 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(message)) {
          console.warn('[cake-studio/render-photo] Gemini auth error:', status, message);
          res.status(403).json({
            ok: false,
            code: 'AUTH_ERROR',
            error:
              'The configured Gemini API key does not have access to image generation. Please check GEMINI_API_KEY in Settings > Secrets.',
          });
          return;
        }
        if (status === 404 || /NOT_FOUND|not found/i.test(message)) {
          console.warn('[cake-studio/render-photo] Gemini model not found:', status, message);
          res.status(404).json({
            ok: false,
            code: 'MODEL_NOT_FOUND',
            error: `Image model "${model}" was not found for this API key. Please check Settings > Secrets.`,
          });
          return;
        }
        console.error('[cake-studio/render-photo] Unexpected Gemini error:', status, message);
        res.status(502).json({
          ok: false,
          code: 'UPSTREAM_ERROR',
          error: 'Could not render the studio photograph right now. Please try again.',
        });
      }
    }
  );

  return router;
}
