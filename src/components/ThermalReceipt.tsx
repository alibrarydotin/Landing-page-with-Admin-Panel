import { jsPDF } from 'jspdf';
import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { STITCH_LOGO_URL } from '../data/seedData';
import { OrderStatus, Outlet, PrinterProfile, StoreSettings } from '../types/oms';
import { resolveSlotLogoInfo } from '../utils/logoResolver';
import { getCalendarOccasionStatus } from '../utils/occasionCalendar';
import { buildUpiPaymentUri, encodeCode128B, generateThermalQrDataUrl } from '../utils/thermalCodes';

export interface ReceiptLineItem {
  sku: string;
  name: string;
  addonName?: string;
  qty: number;
  unitPrice: number;
}

export interface ThermalReceiptData {
  billNo: string;
  dateTime: string;
  cashierName: string;
  customerName: string;
  customerPhone?: string;
  paymentMethod: 'UPI' | 'Card' | 'Cash' | 'Online Paid';
  channel: string;
  items: ReceiptLineItem[];
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  pointsRedeemed?: number;
  loyaltyDiscount?: number;
  gstRatePercent: number;
  gstAmount: number;
  grandTotal: number;
  pointsEarned: number;
  upiQrDataUrl?: string;
  feedbackQrDataUrl?: string;
  status?: OrderStatus;
  isReprint?: boolean;
  reprintCount?: number;
  cancelledAt?: string;
  cancelledBy?: string;
  cancelReason?: string;
  lastEditedAt?: string;
  lastEditedBy?: string;
}

interface ThermalReceiptProps {
  receipt: ThermalReceiptData;
  outlet: Outlet;
  settings: StoreSettings;
  printerProfile: PrinterProfile;
  mode?: 'invoice' | 'kot';
  isPrintTarget?: boolean;
}

export function Code128Svg({
  value,
  height = 44,
  compact = false,
}: {
  value: string;
  height?: number;
  compact?: boolean;
}) {
  const encoded = useMemo(() => encodeCode128B(value), [value]);
  return (
    <div className="flex flex-col items-center w-full">
      <svg
        viewBox={`0 0 ${encoded.totalModules} ${height}`}
        className="w-full max-w-full"
        style={{ height: compact ? '34px' : '44px' }}
        preserveAspectRatio="none"
        shapeRendering="crispEdges"
        role="img"
        aria-label={`Invoice Barcode ${encoded.encodedText}`}
      >
        <rect x="0" y="0" width={encoded.totalModules} height={height} fill="#FFFFFF" />
        {encoded.bars.map((bar, idx) => (
          <rect
            key={idx}
            x={bar.x}
            y="0"
            width={bar.width}
            height={height}
            fill="#000000"
          />
        ))}
      </svg>
      <span
        className="font-mono tracking-[0.22em] text-black font-semibold mt-0.5 tabular-nums"
        style={{ fontSize: compact ? '9px' : '10.5px' }}
      >
        *{encoded.encodedText}*
      </span>
    </div>
  );
}

function ThermalUpiLogo({
  size = 'md',
}: {
  size?: 'sm' | 'md' | 'lg';
}) {
  const heightPx = size === 'sm' ? 26 : size === 'lg' ? 40 : 34;
  return (
    <div className="flex flex-col items-center justify-center">
      <svg
        viewBox="0 0 180 54"
        style={{ height: `${heightPx}px`, width: 'auto' }}
        role="img"
        aria-label="UPI Unified Payments Interface Logo"
      >
        {/* Outer clean pill frame for crisp thermal contrast */}
        <rect
          x="2"
          y="2"
          width="176"
          height="50"
          rx="8"
          fill="#FFFFFF"
          stroke="#000000"
          strokeWidth="2.5"
        />
        {/* Bold Geometric UPI Wordmark */}
        <text
          x="18"
          y="36"
          fill="#000000"
          fontFamily="Arial, Helvetica, sans-serif"
          fontWeight="900"
          fontStyle="italic"
          fontSize="31"
          letterSpacing="2"
        >
          UPI
        </text>
        {/* Signature Double Chevron Arrows */}
        <polygon points="104,11 124,27 104,43 112,27" fill="#000000" />
        <polygon
          points="121,11 141,27 121,43 129,27"
          fill="#FFFFFF"
          stroke="#000000"
          strokeWidth="2.5"
        />
        {/* Sub-label */}
        <text
          x="146"
          y="24"
          fill="#000000"
          fontFamily="Arial, Helvetica, sans-serif"
          fontWeight="800"
          fontSize="8.5"
        >
          SCAN
        </text>
        <text
          x="146"
          y="36"
          fill="#000000"
          fontFamily="Arial, Helvetica, sans-serif"
          fontWeight="800"
          fontSize="8.5"
        >
          &amp; PAY
        </text>
      </svg>
    </div>
  );
}

