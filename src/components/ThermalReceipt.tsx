import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { STITCH_LOGO_URL } from '../data/seedData';
import { Outlet, PrinterProfile, StoreSettings } from '../types/oms';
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
  gstRatePercent: number;
  gstAmount: number;
  grandTotal: number;
  pointsEarned: number;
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
        className="font-mono tracking-[0.22em] text-black font-semibold mt-0.5"
        style={{ fontSize: compact ? '9px' : '10.5px' }}
      >
        *{encoded.encodedText}*
      </span>
    </div>
  );
}

export function ThermalReceipt({
  receipt,
  outlet,
  settings,
  printerProfile,
  mode = 'invoice',
  isPrintTarget = false,
}: ThermalReceiptProps) {
  const [qrUrl, setQrUrl] = useState<string>('');
  const [logoError, setLogoError] = useState(false);

  const is58 = printerProfile === '58mm-compact';
  const isA4 = printerProfile === 'a4-invoice';

  const upiId = settings.upiId?.trim() || 'onemorescoop.renukoot@upi';
  const upiPayeeName = settings.upiPayeeName?.trim() || 'One More Scoop';
  const gstin = settings.gstin?.trim() || '09AAACO1289F1Z5';
  const fssaiNo = settings.fssaiNo?.trim() || '12724055000482';
  const logoSrc = settings.theme.brandLogoUrl || STITCH_LOGO_URL;

  const cleanBarcodeId = receipt.billNo.replace(/^#/, '');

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

    generateThermalQrDataUrl(payload, is58 ? 132 : 168)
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
  const taxableValue = Math.max(0, receipt.subtotal - receipt.discountAmount);
  const halfGstRate = (receipt.gstRatePercent / 2).toFixed(1).replace(/\.0$/, '');
  const cgst = Number((receipt.gstAmount / 2).toFixed(2));
  const sgst = Number((receipt.gstAmount - cgst).toFixed(2));
  const exactTotal = taxableValue + receipt.gstAmount;
  const roundOff = Number((receipt.grandTotal - exactTotal).toFixed(2));

  // Paper dimensions calibrated precisely for TVS RP3160 (80mm roll -> 72mm printable width), 58mm roll (-> 48mm printable), or A4
  const paperWidthStyle: React.CSSProperties = is58
    ? { width: '54mm', maxWidth: '54mm', padding: '3mm 2.5mm', fontSize: '10px', lineHeight: '1.32' }
    : isA4
      ? { width: '100%', maxWidth: '175mm', padding: '8mm 9mm', fontSize: '12.5px', lineHeight: '1.45' }
      : { width: '76mm', maxWidth: '76mm', padding: '3.5mm 3mm', fontSize: '11px', lineHeight: '1.36' };

  const receiptBody = (
    <div
      className={`bg-white text-black mx-auto font-mono select-text ${
        isPrintTarget ? '' : 'border border-neutral-300 shadow-md rounded-sm'
      }`}
      style={paperWidthStyle}
    >
      {/* BRANDING & LOGO HEADER */}
      <div className="flex flex-col items-center text-center pb-2 border-b border-dashed border-black">
        <div
          className="flex items-center justify-center mb-1.5 overflow-hidden"
          style={{ width: is58 ? '46px' : isA4 ? '78px' : '62px', height: is58 ? '34px' : isA4 ? '56px' : '44px' }}
        >
          {!logoError ? (
            <img
              src={logoSrc}
              alt="One More Scoop"
              referrerPolicy="no-referrer"
              onError={() => setLogoError(true)}
              className="w-full h-full object-contain thermal-logo-print"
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
          ONE MORE SCOOP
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
            className="w-full mt-1.5 pt-1 border-t border-dotted border-black flex flex-col items-center gap-0.5"
            style={{ fontSize: is58 ? '8px' : '9px' }}
          >
            <span>GSTIN: {gstin}</span>
            <span>FSSAI Lic: {fssaiNo}</span>
          </div>
        )}
      </div>

      {/* DOCUMENT TITLE BAND */}
      <div className="py-1 text-center border-b border-black bg-black text-white font-bold tracking-widest uppercase my-1.5">
        {mode === 'kot' ? 'KITCHEN ORDER TICKET (KOT)' : 'TAX INVOICE · WALK-IN POS'}
      </div>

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
          <div className="col-span-2">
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

      {/* QR CODE + BARCODE SECTION */}
      <div className="mt-2.5 pt-2 border-t border-dashed border-black flex flex-col items-center gap-2.5">
        {/* UPI PAYMENT / VERIFICATION QR CODE */}
        {qrUrl && (
          <div className="flex flex-col items-center text-center">
            <span
              className="font-bold uppercase tracking-wide mb-1"
              style={{ fontSize: is58 ? '8.5px' : '9.5px' }}
            >
              {mode === 'kot' ? 'KOT Tracking QR' : 'Scan & Pay via UPI (GPay / PhonePe / Paytm)'}
            </span>
            <div className="p-1 border border-black bg-white inline-block">
              <img
                src={qrUrl}
                alt={mode === 'kot' ? 'KOT QR Code' : 'UPI Payment QR Code'}
                style={{
                  width: is58 ? '92px' : isA4 ? '130px' : '116px',
                  height: is58 ? '92px' : isA4 ? '130px' : '116px',
                  imageRendering: 'pixelated',
                }}
              />
            </div>
            {mode === 'invoice' && (
              <span className="mt-0.5 font-semibold" style={{ fontSize: is58 ? '8px' : '9px' }}>
                UPI: {upiId} · Amt: ₹{receipt.grandTotal}
              </span>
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

      {/* FOOTER */}
      <div
        className="mt-2.5 pt-2 border-t border-dashed border-black text-center flex flex-col gap-0.5"
        style={{ fontSize: is58 ? '8px' : '9px' }}
      >
        <p className="font-bold">100% Pure Veg &amp; Eggless Artisanal Kitchen</p>
        <p className="leading-snug">{settings.receiptFooter}</p>
        <p className="font-semibold mt-1">Thank You! Visit One More Scoop Again ♥</p>
        <p className="opacity-70" style={{ fontSize: '7.5px' }}>
          Computer Generated Tax Invoice · E.&amp;O.E.
        </p>
      </div>
    </div>
  );

  return receiptBody;
}

/**
 * Triggers a clean, zero-margin native thermal print (calibrated for TVS RP3160 80mm, 58mm, or A4)
 * using a dedicated print portal so it works reliably inside iframes without popup blockers.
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

export function triggerThermalPrint() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  document.body.classList.remove('printing-barcode-sheet');
  document.body.classList.add('printing-thermal-receipt');

  const cleanup = () => {
    document.body.classList.remove('printing-thermal-receipt');
    window.removeEventListener('afterprint', cleanup);
  };

  window.addEventListener('afterprint', cleanup);

  // Small delay ensures QR data URL & portal DOM are painted before the print dialog opens
  setTimeout(() => {
    window.print();
    setTimeout(cleanup, 1200);
  }, 120);
}
