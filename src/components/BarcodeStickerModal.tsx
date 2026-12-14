import { jsPDF } from 'jspdf';
import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { MenuCategory, MenuItem } from '../types/oms';
import { encodeCode128B } from '../utils/thermalCodes';

export type A4StickerPresetId = '21-up' | '24-up' | '18-up' | '40-up';

interface A4StickerPreset {
  id: A4StickerPresetId;
  label: string;
  sizeNote: string;
  cols: number;
  rows: number;
  marginTopMm: number;
  marginLeftMm: number;
  stickerWidthMm: number;
  stickerHeightMm: number;
  colGapMm: number;
  rowGapMm: number;
  barcodeWidthMm: number;
  barcodeHeightMm: number;
  compactText: boolean;
}

const A4_STICKER_PRESETS: A4StickerPreset[] = [
  {
    id: '24-up',
    label: '24-Up Universal (3×8)',
    sizeNote: '64 × 34 mm · Standard A4 Sticker / Counter Sheet',
    cols: 3,
    rows: 8,
    marginTopMm: 8,
    marginLeftMm: 6.5,
    stickerWidthMm: 64,
    stickerHeightMm: 33.8,
    colGapMm: 2.5,
    rowGapMm: 1.5,
    barcodeWidthMm: 48,
    barcodeHeightMm: 13,
    compactText: false,
  },
  {
    id: '21-up',
    label: '21-Up Avery/Oddy (3×7)',
    sizeNote: '63.5 × 38.1 mm · Avery L7160 / Oddy ST-21',
    cols: 3,
    rows: 7,
    marginTopMm: 15.15,
    marginLeftMm: 7.25,
    stickerWidthMm: 63.5,
    stickerHeightMm: 38.1,
    colGapMm: 2.5,
    rowGapMm: 0,
    barcodeWidthMm: 50,
    barcodeHeightMm: 14.5,
    compactText: false,
  },
  {
    id: '18-up',
    label: '18-Up Large Tub (3×6)',
    sizeNote: '64 × 45 mm · Tubs, Cakes & Gift Boxes',
    cols: 3,
    rows: 6,
    marginTopMm: 8.5,
    marginLeftMm: 6,
    stickerWidthMm: 64,
    stickerHeightMm: 45,
    colGapMm: 3,
    rowGapMm: 2,
    barcodeWidthMm: 52,
    barcodeHeightMm: 16,
    compactText: false,
  },
  {
    id: '40-up',
    label: '40-Up Compact (4×10)',
    sizeNote: '48.5 × 25.4 mm · Jars, Bottles & Cones',
    cols: 4,
    rows: 10,
    marginTopMm: 13,
    marginLeftMm: 5.5,
    stickerWidthMm: 48.6,
    stickerHeightMm: 25.4,
    colGapMm: 1.5,
    rowGapMm: 1.8,
    barcodeWidthMm: 38,
    barcodeHeightMm: 10,
    compactText: true,
  },
];

interface BarcodeStickerModalProps {
  open: boolean;
  onClose: () => void;
  menuItems: MenuItem[];
  menuCategories: MenuCategory[];
  skuById: Map<string, string>;
  brandName?: string;
  onQuickAddToBill: (item: MenuItem, sku: string) => void;
  onNotify?: (message: string) => void;
}