function sanitizePdfAscii(raw: string): string {
  return raw
    .replace(/₹/g, 'Rs. ')
    .replace(/[–—]/g, '-')
    .replace(/·/g, '|')
    .replace(/•/g, '-')
    .replace(/♥/g, '<3')
    .replace(/★/g, '*')
    .replace(/×/g, 'x')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const PDF_BRAND = {
  chocolate: [65, 25, 2] as [number, number, number],
  berry: [165, 55, 79] as [number, number, number],
  peach: [254, 182, 147] as [number, number, number],
  cream: [250, 243, 234] as [number, number, number],
  blush: [255, 244, 238] as [number, number, number],
  border: [215, 194, 185] as [number, number, number],
  ink: [37, 22, 14] as [number, number, number],
  muted: [108, 86, 72] as [number, number, number],
  white: [255, 255, 255] as [number, number, number],
};

const cachedReceiptLogoByUrl = new Map<string, string>();

function drawReceiptFallbackLogoDataUrl(): string {
  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = 240;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(120, 120, 116, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#411902';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(120, 120, 108, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#A5374F';
  ctx.beginPath();
  ctx.arc(120, 82, 34, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#E5A95C';
  ctx.beginPath();
  ctx.moveTo(92, 110);
  ctx.lineTo(148, 110);
  ctx.lineTo(120, 186);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#411902';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('OMS', 120, 214);

  return canvas.toDataURL('image/png');
}

async function loadReceiptLogoDataUrl(
  customLogoUrl?: string,
  shape: 'circle' | 'rounded' | 'square' = 'circle'
): Promise<string> {
  const baseUrl = (customLogoUrl || '').trim() || STITCH_LOGO_URL;
  const cacheKey = `${baseUrl}::${shape}`;
  const cached = cachedReceiptLogoByUrl.get(cacheKey);
  if (cached) return cached;

  const candidates = [
    customLogoUrl,
    STITCH_LOGO_URL,
    '/assets/aistudio/Circular_One_More_Scoop_Logo_72ecf2f7.png',
  ].filter(Boolean) as string[];

  for (const url of candidates) {
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const img = new Image();
        if (url.startsWith('http')) {
          img.crossOrigin = 'anonymous';
        }
        const timer = window.setTimeout(() => reject(new Error('timeout')), 3000);
        img.onload = () => {
          window.clearTimeout(timer);
          try {
            const size = 300;
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');
            if (!ctx) return reject(new Error('no-ctx'));

            if (shape === 'circle') {
              const c = size / 2;
              const r = size / 2 - 2;
              ctx.fillStyle = '#FFFFFF';
              ctx.beginPath();
              ctx.arc(c, c, r, 0, Math.PI * 2);
              ctx.fill();

              ctx.save();
              ctx.beginPath();
              ctx.arc(c, c, r - 1, 0, Math.PI * 2);
              ctx.clip();

              // Tight edge-to-edge circular fill with zero double-ring gap
              const scale = Math.max(size / img.width, size / img.height) * 1.04;
              const dw = img.width * scale;
              const dh = img.height * scale;
              ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);
              ctx.restore();
            } else {
              ctx.fillStyle = '#FFFFFF';
              ctx.fillRect(0, 0, size, size);
              const pad = 16;
              const scale = Math.min((size - pad * 2) / img.width, (size - pad * 2) / img.height);
              const dw = img.width * scale;
              const dh = img.height * scale;
              ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);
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
        cachedReceiptLogoByUrl.set(cacheKey, dataUrl);
        return dataUrl;
      }
    } catch {
      // Try next candidate
    }
  }

  const fallback = drawReceiptFallbackLogoDataUrl();
  cachedReceiptLogoByUrl.set(cacheKey, fallback);
  return fallback;
}

function drawPdfUpiLogoBadge(
  doc: jsPDF,
  centerX: number,
  topY: number,
  badgeW: number,
  badgeH: number,
  accentColor: [number, number, number] = PDF_BRAND.berry
) {
  const badgeX = centerX - badgeW / 2;
  doc.setDrawColor(...PDF_BRAND.chocolate);
  doc.setFillColor(...PDF_BRAND.white);
  doc.setLineWidth(0.5);
  doc.roundedRect(badgeX, topY, badgeW, badgeH, 1.8, 1.8, 'FD');

  doc.setTextColor(...PDF_BRAND.chocolate);
  doc.setFont('helvetica', 'boldoblique');
  doc.setFontSize(badgeH * 1.38);
  doc.text('UPI', badgeX + badgeW * 0.27, topY + badgeH * 0.72, { align: 'center' });

  const ax = badgeX + badgeW * 0.5;
  const ayTop = topY + badgeH * 0.22;
  const ayMid = topY + badgeH * 0.5;
  const ayBot = topY + badgeH * 0.78;
  const step = badgeW * 0.095;
  doc.setFillColor(...PDF_BRAND.chocolate);
  doc.triangle(ax, ayTop, ax + step, ayMid, ax, ayBot, 'F');
  doc.setFillColor(...accentColor);
  doc.triangle(ax + step * 0.85, ayTop, ax + step * 1.85, ayMid, ax + step * 0.85, ayBot, 'F');

  doc.setTextColor(...PDF_BRAND.chocolate);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(badgeH * 0.54);
  doc.text('PAY', badgeX + badgeW * 0.83, topY + badgeH * 0.65, { align: 'center' });
}

function drawPdfQuoteBanner(
  doc: jsPDF,
  quote: string,
  margin: number,
  contentW: number,
  topY: number,
  fontSizePt: number,
  lineHeightMm: number,
  padX: number,
  padY: number
): number {
  const cleanQuote = sanitizePdfAscii(quote);
  if (!cleanQuote) return topY;

  // CRITICAL: Always set font & fontSize BEFORE calling splitTextToSize so wrapping matches exact glyph width
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(fontSizePt);
  const innerW = Math.max(20, contentW - padX * 2);
  const lines = doc.splitTextToSize(cleanQuote, innerW) as string[];
  const textBlockH = lines.length * lineHeightMm;
  const boxH = textBlockH + padY * 2;
  const centerX = margin + contentW / 2;

  doc.setFillColor(...PDF_BRAND.blush);
  doc.setDrawColor(...PDF_BRAND.berry);
  doc.setLineWidth(0.42);
  doc.roundedRect(margin, topY, contentW, boxH, 2.2, 2.2, 'FD');

  // Subtle decorative side accent bars
  doc.setFillColor(...PDF_BRAND.berry);
  doc.roundedRect(margin + 1.2, topY + 1.5, 1.1, boxH - 3, 0.5, 0.5, 'F');
  doc.roundedRect(margin + contentW - 2.3, topY + 1.5, 1.1, boxH - 3, 0.5, 0.5, 'F');

  doc.setTextColor(...PDF_BRAND.chocolate);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(fontSizePt);

  // Draw centered lines one by one vertically balanced inside box
  const firstBaselineY = topY + padY + lineHeightMm * 0.74;
  lines.forEach((ln, idx) => {
    doc.text(ln, centerX, firstBaselineY + idx * lineHeightMm, { align: 'center' });
  });

  return topY + boxH;
}

export interface ThermalPdfArtifact {
  blob: Blob;
  file: File;
  filename: string;
  save: () => void;
}

export function downloadPdfBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export async function buildThermalReceiptPdfArtifact(params: {
  receipt: ThermalReceiptData;
  outlet: Outlet;
  settings: StoreSettings;
  printerProfile: PrinterProfile;
  mode: 'invoice' | 'kot';
}): Promise<ThermalPdfArtifact> {
  const { receipt, outlet, settings, printerProfile, mode } = params;
  const is58 = printerProfile === '58mm-compact';
  const isA4 = printerProfile === 'a4-invoice';

  const upiId = settings.upiId?.trim() || 'onemorescoop.renukoot@upi';
  const upiPayeeName = settings.upiPayeeName?.trim() || 'One More Scoop';
  const gstin = settings.gstin?.trim() || '09AAACO1289F1Z5';
  const fssaiNo = settings.fssaiNo?.trim() || '12724055000482';
  const { resolvedBillQuote } = getCalendarOccasionStatus(settings);

  const qrPayload =
    mode === 'kot'
      ? `OMS-KOT|${receipt.billNo}|${outlet.code}|ITEMS:${receipt.items.reduce((s, i) => s + i.qty, 0)}`
      : buildUpiPaymentUri({
          upiId,
          payeeName: upiPayeeName,
          amount: receipt.grandTotal,
          billNo: receipt.billNo,
        });

  const resolvedBillLogo = resolveSlotLogoInfo(settings.theme, 'thermalBills');
  const [upiQr, logoDataUrl] = await Promise.all([
    generateThermalQrDataUrl(qrPayload, 240),
    loadReceiptLogoDataUrl(resolvedBillLogo.src, resolvedBillLogo.shape),
  ]);

  const cleanBarcodeId = receipt.billNo.replace(/^#/, '');
  const encoded = encodeCode128B(cleanBarcodeId);
  const totalQty = receipt.items.reduce((s, i) => s + i.qty, 0);
  const taxable = Math.max(
    0,
    receipt.subtotal - receipt.discountAmount - (receipt.loyaltyDiscount ?? 0)
  );
  const halfGst = (receipt.gstRatePercent / 2).toFixed(1).replace(/\.0$/, '');
  const cgst = Number((receipt.gstAmount / 2).toFixed(2));
  const sgst = Number((receipt.gstAmount - cgst).toFixed(2));

  if (isA4) {
    // =========================================================================
    // EXECUTIVE A4 LUXURY TAX INVOICE PDF (Boutique Artisanal Patisserie)
    // =========================================================================
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const pageW = 210;
    const pageH = 297;
    const margin = 14;
    const contentW = pageW - margin * 2; // 182mm
    const centerX = pageW / 2;

    // Subtle cream outer page frame accent bar at very top
    doc.setFillColor(...PDF_BRAND.chocolate);
    doc.rect(0, 0, pageW, 3.2, 'F');

    // Hero Brand Header Card
    const headerY = 10;
    const headerH = 35;
    doc.setFillColor(...PDF_BRAND.chocolate);
    doc.roundedRect(margin, headerY, contentW, headerH, 3.2, 3.2, 'F');

    // Peach bottom accent stripe inside hero header
    doc.setFillColor(...PDF_BRAND.peach);
    doc.rect(margin + 3, headerY + headerH - 1.3, contentW - 6, 1.3, 'F');

    // Circular Seal Logo
    if (logoDataUrl) {
      doc.addImage(logoDataUrl, 'PNG', margin + 5, headerY + 5.5, 23, 23);
    }

    // Left Brand Identity
    const brandTextX = margin + 33;
    doc.setTextColor(...PDF_BRAND.white);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17.5);
    doc.text(sanitizePdfAscii(upiPayeeName).toUpperCase(), brandTextX, headerY + 12.5);

    doc.setTextColor(...PDF_BRAND.peach);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('ARTISANAL GELATO  |  CAFE  |  CELEBRATIONS', brandTextX, headerY + 17.5);

    doc.setTextColor(...PDF_BRAND.cream);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    const outletAddr = sanitizePdfAscii(`${outlet.name} - ${outlet.address}`);
    const outletWrapped = doc.splitTextToSize(outletAddr, 88) as string[];
    doc.text(outletWrapped.slice(0, 2), brandTextX, headerY + 22.8);
    doc.text(sanitizePdfAscii(`Ph: ${outlet.phone}`), brandTextX, headerY + 30.2);

    // Right Document Pill & Compliance
    const pillW = 54;
    const pillX = margin + contentW - pillW - 5;
    doc.setFillColor(...PDF_BRAND.berry);
    doc.roundedRect(pillX, headerY + 5.5, pillW, 7.5, 2, 2, 'F');
    doc.setTextColor(...PDF_BRAND.white);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(
      receipt.status === 'Cancelled'
        ? 'CANCELLED BILL'
        : mode === 'kot'
          ? 'KITCHEN ORDER TICKET'
          : receipt.isReprint
            ? 'TAX INVOICE (REPRINT)'
            : 'TAX INVOICE',
      pillX + pillW / 2,
      headerY + 10.6,
      { align: 'center' }
    );

    doc.setFont('courier', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...PDF_BRAND.white);
    doc.text(sanitizePdfAscii(receipt.billNo), margin + contentW - 5, headerY + 18.2, {
      align: 'right',
    });

    if (mode === 'invoice') {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(...PDF_BRAND.cream);
      doc.text(sanitizePdfAscii(`GSTIN: ${gstin}`), margin + contentW - 5, headerY + 24, {
        align: 'right',
      });
      doc.text(sanitizePdfAscii(`FSSAI Lic: ${fssaiNo}`), margin + contentW - 5, headerY + 28.8, {
        align: 'right',
      });
    }

    // 2-Column Metadata Cards (Guest Info + Invoice Info)
    let y = headerY + headerH + 6;
    const cardGap = 5;
    const metaCardW = (contentW - cardGap) / 2;
    const metaCardH = 24;

    // Left Card: Billed To / Guest
    doc.setFillColor(...PDF_BRAND.cream);
    doc.setDrawColor(...PDF_BRAND.border);
    doc.setLineWidth(0.35);
    doc.roundedRect(margin, y, metaCardW, metaCardH, 2.2, 2.2, 'FD');

    doc.setTextColor(...PDF_BRAND.berry);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text('BILLED TO / GUEST', margin + 4, y + 5.5);

    doc.setTextColor(...PDF_BRAND.ink);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(sanitizePdfAscii(receipt.customerName).slice(0, 34), margin + 4, y + 11.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...PDF_BRAND.muted);
    doc.text(
      sanitizePdfAscii(
        receipt.customerPhone ? `Mobile: ${receipt.customerPhone}` : 'Walk-in Counter Guest'
      ),
      margin + 4,
      y + 16.2
    );
    doc.text(sanitizePdfAscii(`Channel: ${receipt.channel}`), margin + 4, y + 20.8);

    // Right Card: Invoice & Counter Info
    const rightMetaX = margin + metaCardW + cardGap;
    doc.setFillColor(...PDF_BRAND.cream);
    doc.roundedRect(rightMetaX, y, metaCardW, metaCardH, 2.2, 2.2, 'FD');

    doc.setTextColor(...PDF_BRAND.berry);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text('INVOICE & PAYMENT SUMMARY', rightMetaX + 4, y + 5.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...PDF_BRAND.ink);
    doc.text(sanitizePdfAscii(`Date: ${receipt.dateTime}`), rightMetaX + 4, y + 11.2);
    doc.text(
      sanitizePdfAscii(`Cashier: ${receipt.cashierName}`),
      rightMetaX + 4,
      y + 16.2
    );
    doc.setFont('helvetica', 'bold');
    doc.text(
      sanitizePdfAscii(`Payment Mode: ${receipt.paymentMethod}`),
      rightMetaX + 4,
      y + 20.8
    );

    y += metaCardH + 6;

    if (receipt.status === 'Cancelled') {
      doc.setFillColor(254, 242, 242);
      doc.setDrawColor(185, 28, 28);
      doc.setLineWidth(0.4);
      doc.roundedRect(margin, y, contentW, 11, 1.8, 1.8, 'FD');
      doc.setTextColor(153, 27, 27);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.text(
        sanitizePdfAscii(
          `BILL CANCELLED${receipt.cancelledBy ? ` BY ${receipt.cancelledBy}` : ''}${
            receipt.cancelledAt ? ` (${receipt.cancelledAt})` : ''
          }`
        ),
        margin + 4,
        y + 4.5
      );
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      doc.text(
        sanitizePdfAscii(`Audit Reason: ${receipt.cancelReason || 'Cancelled by Store Owner'}`).slice(0, 95),
        margin + 4,
        y + 8.8
      );
      y += 14;
    } else if (receipt.lastEditedAt) {
      doc.setFillColor(...PDF_BRAND.cream);
      doc.setDrawColor(...PDF_BRAND.border);
      doc.setLineWidth(0.3);
      doc.roundedRect(margin, y, contentW, 7.5, 1.5, 1.5, 'FD');
      doc.setTextColor(...PDF_BRAND.chocolate);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.text(
        sanitizePdfAscii(
          `Updated Bill (${receipt.billNo}) · Last edited ${receipt.lastEditedAt}${
            receipt.lastEditedBy ? ` by ${receipt.lastEditedBy}` : ''
          }`
        ),
        margin + 4,
        y + 4.9
      );
      y += 10.5;
    }

    // Luxury Itemized Table
    const drawTableHeader = (headerTopY: number) => {
      doc.setFillColor(...PDF_BRAND.chocolate);
      doc.roundedRect(margin, headerTopY, contentW, 8.2, 1.8, 1.8, 'F');
      doc.setTextColor(...PDF_BRAND.white);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.text('#', margin + 4, headerTopY + 5.5);
      doc.text('ITEM DESCRIPTION', margin + 12, headerTopY + 5.5);
      if (mode === 'invoice') {
        doc.text('QTY', margin + contentW - 50, headerTopY + 5.5, { align: 'right' });
        doc.text('RATE', margin + contentW - 26, headerTopY + 5.5, { align: 'right' });
        doc.text('AMOUNT', margin + contentW - 4, headerTopY + 5.5, { align: 'right' });
      } else {
        doc.text('QTY', margin + contentW - 4, headerTopY + 5.5, { align: 'right' });
      }
      return headerTopY + 9.2;
    };

    y = drawTableHeader(y);

    const itemColW = mode === 'invoice' ? contentW - 72 : contentW - 28;
    receipt.items.forEach((item, idx) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      const label = sanitizePdfAscii(
        item.addonName ? `${item.name} (+${item.addonName})` : item.name
      );
      const wrapped = doc.splitTextToSize(label, itemColW) as string[];
      const rowH = Math.max(9.5, wrapped.length * 4 + 5.5);

      if (y + rowH > pageH - 96) {
        doc.addPage();
        y = 14;
        y = drawTableHeader(y);
      }

      if (idx % 2 === 1) {
        doc.setFillColor(...PDF_BRAND.cream);
        doc.rect(margin, y, contentW, rowH, 'F');
      }
      doc.setDrawColor(...PDF_BRAND.border);
      doc.setLineWidth(0.2);
      doc.line(margin, y + rowH, margin + contentW, y + rowH);

      doc.setTextColor(...PDF_BRAND.muted);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text(String(idx + 1).padStart(2, '0'), margin + 4, y + 4.8);

      doc.setTextColor(...PDF_BRAND.ink);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text(wrapped, margin + 12, y + 4.8);

      doc.setTextColor(...PDF_BRAND.muted);
      doc.setFont('courier', 'normal');
      doc.setFontSize(7.4);
      doc.text(sanitizePdfAscii(`SKU: ${item.sku}`), margin + 12, y + wrapped.length * 4 + 3.6);

      if (mode === 'invoice') {
        doc.setTextColor(...PDF_BRAND.ink);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.text(String(item.qty), margin + contentW - 50, y + 5, { align: 'right' });
        doc.setFont('helvetica', 'normal');
        doc.text(`Rs. ${item.unitPrice}`, margin + contentW - 26, y + 5, { align: 'right' });
        doc.setFont('helvetica', 'bold');
        doc.text(
          `Rs. ${Math.round(item.unitPrice * item.qty).toLocaleString('en-IN')}`,
          margin + contentW - 4,
          y + 5,
          { align: 'right' }
        );
      } else {
        doc.setTextColor(...PDF_BRAND.ink);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.text(`${item.qty} QTY`, margin + contentW - 4, y + 5, { align: 'right' });
      }

      y += rowH;
    });

    y += 6;
    if (y > pageH - 120) {
      doc.addPage();
      y = 14;
    }

    // Bottom 2-Column Suite: Left (UPI Scan & Pay Card + Barcode) | Right (Totals & Tax Card)
    const bottomLeftW = 86;
    const bottomRightW = contentW - bottomLeftW - 6;
    const bottomRightX = margin + bottomLeftW + 6;
    const suiteTopY = y;

    // Left Card: Single Prominent UPI QR + Larger UPI Logo + Code-128 Barcode
    const qrCardH = mode === 'invoice' ? 84 : 74;
    doc.setFillColor(...PDF_BRAND.cream);
    doc.setDrawColor(...PDF_BRAND.border);
    doc.setLineWidth(0.35);
    doc.roundedRect(margin, suiteTopY, bottomLeftW, qrCardH, 2.5, 2.5, 'FD');

    const leftCenterX = margin + bottomLeftW / 2;
    let ly = suiteTopY + 4;

    if (mode === 'invoice') {
      drawPdfUpiLogoBadge(doc, leftCenterX, ly, 40, 10.5);
      ly += 12.5;
    } else {
      doc.setTextColor(...PDF_BRAND.chocolate);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text('KOT TRACKING QR', leftCenterX, ly + 4, { align: 'center' });
      ly += 7;
    }

    if (upiQr) {
      const a4QrSize = 35;
      doc.setFillColor(...PDF_BRAND.white);
      doc.setDrawColor(...PDF_BRAND.chocolate);
      doc.setLineWidth(0.45);
      doc.roundedRect(
        leftCenterX - a4QrSize / 2 - 1.5,
        ly - 1.5,
        a4QrSize + 3,
        a4QrSize + 3,
        1.5,
        1.5,
        'FD'
      );
      doc.addImage(upiQr, 'PNG', leftCenterX - a4QrSize / 2, ly, a4QrSize, a4QrSize);
      ly += a4QrSize + 4.5;
    }

    if (mode === 'invoice') {
      doc.setTextColor(...PDF_BRAND.chocolate);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.text(
        sanitizePdfAscii(`Scan & Pay Rs. ${receipt.grandTotal} | GPay / PhonePe`),
        leftCenterX,
        ly,
        { align: 'center' }
      );
      ly += 3.8;
      doc.setTextColor(...PDF_BRAND.muted);
      doc.setFont('courier', 'normal');
      doc.setFontSize(7.2);
      doc.text(sanitizePdfAscii(`UPI: ${upiId}`), leftCenterX, ly, { align: 'center' });
      ly += 4.5;
    }

    // Code-128 Reference Barcode neatly inside bottom of left card
    const barcodeW = 64;
    const barcodeH = 9.5;
    const barcodeX = leftCenterX - barcodeW / 2;
    const modMm = barcodeW / encoded.totalModules;
    doc.setFillColor(...PDF_BRAND.white);
    doc.rect(barcodeX - 2, ly - 1, barcodeW + 4, barcodeH + 5.5, 'F');
    doc.setFillColor(0, 0, 0);
    for (const bar of encoded.bars) {
      doc.rect(barcodeX + bar.x * modMm, ly, bar.width * modMm, barcodeH, 'F');
    }
    doc.setTextColor(...PDF_BRAND.ink);
    doc.setFont('courier', 'bold');
    doc.setFontSize(7.2);
    doc.text(`*${encoded.encodedText}*`, leftCenterX, ly + barcodeH + 3.2, { align: 'center' });

    // Right Card: Tax & Net Payable Card
    doc.setFillColor(...PDF_BRAND.white);
    doc.setDrawColor(...PDF_BRAND.border);
    doc.setLineWidth(0.35);
    doc.roundedRect(bottomRightX, suiteTopY, bottomRightW, qrCardH, 2.5, 2.5, 'FD');

    let ry = suiteTopY + 7;
    const labelX = bottomRightX + 5;
    const valX = bottomRightX + bottomRightW - 5;

    if (mode === 'invoice') {
      const summaryRows: Array<{ label: string; value: string; accent?: boolean }> = [
        {
          label: `Items (${receipt.items.length}) · Total Qty (${totalQty})`,
          value: `Rs. ${receipt.subtotal.toFixed(2)}`,
        },
        ...(receipt.discountAmount > 0
          ? [
              {
                label: `Promo Discount (${receipt.discountPercent}%)`,
                value: `-Rs. ${receipt.discountAmount.toFixed(2)}`,
                accent: true,
              },
            ]
          : []),
        ...((receipt.loyaltyDiscount ?? 0) > 0
          ? [
              {
                label: `Scoop Points Redeemed (${receipt.pointsRedeemed ?? 0} pts)`,
                value: `-Rs. ${(receipt.loyaltyDiscount ?? 0).toFixed(2)}`,
                accent: true,
              },
            ]
          : []),
        { label: 'Taxable Value', value: `Rs. ${taxable.toFixed(2)}` },
        { label: `CGST @ ${halfGst}%`, value: `Rs. ${cgst.toFixed(2)}` },
        { label: `SGST @ ${halfGst}%`, value: `Rs. ${sgst.toFixed(2)}` },
      ];

      summaryRows.forEach((row) => {
        doc.setFont('helvetica', row.accent ? 'bold' : 'normal');
        doc.setFontSize(8.8);
        doc.setTextColor(...(row.accent ? PDF_BRAND.berry : PDF_BRAND.muted));
        doc.text(sanitizePdfAscii(row.label), labelX, ry);
        doc.setTextColor(...(row.accent ? PDF_BRAND.berry : PDF_BRAND.ink));
        doc.setFont('helvetica', 'bold');
        doc.text(row.value, valX, ry, { align: 'right' });
        ry += 6.2;
      });

      ry += 2;
      // Net Payable Highlight Box
      doc.setFillColor(...PDF_BRAND.chocolate);
      doc.roundedRect(bottomRightX + 4, ry, bottomRightW - 8, 12.5, 2, 2, 'F');
      doc.setTextColor(...PDF_BRAND.peach);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text('NET PAYABLE', bottomRightX + 8, ry + 8);
      doc.setTextColor(...PDF_BRAND.white);
      doc.setFontSize(13.5);
      doc.text(`Rs. ${receipt.grandTotal.toLocaleString('en-IN')}.00`, valX - 4, ry + 8.3, {
        align: 'right',
      });
      ry += 16.5;

      if (receipt.pointsEarned > 0) {
        doc.setFillColor(...PDF_BRAND.blush);
        doc.setDrawColor(...PDF_BRAND.berry);
        doc.setLineWidth(0.3);
        doc.roundedRect(bottomRightX + 4, ry, bottomRightW - 8, 8.5, 1.8, 1.8, 'FD');
        doc.setTextColor(...PDF_BRAND.berry);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.text(
          `* Earned +${receipt.pointsEarned} Scoop Club Loyalty Points!`,
          bottomRightX + bottomRightW / 2,
          ry + 5.5,
          { align: 'center' }
        );
      } else {
        doc.setTextColor(...PDF_BRAND.muted);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.8);
        doc.text(
          sanitizePdfAscii(`Paid via ${receipt.paymentMethod} · Thank you!`),
          bottomRightX + bottomRightW / 2,
          ry + 5,
          { align: 'center' }
        );
      }
    } else {
      doc.setTextColor(...PDF_BRAND.chocolate);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text('KITCHEN PREPARATION SUMMARY', bottomRightX + bottomRightW / 2, ry + 8, {
        align: 'center',
      });
      doc.setFontSize(16);
      doc.setTextColor(...PDF_BRAND.berry);
      doc.text(`${totalQty} ITEMS TO PREPARE`, bottomRightX + bottomRightW / 2, ry + 20, {
        align: 'center',
      });
    }

    // Bottom Footer & Zero-Overflow Occasional Quote Banner
    let footerY = suiteTopY + qrCardH + 7;
    if (mode === 'invoice' && resolvedBillQuote) {
      footerY = drawPdfQuoteBanner(
        doc,
        resolvedBillQuote,
        margin,
        contentW,
        footerY,
        9.5,
        4.6,
        10,
        3.6
      );
      footerY += 5;
    }

    doc.setDrawColor(...PDF_BRAND.border);
    doc.setLineWidth(0.3);
    doc.line(margin, footerY, margin + contentW, footerY);
    footerY += 4.5;

    doc.setTextColor(...PDF_BRAND.chocolate);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.text(
      '100% Pure Veg & Eggless Artisanal Kitchen  |  Thank You! Visit One More Scoop Again',
      centerX,
      footerY,
      { align: 'center' }
    );
    footerY += 4;
    doc.setTextColor(...PDF_BRAND.muted);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.text(
      sanitizePdfAscii(
        `${settings.receiptFooter || 'Handcrafted Daily in Renukoot'}  |  Computer Generated Tax Invoice · E.&O.E.`
      ),
      centerX,
      footerY,
      { align: 'center' }
    );

    const cleanFileId = cleanBarcodeId.replace(/[^a-zA-Z0-9_-]/g, '');
    const filename = `OneMoreScoop-A4-${mode === 'kot' ? 'KOT' : 'Invoice'}-${cleanFileId}.pdf`;
    const blob = doc.output('blob');
    const file = new File([blob], filename, { type: 'application/pdf' });
    return {
      blob,
      file,
      filename,
      save: () => doc.save(filename),
    };
  }

  // ===========================================================================
  // CALIBRATED 80mm (72mm Printhead) / 58mm (48mm Printhead) THERMAL ROLL PDF
  // ===========================================================================
  const pageW = is58 ? 50 : 72;
  const margin = 1.5;
  const contentW = pageW - margin * 2;
  const centerX = pageW / 2;
  const baseFontSize = is58 ? 6.6 : 7.8;
  const smallFontSize = is58 ? 5.6 : 6.7;

  const renderThermalPass = (doc: jsPDF): number => {
    let y = 5;

    // Circular Brand Logo with generous breathing room above the brand heading
    if (logoDataUrl) {
      const logoDia = is58 ? 12 : 15;
      doc.addImage(logoDataUrl, 'PNG', centerX - logoDia / 2, y, logoDia, logoDia);
      y += logoDia + (is58 ? 5.6 : 6.8);
    }

    // Store Header (jsPDF draws from baseline — spacing accounts for cap height)
    doc.setTextColor(...PDF_BRAND.chocolate);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(is58 ? 10 : 12);
    doc.text(sanitizePdfAscii(upiPayeeName).toUpperCase(), centerX, y, { align: 'center' });
    y += is58 ? 4.0 : 4.6;

    doc.setTextColor(...PDF_BRAND.berry);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(smallFontSize - 0.2);
    doc.text('ARTISANAL GELATO | CAFE | CELEBRATIONS', centerX, y, { align: 'center' });
    y += is58 ? 3.8 : 4.2;

    doc.setTextColor(...PDF_BRAND.muted);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(smallFontSize);
    const outletLines = doc.splitTextToSize(
      sanitizePdfAscii(`${outlet.name} - ${outlet.address}`),
      contentW - 2
    ) as string[];
    doc.text(outletLines, centerX, y, { align: 'center' });
    y += outletLines.length * (is58 ? 3.1 : 3.4) + 1.0;

    doc.text(sanitizePdfAscii(`Ph: ${outlet.phone}`), centerX, y, { align: 'center' });
    y += is58 ? 3.3 : 3.7;

    if (mode === 'invoice') {
      doc.text(sanitizePdfAscii(`GSTIN: ${gstin}`), centerX, y, { align: 'center' });
      y += is58 ? 3.1 : 3.4;
      doc.text(sanitizePdfAscii(`FSSAI: ${fssaiNo}`), centerX, y, { align: 'center' });
      y += is58 ? 3.8 : 4.2;
    }

    // Title Band (Chocolate with white bold title)
    const bandH = is58 ? 5.2 : 6;
    doc.setFillColor(...PDF_BRAND.chocolate);
    doc.roundedRect(margin, y, contentW, bandH, 1.2, 1.2, 'F');
    doc.setTextColor(...PDF_BRAND.white);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(is58 ? 6.8 : 7.8);
    const thermalTitle =
      receipt.status === 'Cancelled'
        ? 'CANCELLED BILL | AUDIT RECORD'
        : mode === 'kot'
          ? 'KITCHEN ORDER TICKET (KOT)'
          : receipt.isReprint
            ? `REPRINT | ${(receipt.channel || 'WALK-IN POS').toUpperCase()}`
            : `TAX INVOICE | ${(receipt.channel || 'WALK-IN POS').toUpperCase()}`;
    doc.text(
      sanitizePdfAscii(thermalTitle),
      centerX,
      y + (is58 ? 3.6 : 4.2),
      { align: 'center' }
    );
    y += bandH + 2.5;

    if (receipt.status === 'Cancelled') {
      doc.setTextColor(185, 28, 28);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(smallFontSize - 0.3);
      doc.text(
        sanitizePdfAscii(
          `VOID BY ${receipt.cancelledBy || 'STORE OWNER'}${receipt.cancelReason ? `: ${receipt.cancelReason}` : ''}`
        ).slice(0, is58 ? 34 : 46),
        centerX,
        y + 1,
        { align: 'center' }
      );
      y += 4.2;
    }

    // Soft Cream Metadata Card
    const metaRows = receipt.customerPhone ? 4 : 3;
    const metaBoxH = metaRows * (is58 ? 3.1 : 3.5) + 3;
    doc.setFillColor(...PDF_BRAND.cream);
    doc.setDrawColor(...PDF_BRAND.border);
    doc.setLineWidth(0.25);
    doc.roundedRect(margin, y, contentW, metaBoxH, 1.2, 1.2, 'FD');

    let my = y + 3.2;
    doc.setTextColor(...PDF_BRAND.ink);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(smallFontSize);
    doc.text(sanitizePdfAscii(`Bill: ${receipt.billNo}`), margin + 2, my);
    doc.text(sanitizePdfAscii(`Pay: ${receipt.paymentMethod}`), pageW - margin - 2, my, {
      align: 'right',
    });
    my += is58 ? 3.1 : 3.5;

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...PDF_BRAND.muted);
    doc.text(sanitizePdfAscii(`Date: ${receipt.dateTime}`), margin + 2, my);
    my += is58 ? 3.1 : 3.5;

    doc.setTextColor(...PDF_BRAND.ink);
    doc.text(sanitizePdfAscii(`Guest: ${receipt.customerName}`).slice(0, is58 ? 22 : 28), margin + 2, my);
    doc.text(sanitizePdfAscii(`Staff: ${receipt.cashierName}`).slice(0, 14), pageW - margin - 2, my, {
      align: 'right',
    });
    if (receipt.customerPhone) {
      my += is58 ? 3.1 : 3.5;
      doc.text(sanitizePdfAscii(`Mob: ${receipt.customerPhone}`), margin + 2, my);
    }
    y += metaBoxH + 2.8;

    // Table Header Strip
    doc.setFillColor(...PDF_BRAND.chocolate);
    doc.rect(margin, y, contentW, 4.6, 'F');
    doc.setTextColor(...PDF_BRAND.white);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(smallFontSize - 0.3);
    doc.text('ITEM', margin + 1.5, y + 3.3);
    if (mode === 'invoice') {
      doc.text('QTY', pageW - margin - (is58 ? 16 : 22), y + 3.3, { align: 'right' });
      doc.text('RATE', pageW - margin - (is58 ? 8 : 11), y + 3.3, { align: 'right' });
      doc.text('AMT', pageW - margin - 1.5, y + 3.3, { align: 'right' });
    } else {
      doc.text('QTY', pageW - margin - 1.5, y + 3.3, { align: 'right' });
    }
    y += 6.5;

    const itemMaxW =
      mode === 'invoice'
        ? contentW - (is58 ? 21 : 28)
        : contentW - 14;

    receipt.items.forEach((item, idx) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(smallFontSize);
      const label = sanitizePdfAscii(
        item.addonName ? `${item.name} (+${item.addonName})` : item.name
      );
      const wrapped = doc.splitTextToSize(label, itemMaxW) as string[];
      const lineStep = is58 ? 2.8 : 3.1;
      const rowH = wrapped.length * lineStep + 3.6;

      if (idx % 2 === 1) {
        doc.setFillColor(...PDF_BRAND.cream);
        doc.rect(margin, y - 2.3, contentW, rowH, 'F');
      }

      doc.setTextColor(...PDF_BRAND.ink);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(smallFontSize);
      doc.text(wrapped, margin + 1.5, y);

      if (mode === 'invoice') {
        doc.text(String(item.qty), pageW - margin - (is58 ? 16 : 22), y, { align: 'right' });
        doc.setFont('helvetica', 'normal');
        doc.text(String(item.unitPrice), pageW - margin - (is58 ? 8 : 11), y, {
          align: 'right',
        });
        doc.setFont('helvetica', 'bold');
        doc.text(String(Math.round(item.unitPrice * item.qty)), pageW - margin - 1.5, y, {
          align: 'right',
        });
      } else {
        doc.text(String(item.qty), pageW - margin - 1.5, y, { align: 'right' });
      }

      y += wrapped.length * lineStep;
      doc.setTextColor(...PDF_BRAND.muted);
      doc.setFont('courier', 'normal');
      doc.setFontSize(smallFontSize - 0.8);
      doc.text(sanitizePdfAscii(`SKU: ${item.sku}`), margin + 1.5, y);
      y += 3.6;
    });

    doc.setDrawColor(...PDF_BRAND.border);
    doc.setLineWidth(0.3);
    doc.line(margin, y, pageW - margin, y);
    y += 3.4;

    // Totals
    if (mode === 'invoice') {
      doc.setTextColor(...PDF_BRAND.ink);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(smallFontSize);

      doc.text(`Items: ${receipt.items.length} | Qty: ${totalQty}`, margin + 1, y);
      doc.text(`Rs. ${receipt.subtotal.toFixed(2)}`, pageW - margin - 1, y, { align: 'right' });
      y += is58 ? 3 : 3.3;

      if (receipt.discountAmount > 0) {
        doc.setTextColor(...PDF_BRAND.berry);
        doc.text(`Discount (${receipt.discountPercent}%)`, margin + 1, y);
        doc.text(`-Rs. ${receipt.discountAmount.toFixed(2)}`, pageW - margin - 1, y, {
          align: 'right',
        });
        doc.setTextColor(...PDF_BRAND.ink);
        y += is58 ? 3 : 3.3;
      }

      if ((receipt.loyaltyDiscount ?? 0) > 0) {
        doc.setTextColor(...PDF_BRAND.berry);
        doc.text(`Points Redeemed (${receipt.pointsRedeemed ?? 0} pts)`, margin + 1, y);
        doc.text(`-Rs. ${(receipt.loyaltyDiscount ?? 0).toFixed(2)}`, pageW - margin - 1, y, {
          align: 'right',
        });
        doc.setTextColor(...PDF_BRAND.ink);
        y += is58 ? 3 : 3.3;
      }

      doc.text('Taxable Amount', margin + 1, y);
      doc.text(`Rs. ${taxable.toFixed(2)}`, pageW - margin - 1, y, { align: 'right' });
      y += is58 ? 3 : 3.3;

      doc.text(`CGST @ ${halfGst}%`, margin + 1, y);
      doc.text(`Rs. ${cgst.toFixed(2)}`, pageW - margin - 1, y, { align: 'right' });
      y += is58 ? 3 : 3.3;

      doc.text(`SGST @ ${halfGst}%`, margin + 1, y);
      doc.text(`Rs. ${sgst.toFixed(2)}`, pageW - margin - 1, y, { align: 'right' });
      y += is58 ? 3.5 : 4;

      // Net Payable Accent Strip
      const netH = is58 ? 6.5 : 7.5;
      doc.setFillColor(...PDF_BRAND.chocolate);
      doc.roundedRect(margin, y, contentW, netH, 1.2, 1.2, 'F');
      doc.setTextColor(...PDF_BRAND.peach);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(baseFontSize + 0.5);
      doc.text('NET PAYABLE', margin + 2.5, y + (is58 ? 4.4 : 5.1));
      doc.setTextColor(...PDF_BRAND.white);
      doc.setFontSize(baseFontSize + 1.5);
      doc.text(`Rs. ${receipt.grandTotal.toLocaleString('en-IN')}.00`, pageW - margin - 2.5, y + (is58 ? 4.5 : 5.2), {
        align: 'right',
      });
      y += netH + 2.8;

      if (receipt.pointsEarned > 0) {
        doc.setTextColor(...PDF_BRAND.berry);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(smallFontSize);
        doc.text(
          `* Earned +${receipt.pointsEarned} Scoop Club Loyalty Points!`,
          centerX,
          y,
          { align: 'center' }
        );
        y += 3.8;
      }
    } else {
      doc.setTextColor(...PDF_BRAND.chocolate);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(baseFontSize);
      doc.text(`TOTAL ITEMS TO PREPARE: ${totalQty} QTY`, centerX, y, { align: 'center' });
      y += 4.5;
    }

    // Single Prominent UPI Payment Card + Larger UPI Logo
    const qrSize = is58 ? 26 : 33;
    if (upiQr) {
      const upiCardTop = y;
      const upiCardH = (mode === 'invoice' ? (is58 ? 24.5 : 27) : 11.5) + qrSize;
      doc.setFillColor(...PDF_BRAND.cream);
      doc.setDrawColor(...PDF_BRAND.border);
      doc.setLineWidth(0.28);
      doc.roundedRect(margin, upiCardTop, contentW, upiCardH, 1.5, 1.5, 'FD');

      let cy = upiCardTop + 2.8;
      if (mode === 'invoice') {
        drawPdfUpiLogoBadge(doc, centerX, cy, is58 ? 28 : 36, is58 ? 7.8 : 9.4);
        cy += is58 ? 10 : 11.8;
      } else {
        doc.setTextColor(...PDF_BRAND.chocolate);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(smallFontSize);
        doc.text('KOT TRACKING QR', centerX, cy + 2.5, { align: 'center' });
        cy += 4.8;
      }

      doc.setFillColor(...PDF_BRAND.white);
      doc.setDrawColor(...PDF_BRAND.chocolate);
      doc.setLineWidth(0.35);
      doc.rect(centerX - qrSize / 2 - 1, cy - 1, qrSize + 2, qrSize + 2, 'FD');
      doc.addImage(upiQr, 'PNG', centerX - qrSize / 2, cy, qrSize, qrSize);
      cy += qrSize + 3.5;

      if (mode === 'invoice') {
        doc.setTextColor(...PDF_BRAND.chocolate);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(smallFontSize);
        doc.text(
          sanitizePdfAscii(`Pay Rs. ${receipt.grandTotal} | GPay / PhonePe / Paytm`),
          centerX,
          cy,
          { align: 'center' }
        );
        cy += 3.2;
        doc.setTextColor(...PDF_BRAND.muted);
        doc.setFont('courier', 'normal');
        doc.setFontSize(smallFontSize - 0.7);
        doc.text(sanitizePdfAscii(`UPI: ${upiId}`), centerX, cy, { align: 'center' });
      }
      y = upiCardTop + upiCardH + 3.5;
    }

    // Code-128B Barcode
    const barcodeW = Math.min(contentW - 6, is58 ? 44 : 58);
    const barcodeH = 10;
    const barcodeX = centerX - barcodeW / 2;
    const modMm = barcodeW / encoded.totalModules;

    doc.setTextColor(...PDF_BRAND.muted);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(smallFontSize - 0.8);
    doc.text('INVOICE REFERENCE BARCODE (CODE-128)', centerX, y + 1.5, { align: 'center' });
    y += 2.8;

    doc.setFillColor(0, 0, 0);
    for (const bar of encoded.bars) {
      doc.rect(barcodeX + bar.x * modMm, y, bar.width * modMm, barcodeH, 'F');
    }
    y += barcodeH + 3;

    doc.setTextColor(...PDF_BRAND.ink);
    doc.setFont('courier', 'bold');
    doc.setFontSize(smallFontSize);
    doc.text(`*${encoded.encodedText}*`, centerX, y, { align: 'center' });
    y += 4;

    // Footer Note
    doc.setTextColor(...PDF_BRAND.muted);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(smallFontSize - 0.4);
    const footerLines = doc.splitTextToSize(
      sanitizePdfAscii(settings.receiptFooter || 'Thank You! Visit One More Scoop Again'),
      contentW - 2
    ) as string[];
    doc.text(footerLines, centerX, y, { align: 'center' });
    y += footerLines.length * (is58 ? 2.7 : 3) + 1.5;

    // Zero-Overflow Occasional Quote Banner
    if (mode === 'invoice' && resolvedBillQuote) {
      y = drawPdfQuoteBanner(
        doc,
        resolvedBillQuote,
        margin,
        contentW,
        y,
        is58 ? 5.8 : 6.8,
        is58 ? 2.9 : 3.3,
        4.2,
        2.4
      );
    }

    return y;
  };

  // Pass 1: Measure exact vertical height cleanly
  const probeDoc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [pageW, 600],
    compress: true,
  });
  const measuredFinalY = renderThermalPass(probeDoc);

  // Pass 2: Render exact-sized thermal PDF roll with zero clipped text and zero wasted tail whitespace
  const exactHeight = Math.max(120, Math.ceil(measuredFinalY + 6));
  const finalDoc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [pageW, exactHeight],
    compress: true,
  });
  renderThermalPass(finalDoc);

  const cleanFileId = cleanBarcodeId.replace(/[^a-zA-Z0-9_-]/g, '');
  const filename = `OneMoreScoop-${mode === 'kot' ? 'KOT' : 'Bill'}-${cleanFileId}.pdf`;
  const blob = finalDoc.output('blob');
  const file = new File([blob], filename, { type: 'application/pdf' });
  return {
    blob,
    file,
    filename,
    save: () => finalDoc.save(filename),
  };
}

