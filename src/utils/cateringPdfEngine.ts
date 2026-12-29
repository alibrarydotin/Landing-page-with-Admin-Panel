import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { STITCH_LOGO_URL } from '../data/seedData';
import {
  BulkInquiry,
  CateringFoodCategoryMeta,
  CateringFoodMenuItem,
  StoreSettings,
} from '../types/oms';
import {
  DEFAULT_CATERING_FOOD_MENU,
  resolveBhojanCategories,
} from './cateringPricing';

const BRAND = {
  espresso: [44, 20, 9] as [number, number, number],
  mahogany: [68, 28, 10] as [number, number, number],
  slate: [28, 39, 50] as [number, number, number],
  berry: [148, 42, 67] as [number, number, number],
  gold: [198, 152, 82] as [number, number, number],
  goldLight: [244, 224, 186] as [number, number, number],
  goldSoft: [248, 241, 228] as [number, number, number],
  cream: [252, 248, 242] as [number, number, number],
  border: [222, 207, 189] as [number, number, number],
  ink: [34, 24, 18] as [number, number, number],
  muted: [112, 95, 82] as [number, number, number],
  green: [24, 102, 63] as [number, number, number],
  greenSoft: [236, 247, 240] as [number, number, number],
  white: [255, 255, 255] as [number, number, number],
};

const PDF_EXCLUSIVE_LOGO_URL = '/assets/aistudio/Circular_One_More_Scoop_Logo_72ecf2f7.png';
const logoCache = new Map<string, string>();
const watermarkCache = new Map<string, string>();

type JsPdfAuto = jsPDF & { lastAutoTable?: { finalY: number } };

function ascii(text?: string | number | null): string {
  if (text === undefined || text === null) return '';
  return String(text)
    .replace(/₹/g, 'Rs. ')
    .replace(/[–—]/g, '-')
    .replace(/·/g, '|')
    .replace(/•/g, '-')
    .replace(/°/g, ' deg ')
    .replace(/×/g, 'x')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function inr(value: number | undefined): string {
  const safe = Number.isFinite(Number(value)) ? Math.round(Number(value)) : 0;
  return `Rs. ${safe.toLocaleString('en-IN')}`;
}

function safeFileSlug(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28) || 'Event';
}

