import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { STITCH_LOGO_URL } from '../data/seedData';
import {
  BulkInquiry,
  EventDecorItem,
  Ingredient,
  MaterialSellerQuote,
  MenuItem,
  Order,
  Outlet,
  StoreSettings,
  TrustCredential,
} from '../types/oms';
import { resolveSlotLogoInfo } from './logoResolver';
import { pdfDataUrlToBlobUrl } from './mediaTools';
import {
  BusinessLedgerBundle,
  DailyBusinessRow,
  KpiDetailType,
} from './businessMetricsEngine';

// ============================================================================
// Brand Palette (RGB tuples for jsPDF + Hex for HiDPI Canvas charts)
// ============================================================================
const BRAND = {
  chocolate: [65, 25, 2] as [number, number, number],
  chocolateHex: '#411902',
  berry: [165, 55, 79] as [number, number, number],
  berryHex: '#A5374F',
  cream: [250, 243, 234] as [number, number, number],
  creamHex: '#FAF3EA',
  creamDark: [242, 231, 217] as [number, number, number],
  border: [222, 206, 189] as [number, number, number],
  borderHex: '#DECEBD',
  ink: [37, 22, 14] as [number, number, number],
  inkHex: '#25160E',
  muted: [111, 90, 75] as [number, number, number],
  mutedHex: '#6F5A4B',
  success: [30, 107, 67] as [number, number, number],
  successHex: '#1E6B43',
  warning: [180, 83, 9] as [number, number, number],
  warningHex: '#B45309',
  danger: [185, 28, 28] as [number, number, number],
  dangerHex: '#B91C1C',
  white: [255, 255, 255] as [number, number, number],
};

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: { finalY: number };
};

// ============================================================================
// Formatting & Searchable Filename Helpers (ASCII-safe for jsPDF Helvetica)
// ============================================================================
function formatInr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `Rs. ${safe.toLocaleString('en-IN')}`;
}

function formatNum(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function sanitizeAscii(text: string | undefined | null): string {
  if (!text) return '';
  return text
    .replace(/₹/g, 'Rs. ')
    .replace(/[–—]/g, '-')
    .replace(/·/g, '|')
    .replace(/•/g, '-')
    .replace(/★/g, '*')
    .replace(/°/g, ' deg ')
    .replace(/×/g, 'x')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function slugifyToken(raw: string): string {
  return (
    raw
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 26) || 'Report'
  );
}

function getDateStamp(): { isoDate: string; displayDate: string; displayTime: string; compactTime: string; ymd: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const h12 = now.getHours() % 12 || 12;
  const ampm = now.getHours() >= 12 ? 'PM' : 'AM';
  return {
    isoDate: `${y}-${m}-${d}`,
    ymd: `${y}${m}${d}`,
    compactTime: `${hh}${mm}`,
    displayDate: `${d}/${m}/${y}`,
    displayTime: `${String(h12).padStart(2, '0')}:${mm} ${ampm}`,
  };
}

function generateDocRef(prefix: string): string {
  const { ymd } = getDateStamp();
  const rand = String(Math.floor(100 + Math.random() * 900));
  return `OMS-${prefix}-${ymd.slice(2)}-${rand}`;
}

function buildSearchableFilename(docType: string, tag: string, refCode: string): string {
  const { isoDate, compactTime } = getDateStamp();
  return `OMS_${slugifyToken(docType)}_${isoDate}_${compactTime}_${slugifyToken(tag)}_${refCode}.pdf`;
}

function getDaysUntilExpiry(expiryDate: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(expiryDate);
  if (Number.isNaN(exp.getTime())) return 999;
  exp.setHours(0, 0, 0, 0);
  return Math.round((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function getPreferredQuote(ing: Ingredient): MaterialSellerQuote {
  const quotes = ing.vendorQuotes ?? [];
  if (quotes.length > 0) {
    return (
      quotes.find((q) => q.isPreferred) ??
      [...quotes].sort((a, b) => b.rating - a.rating || a.pricePerUnit - b.pricePerUnit)[0]
    );
  }
  return {
    id: `fallback-${ing.id}`,
    sellerName: ing.supplier || 'Direct Local Vendor',
    pricePerUnit: ing.unitPriceInr ?? 0,
    rating: ing.sellerRating ?? 4.5,
    lastUpdated: ing.lastRestocked || '',
    isPreferred: true,
  };
}

function extractCompanyMeta(settings: StoreSettings, outlet?: Outlet) {
  const companyName = sanitizeAscii(settings.upiPayeeName || 'One More Scoop') || 'One More Scoop';
  const rawFooter = sanitizeAscii(settings.receiptFooter || '');
  const address =
    sanitizeAscii(outlet?.address) ||
    rawFooter.split('|')[0]?.trim() ||
    'Shop No.2 Hindalco Shopping Mall, Renukoot, Sonbhadra (UP)';
  const phone = sanitizeAscii(outlet?.phone) || '+91 8417990890';
  const gstin = sanitizeAscii(settings.gstin) || '09AAACO1234M1Z5';
  const fssai = sanitizeAscii(settings.fssaiNo) || '12724055000912';
  return {
    companyName,
    address,
    phone,
    gstin,
    fssai,
    tagline: sanitizeAscii(settings.theme.heroTagline) || 'Artisanal Ice Cream & Cafe Kitchen',
  };
}

// ============================================================================
// Official Brand Logo Loader (with Crisp Vector Fallback)
// ============================================================================
function drawFallbackLogoDataUrl(): string {
  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = 240;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Outer chocolate badge
  ctx.fillStyle = BRAND.chocolateHex;
  ctx.beginPath();
  ctx.arc(120, 120, 114, 0, Math.PI * 2);
  ctx.fill();

  // Inner cream ring
  ctx.strokeStyle = '#F5DFC6';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(120, 120, 102, 0, Math.PI * 2);
  ctx.stroke();

  // Berry accent scoop top
  ctx.fillStyle = BRAND.berryHex;
  ctx.beginPath();
  ctx.arc(120, 82, 34, 0, Math.PI * 2);
  ctx.fill();

  // Cream scoop middle
  ctx.fillStyle = '#FAF3EA';
  ctx.beginPath();
  ctx.arc(120, 106, 38, Math.PI, 0, false);
  ctx.closePath();
  ctx.fill();

  // Waffle cone
  ctx.fillStyle = '#E5A95C';
  ctx.beginPath();
  ctx.moveTo(92, 112);
  ctx.lineTo(148, 112);
  ctx.lineTo(120, 186);
  ctx.closePath();
  ctx.fill();

  // OMS Monogram
  ctx.fillStyle = '#FAF3EA';
  ctx.font = 'bold 28px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('OMS', 120, 214);

  return canvas.toDataURL('image/png');
}

// Dedicated Circular Logo used as fallback inside generated PDF documents
const PDF_EXCLUSIVE_LOGO_URL = '/assets/aistudio/Circular_One_More_Scoop_Logo_72ecf2f7.png';
const cachedPdfLogoByKey = new Map<string, string>();

async function loadBrandLogoDataUrl(
  customUrl?: string,
  shape: 'circle' | 'rounded' | 'square' = 'circle'
): Promise<string> {
  const resolvedCustom = (customUrl || '').trim();
  const cacheKey = `${resolvedCustom || PDF_EXCLUSIVE_LOGO_URL}::${shape}`;
  const cached = cachedPdfLogoByKey.get(cacheKey);
  if (cached) return cached;

  const candidates = Array.from(
    new Set([resolvedCustom, PDF_EXCLUSIVE_LOGO_URL, STITCH_LOGO_URL].filter(Boolean) as string[])
  );
  for (const url of candidates) {
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const img = new Image();
        if (url.startsWith('http')) {
          img.crossOrigin = 'anonymous';
        }
        const timer = window.setTimeout(() => reject(new Error('timeout')), 3500);
        img.onload = () => {
          window.clearTimeout(timer);
          try {
            const size = 360;
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');
            if (!ctx) return reject(new Error('no-ctx'));

            if (shape === 'circle') {
              const center = size / 2;
              const outerR = size / 2 - 2;

              // Crisp circular white seal backdrop so monochrome circular logo pops on dark & light headers
              ctx.fillStyle = '#FFFFFF';
              ctx.beginPath();
              ctx.arc(center, center, outerR, 0, Math.PI * 2);
              ctx.fill();

              ctx.save();
              ctx.beginPath();
              ctx.arc(center, center, outerR - 4, 0, Math.PI * 2);
              ctx.clip();

              const pad = 10;
              const scale = Math.min((size - pad * 2) / img.width, (size - pad * 2) / img.height);
              const drawW = img.width * scale;
              const drawH = img.height * scale;
              ctx.drawImage(img, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);
              ctx.restore();
            } else {
              // Crisp rounded white seal backdrop for rectangular / square OMS Admin logo
              const r = 38;
              ctx.fillStyle = '#FFFFFF';
              ctx.beginPath();
              ctx.moveTo(r, 4);
              ctx.lineTo(size - r, 4);
              ctx.quadraticCurveTo(size - 4, 4, size - 4, r);
              ctx.lineTo(size - 4, size - r);
              ctx.quadraticCurveTo(size - 4, size - 4, size - r, size - 4);
              ctx.lineTo(r, size - 4);
              ctx.quadraticCurveTo(4, size - 4, 4, size - r);
              ctx.lineTo(4, r);
              ctx.quadraticCurveTo(4, 4, r, 4);
              ctx.closePath();
              ctx.fill();

              const pad = 18;
              const scale = Math.min((size - pad * 2) / img.width, (size - pad * 2) / img.height);
              const drawW = img.width * scale;
              const drawH = img.height * scale;
              ctx.drawImage(img, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);
            }

            resolve(canvas.toDataURL('image/png'));
          } catch (err) {
            reject(err);
          }
        };
        img.onerror = () => {
          window.clearTimeout(timer);
          reject(new Error('img-error'));
        };
        img.src = url;
      });
      if (dataUrl) {
        cachedPdfLogoByKey.set(cacheKey, dataUrl);
        return dataUrl;
      }
    } catch {
      // Try next candidate or fallback
    }
  }
  return drawFallbackLogoDataUrl();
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

function renderCode128BarcodeDataUrl(rawText: string): string {
  const clean = sanitizeAscii(rawText).slice(0, 32) || 'OMS-DOC-001';
  const codes: number[] = [104]; // Start Code B
  let checksum = 104;
  for (let i = 0; i < clean.length; i += 1) {
    const charCode = clean.charCodeAt(i);
    const val = charCode >= 32 && charCode <= 126 ? charCode - 32 : 0;
    codes.push(val);
    checksum += val * (i + 1);
  }
  codes.push(checksum % 103);
  codes.push(106); // Stop pattern

  const modules: number[] = [];
  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code] || CODE128_PATTERNS[0];
    for (let i = 0; i < pattern.length; i += 1) {
      modules.push(Number(pattern[i]));
    }
  }

  const totalUnits = modules.reduce((acc, n) => acc + n, 0);
  const quietUnits = 10;
  const pxPerUnit = 3;
  const width = (totalUnits + quietUnits * 2) * pxPerUnit;
  const barHeight = 84;
  const textAreaHeight = 28;
  const height = barHeight + textAreaHeight + 14;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Pure white quiet zone
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Crisp bars
  let x = quietUnits * pxPerUnit;
  ctx.fillStyle = '#111111';
  modules.forEach((units, idx) => {
    const w = units * pxPerUnit;
    if (idx % 2 === 0) {
      ctx.fillRect(x, 8, w, barHeight);
    }
    x += w;
  });

  // Human-readable code text
  ctx.fillStyle = BRAND.inkHex;
  ctx.font = 'bold 21px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(clean, width / 2, barHeight + 24);

  return canvas.toDataURL('image/png');
}

// ============================================================================
// HiDPI Visual Charts for Professional A4 PDFs
// ============================================================================
interface GroupedBarChartOptions {
  title: string;
  subtitle?: string;
  labels: string[];
  series: { name: string; values: number[]; color: string }[];
  valueFormatter?: (v: number) => string;
  width?: number;
  height?: number;
}