export async function buildA4InvoicePdfArtifact(params: {
  receipt: ThermalReceiptData;
  outlet: Outlet;
  settings: StoreSettings;
}): Promise<ThermalPdfArtifact> {
  return buildThermalReceiptPdfArtifact({
    receipt: params.receipt,
    outlet: params.outlet,
    settings: params.settings,
    printerProfile: 'a4-invoice',
    mode: 'invoice',
  });
}

export async function saveThermalReceiptPdf(params: {
  receipt: ThermalReceiptData;
  outlet: Outlet;
  settings: StoreSettings;
  printerProfile: PrinterProfile;
  mode: 'invoice' | 'kot';
}): Promise<string> {
  const artifact = await buildThermalReceiptPdfArtifact(params);
  artifact.save();
  return artifact.filename;
}

/**
 * Renders the exact selected Thermal Receipt preview directly onto a pure 1-bit
 * jet-black (#000000 on #FFFFFF) 203-DPI bitmap matching the exact hardware dot
 * width of thermal printheads (576px = 72mm for TVS RP3160 80mm, 384px = 48mm
 * for 58mm). Zero color dithering, maximum darkness, true 100% Actual Size.
 */
export async function renderThermalReceiptToJetBlackPngBlob(params: {
  receipt: ThermalReceiptData;
  outlet: Outlet;
  settings: StoreSettings;
  printerProfile: PrinterProfile;
  mode: 'invoice' | 'kot';
}): Promise<Blob> {
  const { receipt, outlet, settings, printerProfile, mode } = params;
  const is58 = printerProfile === '58mm-compact';
  const W = is58 ? 384 : 576; // Exact 203 DPI thermal head dots (48mm / 72mm)
  const padX = is58 ? 8 : 12;
  const contentW = W - padX * 2;
  const cx = W / 2;

  const upiId = settings.upiId?.trim() || 'onemorescoop.renukoot@upi';
  const upiPayeeName = settings.upiPayeeName?.trim() || 'One More Scoop';
  const gstin = settings.gstin?.trim() || '09AAACO1289F1Z5';
  const fssaiNo = settings.fssaiNo?.trim() || '12724055000482';
  const { resolvedBillQuote } = getCalendarOccasionStatus(settings);

  const qrPayload =
    mode === 'kot'
      ? `OMS-KOT|${receipt.billNo}|${outlet.code}|ITEMS:${receipt.items.reduce((s, i) => s + i.qty, 0)}`
      : buildUpiPaymentUri({
          upiId,
          payeeName: upiPayeeName,
          amount: receipt.grandTotal,
          billNo: receipt.billNo,
        });

  const resolvedBillLogo = resolveSlotLogoInfo(settings.theme, 'thermalBills');
  const [upiQrUrl, logoUrl] = await Promise.all([
    generateThermalQrDataUrl(qrPayload, is58 ? 200 : 260),
    loadReceiptLogoDataUrl(resolvedBillLogo.src, resolvedBillLogo.shape),
  ]);

  const loadImg = (src: string): Promise<HTMLImageElement | null> =>
    new Promise((resolve) => {
      if (!src) return resolve(null);
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });

  const [qrImg, logoImg] = await Promise.all([loadImg(upiQrUrl), loadImg(logoUrl)]);

  const cleanBarcodeId = receipt.billNo.replace(/^#/, '');
  const encoded = encodeCode128B(cleanBarcodeId);
  const totalQty = receipt.items.reduce((s, i) => s + i.qty, 0);
  const taxable = Math.max(
    0,
    receipt.subtotal - receipt.discountAmount - (receipt.loyaltyDiscount ?? 0)
  );
  const halfGst = (receipt.gstRatePercent / 2).toFixed(1).replace(/\.0$/, '');
  const cgst = Number((receipt.gstAmount / 2).toFixed(2));
  const sgst = Number((receipt.gstAmount - cgst).toFixed(2));

  const wrapLines = (
    ctx: CanvasRenderingContext2D,
    text: string,
    maxW: number
  ): string[] => {
    const words = text.split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let curr = '';
    for (const w of words) {
      const test = curr ? `${curr} ${w}` : w;
      if (ctx.measureText(test).width <= maxW || !curr) {
        curr = test;
      } else {
        lines.push(curr);
        curr = w;
      }
    }
    if (curr) lines.push(curr);
    return lines.length > 0 ? lines : [''];
  };

  const drawPass = (ctx: CanvasRenderingContext2D, draw: boolean): number => {
    const fBase = is58 ? 18 : 22;
    const fSm = is58 ? 15 : 18;
    const fXs = is58 ? 14 : 16;
    const fTitle = is58 ? 26 : 34;
    const lhBase = is58 ? 24 : 30;
    const lhSm = is58 ? 20 : 24;

    const dashLine = (yy: number, thick = 2) => {
      if (!draw) return;
      ctx.save();
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = thick;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(padX, yy);
      ctx.lineTo(W - padX, yy);
      ctx.stroke();
      ctx.restore();
    };

    const solidLine = (yy: number, thick = 2) => {
      if (!draw) return;
      ctx.save();
      ctx.fillStyle = '#000000';
      ctx.fillRect(padX, yy, contentW, thick);
      ctx.restore();
    };

    let y = 12;
    ctx.fillStyle = '#000000';
    ctx.textBaseline = 'top';

    // Circular Brand Logo
    if (logoImg) {
      const dia = is58 ? 88 : 116;
      if (draw) {
        ctx.drawImage(logoImg, Math.round(cx - dia / 2), y, dia, dia);
      }
      y += dia + 14;
    }

    // Store Name
    ctx.font = `900 ${fTitle}px "Segoe UI", Arial, sans-serif`;
    ctx.textAlign = 'center';
    if (draw) ctx.fillText(upiPayeeName.toUpperCase(), cx, y);
    y += fTitle + 8;

    // Tagline
    ctx.font = `700 ${fXs}px "Segoe UI", Arial, sans-serif`;
    if (draw) ctx.fillText('ARTISANAL GELATO · CAFE · CELEBRATIONS', cx, y);
    y += fXs + 10;

    // Outlet Name + Address + Phone
    ctx.font = `700 ${fSm}px "Segoe UI", Arial, sans-serif`;
    for (const ln of wrapLines(ctx, outlet.name, contentW)) {
      if (draw) ctx.fillText(ln, cx, y);
      y += lhSm;
    }
    ctx.font = `600 ${fXs}px "Segoe UI", Arial, sans-serif`;
    for (const ln of wrapLines(ctx, outlet.address, contentW)) {
      if (draw) ctx.fillText(ln, cx, y);
      y += lhSm - 2;
    }
    ctx.font = `700 ${fSm}px Consolas, "Courier New", monospace`;
    if (draw) ctx.fillText(`Ph: ${outlet.phone}`, cx, y + 2);
    y += lhSm + 6;

    if (mode === 'invoice') {
      dashLine(y, 2);
      y += 8;
      ctx.font = `700 ${fXs}px Consolas, "Courier New", monospace`;
      if (draw) ctx.fillText(`GSTIN: ${gstin}`, cx, y);
      y += lhSm - 2;
      if (draw) ctx.fillText(`FSSAI Lic: ${fssaiNo}`, cx, y);
      y += lhSm + 4;
    }

    // Solid Black Document Title Band
    const bandH = is58 ? 34 : 42;
    if (draw) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(padX, y, contentW, bandH);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `900 ${fSm}px "Segoe UI", Arial, sans-serif`;
      ctx.textAlign = 'center';
      const canvasTitle =
        receipt.status === 'Cancelled'
          ? 'CANCELLED BILL · AUDIT RECORD'
          : mode === 'kot'
            ? 'KITCHEN ORDER TICKET (KOT)'
            : receipt.isReprint
              ? `DUPLICATE COPY · ${(receipt.channel || 'WALK-IN POS').toUpperCase()}`
              : `TAX INVOICE · ${(receipt.channel || 'WALK-IN POS').toUpperCase()}`;
      ctx.fillText(
        canvasTitle,
        cx,
        y + Math.round((bandH - fSm) / 2) - 1
      );
      ctx.fillStyle = '#000000';
    }
    y += bandH + 12;

    if (receipt.status === 'Cancelled') {
      ctx.font = `800 ${fXs}px Consolas, "Courier New", monospace`;
      ctx.textAlign = 'center';
      if (draw) {
        ctx.fillText(
          `CANCELLED BY: ${(receipt.cancelledBy || 'Store Owner').slice(0, 24)}`,
          cx,
          y
        );
      }
      y += lhSm + 2;
    }

    // Metadata
    ctx.font = `700 ${fSm}px Consolas, "Courier New", monospace`;
    ctx.textAlign = 'left';
    if (draw) ctx.fillText(`Bill: ${receipt.billNo}`, padX, y);
    ctx.textAlign = 'right';
    if (draw) ctx.fillText(`Pay: ${receipt.paymentMethod}`, W - padX, y);
    y += lhSm + 2;

    ctx.textAlign = 'left';
    if (draw) ctx.fillText(`Date: ${receipt.dateTime}`, padX, y);
    y += lhSm + 2;

    if (draw) ctx.fillText(`Guest: ${receipt.customerName.slice(0, is58 ? 16 : 22)}`, padX, y);
    ctx.textAlign = 'right';
    if (draw) ctx.fillText(`Staff: ${receipt.cashierName.slice(0, 12)}`, W - padX, y);
    y += lhSm + 2;

    if (receipt.customerPhone) {
      ctx.textAlign = 'left';
      if (draw) ctx.fillText(`Mobile: ${receipt.customerPhone}`, padX, y);
      y += lhSm + 2;
    }

    y += 4;
    solidLine(y, 3);
    y += 10;

    // Item Table Header
    const colAmtX = W - padX;
    const colRateX = W - padX - (is58 ? 72 : 98);
    const colQtyX = W - padX - (is58 ? 136 : 186);
    const itemMaxW =
      mode === 'invoice' ? colQtyX - padX - (is58 ? 34 : 46) : contentW - 56;

    ctx.font = `900 ${fSm}px Consolas, "Courier New", monospace`;
    ctx.textAlign = 'left';
    if (draw) ctx.fillText('ITEM', padX, y);
    if (mode === 'invoice') {
      ctx.textAlign = 'right';
      if (draw) {
        ctx.fillText('QTY', colQtyX, y);
        ctx.fillText('RATE', colRateX, y);
        ctx.fillText('AMT', colAmtX, y);
      }
    } else {
      ctx.textAlign = 'right';
      if (draw) ctx.fillText('QTY', colAmtX, y);
    }
    y += lhSm + 4;
    solidLine(y, 2);
    y += 10;

    // Items
    for (const item of receipt.items) {
      const label = item.addonName ? `${item.name} (+${item.addonName})` : item.name;
      ctx.font = `700 ${fSm}px "Segoe UI", Arial, sans-serif`;
      const wrapped = wrapLines(ctx, label, itemMaxW);

      wrapped.forEach((ln, idx) => {
        ctx.font = `700 ${fSm}px "Segoe UI", Arial, sans-serif`;
        ctx.textAlign = 'left';
        if (draw) ctx.fillText(ln, padX, y);
        if (idx === 0) {
          ctx.font = `700 ${fSm}px Consolas, "Courier New", monospace`;
          ctx.textAlign = 'right';
          if (mode === 'invoice') {
            if (draw) {
              ctx.fillText(String(item.qty), colQtyX, y);
              ctx.fillText(String(item.unitPrice), colRateX, y);
              ctx.fillText(String(Math.round(item.unitPrice * item.qty)), colAmtX, y);
            }
          } else if (draw) {
            ctx.fillText(String(item.qty), colAmtX, y);
          }
        }
        y += lhSm;
      });

      ctx.font = `600 ${fXs - 1}px Consolas, "Courier New", monospace`;
      ctx.textAlign = 'left';
      if (draw) ctx.fillText(`SKU: ${item.sku}`, padX, y);
      y += lhSm - 2;
      dashLine(y + 2, 1);
      y += 10;
    }

    solidLine(y, 2);
    y += 10;

    // Totals
    if (mode === 'invoice') {
      const rowLR = (l: string, r: string, bold = false) => {
        ctx.font = `${bold ? '800' : '700'} ${fSm}px Consolas, "Courier New", monospace`;
        ctx.textAlign = 'left';
        if (draw) ctx.fillText(l, padX, y);
        ctx.textAlign = 'right';
        if (draw) ctx.fillText(r, W - padX, y);
        y += lhSm + 2;
      };

      rowLR(`Items: ${receipt.items.length} | Qty: ${totalQty}`, `Rs.${receipt.subtotal.toFixed(2)}`, true);
      if (receipt.discountAmount > 0) {
        rowLR(`Discount (${receipt.discountPercent}%)`, `-Rs.${receipt.discountAmount.toFixed(2)}`);
      }
      if ((receipt.loyaltyDiscount ?? 0) > 0) {
        rowLR(
          `Scoop Points (${receipt.pointsRedeemed ?? 0})`,
          `-Rs.${(receipt.loyaltyDiscount ?? 0).toFixed(2)}`
        );
      }
      rowLR('Taxable Amount', `Rs.${taxable.toFixed(2)}`);
      rowLR(`CGST @ ${halfGst}%`, `Rs.${cgst.toFixed(2)}`);
      rowLR(`SGST @ ${halfGst}%`, `Rs.${sgst.toFixed(2)}`);

      y += 6;
      solidLine(y, 4);
      y += 12;

      ctx.font = `900 ${fBase + 6}px Consolas, "Courier New", monospace`;
      ctx.textAlign = 'left';
      if (draw) ctx.fillText('NET PAYABLE', padX, y);
      ctx.textAlign = 'right';
      if (draw) ctx.fillText(`Rs.${receipt.grandTotal.toLocaleString('en-IN')}.00`, W - padX, y);
      y += lhBase + 10;
      solidLine(y, 4);
      y += 14;

      if (receipt.pointsEarned > 0) {
        if (draw) {
          ctx.save();
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          ctx.strokeRect(padX, y, contentW, lhSm + 14);
          ctx.restore();
          ctx.font = `800 ${fXs}px "Segoe UI", Arial, sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(`* Earned +${receipt.pointsEarned} Scoop Club Loyalty Points! *`, cx, y + 7);
        }
        y += lhSm + 24;
      }
    } else {
      ctx.font = `900 ${fBase}px Consolas, "Courier New", monospace`;
      ctx.textAlign = 'center';
      if (draw) ctx.fillText(`TOTAL ITEMS TO PREPARE: ${totalQty} QTY`, cx, y);
      y += lhBase + 12;
    }

    // UPI QR Section
    if (qrImg) {
      dashLine(y, 2);
      y += 14;
      ctx.textAlign = 'center';
      ctx.font = `900 ${fSm}px "Segoe UI", Arial, sans-serif`;
      if (draw) {
        ctx.fillText(
          mode === 'kot' ? 'KOT TRACKING QR' : 'UPI SCAN & PAY',
          cx,
          y
        );
      }
      y += lhSm + 6;

      const qrSize = is58 ? 180 : 240;
      if (draw) {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 3;
        ctx.strokeRect(Math.round(cx - qrSize / 2) - 6, y - 6, qrSize + 12, qrSize + 12);
        ctx.drawImage(qrImg, Math.round(cx - qrSize / 2), y, qrSize, qrSize);
        ctx.restore();
      }
      y += qrSize + 16;

      if (mode === 'invoice') {
        ctx.font = `800 ${fSm}px "Segoe UI", Arial, sans-serif`;
        if (draw) ctx.fillText(`Pay Rs.${receipt.grandTotal} · GPay / PhonePe / Paytm`, cx, y);
        y += lhSm + 2;
        ctx.font = `700 ${fXs}px Consolas, "Courier New", monospace`;
        if (draw) ctx.fillText(`UPI: ${upiId}`, cx, y);
        y += lhSm + 8;
      }
    }

    // Code-128B Barcode (Pixel-Sharp)
    dashLine(y, 2);
    y += 12;
    ctx.font = `700 ${fXs - 1}px "Segoe UI", Arial, sans-serif`;
    ctx.textAlign = 'center';
    if (draw) ctx.fillText('INVOICE REFERENCE BARCODE (CODE-128)', cx, y);
    y += lhSm;

    const modPx = Math.max(1, Math.floor((contentW - 24) / encoded.totalModules));
    const bcW = encoded.totalModules * modPx;
    const bcH = is58 ? 58 : 74;
    const bcX = Math.floor(cx - bcW / 2);
    if (draw) {
      ctx.fillStyle = '#000000';
      for (const bar of encoded.bars) {
        ctx.fillRect(bcX + bar.x * modPx, y, bar.width * modPx, bcH);
      }
    }
    y += bcH + 8;

    ctx.font = `800 ${fSm}px Consolas, "Courier New", monospace`;
    if (draw) ctx.fillText(`*${encoded.encodedText}*`, cx, y);
    y += lhSm + 12;

    // Footer + Quote
    dashLine(y, 2);
    y += 12;
    ctx.font = `800 ${fXs}px "Segoe UI", Arial, sans-serif`;
    if (draw) ctx.fillText('100% Pure Veg & Eggless Artisanal Kitchen', cx, y);
    y += lhSm;
    ctx.font = `700 ${fXs}px "Segoe UI", Arial, sans-serif`;
    for (const ln of wrapLines(
      ctx,
      settings.receiptFooter || `Thank You! Visit ${upiPayeeName} Again`,
      contentW
    )) {
      if (draw) ctx.fillText(ln, cx, y);
      y += lhSm - 2;
    }

    if (mode === 'invoice' && resolvedBillQuote) {
      y += 8;
      ctx.font = `800 ${fXs}px "Segoe UI", Arial, sans-serif`;
      const qLines = wrapLines(ctx, `* ${resolvedBillQuote} *`, contentW - 24);
      const qBoxH = qLines.length * lhSm + 16;
      if (draw) {
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 2;
        ctx.strokeRect(padX, y, contentW, qBoxH);
        qLines.forEach((ln, idx) => {
          ctx.fillText(ln, cx, y + 8 + idx * lhSm);
        });
      }
      y += qBoxH + 10;
    }

    return y + 18;
  };

  // Pass 1: Measure exact height
  const probeCanvas = document.createElement('canvas');
  probeCanvas.width = W;
  probeCanvas.height = 100;
  const probeCtx = probeCanvas.getContext('2d');
  if (!probeCtx) throw new Error('Canvas unavailable');
  const totalHeight = Math.max(240, Math.ceil(drawPass(probeCtx, false)));

  // Pass 2: Draw at exact height
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = totalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, totalHeight);
  drawPass(ctx, true);

  // Pass 3: Strict 1-Bit Monochrome Thermal Contrast Thresholding
  // Eliminates all gray anti-aliasing so TVS RP3160 GOLD burns pure jet-black ink
  const imgData = ctx.getImageData(0, 0, W, totalHeight);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const v = lum < 192 ? 0 : 255;
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png', 1)
  );
  if (!blob) throw new Error('Could not build thermal receipt bitmap');
  return blob;
}

export function ThermalReceipt({
  receipt,
  outlet,
  settings,
  printerProfile,
  mode = 'invoice',
  isPrintTarget = false,
}: ThermalReceiptProps) {
  const [qrUrl, setQrUrl] = useState<string>(receipt.upiQrDataUrl ?? '');
  const [logoError, setLogoError] = useState(false);

  const is58 = printerProfile === '58mm-compact';
  const isA4 = printerProfile === 'a4-invoice';

  const upiId = settings.upiId?.trim() || 'onemorescoop.renukoot@upi';
  const upiPayeeName = settings.upiPayeeName?.trim() || 'One More Scoop';
  const gstin = settings.gstin?.trim() || '09AAACO1289F1Z5';
  const fssaiNo = settings.fssaiNo?.trim() || '12724055000482';
  const resolvedBillLogo = resolveSlotLogoInfo(settings.theme, 'thermalBills');
  const logoSrc = resolvedBillLogo.src;
  const billLogoShape = resolvedBillLogo.shape;

  const cleanBarcodeId = receipt.billNo.replace(/^#/, '');
  const { resolvedBillQuote } = useMemo(
    () => getCalendarOccasionStatus(settings),
    [settings]
  );

  useEffect(() => {
    let active = true;
    const payload =
      mode === 'kot'
        ? `OMS-KOT|${receipt.billNo}|${outlet.code}|ITEMS:${receipt.items.reduce((s, i) => s + i.qty, 0)}`
        : buildUpiPaymentUri({
            upiId,
            payeeName: upiPayeeName,
            amount: receipt.grandTotal,
            billNo: receipt.billNo,
          });

    generateThermalQrDataUrl(payload, is58 ? 160 : 210)
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        if (active) setQrUrl('');
      });

    return () => {
      active = false;
    };
  }, [mode, receipt.billNo, receipt.grandTotal, receipt.items, outlet.code, upiId, upiPayeeName, is58]);

  const totalQty = receipt.items.reduce((s, it) => s + it.qty, 0);
  const taxableValue = Math.max(
    0,
    receipt.subtotal - receipt.discountAmount - (receipt.loyaltyDiscount ?? 0)
  );
  const halfGstRate = (receipt.gstRatePercent / 2).toFixed(1).replace(/\.0$/, '');
  const cgst = Number((receipt.gstAmount / 2).toFixed(2));
  const sgst = Number((receipt.gstAmount - cgst).toFixed(2));
  const exactTotal = taxableValue + receipt.gstAmount;
  const roundOff = Number((receipt.grandTotal - exactTotal).toFixed(2));

  // Paper dimensions calibrated precisely for TVS RP3160 (80mm roll -> 72mm printable width), 58mm roll (-> 48mm printable), or A4
  const paperWidthStyle: React.CSSProperties = is58
    ? isPrintTarget
      ? { width: '48mm', maxWidth: '48mm', padding: '1.5mm 1mm', fontSize: '10.5px', lineHeight: '1.3' }
      : { width: '54mm', maxWidth: '54mm', padding: '3mm 2.5mm', fontSize: '10px', lineHeight: '1.32' }
    : isA4
      ? { width: '100%', maxWidth: '175mm', padding: '8mm 9mm', fontSize: '12.5px', lineHeight: '1.45' }
      : isPrintTarget
        ? { width: '72mm', maxWidth: '72mm', padding: '1.5mm 1.2mm', fontSize: '11.5px', lineHeight: '1.34' }
        : { width: '76mm', maxWidth: '76mm', padding: '3.5mm 3mm', fontSize: '11px', lineHeight: '1.36' };

  const qrPixelSize = is58 ? '110px' : isA4 ? '164px' : '138px';

  return (
    <div
      className={`bg-white text-black mx-auto font-mono select-text h-fit shrink-0 ${
        isPrintTarget ? 'thermal-jet-black-receipt' : 'border border-neutral-300 shadow-md rounded-sm'
      }`}
      style={paperWidthStyle}
    >
      {/* BRANDING & LOGO HEADER */}
      <div className="flex flex-col items-center text-center pb-2 border-b border-dashed border-black">
        <div
          className={`flex items-center justify-center mb-2 overflow-hidden bg-white shrink-0 ${
            billLogoShape === 'circle' ? 'rounded-full' : 'rounded-md border border-neutral-300 p-1'
          }`}
          style={{
            width:
              billLogoShape === 'circle'
                ? is58 ? '42px' : isA4 ? '68px' : '54px'
                : is58 ? '64px' : isA4 ? '96px' : '78px',
            height: is58 ? '42px' : isA4 ? '68px' : '54px',
          }}
        >
          {!logoError ? (
            <img
              src={logoSrc}
              alt="One More Scoop"
              referrerPolicy="no-referrer"
              onError={() => setLogoError(true)}
              className={
                billLogoShape === 'circle'
                  ? 'w-full h-full object-cover scale-[1.06] rounded-full thermal-logo-print'
                  : 'w-full h-full object-contain thermal-logo-print'
              }
            />
          ) : (
            <svg viewBox="0 0 64 48" className="w-full h-full" aria-hidden="true">
              <path d="M22 28 L32 45 L42 28 Z" fill="#000000" />
              <circle cx="32" cy="20" r="10" fill="#000000" />
              <circle cx="38" cy="14" r="6" fill="#FFFFFF" stroke="#000000" strokeWidth="2" />
              <circle cx="26" cy="15" r="6" fill="#FFFFFF" stroke="#000000" strokeWidth="2" />
            </svg>
          )}
        </div>

        <p
          className="font-bold tracking-wider uppercase text-black"
          style={{ fontSize: is58 ? '13px' : isA4 ? '20px' : '15.5px' }}
        >
          {upiPayeeName.toUpperCase()}
        </p>
        <p
          className="uppercase tracking-wide font-semibold"
          style={{ fontSize: is58 ? '8px' : isA4 ? '11px' : '9px' }}
        >
          Artisanal Gelato • Café • Celebrations
        </p>
        <p className="mt-1 font-medium leading-snug" style={{ fontSize: is58 ? '8.5px' : '9.5px' }}>
          {outlet.name}
        </p>
        <p className="leading-snug" style={{ fontSize: is58 ? '8px' : '9px' }}>
          {outlet.address}
        </p>
        <p className="mt-0.5 font-semibold" style={{ fontSize: is58 ? '8.5px' : '9.5px' }}>
          Ph: {outlet.phone}
        </p>

        {mode === 'invoice' && (
          <div
            className="w-full mt-1.5 pt-1 border-t border-dotted border-black flex flex-col items-center gap-0.5 tabular-nums"
            style={{ fontSize: is58 ? '8px' : '9px' }}
          >
            <span>GSTIN: {gstin}</span>
            <span>FSSAI Lic: {fssaiNo}</span>
          </div>
        )}
      </div>

      {/* DOCUMENT TITLE BAND */}
      <div
        className={`py-1 text-center border-b border-black font-bold tracking-widest uppercase my-1.5 ${
          receipt.status === 'Cancelled'
            ? 'bg-red-700 text-white'
            : 'bg-black text-white'
        }`}
      >
        {receipt.status === 'Cancelled'
          ? 'CANCELLED BILL · AUDIT RECORD'
          : mode === 'kot'
            ? 'KITCHEN ORDER TICKET (KOT)'
            : receipt.isReprint
              ? `REPRINT COPY · ${(receipt.channel || 'WALK-IN POS').toUpperCase()}`
              : `TAX INVOICE · ${(receipt.channel || 'WALK-IN POS').toUpperCase()}`}
      </div>

      {receipt.status === 'Cancelled' && (
        <div
          className="mb-1.5 px-2 py-1 border border-red-700 bg-red-50 text-red-900 text-center leading-snug"
          style={{ fontSize: is58 ? '8px' : '9px' }}
        >
          <p className="font-bold uppercase">
            Cancelled by {receipt.cancelledBy || 'Store Owner'}
            {receipt.cancelledAt ? ` · ${receipt.cancelledAt}` : ''}
          </p>
          {receipt.cancelReason && <p className="mt-0.5">Reason: {receipt.cancelReason}</p>}
        </div>
      )}

      {receipt.status !== 'Cancelled' && (receipt.lastEditedAt || (receipt.reprintCount ?? 0) > 0) && (
        <div
          className="mb-1.5 px-2 py-0.5 border border-dashed border-black/60 text-center"
          style={{ fontSize: is58 ? '7.5px' : '8.5px' }}
        >
          {receipt.lastEditedAt ? (
            <span>
              Updated Bill · {receipt.lastEditedAt}
              {receipt.lastEditedBy ? ` (${receipt.lastEditedBy})` : ''}
            </span>
          ) : null}
          {receipt.lastEditedAt && (receipt.reprintCount ?? 0) > 0 ? ' · ' : null}
          {(receipt.reprintCount ?? 0) > 0 ? (
            <span>Reprint #{receipt.reprintCount}</span>
          ) : null}
        </div>
      )}

      {/* METADATA BLOCK */}
      <div
        className="grid grid-cols-2 gap-x-2 gap-y-0.5 pb-2 border-b border-dashed border-black"
        style={{ fontSize: is58 ? '8.5px' : '10px' }}
      >
        <div>
          <span className="font-bold">Bill:</span> {receipt.billNo}
        </div>
        <div className="text-right">
          <span className="font-bold">Pay:</span> {receipt.paymentMethod}
        </div>
        <div className="col-span-2">
          <span className="font-bold">Date:</span> {receipt.dateTime}
        </div>
        <div className="truncate">
          <span className="font-bold">Guest:</span> {receipt.customerName}
        </div>
        <div className="text-right truncate">
          <span className="font-bold">Staff:</span> {receipt.cashierName}
        </div>
        {receipt.customerPhone && (
          <div className="col-span-2 tabular-nums">
            <span className="font-bold">Mobile:</span> {receipt.customerPhone}
          </div>
        )}
      </div>

      {/* ITEMIZED TABLE */}
      <table className="w-full border-collapse my-1.5" style={{ fontSize: is58 ? '9px' : '10px' }}>
        <thead>
          <tr className="border-b border-black font-bold">
            <th className="text-left py-1 pr-1">ITEM</th>
            <th className="text-right py-1 px-1 w-8">QTY</th>
            {mode === 'invoice' && (
              <>
                <th className="text-right py-1 px-1 w-11">RATE</th>
                <th className="text-right py-1 pl-1 w-12">AMT</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {receipt.items.map((item, idx) => (
            <tr key={`${item.sku}-${idx}`} className="border-b border-dotted border-black/40 align-top">
              <td className="py-1 pr-1">
                <div className="font-semibold leading-tight">{item.name}</div>
                {item.addonName && (
                  <div className="leading-tight" style={{ fontSize: is58 ? '8px' : '8.5px' }}>
                    + {item.addonName}
                  </div>
                )}
                <div className="leading-tight opacity-75" style={{ fontSize: '8px' }}>
                  SKU: {item.sku}
                </div>
              </td>
              <td className="text-right py-1 px-1 tabular-nums font-bold">{item.qty}</td>
              {mode === 'invoice' && (
                <>
                  <td className="text-right py-1 px-1 tabular-nums">{item.unitPrice}</td>
                  <td className="text-right py-1 pl-1 tabular-nums font-semibold">
                    {(item.unitPrice * item.qty).toFixed(0)}
                  </td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>

      {/* TOTALS & GST BREAKDOWN */}
      {mode === 'invoice' ? (
        <div className="pt-1.5 border-t border-black flex flex-col gap-0.5" style={{ fontSize: is58 ? '9px' : '10px' }}>
          <div className="flex justify-between">
            <span>
              Items: {receipt.items.length} | Total Qty: {totalQty}
            </span>
            <span className="tabular-nums font-semibold">₹{receipt.subtotal.toFixed(2)}</span>
          </div>
          {receipt.discountAmount > 0 && (
            <div className="flex justify-between">
              <span>Discount ({receipt.discountPercent}%)</span>
              <span className="tabular-nums">-₹{receipt.discountAmount.toFixed(2)}</span>
            </div>
          )}
          {(receipt.loyaltyDiscount ?? 0) > 0 && (
            <div className="flex justify-between">
              <span>Scoop Points ({receipt.pointsRedeemed ?? 0} pts)</span>
              <span className="tabular-nums">
                -₹{(receipt.loyaltyDiscount ?? 0).toFixed(2)}
              </span>
            </div>
          )}
          <div className="flex justify-between">
            <span>Taxable Amount</span>
            <span className="tabular-nums">₹{taxableValue.toFixed(2)}</span>
          </div>
          <div className="flex justify-between">
            <span>CGST @ {halfGstRate}%</span>
            <span className="tabular-nums">₹{cgst.toFixed(2)}</span>
          </div>
          <div className="flex justify-between">
            <span>SGST @ {halfGstRate}%</span>
            <span className="tabular-nums">₹{sgst.toFixed(2)}</span>
          </div>
          {roundOff !== 0 && (
            <div className="flex justify-between">
              <span>Round Off</span>
              <span className="tabular-nums">
                {roundOff > 0 ? '+' : ''}
                {roundOff.toFixed(2)}
              </span>
            </div>
          )}

          {/* GRAND TOTAL BOX */}
          <div
            className="flex justify-between items-center py-1.5 px-1.5 my-1 border-y-2 border-black font-bold"
            style={{ fontSize: is58 ? '12px' : isA4 ? '16px' : '14px' }}
          >
            <span>NET PAYABLE</span>
            <span className="tabular-nums">₹{receipt.grandTotal.toLocaleString('en-IN')}.00</span>
          </div>

          {receipt.pointsEarned > 0 && (
            <div
              className="text-center font-semibold py-0.5 border border-dashed border-black"
              style={{ fontSize: is58 ? '8.5px' : '9.5px' }}
            >
              ★ Earned +{receipt.pointsEarned} Scoop Club Loyalty Points!
            </div>
          )}
        </div>
      ) : (
        <div className="pt-1.5 border-t border-black flex justify-between font-bold text-xs">
          <span>TOTAL ITEMS TO PREPARE</span>
          <span>{totalQty} QTY</span>
        </div>
      )}

      {/* SINGLE PROMINENT UPI QR + LARGER UPI LOGO + CODE-128 BARCODE */}
      <div className="mt-2.5 pt-2.5 border-t border-dashed border-black flex flex-col items-center gap-2.5">
        {qrUrl && (
          <div className="w-full flex flex-col items-center text-center border border-dotted border-black/70 py-2.5 px-2 rounded-xs">
            {mode === 'invoice' ? (
              <div className="mb-2 flex flex-col items-center gap-1">
                <ThermalUpiLogo size={is58 ? 'sm' : isA4 ? 'lg' : 'md'} />
                <span
                  className="font-bold uppercase tracking-wider"
                  style={{ fontSize: is58 ? '8px' : '9px' }}
                >
                  Unified Payments Interface · Scan &amp; Pay
                </span>
              </div>
            ) : (
              <span
                className="font-bold uppercase tracking-wide mb-1.5"
                style={{ fontSize: is58 ? '8.5px' : '10px' }}
              >
                KOT Tracking QR
              </span>
            )}

            <div className="p-1.5 border-2 border-black bg-white inline-block">
              <img
                src={qrUrl}
                alt={mode === 'kot' ? 'KOT QR Code' : 'UPI Payment QR Code'}
                style={{
                  width: qrPixelSize,
                  height: qrPixelSize,
                  imageRendering: 'pixelated',
                }}
              />
            </div>

            {mode === 'invoice' && (
              <div className="mt-1.5 flex flex-col items-center gap-0.5">
                <span className="font-bold" style={{ fontSize: is58 ? '9px' : '10.5px' }}>
                  Pay ₹{receipt.grandTotal} · GPay / PhonePe / Paytm / BHIM
                </span>
                <span className="opacity-85" style={{ fontSize: is58 ? '7.5px' : '8.5px' }}>
                  UPI ID: {upiId}
                </span>
              </div>
            )}
          </div>
        )}

        {/* SCANNABLE CODE-128B INVOICE BARCODE */}
        <div className="w-full pt-1.5 border-t border-dotted border-black flex flex-col items-center">
          <span className="uppercase font-semibold mb-1" style={{ fontSize: '8px' }}>
            Invoice Reference Barcode (Code-128)
          </span>
          <Code128Svg value={cleanBarcodeId} compact={is58} />
        </div>
      </div>

      {/* FOOTER + OCCASIONAL / CALENDAR QUOTE AT BOTTOM */}
      <div
        className="mt-2.5 pt-2 border-t border-dashed border-black text-center flex flex-col gap-0.5"
        style={{ fontSize: is58 ? '8px' : '9px' }}
      >
        <p className="font-bold">100% Pure Veg &amp; Eggless Artisanal Kitchen</p>
        <p className="leading-snug">{settings.receiptFooter}</p>
        <p className="font-semibold mt-0.5">Thank You! Visit {upiPayeeName} Again ♥</p>
        <p className="opacity-70" style={{ fontSize: '7.5px' }}>
          Computer Generated Tax Invoice · E.&amp;O.E.
        </p>

        {mode === 'invoice' && resolvedBillQuote && (
          <div
            className="mt-1.5 py-1.5 px-2 border border-black bg-neutral-100 text-black font-bold leading-snug"
            style={{ fontSize: is58 ? '8px' : isA4 ? '10.5px' : '9px' }}
          >
            ✦ {resolvedBillQuote} ✦
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Dedicated Thermal Print Portal rendered into document.body
 */
export function ThermalPrintPortal({
  receipt,
  outlet,
  settings,
  printerProfile,
  mode,
}: {
  receipt: ThermalReceiptData | null;
  outlet: Outlet;
  settings: StoreSettings;
  printerProfile: PrinterProfile;
  mode: 'invoice' | 'kot';
}) {
  if (!receipt || typeof document === 'undefined') return null;

  const pageRule =
    printerProfile === '58mm-compact'
      ? '@page { size: 58mm auto; margin: 0mm; }'
      : printerProfile === 'a4-invoice'
        ? '@page { size: A4 portrait; margin: 10mm; }'
        : '@page { size: 80mm auto; margin: 0mm; }';

  return createPortal(
    <div className="thermal-print-portal thermal-print-only">
      <style>{pageRule}</style>
      <ThermalReceipt
        receipt={receipt}
        outlet={outlet}
        settings={settings}
        printerProfile={printerProfile}
        mode={mode}
        isPrintTarget
      />
    </div>,
    document.body
  );
}

/**
 * Synchronously triggers browser print while preserving click gesture activation.
 * If running inside a sandboxed preview iframe that ignores window.print(), runs onPrintBlockedFallback()
 * so a crisp vector PDF bill is downloaded instead of silently failing.
 */
export function triggerThermalPrint(onPrintBlockedFallback?: () => void) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  document.body.classList.remove('printing-barcode-sheet');
  document.body.classList.add('printing-thermal-receipt');

  let afterPrintFired = false;
  const cleanup = () => {
    afterPrintFired = true;
    document.body.classList.remove('printing-thermal-receipt');
    window.removeEventListener('afterprint', cleanup);
  };

  window.addEventListener('afterprint', cleanup);

  const startMs = performance.now();
  try {
    window.print();
  } catch {
    cleanup();
    onPrintBlockedFallback?.();
    return;
  }
  const elapsedMs = performance.now() - startMs;

  const inIframe = window.self !== window.top;
  if (elapsedMs < 30 && inIframe) {
    setTimeout(() => {
      if (!afterPrintFired) {
        cleanup();
        onPrintBlockedFallback?.();
      }
    }, 150);
  } else {
    setTimeout(cleanup, 2000);
  }
}