function sanitizePdfText(raw: string): string {
  return raw
    .replace(/₹/g, 'Rs.')
    .replace(/[–—]/g, '-')
    .replace(/·/g, '|')
    .replace(/•/g, '-')
    .replace(/×/g, 'x')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function fitPdfText(doc: jsPDF, text: string, maxWidthMm: number): string {
  const clean = sanitizePdfText(text);
  if (doc.getTextWidth(clean) <= maxWidthMm) return clean;
  let cut = clean;
  while (cut.length > 3 && doc.getTextWidth(`${cut}...`) > maxWidthMm) {
    cut = cut.slice(0, -1);
  }
  return `${cut}...`;
}

function saveA4BarcodeStickerPdf(params: {
  pages: Array<Array<{ key: string; item: MenuItem; sku: string }>>;
  preset: A4StickerPreset;
  brandName: string;
  showCutGuides: boolean;
  showBrandAndPrice: boolean;
}): string {
  const { pages, preset, brandName, showCutGuides, showBrandAndPrice } = params;
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const cleanBrand = sanitizePdfText(brandName) || 'One More Scoop';

  pages.forEach((pageItems, pageIndex) => {
    if (pageIndex > 0) {
      doc.addPage('a4', 'portrait');
    }

    pageItems.forEach((entry, idx) => {
      const col = idx % preset.cols;
      const row = Math.floor(idx / preset.cols);
      const x = preset.marginLeftMm + col * (preset.stickerWidthMm + preset.colGapMm);
      const y = preset.marginTopMm + row * (preset.stickerHeightMm + preset.rowGapMm);

      // Clean white label background
      doc.setFillColor(255, 255, 255);
      doc.rect(x, y, preset.stickerWidthMm, preset.stickerHeightMm, 'F');

      // Optional dashed cut lines for plain A4 paper scissors/trimmer cutting
      if (showCutGuides) {
        doc.setDrawColor(165, 165, 165);
        doc.setLineWidth(0.25);
        doc.setLineDashPattern([1.2, 1.2], 0);
        doc.rect(x, y, preset.stickerWidthMm, preset.stickerHeightMm, 'S');
        doc.setLineDashPattern([], 0);
      }

      const centerX = x + preset.stickerWidthMm / 2;
      const innerMaxW = preset.stickerWidthMm - 4;
      let cursorY = y + (preset.compactText ? 3.2 : 4.2);

      if (showBrandAndPrice) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(preset.compactText ? 5.6 : 6.4);
        doc.setTextColor(70, 70, 70);
        const topLine = fitPdfText(
          doc,
          `${cleanBrand.toUpperCase()} | Rs.${entry.item.price}`,
          innerMaxW
        );
        doc.text(topLine, centerX, cursorY, { align: 'center' });
        cursorY += preset.compactText ? 3.1 : 3.7;
      }

      // Item Name
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(preset.compactText ? 7.2 : 8.5);
      doc.setTextColor(0, 0, 0);
      const itemTitle = fitPdfText(doc, entry.item.name, innerMaxW);
      doc.text(itemTitle, centerX, cursorY, { align: 'center' });

      // Razor-sharp vector Code-128 bars calibrated in physical mm
      const encoded = encodeCode128B(entry.sku);
      const moduleMm = preset.barcodeWidthMm / encoded.totalModules;
      const barcodeX = x + (preset.stickerWidthMm - preset.barcodeWidthMm) / 2;
      const barcodeY =
        y + preset.stickerHeightMm - preset.barcodeHeightMm - (preset.compactText ? 4.2 : 5.4);

      doc.setFillColor(0, 0, 0);
      for (const bar of encoded.bars) {
        doc.rect(
          barcodeX + bar.x * moduleMm,
          barcodeY,
          bar.width * moduleMm,
          preset.barcodeHeightMm,
          'F'
        );
      }

      // Human-readable SKU code centered under barcode
      doc.setFont('courier', 'bold');
      doc.setFontSize(preset.compactText ? 7 : 8.2);
      doc.setTextColor(0, 0, 0);
      doc.text(
        `*${encoded.encodedText}*`,
        centerX,
        barcodeY + preset.barcodeHeightMm + (preset.compactText ? 2.6 : 3.2),
        { align: 'center' }
      );
    });
  });

  const filename = `OneMoreScoop-Barcodes-A4-${preset.id}.pdf`;
  doc.save(filename);
  return filename;
}

function PrintCode128Svg({
  value,
  widthMm,
  heightMm,
  compact,
}: {
  value: string;
  widthMm: number;
  heightMm: number;
  compact: boolean;
}) {
  const encoded = useMemo(() => encodeCode128B(value), [value]);
  const svgHeight = 40;
  return (
    <div className="flex flex-col items-center justify-center w-full">
      <svg
        viewBox={`0 0 ${encoded.totalModules} ${svgHeight}`}
        style={{ width: `${widthMm}mm`, height: `${heightMm}mm` }}
        preserveAspectRatio="none"
        shapeRendering="crispEdges"
        role="img"
        aria-label={`Barcode ${encoded.encodedText}`}
      >
        <rect x="0" y="0" width={encoded.totalModules} height={svgHeight} fill="#FFFFFF" />
        {encoded.bars.map((bar, idx) => (
          <rect
            key={idx}
            x={bar.x}
            y="0"
            width={bar.width}
            height={svgHeight}
            fill="#000000"
          />
        ))}
      </svg>
      <span
        className="font-mono font-bold text-black leading-none"
        style={{
          fontSize: compact ? '7.5pt' : '8.5pt',
          letterSpacing: '0.16em',
          marginTop: '0.8mm',
        }}
      >
        *{encoded.encodedText}*
      </span>
    </div>
  );
}