function renderGroupedBarChartDataUrl(opts: GroupedBarChartOptions): string {
  const width = opts.width ?? 1160;
  const height = opts.height ?? 470;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Card background
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, 18);
  ctx.fill();
  ctx.strokeStyle = BRAND.borderHex;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Header band inside chart card
  ctx.fillStyle = BRAND.creamHex;
  ctx.beginPath();
  ctx.roundRect(2, 2, width - 4, 72, [16, 16, 0, 0]);
  ctx.fill();

  ctx.fillStyle = BRAND.chocolateHex;
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(sanitizeAscii(opts.title), 24, 34);

  if (opts.subtitle) {
    ctx.fillStyle = BRAND.mutedHex;
    ctx.font = '16px sans-serif';
    ctx.fillText(sanitizeAscii(opts.subtitle), 24, 58);
  }

  // Legend (top right)
  let legendX = width - 24;
  ctx.font = 'bold 16px sans-serif';
  for (let i = opts.series.length - 1; i >= 0; i -= 1) {
    const s = opts.series[i];
    const label = sanitizeAscii(s.name);
    const textW = ctx.measureText(label).width;
    legendX -= textW;
    ctx.fillStyle = BRAND.inkHex;
    ctx.textAlign = 'left';
    ctx.fillText(label, legendX, 42);
    legendX -= 24;
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.roundRect(legendX, 28, 16, 16, 4);
    ctx.fill();
    legendX -= 24;
  }

  const padLeft = 86;
  const padRight = 32;
  const padTop = 98;
  const padBottom = 86;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const allVals = opts.series.flatMap((s) => s.values);
  const rawMax = Math.max(...allVals, 1);
  const niceStep = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const maxVal = Math.ceil((rawMax * 1.15) / (niceStep / 2)) * (niceStep / 2) || 10;

  // Horizontal grid lines & Y axis
  const gridSteps = 4;
  ctx.font = '15px monospace';
  for (let i = 0; i <= gridSteps; i += 1) {
    const ratio = i / gridSteps;
    const y = padTop + plotH - ratio * plotH;
    const tickVal = maxVal * ratio;

    ctx.strokeStyle = i === 0 ? '#B79F89' : '#EEE4D9';
    ctx.lineWidth = i === 0 ? 2 : 1.5;
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(width - padRight, y);
    ctx.stroke();

    ctx.fillStyle = BRAND.mutedHex;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const labelStr = opts.valueFormatter
      ? sanitizeAscii(opts.valueFormatter(tickVal))
      : formatNum(tickVal);
    ctx.fillText(labelStr, padLeft - 12, y);
  }

  const count = Math.max(1, opts.labels.length);
  const groupW = plotW / count;
  const seriesCount = Math.max(1, opts.series.length);
  const groupInnerW = Math.min(groupW * 0.72, seriesCount * 46 + (seriesCount - 1) * 8);
  const barGap = seriesCount > 1 ? 6 : 0;
  const barW = Math.max(14, (groupInnerW - barGap * (seriesCount - 1)) / seriesCount);

  opts.labels.forEach((rawLbl, idx) => {
    const groupCenterX = padLeft + idx * groupW + groupW / 2;
    const startX = groupCenterX - (seriesCount * barW + (seriesCount - 1) * barGap) / 2;

    opts.series.forEach((s, sIdx) => {
      const val = Math.max(0, s.values[idx] ?? 0);
      const barH = Math.max(2, (val / maxVal) * plotH);
      const bx = startX + sIdx * (barW + barGap);
      const by = padTop + plotH - barH;

      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.roundRect(bx, by, barW, barH, [6, 6, 0, 0]);
      ctx.fill();

      // Value label above bar
      if (val > 0) {
        ctx.fillStyle = BRAND.inkHex;
        ctx.font = 'bold 14px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        const valText = opts.valueFormatter
          ? sanitizeAscii(opts.valueFormatter(val))
          : formatNum(val);
        ctx.fillText(valText, bx + barW / 2, by - 5);
      }
    });

    // X-axis label (wrap into 2 short lines if needed)
    const cleanLabel = sanitizeAscii(rawLbl);
    const words = cleanLabel.split(' ');
    ctx.fillStyle = BRAND.inkHex;
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    if (cleanLabel.length > 13 && words.length > 1) {
      const mid = Math.ceil(words.length / 2);
      const line1 = words.slice(0, mid).join(' ').slice(0, 14);
      const line2 = words.slice(mid).join(' ').slice(0, 14);
      ctx.fillText(line1, groupCenterX, padTop + plotH + 12);
      ctx.fillText(line2, groupCenterX, padTop + plotH + 31);
    } else {
      ctx.fillText(cleanLabel.slice(0, 15), groupCenterX, padTop + plotH + 16);
    }
  });

  return canvas.toDataURL('image/png');
}

interface HorizontalBarItem {
  label: string;
  value: number;
  displayValue: string;
  color: string;
}

function renderHorizontalBarChartDataUrl(opts: {
  title: string;
  subtitle?: string;
  items: HorizontalBarItem[];
  width?: number;
  height?: number;
}): string {
  const items = opts.items.slice(0, 6);
  const width = opts.width ?? 1160;
  const height = opts.height ?? Math.max(300, 108 + items.length * 54);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, 18);
  ctx.fill();
  ctx.strokeStyle = BRAND.borderHex;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = BRAND.creamHex;
  ctx.beginPath();
  ctx.roundRect(2, 2, width - 4, 68, [16, 16, 0, 0]);
  ctx.fill();

  ctx.fillStyle = BRAND.chocolateHex;
  ctx.font = 'bold 23px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(sanitizeAscii(opts.title), 24, 33);

  if (opts.subtitle) {
    ctx.fillStyle = BRAND.mutedHex;
    ctx.font = '15px sans-serif';
    ctx.fillText(sanitizeAscii(opts.subtitle), 24, 55);
  }

  const maxVal = Math.max(...items.map((i) => i.value), 1);
  const labelW = 290;
  const rightValW = 190;
  const trackX = labelW + 18;
  const trackW = width - trackX - rightValW - 24;

  items.forEach((item, idx) => {
    const y = 94 + idx * 52;
    const pct = Math.max(0.03, item.value / maxVal);

    // Label
    ctx.fillStyle = BRAND.inkHex;
    ctx.font = 'bold 17px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(sanitizeAscii(item.label).slice(0, 26), 24, y + 14);

    // Track
    ctx.fillStyle = '#F3ECE4';
    ctx.beginPath();
    ctx.roundRect(trackX, y + 2, trackW, 24, 12);
    ctx.fill();

    // Fill
    ctx.fillStyle = item.color;
    ctx.beginPath();
    ctx.roundRect(trackX, y + 2, Math.max(18, trackW * pct), 24, 12);
    ctx.fill();

    // Value text on right
    ctx.fillStyle = BRAND.chocolateHex;
    ctx.font = 'bold 17px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(sanitizeAscii(item.displayValue), width - 24, y + 14);
  });

  return canvas.toDataURL('image/png');
}

// ============================================================================
// Shared A4 Branded Header, KPI Row, Section Header & Multi-Page Footer
// ============================================================================
function drawA4BrandedHeader(params: {
  doc: jsPDF;
  logoDataUrl: string;
  barcodeDataUrl: string;
  settings: StoreSettings;
  outlet?: Outlet;
  reportTitle: string;
  reportSubtitle: string;
  refCode: string;
  preparedBy?: string;
  scopeLabel?: string;
}): number {
  const { doc, logoDataUrl, barcodeDataUrl, settings, outlet, reportTitle, reportSubtitle, refCode, preparedBy, scopeLabel } = params;
  const pageW = doc.internal.pageSize.getWidth();
  const meta = extractCompanyMeta(settings, outlet);
  const { displayDate, displayTime } = getDateStamp();

  // Top dual brand accent strip
  doc.setFillColor(...BRAND.chocolate);
  doc.rect(0, 0, pageW, 5, 'F');
  doc.setFillColor(...BRAND.berry);
  doc.rect(0, 5, pageW, 1.4, 'F');

  // Soft cream header card
  doc.setFillColor(...BRAND.cream);
  doc.rect(0, 6.4, pageW, 38, 'F');
  doc.setDrawColor(...BRAND.border);
  doc.setLineWidth(0.35);
  doc.line(0, 44.4, pageW, 44.4);

  // Logo (left)
  if (logoDataUrl) {
    doc.addImage(logoDataUrl, 'PNG', 12, 10.5, 22, 22);
  }

  // Company Identity (center-left)
  doc.setTextColor(...BRAND.chocolate);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(meta.companyName.toUpperCase(), 37.5, 16.5);

  doc.setTextColor(...BRAND.berry);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.text(meta.tagline, 37.5, 21.2);

  doc.setTextColor(...BRAND.muted);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.text(meta.address.slice(0, 68), 37.5, 26);
  doc.text(`Ph: ${meta.phone}  |  GSTIN: ${meta.gstin}  |  FSSAI: ${meta.fssai}`, 37.5, 30.2);

  // Report Document Title Strip inside bottom of header
  doc.setFillColor(...BRAND.chocolate);
  doc.roundedRect(12, 35.5, 118, 6.8, 1.5, 1.5, 'F');
  doc.setTextColor(...BRAND.white);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.6);
  doc.text(sanitizeAscii(reportTitle).toUpperCase(), 15.5, 40);

  // Scannable Barcode Box (right)
  doc.setFillColor(...BRAND.white);
  doc.setDrawColor(...BRAND.border);
  doc.setLineWidth(0.35);
  doc.roundedRect(pageW - 68, 9.5, 56, 25, 2, 2, 'FD');
  if (barcodeDataUrl) {
    doc.addImage(barcodeDataUrl, 'PNG', pageW - 66, 11, 52, 18.5);
  }
  doc.setTextColor(...BRAND.muted);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.6);
  doc.text(`Date: ${displayDate} ${displayTime}`, pageW - 40, 32.8, { align: 'center' });

  // Subtitle + Metadata Strip below header
  doc.setTextColor(...BRAND.muted);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.text(sanitizeAscii(reportSubtitle), 12, 49.2);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...BRAND.ink);
  const metaRight = `Scope: ${sanitizeAscii(scopeLabel || outlet?.name || 'All Outlets')}  |  By: ${sanitizeAscii(preparedBy || 'Store Admin')}  |  Ref: ${refCode}`;
  doc.text(metaRight, pageW - 12, 49.2, { align: 'right' });

  doc.setDrawColor(...BRAND.border);
  doc.setLineWidth(0.25);
  doc.line(12, 51.4, pageW - 12, 51.4);

  return 55;
}

function drawA4KpiRow(
  doc: jsPDF,
  y: number,
  cards: { label: string; value: string; sub?: string; accent?: [number, number, number] }[]
): number {
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 12;
  const gap = 4;
  const cardW = (pageW - margin * 2 - gap * (cards.length - 1)) / cards.length;
  const cardH = 20;

  cards.forEach((c, idx) => {
    const x = margin + idx * (cardW + gap);
    doc.setFillColor(...BRAND.white);
    doc.setDrawColor(...BRAND.border);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, cardW, cardH, 2.2, 2.2, 'FD');

    // Left accent bar
    doc.setFillColor(...(c.accent ?? BRAND.chocolate));
    doc.roundedRect(x, y, 2, cardH, 1, 1, 'F');

    doc.setTextColor(...BRAND.muted);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.text(sanitizeAscii(c.label).toUpperCase(), x + 4.5, y + 5.5);

    doc.setTextColor(...(c.accent ?? BRAND.ink));
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(sanitizeAscii(c.value), x + 4.5, y + 12.2);

    if (c.sub) {
      doc.setTextColor(...BRAND.muted);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.text(sanitizeAscii(c.sub).slice(0, 32), x + 4.5, y + 17.2);
    }
  });

  return y + cardH + 5;
}

function drawSectionBanner(doc: jsPDF, y: number, title: string, rightHint?: string): number {
  const pageW = doc.internal.pageSize.getWidth();
  doc.setFillColor(...BRAND.creamDark);
  doc.roundedRect(12, y, pageW - 24, 7.2, 1.5, 1.5, 'F');
  doc.setFillColor(...BRAND.berry);
  doc.rect(12, y, 2.2, 7.2, 'F');

  doc.setTextColor(...BRAND.chocolate);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.text(sanitizeAscii(title), 16.5, y + 4.9);

  if (rightHint) {
    doc.setTextColor(...BRAND.muted);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.text(sanitizeAscii(rightHint), pageW - 14.5, y + 4.9, { align: 'right' });
  }
  return y + 9.5;
}

function addDocumentFooters(doc: jsPDF, refCode: string, companyName: string) {
  const totalPages = doc.getNumberOfPages();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const { displayDate, displayTime } = getDateStamp();

  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(...BRAND.border);
    doc.setLineWidth(0.3);
    doc.line(12, pageH - 12, pageW - 12, pageH - 12);

    doc.setTextColor(...BRAND.muted);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.text(
      `${sanitizeAscii(companyName)}  |  Official Operations Document  |  Ref: ${refCode}`,
      12,
      pageH - 7.5
    );
    doc.text(
      `Generated ${displayDate} ${displayTime}  |  Page ${p} of ${totalPages}`,
      pageW - 12,
      pageH - 7.5,
      { align: 'right' }
    );
  }
}

