import { Calendar, MessageCircle, Send } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { MenuThumbnail } from '../components/MenuThumbnail';
import { BarcodeStickerModal } from '../components/BarcodeStickerModal';
import {
  saveThermalReceiptPdf,
  ThermalPrintPortal,
  ThermalReceipt,
  ThermalReceiptData,
  triggerThermalPrint,
} from '../components/ThermalReceipt';
import { useOms } from '../context/OmsContext';
import { MenuCategory, MenuItem, PrinterProfile } from '../types/oms';
import {
  buildWhatsAppBillMessage,
  getCalendarOccasionStatus,
  normalizeIndianPhoneForWhatsapp,
} from '../utils/occasionCalendar';
import {
  buildUpiPaymentUri,
  generateThermalQrDataUrl,
  getProductSkuBarcode,
} from '../utils/thermalCodes';

interface CartLine {
  item: MenuItem;
  sku: string;
  qty: number;
  addonName?: string;
  addonPrice: number;
}

const PRINTER_PROFILES: Array<{
  id: PrinterProfile;
  label: string;
  hint: string;
}> = [
  {
    id: '80mm-tvs',
    label: 'TVS RP3160 (80mm)',
    hint: '3-inch thermal roll · 72mm print width · Auto-cutter ready',
  },
  {
    id: '58mm-compact',
    label: '58mm Thermal',
    hint: '2-inch compact roll · 48mm print width · TVS RP-58 / Portable',
  },
  {
    id: 'a4-invoice',
    label: 'A4 Tax Invoice',
    hint: 'Full-width standard office laser / inkjet printer',
  },
];

