import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { auth } from '../firebase';
import { Outlet, QuotationDoc, StoreSettings } from '../types/oms';

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: { finalY: number };
};

const PALETTE = {
  chocolate: [65, 25, 2] as [number, number, number],
  berry: [165, 55, 79] as [number, number, number],
  cream: [250, 243, 234] as [number, number, number],
  border: [220, 204, 188] as [number, number, number],
  ink: [32, 22, 16] as [number, number, number],
  muted: [110, 92, 80] as [number, number, number],
  white: [255, 255, 255] as [number, number, number],
};

function sanitizeAscii(text: string | undefined | null): string {
  if (!text) return '';
  return text
    .replace(/₹/g, 'Rs. ')
    .replace(/[–—]/g, '-')
    .replace(/·/g, '|')
    .replace(/•/g, '-')
    .replace(/×/g, 'x')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function fmtInr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `Rs. ${safe.toLocaleString('en-IN')}`;
}

export function buildQuotationA4Pdf(
  quote: QuotationDoc,
  outlet?: Outlet,
  settings?: Partial<StoreSettings>
): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  }) as JsPdfWithAutoTable;

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  let y = 14;

  // Brand Header Band
  doc.setFillColor(...PALETTE.chocolate);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setFillColor(...PALETTE.berry);
  doc.rect(0, 34, pageWidth, 2, 'F');

  doc.setTextColor(...PALETTE.white);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('ONE MORE SCOOP', margin, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('Artisanal Catering, Event Styling & Wedding Production', margin, 20);
  doc.text(
    sanitizeAscii(
      outlet?.address || 'Shop No.2 Hindalco Mall, Renukoot, Sonbhadra, UP 231217'
    ),
    margin,
    25.5
  );
  const fssai = settings?.fssaiNo || 'FSSAI Reg. Available on Desk';
  const gst = settings?.gstin ? ` | GSTIN: ${settings.gstin}` : '';
  doc.text(sanitizeAscii(`${fssai}${gst}`), margin, 30.5);

  // Right Header Quote Badge
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(
    sanitizeAscii(`${quote.quoteNumber} (v${quote.version})`),
    pageWidth - margin,
    14,
    { align: 'right' }
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(sanitizeAscii(`Status: ${quote.status}`), pageWidth - margin, 20, {
    align: 'right',
  });
  doc.text(sanitizeAscii(`Valid Until: ${quote.validUntilDate}`), pageWidth - margin, 25.5, {
    align: 'right',
  });
  doc.text(
    sanitizeAscii(`Date: ${quote.updatedAtIso.slice(0, 10)}`),
    pageWidth - margin,
    30.5,
    { align: 'right' }
  );

  y = 43;

  // Client & Event Overview Box
  doc.setFillColor(...PALETTE.cream);
  doc.setDrawColor(...PALETTE.border);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 24, 2, 2, 'FD');

  doc.setTextColor(...PALETTE.chocolate);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(sanitizeAscii(`EVENT PROPOSAL: ${quote.eventTitle}`), margin + 4, y + 6.5);

  doc.setTextColor(...PALETTE.ink);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    sanitizeAscii(`Client: ${quote.clientName} | Mobile: ${quote.clientPhone}`),
    margin + 4,
    y + 12.5
  );
  doc.text(
    sanitizeAscii(
      `Venue: ${quote.venueName} | Dates: ${quote.eventDateRange} | Supply: ${
        quote.gstSupplyType === 'inter_state' ? 'Inter-State (IGST)' : 'Intra-State (CGST + SGST)'
      }`
    ),
    margin + 4,
    y + 18.5
  );

  y += 30;

  // Group items by functionName (Mandatory vs Optional)
  const coreItems = quote.items.filter((i) => !i.isOptional);
  const optionalItems = quote.items.filter((i) => i.isOptional);

  const functionGroups = new Map<string, typeof coreItems>();
  coreItems.forEach((it) => {
    const key = it.functionName || 'Main Event';
    const arr = functionGroups.get(key) || [];
    arr.push(it);
    functionGroups.set(key, arr);
  });

  if (functionGroups.size === 0) {
    doc.setFontSize(9);
    doc.setTextColor(...PALETTE.muted);
    doc.text('No itemized services added yet.', margin, y);
    y += 8;
  } else {
    functionGroups.forEach((rows, fnName) => {
      if (y > pageHeight - 55) {
        doc.addPage();
        y = 18;
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(...PALETTE.berry);
      doc.text(sanitizeAscii(`FUNCTION: ${fnName.toUpperCase()}`), margin, y);
      y += 2;

      autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        head: [['Service / Item', 'Qty & Unit', 'Rate', 'GST', 'Total']],
        body: rows.map((r) => [
          sanitizeAscii(r.description ? `${r.title} (${r.description})` : r.title),
          sanitizeAscii(`${r.qty} x ${r.unitLabel}`),
          fmtInr(r.unitRateInr),
          `${r.gstRatePercent}%`,
          fmtInr(r.lineTotalInr),
        ]),
        theme: 'grid',
        styles: {
          fontSize: 8,
          cellPadding: 2.2,
          textColor: PALETTE.ink,
          lineColor: PALETTE.border,
        },
        headStyles: {
          fillColor: PALETTE.chocolate,
          textColor: PALETTE.white,
          fontStyle: 'bold',
        },
        columnStyles: {
          1: { halign: 'center', cellWidth: 32 },
          2: { halign: 'right', cellWidth: 26 },
          3: { halign: 'center', cellWidth: 16 },
          4: { halign: 'right', cellWidth: 28, fontStyle: 'bold' },
        },
      });

      y = (doc.lastAutoTable?.finalY ?? y + 20) + 6;
    });
  }

  // Optional Add-Ons Section
  if (optionalItems.length > 0) {
    if (y > pageHeight - 50) {
      doc.addPage();
      y = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...PALETTE.chocolate);
    doc.text('OPTIONAL UPGRADES & ADD-ONS (NOT INCLUDED IN GRAND TOTAL)', margin, y);
    y += 2;

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Function', 'Optional Service', 'Qty & Unit', 'Rate', 'Est. Total']],
      body: optionalItems.map((r) => [
        sanitizeAscii(r.functionName),
        sanitizeAscii(r.title),
        sanitizeAscii(`${r.qty} x ${r.unitLabel}`),
        fmtInr(r.unitRateInr),
        fmtInr(r.lineTotalInr),
      ]),
      theme: 'grid',
      styles: { fontSize: 7.8, cellPadding: 2, textColor: PALETTE.muted },
      headStyles: { fillColor: [92, 46, 20], textColor: PALETTE.white },
    });
    y = (doc.lastAutoTable?.finalY ?? y + 18) + 6;
  }

  // Financial Summary & Tax Breakdown Box
  if (y > pageHeight - 70) {
    doc.addPage();
    y = 18;
  }

  const summaryRows: Array<[string, string]> = [
    ['Services Subtotal (Taxable Base)', fmtInr(quote.subtotalInr)],
  ];
  if (quote.additionalChargesTotalInr > 0) {
    summaryRows.push(['Additional Logistics / Charges', fmtInr(quote.additionalChargesTotalInr)]);
  }
  if (quote.discountAmountInr > 0) {
    summaryRows.push([
      sanitizeAscii(`Special Discount${quote.discountReason ? ` (${quote.discountReason})` : ''}`),
      `- ${fmtInr(quote.discountAmountInr)}`,
    ]);
  }
  summaryRows.push(['Net Taxable Value', fmtInr(quote.taxableValueInr)]);
  if (quote.gstSupplyType === 'inter_state') {
    summaryRows.push(['IGST', fmtInr(quote.igstInr)]);
  } else {
    summaryRows.push(['CGST', fmtInr(quote.cgstInr)]);
    summaryRows.push(['SGST', fmtInr(quote.sgstInr)]);
  }
  summaryRows.push(['GRAND TOTAL PROPOSAL VALUE', fmtInr(quote.grandTotalInr)]);

  autoTable(doc, {
    startY: y,
    margin: { left: pageWidth - margin - 95, right: margin },
    body: summaryRows,
    theme: 'plain',
    styles: { fontSize: 8.5, cellPadding: 1.8, textColor: PALETTE.ink },
    columnStyles: {
      0: { fontStyle: 'bold' },
      1: { halign: 'right', fontStyle: 'bold' },
    },
    didParseCell(data) {
      if (data.row.index === summaryRows.length - 1) {
        data.cell.styles.fillColor = PALETTE.chocolate;
        data.cell.styles.textColor = PALETTE.white;
        data.cell.styles.fontSize = 9.5;
        data.cell.styles.cellPadding = 2.8;
      }
    },
  });

  y = (doc.lastAutoTable?.finalY ?? y + 32) + 6;

  // Payment Milestones Table
  if (quote.milestones.length > 0) {
    if (y > pageHeight - 55) {
      doc.addPage();
      y = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...PALETTE.chocolate);
    doc.text('PAYMENT SCHEDULE & MILESTONES', margin, y);
    y += 2;

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Milestone Description', 'Share %', 'Amount', 'Due Stage']],
      body: quote.milestones.map((m) => [
        sanitizeAscii(m.label),
        `${m.percent}%`,
        fmtInr(m.amountInr),
        sanitizeAscii(m.dueWhen),
      ]),
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2, lineColor: PALETTE.border },
      headStyles: { fillColor: PALETTE.berry, textColor: PALETTE.white },
      columnStyles: {
        1: { halign: 'center', cellWidth: 20 },
        2: { halign: 'right', cellWidth: 28, fontStyle: 'bold' },
      },
    });
    y = (doc.lastAutoTable?.finalY ?? y + 20) + 6;
  }

  // Terms & Conditions + Signatory
  if (y > pageHeight - 45) {
    doc.addPage();
    y = 18;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...PALETTE.chocolate);
  doc.text('TERMS & CONDITIONS', margin, y);
  y += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...PALETTE.muted);
  const termsLines = doc.splitTextToSize(
    sanitizeAscii(quote.termsAndConditions),
    pageWidth - margin * 2
  );
  doc.text(termsLines, margin, y);
  y += termsLines.length * 3.8 + 8;

  if (y < pageHeight - 20) {
    doc.setDrawColor(...PALETTE.border);
    doc.line(margin, y + 6, margin + 55, y + 6);
    doc.line(pageWidth - margin - 55, y + 6, pageWidth - margin, y + 6);
    doc.setFontSize(7.5);
    doc.text('Client Acceptance Signature', margin, y + 10);
    doc.text('For One More Scoop Events', pageWidth - margin, y + 10, { align: 'right' });
  }

  // Footers
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(7.5);
    doc.setTextColor(...PALETTE.muted);
    doc.text(
      sanitizeAscii(
        `One More Scoop Event Architecture | ${quote.quoteNumber} v${quote.version} | Page ${i} of ${pageCount}`
      ),
      pageWidth / 2,
      pageHeight - 7,
      { align: 'center' }
    );
  }

  return doc;
}