// ============================================================================
// 1. COMPACT BRANDED PURCHASE SHORTLIST RECEIPT PDF (A5 Receipt Format)
// ============================================================================
export async function downloadPurchaseShortlistReceiptPdf(params: {
  ingredients: Ingredient[];
  settings: StoreSettings;
  outlet?: Outlet;
  preparedBy?: string;
}): Promise<{ filename: string; refCode: string; itemCount: number }> {
  const { ingredients, settings, outlet, preparedBy } = params;
  const refCode = generateDocRef('PO');
  const [logoDataUrl, barcodeDataUrl] = await Promise.all([
    (() => {
      const pdfLogo = resolveSlotLogoInfo(settings.theme, 'pdfReports');
      return loadBrandLogoDataUrl(pdfLogo.src, pdfLogo.shape);
    })(),
    Promise.resolve(renderCode128BarcodeDataUrl(refCode)),
  ]);

  const meta = extractCompanyMeta(settings, outlet);
  const { displayDate, displayTime } = getDateStamp();

  // Compact A5 Portrait (148mm x 210mm) — clean, pocketable & prints crisp on A5/A4
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a5',
  }) as JsPdfWithAutoTable;

  const pageW = doc.internal.pageSize.getWidth();
  const margin = 9;

  // Top Chocolate Banner
  doc.setFillColor(...BRAND.chocolate);
  doc.rect(0, 0, pageW, 27, 'F');
  doc.setFillColor(...BRAND.berry);
  doc.rect(0, 27, pageW, 1.5, 'F');

  // Logo inside receipt header
  if (logoDataUrl) {
    doc.addImage(logoDataUrl, 'PNG', margin, 4.5, 18, 18);
  }

  doc.setTextColor(...BRAND.white);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text(meta.companyName.toUpperCase(), margin + 21, 11.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(245, 228, 209);
  doc.text(meta.address.slice(0, 56), margin + 21, 15.8);
  doc.text(`Ph: ${meta.phone}  |  GSTIN: ${meta.gstin}`, margin + 21, 19.6);
  doc.text(`FSSAI Lic: ${meta.fssai}`, margin + 21, 23.2);

  // Receipt Meta Band + Scannable Barcode
  doc.setFillColor(...BRAND.cream);
  doc.roundedRect(margin, 31, pageW - margin * 2, 22, 2, 2, 'F');
  doc.setDrawColor(...BRAND.border);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, 31, pageW - margin * 2, 22, 2, 2, 'S');

  doc.setTextColor(...BRAND.berry);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.text('PURCHASE SHORTLIST RECEIPT', margin + 3.5, 36.8);

  doc.setTextColor(...BRAND.ink);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.text(`Date: ${displayDate} at ${displayTime}`, margin + 3.5, 41.8);
  doc.text(`Outlet: ${sanitizeAscii(outlet?.name || 'Renukoot Flagship')}`, margin + 3.5, 45.8);
  doc.text(`Prepared By: ${sanitizeAscii(preparedBy || 'Store Admin')}`, margin + 3.5, 49.8);

  // Right Barcode inside receipt meta card
  doc.setFillColor(...BRAND.white);
  doc.roundedRect(pageW - margin - 47, 33, 44.5, 18, 1.5, 1.5, 'FD');
  if (barcodeDataUrl) {
    doc.addImage(barcodeDataUrl, 'PNG', pageW - margin - 46, 34, 42.5, 16);
  }

  // Compute shortlist rows & totals
  let grandTotal = 0;
  let totalReqUnits = 0;
  const rows = ingredients.map((ing, idx) => {
    const daysLeft = getDaysUntilExpiry(ing.expiryDate);
    const isExpired = daysLeft < 0;
    const isExpiring = daysLeft >= 0 && daysLeft <= 14;
    const preferred = getPreferredQuote(ing);
    const rate = ing.unitPriceInr ?? preferred.pricePerUnit ?? 0;
    const rating = ing.sellerRating ?? preferred.rating ?? 4.5;

    // Required Order Qty: restore to 2x reorderLevel (min 1x reorderLevel if expired/expiring)
    const targetQty = Math.max(ing.reorderLevel * 2, ing.reorderLevel + 2);
    const reqQty = isExpired
      ? Math.max(ing.reorderLevel, targetQty)
      : Math.max(1, Number((targetQty - ing.stockQty).toFixed(1)));
    const estCost = Math.round(reqQty * rate);
    grandTotal += estCost;
    totalReqUnits += reqQty;

    const statusTag = isExpired
      ? 'EXPIRED'
      : isExpiring
        ? `Exp ${daysLeft}d`
        : `Low (${formatNum(ing.stockQty)}/${formatNum(ing.reorderLevel)})`;

    const materialCell = `${sanitizeAscii(ing.name)}${
      ing.brandName ? `\nBrand: ${sanitizeAscii(ing.brandName)}` : ''
    }`;
    const sellerCell = `${sanitizeAscii(ing.supplier)} (${rating.toFixed(1)}*)${
      preferred.sellerPhone ? `\n${sanitizeAscii(preferred.sellerPhone)}` : ''
    }`;

    return [
      String(idx + 1),
      materialCell,
      statusTag,
      `${formatNum(reqQty)} ${sanitizeAscii(ing.unit)}`,
      sellerCell,
      rate > 0 ? formatInr(rate) : '-',
      estCost > 0 ? formatInr(estCost) : '-',
    ];
  });

  // Mini Summary Strip
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...BRAND.chocolate);
  doc.text(`Shortlisted Items: ${ingredients.length}`, margin, 58.2);
  doc.text(`Est. Purchase Budget: ${formatInr(grandTotal)}`, pageW - margin, 58.2, {
    align: 'right',
  });

  // Compact Itemized Table
  autoTable(doc, {
    startY: 60.5,
    margin: { left: margin, right: margin },
    head: [['#', 'Material & Brand', 'Status', 'Order Qty', 'Preferred Seller', 'Rate', 'Est. Total']],
    body: rows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 6.9,
      cellPadding: 2,
      textColor: BRAND.ink,
      lineColor: BRAND.border,
      lineWidth: 0.2,
      valign: 'middle',
    },
    headStyles: {
      fillColor: BRAND.chocolate,
      textColor: BRAND.white,
      fontStyle: 'bold',
      fontSize: 7,
    },
    alternateRowStyles: {
      fillColor: [253, 249, 244],
    },
    columnStyles: {
      0: { cellWidth: 6, halign: 'center' },
      1: { cellWidth: 33 },
      2: { cellWidth: 19, halign: 'center' },
      3: { cellWidth: 15, halign: 'right', fontStyle: 'bold' },
      4: { cellWidth: 27 },
      5: { cellWidth: 14, halign: 'right' },
      6: { cellWidth: 16, halign: 'right', fontStyle: 'bold' },
    },
  });

  let y = (doc.lastAutoTable?.finalY ?? 120) + 5;
  const pageH = doc.internal.pageSize.getHeight();
  if (y > pageH - 46) {
    doc.addPage();
    y = 16;
  }

  // Grand Total Highlight Box
  doc.setFillColor(...BRAND.chocolate);
  doc.roundedRect(margin, y, pageW - margin * 2, 13.5, 2, 2, 'F');
  doc.setTextColor(245, 228, 209);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.text(
    `GRAND ESTIMATED PURCHASE TOTAL (${ingredients.length} ITEMS | ${formatNum(totalReqUnits)} UNITS)`,
    margin + 4,
    y + 5.5
  );
  doc.setTextColor(...BRAND.white);
  doc.setFontSize(12);
  doc.text(formatInr(grandTotal), pageW - margin - 4, y + 9.2, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(245, 228, 209);
  doc.text('Verify brand seal, batch expiry date & GST invoice before delivery intake.', margin + 4, y + 10.6);

  // Authorized Sign-off Box
  y += 18;
  doc.setDrawColor(...BRAND.border);
  doc.setLineWidth(0.3);
  doc.line(margin, y + 11, margin + 46, y + 11);
  doc.line(pageW - margin - 46, y + 11, pageW - margin, y + 11);

  doc.setTextColor(...BRAND.muted);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.text('Prepared / Buyer Signature', margin, y + 15);
  doc.text('Store Owner Approval', pageW - margin, y + 15, { align: 'right' });

  addDocumentFooters(doc, refCode, meta.companyName);

  const filename = buildSearchableFilename(
    'Purchase_Shortlist_Receipt',
    `${ingredients.length}Items`,
    refCode
  );
  doc.save(filename);
  return { filename, refCode, itemCount: ingredients.length };
}

// ============================================================================
// 2. FULL A4 INVENTORY STOCK USAGE & REQUIREMENT REPORT PDF (WITH GRAPHS)
// ============================================================================
export async function downloadInventoryA4ReportPdf(params: {
  ingredients: Ingredient[];
  settings: StoreSettings;
  outlet?: Outlet;
  preparedBy?: string;
}): Promise<{ filename: string; refCode: string }> {
  const { ingredients, settings, outlet, preparedBy } = params;
  const refCode = generateDocRef('INV');
  const [logoDataUrl, barcodeDataUrl] = await Promise.all([
    (() => {
      const pdfLogo = resolveSlotLogoInfo(settings.theme, 'pdfReports');
      return loadBrandLogoDataUrl(pdfLogo.src, pdfLogo.shape);
    })(),
    Promise.resolve(renderCode128BarcodeDataUrl(refCode)),
  ]);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  }) as JsPdfWithAutoTable;

  const meta = extractCompanyMeta(settings, outlet);
  const pageW = doc.internal.pageSize.getWidth();

  let y = drawA4BrandedHeader({
    doc,
    logoDataUrl,
    barcodeDataUrl,
    settings,
    outlet,
    reportTitle: 'Raw Material Stock Usage & Purchase Requirement Report',
    reportSubtitle: 'A4 Audit Sheet - Current Stock vs Consumed / Required Stock, Expiry FIFO & Verified Seller Rates',
    refCode,
    preparedBy,
    scopeLabel: outlet?.name || 'Central Kitchen & Parlor',
  });

  // Compute inventory intelligence metrics
  const computed = ingredients.map((ing) => {
    const daysLeft = getDaysUntilExpiry(ing.expiryDate);
    const isExpired = daysLeft < 0;
    const isExpiring = daysLeft >= 0 && daysLeft <= 14;
    const isLow = ing.stockQty < ing.reorderLevel;
    const preferred = getPreferredQuote(ing);
    const rate = ing.unitPriceInr ?? preferred.pricePerUnit ?? 0;
    const rating = ing.sellerRating ?? preferred.rating ?? 4.5;
    const targetPar = Math.max(ing.reorderLevel * 2, ing.stockQty);
    const usedOrDeficit = Math.max(0, Number((targetPar - ing.stockQty).toFixed(1)));
    const reqOrderQty =
      isExpired
        ? Math.max(ing.reorderLevel, targetPar)
        : isLow || isExpiring
          ? Math.max(1, usedOrDeficit)
          : usedOrDeficit;
    const currentValue = Math.round(ing.stockQty * rate);
    const restockCost = Math.round((isLow || isExpired || isExpiring ? reqOrderQty : 0) * rate);

    return {
      ing,
      daysLeft,
      isExpired,
      isExpiring,
      isLow,
      preferred,
      rate,
      rating,
      targetPar,
      usedOrDeficit,
      reqOrderQty,
      currentValue,
      restockCost,
    };
  });

  const totalCurrentValue = computed.reduce((s, x) => s + x.currentValue, 0);
  const totalRestockCost = computed.reduce((s, x) => s + x.restockCost, 0);
  const urgentCount = computed.filter((x) => x.isLow || x.isExpired || x.isExpiring).length;
  const totalUsedGap = computed.reduce((s, x) => s + x.usedOrDeficit, 0);

  y = drawA4KpiRow(doc, y, [
    {
      label: 'Tracked Materials',
      value: `${ingredients.length} SKUs`,
      sub: `${urgentCount} require action now`,
      accent: BRAND.chocolate,
    },
    {
      label: 'Current Stock Value',
      value: formatInr(totalCurrentValue),
      sub: 'On-hand verified valuation',
      accent: BRAND.success,
    },
    {
      label: 'Used / Consumption Gap',
      value: `${formatNum(totalUsedGap)} Units`,
      sub: 'Used vs target par stock',
      accent: BRAND.warning,
    },
    {
      label: 'Urgent Restock Budget',
      value: formatInr(totalRestockCost),
      sub: 'Preferred seller rates',
      accent: BRAND.berry,
    },
  ]);

  // Visual Graph 1: Current Stock vs Used/Required Qty (Top 8 Priority Items)
  const graphItems = [...computed]
    .sort((a, b) => {
      const aUrg = (a.isExpired ? 3 : a.isLow ? 2 : a.isExpiring ? 1 : 0);
      const bUrg = (b.isExpired ? 3 : b.isLow ? 2 : b.isExpiring ? 1 : 0);
      return bUrg - aUrg || b.usedOrDeficit - a.usedOrDeficit;
    })
    .slice(0, 8);

  const stockGraphDataUrl = renderGroupedBarChartDataUrl({
    title: 'Stock Level vs Consumed / Required Quantity (Top Priority Items)',
    subtitle: 'Compares on-hand stock against consumed gap needed to restore full target par level',
    labels: graphItems.map((x) => x.ing.name.split('(')[0].trim()),
    series: [
      {
        name: 'Current Stock',
        values: graphItems.map((x) => x.ing.stockQty),
        color: BRAND.chocolateHex,
      },
      {
        name: 'Used / Required Qty',
        values: graphItems.map((x) => x.usedOrDeficit),
        color: BRAND.berryHex,
      },
    ],
    height: 440,
  });

  doc.addImage(stockGraphDataUrl, 'PNG', 12, y, pageW - 24, 68);
  y += 72;

  // Visual Graph 2: Category Valuation Share
  const catMap = new Map<string, number>();
  computed.forEach((x) => {
    catMap.set(x.ing.category, (catMap.get(x.ing.category) ?? 0) + x.currentValue);
  });
  const catPalette = [
    BRAND.chocolateHex,
    BRAND.berryHex,
    BRAND.warningHex,
    BRAND.successHex,
    '#7C3AED',
    '#0E7490',
  ];
  const catItems: HorizontalBarItem[] = Array.from(catMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([cat, val], idx) => ({
      label: cat,
      value: val,
      displayValue: formatInr(val),
      color: catPalette[idx % catPalette.length],
    }));

  const catGraphDataUrl = renderHorizontalBarChartDataUrl({
    title: 'Inventory Valuation by Category',
    subtitle: 'Current capital held across raw material categories',
    items: catItems,
    height: 360,
  });

  doc.addImage(catGraphDataUrl, 'PNG', 12, y, pageW - 24, 52);
  y += 56;

  // Detailed Stock Usage & Requirement Table
  y = drawSectionBanner(
    doc,
    y,
    'Complete Raw Material Stock Usage, Expiry & Requirement Ledger',
    `Total ${ingredients.length} tracked batches`
  );

  autoTable(doc, {
    startY: y,
    margin: { left: 12, right: 12, bottom: 18 },
    head: [[
      '#',
      'Material & Brand',
      'On Hand',
      'Min / Par',
      'Used / Req',
      'Expiry & Status',
      'Preferred Seller',
      'Rate',
      'Req Cost',
    ]],
    body: computed.map((x, idx) => {
      const statusText = x.isExpired
        ? `EXPIRED\n${x.ing.expiryDate}`
        : x.isExpiring
          ? `Exp ${x.daysLeft}d\n${x.ing.expiryDate}`
          : x.isLow
            ? `LOW STOCK\n${x.ing.expiryDate}`
            : `Healthy\n${x.ing.expiryDate}`;
      return [
        String(idx + 1),
        `${sanitizeAscii(x.ing.name)}${x.ing.brandName ? `\n[${sanitizeAscii(x.ing.brandName)}]` : ''}`,
        `${formatNum(x.ing.stockQty)} ${sanitizeAscii(x.ing.unit)}`,
        `${formatNum(x.ing.reorderLevel)} / ${formatNum(x.targetPar)}`,
        `${formatNum(x.usedOrDeficit)} ${sanitizeAscii(x.ing.unit)}`,
        statusText,
        `${sanitizeAscii(x.ing.supplier)}\n${x.rating.toFixed(1)}*`,
        x.rate > 0 ? formatInr(x.rate) : '-',
        x.restockCost > 0 ? formatInr(x.restockCost) : 'OK',
      ];
    }),
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.2,
      cellPadding: 2.1,
      textColor: BRAND.ink,
      lineColor: BRAND.border,
      lineWidth: 0.2,
      valign: 'middle',
    },
    headStyles: {
      fillColor: BRAND.chocolate,
      textColor: BRAND.white,
      fontStyle: 'bold',
      fontSize: 7.3,
    },
    alternateRowStyles: {
      fillColor: [253, 249, 244],
    },
    columnStyles: {
      0: { cellWidth: 7, halign: 'center' },
      1: { cellWidth: 42 },
      2: { cellWidth: 17, halign: 'right' },
      3: { cellWidth: 17, halign: 'center' },
      4: { cellWidth: 18, halign: 'right', fontStyle: 'bold' },
      5: { cellWidth: 23, halign: 'center' },
      6: { cellWidth: 30 },
      7: { cellWidth: 16, halign: 'right' },
      8: { cellWidth: 16, halign: 'right', fontStyle: 'bold' },
    },
  });

  // Final Sign-Off Bar
  let endY = (doc.lastAutoTable?.finalY ?? 220) + 8;
  if (endY > 268) {
    doc.addPage();
    endY = 20;
  }
  doc.setFillColor(...BRAND.cream);
  doc.setDrawColor(...BRAND.border);
  doc.roundedRect(12, endY, pageW - 24, 16, 2, 2, 'FD');
  doc.setTextColor(...BRAND.chocolate);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.text('Inventory Audit & Procurement Sign-Off', 16, endY + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...BRAND.muted);
  doc.text('Kitchen Lead Signature: ________________________', 16, endY + 12.5);
  doc.text('Store Owner Approval: ________________________', pageW - 16, endY + 12.5, {
    align: 'right',
  });

  addDocumentFooters(doc, refCode, meta.companyName);

  const filename = buildSearchableFilename(
    'Stock_Usage_Requirement_A4',
    outlet?.name || 'Central_Kitchen',
    refCode
  );
  doc.save(filename);
  return { filename, refCode };
}