function ScreenCode128Preview({ value }: { value: string }) {
  const encoded = useMemo(() => encodeCode128B(value), [value]);
  return (
    <div className="flex flex-col items-center w-full">
      <svg
        viewBox={`0 0 ${encoded.totalModules} 36`}
        className="w-full max-w-[200px] h-[34px]"
        preserveAspectRatio="none"
        shapeRendering="crispEdges"
        role="img"
        aria-label={`SKU Barcode ${encoded.encodedText}`}
      >
        <rect x="0" y="0" width={encoded.totalModules} height="36" fill="#FFFFFF" />
        {encoded.bars.map((bar, idx) => (
          <rect key={idx} x={bar.x} y="0" width={bar.width} height="36" fill="#000000" />
        ))}
      </svg>
      <span className="font-mono text-[10px] tracking-[0.2em] text-black font-semibold mt-0.5 tabular-nums">
        *{encoded.encodedText}*
      </span>
    </div>
  );
}

export function BarcodeStickerModal({
  open,
  onClose,
  menuItems,
  menuCategories,
  skuById,
  brandName = 'One More Scoop',
  onQuickAddToBill,
  onNotify,
}: BarcodeStickerModalProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | MenuCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [presetId, setPresetId] = useState<A4StickerPresetId>('24-up');
  const [showCutGuides, setShowCutGuides] = useState(true);
  const [showBrandAndPrice, setShowBrandAndPrice] = useState(true);
  const [copiesById, setCopiesById] = useState<Record<string, number>>({});
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const preset = useMemo(
    () => A4_STICKER_PRESETS.find((p) => p.id === presetId) ?? A4_STICKER_PRESETS[0],
    [presetId]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (!q) return true;
      const sku = (skuById.get(item.id) ?? '').toLowerCase();
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        sku.includes(q)
      );
    });
  }, [menuItems, selectedCategory, searchQuery, skuById]);

  const getCopies = (id: string): number => {
    return id in copiesById ? copiesById[id] : 1;
  };

  const setItemCopies = (id: string, nextCount: number) => {
    const clamped = Math.max(0, Math.min(40, nextCount));
    setCopiesById((prev) => ({ ...prev, [id]: clamped }));
  };

  const applyBulkToFiltered = (mode: 'one' | 'plusOne' | 'clear') => {
    setCopiesById((prev) => {
      const next = { ...prev };
      for (const item of filteredItems) {
        const cur = item.id in next ? next[item.id] : 1;
        if (mode === 'one') next[item.id] = 1;
        else if (mode === 'plusOne') next[item.id] = Math.min(40, cur + 1);
        else next[item.id] = 0;
      }
      return next;
    });
  };

  const stickerQueue = useMemo(() => {
    const queue: Array<{ key: string; item: MenuItem; sku: string }> = [];
    for (const item of filteredItems) {
      const count = item.id in copiesById ? copiesById[item.id] : 1;
      if (count <= 0) continue;
      const sku = skuById.get(item.id) ?? 'OMS1000';
      for (let i = 0; i < count; i++) {
        queue.push({ key: `${item.id}-${i}`, item, sku });
      }
    }
    return queue;
  }, [filteredItems, copiesById, skuById]);

  const labelsPerPage = preset.cols * preset.rows;

  const stickerPages = useMemo(() => {
    if (stickerQueue.length === 0) return [];
    const pages: Array<Array<{ key: string; item: MenuItem; sku: string }>> = [];
    for (let i = 0; i < stickerQueue.length; i += labelsPerPage) {
      pages.push(stickerQueue.slice(i, i + labelsPerPage));
    }
    return pages;
  }, [stickerQueue, labelsPerPage]);

  const handleSavePdf = (reasonPrefix?: string) => {
    if (stickerPages.length === 0) return;
    setIsExportingPdf(true);
    try {
      const filename = saveA4BarcodeStickerPdf({
        pages: stickerPages,
        preset,
        brandName,
        showCutGuides,
        showBrandAndPrice,
      });
      const msg = reasonPrefix
        ? `${reasonPrefix} Saved ${filename} (${stickerQueue.length} stickers · ${stickerPages.length} A4 ${stickerPages.length === 1 ? 'page' : 'pages'}).`
        : `Saved ${filename} (${stickerQueue.length} stickers · ${stickerPages.length} A4 ${stickerPages.length === 1 ? 'page' : 'pages'}).`;
      setActionNotice(msg);
      onNotify?.(msg);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Could not generate A4 barcode PDF.';
      setActionNotice(errMsg);
      onNotify?.(errMsg);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handlePrintA4 = () => {
    if (stickerPages.length === 0 || typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    setActionNotice(null);
    document.body.classList.remove('printing-thermal-receipt');
    document.body.classList.add('printing-barcode-sheet');

    let afterPrintFired = false;
    const cleanup = () => {
      afterPrintFired = true;
      document.body.classList.remove('printing-barcode-sheet');
      window.removeEventListener('afterprint', cleanup);
    };

    window.addEventListener('afterprint', cleanup);

    const startMs = performance.now();
    try {
      window.print();
    } catch {
      cleanup();
      handleSavePdf('Browser blocked direct print —');
      return;
    }
    const elapsedMs = performance.now() - startMs;

    const inIframe = window.self !== window.top;
    if (elapsedMs < 30 && inIframe) {
      setTimeout(() => {
        if (!afterPrintFired) {
          cleanup();
          handleSavePdf('Preview iframe blocks native print dialog —');
        }
      }, 150);
    } else {
      setTimeout(cleanup, 2000);
    }
  };

  if (!open) return null;

  const pageCount = stickerPages.length;
  const pageMarginCss = `${preset.marginTopMm}mm ${preset.marginLeftMm}mm`;
  const printablePageHeightMm = Math.round(
    preset.rows * preset.stickerHeightMm + Math.max(0, preset.rows - 1) * preset.rowGapMm
  );

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-light-on-surface/55 p-3 sm:p-5 no-print"
        role="dialog"
        aria-modal="true"
        aria-label="Product SKU Barcodes"
      >
        <div className="w-full max-w-5xl max-h-[90vh] rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-2xl flex flex-col overflow-hidden">
          {/* Modal Header */}
          <div className="px-gutter-xl py-gutter-md bg-light-primary text-light-on-primary flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-headline text-title-lg">
                Product SKU Barcode &amp; A4 Sticker Sheet (Code-128)
              </h3>
              <p className="font-body text-label-sm text-light-on-primary-container">
                Universal Code-128 labels ready for USB/Bluetooth scanner guns, direct A4 printing &amp; PDF export
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={stickerQueue.length === 0 || isExportingPdf}
                onClick={() => handleSavePdf()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-secondary text-light-on-secondary font-label text-label-md hover:opacity-95 disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  picture_as_pdf
                </span>
                <span className="tabular-nums">
                  {isExportingPdf ? 'Creating PDF...' : 'Save A4 PDF'}
                </span>
              </button>
              <button
                type="button"
                disabled={stickerQueue.length === 0}
                onClick={handlePrintA4}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-light-primary font-label text-label-md hover:bg-light-surface-container-low disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  print
                </span>
                <span className="tabular-nums">
                  Print A4 ({stickerQueue.length} · {pageCount}{' '}
                  {pageCount === 1 ? 'pg' : 'pgs'})
                </span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Barcode Sheet"
                className="p-2 rounded-full hover:bg-light-primary-container cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
          </div>

          {/* Filter & Universal A4 Size Configuration Bar */}
          <div className="px-gutter-xl py-gutter-md bg-light-surface-container-low border-b border-light-outline-variant/60 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Universal A4 Sticker Layout Selector */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-label text-label-sm text-light-on-surface-variant mr-1">
                  A4 Size:
                </span>
                {A4_STICKER_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPresetId(p.id)}
                    title={p.sizeNote}
                    className={`px-3 py-1.5 rounded-md font-label text-label-sm border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      presetId === p.id
                        ? 'bg-light-primary text-light-on-primary border-light-primary'
                        : 'bg-white text-light-on-surface border-light-outline-variant hover:bg-light-surface-container'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Print Switches */}
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-1.5 cursor-pointer font-label text-label-sm text-light-on-surface">
                  <input
                    type="checkbox"
                    checked={showCutGuides}
                    onChange={(e) => setShowCutGuides(e.target.checked)}
                    className="w-4 h-4 accent-light-primary"
                  />
                  <span>Dashed Cut Lines</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer font-label text-label-sm text-light-on-surface">
                  <input
                    type="checkbox"
                    checked={showBrandAndPrice}
                    onChange={(e) => setShowBrandAndPrice(e.target.checked)}
                    className="w-4 h-4 accent-light-primary"
                  />
                  <span>Brand &amp; ₹MRP</span>
                </label>
              </div>
            </div>

            {/* Search, Category Tabs & Quick Copies */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search item or SKU (e.g. OMS1001)..."
                  className="px-3 py-1.5 rounded-md border border-light-outline-variant bg-white font-body text-body-sm w-56 focus:outline-none focus:ring-2 focus:ring-light-primary"
                />
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value as 'All' | MenuCategory)}
                  aria-label="Filter by category"
                  className="px-3 py-1.5 rounded-md border border-light-outline-variant bg-white font-label text-label-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
                >
                  <option value="All">All Categories ({menuItems.length})</option>
                  {menuCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                  {preset.sizeNote}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => applyBulkToFiltered('one')}
                  className="px-2.5 py-1 rounded-md border border-light-outline-variant bg-white font-label text-[11px] text-light-on-surface hover:bg-light-surface-container whitespace-nowrap cursor-pointer"
                >
                  1x Each
                </button>
                <button
                  type="button"
                  onClick={() => applyBulkToFiltered('plusOne')}
                  className="px-2.5 py-1 rounded-md border border-light-outline-variant bg-white font-label text-[11px] text-light-on-surface hover:bg-light-surface-container whitespace-nowrap cursor-pointer"
                >
                  +1 All Visible
                </button>
                <button
                  type="button"
                  onClick={() => applyBulkToFiltered('clear')}
                  className="px-2.5 py-1 rounded-md border border-light-outline-variant bg-white font-label text-[11px] text-light-secondary hover:bg-light-surface-container whitespace-nowrap cursor-pointer"
                >
                  Clear Visible
                </button>
              </div>
            </div>

            {actionNotice && (
              <div className="rounded-md bg-success-container text-on-success-container px-3 py-2 flex items-center justify-between gap-2 text-body-sm font-body">
                <span>{actionNotice}</span>
                <button
                  type="button"
                  onClick={() => setActionNotice(null)}
                  className="text-xs font-label underline shrink-0 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}
          </div>

          {/* Item Barcode Grid */}
          <div className="p-gutter-xl overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
            {filteredItems.length === 0 ? (
              <div className="col-span-full py-12 text-center text-light-on-surface-variant font-body text-body-md">
                No menu items match your search or category filter.
              </div>
            ) : (
              filteredItems.map((item) => {
                const sku = skuById.get(item.id) ?? 'OMS1000';
                const copies = getCopies(item.id);
                return (
                  <div
                    key={item.id}
                    className={`rounded-md bg-white border p-gutter-md flex flex-col justify-between gap-2.5 transition-opacity ${
                      copies === 0
                        ? 'border-light-outline-variant/40 opacity-60'
                        : 'border-light-outline-variant/80'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-title text-title-sm text-light-on-surface truncate">
                          {item.name}
                        </p>
                        <p className="font-body text-label-sm text-light-on-surface-variant tabular-nums">
                          {item.category} · ₹{item.price}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onQuickAddToBill(item, sku)}
                        className="px-2.5 py-1 rounded-full bg-light-primary text-light-on-primary font-label text-[11px] whitespace-nowrap shrink-0 cursor-pointer hover:bg-light-primary-container"
                      >
                        + Bill
                      </button>
                    </div>

                    <div className="py-1">
                      <ScreenCode128Preview value={sku} />
                    </div>

                    <div className="pt-2 border-t border-light-outline-variant/40 flex items-center justify-between gap-2">
                      <span className="font-label text-[11px] text-light-on-surface-variant">
                        Sticker Copies
                      </span>
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setItemCopies(item.id, copies - 1)}
                          aria-label={`Decrease copies for ${item.name}`}
                          className="w-6 h-6 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-mono text-xs flex items-center justify-center hover:bg-light-surface-container cursor-pointer"
                        >
                          -
                        </button>
                        <span className="w-7 text-center font-mono text-xs font-semibold tabular-nums text-light-on-surface">
                          {copies}
                        </span>
                        <button
                          type="button"
                          onClick={() => setItemCopies(item.id, copies + 1)}
                          aria-label={`Increase copies for ${item.name}`}
                          className="w-6 h-6 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-mono text-xs flex items-center justify-center hover:bg-light-surface-container cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Bottom Print Tip Footer */}
          <div className="px-gutter-xl py-2.5 bg-light-surface-container-low border-t border-light-outline-variant/60 flex flex-wrap items-center justify-between gap-2 text-[11px] text-light-on-surface-variant font-body">
            <span>
              Tip: Use <strong>Save A4 PDF</strong> for crisp 100% vector barcodes at exact A4 size (print at <strong>Actual Size / 100%</strong>).
            </span>
            <span className="font-mono tabular-nums">
              {stickerQueue.length} stickers queued across {pageCount} A4{' '}
              {pageCount === 1 ? 'page' : 'pages'}
            </span>
          </div>
        </div>
      </div>

      {/* Dedicated A4 Print-Only Portal */}
      {typeof document !== 'undefined' &&
        stickerPages.length > 0 &&
        createPortal(
          <div className="barcode-print-portal thermal-print-only">
            <style>{`@page { size: A4 portrait; margin: ${pageMarginCss}; }`}</style>
            {stickerPages.map((pageItems, pageIndex) => {
              const isLastPage = pageIndex === stickerPages.length - 1;
              return (
                <div
                  key={`a4-page-${pageIndex}`}
                  style={{
                    width: '100%',
                    height: `${printablePageHeightMm}mm`,
                    display: 'grid',
                    gridTemplateColumns: `repeat(${preset.cols}, 1fr)`,
                    gridTemplateRows: `repeat(${preset.rows}, 1fr)`,
                    columnGap: `${preset.colGapMm}mm`,
                    rowGap: `${preset.rowGapMm}mm`,
                    pageBreakAfter: isLastPage ? 'auto' : 'always',
                    breakAfter: isLastPage ? 'auto' : 'page',
                    backgroundColor: '#FFFFFF',
                    color: '#000000',
                    boxSizing: 'border-box',
                  }}
                >
                  {pageItems.map((entry) => (
                    <div
                      key={entry.key}
                      style={{
                        border: showCutGuides ? '0.35mm dashed #A3A3A3' : 'none',
                        borderRadius: showCutGuides ? '1.5mm' : '0',
                        padding: preset.compactText ? '1.2mm 1.5mm' : '1.8mm 2.2mm',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        textAlign: 'center',
                        overflow: 'hidden',
                        backgroundColor: '#FFFFFF',
                        boxSizing: 'border-box',
                      }}
                    >
                      <div className="w-full overflow-hidden">
                        {showBrandAndPrice && (
                          <p
                            className="font-sans uppercase font-bold tracking-wider text-black truncate leading-tight"
                            style={{ fontSize: preset.compactText ? '5.8pt' : '6.5pt' }}
                          >
                            {brandName} · ₹{entry.item.price}
                          </p>
                        )}
                        <p
                          className="font-sans font-bold text-black truncate leading-tight"
                          style={{
                            fontSize: preset.compactText ? '7.5pt' : '8.8pt',
                            marginTop: showBrandAndPrice ? '0.4mm' : '0',
                          }}
                        >
                          {entry.item.name}
                        </p>
                      </div>

                      <PrintCode128Svg
                        value={entry.sku}
                        widthMm={preset.barcodeWidthMm}
                        heightMm={preset.barcodeHeightMm}
                        compact={preset.compactText}
                      />
                    </div>
                  ))}
                </div>
              );
            })}
          </div>,
          document.body
        )}
    </>
  );
}
