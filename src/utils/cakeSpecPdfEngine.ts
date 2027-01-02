import { jsPDF } from 'jspdf';
import type { LockedCakeDesign, Order, Outlet, StoreSettings } from '../types/oms';
import type { OrderRecord } from '../types/storefront';
import { calculateEarnedPoints } from './loyaltyRules';
import { resolveSlotLogoSrc } from './logoResolver';

type Rgb = [number, number, number];

const PALETTE = {
  chocolate: [65, 25, 2] as Rgb,
  berry: [165, 55, 79] as Rgb,
  gold: [201, 138, 26] as Rgb,
  cream: [252, 247, 240] as Rgb,
  warmBg: [249, 241, 229] as Rgb,
  amberBg: [254, 243, 199] as Rgb,
  amberBorder: [217, 119, 6] as Rgb,
  amberInk: [146, 64, 14] as Rgb,
  border: [215, 194, 185] as Rgb,
  softBorder: [232, 217, 205] as Rgb,
  ink: [29, 27, 23] as Rgb,
  muted: [106, 91, 82] as Rgb,
  white: [255, 255, 255] as Rgb,
  green: [30, 107, 67] as Rgb,
};

function sanitizeAscii(text: string | undefined | null): string {
  if (!text) return '';
  return String(text)
    .replace(/₹/g, 'Rs. ')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/·/g, '|')
    .replace(/•/g, '-')
    .replace(/×/g, 'x')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function hexToRgb(hex: string | undefined, fallback: Rgb = [255, 244, 230]): Rgb {
  const clean = (hex || '').trim().replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function darkenRgb(rgb: Rgb, factor = 0.8): Rgb {
  return [
    Math.max(0, Math.round(rgb[0] * factor)),
    Math.max(0, Math.round(rgb[1] * factor)),
    Math.max(0, Math.round(rgb[2] * factor)),
  ];
}

function fmtRs(amount: number | undefined): string {
  const safe = Number.isFinite(amount) ? Math.round(amount as number) : 0;
  return `Rs. ${safe.toLocaleString('en-IN')}`;
}

interface LoadedImageResult {
  dataUrl: string;
  width: number;
  height: number;
  format: 'PNG' | 'JPEG';
}

async function loadCircularLogoForPdf(logoSrc: string): Promise<string | null> {
  const src = (logoSrc || '').trim();
  if (!src) return null;

  const drawCircular = (img: HTMLImageElement): string | null => {
    try {
      const size = 320;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      // White crisp backdrop inside circle
      ctx.save();
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size / 2 - 6, 0, Math.PI * 2);
      ctx.closePath();
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.clip();

      // Cover-fit image nicely inside circle
      const iw = img.naturalWidth || 1;
      const ih = img.naturalHeight || 1;
      const scale = Math.max(size / iw, size / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);
      ctx.restore();

      // Subtle warm gold ring
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size / 2 - 6, 0, Math.PI * 2);
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#F5D8A8';
      ctx.stroke();

      return canvas.toDataURL('image/png');
    } catch {
      return null;
    }
  };

  try {
    const isSameOrigin = src.startsWith('/') || src.startsWith('data:');
    const res = await fetch(src, { mode: isSameOrigin ? 'same-origin' : 'cors' });
    if (res.ok) {
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const result = await new Promise<string | null>((resolve) => {
        const img = new Image();
        img.onload = () => {
          const png = drawCircular(img);
          URL.revokeObjectURL(objUrl);
          resolve(png);
        };
        img.onerror = () => {
          URL.revokeObjectURL(objUrl);
          resolve(null);
        };
        img.src = objUrl;
      });
      if (result) return result;
    }
  } catch {
    // Fall through to Image loader
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(drawCircular(img));
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function convertBlobToPdfImage(blob: Blob, preferPng: boolean): Promise<LoadedImageResult | null> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const natW = img.naturalWidth || 1;
        const natH = img.naturalHeight || 1;
        const maxDim = preferPng ? 1800 : 1500;
        const scale = Math.min(1, maxDim / Math.max(natW, natH));
        const w = Math.max(1, Math.round(natW * scale));
        const h = Math.max(1, Math.round(natH * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(null);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = preferPng
          ? canvas.toDataURL('image/png')
          : canvas.toDataURL('image/jpeg', 0.95);
        URL.revokeObjectURL(objectUrl);
        resolve({ dataUrl, width: w, height: h, format: preferPng ? 'PNG' : 'JPEG' });
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(null);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(null);
    };
    img.src = objectUrl;
  });
}