// ============================================================================
// 3. EXECUTIVE OVERVIEW A4 REPORT PDF (OverviewScreen)
// ============================================================================
export async function downloadExecutiveA4ReportPdf(params: {
  outlets: Outlet[];
  orders: Order[];
  ingredients: Ingredient[];
  settings: StoreSettings;
  selectedOutletId: string;
  weeklyRevenue: { day: string; revenue: number; orders: number }[];
  totalSales: number;
  totalOrders: number;
  aov: number;
  appOrders: number;
  webOrders: number;
  posOrders: number;
  preparedBy?: string;
}): Promise<{ filename: string; refCode: string }> {
  const {
    outlets,
    orders,
    ingredients,
    settings,
    selectedOutletId,
    weeklyRevenue,
    totalSales,
    totalOrders,
    aov,
    appOrders,
    webOrders,
    posOrders,
    preparedBy,
  } = params;

  const refCode = generateDocRef('OVR');
  const [logoDataUrl, barcodeDataUrl] = await Promise.all([
    (() => {
      const pdfLogo = resolveSlotLogoInfo(settings.theme, 'pdfReports');
      return loadBrandLogoDataUrl(pdfLogo.src, pdfLogo.shape);
    })(),
    Promise.resolve(renderCode128BarcodeDataUrl(refCode)),
  ]);

  const activeOutlet =
    selectedOutletId === 'all' ? outlets[0] : outlets.find((o) => o.id === selectedOutletId) ?? outlets[0];
  const scopeLabel = selectedOutletId === 'all' ? `All Outlets (${outlets.length})` : activeOutlet?.name || 'Outlet';

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }) as JsPdfWithAutoTable;
  const pageW = doc.internal.pageSize.getWidth();
  const meta = extractCompanyMeta(settings, activeOutlet);

  let y = drawA4BrandedHeader({
    doc,
    logoDataUrl,
    barcodeDataUrl,
    settings,
    outlet: activeOutlet,
    reportTitle: 'Executive Business Overview & Performance Summary',
    reportSubtitle: 'A4 Management Snapshot - Revenue Trend, Order Channels, Stock Alerts & Live Activity',
    refCode,
    preparedBy,
    scopeLabel,
  });

  const lowStockCount = ingredients.filter((i) => i.stockQty < i.reorderLevel).length;

  y = drawA4KpiRow(doc, y, [
    { label: 'Total Sales', value: formatInr(totalSales), sub: 'Active period revenue', accent: BRAND.chocolate },
    { label: 'Total Orders', value: String(totalOrders), sub: `App ${appOrders} | Web ${webOrders} | POS ${posOrders}`, accent: BRAND.berry },
    { label: 'Avg Order Value', value: formatInr(aov), sub: 'Blended ticket size', accent: BRAND.success },
    { label: 'Low Stock Alerts', value: `${lowStockCount} Items`, sub: `Out of ${ingredients.length} tracked`, accent: lowStockCount > 0 ? BRAND.warning : BRAND.success },
  ]);

  // Weekly Revenue Bar Graph
  const weeklyChartUrl = renderGroupedBarChartDataUrl({
    title: '7-Day Revenue Trajectory',
    subtitle: 'Daily gross revenue performance across selected outlets',
    labels: weeklyRevenue.map((w) => w.day),
    series: [{ name: 'Revenue (Rs.)', values: weeklyRevenue.map((w) => w.revenue), color: BRAND.chocolateHex }],
    valueFormatter: (v) => `${Math.round(v / 1000)}k`,
    height: 420,
  });
  doc.addImage(weeklyChartUrl, 'PNG', 12, y, pageW - 24, 65);
  y += 69;

  // Channel Split Horizontal Graph
  const channelTotal = Math.max(1, appOrders + webOrders + posOrders);
  const channelChartUrl = renderHorizontalBarChartDataUrl({
    title: 'Order Volume by Channel',
    subtitle: 'Distribution across Android App, Customer Website & Walk-in POS',
    items: [
      {
        label: 'Android App Orders',
        value: appOrders,
        displayValue: `${appOrders} (${Math.round((appOrders / channelTotal) * 100)}%)`,
        color: BRAND.chocolateHex,
      },
      {
        label: 'Walk-in POS Counter',
        value: posOrders,
        displayValue: `${posOrders} (${Math.round((posOrders / channelTotal) * 100)}%)`,
        color: BRAND.berryHex,
      },
      {
        label: 'Website Storefront',
        value: webOrders,
        displayValue: `${webOrders} (${Math.round((webOrders / channelTotal) * 100)}%)`,
        color: BRAND.warningHex,
      },
    ],
    height: 270,
  });
  doc.addImage(channelChartUrl, 'PNG', 12, y, pageW - 24, 42);
  y += 46;

  // Recent Orders Table
  y = drawSectionBanner(doc, y, 'Recent Orders & Kitchen Fulfillment Log', `Showing latest ${Math.min(orders.length, 10)} orders`);
  autoTable(doc, {
    startY: y,
    margin: { left: 12, right: 12, bottom: 18 },
    head: [['Order ID', 'Customer', 'Channel', 'Items Summary', 'Payment', 'Status', 'Total']],
    body: orders.slice(0, 10).map((o) => [
      sanitizeAscii(o.id),
      sanitizeAscii(o.customerName),
      sanitizeAscii(o.channel),
      sanitizeAscii(o.itemsSummary).slice(0, 48),
      sanitizeAscii(o.paymentMethod),
      sanitizeAscii(o.status),
      formatInr(o.total),
    ]),
    theme: 'grid',
    styles: { fontSize: 7.4, cellPadding: 2.2, textColor: BRAND.ink, lineColor: BRAND.border, lineWidth: 0.2 },
    headStyles: { fillColor: BRAND.chocolate, textColor: BRAND.white, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [253, 249, 244] },
    columnStyles: { 6: { halign: 'right', fontStyle: 'bold' } },
  });

  addDocumentFooters(doc, refCode, meta.companyName);
  const filename = buildSearchableFilename('Executive_Overview_A4', scopeLabel, refCode);
  doc.save(filename);
  return { filename, refCode };
}

// ============================================================================
// 4. SALES, CHANNEL & GST ANALYTICS A4 REPORT PDF (ReportsAnalyticsScreen)
// ============================================================================
export async function downloadAnalyticsA4ReportPdf(params: {
  outlets: Outlet[];
  orders: Order[];
  settings: StoreSettings;
  peakHours: { label: string; orders: number }[];
  channelTotals: { app: number; web: number; pos: number; total: number; appPct: number; webPct: number; posPct: number };
  totalRevenue: number;
  estimatedGst: number;
  preparedBy?: string;
}): Promise<{ filename: string; refCode: string }> {
  const { outlets, orders, settings, peakHours, channelTotals, totalRevenue, estimatedGst, preparedBy } = params;
  const refCode = generateDocRef('SLS');
  const [logoDataUrl, barcodeDataUrl] = await Promise.all([
    (() => {
      const pdfLogo = resolveSlotLogoInfo(settings.theme, 'pdfReports');
      return loadBrandLogoDataUrl(pdfLogo.src, pdfLogo.shape);
    })(),
    Promise.resolve(renderCode128BarcodeDataUrl(refCode)),
  ]);

  const primaryOutlet = outlets[0];
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }) as JsPdfWithAutoTable;
  const pageW = doc.internal.pageSize.getWidth();
  const meta = extractCompanyMeta(settings, primaryOutlet);

  let y = drawA4BrandedHeader({
    doc,
    logoDataUrl,
    barcodeDataUrl,
    settings,
    outlet: primaryOutlet,
    reportTitle: 'Sales, Peak Hours & GST Analytics Report',
    reportSubtitle: 'A4 Financial & Channel Audit - Revenue, Estimated GST Liability & Outlet Target Tracking',
    refCode,
    preparedBy,
    scopeLabel: outlets.length === 1 ? primaryOutlet.name : `${outlets.length} Active Outlets`,
  });

  y = drawA4KpiRow(doc, y, [
    { label: 'Gross Sales Revenue', value: formatInr(totalRevenue), sub: 'Across selected outlets', accent: BRAND.chocolate },
    { label: `Est. GST (${settings.gstRatePercent}%)`, value: formatInr(estimatedGst), sub: `GSTIN ${meta.gstin}`, accent: BRAND.berry },
    { label: 'Net Revenue (Ex-GST)', value: formatInr(totalRevenue - estimatedGst), sub: 'Post-tax operating intake', accent: BRAND.success },
    { label: 'Total Orders Analyzed', value: String(channelTotals.total), sub: `App ${channelTotals.appPct}% | POS ${channelTotals.posPct}%`, accent: BRAND.warning },
  ]);

  // Peak Hours Demand Graph
  const peakChartUrl = renderGroupedBarChartDataUrl({
    title: 'Peak-Hour Customer Order Demand',
    subtitle: 'Hourly rush curve for kitchen staffing & cold-chain batch planning',
    labels: peakHours.map((p) => p.label),
    series: [{ name: 'Orders / Slot', values: peakHours.map((p) => p.orders), color: BRAND.berryHex }],
    height: 410,
  });
  doc.addImage(peakChartUrl, 'PNG', 12, y, pageW - 24, 64);
  y += 68;

  // Channel Split Graph
  const splitChartUrl = renderHorizontalBarChartDataUrl({
    title: 'Sales Channel Contribution',
    subtitle: 'Share of orders across digital storefronts and POS counter',
    items: [
      { label: 'Android App', value: channelTotals.app, displayValue: `${channelTotals.app} (${channelTotals.appPct}%)`, color: BRAND.chocolateHex },
      { label: 'Walk-in POS', value: channelTotals.pos, displayValue: `${channelTotals.pos} (${channelTotals.posPct}%)`, color: BRAND.berryHex },
      { label: 'Website Storefront', value: channelTotals.web, displayValue: `${channelTotals.web} (${channelTotals.webPct}%)`, color: BRAND.successHex },
    ],
    height: 265,
  });
  doc.addImage(splitChartUrl, 'PNG', 12, y, pageW - 24, 41);
  y += 45;

  // Outlet Performance Table
  y = drawSectionBanner(doc, y, 'Outlet-Wise Sales, Target Achievement & GST Summary', `${outlets.length} outlets`);
  autoTable(doc, {
    startY: y,
    margin: { left: 12, right: 12, bottom: 18 },
    head: [['Outlet Name', 'Manager', 'Orders', 'Gross Sales', 'Daily Target', 'Target %', 'Est. GST']],
    body: outlets.map((o) => {
      const pct = Math.round((o.baseSales / Math.max(1, o.dailyTarget)) * 100);
      const gst = Math.round((o.baseSales * settings.gstRatePercent) / (100 + settings.gstRatePercent));
      return [
        sanitizeAscii(o.name),
        sanitizeAscii(o.manager),
        String(o.baseOrders),
        formatInr(o.baseSales),
        formatInr(o.dailyTarget),
        `${pct}%`,
        formatInr(gst),
      ];
    }),
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 2.3, textColor: BRAND.ink, lineColor: BRAND.border, lineWidth: 0.2 },
    headStyles: { fillColor: BRAND.chocolate, textColor: BRAND.white, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [253, 249, 244] },
    columnStyles: { 2: { halign: 'right' }, 3: { halign: 'right', fontStyle: 'bold' }, 4: { halign: 'right' }, 5: { halign: 'center' }, 6: { halign: 'right' } },
  });

  // Recent Orders Table on next section
  let nextY = (doc.lastAutoTable?.finalY ?? 220) + 6;
  if (nextY > 235) {
    doc.addPage();
    nextY = 18;
  }
  nextY = drawSectionBanner(doc, nextY, 'Itemized Order Ledger Sample', `${orders.length} live orders recorded`);
  autoTable(doc, {
    startY: nextY,
    margin: { left: 12, right: 12, bottom: 18 },
    head: [['Order ID', 'Customer', 'Channel', 'Payment', 'Status', 'Amount']],
    body: orders.slice(0, 15).map((o) => [
      sanitizeAscii(o.id),
      sanitizeAscii(o.customerName),
      sanitizeAscii(o.channel),
      sanitizeAscii(o.paymentMethod),
      sanitizeAscii(o.status),
      formatInr(o.total),
    ]),
    theme: 'grid',
    styles: { fontSize: 7.3, cellPadding: 2, textColor: BRAND.ink, lineColor: BRAND.border, lineWidth: 0.2 },
    headStyles: { fillColor: BRAND.berry, textColor: BRAND.white, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [253, 249, 244] },
    columnStyles: { 5: { halign: 'right', fontStyle: 'bold' } },
  });

  addDocumentFooters(doc, refCode, meta.companyName);
  const filename = buildSearchableFilename('Sales_GST_Analytics_A4', primaryOutlet?.name || 'AllOutlets', refCode);
  doc.save(filename);
  return { filename, refCode };
}