function formatReceiptTimestamp(date: Date): string {
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function PosBillingScreen() {
  const {
    menuItems,
    menuCategories,
    outlets,
    selectedOutletId,
    settings,
    activeRole,
    updateSettings,
    createPosOrder,
    setActiveModule,
    showToast,
  } = useOms();

  const categories = ['All', ...menuCategories];

  const [category, setCategory] = useState<'All' | MenuCategory>('All');
  const [search, setSearch] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'Card' | 'Cash'>('UPI');
  const [discountPercent, setDiscountPercent] = useState<number>(0);

  // Printer & Receipt State
  const [printerProfile, setPrinterProfile] = useState<PrinterProfile>(
    settings.printerProfile ?? '80mm-tvs'
  );
  const [receiptMode, setReceiptMode] = useState<'invoice' | 'kot'>('invoice');
  const [activeReceipt, setActiveReceipt] = useState<ThermalReceiptData | null>(null);
  const [lastCompletedReceipt, setLastCompletedReceipt] = useState<ThermalReceiptData | null>(null);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [barcodeSheetOpen, setBarcodeSheetOpen] = useState(false);
  const [printerConfigOpen, setPrinterConfigOpen] = useState(false);
  const [counterQrUrl, setCounterQrUrl] = useState('');
  const [modalWhatsappPhone, setModalWhatsappPhone] = useState('');

  // Editable billing metadata state
  const [gstinDraft, setGstinDraft] = useState(settings.gstin ?? '09AAACO1289F1Z5');
  const [fssaiDraft, setFssaiDraft] = useState(settings.fssaiNo ?? '12724055000482');
  const [upiIdDraft, setUpiIdDraft] = useState(settings.upiId ?? 'onemorescoop.renukoot@upi');
  const [upiNameDraft, setUpiNameDraft] = useState(settings.upiPayeeName ?? 'One More Scoop');

  const lastSyncedPosSettingsRef = useRef(settings);
  useEffect(() => {
    const prev = lastSyncedPosSettingsRef.current;
    if (settings === prev) return;
    lastSyncedPosSettingsRef.current = settings;
    if (settings.printerProfile !== prev.printerProfile) {
      setPrinterProfile(settings.printerProfile ?? '80mm-tvs');
    }
    if (settings.gstin !== prev.gstin) {
      setGstinDraft(settings.gstin ?? '09AAACO1289F1Z5');
    }
    if (settings.fssaiNo !== prev.fssaiNo) {
      setFssaiDraft(settings.fssaiNo ?? '12724055000482');
    }
    if (settings.upiId !== prev.upiId) {
      setUpiIdDraft(settings.upiId ?? 'onemorescoop.renukoot@upi');
    }
    if (settings.upiPayeeName !== prev.upiPayeeName) {
      setUpiNameDraft(settings.upiPayeeName ?? 'One More Scoop');
    }
  }, [settings]);

  const scanInputRef = useRef<HTMLInputElement | null>(null);
  const guestPhoneInputRef = useRef<HTMLInputElement | null>(null);

  const occasionStatus = useMemo(() => getCalendarOccasionStatus(settings), [settings]);

  const posOutlet = useMemo(
    () =>
      selectedOutletId === 'all'
        ? outlets[0]
        : (outlets.find((o) => o.id === selectedOutletId) ?? outlets[0]),
    [outlets, selectedOutletId]
  );

  // Build deterministic SKU barcode map for all items
  const skuById = useMemo(() => {
    const map = new Map<string, string>();
    menuItems.forEach((item, idx) => {
      map.set(item.id, getProductSkuBarcode(item, idx));
    });
    return map;
  }, [menuItems]);

  const visibleMenu = useMemo(() => {
    return menuItems.filter((m) => {
      if (category !== 'All' && m.category !== category) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const sku = (skuById.get(m.id) ?? '').toLowerCase();
        return m.name.toLowerCase().includes(q) || sku.includes(q);
      }
      return true;
    });
  }, [menuItems, category, search, skuById]);

  const addToCart = (item: MenuItem) => {
    if (!item.available) return;
    const sku = skuById.get(item.id) ?? getProductSkuBarcode(item);
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.item.id === item.id && !c.addonName);
      if (idx >= 0) {
        return prev.map((c, i) => (i === idx ? { ...c, qty: c.qty + 1 } : c));
      }
      return [...prev, { item, sku, qty: 1, addonPrice: 0 }];
    });
  };

  const handleBarcodeScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = barcodeInput.trim();
    if (!raw) return;

    const normalized = raw.replace(/\*/g, '').toUpperCase();
    const matched = menuItems.find((m) => {
      const sku = (skuById.get(m.id) ?? '').toUpperCase();
      return sku === normalized || m.id.toUpperCase() === normalized || m.name.toUpperCase() === normalized;
    });

    if (!matched) {
      // Fallback fuzzy match by name or partial SKU
      const partial = menuItems.find((m) => {
        const sku = (skuById.get(m.id) ?? '').toUpperCase();
        return sku.includes(normalized) || m.name.toUpperCase().includes(normalized);
      });
      if (partial && partial.available) {
        addToCart(partial);
        showToast(`Scanned ${skuById.get(partial.id)}: Added ${partial.name}`);
        setBarcodeInput('');
        return;
      }
      showToast(`No active menu item matched barcode "${raw}"`);
      return;
    }

    if (!matched.available) {
      showToast(`${matched.name} is currently marked sold out`);
      return;
    }

    addToCart(matched);
    showToast(`Scanned ${skuById.get(matched.id)}: Added ${matched.name}`);
    setBarcodeInput('');
  };

  const updateQty = (index: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((line, i) => (i === index ? { ...line, qty: line.qty + delta } : line))
        .filter((line) => line.qty > 0)
    );
  };

  const attachAddon = (index: number, addonName: string, addonPrice: number) => {
    setCart((prev) =>
      prev.map((line, i) =>
        i === index
          ? line.addonName === addonName
            ? { ...line, addonName: undefined, addonPrice: 0 }
            : { ...line, addonName, addonPrice }
          : line
      )
    );
  };

  const subtotal = useMemo(
    () => cart.reduce((sum, l) => sum + (l.item.price + l.addonPrice) * l.qty, 0),
    [cart]
  );
  const discountAmount = Math.round((subtotal * discountPercent) / 100);
  const taxable = Math.max(0, subtotal - discountAmount);
  const gstAmount = Math.round((taxable * settings.gstRatePercent) / 100);
  const grandTotal = taxable + gstAmount;
  const pointsEarned = Math.floor((grandTotal / 100) * settings.loyaltyPointsPer100);

  // Live UPI Payment QR (for instant counter display & synchronous print portal hydration)
  useEffect(() => {
    let active = true;
    if (grandTotal <= 0) {
      setCounterQrUrl('');
      return;
    }
    const uri = buildUpiPaymentUri({
      upiId: settings.upiId || 'onemorescoop.renukoot@upi',
      payeeName: settings.upiPayeeName || 'One More Scoop',
      amount: grandTotal,
      billNo: 'POS-DRAFT',
    });
    generateThermalQrDataUrl(uri, 148)
      .then((url) => {
        if (active) setCounterQrUrl(url);
      })
      .catch(() => {
        if (active) setCounterQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [grandTotal, settings.upiId, settings.upiPayeeName]);

  const buildReceiptFromCart = (billNo: string): ThermalReceiptData => ({
    billNo,
    dateTime: formatReceiptTimestamp(new Date()),
    cashierName: activeRole === 'Store Owner' ? 'Prabhat J.' : activeRole,
    customerName: customerName.trim() || 'Walk-in Guest',
    customerPhone: customerPhone.trim() || undefined,
    paymentMethod,
    channel: 'Walk-in POS',
    items: cart.map((l) => ({
      sku: l.sku,
      name: l.item.name,
      addonName: l.addonName,
      qty: l.qty,
      unitPrice: l.item.price + l.addonPrice,
    })),
    subtotal,
    discountPercent,
    discountAmount,
    gstRatePercent: settings.gstRatePercent,
    gstAmount,
    grandTotal,
    pointsEarned,
    upiQrDataUrl: counterQrUrl || undefined,
  });

  const handleSelectPrinterProfile = (profile: PrinterProfile) => {
    setPrinterProfile(profile);
    updateSettings({
      ...settings,
      printerProfile: profile,
    });
  };

  const handleSavePrinterMeta = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      ...settings,
      gstin: gstinDraft.trim(),
      fssaiNo: fssaiDraft.trim(),
      upiId: upiIdDraft.trim(),
      upiPayeeName: upiNameDraft.trim(),
      printerProfile,
    });
    setPrinterConfigOpen(false);
  };

  const handleDownloadReceiptPdf = async (
    targetReceipt: ThermalReceiptData,
    mode: 'invoice' | 'kot',
    prefixMessage?: string
  ) => {
    try {
      const filename = await saveThermalReceiptPdf({
        receipt: targetReceipt,
        outlet: posOutlet,
        settings,
        printerProfile,
        mode,
      });
      showToast(
        prefixMessage ? `${prefixMessage} Saved ${filename}` : `Saved ${filename}`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to generate bill PDF');
    }
  };

  const openWhatsAppWithBill = (receipt: ThermalReceiptData, rawPhone: string) => {
    const normalized = normalizeIndianPhoneForWhatsapp(rawPhone);
    if (!normalized) {
      showToast('Enter a valid 10-digit mobile number to send bill on WhatsApp');
      guestPhoneInputRef.current?.focus();
      return;
    }

    const msg = buildWhatsAppBillMessage({
      billNo: receipt.billNo,
      dateTime: receipt.dateTime,
      customerName: receipt.customerName,
      paymentMethod: receipt.paymentMethod,
      items: receipt.items,
      subtotal: receipt.subtotal,
      discountPercent: receipt.discountPercent,
      discountAmount: receipt.discountAmount,
      gstRatePercent: receipt.gstRatePercent,
      gstAmount: receipt.gstAmount,
      grandTotal: receipt.grandTotal,
      pointsEarned: receipt.pointsEarned,
      outlet: posOutlet,
      settings,
    });

    const href = `https://wa.me/${normalized}?text=${encodeURIComponent(msg)}`;
    const link = document.createElement('a');
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`Opening WhatsApp to send ${receipt.billNo} to +${normalized}`);
  };

  const handleCopyBillText = async (receipt: ThermalReceiptData) => {
    const msg = buildWhatsAppBillMessage({
      billNo: receipt.billNo,
      dateTime: receipt.dateTime,
      customerName: receipt.customerName,
      paymentMethod: receipt.paymentMethod,
      items: receipt.items,
      subtotal: receipt.subtotal,
      discountPercent: receipt.discountPercent,
      discountAmount: receipt.discountAmount,
      gstRatePercent: receipt.gstRatePercent,
      gstAmount: receipt.gstAmount,
      grandTotal: receipt.grandTotal,
      pointsEarned: receipt.pointsEarned,
      outlet: posOutlet,
      settings,
    });
    try {
      await navigator.clipboard.writeText(msg);
      showToast('Copied formatted WhatsApp bill text to clipboard');
    } catch {
      showToast('Could not copy automatically — use Send on WhatsApp button');
    }
  };

  const handleQuickSendFromPanel = () => {
    const targetReceipt =
      cart.length > 0
        ? buildReceiptFromCart('#OMS-DRAFT')
        : lastCompletedReceipt;
    if (!targetReceipt) {
      showToast('Add dishes to the bill first, then enter guest phone to send on WhatsApp');
      scanInputRef.current?.focus();
      return;
    }
    const phone = customerPhone.trim() || targetReceipt.customerPhone || '';
    openWhatsAppWithBill(targetReceipt, phone);
  };

  const handlePreviewDraftReceipt = () => {
    if (cart.length === 0) {
      showToast('Add at least 1 dish or scan a barcode first to preview bill');
      scanInputRef.current?.focus();
      return;
    }
    const draft = buildReceiptFromCart('#OMS-DRAFT');
    setReceiptMode('invoice');
    setActiveReceipt(draft);
    setModalWhatsappPhone(draft.customerPhone ?? '');
    setReceiptModalOpen(true);
  };

  const handleCheckout = (printImmediately: boolean) => {
    if (cart.length === 0) {
      showToast('Tap any dish on the left or scan a SKU barcode first to create a bill');
      scanInputRef.current?.focus();
      return;
    }
    const created = createPosOrder({
      outletId: posOutlet.id,
      channel: 'Walk-in POS',
      fulfillment: 'pickup',
      customerName: customerName.trim() || 'Walk-in Guest',
      customerPhone: customerPhone.trim() || undefined,
      items: cart.map((l) => ({
        menuItemId: l.item.id,
        name: l.addonName ? `${l.item.name} + ${l.addonName}` : l.item.name,
        qty: l.qty,
        unitPrice: l.item.price + l.addonPrice,
      })),
      total: grandTotal,
      paymentMethod,
    });

    const receipt = buildReceiptFromCart(created.id);
    if (printImmediately) {
      flushSync(() => {
        setActiveReceipt(receipt);
        setLastCompletedReceipt(receipt);
        setReceiptMode('invoice');
        setModalWhatsappPhone(receipt.customerPhone ?? '');
        setReceiptModalOpen(true);
      });
    } else {
      setActiveReceipt(receipt);
      setLastCompletedReceipt(receipt);
      setReceiptMode('invoice');
      setModalWhatsappPhone(receipt.customerPhone ?? '');
      setReceiptModalOpen(true);
    }

    setCart([]);
    setCustomerName('');
    setCustomerPhone('');
    setDiscountPercent(0);

    if (printImmediately) {
      triggerThermalPrint(() => {
        void handleDownloadReceiptPdf(
          receipt,
          'invoice',
          'Preview restricts system print dialog —'
        );
      });
    }
  };

  const handlePrintMode = (mode: 'invoice' | 'kot') => {
    if (!activeReceipt) return;
    flushSync(() => {
      setReceiptMode(mode);
    });
    triggerThermalPrint(() => {
      void handleDownloadReceiptPdf(
        activeReceipt,
        mode,
        'Preview restricts system print dialog —'
      );
    });
  };

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Top Thermal Printer + Barcode/QR Scanner Bar */}
      <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          {/* USB / Bluetooth Barcode & QR Scanner Input */}
          <form
            onSubmit={handleBarcodeScanSubmit}
            className="flex flex-wrap items-center gap-gutter-sm flex-1 min-w-[260px]"
          >
            <div className="relative flex-1 min-w-[210px]">
              <span
                className="material-symbols-outlined text-title-md text-light-primary absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              >
                barcode_scanner
              </span>
              <input
                ref={scanInputRef}
                type="text"
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                placeholder="Scan Barcode / QR SKU (e.g. OMS1001) & press Enter..."
                className="w-full pl-10 pr-3 py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-gutter-md py-gutter-sm rounded-md bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container whitespace-nowrap cursor-pointer"
            >
              <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                qr_code_scanner
              </span>
              <span>Scan / Add</span>
            </button>
            <button
              type="button"
              onClick={() => setBarcodeSheetOpen(true)}
              className="inline-flex items-center gap-1 px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-label text-label-sm hover:bg-light-surface-container whitespace-nowrap cursor-pointer"
            >
              <span className="material-symbols-outlined text-body-lg text-light-primary" aria-hidden="true">
                barcode
              </span>
              <span>SKU Barcodes</span>
            </button>
          </form>

          {/* Printer Profile Selector & Config */}
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <div className="flex items-center gap-1 p-1 rounded-md bg-light-surface-container-low border border-light-outline-variant/50">
              {PRINTER_PROFILES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectPrinterProfile(p.id)}
                  title={p.hint}
                  className={`px-gutter-sm py-1 rounded-sm font-label text-label-sm transition-colors whitespace-nowrap cursor-pointer ${
                    printerProfile === p.id
                      ? 'bg-light-primary text-light-on-primary shadow-sm'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setPrinterConfigOpen((v) => !v)}
              className="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant bg-light-surface-container-low font-label text-label-sm text-light-primary hover:bg-light-surface-container whitespace-nowrap cursor-pointer"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                receipt_long
              </span>
              <span>Bill &amp; GSTIN Setup</span>
            </button>

            {lastCompletedReceipt && (
              <button
                type="button"
                onClick={() => {
                  setActiveReceipt(lastCompletedReceipt);
                  setReceiptMode('invoice');
                  setReceiptModalOpen(true);
                }}
                className="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm hover:opacity-90 whitespace-nowrap cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  print
                </span>
                <span>Reprint {lastCompletedReceipt.billNo}</span>
              </button>
            )}
          </div>
        </div>

        {/* Inline Bill Header & UPI/GSTIN Setup Drawer */}
        {printerConfigOpen && (
          <form
            onSubmit={handleSavePrinterMeta}
            className="pt-gutter-md border-t border-light-outline-variant/50 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-gutter-sm items-end"
          >
            <div>
              <label className="block font-label text-label-sm mb-1">GSTIN (Printed on Bill)</label>
              <input
                type="text"
                value={gstinDraft}
                onChange={(e) => setGstinDraft(e.target.value)}
                className="w-full px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
              />
            </div>
            <div>
              <label className="block font-label text-label-sm mb-1">FSSAI License No.</label>
              <input
                type="text"
                value={fssaiDraft}
                onChange={(e) => setFssaiDraft(e.target.value)}
                className="w-full px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
              />
            </div>
            <div>
              <label className="block font-label text-label-sm mb-1">UPI ID (For Payment QR)</label>
              <input
                type="text"
                value={upiIdDraft}
                onChange={(e) => setUpiIdDraft(e.target.value)}
                placeholder="yourstore@upi"
                className="w-full px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
              />
            </div>
            <div>
              <label className="block font-label text-label-sm mb-1">UPI Merchant Name</label>
              <input
                type="text"
                value={upiNameDraft}
                onChange={(e) => setUpiNameDraft(e.target.value)}
                className="w-full px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
              />
            </div>
            <button
              type="submit"
              className="py-gutter-xs px-gutter-md rounded-md bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container cursor-pointer"
            >
              Save Bill Branding
            </button>
          </form>
        )}
      </section>

      {/* Auto-Calendar Occasional Bill Quote Notification Strip */}
      {(occasionStatus.activeOccasion || occasionStatus.upcomingOccasion) && (
        <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 px-gutter-lg py-2.5 flex flex-wrap items-center justify-between gap-2 text-body-sm">
          <div className="flex items-center gap-2.5 min-w-0">
            <Calendar className="w-4 h-4 text-light-secondary shrink-0" />
            <div className="min-w-0">
              {occasionStatus.activeOccasion ? (
                <p className="font-body text-light-on-surface truncate">
                  <strong className="font-label text-light-primary">
                    Calendar Occasion Active ({occasionStatus.activeOccasion.name}):
                  </strong>{' '}
                  &ldquo;{occasionStatus.resolvedBillQuote}&rdquo;
                </p>
              ) : occasionStatus.upcomingOccasion ? (
                <p className="font-body text-light-on-surface truncate">
                  <strong className="font-label text-light-secondary">
                    Upcoming on Calendar: {occasionStatus.upcomingOccasion.occasion.name} (
                    {occasionStatus.upcomingOccasion.dateLabel} ·{' '}
                    {occasionStatus.upcomingOccasion.daysUntil === 0
                      ? 'Today'
                      : `in ${occasionStatus.upcomingOccasion.daysUntil} days`}
                    )
                  </strong>{' '}
                  · Bill Quote: &ldquo;{occasionStatus.resolvedBillQuote}&rdquo;
                </p>
              ) : null}
            </div>
          </div>
          {occasionStatus.upcomingOccasion &&
            !occasionStatus.activeOccasion &&
            settings.customOccasionQuote !== occasionStatus.upcomingOccasion.occasion.quote && (
              <button
                type="button"
                onClick={() =>
                  updateSettings({
                    ...settings,
                    showOccasionQuoteOnBill: true,
                    customOccasionQuote: occasionStatus.upcomingOccasion!.occasion.quote,
                  })
                }
                className="px-3 py-1 rounded-full bg-light-primary text-light-on-primary font-label text-[11px] hover:bg-light-primary-container whitespace-nowrap shrink-0 cursor-pointer"
              >
                Use {occasionStatus.upcomingOccasion.occasion.name} Quote Now
              </button>
            )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
        {/* Left: Quick-Tap Menu Pad */}
        <section className="lg:col-span-7 flex flex-col gap-gutter-lg">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-md bg-light-surface-container-low border border-light-outline-variant/50">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-gutter-md py-gutter-xs rounded-sm font-label text-label-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    category === cat
                      ? 'bg-light-primary text-light-on-primary shadow-sm'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search item or SKU..."
              className="px-gutter-md py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md w-48 focus:outline-none focus:ring-2 focus:ring-light-primary"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            {visibleMenu.map((item) => {
              const sku = skuById.get(item.id) ?? 'OMS1000';
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={!item.available}
                  onClick={() => addToCart(item)}
                  className={`text-left rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-md flex items-center gap-gutter-md transition-all ${
                    item.available
                      ? 'hover:border-light-primary hover:shadow-sm cursor-pointer active:scale-[0.99]'
                      : 'opacity-50 cursor-not-allowed'
                  }`}
                >
                  <div className="w-16 h-16 rounded-md overflow-hidden shrink-0 bg-light-surface-container-low">
                    <MenuThumbnail item={item} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-title text-title-md text-light-on-surface truncate">
                      {item.name}
                    </p>
                    <p className="font-mono text-[11px] text-light-on-surface-variant truncate">
                      {sku} · {item.category}
                    </p>
                    <p className="font-mono text-mono-md text-light-primary tabular-nums mt-1">
                      ₹{item.price}
                    </p>
                  </div>
                  <span
                    className="material-symbols-outlined text-title-lg text-light-primary shrink-0"
                    aria-hidden="true"
                  >
                    add_circle
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right: Current POS Ticket */}
        <aside className="lg:col-span-5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-gutter-xl flex flex-col gap-gutter-lg sticky top-20">
          <div className="flex items-center justify-between border-b border-light-outline-variant/50 pb-gutter-md">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-md bg-light-surface-container-low text-light-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  point_of_sale
                </span>
              </div>
              <div>
                <h2 className="font-title text-title-lg text-light-on-surface">Current Walk-in Bill</h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {posOutlet.name} ·{' '}
                  {PRINTER_PROFILES.find((p) => p.id === printerProfile)?.label}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={handlePreviewDraftReceipt}
                  className="font-label text-label-sm text-light-primary hover:underline cursor-pointer"
                >
                  Preview Bill
                </button>
              )}
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="font-label text-label-sm text-light-error hover:underline cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-gutter-sm items-center">
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Guest Name (optional)"
              className="sm:col-span-5 px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
            />
            <div className="sm:col-span-7 flex items-center gap-1.5">
              <input
                ref={guestPhoneInputRef}
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="WhatsApp / Scoop Pts No."
                className="flex-1 min-w-0 px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
              />
              <button
                type="button"
                onClick={handleQuickSendFromPanel}
                title="Send bill to this WhatsApp number"
                className="inline-flex items-center gap-1 px-3 py-gutter-sm rounded-md bg-success text-on-success font-label text-label-sm hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                <span>WhatsApp</span>
              </button>
            </div>
          </div>

          {cart.length === 0 ? (
            <div className="py-10 text-center rounded-md bg-light-surface-container-low border border-dashed border-light-outline-variant flex flex-col items-center gap-2 px-4">
              <span
                className="material-symbols-outlined text-headline-lg text-light-outline"
                aria-hidden="true"
              >
                point_of_sale
              </span>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Tap dishes on the left or scan a product barcode above to start billing
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-gutter-md max-h-64 overflow-y-auto pr-1">
              {cart.map((line, idx) => (
                <div
                  key={`${line.item.id}-${idx}`}
                  className="rounded-md bg-light-surface-container-low p-gutter-md flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-label text-label-md text-light-on-surface truncate">
                        {line.item.name}
                      </p>
                      <p className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                        {line.sku} · ₹{line.item.price + line.addonPrice} each
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateQty(idx, -1)}
                        className="w-7 h-7 rounded-full bg-light-surface-container-lowest border border-light-outline-variant flex items-center justify-center font-bold cursor-pointer"
                        aria-label="Decrease quantity"
                      >
                        −
                      </button>
                      <span className="font-mono text-mono-md w-5 text-center tabular-nums">
                        {line.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQty(idx, 1)}
                        className="w-7 h-7 rounded-full bg-light-surface-container-lowest border border-light-outline-variant flex items-center justify-center font-bold cursor-pointer"
                        aria-label="Increase quantity"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  {line.item.addons && line.item.addons.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {line.item.addons.map((ad) => {
                        const active = line.addonName === ad.name;
                        return (
                          <button
                            key={ad.name}
                            type="button"
                            onClick={() => attachAddon(idx, ad.name, ad.price)}
                            className={`px-2 py-0.5 rounded-full font-label text-label-sm border transition-colors cursor-pointer ${
                              active
                                ? 'bg-light-secondary-container text-light-on-secondary-container border-light-secondary'
                                : 'bg-light-surface-container-lowest text-light-on-surface-variant border-light-outline-variant/60'
                            }`}
                          >
                            + {ad.name} (₹{ad.price})
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Discount & Payment */}
          <div className="flex flex-col gap-gutter-md border-t border-light-outline-variant/50 pt-gutter-md">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-label-md text-light-on-surface-variant">
                Promo / Store Discount
              </span>
              <div className="flex items-center gap-1">
                {[0, 15, 20].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setDiscountPercent(pct)}
                    className={`px-2.5 py-1 rounded-sm font-label text-label-sm border cursor-pointer ${
                      discountPercent === pct
                        ? 'bg-light-primary text-light-on-primary border-light-primary'
                        : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant'
                    }`}
                  >
                    {pct === 0 ? 'None' : pct === 20 ? 'SCOOP20' : 'BREW15'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-label-md text-light-on-surface-variant">
                Payment Mode
              </span>
              <div className="flex items-center gap-1">
                {(
                  [
                    { mode: 'UPI' as const, icon: 'qr_code_2' },
                    { mode: 'Card' as const, icon: 'credit_card' },
                    { mode: 'Cash' as const, icon: 'payments' },
                  ] as const
                ).map(({ mode, icon }) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setPaymentMethod(mode)}
                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-sm font-label text-label-sm border cursor-pointer ${
                      paymentMethod === mode
                        ? 'bg-light-secondary text-light-on-secondary border-light-secondary'
                        : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant'
                    }`}
                  >
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      {icon}
                    </span>
                    <span>{mode}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Live Counter UPI Payment QR Preview */}
            {paymentMethod === 'UPI' && counterQrUrl && cart.length > 0 && (
              <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant/60 p-gutter-md flex items-center gap-gutter-md">
                <img
                  src={counterQrUrl}
                  alt="Counter UPI QR Code"
                  className="w-20 h-20 rounded border border-light-outline-variant bg-white p-1 shrink-0"
                  style={{ imageRendering: 'pixelated' }}
                />
                <div className="min-w-0">
                  <p className="font-label text-label-md text-light-on-surface">
                    Instant Counter UPI QR
                  </p>
                  <p className="font-mono text-body-sm text-light-primary truncate">
                    {settings.upiId || 'onemorescoop.renukoot@upi'}
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Guest can scan to pay ₹{grandTotal.toLocaleString('en-IN')} · Also printed on bill
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-1 text-body-md pt-1">
              <div className="flex justify-between text-light-on-surface-variant">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">₹{subtotal.toLocaleString('en-IN')}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-success">
                  <span>Discount ({discountPercent}%)</span>
                  <span className="font-mono tabular-nums">
                    -₹{discountAmount.toLocaleString('en-IN')}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-light-on-surface-variant">
                <span>
                  GST ({settings.gstRatePercent}% · CGST {settings.gstRatePercent / 2}% + SGST{' '}
                  {settings.gstRatePercent / 2}%)
                </span>
                <span className="font-mono tabular-nums">₹{gstAmount.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between font-display text-headline-md text-light-on-surface pt-2 border-t border-light-outline-variant/40">
                <span>Grand Total</span>
                <span className="tabular-nums">₹{grandTotal.toLocaleString('en-IN')}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              <button
                type="button"
                onClick={() => handleCheckout(true)}
                className={`inline-flex items-center justify-center gap-1.5 py-gutter-md px-gutter-md rounded-full bg-light-primary text-light-on-primary font-label text-label-md transition-colors cursor-pointer ${
                  cart.length === 0 ? 'opacity-55 hover:opacity-75' : 'hover:bg-light-primary-container'
                }`}
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  print
                </span>
                <span>Bill &amp; Print</span>
              </button>
              <button
                type="button"
                onClick={() => handleCheckout(false)}
                className={`inline-flex items-center justify-center gap-1.5 py-gutter-md px-gutter-md rounded-full border border-light-primary text-light-primary font-label text-label-md transition-colors cursor-pointer ${
                  cart.length === 0 ? 'opacity-55 hover:opacity-80' : 'hover:bg-light-surface-container-low'
                }`}
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  receipt_long
                </span>
                <span>Generate Preview</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setActiveModule('orders')}
              className="text-center font-label text-label-sm text-light-secondary hover:underline cursor-pointer"
            >
              View Live Kitchen Display →
            </button>
          </div>
        </aside>
      </div>

      {/* THERMAL RECEIPT PRINT PREVIEW MODAL (TVS RP3160 / 58mm / A4) */}
      {receiptModalOpen && activeReceipt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-light-on-surface/55 p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Thermal Bill Print Preview"
        >
          <div className="w-full max-w-3xl max-h-[92vh] rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-2xl flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="px-gutter-xl py-gutter-md bg-light-primary text-light-on-primary flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  print
                </span>
                <div>
                  <h3 className="font-headline text-title-lg">
                    Branded Thermal Receipt · {activeReceipt.billNo}
                  </h3>
                  <p className="font-body text-label-sm text-light-on-primary-container">
                    Calibrated for TVS RP3160 (80mm), 58mm Thermal &amp; A4 Printers · Includes UPI QR &amp; Code-128 Barcode
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReceiptModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-light-primary-container cursor-pointer"
                aria-label="Close receipt preview"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {/* Modal Body: Controls + Realistic Thermal Paper Preview */}
            <div className="flex-1 overflow-y-auto p-gutter-xl grid grid-cols-1 md:grid-cols-12 gap-gutter-xl bg-light-surface-container-low">
              {/* Left: Live Thermal Roll Preview */}
              <div className="md:col-span-7 flex flex-col items-center justify-start">
                <ThermalReceipt
                  receipt={activeReceipt}
                  outlet={posOutlet}
                  settings={settings}
                  printerProfile={printerProfile}
                  mode={receiptMode}
                />
              </div>

              {/* Right: WhatsApp Digital Bill + Printer Controls */}
              <div className="md:col-span-5 flex flex-col gap-gutter-md">
                {/* 1-Click Send Digital Bill on WhatsApp */}
                <div className="rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-light-outline-variant/60 flex flex-col gap-2.5">
                  <div className="flex items-center gap-2">
                    <MessageCircle className="w-4 h-4 text-success shrink-0" />
                    <p className="font-title text-title-sm text-light-on-surface">
                      Send Bill on Customer WhatsApp
                    </p>
                  </div>
                  <p className="font-body text-[11px] text-light-on-surface-variant">
                    Includes itemized bill, GST, Feedback review link &amp; active occasion greeting
                  </p>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="tel"
                      value={modalWhatsappPhone}
                      onChange={(e) => setModalWhatsappPhone(e.target.value)}
                      placeholder="10-digit WhatsApp No."
                      className="flex-1 min-w-0 px-3 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
                    />
                    <button
                      type="button"
                      onClick={() => openWhatsAppWithBill(activeReceipt, modalWhatsappPhone)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-success text-on-success font-label text-label-sm hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5 shrink-0" />
                      <span>Send</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyBillText(activeReceipt)}
                    className="self-start text-[11px] font-label text-light-primary hover:underline cursor-pointer"
                  >
                    Copy formatted bill text to clipboard
                  </button>
                </div>

                <div className="rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-light-outline-variant/60 flex flex-col gap-gutter-md">
                  <div>
                    <p className="font-title text-title-md text-light-on-surface">
                      Printer Roll &amp; Format
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Select paper size before clicking Print or Save PDF
                    </p>
                  </div>

                  <div className="flex flex-col gap-2">
                    {PRINTER_PROFILES.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSelectPrinterProfile(p.id)}
                        className={`text-left p-gutter-md rounded-md border transition-all cursor-pointer ${
                          printerProfile === p.id
                            ? 'border-light-primary bg-light-surface-container-low ring-1 ring-light-primary'
                            : 'border-light-outline-variant/60 bg-light-surface-bright hover:border-light-primary/50'
                        }`}
                      >
                        <p className="font-label text-label-md text-light-on-surface">{p.label}</p>
                        <p className="font-body text-label-sm text-light-on-surface-variant">
                          {p.hint}
                        </p>
                      </button>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-light-outline-variant/40 flex flex-col gap-2">
                    <p className="font-label text-label-sm text-light-on-surface-variant">
                      Receipt Type
                    </p>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setReceiptMode('invoice')}
                        className={`py-gutter-xs rounded-md font-label text-label-sm border cursor-pointer ${
                          receiptMode === 'invoice'
                            ? 'bg-light-primary text-light-on-primary border-light-primary'
                            : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant'
                        }`}
                      >
                        Customer Tax Bill
                      </button>
                      <button
                        type="button"
                        onClick={() => setReceiptMode('kot')}
                        className={`py-gutter-xs rounded-md font-label text-label-sm border cursor-pointer ${
                          receiptMode === 'kot'
                            ? 'bg-light-secondary text-light-on-secondary border-light-secondary'
                            : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant'
                        }`}
                      >
                        Kitchen Slip (KOT)
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => handlePrintMode('invoice')}
                      className="w-full py-gutter-sm px-gutter-lg rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        print
                      </span>
                      <span>Print Tax Bill ({PRINTER_PROFILES.find((p) => p.id === printerProfile)?.label})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDownloadReceiptPdf(activeReceipt, receiptMode)}
                      className="w-full py-gutter-sm px-gutter-lg rounded-full bg-light-secondary text-light-on-secondary font-label text-label-md hover:opacity-95 inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        picture_as_pdf
                      </span>
                      <span>Save {receiptMode === 'kot' ? 'KOT' : 'Tax Bill'} PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePrintMode('kot')}
                      className="w-full py-gutter-sm px-gutter-lg rounded-full border border-light-primary text-light-primary font-label text-label-md hover:bg-light-surface-container-low inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        skillet
                      </span>
                      <span>Print Kitchen KOT Slip</span>
                    </button>
                  </div>
                </div>

                <div className="rounded-lg bg-info-container/60 text-on-info-container p-gutter-md text-body-sm">
                  <p className="font-label text-label-md mb-1">TVS RP3160 Driver Print Tip</p>
                  <p>
                    In the print dialog, choose your <strong>TVS RP3160</strong> printer, set{' '}
                    <strong>Margins: None</strong> and <strong>Scale: 100%</strong> for edge-to-edge crisp black printing and auto-cut.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PRODUCT SKU BARCODE & A4 STICKER PRINT DIRECTORY MODAL */}
      <BarcodeStickerModal
        open={barcodeSheetOpen}
        onClose={() => setBarcodeSheetOpen(false)}
        menuItems={menuItems}
        menuCategories={menuCategories}
        skuById={skuById}
        brandName={settings.upiPayeeName?.trim() || 'One More Scoop'}
        onQuickAddToBill={(item, sku) => {
          addToCart(item);
          showToast(`Added ${item.name} (${sku}) to bill`);
        }}
        onNotify={showToast}
      />

      {/* Hidden Print-Only Portal (Renders clean 80mm / 58mm / A4 receipt when window.print() triggers) */}
      <ThermalPrintPortal
        receipt={activeReceipt}
        outlet={posOutlet}
        settings={settings}
        printerProfile={printerProfile}
        mode={receiptMode}
      />
    </div>
  );
}