function formatDateNice(dateStr?: string): string {
  if (!dateStr) return 'TBD';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!m) return ascii(dateStr);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${m[3]} ${months[Math.max(0, Math.min(11, Number(m[2]) - 1))]} ${m[1]}`;
}

function extractBrandMeta(settings?: Partial<StoreSettings>) {
  const businessName = ascii(settings?.upiPayeeName || 'One More Scoop') || 'One More Scoop';
  const phone = ascii(settings?.theme?.footerWhatsappNumber || settings?.posCashierPhone || '+91 8417990890');
  const email = ascii(settings?.theme?.footerEmail || '');
  const gstin = ascii(settings?.gstin || '');
  const fssai = ascii(settings?.fssaiNo || '');
  const tagline =
    ascii(settings?.theme?.heroTagline) || 'Royal Event Catering & Artisanal Hospitality';
  const rawParts = (settings?.receiptFooter || '')
    .split('|')
    .map((p) => ascii(p))
    .filter(Boolean);
  const cleanAddrParts = rawParts.filter((p) => {
    const low = p.toLowerCase();
    if (low === businessName.toLowerCase()) return false;
    if (low.includes('thank you')) return false;
    if (phone && p.replace(/[^\d]/g, '') === phone.replace(/[^\d]/g, '')) return false;
    return true;
  });
  const address =
    cleanAddrParts.join(', ') || 'Shop No.2 Hindalco Shopping Mall, Renukoot, Sonbhadra (UP)';
  return { businessName, phone, email, gstin, fssai, tagline, address };
}

// ============================================================================
// High-Resolution Circular Gold-Ringed Brand Logo & Watermark Loader
// ============================================================================
function drawVectorFallbackLogo(opacity = 1): string {
  const size = 400;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.globalAlpha = opacity;

  const cx = size / 2;
  const cy = size / 2;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(cx, cy, 194, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#C69852';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, 182, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#2C1409';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 168, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#2C1409';
  ctx.font = 'bold 42px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('ONE MORE', cx, 168);
  ctx.font = 'bold 58px Georgia, serif';
  ctx.fillText('SCOOP', cx, 224);

  ctx.strokeStyle = '#C69852';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(105, 246);
  ctx.lineTo(295, 246);
  ctx.stroke();

  ctx.fillStyle = '#942A43';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('EST. HOSPITALITY', cx, 278);

  return canvas.toDataURL('image/png');
}

function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (url.startsWith('http')) {
      img.crossOrigin = 'anonymous';
    }
    const timer = window.setTimeout(() => reject(new Error('timeout')), 3500);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error('img-error'));
    };
    img.src = url;
  });
}

async function resolveBrandLogoAssets(customUrl?: string): Promise<{
  sealDataUrl: string;
  watermarkDataUrl: string;
}> {
  const cleanCustom = (customUrl || '').trim();
  const key = cleanCustom || PDF_EXCLUSIVE_LOGO_URL;
  const cachedSeal = logoCache.get(key);
  const cachedWm = watermarkCache.get(key);
  if (cachedSeal && cachedWm) {
    return { sealDataUrl: cachedSeal, watermarkDataUrl: cachedWm };
  }

  const candidates = Array.from(
    new Set([cleanCustom, PDF_EXCLUSIVE_LOGO_URL, STITCH_LOGO_URL].filter(Boolean) as string[])
  );

  for (const url of candidates) {
    try {
      const img = await loadImageElement(url);
      const size = 420;
      const cx = size / 2;
      const cy = size / 2;

      // 1. Crisp Circular Gold-Ringed Seal for Header
      const sealCanvas = document.createElement('canvas');
      sealCanvas.width = size;
      sealCanvas.height = size;
      const sctx = sealCanvas.getContext('2d');
      if (!sctx) throw new Error('no-ctx');

      // Outer luminous champagne-gold ring
      sctx.fillStyle = '#FFFFFF';
      sctx.beginPath();
      sctx.arc(cx, cy, size / 2 - 2, 0, Math.PI * 2);
      sctx.fill();

      sctx.strokeStyle = '#C69852';
      sctx.lineWidth = 10;
      sctx.beginPath();
      sctx.arc(cx, cy, size / 2 - 9, 0, Math.PI * 2);
      sctx.stroke();

      sctx.strokeStyle = '#EAD2A6';
      sctx.lineWidth = 2.5;
      sctx.beginPath();
      sctx.arc(cx, cy, size / 2 - 20, 0, Math.PI * 2);
      sctx.stroke();

      sctx.save();
      sctx.beginPath();
      sctx.arc(cx, cy, size / 2 - 26, 0, Math.PI * 2);
      sctx.clip();
      const pad = 28;
      const scale = Math.min((size - pad * 2) / img.width, (size - pad * 2) / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      sctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);
      sctx.restore();

      const sealDataUrl = sealCanvas.toDataURL('image/png');

      // 2. Whisper-Soft Background Watermark (blended over white at 4.5% alpha)
      const wmCanvas = document.createElement('canvas');
      wmCanvas.width = 420;
      wmCanvas.height = 420;
      const wctx = wmCanvas.getContext('2d');
      if (!wctx) throw new Error('no-wm-ctx');
      wctx.fillStyle = '#FFFFFF';
      wctx.fillRect(0, 0, 420, 420);
      wctx.globalAlpha = 0.055;
      const wmScale = Math.min(390 / img.width, 390 / img.height);
      const wdw = img.width * wmScale;
      const wdh = img.height * wmScale;
      wctx.drawImage(img, (420 - wdw) / 2, (420 - wdh) / 2, wdw, wdh);
      const watermarkDataUrl = wmCanvas.toDataURL('image/jpeg', 0.85);

      logoCache.set(key, sealDataUrl);
      watermarkCache.set(key, watermarkDataUrl);
      return { sealDataUrl, watermarkDataUrl };
    } catch {
      // Try next candidate
    }
  }

  const fallbackSeal = drawVectorFallbackLogo(1);
  const fallbackWm = drawVectorFallbackLogo(0.06);
  return { sealDataUrl: fallbackSeal, watermarkDataUrl: fallbackWm };
}

export function preloadCateringPdfLogo(customUrl?: string): void {
  void resolveBrandLogoAssets(customUrl);
}

// ============================================================================
// Genuine Scannable Code-128B Barcode Renderer (ISO/IEC 15417)
// ============================================================================
const CODE128_PATTERNS: string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];

function renderBarcodeDataUrl(rawText: string): string {
  const clean = ascii(rawText).slice(0, 26) || 'OMS-EVENT';
  const codes: number[] = [104];
  let checksum = 104;
  for (let i = 0; i < clean.length; i += 1) {
    const cc = clean.charCodeAt(i);
    const val = cc >= 32 && cc <= 126 ? cc - 32 : 0;
    codes.push(val);
    checksum += val * (i + 1);
  }
  codes.push(checksum % 103);
  codes.push(106);

  const modules: number[] = [];
  for (const code of codes) {
    const p = CODE128_PATTERNS[code] || CODE128_PATTERNS[0];
    for (let i = 0; i < p.length; i += 1) modules.push(Number(p[i]));
  }

  const totalUnits = modules.reduce((a, b) => a + b, 0);
  const quiet = 8;
  const px = 2;
  const w = (totalUnits + quiet * 2) * px;
  const barH = 46;
  const h = barH + 8;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#2C1409';
  let x = quiet * px;
  for (let i = 0; i < modules.length; i += 1) {
    const mw = modules[i] * px;
    if (i % 2 === 0) {
      ctx.fillRect(x, 4, mw, barH);
    }
    x += mw;
  }
  return canvas.toDataURL('image/png');
}

// ============================================================================
// Decorative Luxury Frame, Diamond Accents, Watermark & Continuation Header
// ============================================================================
function drawDiamond(doc: jsPDF, cx: number, cy: number, r: number, color: [number, number, number]) {
  doc.setFillColor(...color);
  doc.lines(
    [
      [r, r],
      [-r, r],
      [-r, -r],
      [r, -r],
    ],
    cx,
    cy - r,
    [1, 1],
    'F',
    true
  );
}

function drawLuxuryStamp(
  doc: jsPDF,
  cx: number,
  cy: number,
  topText: string,
  centerText: string,
  bottomText: string,
  accent: [number, number, number]
) {
  doc.setDrawColor(...accent);
  doc.setLineWidth(0.75);
  doc.circle(cx, cy, 13.5, 'S');
  doc.setLineWidth(0.25);
  doc.circle(cx, cy, 11.4, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.2);
  doc.setTextColor(...accent);
  doc.text(ascii(topText), cx, cy - 5.2, { align: 'center' });

  doc.setDrawColor(...accent);
  doc.setLineWidth(0.25);
  doc.line(cx - 8, cy - 3.2, cx + 8, cy - 3.2);
  doc.line(cx - 8, cy + 3.2, cx + 8, cy + 3.2);

  doc.setFont('times', 'bold');
  doc.setFontSize(7.6);
  doc.text(ascii(centerText), cx, cy + 1.3, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.8);
  doc.text(ascii(bottomText), cx, cy + 6.4, { align: 'center' });
}

function decorateAllPages(
  doc: jsPDF,
  params: {
    sealDataUrl: string;
    watermarkDataUrl: string;
    businessName: string;
    docLabel: string;
    refCode: string;
    headerColor: [number, number, number];
    footerMeta: string;
    heroStripY?: number;
    heroHasBerryStrip?: boolean;
  }
) {
  const {
    sealDataUrl,
    watermarkDataUrl,
    businessName,
    docLabel,
    refCode,
    headerColor,
    footerMeta,
    heroStripY,
    heroHasBerryStrip = false,
  } = params;
  const pageCount = doc.getNumberOfPages();
  const stripGold: [number, number, number] = [204, 153, 102]; // #CC9966
  const stripBerry: [number, number, number] = [153, 51, 51]; // #993333

  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();

    // Subtle double gold border framing the entire sheet
    doc.setDrawColor(...BRAND.gold);
    doc.setLineWidth(0.45);
    doc.rect(6.5, 6.5, pageW - 13, pageH - 13, 'S');
    doc.setDrawColor(...BRAND.border);
    doc.setLineWidth(0.18);
    doc.rect(7.7, 7.7, pageW - 15.4, pageH - 15.4, 'S');

    // Bottom corner diamond flourishes
    drawDiamond(doc, 7.7, pageH - 7.7, 1.0, BRAND.gold);
    drawDiamond(doc, pageW - 7.7, pageH - 7.7, 1.0, BRAND.gold);

    // Bring hero #CC9966 & #993333 strips to front cleanly over side vertical border lines
    if (i === 1 && heroStripY) {
      doc.setFillColor(...stripGold);
      doc.rect(0, heroStripY, pageW, 1.4, 'F');
      if (heroHasBerryStrip) {
        doc.setFillColor(...stripBerry);
        doc.rect(0, heroStripY + 1.4, pageW, 0.6, 'F');
      }
    }

    // Subtle continuation mini-header on Pages 2+ (drawn in front of borders cleanly)
    if (i > 1) {
      doc.setFillColor(...headerColor);
      doc.rect(0, 0, pageW, 13.5, 'F');
      doc.setFillColor(...stripGold);
      doc.rect(0, 13.5, pageW, 0.9, 'F');

      if (sealDataUrl) {
        try {
          doc.addImage(sealDataUrl, 'PNG', 12, 1.8, 9.8, 9.8);
        } catch {
          // Ignore image errors safely
        }
      }
      doc.setFont('times', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(...BRAND.white);
      doc.text(businessName, 24.5, 6.9);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.6);
      doc.setTextColor(...BRAND.goldLight);
      doc.text(ascii(docLabel.toUpperCase()), 24.5, 10.6);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...BRAND.goldLight);
      doc.text(ascii(`REF: ${refCode}`), pageW - 13, 8.2, { align: 'right' });
    }

    // Footer band matching reference layout: Page badge centered on the gold divider line
    // so full-width GSTIN & FSSAI text spans cleanly below with zero overlap.
    const ruleY = pageH - 15.8;
    const badgeW = 20;
    const badgeH = 6.0;
    const badgeX = pageW - 13 - badgeW;
    const badgeY = ruleY - badgeH / 2;

    doc.setDrawColor(...BRAND.gold);
    doc.setLineWidth(0.32);
    doc.line(13, ruleY, badgeX, ruleY);
    drawDiamond(doc, pageW / 2, ruleY, 0.9, BRAND.gold);

    doc.setFillColor(...BRAND.goldSoft);
    doc.setDrawColor(...BRAND.gold);
    doc.setLineWidth(0.28);
    doc.roundedRect(badgeX, badgeY, badgeW, badgeH, 1.3, 1.3, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(...BRAND.espresso);
    // Exact optical centering using alphabetic baseline (half Helvetica cap-height = 0.78mm)
    doc.text(`Page ${i} of ${pageCount}`, badgeX + badgeW / 2, ruleY + 0.78, {
      align: 'center',
    });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.9);
    doc.setTextColor(...BRAND.espresso);
    doc.text(ascii(`${businessName}  |  ${docLabel}`), 13, pageH - 12.1);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(...BRAND.muted);
    doc.text(ascii(footerMeta), 13, pageH - 9.1, { maxWidth: pageW - 26 });

    // Light brand watermark is applied per page upon creation.
    void watermarkDataUrl;
  }
}

function addPageWatermark(doc: jsPDF, watermarkDataUrl: string) {
  if (!watermarkDataUrl) return;
  try {
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    doc.addImage(watermarkDataUrl, 'JPEG', (pageW - 118) / 2, (pageH - 118) / 2 + 12, 118, 118);
  } catch {
    // Non-fatal
  }
}

function ensureSpace(doc: jsPDF, y: number, needed: number, watermarkDataUrl: string): number {
  const pageH = doc.internal.pageSize.getHeight();
  if (y + needed > pageH - 22) {
    doc.addPage();
    addPageWatermark(doc, watermarkDataUrl);
    return 22;
  }
  return y;
}

function measureWrappedLines(doc: jsPDF, text: string, maxWidth: number): string[] {
  const safe = ascii(text);
  if (!safe) return [];
  const result = doc.splitTextToSize(safe, maxWidth) as string[];
  return Array.isArray(result) ? result : [String(result)];
}

/**
 * Draws pre-split lines at explicit baseline spacing (mm) and returns the next baseline Y.
 */
function drawWrappedLines(
  doc: jsPDF,
  lines: string[],
  x: number,
  startY: number,
  lineHeight: number
): number {
  let cursor = startY;
  for (let i = 0; i < lines.length; i += 1) {
    doc.text(lines[i], x, cursor);
    cursor += lineHeight;
  }
  return cursor;
}

function drawSectionHeading(
  doc: jsPDF,
  y: number,
  kicker: string,
  title: string,
  watermarkDataUrl: string
): number {
  doc.setFont('times', 'bold');
  doc.setFontSize(12.6);
  const titleLines = measureWrappedLines(doc, title, 182);
  const titleBlockH = Math.max(1, titleLines.length) * 5.0;
  const nextY = ensureSpace(doc, y, 11 + titleBlockH, watermarkDataUrl);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.9);
  doc.setTextColor(...BRAND.berry);
  doc.text(ascii(kicker.toUpperCase()), 14, nextY);

  doc.setFont('times', 'bold');
  doc.setFontSize(12.6);
  doc.setTextColor(...BRAND.espresso);
  const afterTitle = drawWrappedLines(doc, titleLines, 14, nextY + 5.2, 5.0);
  const ruleY = afterTitle + 2.0 - 5.0; // 2.0mm below last title baseline

  doc.setDrawColor(...BRAND.gold);
  doc.setLineWidth(0.55);
  doc.line(14, ruleY, 46, ruleY);
  doc.setDrawColor(...BRAND.border);
  doc.setLineWidth(0.25);
  doc.line(46, ruleY, 196, ruleY);
  drawDiamond(doc, 14.8, ruleY, 0.9, BRAND.gold);

  return ruleY + 3.4;
}

function drawDrawnCheckbox(doc: jsPDF, x: number, y: number, size = 3.2) {
  doc.setDrawColor(...BRAND.gold);
  doc.setFillColor(...BRAND.white);
  doc.setLineWidth(0.32);
  doc.roundedRect(x - size / 2, y - size / 2, size, size, 0.45, 0.45, 'FD');
}

// ============================================================================
// 1. OFFICIAL CUSTOMER / ADMIN CATERING ESTIMATE & BOOKING CONFIRMATION PDF
// ============================================================================
export async function downloadCateringEstimatePdf(
  inquiry: BulkInquiry,
  settings?: Partial<StoreSettings>,
  foodMenuCatalog: CateringFoodMenuItem[] = DEFAULT_CATERING_FOOD_MENU,
  options?: { isDraftPreview?: boolean; customCategories?: CateringFoodCategoryMeta[] }
): Promise<string> {
  const meta = extractBrandMeta(settings);
  const { sealDataUrl, watermarkDataUrl } = await resolveBrandLogoAssets(
    settings?.theme?.brandLogoUrl
  );
  const refCode = ascii(inquiry.id || `EST-${Date.now().toString().slice(-6)}`);
  const barcodeDataUrl = renderBarcodeDataUrl(refCode);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }) as JsPdfAuto;
  addPageWatermark(doc, watermarkDataUrl);

  const isDraft = Boolean(options?.isDraftPreview);
  const docTitle = isDraft
    ? 'LIVE CATERING ESTIMATE QUOTATION'
    : 'OFFICIAL CATERING BOOKING CONFIRMATION';
  const docShortLabel = isDraft
    ? 'Live Estimate Quotation'
    : 'Official Booking Confirmation';
  const guestCount = Math.max(10, Math.round(inquiry.guestCountNumber || 100));
  const total = Math.round(inquiry.estimatedQuote || 0);
  const advPct = inquiry.advancePercent ?? 25;
  const advAmt = Math.round(inquiry.advanceAmount ?? (total * advPct) / 100);
  const balAmt = Math.max(0, total - advAmt);
  const perGuestAllIn = inquiry.effectivePerGuest ?? Math.round(total / guestCount);
  const nowStr = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  // Hero Letterhead Banner
  doc.setFillColor(...BRAND.espresso);
  doc.rect(0, 0, 210, 42, 'F');
  // Subtle mahogany top accent strip & champagne gold bottom double trim
  doc.setFillColor(...BRAND.mahogany);
  doc.rect(0, 0, 210, 4, 'F');
  doc.setFillColor(...BRAND.gold);
  doc.rect(0, 4, 210, 0.7, 'F');
  doc.rect(0, 42, 210, 1.4, 'F');
  doc.setFillColor(...BRAND.berry);
  doc.rect(0, 43.4, 210, 0.6, 'F');

  // Left Circular Brand Logo Seal (cleanly centered inside inner frame)
  if (sealDataUrl) {
    try {
      doc.addImage(sealDataUrl, 'PNG', 12.8, 11.2, 26.2, 26.2);
    } catch {
      // Safe fallback
    }
  }

  // Brand Title Block (Times Serif Luxury)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(...BRAND.goldLight);
  doc.text('ROYAL EVENT CATERING & LUXURY HOSPITALITY', 43, 15.0);

  doc.setFont('times', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(...BRAND.white);
  doc.text(meta.businessName, 43, 23.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...BRAND.gold);
  doc.text(ascii(docTitle), 43, 28.9);

  const contactBits = [
    meta.phone ? `Tel: ${meta.phone}` : '',
    meta.email || '',
    meta.gstin ? `GSTIN: ${meta.gstin}` : '',
  ]
    .filter(Boolean)
    .join('  |  ');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(228, 212, 194);
  const heroContactLines = measureWrappedLines(doc, contactBits, 94).slice(0, 1);
  const afterHeroContact = drawWrappedLines(doc, heroContactLines, 43, 33.8, 3.0);
  const heroAddressLines = measureWrappedLines(doc, meta.address, 94).slice(0, 2);
  drawWrappedLines(doc, heroAddressLines, 43, Math.max(36.9, afterHeroContact + 0.1), 2.8);

  // Right Verification & Barcode Card inside Hero (exact symmetric spacing inside inner frame)
  doc.setFillColor(...BRAND.white);
  doc.setDrawColor(...BRAND.gold);
  doc.setLineWidth(0.5);
  doc.roundedRect(142, 10.9, 55, 27.6, 2.2, 2.2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.1);
  doc.setTextColor(...BRAND.berry);
  doc.text(isDraft ? 'ESTIMATE REFERENCE' : 'BOOKING REFERENCE', 169.5, 15.0, { align: 'center' });

  doc.setFont('times', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...BRAND.espresso);
  doc.text(refCode, 169.5, 19.6, { align: 'center' });

  if (barcodeDataUrl) {
    try {
      doc.addImage(barcodeDataUrl, 'PNG', 146.5, 20.8, 46, 10.8);
    } catch {
      // Ignore
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(...(isDraft ? BRAND.gold : BRAND.green));
  doc.text(
    ascii(`STATUS: ${(isDraft ? 'LIVE ESTIMATE' : inquiry.status).toUpperCase()}`),
    169.5,
    35.3,
    { align: 'center' }
  );

  // Executive 4-KPI Luxury Strip
  let y = 50;
  const kpiW = 43.2;
  const kpiGap = 3.06;
  const kpis = [
    { label: 'EVENT DATE', value: formatDateNice(inquiry.eventDate), sub: inquiry.eventTime || 'Evening Slot', dark: false },
    { label: 'GATHERING SCALE', value: `${guestCount} Guests`, sub: ascii(inquiry.religionTradition || 'Pure Veg'), dark: false },
    { label: 'ALL-IN AVG RATE', value: `${inr(perGuestAllIn)}`, sub: 'Per Guest Effective', dark: false },
    { label: 'ESTIMATED TOTAL', value: inr(total), sub: `${advPct}% Token: ${inr(advAmt)}`, dark: true },
  ];

  kpis.forEach((k, idx) => {
    const x = 14 + idx * (kpiW + kpiGap);
    if (k.dark) {
      doc.setFillColor(...BRAND.espresso);
      doc.setDrawColor(...BRAND.gold);
      doc.setLineWidth(0.45);
      doc.roundedRect(x, y, kpiW, 18.5, 1.8, 1.8, 'FD');
      doc.setFillColor(...BRAND.gold);
      doc.rect(x + 2, y, kpiW - 4, 0.9, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.9);
      doc.setTextColor(...BRAND.goldLight);
      doc.text(k.label, x + 3.5, y + 5.2);
      doc.setFont('times', 'bold');
      doc.setFontSize(11.4);
      doc.setTextColor(...BRAND.goldLight);
      doc.text(k.value, x + 3.5, y + 11.4);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.2);
      doc.setTextColor(232, 215, 195);
      doc.text(k.sub, x + 3.5, y + 15.6);
    } else {
      doc.setFillColor(...BRAND.cream);
      doc.setDrawColor(...BRAND.border);
      doc.setLineWidth(0.3);
      doc.roundedRect(x, y, kpiW, 18.5, 1.8, 1.8, 'FD');
      doc.setFillColor(...BRAND.gold);
      doc.rect(x + 2, y, kpiW - 4, 0.8, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.9);
      doc.setTextColor(...BRAND.berry);
      doc.text(k.label, x + 3.5, y + 5.2);
      doc.setFont('times', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(...BRAND.espresso);
      doc.text(k.value, x + 3.5, y + 11.4);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.2);
      doc.setTextColor(...BRAND.muted);
      doc.text(k.sub, x + 3.5, y + 15.6, { maxWidth: kpiW - 7 });
    }
  });

  y += 23.5;

  // Dual Host & Event Detail Cards (fully dynamic multi-line text flow + auto-expanding equal heights)
  const cardW = 89;
  const cardPadX = 4;
  const cardInnerW = cardW - cardPadX * 2;
  const cardHeaderH = 6.2;
  const cardFirstTitleOffset = 11.4; // Baseline of card heading below card top
  const titleLineH = 4.6;
  const titleBottomGap = 0.8; // Extra gap after heading before body fields
  const bodyLineH = 3.45; // Crisp line height for 7.6pt Helvetica
  const fieldGap = 1.15; // Vertical breathing room (~5px visual gap) between fields
  const cardBottomPad = 4.8; // Generous bottom inner padding before rounded border (~13.5px)

  // Pre-measure Left Host Card lines
  doc.setFont('times', 'bold');
  doc.setFontSize(10.5);
  const hostTitleLines = measureWrappedLines(doc, inquiry.contactName || 'Valued Guest', cardInnerW);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  const hostPhoneLines = measureWrappedLines(
    doc,
    `Mobile / WhatsApp: ${inquiry.contactPhone || 'Pending'}`,
    cardInnerW
  );
  const hostEmailLines = measureWrappedLines(
    doc,
    inquiry.customerEmail ? `Email: ${inquiry.customerEmail}` : 'Email: Not provided',
    cardInnerW
  );
  const hostIssuedLines = measureWrappedLines(doc, `Issued On: ${nowStr}`, cardInnerW);

  const leftBodyHeight =
    hostPhoneLines.length * bodyLineH +
    fieldGap +
    hostEmailLines.length * bodyLineH +
    fieldGap +
    hostIssuedLines.length * bodyLineH;
  const leftCardH =
    cardFirstTitleOffset +
    Math.max(1, hostTitleLines.length) * titleLineH +
    titleBottomGap +
    leftBodyHeight -
    bodyLineH +
    cardBottomPad;

  // Pre-measure Right Event Occasion & Venue Brief Card lines
  doc.setFont('times', 'bold');
  doc.setFontSize(10.5);
  const eventTitleLines = measureWrappedLines(
    doc,
    inquiry.eventType || 'Private Celebration',
    cardInnerW
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  const eventVenueLines = measureWrappedLines(
    doc,
    `Venue: ${inquiry.venue || 'To Be Confirmed'}`,
    cardInnerW
  );
  const eventStyleLines = measureWrappedLines(
    doc,
    `Service Style: ${inquiry.servingStyle || 'Live Counter Service'} | ${inquiry.venueType || 'Banquet'}`,
    cardInnerW
  );
  const eventDietaryLines = measureWrappedLines(
    doc,
    `Dietary: ${(inquiry.dietaryPrefs || ['100% Pure Veg']).join(' | ')}`,
    cardInnerW
  );

  const rightBodyHeight =
    eventVenueLines.length * bodyLineH +
    fieldGap +
    eventStyleLines.length * bodyLineH +
    fieldGap +
    eventDietaryLines.length * bodyLineH;
  const rightCardH =
    cardFirstTitleOffset +
    Math.max(1, eventTitleLines.length) * titleLineH +
    titleBottomGap +
    rightBodyHeight -
    bodyLineH +
    cardBottomPad;

  // Auto-expand both side-by-side cards to match whichever has taller wrapped content
  const cardH = Math.max(27, leftCardH, rightCardH);
  y = ensureSpace(doc, y, cardH + 4, watermarkDataUrl);

  // Left Host Card Frame
  doc.setFillColor(...BRAND.white);
  doc.setDrawColor(...BRAND.border);
  doc.setLineWidth(0.3);
  doc.roundedRect(14, y, cardW, cardH, 1.8, 1.8, 'FD');
  doc.setFillColor(...BRAND.goldSoft);
  doc.rect(14.1, y + 0.1, cardW - 0.2, cardHeaderH, 'F');
  drawDiamond(doc, 18, y + 3.2, 0.85, BRAND.gold);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(...BRAND.espresso);
  doc.text('HOST / CLIENT DETAILS', 21, y + 4.3);

  let leftCursor = y + cardFirstTitleOffset;
  doc.setFont('times', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...BRAND.ink);
  leftCursor = drawWrappedLines(doc, hostTitleLines, 14 + cardPadX, leftCursor, titleLineH) + titleBottomGap;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(...BRAND.muted);
  leftCursor = drawWrappedLines(doc, hostPhoneLines, 14 + cardPadX, leftCursor, bodyLineH) + fieldGap;
  leftCursor = drawWrappedLines(doc, hostEmailLines, 14 + cardPadX, leftCursor, bodyLineH) + fieldGap;
  drawWrappedLines(doc, hostIssuedLines, 14 + cardPadX, leftCursor, bodyLineH);

  // Right Event Card Frame
  const rx = 14 + cardW + 4;
  doc.setFillColor(...BRAND.white);
  doc.setDrawColor(...BRAND.border);
  doc.setLineWidth(0.3);
  doc.roundedRect(rx, y, cardW, cardH, 1.8, 1.8, 'FD');
  doc.setFillColor(...BRAND.goldSoft);
  doc.rect(rx + 0.1, y + 0.1, cardW - 0.2, cardHeaderH, 'F');
  drawDiamond(doc, rx + 4, y + 3.2, 0.85, BRAND.gold);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(...BRAND.espresso);
  doc.text('EVENT OCCASION & VENUE BRIEF', rx + 7, y + 4.3);

  let rightCursor = y + cardFirstTitleOffset;
  doc.setFont('times', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...BRAND.ink);
  rightCursor = drawWrappedLines(doc, eventTitleLines, rx + cardPadX, rightCursor, titleLineH) + titleBottomGap;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(...BRAND.muted);
  rightCursor = drawWrappedLines(doc, eventVenueLines, rx + cardPadX, rightCursor, bodyLineH) + fieldGap;
  rightCursor = drawWrappedLines(doc, eventStyleLines, rx + cardPadX, rightCursor, bodyLineH) + fieldGap;
  drawWrappedLines(doc, eventDietaryLines, rx + cardPadX, rightCursor, bodyLineH);

  y += cardH + 6.5;

  // Section 01: Assigned Team & Specialists
  const specialistRows: [string, string, string][] = [];
  if (inquiry.assignedTeamName) {
    specialistRows.push([
      'Handling Crew Team',
      ascii(
        `${inquiry.assignedTeamName}${inquiry.assignedTeamStrength ? ` (${inquiry.assignedTeamStrength} Specialists)` : ''}`
      ),
      'Assigned',
    ]);
  }
  if (inquiry.selectedPartnerBrand) {
    specialistRows.push([
      'Partner Catering House',
      ascii(inquiry.selectedPartnerBrand),
      (inquiry.partnerBrandFee || 0) > 0 ? inr(inquiry.partnerBrandFee) : 'Complimentary',
    ]);
  }
  if (inquiry.selectedMasterChef) {
    specialistRows.push([
      'Preferred Master Chef',
      ascii(inquiry.selectedMasterChef),
      (inquiry.masterChefFee || 0) > 0 ? inr(inquiry.masterChefFee) : 'Complimentary',
    ]);
  }
  if (inquiry.selectedEventOrganiser) {
    specialistRows.push([
      'Event Organiser / Handler',
      ascii(inquiry.selectedEventOrganiser),
      (inquiry.eventOrganiserFee || 0) > 0 ? inr(inquiry.eventOrganiserFee) : 'Complimentary',
    ]);
  }
  if (specialistRows.length > 0) {
    y = drawSectionHeading(doc, y, 'Hospitality Allocation', 'Assigned Team & Curated Specialists', watermarkDataUrl);
    autoTable(doc, {
      startY: y,
      head: [['Hospitality Role', 'Selected House / Specialist', 'Fee Status']],
      body: specialistRows,
      theme: 'grid',
      margin: { left: 14, right: 14, top: 20, bottom: 22 },
      styles: {
        fontSize: 8.1,
        cellPadding: 2.6,
        textColor: BRAND.ink,
        lineColor: BRAND.border,
        lineWidth: 0.2,
        overflow: 'linebreak',
      },
      headStyles: { fillColor: BRAND.espresso, textColor: BRAND.goldLight, fontStyle: 'bold', fontSize: 7.8 },
      alternateRowStyles: { fillColor: BRAND.cream },
      columnStyles: {
        0: { cellWidth: 50, fontStyle: 'bold', textColor: BRAND.espresso },
        1: { cellWidth: 98 },
        2: { cellWidth: 34, halign: 'right', fontStyle: 'bold' },
      },
      didParseCell: (d) => {
        if (d.section === 'body' && d.column.index === 2) {
          const val = String(d.cell.raw || '');
          d.cell.styles.textColor = val.startsWith('Rs.') ? BRAND.berry : BRAND.green;
        }
      },
    });
    y = (doc.lastAutoTable?.finalY ?? y) + 6.5;
  }

  // Section 02: Full Bhojan Food Menu
  const selectedFoodNames = inquiry.selectedFoodMenu || [];
  if (selectedFoodNames.length > 0) {
    y = drawSectionHeading(
      doc,
      y,
      'Culinary Selection',
      `Selected Bhojan & Banquet Food Menu (${selectedFoodNames.length} Dishes)`,
      watermarkDataUrl
    );
    const catalogMap = new Map(foodMenuCatalog.map((f) => [f.name, f]));
    const allCats = resolveBhojanCategories(options?.customCategories);
    const catMap = new Map(allCats.map((c) => [c.id, c.shortLabel]));
    const foodRows = selectedFoodNames.map((name, idx) => {
      const item = catalogMap.get(name);
      const catLabel = item ? catMap.get(item.category) || item.category : 'Banquet Dish';
      const isVegDish = item?.isVeg !== false;
      const dietTag = !isVegDish
        ? 'Non-Veg'
        : item?.isJainFriendly
          ? 'Pure Veg | Jain Opt'
          : '100% Pure Veg';
      const feeText = item && item.extraPerGuest > 0 ? `+${inr(item.extraPerGuest)}/guest` : 'Included';
      return [String(idx + 1).padStart(2, '0'), ascii(catLabel), ascii(name), dietTag, feeText];
    });
    autoTable(doc, {
      startY: y,
      head: [['#', 'Course', 'Dish Name', 'Dietary', 'Rate Impact']],
      body: foodRows,
      theme: 'striped',
      margin: { left: 14, right: 14, top: 20, bottom: 22 },
      styles: {
        fontSize: 7.9,
        cellPadding: 2.3,
        textColor: BRAND.ink,
        lineColor: BRAND.border,
        lineWidth: 0.2,
        overflow: 'linebreak',
      },
      headStyles: { fillColor: BRAND.espresso, textColor: BRAND.goldLight, fontStyle: 'bold', fontSize: 7.6 },
      alternateRowStyles: { fillColor: BRAND.cream },
      columnStyles: {
        0: { cellWidth: 10, halign: 'center', textColor: BRAND.muted },
        1: { cellWidth: 30, fontStyle: 'bold', textColor: BRAND.espresso },
        2: { cellWidth: 85 },
        3: { cellWidth: 30, textColor: BRAND.muted },
        4: { cellWidth: 27, halign: 'right', fontStyle: 'bold' },
      },
      didParseCell: (d) => {
        if (d.section === 'body' && d.column.index === 4) {
          const val = String(d.cell.raw || '');
          d.cell.styles.textColor = val.startsWith('+') ? BRAND.berry : BRAND.green;
        }
      },
    });
    y = (doc.lastAutoTable?.finalY ?? y) + 6.5;
  }

  // Section 03: Live Stations, Kitchen Desserts & Decor
  const hasKitchen = (inquiry.selectedDishes || []).length > 0;
  const hasCounters = (inquiry.liveCounters || []).length > 0;
  const hasDecor = (inquiry.decorAddons || []).length > 0;
  if (hasKitchen || hasCounters || hasDecor) {
    y = drawSectionHeading(
      doc,
      y,
      'Signature Experiences',
      'Live Counter Stations, Kitchen Desserts & Styling',
      watermarkDataUrl
    );
    const summaryRows: [string, string][] = [];
    if (hasCounters) {
      summaryRows.push(['Live Counter Stations', ascii((inquiry.liveCounters || []).join('  |  '))]);
    }
    if (hasKitchen) {
      summaryRows.push(['Gelato & Kitchen Specials', ascii((inquiry.selectedDishes || []).join('  |  '))]);
    }
    if (hasDecor) {
      summaryRows.push(['Decor & Stage Styling', ascii((inquiry.decorAddons || []).join('  |  '))]);
    }
    summaryRows.push([
      'Hospitality Support',
      ascii(
        `${inquiry.staffRequired ? 'Uniformed Counter Stewards Included' : 'Standard Setup'}${inquiry.dryIceBackup ? '  |  Dry-Ice Cold Chain (-18 deg C)' : ''}`
      ),
    ]);
    autoTable(doc, {
      startY: y,
      body: summaryRows,
      theme: 'grid',
      margin: { left: 14, right: 14, top: 20, bottom: 22 },
      styles: { fontSize: 8.1, cellPadding: 2.7, textColor: BRAND.ink, lineColor: BRAND.border, lineWidth: 0.2 },
      columnStyles: {
        0: { cellWidth: 48, fillColor: BRAND.goldSoft, fontStyle: 'bold', textColor: BRAND.espresso },
      },
    });
    y = (doc.lastAutoTable?.finalY ?? y) + 6.5;
  }

  // Section 04: Gate-to-Stage Infrastructure
  if (inquiry.selectedInfraItems && inquiry.selectedInfraItems.length > 0) {
    y = drawSectionHeading(
      doc,
      y,
      'Turnkey Infrastructure',
      `Entry Gate to Couple Stage Setup (${inquiry.selectedInfraItems.length} Items)`,
      watermarkDataUrl
    );
    autoTable(doc, {
      startY: y,
      head: [['#', 'Setup Item', 'Design & Material Specification', 'Charge']],
      body: inquiry.selectedInfraItems.map((it, idx) => [
        String(idx + 1).padStart(2, '0'),
        ascii(it.name),
        ascii(it.designStyle),
        inr(it.price),
      ]),
      theme: 'striped',
      margin: { left: 14, right: 14, top: 20, bottom: 22 },
      styles: { fontSize: 7.7, cellPadding: 2.2, textColor: BRAND.ink, lineColor: BRAND.border, lineWidth: 0.2 },
      headStyles: { fillColor: BRAND.espresso, textColor: BRAND.goldLight, fontStyle: 'bold', fontSize: 7.5 },
      alternateRowStyles: { fillColor: BRAND.cream },
      columnStyles: {
        0: { cellWidth: 10, halign: 'center' },
        1: { fontStyle: 'bold', textColor: BRAND.espresso },
        3: { cellWidth: 27, halign: 'right', fontStyle: 'bold' },
      },
    });
    y = (doc.lastAutoTable?.finalY ?? y) + 6.5;
  }

  // Final Investment Ledger & Official Seal
  y = drawSectionHeading(doc, y, 'Financial Summary', 'Itemized Investment & Advance Schedule', watermarkDataUrl);
  const ledgerRows: [string, string][] = [
    [`Base Catering Menu (${guestCount} Guests x ${inr(inquiry.perGuestBaseRate || 0)}/guest)`, inr(inquiry.plateSubtotal || 0)],
  ];
  if ((inquiry.foodMenuExtraCost || 0) > 0) {
    ledgerRows.push(['Premium Bhojan Dish Upgrades', inr(inquiry.foodMenuExtraCost)]);
  }
  if ((inquiry.countersCost || 0) > 0) {
    ledgerRows.push([`Live Counter Stations (${(inquiry.liveCounters || []).length})`, inr(inquiry.countersCost)]);
  }
  if ((inquiry.decorCost || 0) > 0) {
    ledgerRows.push([`Decor & Stage Add-Ons (${(inquiry.decorAddons || []).length})`, inr(inquiry.decorCost)]);
  }
  if ((inquiry.infraCost || 0) > 0) {
    ledgerRows.push([`Gate-to-Stage Infrastructure (${(inquiry.selectedInfraItems || []).length})`, inr(inquiry.infraCost)]);
  }
  if ((inquiry.specialistsFeeCost || 0) > 0) {
    ledgerRows.push(['Specialist Curation Fees (Partner / Chef / Organiser)', inr(inquiry.specialistsFeeCost)]);
  }
  if ((inquiry.staffCost || 0) > 0) {
    ledgerRows.push(['Uniformed Counter Stewards', inr(inquiry.staffCost)]);
  }
  if ((inquiry.dryIceCost || 0) > 0) {
    ledgerRows.push(['Dry-Ice Cold Chain Backup (-18 deg C)', inr(inquiry.dryIceCost)]);
  }
  if ((inquiry.discountSavings || 0) > 0) {
    ledgerRows.push([`Bulk Gathering Savings (${inquiry.discountPct || 0}%)`, `- ${inr(inquiry.discountSavings)}`]);
  }
  ledgerRows.push([`ESTIMATED TOTAL (All-in avg ${inr(perGuestAllIn)}/guest)`, inr(total)]);
  ledgerRows.push([`Token Advance (${advPct}% | ${ascii(inquiry.advancePaymentMode || 'UPI')})`, inr(advAmt)]);
  ledgerRows.push(['Balance Payable on Event Day', inr(balAmt)]);

  autoTable(doc, {
    startY: y,
    body: ledgerRows,
    theme: 'grid',
    margin: { left: 14, right: 14, top: 20, bottom: 22 },
    styles: { fontSize: 8.5, cellPadding: 2.7, textColor: BRAND.ink, lineColor: BRAND.border, lineWidth: 0.22 },
    columnStyles: {
      1: { cellWidth: 42, halign: 'right', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      const idx = data.row.index;
      if (idx === ledgerRows.length - 3) {
        data.cell.styles.fillColor = BRAND.espresso;
        data.cell.styles.textColor = BRAND.goldLight;
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fontSize = 9.5;
      } else if (idx === ledgerRows.length - 2) {
        data.cell.styles.fillColor = BRAND.greenSoft;
        data.cell.styles.textColor = BRAND.green;
        data.cell.styles.fontStyle = 'bold';
      } else if (idx === ledgerRows.length - 1) {
        data.cell.styles.fillColor = BRAND.goldSoft;
        data.cell.styles.textColor = BRAND.espresso;
        data.cell.styles.fontStyle = 'bold';
      }
    },
  });
  y = (doc.lastAutoTable?.finalY ?? y) + 6;

  // Terms Box + Circular Verification Seal + Signatures (dynamic height for wrapped notes/terms)
  const termsTextW = 138;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  const termsTitleLines = measureWrappedLines(
    doc,
    inquiry.policyAccepted
      ? `DIGITAL ACKNOWLEDGMENT  |  ${inquiry.policyTitleSnapshot || 'Package Lock & Equipment Care Policy'}`
      : 'CLIENT VERIFICATION & TERMS NOTE',
    termsTextW
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.1);
  const termsBodyLines = measureWrappedLines(
    doc,
    inquiry.notes
      ? `Brief: ${inquiry.notes}`
      : 'Retain this official document for complete verification of your selected Bhojan menu, live stations, specialists & agreed quotation.',
    termsTextW
  );
  const policyText =
    inquiry.policyAccepted && inquiry.policyAcceptedAtIso
      ? `Policy accepted digitally on ${new Date(inquiry.policyAcceptedAtIso).toLocaleString('en-IN')}`
      : isDraft
        ? 'Valid for 7 days from date of issue. Final availability locks upon token advance.'
        : 'Subject to final guest headcount confirmation 48 hours prior to the event.';
  doc.setFont('helvetica', inquiry.policyAccepted && inquiry.policyAcceptedAtIso ? 'bold' : 'italic');
  doc.setFontSize(inquiry.policyAccepted && inquiry.policyAcceptedAtIso ? 6.8 : 6.6);
  const policyLines = measureWrappedLines(doc, policyText, termsTextW);

  const termsTitleLineH = 3.2;
  const termsBodyLineH = 3.25;
  const termsPolicyLineH = 3.0;
  const termsBoxH = Math.max(
    23,
    5.5 +
      termsTitleLines.length * termsTitleLineH +
      1.6 +
      termsBodyLines.length * termsBodyLineH +
      2.0 +
      Math.max(0, policyLines.length - 1) * termsPolicyLineH +
      4.5
  );

  y = ensureSpace(doc, y, termsBoxH + 29, watermarkDataUrl);
  doc.setFillColor(...BRAND.cream);
  doc.setDrawColor(...BRAND.border);
  doc.setLineWidth(0.3);
  doc.roundedRect(14, y, 146, termsBoxH, 2, 2, 'FD');

  let termsCursor = y + 5.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...BRAND.espresso);
  termsCursor = drawWrappedLines(doc, termsTitleLines, 18, termsCursor, termsTitleLineH) + 1.6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.1);
  doc.setTextColor(...BRAND.muted);
  termsCursor = drawWrappedLines(doc, termsBodyLines, 18, termsCursor, termsBodyLineH) + 2.0;

  if (inquiry.policyAccepted && inquiry.policyAcceptedAtIso) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...BRAND.green);
  } else {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(6.6);
    doc.setTextColor(...BRAND.muted);
  }
  drawWrappedLines(doc, policyLines, 18, termsCursor, termsPolicyLineH);

  // Right Official Circular Stamp Seal (vertically centered beside expanded terms box)
  drawLuxuryStamp(
    doc,
    181,
    y + termsBoxH / 2,
    isDraft ? 'ONE MORE SCOOP' : 'VERIFIED DESK',
    isDraft ? 'ESTIMATE' : 'LOCKED',
    isDraft ? 'PRE-BOOKING' : 'OFFICIAL COPY',
    isDraft ? BRAND.gold : BRAND.green
  );

  // Dual Signature Block
  const sigY = y + termsBoxH + 17;
  doc.setDrawColor(...BRAND.gold);
  doc.setLineWidth(0.35);
  doc.line(18, sigY, 82, sigY);
  doc.line(128, sigY, 192, sigY);
  drawDiamond(doc, 50, sigY, 0.7, BRAND.gold);
  drawDiamond(doc, 160, sigY, 0.7, BRAND.gold);

  doc.setFont('times', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...BRAND.espresso);
  doc.text('Host / Client Signature', 50, sigY + 4.8, { align: 'center' });
  doc.text(`Authorized Signatory - ${meta.businessName}`, 160, sigY + 4.8, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.4);
  doc.setTextColor(...BRAND.muted);
  doc.text('Name, Date & Consent', 50, sigY + 8, { align: 'center' });
  doc.text('Catering & Hospitality Desk', 160, sigY + 8, { align: 'center' });

  const footerMeta = [
    meta.address,
    meta.phone ? `Phone: ${meta.phone}` : '',
    meta.gstin ? `GSTIN: ${meta.gstin}` : '',
    meta.fssai ? `FSSAI: ${meta.fssai}` : '',
  ]
    .filter(Boolean)
    .join('  |  ');

  decorateAllPages(doc, {
    sealDataUrl,
    watermarkDataUrl,
    businessName: meta.businessName,
    docLabel: docShortLabel,
    refCode,
    headerColor: BRAND.espresso,
    footerMeta,
    heroStripY: 42,
    heroHasBerryStrip: true,
  });

  const fileName = `OMS_${isDraft ? 'Estimate' : 'Booking'}_${refCode}_${safeFileSlug(inquiry.contactName || inquiry.eventType)}.pdf`;
  doc.save(fileName);
  return fileName;
}

// ============================================================================
// 2. ADMIN AVERAGE MATERIAL & PRODUCTION PREP SHEET PDF (WITH LOGO & BARCODE)
// ============================================================================
export async function downloadCateringMaterialPrepPdf(
  inquiry: BulkInquiry,
  settings?: Partial<StoreSettings>,
  foodMenuCatalog: CateringFoodMenuItem[] = DEFAULT_CATERING_FOOD_MENU
): Promise<string> {
  const meta = extractBrandMeta(settings);
  const { sealDataUrl, watermarkDataUrl } = await resolveBrandLogoAssets(
    settings?.theme?.brandLogoUrl
  );
  const refCode = ascii(inquiry.id || 'CAT-PREP');
  const barcodeDataUrl = renderBarcodeDataUrl(`PREP-${refCode}`);
  const baseGuests = Math.max(10, Math.round(inquiry.guestCountNumber || 100));
  const prepGuests = Math.ceil(baseGuests * 1.1);
  const foodItems = inquiry.selectedFoodMenu || [];
  const infra = inquiry.selectedInfraItems || [];
  const decor = inquiry.decorAddons || [];
  const counters = inquiry.liveCounters || [];
  const kitchenDishes = inquiry.selectedDishes || [];

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }) as JsPdfAuto;
  addPageWatermark(doc, watermarkDataUrl);

  // Executive Slate & Gold Header Banner
  doc.setFillColor(...BRAND.slate);
  doc.rect(0, 0, 210, 40, 'F');
  doc.setFillColor(...BRAND.gold);
  doc.rect(0, 0, 210, 1.2, 'F');
  doc.rect(0, 40, 210, 1.4, 'F');

  if (sealDataUrl) {
    try {
      doc.addImage(sealDataUrl, 'PNG', 12.5, 8.5, 25.5, 25.5);
    } catch {
      // Safe fallback
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(...BRAND.goldLight);
  doc.text('INTERNAL OPERATIONS  |  KITCHEN, RATION & DISPATCH PLANNER', 42, 12.8);

  doc.setFont('times', 'bold');
  doc.setFontSize(18.5);
  doc.setTextColor(...BRAND.white);
  doc.text('Average Material & Prep Sheet', 42, 20.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...BRAND.gold);
  doc.text(ascii(`${meta.businessName}  |  ${inquiry.eventType}  |  ${formatDateNice(inquiry.eventDate)}`), 42, 26.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.9);
  doc.setTextColor(214, 222, 230);
  doc.text(ascii(`Host: ${inquiry.contactName} (${inquiry.contactPhone})`), 42, 31.2);
  doc.text(ascii(`Venue: ${inquiry.venue}`), 42, 35.4, { maxWidth: 94 });

  // Right Dispatch Barcode Card (exact symmetric spacing inside inner border)
  doc.setFillColor(...BRAND.white);
  doc.setDrawColor(...BRAND.gold);
  doc.setLineWidth(0.5);
  doc.roundedRect(142, 10.7, 55, 26.2, 2.2, 2.2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.0);
  doc.setTextColor(...BRAND.slate);
  doc.text('DISPATCH JOB ID', 169.5, 14.6, { align: 'center' });
  doc.setFont('times', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...BRAND.espresso);
  doc.text(refCode, 169.5, 19.0, { align: 'center' });
  if (barcodeDataUrl) {
    try {
      doc.addImage(barcodeDataUrl, 'PNG', 146.5, 20.1, 46, 10.2);
    } catch {
      // Ignore
    }
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.0);
  doc.setTextColor(...BRAND.berry);
  doc.text(`PREP FOR ${prepGuests} (+10% BUFFER)`, 169.5, 34.0, { align: 'center' });

  // 4-KPI Production Summary Ribbon
  let y = 47;
  const kpiW = 43.2;
  const kpiGap = 3.06;
  const prepKpis = [
    { label: 'CONFIRMED GUESTS', val: `${baseGuests}`, sub: ascii(inquiry.eventTime || 'Event Day') },
    { label: '+10% SAFETY BUFFER', val: `${prepGuests}`, sub: 'Calculated Portions' },
    { label: 'MENU & STATIONS', val: `${foodItems.length} + ${counters.length}`, sub: 'Dishes + Live Counters' },
    { label: 'EQUIP / DECOR ITEMS', val: `${infra.length + decor.length}`, sub: ascii(inquiry.assignedTeamName || 'Crew Auto-Assign') },
  ];
  prepKpis.forEach((k, idx) => {
    const x = 14 + idx * (kpiW + kpiGap);
    doc.setFillColor(...BRAND.cream);
    doc.setDrawColor(...BRAND.border);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, kpiW, 16.8, 1.6, 1.6, 'FD');
    doc.setFillColor(...(idx === 1 ? BRAND.berry : BRAND.gold));
    doc.rect(x + 2, y, kpiW - 4, 0.85, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.8);
    doc.setTextColor(...BRAND.slate);
    doc.text(k.label, x + 3.5, y + 4.9);
    doc.setFont('times', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...BRAND.espresso);
    doc.text(k.val, x + 3.5, y + 10.6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(...BRAND.muted);
    doc.text(k.sub, x + 3.5, y + 14.3, { maxWidth: kpiW - 7 });
  });
  y += 22.5;

  // Crew / Tradition Strip (auto-expanding height for long tradition/dietary/crew text)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  const crewStripLines = measureWrappedLines(
    doc,
    `Tradition: ${inquiry.religionTradition || 'Standard'}   |   Dietary: ${(inquiry.dietaryPrefs || ['100% Pure Veg']).join(', ')}   |   Crew: ${inquiry.assignedTeamName || 'Auto-Assign'}${inquiry.assignedTeamStrength ? ` (${inquiry.assignedTeamStrength} Staff)` : ''}`,
    174
  );
  const crewStripLineH = 3.4;
  const crewStripH = Math.max(10.5, 5.2 + Math.max(0, crewStripLines.length - 1) * crewStripLineH + 4.4);
  doc.setFillColor(...BRAND.goldSoft);
  doc.setDrawColor(...BRAND.gold);
  doc.setLineWidth(0.28);
  doc.roundedRect(14, y, 182, crewStripH, 1.4, 1.4, 'FD');
  doc.setTextColor(...BRAND.espresso);
  drawWrappedLines(
    doc,
    crewStripLines,
    18,
    y + (crewStripLines.length === 1 ? 6.4 : 5.4),
    crewStripLineH
  );
  y += crewStripH + 5.5;

  const kg = (val: number) => `${(Math.round(val * 10) / 10).toFixed(1)} kg`;
  const ltr = (val: number) => `${(Math.round(val * 10) / 10).toFixed(1)} L`;
  const pcs = (val: number) => `${Math.ceil(val)} pcs`;

  // Procurement Sheet 01: Bhojan Raw Materials
  if (foodItems.length > 0) {
    y = drawSectionHeading(
      doc,
      y,
      'Procurement Sheet 01',
      `Bhojan Raw Material Estimates (${prepGuests} Portions incl. 10% Buffer)`,
      watermarkDataUrl
    );
    const catalogMap = new Map(foodMenuCatalog.map((f) => [f.name, f]));
    const rows: [string, string, string, string][] = [];

    foodItems.forEach((dish) => {
      const lower = dish.toLowerCase();
      const info = catalogMap.get(dish);
      const isVegDish = info?.isVeg !== false;
      let req = '';
      const note = !isVegDish
        ? 'Separate Non-Veg station'
        : info?.isJainFriendly
          ? 'Jain-safe batch opt'
          : 'Standard banquet';
      if (lower.includes('mutton') || lower.includes('gosht') || lower.includes('lamb') || lower.includes('nalli') || lower.includes('nihari') || lower.includes('keema')) {
        req = `Bone-in/Boneless Mutton ${kg(prepGuests * 0.14)}, Gravy Base & Whole Spices ${kg(prepGuests * 0.06)}, Ghee/Oil ${kg(prepGuests * 0.02)}`;
      } else if (lower.includes('chicken') || lower.includes('murgh') || lower.includes('tangdi') || lower.includes('kalmi') || lower.includes('resha') || lower.includes('afghani')) {
        req = `Chicken Cuts ${kg(prepGuests * 0.13)}, Marinade/Curd/Gravy ${kg(prepGuests * 0.065)}, Butter/Oil ${kg(prepGuests * 0.018)}`;
      } else if (lower.includes('fish') || lower.includes('prawn') || lower.includes('pomfret') || lower.includes('amritsari fish') || lower.includes('salmon')) {
        req = `Seafood Fillet/Prawns ${kg(prepGuests * 0.12)}, Batter/Spices ${kg(prepGuests * 0.035)}, Frying Oil ${ltr(prepGuests * 0.02)}`;
      } else if (lower.includes('egg') || lower.includes('anda')) {
        req = `Farm Eggs ${pcs(prepGuests * 1.5)}, Tomato-Onion Masala ${kg(prepGuests * 0.05)}, Oil/Spices ${kg(prepGuests * 0.012)}`;
      } else if (lower.includes('paneer')) {
        req = `Paneer ${kg(prepGuests * 0.085)}, Tomato/Cashew Gravy ${kg(prepGuests * 0.09)}, Butter/Oil ${kg(prepGuests * 0.015)}`;
      } else if (lower.includes('kofta')) {
        req = `Khoya/Paneer ${kg(prepGuests * 0.055)}, Potato ${kg(prepGuests * 0.04)}, Cashew-Cream Gravy ${kg(prepGuests * 0.08)}`;
      } else if (lower.includes('dal makhani')) {
        req = `Black Urad ${kg(prepGuests * 0.035)}, Rajma ${kg(prepGuests * 0.01)}, Butter ${kg(prepGuests * 0.015)}, Cream ${ltr(prepGuests * 0.015)}`;
      } else if (lower.includes('dal') || lower.includes('chhole') || lower.includes('chana') || lower.includes('rajma') || lower.includes('kadhi')) {
        req = `Raw Lentils/Chickpeas ${kg(prepGuests * 0.04)}, Ghee/Oil ${kg(prepGuests * 0.012)}, Spices & Tadka ${kg(prepGuests * 0.01)}`;
      } else if (lower.includes('biryani') || lower.includes('pulao') || lower.includes('fried rice') || lower.includes('rice')) {
        req = `Aged Basmati Rice ${kg(prepGuests * 0.075)}, Mixed Veg/Nuts ${kg(prepGuests * 0.04)}, Desi Ghee ${kg(prepGuests * 0.012)}`;
      } else if (lower.includes('noodle') || lower.includes('hakka') || lower.includes('chowmein') || lower.includes('pasta') || lower.includes('macaroni')) {
        req = `Dry Pasta/Noodles ${kg(prepGuests * 0.055)}, Sauce/Veggies ${kg(prepGuests * 0.05)}, Olive/Cooking Oil ${ltr(prepGuests * 0.012)}`;
      } else if (lower.includes('pizza')) {
        req = `Pizza Base/Dough ${pcs(prepGuests * 0.45)}, Mozzarella Cheese ${kg(prepGuests * 0.04)}, Sauce & Toppings ${kg(prepGuests * 0.035)}`;
      } else if (lower.includes('momo') || lower.includes('dim sum') || lower.includes('manchurian') || lower.includes('spring roll')) {
        req = `Prepared Filling/Batter ${kg(prepGuests * 0.075)}, Chilli-Garlic Dip ${ltr(prepGuests * 0.02)}, Wrapping Sheets/Oil`;
      } else if (lower.includes('dosa') || lower.includes('idli') || lower.includes('uttapam') || lower.includes('vada') || lower.includes('appam')) {
        req = `Fermented Batter ${ltr(prepGuests * 0.11)}, Sambar ${ltr(prepGuests * 0.09)}, Coconut/Tomato Chutney ${ltr(prepGuests * 0.035)}`;
      } else if (lower.includes('soup') || lower.includes('shorba') || lower.includes('broth')) {
        req = `Simmered Soup/Shorba ${ltr(prepGuests * 0.15)}, Croutons/Breadsticks ${pcs(prepGuests * 1.1)}, Soup Bowls ${pcs(prepGuests * 1.15)}`;
      } else if (lower.includes('naan') || lower.includes('roti') || lower.includes('paratha') || lower.includes('kulcha') || lower.includes('poori') || lower.includes('bhature')) {
        req = `Atta/Maida Flour ${kg(prepGuests * 0.095)}, Butter/Ghee ${kg(prepGuests * 0.015)}, Tandoor Coal/LPG Set`;
      } else if (lower.includes('golgappa') || lower.includes('pani puri')) {
        req = `Crisp Puris ${pcs(prepGuests * 6)}, Flavoured Pani ${ltr(prepGuests * 0.16)}, Boiled Potato/Chana ${kg(prepGuests * 0.035)}`;
      } else if (lower.includes('tikki') || lower.includes('chaat') || lower.includes('bhalla') || lower.includes('kachori') || lower.includes('papdi') || lower.includes('bhel')) {
        req = `Base Prep ${pcs(prepGuests * 1.4)}, Sweet Curd ${ltr(prepGuests * 0.045)}, Tamarind/Mint Chutneys ${ltr(prepGuests * 0.025)}`;
      } else if (lower.includes('drink') || lower.includes('sharbat') || lower.includes('shikanji') || lower.includes('mocktail') || lower.includes('panna') || lower.includes('lassi') || lower.includes('chaas') || lower.includes('coffee') || lower.includes('chai') || lower.includes('mojito')) {
        req = `Prepared Beverage ${ltr(prepGuests * 0.22)}, Ice Cubes ${kg(prepGuests * 0.08)}, Cups ${pcs(prepGuests * 1.25)}`;
      } else if (lower.includes('waffle') || lower.includes('cake') || lower.includes('brownie') || lower.includes('pastry') || lower.includes('tiramisu') || lower.includes('cheesecake') || lower.includes('mousse') || lower.includes('gelato') || lower.includes('kulfi') || lower.includes('ice cream')) {
        req = `Bakery/Dairy Dessert Mix ${kg(prepGuests * 0.085)}, Ganache/Toppings ${kg(prepGuests * 0.02)}, Serving Cups/Spoons`;
      } else if (lower.includes('gulab jamun') || lower.includes('rasmalai') || lower.includes('halwa') || lower.includes('jalebi') || lower.includes('rabdi') || lower.includes('kheer') || lower.includes('barfi') || lower.includes('katli') || lower.includes('laddu') || lower.includes('mysore') || lower.includes('modak') || lower.includes('rasgulla') || lower.includes('sandesh')) {
        req = `Khoya/Milk Solids ${kg(prepGuests * 0.06)}, Sugar ${kg(prepGuests * 0.04)}, Desi Ghee ${kg(prepGuests * 0.018)}, Dry-Fruits`;
      } else if (lower.includes('raita') || lower.includes('salad') || lower.includes('papad') || lower.includes('chutney')) {
        req = `Fresh Curd / Seasonal Veg ${kg(prepGuests * 0.065)}, Roasted Jeera/Chutney Mix ${kg(prepGuests * 0.008)}`;
      } else if (lower.includes('kebab') || lower.includes('roll') || lower.includes('corn') || lower.includes('chaap') || lower.includes('sholay') || lower.includes('tikka') || lower.includes('pakora')) {
        req = `Prepared Starter Mix ${kg(prepGuests * 0.08)}, Oil/Butter ${kg(prepGuests * 0.015)}, Mint Dip ${ltr(prepGuests * 0.02)}`;
      } else {
        req = `Raw Produce & Gravy Base ${kg(prepGuests * 0.075)}, Cooking Fat ${kg(prepGuests * 0.014)}, Spices Pack`;
      }
      rows.push([ascii(dish), ascii(req), ascii(note), '']);
    });

    autoTable(doc, {
      startY: y,
      head: [['Selected Bhojan Dish', 'Avg Raw Material Quantity (10% Buffer)', 'Note', 'Done']],
      body: rows,
      theme: 'grid',
      margin: { left: 14, right: 14, top: 20, bottom: 22 },
      styles: { fontSize: 7.5, cellPadding: 2.3, textColor: BRAND.ink, lineColor: BRAND.border, lineWidth: 0.2 },
      headStyles: { fillColor: BRAND.espresso, textColor: BRAND.goldLight, fontStyle: 'bold', fontSize: 7.5 },
      alternateRowStyles: { fillColor: BRAND.cream },
      columnStyles: {
        0: { cellWidth: 44, fontStyle: 'bold', textColor: BRAND.espresso },
        2: { cellWidth: 27, textColor: BRAND.muted },
        3: { cellWidth: 12, halign: 'center' },
      },
      didDrawCell: (data) => {
        if (data.section === 'body' && data.column.index === 3) {
          drawDrawnCheckbox(doc, data.cell.x + data.cell.width / 2, data.cell.y + data.cell.height / 2);
        }
      },
    });
    y = (doc.lastAutoTable?.finalY ?? y) + 6.5;
  }

  // Procurement Sheet 02: Gelato, Disposables, Water & Cold Chain
  y = drawSectionHeading(
    doc,
    y,
    'Procurement Sheet 02',
    'Gelato, Live Stations, Disposables & Utility Checklist',
    watermarkDataUrl
  );
  const utilRows: [string, string, string][] = [
    [
      'Artisanal Gelato & Scoops Base',
      `${ltr(prepGuests * 0.12)} total (${Math.max(1, Math.ceil((prepGuests * 0.12) / 4))} standard 4L tubs) + Waffle Cones ${pcs(prepGuests * 0.9)}`,
      '',
    ],
    [
      'Selected Kitchen Flavours',
      ascii(kitchenDishes.length > 0 ? kitchenDishes.join(', ') : 'Standard Chef Assortment'),
      '',
    ],
    [
      'Dinner / Dessert Plates & Bowls',
      `Main Plates ${pcs(prepGuests * 1.35)}, Dessert/Soup Bowls ${pcs(prepGuests * 1.5)}, Quarter Plates ${pcs(prepGuests * 1.2)}`,
      '',
    ],
    [
      'Cutlery, Tissues & Napkins',
      `Spoons ${pcs(prepGuests * 2.2)}, Forks ${pcs(prepGuests * 1.5)}, Tissue Packs ${Math.ceil(prepGuests / 25)}, Wet Wipes ${pcs(prepGuests * 1.1)}`,
      '',
    ],
    [
      'Packaged Drinking Water',
      `${pcs(prepGuests * 1.5)} x 200ml bottles (${Math.ceil((prepGuests * 1.5) / 48)} crates) + 20L Staff Jars (${Math.max(2, Math.ceil(prepGuests / 80))})`,
      '',
    ],
    [
      'Hygiene & Cleanup Kit',
      `Gloves ${pcs(Math.max(20, prepGuests / 6))}, Hairnets ${Math.max(10, Math.ceil(prepGuests / 30))} pcs, Heavy Bags ${Math.max(6, Math.ceil(prepGuests / 50))}, Sanitizer 2 L`,
      '',
    ],
    [
      'Chafing Dishes & Table Linens',
      `Bain-Marie Warmers ${Math.max(4, Math.min(18, Math.ceil(foodItems.length * 0.7) || 6))} sets, Satin Linens & Fuel Gels`,
      '',
    ],
  ];
  if (inquiry.dryIceBackup) {
    utilRows.push([
      'Dry-Ice Cold Chain (-18 deg C)',
      `Solid CO2 Blocks ${kg(Math.max(8, prepGuests * 0.06))} + Insulated Thermocol Boxes`,
      '',
    ]);
  }
  if (counters.length > 0) {
    utilRows.push([
      `Live Counter Hardware (${counters.length})`,
      ascii(counters.join(', ') + ' + Extension Cords & Menu Stands'),
      '',
    ]);
  }

  autoTable(doc, {
    startY: y,
    head: [['Category / Item', 'Estimated Quantity & Dispatch Pack', 'Ready']],
    body: utilRows,
    theme: 'striped',
    margin: { left: 14, right: 14, top: 20, bottom: 22 },
    styles: { fontSize: 7.7, cellPadding: 2.3, textColor: BRAND.ink, lineColor: BRAND.border, lineWidth: 0.2 },
    headStyles: { fillColor: BRAND.espresso, textColor: BRAND.goldLight, fontStyle: 'bold', fontSize: 7.5 },
    alternateRowStyles: { fillColor: BRAND.cream },
    columnStyles: { 0: { cellWidth: 52, fontStyle: 'bold', textColor: BRAND.espresso }, 2: { cellWidth: 14, halign: 'center' } },
    didDrawCell: (data) => {
      if (data.section === 'body' && data.column.index === 2) {
        drawDrawnCheckbox(doc, data.cell.x + data.cell.width / 2, data.cell.y + data.cell.height / 2);
      }
    },
  });
  y = (doc.lastAutoTable?.finalY ?? y) + 6.5;

  // Dispatch Sheet 03: Gate-to-Stage Equipment Checklist
  if (infra.length > 0 || decor.length > 0) {
    y = drawSectionHeading(
      doc,
      y,
      'Dispatch Sheet 03',
      'Decor & Gate-to-Stage Equipment Load-Out / Return Audit',
      watermarkDataUrl
    );
    const equipRows: [string, string, string, string][] = [];
    decor.forEach((d) => equipRows.push(['DECOR', ascii(d), '', '']));
    infra.forEach((it) =>
      equipRows.push([ascii(it.category.replace('-', ' ').toUpperCase()), ascii(`${it.name} (${it.designStyle})`), '', ''])
    );
    autoTable(doc, {
      startY: y,
      head: [['Zone', 'Item & Specification', 'Out', 'In']],
      body: equipRows,
      theme: 'grid',
      margin: { left: 14, right: 14, top: 20, bottom: 22 },
      styles: { fontSize: 7.5, cellPadding: 2.2, textColor: BRAND.ink, lineColor: BRAND.border, lineWidth: 0.2 },
      headStyles: { fillColor: BRAND.slate, textColor: BRAND.goldLight, fontStyle: 'bold', fontSize: 7.5 },
      alternateRowStyles: { fillColor: BRAND.cream },
      columnStyles: {
        0: { cellWidth: 28, fontStyle: 'bold', textColor: BRAND.slate },
        2: { cellWidth: 14, halign: 'center' },
        3: { cellWidth: 14, halign: 'center' },
      },
      didDrawCell: (data) => {
        if (data.section === 'body' && (data.column.index === 2 || data.column.index === 3)) {
          drawDrawnCheckbox(doc, data.cell.x + data.cell.width / 2, data.cell.y + data.cell.height / 2);
        }
      },
    });
    y = (doc.lastAutoTable?.finalY ?? y) + 6.5;
  }

  // Note + 4-Column Sign-Off & Stamp (auto-expanding note box)
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7);
  const prepNoteLines = measureWrappedLines(
    doc,
    'Note: Quantities above are operational catering averages incl. a 10% safety buffer (Veg & Non-Veg segregated). Head Chef should fine-tune for season, guest mix & exact serving duration.',
    174
  );
  const prepNoteLineH = 3.2;
  const prepNoteBoxH = Math.max(11.5, 5.0 + Math.max(0, prepNoteLines.length - 1) * prepNoteLineH + 4.4);
  y = ensureSpace(doc, y, prepNoteBoxH + 24.5, watermarkDataUrl);
  doc.setFillColor(...BRAND.cream);
  doc.setDrawColor(...BRAND.border);
  doc.setLineWidth(0.25);
  doc.roundedRect(14, y, 182, prepNoteBoxH, 1.5, 1.5, 'FD');
  doc.setTextColor(...BRAND.muted);
  drawWrappedLines(doc, prepNoteLines, 18, y + 4.8, prepNoteLineH);

  const sigY = y + prepNoteBoxH + 15.5;
  doc.setDrawColor(...BRAND.gold);
  doc.setLineWidth(0.32);
  const cols = [
    { x1: 14, x2: 53, label: 'Store Keeper' },
    { x1: 59, x2: 98, label: 'Head Chef' },
    { x1: 104, x2: 143, label: 'Dispatch Lead' },
    { x1: 149, x2: 196, label: 'Floor Captain' },
  ];
  cols.forEach((c) => {
    doc.line(c.x1, sigY, c.x2, sigY);
    doc.setFont('times', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...BRAND.espresso);
    doc.text(c.label, (c.x1 + c.x2) / 2, sigY + 4.5, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(...BRAND.muted);
    doc.text('Sign & Time', (c.x1 + c.x2) / 2, sigY + 7.4, { align: 'center' });
  });

  decorateAllPages(doc, {
    sealDataUrl,
    watermarkDataUrl,
    businessName: meta.businessName,
    docLabel: 'Admin Average Material & Production Sheet',
    refCode,
    headerColor: BRAND.slate,
    footerMeta: `INTERNAL OPERATIONS COPY  |  ${meta.address}  |  Generated: ${new Date().toLocaleString('en-IN')}`,
    heroStripY: 40,
    heroHasBerryStrip: false,
  });

  const fileName = `OMS_Material_Prep_${refCode}_${safeFileSlug(inquiry.eventType)}_${baseGuests}g.pdf`;
  doc.save(fileName);
  return fileName;
}