// ============================================================================
// 5. ORDERS & KITCHEN QUEUE A4 REPORT PDF (OrdersKitchenScreen)
// ============================================================================
export async function downloadOrdersA4ReportPdf(params: {
  orders: Order[];
  outlets: Outlet[];
  settings: StoreSettings;
  selectedOutletId: string;
  preparedBy?: string;
}): Promise<{ filename: string; refCode: string }> {
  const { orders, outlets, settings, selectedOutletId, preparedBy } = params;
  const refCode = generateDocRef('ORD');
  const [logoDataUrl, barcodeDataUrl] = await Promise.all([
    (() => {
      const pdfLogo = resolveSlotLogoInfo(settings.theme, 'pdfReports');
      return loadBrandLogoDataUrl(pdfLogo.src, pdfLogo.shape);
    })(),
    Promise.resolve(renderCode128BarcodeDataUrl(refCode)),
  ]);

  const activeOutlet =
    selectedOutletId === 'all' ? outlets[0] : outlets.find((o) => o.id === selectedOutletId) ?? outlets[0];
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }) as JsPdfWithAutoTable;
  const pageW = doc.internal.pageSize.getWidth();
  const meta = extractCompanyMeta(settings, activeOutlet);

  let y = drawA4BrandedHeader({
    doc,
    logoDataUrl,
    barcodeDataUrl,
    settings,
    outlet: activeOutlet,
    reportTitle: 'Orders & Kitchen Dispatch Operations Report',
    reportSubtitle: 'A4 Order Pipeline Sheet - Status Distribution, Channel Mix & Complete Order Tickets',
    refCode,
    preparedBy,
    scopeLabel: selectedOutletId === 'all' ? 'All Outlets' : activeOutlet?.name,
  });

  const statuses: Order['status'][] = ['Queued', 'Preparing', 'Ready', 'Delivering', 'Completed', 'Cancelled'];
  const statusMap = statuses.map((st) => orders.filter((o) => o.status === st).length);
  const nonCancelledOrders = orders.filter((o) => o.status !== 'Cancelled');
  const totalOrderValue = nonCancelledOrders.reduce((s, o) => s + o.total, 0);
  const activeCount = nonCancelledOrders.filter((o) => o.status !== 'Completed').length;
  const cancelledCount = statusMap[5] ?? 0;

  y = drawA4KpiRow(doc, y, [
    { label: 'Total Orders Listed', value: String(orders.length), sub: `${activeCount} active · ${cancelledCount} cancelled`, accent: BRAND.chocolate },
    { label: 'Net Order Value', value: formatInr(totalOrderValue), sub: 'Excludes cancelled bills', accent: BRAND.success },
    { label: 'Completed Tickets', value: String(statusMap[4]), sub: 'Delivered / picked up', accent: BRAND.berry },
    { label: 'Avg Ticket Size', value: formatInr(totalOrderValue / Math.max(1, nonCancelledOrders.length)), sub: 'Active order average', accent: BRAND.warning },
  ]);

  // Status Pipeline Graph
  const statusChartUrl = renderGroupedBarChartDataUrl({
    title: 'Kitchen & Dispatch Pipeline by Status',
    subtitle: 'Live breakdown of orders across each fulfillment & audit stage',
    labels: statuses,
    series: [{ name: 'Orders Count', values: statusMap, color: BRAND.chocolateHex }],
    height: 400,
  });
  doc.addImage(statusChartUrl, 'PNG', 12, y, pageW - 24, 62);
  y += 66;

  // Complete Orders Table
  y = drawSectionBanner(doc, y, 'Complete Order & Kitchen Ticket Register', `${orders.length} tickets`);
  autoTable(doc, {
    startY: y,
    margin: { left: 12, right: 12, bottom: 18 },
    head: [['Order ID', 'Customer & Mode', 'Channel', 'Items Ordered', 'Payment', 'Status', 'Total']],
    body: orders.map((o) => [
      sanitizeAscii(o.id),
      `${sanitizeAscii(o.customerName)}\n${o.fulfillment === 'delivery' ? 'Delivery' : 'Pickup'}`,
      sanitizeAscii(o.channel),
      sanitizeAscii(o.status === 'Cancelled' && o.cancelReason ? `${o.itemsSummary} [Cancel: ${o.cancelReason}]` : o.itemsSummary),
      sanitizeAscii(o.paymentMethod),
      sanitizeAscii(o.status),
      o.status === 'Cancelled' ? `${formatInr(o.total)} (Void)` : formatInr(o.total),
    ]),
    theme: 'grid',
    styles: { fontSize: 7.2, cellPadding: 2.1, textColor: BRAND.ink, lineColor: BRAND.border, lineWidth: 0.2 },
    headStyles: { fillColor: BRAND.chocolate, textColor: BRAND.white, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [253, 249, 244] },
    columnStyles: { 3: { cellWidth: 55 }, 6: { halign: 'right', fontStyle: 'bold' } },
  });

  addDocumentFooters(doc, refCode, meta.companyName);
  const filename = buildSearchableFilename('Orders_Kitchen_A4', activeOutlet?.name || 'AllOutlets', refCode);
  doc.save(filename);
  return { filename, refCode };
}

// ============================================================================
// 6. BULK CATERING & EVENTS A4 REPORT PDF (BulkEventsScreen)
// ============================================================================
export async function downloadBulkEventsA4ReportPdf(params: {
  inquiries: BulkInquiry[];
  decorItems: EventDecorItem[];
  settings: StoreSettings;
  outlet?: Outlet;
  preparedBy?: string;
}): Promise<{ filename: string; refCode: string }> {
  const { inquiries, decorItems, settings, outlet, preparedBy } = params;
  const refCode = generateDocRef('EVT');
  const [logoDataUrl, barcodeDataUrl] = await Promise.all([
    (() => {
      const pdfLogo = resolveSlotLogoInfo(settings.theme, 'pdfReports');
      return loadBrandLogoDataUrl(pdfLogo.src, pdfLogo.shape);
    })(),
    Promise.resolve(renderCode128BarcodeDataUrl(refCode)),
  ]);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }) as JsPdfWithAutoTable;
  const pageW = doc.internal.pageSize.getWidth();
  const meta = extractCompanyMeta(settings, outlet);

  let y = drawA4BrandedHeader({
    doc,
    logoDataUrl,
    barcodeDataUrl,
    settings,
    outlet,
    reportTitle: 'Catering Bookings, Bulk Orders & Event Decor Report',
    reportSubtitle: 'A4 Event Pipeline Sheet - Quote Value Graph, Booking Schedule & Decor Stock Availability',
    refCode,
    preparedBy,
    scopeLabel: 'Events & Bulk Catering Desk',
  });

  const totalPipelineVal = inquiries.reduce((s, i) => s + i.estimatedQuote, 0);
  const confirmedVal = inquiries
    .filter((i) => i.status === 'Confirmed' || i.status === 'Completed')
    .reduce((s, i) => s + i.estimatedQuote, 0);
  const stages: BulkInquiry['status'][] = ['New Inquiry', 'Quoted', 'Confirmed', 'Completed'];

  y = drawA4KpiRow(doc, y, [
    { label: 'Total Inquiries', value: String(inquiries.length), sub: 'Active catering pipeline', accent: BRAND.chocolate },
    { label: 'Total Quote Value', value: formatInr(totalPipelineVal), sub: 'All stages combined', accent: BRAND.berry },
    { label: 'Confirmed Value', value: formatInr(confirmedVal), sub: 'Confirmed + completed', accent: BRAND.success },
    { label: 'Decor Supply SKUs', value: `${decorItems.length} Kits`, sub: `${decorItems.filter((d) => d.available).length} ready for dispatch`, accent: BRAND.warning },
  ]);

  // Quote Value by Stage Graph
  const stageChartUrl = renderGroupedBarChartDataUrl({
    title: 'Catering Quote Value by Booking Stage',
    subtitle: 'Estimated revenue locked across New Inquiry, Quoted, Confirmed & Completed events',
    labels: stages,
    series: [
      {
        name: 'Quote Value (Rs.)',
        values: stages.map((st) =>
          inquiries.filter((i) => i.status === st).reduce((s, i) => s + i.estimatedQuote, 0)
        ),
        color: BRAND.berryHex,
      },
    ],
    valueFormatter: (v) => `${Math.round(v / 1000)}k`,
    height: 390,
  });
  doc.addImage(stageChartUrl, 'PNG', 12, y, pageW - 24, 62);
  y += 66;

  // Bookings Table
  y = drawSectionBanner(doc, y, 'Catering & Bulk Party Booking Schedule', `${inquiries.length} inquiries`);
  autoTable(doc, {
    startY: y,
    margin: { left: 12, right: 12, bottom: 18 },
    head: [['Client & Phone', 'Occasion & Guests', 'Date & Venue', 'Counters / Menu Mix', 'Status', 'Quote']],
    body: inquiries.map((inq) => [
      `${sanitizeAscii(inq.contactName)}\n${sanitizeAscii(inq.contactPhone)}`,
      `${sanitizeAscii(inq.eventType)}\n${sanitizeAscii(inq.guestTier)}`,
      `${sanitizeAscii(inq.eventDate)}\n${sanitizeAscii(inq.venue)}`,
      sanitizeAscii(inq.menuMix.slice(0, 3).join(', ')),
      sanitizeAscii(inq.status),
      formatInr(inq.estimatedQuote),
    ]),
    theme: 'grid',
    styles: { fontSize: 7.2, cellPadding: 2.1, textColor: BRAND.ink, lineColor: BRAND.border, lineWidth: 0.2 },
    headStyles: { fillColor: BRAND.chocolate, textColor: BRAND.white, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [253, 249, 244] },
    columnStyles: { 5: { halign: 'right', fontStyle: 'bold' } },
  });

  // Decor Stock Summary Table
  let nextY = (doc.lastAutoTable?.finalY ?? 210) + 6;
  if (nextY > 235) {
    doc.addPage();
    nextY = 18;
  }
  nextY = drawSectionBanner(doc, nextY, 'Event Decoration Stock & Readiness', `${decorItems.length} kits`);
  autoTable(doc, {
    startY: nextY,
    margin: { left: 12, right: 12, bottom: 18 },
    head: [['Decor Item', 'Occasion', 'Unit', 'Stock Qty', 'Price', 'Status']],
    body: decorItems.map((d) => [
      sanitizeAscii(d.name),
      sanitizeAscii(d.occasion),
      sanitizeAscii(d.unit),
      String(d.stockQty),
      formatInr(d.price),
      d.available ? 'Available' : 'Paused',
    ]),
    theme: 'grid',
    styles: { fontSize: 7.3, cellPadding: 2, textColor: BRAND.ink, lineColor: BRAND.border, lineWidth: 0.2 },
    headStyles: { fillColor: BRAND.berry, textColor: BRAND.white, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [253, 249, 244] },
    columnStyles: { 3: { halign: 'right' }, 4: { halign: 'right', fontStyle: 'bold' } },
  });

  addDocumentFooters(doc, refCode, meta.companyName);
  const filename = buildSearchableFilename('Catering_Events_A4', `${inquiries.length}Bookings`, refCode);
  doc.save(filename);
  return { filename, refCode };
}

// ============================================================================
// 7. MENU & PRICING MASTER CATALOG A4 PDF (ProductsPricingScreen)
// ============================================================================
export async function downloadMenuCatalogA4ReportPdf(params: {
  menuItems: MenuItem[];
  categories: string[];
  settings: StoreSettings;
  outlet?: Outlet;
  preparedBy?: string;
}): Promise<{ filename: string; refCode: string }> {
  const { menuItems, categories, settings, outlet, preparedBy } = params;
  const refCode = generateDocRef('MNU');
  const [logoDataUrl, barcodeDataUrl] = await Promise.all([
    (() => {
      const pdfLogo = resolveSlotLogoInfo(settings.theme, 'pdfReports');
      return loadBrandLogoDataUrl(pdfLogo.src, pdfLogo.shape);
    })(),
    Promise.resolve(renderCode128BarcodeDataUrl(refCode)),
  ]);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }) as JsPdfWithAutoTable;
  const pageW = doc.internal.pageSize.getWidth();
  const meta = extractCompanyMeta(settings, outlet);

  let y = drawA4BrandedHeader({
    doc,
    logoDataUrl,
    barcodeDataUrl,
    settings,
    outlet,
    reportTitle: 'Official Menu & Pricing Master Catalog',
    reportSubtitle: 'A4 Rate Card & Category Breakdown - Live Storefront & POS Pricing Sheet',
    refCode,
    preparedBy,
    scopeLabel: `${categories.length} Categories`,
  });

  const availCount = menuItems.filter((m) => m.available).length;
  const popularCount = menuItems.filter((m) => m.popular).length;
  const avgPrice = menuItems.reduce((s, m) => s + m.price, 0) / Math.max(1, menuItems.length);

  y = drawA4KpiRow(doc, y, [
    { label: 'Total Menu Dishes', value: String(menuItems.length), sub: `${categories.length} categories`, accent: BRAND.chocolate },
    { label: 'Available Live', value: String(availCount), sub: `${menuItems.length - availCount} paused / out`, accent: BRAND.success },
    { label: 'Best Sellers', value: String(popularCount), sub: 'Featured top picks', accent: BRAND.berry },
    { label: 'Avg Dish Price', value: formatInr(avgPrice), sub: 'Across entire menu', accent: BRAND.warning },
  ]);

  // Dishes & Avg Price by Category Graph
  const catChartUrl = renderGroupedBarChartDataUrl({
    title: 'Menu Composition by Category',
    subtitle: 'Number of dishes listed per storefront category',
    labels: categories,
    series: [
      {
        name: 'Dish Count',
        values: categories.map((cat) => menuItems.filter((m) => m.category === cat).length),
        color: BRAND.chocolateHex,
      },
      {
        name: 'Best Sellers',
        values: categories.map((cat) => menuItems.filter((m) => m.category === cat && m.popular).length),
        color: BRAND.berryHex,
      },
    ],
    height: 390,
  });
  doc.addImage(catChartUrl, 'PNG', 12, y, pageW - 24, 62);
  y += 66;

  // Full Menu Table
  y = drawSectionBanner(doc, y, 'Complete Menu & Pricing Register', `${menuItems.length} items`);
  autoTable(doc, {
    startY: y,
    margin: { left: 12, right: 12, bottom: 18 },
    head: [['#', 'Dish Name', 'Category', 'Serving Unit', 'Dietary', 'Prep', 'Status', 'Price']],
    body: menuItems.map((m, idx) => [
      String(idx + 1),
      `${sanitizeAscii(m.name)}${m.popular ? ' [Top Pick]' : ''}`,
      sanitizeAscii(m.category),
      sanitizeAscii(m.unitLabel),
      sanitizeAscii(m.dietary.join(', ')),
      `${m.prepMins}m`,
      m.available ? 'Live' : 'Out',
      formatInr(m.price),
    ]),
    theme: 'grid',
    styles: { fontSize: 7.2, cellPadding: 2, textColor: BRAND.ink, lineColor: BRAND.border, lineWidth: 0.2 },
    headStyles: { fillColor: BRAND.chocolate, textColor: BRAND.white, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [253, 249, 244] },
    columnStyles: { 0: { cellWidth: 7, halign: 'center' }, 5: { halign: 'center' }, 6: { halign: 'center' }, 7: { halign: 'right', fontStyle: 'bold' } },
  });

  addDocumentFooters(doc, refCode, meta.companyName);
  const filename = buildSearchableFilename('Menu_Pricing_Catalog_A4', `${menuItems.length}Items`, refCode);
  doc.save(filename);
  return { filename, refCode };
}