export function downloadQuotationPdf(
  quote: QuotationDoc,
  outlet?: Outlet,
  settings?: Partial<StoreSettings>
): string {
  const doc = buildQuotationA4Pdf(quote, outlet, settings);
  const filename = `${quote.quoteNumber}_v${quote.version}_${quote.clientName.replace(/[^a-z0-9]+/gi, '_')}.pdf`;
  doc.save(filename);
  return filename;
}

export async function hostQuotationPdfAndBuildShareUrls(
  quote: QuotationDoc,
  outlet?: Outlet,
  settings?: Partial<StoreSettings>
): Promise<{ pdfUrl: string; whatsappUrl: string }> {
  const doc = buildQuotationA4Pdf(quote, outlet, settings);
  const filename = `${quote.quoteNumber}_v${quote.version}.pdf`;
  const pdfBase64 = doc.output('datauristring');
  const token = await auth.currentUser?.getIdToken().catch(() => undefined);

  const res = await fetch('/api/invoices/host-pdf', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ filename, pdfBase64 }),
  });

  if (!res.ok) {
    throw new Error('Could not host quotation PDF link for WhatsApp sharing.');
  }
  const data = (await res.json()) as { pdfUrl: string };
  const cleanPhone = quote.clientPhone.replace(/\D/g, '');
  const phoneWithCode = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
  const msg = encodeURIComponent(
    `Namaste ${quote.clientName}! Here is your One More Scoop Event Proposal (${quote.quoteNumber} v${quote.version}) for ${quote.eventTitle} — Grand Total: ₹${quote.grandTotalInr.toLocaleString(
      'en-IN'
    )}. Download A4 PDF Quotation: ${data.pdfUrl}`
  );
  return {
    pdfUrl: data.pdfUrl,
    whatsappUrl: `https://wa.me/${phoneWithCode}?text=${msg}`,
  };
}