async function loadImageForPdf(url: string | undefined): Promise<LoadedImageResult | null> {
  const src = (url || '').trim();
  if (!src) return null;

  const isDataPng = src.startsWith('data:image/png');

  // Fast path: preserve data:image/png directly without re-encoding unless huge
  if (isDataPng) {
    const direct = await new Promise<LoadedImageResult | null>((resolve) => {
      const img = new Image();
      img.onload = () => {
        const natW = img.naturalWidth || 1;
        const natH = img.naturalHeight || 1;
        if (Math.max(natW, natH) <= 1800) {
          resolve({ dataUrl: src, width: natW, height: natH, format: 'PNG' });
          return;
        }
        try {
          const scale = 1800 / Math.max(natW, natH);
          const w = Math.max(1, Math.round(natW * scale));
          const h = Math.max(1, Math.round(natH * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve({ dataUrl: src, width: natW, height: natH, format: 'PNG' });
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          resolve({ dataUrl: canvas.toDataURL('image/png'), width: w, height: h, format: 'PNG' });
        } catch {
          resolve({ dataUrl: src, width: natW, height: natH, format: 'PNG' });
        }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });
    if (direct) return direct;
  }

  try {
    const res = await fetch(src, { mode: src.startsWith('data:') ? 'same-origin' : 'cors' });
    if (res.ok) {
      const blob = await res.blob();
      const preferPng = blob.type === 'image/png' || isDataPng;
      const converted = await convertBlobToPdfImage(blob, preferPng);
      if (converted) return converted;
    }
  } catch {
    // Fall through to <img> element loader
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const natW = img.naturalWidth || 1;
        const natH = img.naturalHeight || 1;
        const maxDim = isDataPng ? 1800 : 1500;
        const scale = Math.min(1, maxDim / Math.max(natW, natH));
        const w = Math.max(1, Math.round(natW * scale));
        const h = Math.max(1, Math.round(natH * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve({
          dataUrl: isDataPng ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.95),
          width: w,
          height: h,
          format: isDataPng ? 'PNG' : 'JPEG',
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawBrandedHeaderBand(
  doc: jsPDF,
  pageW: number,
  m: number,
  opts: {
    logoPng: string | null;
    subtitle: string;
    outletName: string;
    outletAddress: string;
    fssaiLine: string;
    rightTitle: string;
    pillText?: string;
    rightMeta: string;
  }
) {
  doc.setFillColor(...PALETTE.chocolate);
  doc.rect(0, 0, pageW, 24.5, 'F');
  doc.setFillColor(...PALETTE.gold);
  doc.rect(0, 24.5, pageW, 1.2, 'F');
  doc.setFillColor(...PALETTE.berry);
  doc.rect(0, 25.7, pageW, 1.0, 'F');

  const textX = opts.logoPng ? m + 19.5 : m;
  if (opts.logoPng) {
    doc.addImage(opts.logoPng, 'PNG', m, 3.6, 17, 17);
  }

  doc.setTextColor(...PALETTE.white);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14.5);
  doc.text('ONE MORE SCOOP', textX, 8.8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.1);
  doc.setTextColor(245, 216, 168);
  doc.text(sanitizeAscii(opts.subtitle), textX, 13.4);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(235, 224, 212);
  const line1 = sanitizeAscii(
    opts.outletName ? `${opts.outletName} | ${opts.outletAddress}` : opts.outletAddress
  );
  doc.text(line1.slice(0, 78), textX, 17.6);
  doc.text(sanitizeAscii(opts.fssaiLine), textX, 21.1);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...PALETTE.white);
  doc.text(sanitizeAscii(opts.rightTitle), pageW - m, 9.0, { align: 'right' });

  if (opts.pillText) {
    const pText = sanitizeAscii(opts.pillText);
    doc.setFontSize(6.6);
    const pillW = Math.min(60, doc.getTextWidth(pText) + 6);
    doc.setFillColor(...PALETTE.berry);
    doc.roundedRect(pageW - m - pillW, 11.4, pillW, 4.8, 2.4, 2.4, 'F');
    doc.setTextColor(...PALETTE.white);
    doc.text(pText, pageW - m - pillW / 2, 14.7, { align: 'center' });
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.setTextColor(235, 224, 212);
  doc.text(sanitizeAscii(opts.rightMeta), pageW - m, 21.1, { align: 'right' });
}

function drawVectorCakeBlueprint(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  spec: LockedCakeDesign
) {
  const frostRgb = hexToRgb(spec.frostingColorHex, [255, 244, 230]);
  const frostEdge = darkenRgb(frostRgb, 0.76);
  const topRgb = hexToRgb(spec.topAccentColorHex || spec.accentColorHex, [201, 138, 26]);
  const bottomRgb = hexToRgb(spec.bottomAccentColorHex || spec.accentColorHex, [201, 138, 26]);
  const tiers = Math.min(3, Math.max(1, Number(spec.tiers) || 1));
  const dripPlacement = spec.dripPlacement || 'Top Tier Only';
  const bottomStyle = spec.bottomBorderStyle || 'Pearl Beading';
  const topStyle = spec.topBorderStyle || 'Pearls';

  doc.setFillColor(...PALETTE.cream);
  doc.roundedRect(x, y, w, h, 2.6, 2.6, 'F');
  doc.setDrawColor(...PALETTE.border);
  doc.setLineWidth(0.32);
  doc.roundedRect(x, y, w, h, 2.6, 2.6, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.1);
  doc.setTextColor(...PALETTE.chocolate);
  doc.text('COLOUR & TIER BLUEPRINT', x + 3, y + 4.6);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...PALETTE.muted);
  doc.text(sanitizeAscii(`${tiers} Tier | ${spec.shape}`), x + w - 3, y + 4.6, { align: 'right' });

  const centerX = x + w / 2;
  const baseLineY = y + h - 9.5;

  const boardW = Math.min(w - 14, 56);
  doc.setFillColor(218, 200, 184);
  doc.roundedRect(centerX - boardW / 2, baseLineY, boardW, 2.6, 1.3, 1.3, 'F');
  doc.setFillColor(186, 165, 146);
  doc.rect(centerX - 8, baseLineY + 2.6, 16, 1.8, 'F');

  const drawHeightBudget = Math.max(22, baseLineY - (y + 10));
  const scaleH = Math.min(1, drawHeightBudget / 36);
  const scaleW = Math.min(1, (w - 18) / 52);

  const configs =
    tiers === 1
      ? [{ tw: 44 * scaleW, th: 24 * scaleH }]
      : tiers === 2
        ? [
            { tw: 48 * scaleW, th: 19 * scaleH },
            { tw: 34 * scaleW, th: 16 * scaleH },
          ]
        : [
            { tw: 52 * scaleW, th: 14 * scaleH },
            { tw: 38 * scaleW, th: 12.5 * scaleH },
            { tw: 26 * scaleW, th: 10.5 * scaleH },
          ];

  let currentBottom = baseLineY;
  configs.forEach((tier, idx) => {
    const isBottom = idx === 0;
    const isTop = idx === configs.length - 1;
    const ty = currentBottom - tier.th;
    const tx = centerX - tier.tw / 2;

    doc.setFillColor(...frostRgb);
    doc.setDrawColor(...frostEdge);
    doc.setLineWidth(0.32);
    doc.roundedRect(tx, ty, tier.tw, tier.th, 1.5, 1.5, 'FD');

    if ((spec.sideTexture || '').includes('Horizontal')) {
      doc.setDrawColor(...frostEdge);
      doc.setLineWidth(0.16);
      for (let ly = ty + 3.2; ly < currentBottom - 2; ly += 2.8) {
        doc.line(tx + 1.4, ly, tx + tier.tw - 1.4, ly);
      }
    } else if ((spec.sideTexture || '').includes('Quilted')) {
      doc.setDrawColor(...frostEdge);
      doc.setLineWidth(0.14);
      for (let lx = tx + 5; lx < tx + tier.tw - 2; lx += 7) {
        doc.line(lx, ty + 1.8, lx + 3.5, currentBottom - 1.8);
        doc.line(lx, ty + 1.8, lx - 3.5, currentBottom - 1.8);
      }
    }

    const showDrip =
      dripPlacement === 'All Tiers' ||
      (dripPlacement === 'Top Tier Only' && isTop) ||
      (dripPlacement === 'Bottom Tier Only' && isBottom);

    if (showDrip) {
      doc.setFillColor(...topRgb);
      doc.roundedRect(tx + 0.3, ty + 0.2, tier.tw - 0.6, 2.0, 0.7, 0.7, 'F');
      const count = Math.max(5, Math.floor(tier.tw / 5.5));
      const step = tier.tw / count;
      for (let i = 0; i < count; i++) {
        const dx = tx + step * i + step * 0.5;
        const dLen = i % 2 === 0 ? Math.min(tier.th * 0.52, 7.0) : Math.min(tier.th * 0.32, 4.2);
        doc.roundedRect(dx - 1, ty + 1.5, 2, dLen, 1, 1, 'F');
      }
    }

    if (isTop && topStyle !== 'None') {
      doc.setFillColor(...topRgb);
      doc.setDrawColor(...darkenRgb(topRgb, 0.72));
      doc.setLineWidth(0.18);
      const count = 6;
      const step = (tier.tw - 5) / (count - 1);
      for (let i = 0; i < count; i++) {
        const cx = tx + 2.5 + i * step;
        const r = topStyle.includes('Macaron') ? 1.8 : topStyle.includes('Rosette') ? 1.55 : 1.15;
        doc.circle(cx, ty - 0.45, r, 'FD');
      }
    }

    if (bottomStyle !== 'None') {
      doc.setFillColor(...bottomRgb);
      doc.setDrawColor(...darkenRgb(bottomRgb, 0.72));
      doc.setLineWidth(0.16);
      if (isBottom && bottomStyle.includes('Ribbon')) {
        doc.rect(tx + 0.2, currentBottom - 2.3, tier.tw - 0.4, 2.3, 'F');
      } else {
        const count = Math.max(6, Math.floor(tier.tw / 3.4));
        const step = tier.tw / count;
        for (let i = 0; i < count; i++) {
          const cx = tx + step * (i + 0.5);
          doc.circle(cx, currentBottom - 1.0, isBottom ? 1.1 : 0.8, 'FD');
        }
      }
    }

    currentBottom = ty;
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.5);
  doc.setTextColor(...PALETTE.muted);
  const legend = sanitizeAscii(`Drip: ${dripPlacement} | Crown: ${topStyle} | Base: ${bottomStyle}`);
  doc.text(doc.splitTextToSize(legend, w - 5)[0] || legend, centerX, y + h - 2.1, { align: 'center' });
}

function drawFooterBar(
  doc: jsPDF,
  pageW: number,
  pageH: number,
  m: number,
  contentW: number,
  orderIdLabel: string,
  pageNum: number,
  totalPages: number,
  audience: 'admin' | 'customer',
  includeSignOff: boolean
) {
  if (includeSignOff) {
    const footerY = pageH - 21;
    doc.setFillColor(...PALETTE.cream);
    doc.setDrawColor(...PALETTE.border);
    doc.setLineWidth(0.3);
    doc.roundedRect(m, footerY, contentW, 13, 2, 2, 'FD');

    if (audience === 'customer') {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(...PALETTE.chocolate);
      doc.text(
        'Thank you for celebrating with One More Scoop!',
        m + contentW / 2,
        footerY + 5.6,
        { align: 'center' }
      );
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(...PALETTE.muted);
      doc.text(
        '100% Pure Veg Eggless Patisserie | Keep this A4 order & design receipt for pickup or delivery verification',
        m + contentW / 2,
        footerY + 10.1,
        { align: 'center' }
      );
    } else {
      const checkItems = ['Sponge & Filling', 'Colour & Drip QC', 'Plaque Spelling', 'Photo Match & Box'];
      const chkW = 114 / checkItems.length;
      checkItems.forEach((lbl, i) => {
        const cx = m + 3.5 + i * chkW;
        doc.setDrawColor(...PALETTE.chocolate);
        doc.setLineWidth(0.3);
        doc.rect(cx, footerY + 4.4, 3.1, 3.1, 'S');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.2);
        doc.setTextColor(...PALETTE.ink);
        doc.text(lbl, cx + 4.3, footerY + 6.9);
      });

      doc.setDrawColor(...PALETTE.chocolate);
      doc.line(m + 122, footerY + 8.9, m + 153, footerY + 8.9);
      doc.line(m + 157, footerY + 8.9, pageW - m - 3.5, footerY + 8.9);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.7);
      doc.setTextColor(...PALETTE.muted);
      doc.text('Head Cake Designer Sign', m + 137.5, footerY + 11.6, { align: 'center' });
      doc.text('QA / Dispatch Sign', m + 170.5, footerY + 11.6, { align: 'center' });
    }
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.9);
  doc.setTextColor(...PALETTE.muted);
  doc.text(
    sanitizeAscii(`ONE MORE SCOOP  |  Order ${orderIdLabel}  |  ${audience === 'customer' ? 'Official Customer A4 Receipt & Design Sheet' : 'A4 Bespoke Cake Production Sheet'}`),
    m,
    pageH - 4.2
  );
  doc.text(`Page ${pageNum} of ${totalPages}`, pageW - m, pageH - 4.2, { align: 'right' });
}

export interface CakeSpecBillSummary {
  subtotal: number;
  discountAmount?: number;
  promoCode?: string;
  loyaltyDiscount?: number;
  pointsRedeemed?: number;
  packagingFee?: number;
  total: number;
  paymentMethod?: string;
  earnedPoints?: number;
}

export interface CakeSpecPdfOptions {
  order?: Order;
  outlet?: Outlet;
  settings?: Partial<StoreSettings>;
  itemQty?: number;
  itemUnitPrice?: number;
  audience?: 'admin' | 'customer';
  billSummary?: CakeSpecBillSummary;
}

export async function downloadCakeSpecA4Pdf(
  spec: LockedCakeDesign,
  options: CakeSpecPdfOptions = {}
): Promise<{ ok: boolean; photoEmbedded: boolean; fileName: string; pages: number }> {
  const {
    order,
    outlet,
    settings,
    itemQty = 1,
    itemUnitPrice,
    audience = 'admin',
    billSummary,
  } = options;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = 210;
  const pageH = 297;
  const m = 10.5;
  const contentW = pageW - m * 2; // 189mm

  const outletName = outlet?.name || 'Renukoot Flagship (Hindalco Mall)';
  const outletAddress = outlet?.address || 'Shop No.2 Hindalco Shopping Mall, Renukoot, Sonbhadra, UP 231217';
  const fssaiLine =
    [
      settings?.fssaiNo ? `FSSAI: ${settings.fssaiNo}` : '',
      settings?.gstin ? `GSTIN: ${settings.gstin}` : '',
      outlet?.phone ? `Tel: ${outlet.phone}` : '',
    ]
      .filter(Boolean)
      .join('  |  ') || '100% Pure Veg Eggless Artisanal Patisserie';

  const logoSrc = resolveSlotLogoSrc(settings?.theme, 'pdfReports');
  const blueprintSrc = (spec.snapshotDataUrl || '').trim();
  const explicitAiPhotoSrc = (spec.aiPhotoUrl || '').trim();
  const legacyRefSrc = (spec.referenceImageUrl || '').trim();
  const secondarySrc =
    explicitAiPhotoSrc && explicitAiPhotoSrc !== blueprintSrc
      ? explicitAiPhotoSrc
      : legacyRefSrc && legacyRefSrc !== blueprintSrc
        ? legacyRefSrc
        : '';

  const [logoPng, loadedBlueprint, rawSecondary] = await Promise.all([
    loadCircularLogoForPdf(logoSrc),
    loadImageForPdf(blueprintSrc),
    loadImageForPdf(secondarySrc),
  ]);
  const loadedSecondary =
    rawSecondary && rawSecondary.dataUrl !== loadedBlueprint?.dataUrl ? rawSecondary : null;
  const anyPhotoEmbedded = Boolean(loadedBlueprint || loadedSecondary);

  const orderIdLabel = order?.id ? (order.id.startsWith('#') ? order.id : `#${order.id}`) : spec.lockCode;
  const genStr = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  // ---------- 1. BRANDED HEADER WITH CIRCULAR LOGO + ONE MORE SCOOP ----------
  drawBrandedHeaderBand(doc, pageW, m, {
    logoPng,
    subtitle:
      audience === 'customer'
        ? 'OFFICIAL ORDER RECEIPT & CUSTOM CAKE DESIGN CONFIRMATION'
        : 'BESPOKE CAKE DESIGNER & KITCHEN SPECIFICATION SHEET',
    outletName,
    outletAddress,
    fssaiLine,
    rightTitle: orderIdLabel,
    pillText: `DESIGN: ${spec.lockCode}`,
    rightMeta: `Status: ${order?.status || spec.status} | ${genStr}`,
  });

  let y = 29.4;

  // ---------- 2. CUSTOMER / EVENT / DIETARY / VALUE BAR ----------
  doc.setFillColor(...PALETTE.cream);
  doc.setDrawColor(...PALETTE.border);
  doc.setLineWidth(0.32);
  doc.roundedRect(m, y, contentW, 15.2, 2.2, 2.2, 'FD');

  const colW = contentW / 4;
  const infoCols = [
    {
      label: 'CUSTOMER',
      value: sanitizeAscii(order?.customerName || spec.customerName || 'Guest Customer'),
      sub: sanitizeAscii(order?.customerPhone || spec.customerPhone || 'Phone not provided'),
    },
    {
      label: 'EVENT & SLOT',
      value: sanitizeAscii(spec.eventDate || 'TBD'),
      sub: sanitizeAscii(spec.eventSlot || 'Standard Slot'),
    },
    {
      label: 'DIETARY & TYPE',
      value: sanitizeAscii(spec.dietaryPreference || '100% Pure Veg - Eggless'),
      sub: sanitizeAscii(`${spec.occasion || 'Celebration'} | Qty: ${itemQty}`),
    },
    {
      label: billSummary ? 'ORDER TOTAL' : 'ORDER VALUE',
      value: fmtRs(billSummary?.total ?? itemUnitPrice ?? spec.estimatedTotal),
      sub: sanitizeAscii(
        order
          ? `${order.channel} | ${order.fulfillment.toUpperCase()} | ${billSummary?.paymentMethod || order.paymentMethod}`
          : `Source: ${spec.source}`
      ),
    },
  ];

  infoCols.forEach((col, i) => {
    const cx = m + i * colW;
    if (i > 0) {
      doc.setDrawColor(...PALETTE.softBorder);
      doc.line(cx, y + 2.2, cx, y + 13);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.7);
    doc.setTextColor(...PALETTE.berry);
    doc.text(col.label, cx + 2.8, y + 4.3);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.1);
    doc.setTextColor(...PALETTE.ink);
    doc.text(doc.splitTextToSize(col.value, colW - 5.6)[0] || col.value, cx + 2.8, y + 8.9);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(...PALETTE.muted);
    doc.text(doc.splitTextToSize(col.sub, colW - 5.6)[0] || col.sub, cx + 2.8, y + 12.6);
  });

  y += 17.4;

  // Compact delivery address strip
  if (order?.address) {
    doc.setFillColor(...PALETTE.white);
    doc.setDrawColor(...PALETTE.softBorder);
    doc.roundedRect(m, y, contentW, 5.6, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(...PALETTE.chocolate);
    doc.text('DELIVERY / ADDRESS:', m + 2.8, y + 3.8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...PALETTE.ink);
    const addrText = sanitizeAscii(order.address);
    doc.text(doc.splitTextToSize(addrText, contentW - 35)[0] || addrText, m + 31, y + 3.8);
    y += 7.8;
  }

  // Optional compact billing breakdown bar for customers (and orders with discounts/fees)
  if (billSummary) {
    doc.setFillColor(...PALETTE.warmBg);
    doc.setDrawColor(...PALETTE.gold);
    doc.setLineWidth(0.32);
    doc.roundedRect(m, y, contentW, 7.6, 1.6, 1.6, 'FD');
    const parts: string[] = [`Subtotal: ${fmtRs(billSummary.subtotal)}`];
    if ((billSummary.discountAmount ?? 0) > 0) {
      parts.push(
        `Promo${billSummary.promoCode ? ` (${sanitizeAscii(billSummary.promoCode)})` : ''}: -${fmtRs(billSummary.discountAmount)}`
      );
    }
    if ((billSummary.loyaltyDiscount ?? 0) > 0) {
      parts.push(`Points (${billSummary.pointsRedeemed ?? 0}): -${fmtRs(billSummary.loyaltyDiscount)}`);
    }
    if ((billSummary.packagingFee ?? 0) > 0) {
      parts.push(`Packing/Delivery: +${fmtRs(billSummary.packagingFee)}`);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.4);
    doc.setTextColor(...PALETTE.chocolate);
    doc.text(parts.join('   |   '), m + 3, y + 4.9);

    doc.setFontSize(7.2);
    doc.setTextColor(...PALETTE.green);
    const rightSummary = billSummary.earnedPoints
      ? `PAID/DUE: ${fmtRs(billSummary.total)}  (+${billSummary.earnedPoints} pts)`
      : `TOTAL: ${fmtRs(billSummary.total)}`;
    doc.text(rightSummary, pageW - m - 3, y + 4.9, { align: 'right' });
    y += 9.8;
  }

  // ---------- 3. HERO DESIGNER SHOWCASE (BIG PHOTO + BLUEPRINT & 3-TONE SWATCHES) ----------
  const heroH = billSummary ? 90 : 96;
  const heroGap = 4;
  const photoColW = 104;
  const rightColW = contentW - photoColW - heroGap; // 81mm
  const rightColX = m + photoColW + heroGap;

  // Left: Crisp 45° Hero 3D Studio Blueprint AND/OR Real Bakery Photo (side-by-side when both exist)
  const drawContainedImageCard = (
    cardX: number,
    cardY: number,
    cardW: number,
    cardH: number,
    titleText: string,
    badgeText: string,
    imgData: LoadedImageResult | null,
    bgRgb: Rgb,
    fallbackLine1: string,
    fallbackLine2?: string
  ) => {
    doc.setFillColor(...PALETTE.white);
    doc.setDrawColor(...PALETTE.border);
    doc.setLineWidth(0.35);
    doc.roundedRect(cardX, cardY, cardW, cardH, 2.8, 2.8, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(cardW < 60 ? 5.6 : 6.6);
    doc.setTextColor(...PALETTE.chocolate);
    doc.text(titleText, cardX + 2.8, cardY + 4.7);
    if (badgeText) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(cardW < 60 ? 5.0 : 5.9);
      doc.setTextColor(...PALETTE.green);
      doc.text(badgeText, cardX + cardW - 2.8, cardY + 4.7, { align: 'right' });
    }

    const boxX = cardX + 2.2;
    const boxY = cardY + 6.4;
    const boxW = cardW - 4.4;
    const boxH = cardH - 8.6;

    doc.setFillColor(...bgRgb);
    doc.roundedRect(boxX, boxY, boxW, boxH, 2, 2, 'F');

    if (imgData) {
      const ratio = Math.min(boxW / imgData.width, boxH / imgData.height);
      const drawW = imgData.width * ratio;
      const drawH = imgData.height * ratio;
      const dx = boxX + (boxW - drawW) / 2;
      const dy = boxY + (boxH - drawH) / 2;
      doc.addImage(imgData.dataUrl, imgData.format, dx, dy, drawW, drawH);
      doc.setDrawColor(...PALETTE.softBorder);
      doc.setLineWidth(0.22);
      doc.rect(dx, dy, drawW, drawH, 'S');
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(cardW < 60 ? 6.5 : 8.2);
      doc.setTextColor(...PALETTE.muted);
      doc.text(fallbackLine1, boxX + boxW / 2, boxY + boxH / 2 - 2, { align: 'center' });
      if (fallbackLine2) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(cardW < 60 ? 5.2 : 6.2);
        doc.text(fallbackLine2, boxX + boxW / 2, boxY + boxH / 2 + 3.2, { align: 'center' });
      }
    }
  };

  if (loadedBlueprint && loadedSecondary) {
    const dualGap = 3;
    const cardW = (photoColW - dualGap) / 2;
    const isAi = Boolean(explicitAiPhotoSrc && explicitAiPhotoSrc !== blueprintSrc);
    drawContainedImageCard(
      m,
      y,
      cardW,
      heroH,
      '45° 3D BLUEPRINT',
      'HERO',
      loadedBlueprint,
      [226, 214, 191] as Rgb,
      '3D Blueprint unavailable'
    );
    drawContainedImageCard(
      m + cardW + dualGap,
      y,
      cardW,
      heroH,
      isAi ? 'REAL BAKERY PHOTO' : 'REFERENCE PHOTO',
      isAi ? 'AI PHOTO' : 'REF',
      loadedSecondary,
      PALETTE.cream,
      'Photo blocked by CORS'
    );
  } else if (loadedBlueprint) {
    drawContainedImageCard(
      m,
      y,
      photoColW,
      heroH,
      '45° 3D STUDIO BLUEPRINT',
      'HIGH-RES PNG',
      loadedBlueprint,
      [226, 214, 191] as Rgb,
      '3D Blueprint unavailable'
    );
  } else if (loadedSecondary) {
    const isAi = Boolean(explicitAiPhotoSrc && explicitAiPhotoSrc !== blueprintSrc);
    drawContainedImageCard(
      m,
      y,
      photoColW,
      heroH,
      isAi ? 'AI REAL BAKERY PHOTO' : 'CUSTOMER REFERENCE PHOTO',
      'HIGH-RES EMBEDDED',
      loadedSecondary,
      PALETTE.cream,
      'Photo unavailable'
    );
  } else {
    const hasUnloadedUrl = Boolean(blueprintSrc || secondarySrc);
    drawContainedImageCard(
      m,
      y,
      photoColW,
      heroH,
      'CAKE DESIGN PREVIEW',
      hasUnloadedUrl ? 'URL ATTACHED' : '',
      null,
      PALETTE.cream,
      hasUnloadedUrl ? 'External photo blocked by CORS' : 'No reference photo uploaded',
      hasUnloadedUrl ? 'Open OMS Order Details to inspect original image' : undefined
    );
  }

  // Right Top: Vector Blueprint
  const bpH = billSummary ? 45.5 : 49.5;
  drawVectorCakeBlueprint(doc, rightColX, y, rightColW, bpH, spec);

  // Right Bottom: Exact 3-Tone Swatch Cards (zero truncation!)
  const swSectionY = y + bpH + 2.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(...PALETTE.chocolate);
  doc.text('EXACT 3-TONE COLOUR MIXING FORMULA', rightColX + 0.5, swSectionY + 2.3);

  const frostHex = (spec.frostingColorHex || '#FFF4E6').toUpperCase();
  const topHex = (spec.topAccentColorHex || spec.accentColorHex || '#C98A1A').toUpperCase();
  const bottomHex = (spec.bottomAccentColorHex || spec.accentColorHex || '#C98A1A').toUpperCase();
  const swatches = [
    { role: '1. OUTER FROSTING TONE', hex: frostHex, note: 'Main sponge cover & walls' },
    {
      role: '2. TOP DRIP & CROWN',
      hex: topHex,
      note: sanitizeAscii(`${spec.dripPlacement || 'Top Tier'} drip & top crown`),
    },
    {
      role: '3. BOTTOM BORDER PIPING',
      hex: bottomHex,
      note: sanitizeAscii(`${spec.bottomBorderStyle || 'Pearl Beading'} base trim`),
    },
  ];

  const swCardY0 = swSectionY + 3.9;
  const swCardGap = 1.8;
  const swCardH = (heroH - bpH - 2.5 - 3.9 - swCardGap * 2) / 3;

  swatches.forEach((sw, idx) => {
    const sy = swCardY0 + idx * (swCardH + swCardGap);
    const rgb = hexToRgb(sw.hex);
    doc.setFillColor(...PALETTE.white);
    doc.setDrawColor(...PALETTE.border);
    doc.setLineWidth(0.3);
    doc.roundedRect(rightColX, sy, rightColW, swCardH, 2, 2, 'FD');

    doc.setFillColor(...rgb);
    doc.setDrawColor(120, 108, 98);
    doc.setLineWidth(0.35);
    doc.circle(rightColX + 6.8, sy + swCardH / 2, Math.min(4.0, swCardH / 2 - 1.8), 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.4);
    doc.setTextColor(...PALETTE.berry);
    doc.text(sw.role, rightColX + 13, sy + 3.6);

    doc.setFont('courier', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(...PALETTE.ink);
    doc.text(sw.hex, rightColX + 13, sy + 7.4);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.7);
    doc.setTextColor(...PALETTE.muted);
    doc.text(`RGB(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`, rightColX + rightColW - 2.6, sy + 7.3, {
      align: 'right',
    });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.5);
    doc.setTextColor(...PALETTE.muted);
    doc.text(doc.splitTextToSize(sw.note, rightColW - 15.5)[0] || sw.note, rightColX + 13, sy + swCardH - 1.4);
  });

  y += heroH + 3.2;

  // ---------- 4. NAME PLAQUE / INSCRIPTION ----------
  doc.setFillColor(...PALETTE.warmBg);
  doc.setDrawColor(...PALETTE.gold);
  doc.setLineWidth(0.42);
  doc.roundedRect(m, y, contentW, 11.8, 2.2, 2.2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.9);
  doc.setTextColor(...PALETTE.amberInk);
  doc.text('NAME PLAQUE / INSCRIPTION (EXACT SPELLING CHECK)', m + 3.8, y + 3.9);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.8);
  doc.setTextColor(...PALETTE.chocolate);
  const plaqueText = sanitizeAscii(`"${spec.inscriptionText || 'No inscription requested'}"`);
  doc.text(doc.splitTextToSize(plaqueText, contentW - 58)[0] || plaqueText, m + 3.8, y + 9.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...PALETTE.berry);
  doc.text(sanitizeAscii(`Font Style: ${spec.inscriptionStyle || 'Classic Piping'}`), pageW - m - 3.8, y + 7.6, {
    align: 'right',
  });

  y += 14.5;

  // ---------- 5. CAKE STRUCTURE & DECORATION MATRIX ----------
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(...PALETTE.chocolate);
  doc.text('CAKE STRUCTURE & DECORATION SPECIFICATIONS', m, y + 2.5);
  y += 3.8;

  const matrixRows: Array<[string, string, string, string]> = [
    ['Cake Title', sanitizeAscii(spec.title), 'Weight / Size', sanitizeAscii(`${spec.weightKg} kg`)],
    ['Base Flavor', sanitizeAscii(spec.flavorName || 'Signature Artisanal'), 'Tier Structure', sanitizeAscii(`${spec.tiers} ${spec.tiers === 1 ? 'Tier' : 'Tiers'} (${spec.shape})`)],
    ['Drip Placement', sanitizeAscii(spec.dripPlacement || 'Top Tier Only'), 'Drip Style', sanitizeAscii(spec.dripStyle || 'Classic Glossy')],
    ['Top Crown Design', sanitizeAscii(spec.topBorderStyle || 'Pearls'), 'Bottom Border Trim', sanitizeAscii(spec.bottomBorderStyle || 'Pearl Beading')],
    ['Side Wall Texture', sanitizeAscii(spec.sideTexture || 'Smooth Velvet'), 'Surface Finish', sanitizeAscii(spec.surfaceFinish || 'Matte Satin')],
    ['Garnish Scatter', sanitizeAscii(spec.garnishScatter || 'None'), 'Dietary Standard', sanitizeAscii(spec.dietaryPreference || '100% Pure Veg - Eggless')],
  ];

  const rowH = 5.2;
  const labelW = 30;
  const valW = contentW / 2 - labelW;

  matrixRows.forEach((row, rIdx) => {
    const ry = y + rIdx * rowH;
    doc.setFillColor(...(rIdx % 2 === 0 ? PALETTE.white : PALETTE.cream));
    doc.setDrawColor(...PALETTE.softBorder);
    doc.setLineWidth(0.22);
    doc.rect(m, ry, contentW, rowH, 'FD');
    doc.line(m + contentW / 2, ry, m + contentW / 2, ry + rowH);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.4);
    doc.setTextColor(...PALETTE.muted);
    doc.text(row[0], m + 2.8, ry + 3.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.9);
    doc.setTextColor(...PALETTE.ink);
    doc.text(doc.splitTextToSize(row[1], valW - 3.5)[0] || row[1], m + labelW + 1, ry + 3.5);

    const rx = m + contentW / 2;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.4);
    doc.setTextColor(...PALETTE.muted);
    doc.text(row[2], rx + 2.8, ry + 3.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.9);
    doc.setTextColor(...PALETTE.ink);
    doc.text(doc.splitTextToSize(row[3], valW - 3.5)[0] || row[3], rx + labelW + 1, ry + 3.5);
  });

  y += matrixRows.length * rowH + 2.8;

  // ---------- 5B. ITEMIZED CAKE PRICE BREAKDOWN ----------
  if (Array.isArray(spec.priceBreakdown) && spec.priceBreakdown.length > 0) {
    const isSigPricing = typeof spec.signatureBasePrice === 'number';
    const pLines = spec.priceBreakdown.slice(0, 10);
    const colItems = Math.ceil(pLines.length / 2);
    const pbRowH = 4.1;
    const sigBannerOffset = isSigPricing ? 3.8 : 0;
    const pbBoxH = 5.4 + sigBannerOffset + colItems * pbRowH + 4.8;
    doc.setFillColor(...PALETTE.cream);
    doc.setDrawColor(...PALETTE.gold);
    doc.setLineWidth(0.28);
    doc.roundedRect(m, y, contentW, pbBoxH, 1.8, 1.8, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.0);
    doc.setTextColor(...PALETTE.chocolate);
    doc.text(
      isSigPricing ? 'SIGNATURE CAKE PRICING (BASE + EXTRAS)' : 'ITEMIZED CAKE PRICE BREAKDOWN',
      m + 3,
      y + 3.7
    );
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...PALETTE.green);
    doc.text(`TOTAL: ${fmtRs(spec.estimatedTotal)}`, pageW - m - 3, y + 3.7, { align: 'right' });

    if (isSigPricing && typeof spec.signatureBasePrice === 'number') {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.9);
      doc.setTextColor(...PALETTE.amberInk);
      const sigSummary = sanitizeAscii(
        `Base Cake (${spec.signatureBaseTitle || spec.title}): ${fmtRs(spec.signatureBasePrice)}   +   Extra Toppings & Customizations: +${fmtRs(spec.signatureExtrasTotal ?? 0)}`
      );
      doc.text(doc.splitTextToSize(sigSummary, contentW - 6)[0] || sigSummary, m + 3, y + 7.2);
    }

    const halfW = (contentW - 8) / 2;
    pLines.forEach((line, idx) => {
      const col = idx < colItems ? 0 : 1;
      const r = col === 0 ? idx : idx - colItems;
      const lx = m + 3 + col * (halfW + 2);
      const ly = y + 7.5 + sigBannerOffset + r * pbRowH;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.9);
      doc.setTextColor(...PALETTE.ink);
      const labelStr = sanitizeAscii(line.label + (line.detail ? ` (${line.detail})` : ''));
      doc.text(doc.splitTextToSize(labelStr, halfW - 18)[0] || labelStr, lx, ly);
      doc.setFont('helvetica', 'bold');
      const amtPrefix = isSigPricing && line.id !== 'signature-base' ? '+' : '';
      doc.text(`${amtPrefix}${fmtRs(line.amount)}`, lx + halfW, ly, { align: 'right' });
    });

    y += pbBoxH + 2.6;
  } else {
    y += 0.4;
  }

  // ---------- 6. INGREDIENT BRANDS & LAYER BUILD ----------
  const mats = Array.isArray(spec.materialsSnapshot) ? spec.materialsSnapshot : [];
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(...PALETTE.chocolate);
  doc.text(`INGREDIENT BRANDS & LAYER BUILD (${mats.length} ITEMS)`, m, y + 2.5);
  y += 3.8;

  doc.setFillColor(...PALETTE.chocolate);
  doc.rect(m, y, contentW, 5.0, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.1);
  doc.setTextColor(...PALETTE.white);
  doc.text('#', m + 3, y + 3.3);
  doc.text('INGREDIENT / LAYER', m + 12, y + 3.3);
  doc.text('BRAND SPECIFICATION', m + 92, y + 3.3);
  doc.text('TYPE', m + 158, y + 3.3);
  y += 5.0;

  const chefNotesLines = spec.chefNotes
    ? doc.splitTextToSize(sanitizeAscii(spec.chefNotes), contentW - 7)
    : [];
  const desiredNotesH = spec.chefNotes ? Math.max(14, Math.min(24, 7.0 + chefNotesLines.length * 3.6)) : 14;
  const maxPage1MatEndY = pageH - 21 - 3.2 - desiredNotesH - 2.8;
  const mRowH = 5.2;
  const maxFitRows = Math.max(1, Math.floor((maxPage1MatEndY - y) / mRowH));
  const page1Mats = mats.slice(0, maxFitRows);
  const overflowMats = mats.slice(maxFitRows);
  const overflowNotesLines = chefNotesLines.slice(4);
  const hasPage2 = overflowMats.length > 0 || overflowNotesLines.length > 0;
  const totalPages = hasPage2 ? 2 : 1;

  if (page1Mats.length === 0) {
    doc.setFillColor(...PALETTE.white);
    doc.setDrawColor(...PALETTE.softBorder);
    doc.rect(m, y, contentW, 6.8, 'FD');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(6.8);
    doc.setTextColor(...PALETTE.muted);
    doc.text('No ingredient brand snapshot attached for this design.', m + 4, y + 4.4);
    y += 6.8;
  } else {
    page1Mats.forEach((mat, idx) => {
      const ry = y + idx * mRowH;
      doc.setFillColor(...(idx % 2 === 0 ? PALETTE.white : PALETTE.cream));
      doc.setDrawColor(...PALETTE.softBorder);
      doc.setLineWidth(0.2);
      doc.rect(m, ry, contentW, mRowH, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.3);
      doc.setTextColor(...PALETTE.muted);
      doc.text(`${idx + 1}`, m + 3, ry + 3.5);

      const sRgb = hexToRgb(mat.swatchColor, [120, 72, 42]);
      doc.setFillColor(...sRgb);
      doc.setDrawColor(130, 118, 108);
      doc.setLineWidth(0.2);
      doc.circle(m + 9.2, ry + mRowH / 2, 1.35, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.7);
      doc.setTextColor(...PALETTE.ink);
      const nameStr = sanitizeAscii(mat.name);
      doc.text(doc.splitTextToSize(nameStr, 77)[0] || nameStr, m + 12.2, ry + 3.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(...PALETTE.chocolate);
      const brandStr = sanitizeAscii(mat.brandName || 'Chef Standard');
      doc.text(doc.splitTextToSize(brandStr, 63)[0] || brandStr, m + 92, ry + 3.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6);
      doc.setTextColor(...PALETTE.muted);
      doc.text(sanitizeAscii(mat.category || 'Layer').toUpperCase().slice(0, 18), m + 158, ry + 3.5);
    });
    y += page1Mats.length * mRowH;
  }

  if (overflowMats.length > 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(5.9);
    doc.setTextColor(...PALETTE.berry);
    doc.text(
      `Continued on Page 2 (+${overflowMats.length} additional layer(s) included in full)`,
      m + 2,
      y + 3.2
    );
    y += 3.8;
  }

  y += 2.8;

  // ---------- 7. CHEF / SPECIAL DESIGNER NOTES ----------
  const remainingNotesSpace = pageH - 21 - 3.2 - y;
  const notesBoxH = Math.max(13, Math.min(24, remainingNotesSpace));
  doc.setFillColor(...(spec.chefNotes ? PALETTE.amberBg : PALETTE.white));
  doc.setDrawColor(...(spec.chefNotes ? PALETTE.amberBorder : PALETTE.border));
  doc.setLineWidth(0.32);
  doc.roundedRect(m, y, contentW, notesBoxH, 2.2, 2.2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(...(spec.chefNotes ? PALETTE.amberInk : PALETTE.chocolate));
  doc.text(
    audience === 'customer'
      ? 'YOUR SPECIAL DESIGN INSTRUCTIONS'
      : 'CHEF INSTRUCTIONS & SPECIAL DESIGNER NOTES',
    m + 3.5,
    y + 4.3
  );

  if (spec.chefNotes) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...PALETTE.ink);
    doc.text(chefNotesLines.slice(0, 4), m + 3.5, y + 8.6);
    if (overflowNotesLines.length > 0) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(5.8);
      doc.setTextColor(...PALETTE.amberInk);
      doc.text('(Full note continues on Page 2)', pageW - m - 3.5, y + 4.3, { align: 'right' });
    }
  } else {
    doc.setDrawColor(...PALETTE.softBorder);
    doc.setLineWidth(0.2);
    doc.line(m + 3.5, y + 8.8, pageW - m - 3.5, y + 8.8);
    if (notesBoxH > 15) {
      doc.line(m + 3.5, y + 13.4, pageW - m - 3.5, y + 13.4);
    }
  }

  drawFooterBar(doc, pageW, pageH, m, contentW, orderIdLabel, 1, totalPages, audience, true);

  // ---------- OPTIONAL PAGE 2 ----------
  if (hasPage2) {
    doc.addPage();
    drawBrandedHeaderBand(doc, pageW, m, {
      logoPng,
      subtitle: 'CONTINUED SPECIFICATION & EXTENDED NOTES',
      outletName,
      outletAddress,
      fssaiLine,
      rightTitle: orderIdLabel,
      pillText: `DESIGN: ${spec.lockCode}`,
      rightMeta: 'Page 2 Continuation',
    });

    let py = 32;
    if (overflowMats.length > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...PALETTE.chocolate);
      doc.text(`ADDITIONAL INGREDIENT BRANDS & LAYERS (${overflowMats.length})`, m, py);
      py += 4;

      doc.setFillColor(...PALETTE.chocolate);
      doc.rect(m, py, contentW, 6, 'F');
      doc.setFontSize(6.5);
      doc.setTextColor(...PALETTE.white);
      doc.text('#', m + 3, py + 4);
      doc.text('INGREDIENT / LAYER', m + 12, py + 4);
      doc.text('BRAND SPECIFICATION', m + 92, py + 4);
      doc.text('TYPE', m + 158, py + 4);
      py += 6;

      overflowMats.forEach((mat, idx) => {
        const globalNum = maxFitRows + idx + 1;
        doc.setFillColor(...(idx % 2 === 0 ? PALETTE.white : PALETTE.cream));
        doc.setDrawColor(...PALETTE.softBorder);
        doc.rect(m, py, contentW, 6.4, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.8);
        doc.setTextColor(...PALETTE.muted);
        doc.text(`${globalNum}`, m + 3, py + 4.2);

        const sRgb = hexToRgb(mat.swatchColor, [120, 72, 42]);
        doc.setFillColor(...sRgb);
        doc.circle(m + 9.2, py + 3.2, 1.4, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.2);
        doc.setTextColor(...PALETTE.ink);
        doc.text(doc.splitTextToSize(sanitizeAscii(mat.name), 77)[0] || '', m + 12.2, py + 4.2);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(...PALETTE.chocolate);
        doc.text(doc.splitTextToSize(sanitizeAscii(mat.brandName || 'Chef Standard'), 63)[0] || '', m + 92, py + 4.2);
        doc.setFontSize(6.4);
        doc.setTextColor(...PALETTE.muted);
        doc.text(sanitizeAscii(mat.category || 'Layer').toUpperCase(), m + 158, py + 4.2);
        py += 6.4;
      });
      py += 6;
    }

    if (overflowNotesLines.length > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...PALETTE.amberInk);
      doc.text('FULL EXTENDED INSTRUCTIONS', m, py);
      py += 4;
      const boxH = Math.max(20, overflowNotesLines.length * 4.5 + 8);
      doc.setFillColor(...PALETTE.amberBg);
      doc.setDrawColor(...PALETTE.amberBorder);
      doc.roundedRect(m, py, contentW, boxH, 2.2, 2.2, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...PALETTE.ink);
      doc.text(overflowNotesLines, m + 4, py + 6.5);
    }

    drawFooterBar(doc, pageW, pageH, m, contentW, orderIdLabel, 2, totalPages, audience, false);
  }

  const cleanOrder = (order?.id || spec.lockCode || 'SPEC').replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanCode = (spec.lockCode || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const fileName =
    cleanOrder && cleanCode && cleanOrder !== cleanCode
      ? `OneMoreScoop-Cake-${cleanOrder}-${cleanCode}-A4.pdf`
      : `OneMoreScoop-Cake-${cleanCode || cleanOrder}-A4.pdf`;

  doc.save(fileName);
  return { ok: true, photoEmbedded: anyPhotoEmbedded, fileName, pages: totalPages };
}