// ============================================================================
// 8. OFFICIAL FOOD LICENCE / CERTIFICATION / AWARD CRYSTAL-CLEAR PDF BUILDER
// ============================================================================
async function buildGeneratedCredentialDoc(params: {
  credential: TrustCredential;
  settings: StoreSettings;
  outlet?: Outlet;
}): Promise<{ doc: jsPDF; refCode: string }> {
  const { credential, settings, outlet } = params;
  const cleanReg = sanitizeAscii(credential.registrationNo).replace(/[^a-zA-Z0-9-]/g, '').slice(0, 18);
  const refCode = cleanReg ? `OMS-CRT-${cleanReg}` : generateDocRef('CRT');
  const [logoDataUrl, barcodeDataUrl] = await Promise.all([
    (() => {
      const pdfLogo = resolveSlotLogoInfo(settings.theme, 'pdfReports');
      return loadBrandLogoDataUrl(pdfLogo.src, pdfLogo.shape);
    })(),
    Promise.resolve(renderCode128BarcodeDataUrl(refCode)),
  ]);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const meta = extractCompanyMeta(settings, outlet);
  const { displayDate } = getDateStamp();

  // Warm parchment background tint
  doc.setFillColor(253, 249, 243);
  doc.rect(0, 0, pageW, pageH, 'F');

  // Ornamental Double Certificate Frame
  doc.setDrawColor(...BRAND.chocolate);
  doc.setLineWidth(1.6);
  doc.rect(10, 10, pageW - 20, pageH - 20);
  doc.setDrawColor(196, 150, 82); // Warm gold inner accent
  doc.setLineWidth(0.6);
  doc.rect(13.5, 13.5, pageW - 27, pageH - 27);
  doc.setDrawColor(...BRAND.border);
  doc.setLineWidth(0.25);
  doc.rect(15.5, 15.5, pageW - 31, pageH - 31);

  // Corner gold medallions
  const corners = [
    [13.5, 13.5],
    [pageW - 13.5, 13.5],
    [13.5, pageH - 13.5],
    [pageW - 13.5, pageH - 13.5],
  ];
  doc.setFillColor(196, 150, 82);
  corners.forEach(([cx, cy]) => {
    doc.circle(cx, cy, 2.2, 'F');
  });

  // Top Header Chocolate Banner inside frame
  doc.setFillColor(...BRAND.chocolate);
  doc.rect(15.5, 15.5, pageW - 31, 34, 'F');
  doc.setFillColor(...BRAND.berry);
  doc.rect(15.5, 49.5, pageW - 31, 1.8, 'F');

  if (logoDataUrl) {
    doc.addImage(logoDataUrl, 'PNG', 22, 20.5, 24, 24);
  }

  doc.setTextColor(...BRAND.white);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(meta.companyName.toUpperCase(), 51, 29.5);

  doc.setTextColor(245, 224, 198);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(meta.tagline, 51, 35.2);
  doc.text(meta.address.slice(0, 70), 51, 40.2);
  doc.text(`Ph: ${meta.phone}  |  GSTIN: ${meta.gstin}  |  FSSAI: ${meta.fssai}`, 51, 45);

  // Category Ribbon Pill
  const badgeColor =
    credential.category === 'Food Licence'
      ? BRAND.success
      : credential.category === 'Award & Recognition'
        ? BRAND.warning
        : credential.category === 'Quality Certification'
          ? BRAND.berry
          : BRAND.chocolate;

  doc.setFillColor(...badgeColor);
  doc.roundedRect(pageW / 2 - 44, 60, 88, 9.5, 4.5, 4.5, 'F');
  doc.setTextColor(...BRAND.white);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(`OFFICIAL ${sanitizeAscii(credential.category).toUpperCase()}`, pageW / 2, 66.2, {
    align: 'center',
  });

  // Verification Subtitle
  doc.setTextColor(...BRAND.muted);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('PUBLIC CUSTOMER TRUST & VERIFICATION DOCUMENT', pageW / 2, 78, { align: 'center' });

  // Main Certificate Title (wrapped cleanly)
  doc.setTextColor(...BRAND.chocolate);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19.5);
  const titleLines = doc.splitTextToSize(sanitizeAscii(credential.title), pageW - 48);
  doc.text(titleLines, pageW / 2, 91, { align: 'center' });

  let cursorY = 91 + titleLines.length * 8.5 + 4;

  // Decorative Gold Divider
  doc.setDrawColor(196, 150, 82);
  doc.setLineWidth(0.7);
  doc.line(pageW / 2 - 38, cursorY, pageW / 2 + 38, cursorY);
  cursorY += 10;

  // Registration / Licence Number Plaque
  doc.setFillColor(...BRAND.white);
  doc.setDrawColor(...badgeColor);
  doc.setLineWidth(0.7);
  doc.roundedRect(32, cursorY, pageW - 64, 24, 3, 3, 'FD');

  doc.setTextColor(...BRAND.muted);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('LICENCE / CERTIFICATE / AWARD REGISTRATION NUMBER', pageW / 2, cursorY + 7.5, {
    align: 'center',
  });

  doc.setTextColor(...BRAND.ink);
  doc.setFont('courier', 'bold');
  doc.setFontSize(16);
  doc.text(sanitizeAscii(credential.registrationNo || 'VERIFIED-OMS'), pageW / 2, cursorY + 17.5, {
    align: 'center',
  });

  cursorY += 34;

  // Issuing Authority & Validity Grid
  const boxW = (pageW - 48) / 2;
  const infoCards = [
    { label: 'ISSUING AUTHORITY / BOARD', val: sanitizeAscii(credential.issuingAuthority) },
    { label: 'VERIFICATION STATUS', val: credential.verified ? 'VERIFIED & ACTIVE' : 'RECORDED ON FILE' },
    { label: 'DATE OF ISSUE', val: sanitizeAscii(credential.issueDate || 'Verified') },
    { label: 'VALIDITY / RENEWAL', val: sanitizeAscii(credential.validUntil || 'Lifetime') },
  ];

  infoCards.forEach((item, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const bx = 22 + col * (boxW + 4);
    const by = cursorY + row * 22;

    doc.setFillColor(...BRAND.white);
    doc.setDrawColor(...BRAND.border);
    doc.setLineWidth(0.35);
    doc.roundedRect(bx, by, boxW, 18.5, 2.2, 2.2, 'FD');

    doc.setTextColor(...BRAND.muted);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.text(item.label, bx + 4, by + 5.8);

    doc.setTextColor(idx === 1 && credential.verified ? BRAND.success[0] : BRAND.ink[0], idx === 1 && credential.verified ? BRAND.success[1] : BRAND.ink[1], idx === 1 && credential.verified ? BRAND.success[2] : BRAND.ink[2]);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    const valLines = doc.splitTextToSize(item.val, boxW - 8);
    doc.text(valLines.slice(0, 2), bx + 4, by + 12);
  });

  cursorY += 50;

  // Official Scope & Customer Assurance Box
  doc.setFillColor(...BRAND.cream);
  doc.setDrawColor(...BRAND.border);
  doc.setLineWidth(0.35);
  doc.roundedRect(22, cursorY, pageW - 44, 42, 2.5, 2.5, 'FD');

  doc.setTextColor(...BRAND.chocolate);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.text('CERTIFICATION SCOPE & CUSTOMER ASSURANCE', 27, cursorY + 8);

  doc.setTextColor(...BRAND.ink);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const descLines = doc.splitTextToSize(sanitizeAscii(credential.description), pageW - 54);
  doc.text(descLines.slice(0, 5), 27, cursorY + 15.5);

  cursorY += 50;

  // Verified Seal Badge (Left) + Scannable Code-128 Barcode (Right)
  const sealCx = 46;
  const sealCy = Math.min(cursorY + 15, pageH - 46);
  doc.setFillColor(...(credential.verified ? BRAND.success : BRAND.chocolate));
  doc.circle(sealCx, sealCy, 15, 'F');
  doc.setDrawColor(...BRAND.white);
  doc.setLineWidth(0.7);
  doc.circle(sealCx, sealCy, 12.6, 'S');
  doc.setTextColor(...BRAND.white);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('VERIFIED', sealCx, sealCy - 2, { align: 'center' });
  doc.setFontSize(6.5);
  doc.text('AUTHENTIC', sealCx, sealCy + 3, { align: 'center' });
  doc.text('OMS TRUST', sealCx, sealCy + 7.2, { align: 'center' });

  // Barcode Box on right
  const barX = pageW - 88;
  const barY = sealCy - 14;
  doc.setFillColor(...BRAND.white);
  doc.setDrawColor(...BRAND.border);
  doc.setLineWidth(0.35);
  doc.roundedRect(barX, barY, 66, 28, 2, 2, 'FD');
  if (barcodeDataUrl) {
    doc.addImage(barcodeDataUrl, 'PNG', barX + 3, barY + 2.5, 60, 19);
  }
  doc.setTextColor(...BRAND.muted);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.text(`Verified on ${displayDate} | ${meta.companyName}`, barX + 33, barY + 25.5, {
    align: 'center',
  });

  // Center Attestation Line
  doc.setTextColor(...BRAND.muted);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text('Published transparently for customer verification on the One More Scoop official portal.', pageW / 2, pageH - 20.5, {
    align: 'center',
  });

  return { doc, refCode };
}

const remotePdfBytesCache = new Map<string, Uint8Array>();

async function fetchRemotePdfBytes(url: string): Promise<Uint8Array> {
  const cached = remotePdfBytesCache.get(url);
  if (cached) return cached;
  const res = await fetch(url, { credentials: 'omit' });
  if (!res.ok) {
    throw new Error(`Unable to fetch cloud PDF (HTTP ${res.status}).`);
  }
  const buf = new Uint8Array(await res.arrayBuffer());
  if (
    buf.length < 5 ||
    buf[0] !== 0x25 || // %
    buf[1] !== 0x50 || // P
    buf[2] !== 0x44 || // D
    buf[3] !== 0x46    // F
  ) {
    throw new Error('Remote cloud file is not a valid PDF document.');
  }
  if (remotePdfBytesCache.size >= 25) {
    const firstKey = remotePdfBytesCache.keys().next().value;
    if (firstKey) remotePdfBytesCache.delete(firstKey);
  }
  remotePdfBytesCache.set(url, buf);
  return buf;
}

export async function buildCredentialPdfBytes(params: {
  credential: TrustCredential;
  settings: StoreSettings;
  outlet?: Outlet;
}): Promise<{ bytes: Uint8Array; filename: string; refCode: string; isUploadedOriginal: boolean }> {
  const { credential, settings, outlet } = params;
  const safeSlug = slugifyToken(`${credential.category}_${credential.title}`);
  const regSlug = slugifyToken(credential.registrationNo || credential.id);
  const filename =
    credential.pdfFileName?.toLowerCase().endsWith('.pdf')
      ? credential.pdfFileName
      : `OMS_${safeSlug}_${regSlug}.pdf`;

  if (credential.pdfDataUrl && credential.pdfDataUrl.startsWith('https://')) {
    const bytes = await fetchRemotePdfBytes(credential.pdfDataUrl);
    return {
      bytes,
      filename,
      refCode: credential.registrationNo || credential.id,
      isUploadedOriginal: true,
    };
  }

  if (credential.pdfDataUrl && credential.pdfDataUrl.startsWith('data:application/pdf')) {
    const parts = credential.pdfDataUrl.split(',');
    const base64 = parts[1] ?? '';
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return {
      bytes,
      filename,
      refCode: credential.registrationNo || credential.id,
      isUploadedOriginal: true,
    };
  }

  const { doc, refCode } = await buildGeneratedCredentialDoc({ credential, settings, outlet });
  const arrayBuffer = doc.output('arraybuffer');
  const bytes = new Uint8Array(arrayBuffer);
  const generatedFilename = buildSearchableFilename(credential.category, credential.title, refCode);
  return {
    bytes,
    filename: generatedFilename,
    refCode,
    isUploadedOriginal: false,
  };
}

export async function buildCredentialPdfBlobUrl(params: {
  credential: TrustCredential;
  settings: StoreSettings;
  outlet?: Outlet;
}): Promise<{ blobUrl: string; filename: string; refCode: string; isUploadedOriginal: boolean }> {
  const { credential, settings, outlet } = params;
  const safeSlug = slugifyToken(`${credential.category}_${credential.title}`);
  const regSlug = slugifyToken(credential.registrationNo || credential.id);
  const fallbackFilename =
    credential.pdfFileName?.toLowerCase().endsWith('.pdf')
      ? credential.pdfFileName
      : `OMS_${safeSlug}_${regSlug}.pdf`;

  if (credential.pdfDataUrl && credential.pdfDataUrl.startsWith('https://')) {
    const bytes = await fetchRemotePdfBytes(credential.pdfDataUrl);
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy], { type: 'application/pdf' });
    return {
      blobUrl: URL.createObjectURL(blob),
      filename: fallbackFilename,
      refCode: credential.registrationNo || credential.id,
      isUploadedOriginal: true,
    };
  }

  if (credential.pdfDataUrl && credential.pdfDataUrl.startsWith('data:application/pdf')) {
    const blobUrl = pdfDataUrlToBlobUrl(credential.pdfDataUrl);
    return {
      blobUrl,
      filename: fallbackFilename,
      refCode: credential.registrationNo || credential.id,
      isUploadedOriginal: true,
    };
  }

  const { doc, refCode } = await buildGeneratedCredentialDoc({ credential, settings, outlet });
  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  const filename = buildSearchableFilename(credential.category, credential.title, refCode);
  return {
    blobUrl,
    filename,
    refCode,
    isUploadedOriginal: false,
  };
}

export async function downloadCredentialPdf(params: {
  credential: TrustCredential;
  settings: StoreSettings;
  outlet?: Outlet;
}): Promise<{ filename: string; refCode: string }> {
  const { blobUrl, filename, refCode } = await buildCredentialPdfBlobUrl(params);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);
  return { filename, refCode };
}

export async function downloadCredentialsRegisterA4Pdf(params: {
  credentials: TrustCredential[];
  settings: StoreSettings;
  outlet?: Outlet;
  preparedBy?: string;
}): Promise<{ filename: string; refCode: string }> {
  const { credentials, settings, outlet, preparedBy } = params;
  const refCode = generateDocRef('LIC');
  const [logoDataUrl, barcodeDataUrl] = await Promise.all([
    (() => {
      const pdfLogo = resolveSlotLogoInfo(settings.theme, 'pdfReports');
      return loadBrandLogoDataUrl(pdfLogo.src, pdfLogo.shape);
    })(),
    Promise.resolve(renderCode128BarcodeDataUrl(refCode)),
  ]);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }) as JsPdfWithAutoTable;
  const pageW = doc.internal.pageSize.getWidth();
  const meta = extractCompanyMeta(settings, outlet);

  let y = drawA4BrandedHeader({
    doc,
    logoDataUrl,
    barcodeDataUrl,
    settings,
    outlet,
    reportTitle: 'Food Licences, Certifications & Awards Master Register',
    reportSubtitle: 'A4 Compliance & Trust Portfolio - FSSAI, Hygiene Audits, GST & Awards Published for Customers',
    refCode,
    preparedBy,
    scopeLabel: 'Public Trust & Legal Compliance',
  });

  const publishedCount = credentials.filter((c) => c.showOnLandingPage).length;
  const uploadedCount = credentials.filter((c) => Boolean(c.pdfDataUrl)).length;
  const awardCount = credentials.filter((c) => c.category === 'Award & Recognition').length;

  y = drawA4KpiRow(doc, y, [
    { label: 'Total Credentials', value: String(credentials.length), sub: 'Licences, certs & awards', accent: BRAND.chocolate },
    { label: 'Live on Landing Page', value: String(publishedCount), sub: 'Visible to customers', accent: BRAND.success },
    { label: 'Uploaded Official PDFs', value: String(uploadedCount), sub: 'Original scanned PDFs', accent: BRAND.berry },
    { label: 'Awards & Honours', value: String(awardCount), sub: 'Recognitions earned', accent: BRAND.warning },
  ]);

  const cats = ['Food Licence', 'Quality Certification', 'Business Registration', 'Award & Recognition'] as const;
  const chartUrl = renderHorizontalBarChartDataUrl({
    title: 'Trust Credentials Portfolio Breakdown',
    subtitle: 'Active licences, hygiene certifications, registrations & awards on file',
    items: cats.map((cat, idx) => {
      const count = credentials.filter((c) => c.category === cat).length;
      const palette = [BRAND.successHex, BRAND.berryHex, BRAND.chocolateHex, BRAND.warningHex];
      return {
        label: cat,
        value: count,
        displayValue: `${count} Docs`,
        color: palette[idx % palette.length],
      };
    }),
    height: 290,
  });
  doc.addImage(chartUrl, 'PNG', 12, y, pageW - 24, 46);
  y += 50;

  y = drawSectionBanner(doc, y, 'Verified Licences, Certifications & Awards Register', `${credentials.length} records`);
  autoTable(doc, {
    startY: y,
    margin: { left: 12, right: 12, bottom: 18 },
    head: [['#', 'Document Title', 'Category', 'Reg / Licence No', 'Issuing Authority', 'Valid Until', 'Landing Page']],
    body: credentials.map((c, idx) => [
      String(idx + 1),
      sanitizeAscii(c.title),
      sanitizeAscii(c.category),
      sanitizeAscii(c.registrationNo),
      sanitizeAscii(c.issuingAuthority),
      sanitizeAscii(c.validUntil),
      c.showOnLandingPage ? 'Live' : 'Hidden',
    ]),
    theme: 'grid',
    styles: { fontSize: 7.2, cellPadding: 2.1, textColor: BRAND.ink, lineColor: BRAND.border, lineWidth: 0.2 },
    headStyles: { fillColor: BRAND.chocolate, textColor: BRAND.white, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [253, 249, 244] },
    columnStyles: { 0: { cellWidth: 7, halign: 'center' }, 6: { halign: 'center', fontStyle: 'bold' } },
  });

  addDocumentFooters(doc, refCode, meta.companyName);
  const filename = buildSearchableFilename('Licences_Awards_Portfolio_A4', `${credentials.length}Docs`, refCode);
  doc.save(filename);
  return { filename, refCode };
}