/**
 * Generates a crisp branded 1-page A4 Customer Bill PDF for ANY storefront order
 * (menu items, decor, gifts, or custom cakes without a resolved spec object).
 */
export async function downloadCustomerOrderBillA4Pdf(
  orderRec: OrderRecord,
  options: { outlet?: Outlet; settings?: Partial<StoreSettings> } = {}
): Promise<string> {
  const { outlet, settings } = options;
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = 210;
  const pageH = 297;
  const m = 12;
  const contentW = pageW - m * 2;
  const orderIdLabel = orderRec.id.startsWith('#') ? orderRec.id : `#${orderRec.id}`;
  const outletName = outlet?.name || 'Renukoot Flagship (Hindalco Mall)';
  const outletAddress = outlet?.address || 'Shop No.2 Hindalco Shopping Mall, Renukoot, Sonbhadra, UP 231217';
  const fssaiLine =
    [
      settings?.fssaiNo ? `FSSAI: ${settings.fssaiNo}` : '',
      settings?.gstin ? `GSTIN: ${settings.gstin}` : '',
      outlet?.phone ? `Tel: ${outlet.phone}` : '',
    ]
      .filter(Boolean)
      .join('  |  ') || '100% Pure Veg Eggless Artisanal Patisserie';

  const logoSrc = resolveSlotLogoSrc(settings?.theme, 'pdfReports');
  const logoPng = await loadCircularLogoForPdf(logoSrc);
  const placedStr = new Date(orderRec.createdAt || Date.now()).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  drawBrandedHeaderBand(doc, pageW, m, {
    logoPng,
    subtitle: 'OFFICIAL CUSTOMER A4 ORDER BILL & TAX RECEIPT',
    outletName,
    outletAddress,
    fssaiLine,
    rightTitle: orderIdLabel,
    pillText: `${orderRec.paymentMethod.toUpperCase()} | ${orderRec.fulfillment.toUpperCase()}`,
    rightMeta: `Placed: ${placedStr}`,
  });

  let y = 32;

  // Customer info strip
  doc.setFillColor(...PALETTE.cream);
  doc.setDrawColor(...PALETTE.border);
  doc.roundedRect(m, y, contentW, 20, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(...PALETTE.berry);
  doc.text('BILLED TO', m + 4, y + 5.5);
  doc.text('ORDER DETAILS', m + contentW / 2 + 4, y + 5.5);

  doc.setFontSize(9.2);
  doc.setTextColor(...PALETTE.ink);
  doc.text(sanitizeAscii(orderRec.customerName || 'Valued Guest'), m + 4, y + 11.2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...PALETTE.muted);
  doc.text(sanitizeAscii(orderRec.customerPhone || ''), m + 4, y + 15.8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...PALETTE.ink);
  doc.text(
    sanitizeAscii(`${orderRec.fulfillment === 'pickup' ? 'Flagship Pickup' : 'Chilled Delivery'} | Status: ${orderRec.status || 'Confirmed'}`),
    m + contentW / 2 + 4,
    y + 11.2
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...PALETTE.muted);
  const addrLines = doc.splitTextToSize(sanitizeAscii(orderRec.address || ''), contentW / 2 - 8);
  doc.text(addrLines[0] || '', m + contentW / 2 + 4, y + 15.8);

  y += 26;

  // Itemized Table Header
  doc.setFillColor(...PALETTE.chocolate);
  doc.rect(m, y, contentW, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...PALETTE.white);
  doc.text('#', m + 3, y + 4.7);
  doc.text('ITEM & CUSTOMIZATION DETAILS', m + 11, y + 4.7);
  doc.text('QTY', m + 132, y + 4.7, { align: 'right' });
  doc.text('PRICE', m + 157, y + 4.7, { align: 'right' });
  doc.text('AMOUNT', m + contentW - 3, y + 4.7, { align: 'right' });
  y += 7;

  orderRec.items.forEach((item, idx) => {
    const noteLines = item.giftNote
      ? doc.splitTextToSize(sanitizeAscii(`Note: ${item.giftNote}`), 108)
      : [];
    const subLines = item.selectedVariant?.label && item.selectedVariant.label !== 'Standard'
      ? [sanitizeAscii(item.selectedVariant.label)]
      : [];
    const totalLines = 1 + subLines.length + noteLines.length;
    const rh = Math.max(9.5, 5.5 + totalLines * 3.8);

    if (y + rh > pageH - 65) {
      doc.addPage();
      y = 20;
    }

    doc.setFillColor(...(idx % 2 === 0 ? PALETTE.white : PALETTE.cream));
    doc.setDrawColor(...PALETTE.softBorder);
    doc.rect(m, y, contentW, rh, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...PALETTE.muted);
    doc.text(`${idx + 1}`, m + 3, y + 5.2);

    doc.setTextColor(...PALETTE.ink);
    doc.text(doc.splitTextToSize(sanitizeAscii(item.name), 108)[0] || '', m + 11, y + 5.2);

    let ly = y + 8.9;
    if (subLines.length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.6);
      doc.setTextColor(...PALETTE.muted);
      doc.text(subLines[0], m + 11, ly);
      ly += 3.5;
    }
    if (noteLines.length > 0) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(6.6);
      doc.setTextColor(...PALETTE.berry);
      doc.text(noteLines, m + 11, ly);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(...PALETTE.ink);
    doc.text(`${item.qty}`, m + 132, y + 5.2, { align: 'right' });
    doc.text(fmtRs(item.unitPrice), m + 157, y + 5.2, { align: 'right' });
    doc.text(fmtRs(item.unitPrice * item.qty), m + contentW - 3, y + 5.2, { align: 'right' });
    y += rh;
  });

  y += 6;

  // Totals Summary Box
  const sumW = 86;
  const sumX = m + contentW - sumW;
  const rows: Array<{ label: string; value: string; color?: Rgb; bold?: boolean }> = [
    { label: 'Subtotal', value: fmtRs(orderRec.subtotal) },
  ];
  if (orderRec.discountAmount > 0) {
    rows.push({
      label: `Promo Savings ${orderRec.promoCode ? `(${orderRec.promoCode})` : ''}`,
      value: `-${fmtRs(orderRec.discountAmount)}`,
      color: PALETTE.green,
    });
  }
  if ((orderRec.loyaltyDiscount ?? 0) > 0) {
    rows.push({
      label: `Scoop Points Redeemed (${orderRec.pointsRedeemed ?? 0} pts)`,
      value: `-${fmtRs(orderRec.loyaltyDiscount)}`,
      color: PALETTE.green,
    });
  }
  rows.push({
    label: orderRec.fulfillment === 'pickup' ? 'Chilled Carry Packing' : 'Dry-Ice Delivery Fee',
    value: fmtRs(orderRec.packagingFee),
  });

  doc.setFillColor(...PALETTE.warmBg);
  doc.setDrawColor(...PALETTE.border);
  doc.roundedRect(sumX, y, sumW, rows.length * 6.5 + 14, 2.5, 2.5, 'FD');

  let sy = y + 5.5;
  rows.forEach((r) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(...(r.color || PALETTE.muted));
    doc.text(sanitizeAscii(r.label), sumX + 4, sy);
    doc.setFont('helvetica', 'bold');
    doc.text(r.value, sumX + sumW - 4, sy, { align: 'right' });
    sy += 6.5;
  });

  doc.setDrawColor(...PALETTE.gold);
  doc.line(sumX + 4, sy - 1.5, sumX + sumW - 4, sy - 1.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...PALETTE.chocolate);
  doc.text(`Total (${orderRec.paymentMethod})`, sumX + 4, sy + 4.5);
  doc.text(fmtRs(orderRec.total), sumX + sumW - 4, sy + 4.5, { align: 'right' });

  const earnedPts = orderRec.status !== 'Cancelled' ? calculateEarnedPoints(orderRec.total, settings) : 0;
  if (earnedPts > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...PALETTE.green);
    doc.text(`Scoop Club Points Earned: +${earnedPts} pts`, m, y + 6.5);
  }

  drawFooterBar(doc, pageW, pageH, m, contentW, orderIdLabel, 1, 1, 'customer', true);

  const cleanId = orderRec.id.replace(/[^a-zA-Z0-9_-]/g, '');
  const fileName = `OneMoreScoop-Bill-${cleanId}-A4.pdf`;
  doc.save(fileName);
  return fileName;
}