// ============================================================================
// 11. KPI DETAIL PAGES A4 REPORTS (Date-Wise Business, Monthly Revenue, Orders & AOV)
// ============================================================================
export async function downloadKpiDetailA4ReportPdf(params: {
  viewType: KpiDetailType;
  bundle: BusinessLedgerBundle;
  filteredDailyRows: DailyBusinessRow[];
  periodLabel: string;
  outlets: Outlet[];
  orders: Order[];
  settings: StoreSettings;
  selectedOutletId: string;
  preparedBy?: string;
}): Promise<{ filename: string; refCode: string }> {
  const {
    viewType,
    bundle,
    filteredDailyRows,
    periodLabel,
    outlets,
    orders,
    settings,
    selectedOutletId,
    preparedBy,
  } = params;

  const prefixMap: Record<KpiDetailType, string> = {
    revenue: 'REV',
    orders: 'ORD',
    aov: 'AOV',
  };
  const refCode = generateDocRef(prefixMap[viewType]);
  const [logoDataUrl, barcodeDataUrl] = await Promise.all([
    (() => {
      const pdfLogo = resolveSlotLogoInfo(settings.theme, 'pdfReports');
      return loadBrandLogoDataUrl(pdfLogo.src, pdfLogo.shape);
    })(),
    Promise.resolve(renderCode128BarcodeDataUrl(refCode)),
  ]);

  const activeOutlet =
    selectedOutletId === 'all' ? outlets[0] : outlets.find((o) => o.id === selectedOutletId) ?? outlets[0];
  const scopeLabel = selectedOutletId === 'all' ? `All Outlets (${outlets.length})` : activeOutlet?.name || 'Outlet';

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }) as JsPdfWithAutoTable;
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const meta = extractCompanyMeta(settings, activeOutlet);

  const ensureSpace = (currentY: number, neededMm: number): number => {
    if (currentY + neededMm > pageH - 22) {
      doc.addPage();
      return 16;
    }
    return currentY;
  };

  const rows = filteredDailyRows.length > 0 ? filteredDailyRows : [bundle.todayRow];
  const periodRevenue = rows.reduce((s, r) => s + r.revenue, 0);
  const periodGst = rows.reduce((s, r) => s + r.gstAmount, 0);
  const periodNet = rows.reduce((s, r) => s + r.netRevenue, 0);
  const periodOrders = rows.reduce((s, r) => s + r.orders, 0);
  const periodApp = rows.reduce((s, r) => s + r.appOrders, 0);
  const periodWeb = rows.reduce((s, r) => s + r.webOrders, 0);
  const periodPos = rows.reduce((s, r) => s + r.posOrders, 0);
  const periodUpi = rows.reduce((s, r) => s + r.upiAmount, 0);
  const periodCard = rows.reduce((s, r) => s + r.cardAmount, 0);
  const periodCash = rows.reduce((s, r) => s + r.cashAmount, 0);
  const periodAov = Math.round(periodRevenue / Math.max(1, periodOrders));
  const avgDailyOrders = Math.round(periodOrders / Math.max(1, rows.length));

  const titleMap: Record<KpiDetailType, { title: string; subtitle: string; filePrefix: string }> = {
    revenue: {
      title: 'Date-Wise Total Business & Monthly Revenue Ledger',
      subtitle: `Period: ${sanitizeAscii(periodLabel)} | Complete Daily Settlement, GST & 12-Month Revenue Audit`,
      filePrefix: 'DateWise_Monthly_Business_A4',
    },
    orders: {
      title: 'Date-Wise Orders Volume, Channel & Fulfillment Report',
      subtitle: `Period: ${sanitizeAscii(periodLabel)} | Order Velocity, App/Web/POS Split, Peak Hours & Live Register`,
      filePrefix: 'Orders_Channel_Analytics_A4',
    },
    aov: {
      title: 'Average Order Value (AOV) & Basket Intelligence Report',
      subtitle: `Period: ${sanitizeAscii(periodLabel)} | Ticket Size Trend, Basket Tiers, Channel AOV & Top Menu Drivers`,
      filePrefix: 'AOV_Basket_Intelligence_A4',
    },
  };

  let y = drawA4BrandedHeader({
    doc,
    logoDataUrl,
    barcodeDataUrl,
    settings,
    outlet: activeOutlet,
    reportTitle: titleMap[viewType].title,
    reportSubtitle: titleMap[viewType].subtitle,
    refCode,
    preparedBy,
    scopeLabel,
  });

  if (viewType === 'revenue') {
    y = drawA4KpiRow(doc, y, [
      {
        label: 'Selected Period Business',
        value: formatInr(periodRevenue),
        sub: `${rows.length} day(s) | ${periodOrders.toLocaleString('en-IN')} orders`,
        accent: BRAND.chocolate,
      },
      {
        label: `Est. GST (${settings.gstRatePercent}%)`,
        value: formatInr(periodGst),
        sub: `Net Ex-GST: ${formatInr(periodNet)}`,
        accent: BRAND.berry,
      },
      {
        label: `${bundle.currentMonthRow.monthLabel} MTD`,
        value: formatInr(bundle.currentMonthRow.revenue),
        sub: `${bundle.currentMonthRow.momGrowthPct >= 0 ? '+' : ''}${bundle.currentMonthRow.momGrowthPct}% vs prev month`,
        accent: BRAND.success,
      },
      {
        label: 'Year-to-Date Business',
        value: formatInr(bundle.ytdRevenue),
        sub: `Peak: ${bundle.bestMonth.monthLabel} (${formatInr(bundle.bestMonth.revenue)})`,
        accent: BRAND.warning,
      },
    ]);

    const monthlyChartUrl = renderGroupedBarChartDataUrl({
      title: '12-Month Gross Business Revenue Trajectory',
      subtitle: 'Monthly gross revenue performance across the last 12 calendar months (in Rs.)',
      labels: bundle.monthlyRows.map((m) => m.shortMonth),
      series: [{ name: 'Gross Revenue (Rs.)', values: bundle.monthlyRows.map((m) => m.revenue), color: BRAND.chocolateHex }],
      valueFormatter: (v) => (v >= 100000 ? `${(v / 100000).toFixed(1)}L` : `${Math.round(v / 1000)}k`),
      height: 390,
    });
    doc.addImage(monthlyChartUrl, 'PNG', 12, y, pageW - 24, 60);
    y += 64;

    y = drawSectionBanner(doc, y, '12-Month Business & GST Revenue Summary', `${bundle.monthlyRows.length} months`);
    const total12mRev = bundle.monthlyRows.reduce((s, m) => s + m.revenue, 0);
    const total12mGst = bundle.monthlyRows.reduce((s, m) => s + m.gstAmount, 0);
    const total12mNet = bundle.monthlyRows.reduce((s, m) => s + m.netRevenue, 0);
    const total12mOrd = bundle.monthlyRows.reduce((s, m) => s + m.orders, 0);
    const total12mAov = Math.round(total12mRev / Math.max(1, total12mOrd));

    autoTable(doc, {
      startY: y,
      margin: { left: 12, right: 12, bottom: 18 },
      head: [['Month', 'Days', 'Orders', 'Gross Business', 'Est. GST', 'Net Ex-GST', 'Avg Ticket', 'MoM %']],
      body: [
        ...bundle.monthlyRows.map((m) => [
          m.isCurrentMonth ? `${m.monthLabel} (MTD)` : m.monthLabel,
          String(m.daysCount),
          m.orders.toLocaleString('en-IN'),
          formatInr(m.revenue),
          formatInr(m.gstAmount),
          formatInr(m.netRevenue),
          formatInr(m.aov),
          `${m.momGrowthPct >= 0 ? '+' : ''}${m.momGrowthPct}%`,
        ]),
        [
          '12-MONTH TOTAL',
          '-',
          total12mOrd.toLocaleString('en-IN'),
          formatInr(total12mRev),
          formatInr(total12mGst),
          formatInr(total12mNet),
          formatInr(total12mAov),
          '-',
        ],
      ],
      theme: 'grid',
      styles: { fontSize: 7.2, cellPadding: 2.0, textColor: BRAND.ink, lineColor: BRAND.border, lineWidth: 0.2 },
      headStyles: { fillColor: BRAND.chocolate, textColor: BRAND.white, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [253, 249, 244] },
      columnStyles: {
        1: { halign: 'right' },
        2: { halign: 'right' },
        3: { halign: 'right', fontStyle: 'bold' },
        4: { halign: 'right' },
        5: { halign: 'right' },
        6: { halign: 'right' },
        7: { halign: 'right', fontStyle: 'bold' },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.row.index === bundle.monthlyRows.length) {
          data.cell.styles.fillColor = BRAND.creamDark;
          data.cell.styles.fontStyle = 'bold';
        }
      },
    });

    y = (doc.lastAutoTable?.finalY ?? y + 60) + 8;
    y = ensureSpace(y, 45);
    y = drawSectionBanner(
      doc,
      y,
      `Date-Wise Business & Settlement Ledger (${sanitizeAscii(periodLabel)})`,
      `${rows.length} date(s)`
    );

    autoTable(doc, {
      startY: y,
      margin: { left: 12, right: 12, bottom: 18 },
      head: [['Date', 'Day', 'Orders', 'App/Web/POS', 'UPI', 'Card', 'Cash', 'Gross', 'GST', 'AOV']],
      body: [
        ...rows.map((r) => [
          r.dateLabel,
          r.dayName,
          String(r.orders),
          `${r.appOrders}/${r.webOrders}/${r.posOrders}`,
          formatInr(r.upiAmount),
          formatInr(r.cardAmount),
          formatInr(r.cashAmount),
          formatInr(r.revenue),
          formatInr(r.gstAmount),
          formatInr(r.aov),
        ]),
        [
          'PERIOD TOTAL',
          `${rows.length}d`,
          periodOrders.toLocaleString('en-IN'),
          `${periodApp}/${periodWeb}/${periodPos}`,
          formatInr(periodUpi),
          formatInr(periodCard),
          formatInr(periodCash),
          formatInr(periodRevenue),
          formatInr(periodGst),
          formatInr(periodAov),
        ],
      ],
      theme: 'grid',
      styles: { fontSize: 6.8, cellPadding: 1.8, textColor: BRAND.ink, lineColor: BRAND.border, lineWidth: 0.2 },
      headStyles: { fillColor: BRAND.berry, textColor: BRAND.white, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [253, 249, 244] },
      columnStyles: {
        2: { halign: 'right' },
        3: { halign: 'center' },
        4: { halign: 'right' },
        5: { halign: 'right' },
        6: { halign: 'right' },
        7: { halign: 'right', fontStyle: 'bold' },
        8: { halign: 'right' },
        9: { halign: 'right' },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.row.index === rows.length) {
          data.cell.styles.fillColor = BRAND.creamDark;
          data.cell.styles.fontStyle = 'bold';
        }
      },
    });
  } else if (viewType === 'orders') {
    const peakSlot = bundle.hourlyOrders.reduce(
      (best, curr) => (curr.orders > best.orders ? curr : best),
      bundle.hourlyOrders[0]
    );
    const chanTotal = Math.max(1, periodApp + periodWeb + periodPos);

    y = drawA4KpiRow(doc, y, [
      {
        label: 'Selected Period Orders',
        value: periodOrders.toLocaleString('en-IN'),
        sub: `${rows.length} day(s) analyzed`,
        accent: BRAND.berry,
      },
      {
        label: 'Avg Daily Volume',
        value: `${avgDailyOrders} / day`,
        sub: `Gross: ${formatInr(periodRevenue)}`,
        accent: BRAND.chocolate,
      },
      {
        label: 'Channel Mix (App/Web/POS)',
        value: `${Math.round((periodApp / chanTotal) * 100)}% / ${Math.round((periodWeb / chanTotal) * 100)}% / ${Math.round((periodPos / chanTotal) * 100)}%`,
        sub: `App ${periodApp} | Web ${periodWeb} | POS ${periodPos}`,
        accent: BRAND.success,
      },
      {
        label: 'Peak Demand Slot',
        value: peakSlot ? peakSlot.label : '9 PM',
        sub: peakSlot ? `${peakSlot.orders} avg orders/slot` : 'Evening rush',
        accent: BRAND.warning,
      },
    ]);

    const chartSlice = [...rows].slice(0, 14).reverse();
    const ordChartUrl = renderGroupedBarChartDataUrl({
      title: 'Date-Wise Order Volume Trend',
      subtitle: `Daily total order volume across ${sanitizeAscii(periodLabel)}`,
      labels: chartSlice.map((r) => r.shortDate),
      series: [{ name: 'Orders', values: chartSlice.map((r) => r.orders), color: BRAND.berryHex }],
      valueFormatter: (v) => String(Math.round(v)),
      height: 360,
    });
    doc.addImage(ordChartUrl, 'PNG', 12, y, pageW - 24, 56);
    y += 60;

    const chanChartUrl = renderHorizontalBarChartDataUrl({
      title: 'Order Volume Distribution by Channel',
      subtitle: 'Selected period split across Android App, Website Storefront & Walk-in POS',
      items: [
        {
          label: 'Android App',
          value: periodApp,
          displayValue: `${periodApp} (${Math.round((periodApp / chanTotal) * 100)}%)`,
          color: BRAND.chocolateHex,
        },
        {
          label: 'Walk-in POS Counter',
          value: periodPos,
          displayValue: `${periodPos} (${Math.round((periodPos / chanTotal) * 100)}%)`,
          color: BRAND.warningHex,
        },
        {
          label: 'Website Storefront',
          value: periodWeb,
          displayValue: `${periodWeb} (${Math.round((periodWeb / chanTotal) * 100)}%)`,
          color: BRAND.berryHex,
        },
      ],
      height: 245,
    });
    doc.addImage(chanChartUrl, 'PNG', 12, y, pageW - 24, 39);
    y += 43;

    y = drawSectionBanner(doc, y, 'Date-Wise Orders & Channel Breakdown', `${rows.length} date(s)`);
    autoTable(doc, {
      startY: y,
      margin: { left: 12, right: 12, bottom: 18 },
      head: [['Date', 'Day', 'Total Orders', 'Android App', 'Website', 'Walk-in POS', 'Revenue', 'Avg Ticket']],
      body: [
        ...rows.map((r) => [
          r.dateLabel,
          r.dayName,
          String(r.orders),
          String(r.appOrders),
          String(r.webOrders),
          String(r.posOrders),
          formatInr(r.revenue),
          formatInr(r.aov),
        ]),
        [
          'PERIOD TOTAL',
          `${rows.length}d`,
          periodOrders.toLocaleString('en-IN'),
          periodApp.toLocaleString('en-IN'),
          periodWeb.toLocaleString('en-IN'),
          periodPos.toLocaleString('en-IN'),
          formatInr(periodRevenue),
          formatInr(periodAov),
        ],
      ],
      theme: 'grid',
      styles: { fontSize: 7.2, cellPadding: 2.0, textColor: BRAND.ink, lineColor: BRAND.border, lineWidth: 0.2 },
      headStyles: { fillColor: BRAND.chocolate, textColor: BRAND.white, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [253, 249, 244] },
      columnStyles: {
        2: { halign: 'right', fontStyle: 'bold' },
        3: { halign: 'right' },
        4: { halign: 'right' },
        5: { halign: 'right' },
        6: { halign: 'right', fontStyle: 'bold' },
        7: { halign: 'right' },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.row.index === rows.length) {
          data.cell.styles.fillColor = BRAND.creamDark;
          data.cell.styles.fontStyle = 'bold';
        }
      },
    });

    if (orders.length > 0) {
      y = (doc.lastAutoTable?.finalY ?? y + 60) + 8;
      y = ensureSpace(y, 45);
      y = drawSectionBanner(doc, y, 'Live Orders Fulfillment Register', `Showing latest ${Math.min(orders.length, 15)} orders`);
      autoTable(doc, {
        startY: y,
        margin: { left: 12, right: 12, bottom: 18 },
        head: [['Order ID', 'Customer', 'Channel', 'Items', 'Payment', 'Status', 'Total']],
        body: orders.slice(0, 15).map((o) => [
          sanitizeAscii(o.id),
          sanitizeAscii(o.customerName),
          sanitizeAscii(o.channel),
          sanitizeAscii(o.itemsSummary).slice(0, 44),
          sanitizeAscii(o.paymentMethod),
          sanitizeAscii(o.status),
          formatInr(o.total),
        ]),
        theme: 'grid',
        styles: { fontSize: 7.0, cellPadding: 1.9, textColor: BRAND.ink, lineColor: BRAND.border, lineWidth: 0.2 },
        headStyles: { fillColor: BRAND.berry, textColor: BRAND.white, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [253, 249, 244] },
        columnStyles: { 6: { halign: 'right', fontStyle: 'bold' } },
      });
    }
  } else {
    // AOV & Basket Intelligence
    const highValueTiers = bundle.basketTiers.filter((t) => t.id === 't3' || t.id === 't4');
    const highValueShare = highValueTiers.reduce((s, t) => s + t.sharePct, 0);
    const topDriver = bundle.topAovDrivers[0];

    y = drawA4KpiRow(doc, y, [
      {
        label: 'Selected Period AOV',
        value: formatInr(periodAov),
        sub: `${periodOrders.toLocaleString('en-IN')} orders in range`,
        accent: BRAND.success,
      },
      {
        label: 'Year-to-Date AOV',
        value: formatInr(bundle.ytdAov),
        sub: `${bundle.currentMonthRow.monthLabel}: ${formatInr(bundle.currentMonthRow.aov)}`,
        accent: BRAND.chocolate,
      },
      {
        label: 'High-Value Baskets',
        value: `${highValueShare}%`,
        sub: 'Orders of Rs. 500 or above',
        accent: BRAND.berry,
      },
      {
        label: 'Top Ticket Driver',
        value: topDriver ? formatInr(topDriver.revenue) : formatInr(periodAov),
        sub: topDriver ? sanitizeAscii(topDriver.name).slice(0, 24) : 'Signature Desserts',
        accent: BRAND.warning,
      },
    ]);

    const aovMonthlyChartUrl = renderGroupedBarChartDataUrl({
      title: '12-Month Average Order Value (AOV) Trajectory',
      subtitle: 'Monthly average ticket size across all channels (in Rs.)',
      labels: bundle.monthlyRows.map((m) => m.shortMonth),
      series: [{ name: 'Avg Order Value (Rs.)', values: bundle.monthlyRows.map((m) => m.aov), color: BRAND.successHex }],
      valueFormatter: (v) => `Rs.${Math.round(v)}`,
      height: 360,
    });
    doc.addImage(aovMonthlyChartUrl, 'PNG', 12, y, pageW - 24, 56);
    y += 60;

    const tierChartUrl = renderHorizontalBarChartDataUrl({
      title: 'Basket Value Tier Distribution',
      subtitle: 'Order count and share across ticket size brackets',
      items: bundle.basketTiers.map((t) => ({
        label: `${t.label} (${sanitizeAscii(t.rangeText.replace(/₹/g, 'Rs.'))})`,
        value: t.orders,
        displayValue: `${t.orders} ord (${t.sharePct}%) | Avg ${formatInr(t.avgTicket)}`,
        color: t.color,
      })),
      height: 270,
    });
    doc.addImage(tierChartUrl, 'PNG', 12, y, pageW - 24, 42);
    y += 46;

    y = drawSectionBanner(doc, y, 'Channel & Payment Method AOV Comparison', 'Blended ticket lift');
    autoTable(doc, {
      startY: y,
      margin: { left: 12, right: 12, bottom: 18 },
      head: [['Segment Type', 'Channel / Payment Mode', 'Orders', 'Share %', 'Revenue', 'Avg Order Value']],
      body: [
        ...bundle.channelAov.map((c) => [
          'Order Channel',
          sanitizeAscii(c.channel),
          String(c.orders),
          `${c.sharePct}%`,
          formatInr(c.revenue),
          formatInr(c.aov),
        ]),
        ...bundle.paymentAov.map((p) => [
          'Payment Mode',
          sanitizeAscii(p.method),
          String(p.orders),
          `${p.sharePct}%`,
          formatInr(p.revenue),
          formatInr(p.aov),
        ]),
      ],
      theme: 'grid',
      styles: { fontSize: 7.2, cellPadding: 2.0, textColor: BRAND.ink, lineColor: BRAND.border, lineWidth: 0.2 },
      headStyles: { fillColor: BRAND.chocolate, textColor: BRAND.white, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [253, 249, 244] },
      columnStyles: {
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { halign: 'right' },
        5: { halign: 'right', fontStyle: 'bold' },
      },
    });

    y = (doc.lastAutoTable?.finalY ?? y + 50) + 8;
    y = ensureSpace(y, 45);
    y = drawSectionBanner(doc, y, 'Top High-Value Menu Drivers Lifting AOV', `Top ${bundle.topAovDrivers.length} items`);
    autoTable(doc, {
      startY: y,
      margin: { left: 12, right: 12, bottom: 18 },
      head: [['#', 'Menu Item', 'Category', 'Unit Price', 'Units Sold', 'Total Revenue', 'Share %']],
      body: bundle.topAovDrivers.map((d, idx) => [
        String(idx + 1),
        sanitizeAscii(d.name),
        sanitizeAscii(d.category),
        formatInr(d.unitPrice),
        String(d.unitsSold),
        formatInr(d.revenue),
        `${d.sharePct}%`,
      ]),
      theme: 'grid',
      styles: { fontSize: 7.2, cellPadding: 2.0, textColor: BRAND.ink, lineColor: BRAND.border, lineWidth: 0.2 },
      headStyles: { fillColor: BRAND.success, textColor: BRAND.white, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [253, 249, 244] },
      columnStyles: {
        0: { cellWidth: 8, halign: 'center' },
        3: { halign: 'right' },
        4: { halign: 'right' },
        5: { halign: 'right', fontStyle: 'bold' },
        6: { halign: 'right' },
      },
    });

    y = (doc.lastAutoTable?.finalY ?? y + 50) + 8;
    y = ensureSpace(y, 45);
    y = drawSectionBanner(doc, y, `Date-Wise AOV Ledger (${sanitizeAscii(periodLabel)})`, `${rows.length} date(s)`);
    autoTable(doc, {
      startY: y,
      margin: { left: 12, right: 12, bottom: 18 },
      head: [['Date', 'Day', 'Orders', 'Gross Business', 'Avg Order Value']],
      body: rows.map((r) => [
        r.dateLabel,
        r.dayName,
        String(r.orders),
        formatInr(r.revenue),
        formatInr(r.aov),
      ]),
      theme: 'grid',
      styles: { fontSize: 7.2, cellPadding: 1.9, textColor: BRAND.ink, lineColor: BRAND.border, lineWidth: 0.2 },
      headStyles: { fillColor: BRAND.chocolate, textColor: BRAND.white, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [253, 249, 244] },
      columnStyles: {
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { halign: 'right', fontStyle: 'bold' },
      },
    });
  }

  addDocumentFooters(doc, refCode, meta.companyName);
  const filename = buildSearchableFilename(titleMap[viewType].filePrefix, scopeLabel, refCode);
  doc.save(filename);
  return { filename, refCode };
}


