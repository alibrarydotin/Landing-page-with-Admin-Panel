import {
  Ban,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FilePenLine,
  FileText,
  Lock,
  MessageCircle,
  Phone,
  Printer,
  RotateCcw,
  Search,
  Send,
  SlidersHorizontal,
  UserPlus,
  X,
} from 'lucide-react';
import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { MenuThumbnail } from '../components/MenuThumbnail';
import { lazyWithRetry } from '../utils/chunkLoadRecovery';

const BarcodeStickerModal = lazyWithRetry(() =>
  import('../components/BarcodeStickerModal').then((m) => ({
    default: m.BarcodeStickerModal,
  }))
);
const PcPrinterManagerModal = lazyWithRetry(() =>
  import('../components/PcPrinterManagerModal').then((m) => ({
    default: m.PcPrinterManagerModal,
  }))
);
import {
  buildA4InvoicePdfArtifact,
  buildThermalReceiptPdfArtifact,
  renderThermalReceiptToJetBlackPngBlob,
  saveThermalReceiptPdf,
  ThermalPrintPortal,
  ThermalReceipt,
  ThermalReceiptData,
  triggerThermalPrint,
} from '../components/ThermalReceipt';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import { auth } from '../firebase';
import { MenuCategory, MenuItem, Order, PrinterProfile } from '../types/oms';
import {
  formatIndianPhoneDisplay,
  formatOrderDateTimeParts,
  getCalendarOccasionStatus,
  normalizeIndianPhoneForWhatsapp,
  normalizePhoneKey,
  phonesMatch,
} from '../utils/occasionCalendar';
import {
  fetchPcPrinters,
  getPaperWidthMmForProfile,
  getRenderPixelWidthForProfile,
  getSavedDefaultPrinter,
  getSavedKotPrinter,
  openWindowsPrinterPreferences,
  PcPrinterInfo,
  printImageViaPcBridge,
  saveDefaultPrinterLocally,
  saveKotPrinterLocally,
  setWindowsDefaultPcPrinter,
  triggerWatchFolderDirectPrint,
} from '../utils/pcPrinterBridge';
import { renderPdfBlobFirstPageToPngBlob } from '../utils/pdfCanvasRenderer';
import { buildThermalReceiptDataFromOrder } from '../utils/orderReceiptBuilder';
import {
  buildUpiPaymentUri,
  generateThermalQrDataUrl,
  getProductSkuBarcode,
} from '../utils/thermalCodes';
import { normalizeBellVolumePercent, playOrderLockSound } from '../utils/kitchenSounds';
import {
  calculateEarnedPoints,
  calculateLoyaltyDiscountRupees,
  clampRedeemPoints,
  computeRedemptionAllowance,
  resolveLoyaltyRules,
} from '../utils/loyaltyRules';
import { getEffectiveNowMs, getOrderLockState } from '../utils/orderLockTimer';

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

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read generated A4 PDF file'));
    reader.readAsDataURL(blob);
  });
}

export function PosBillingScreen() {
  const {
    menuItems,
    menuCategories,
    outlets,
    staff,
    orders,
    customers,
    storefrontAccount,
    selectedOutletId,
    settings,
    activeRole,
    posTargetOrderId,
    setPosTargetOrderId,
    posTargetMode,
    setPosTargetMode,
    canCancelOrders,
    updateSettings,
    createPosOrder,
    updateExistingOrder,
    cancelOrder,
    recordOrderReprint,
    upsertPosCustomer,
    setActiveModule,
    showToast,
  } = useOms();
  const { cloudUsers, userProfile } = useAuth();

  const categories = ['All', ...menuCategories];

  const [category, setCategory] = useState<'All' | MenuCategory>('All');
  const [search, setSearch] = useState('');
  const [highlightedMenuIdx, setHighlightedMenuIdx] = useState<number>(0);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [omsLookupInput, setOmsLookupInput] = useState('');
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [cancelReasonInput, setCancelReasonInput] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'Card' | 'Cash'>('UPI');
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [carriedOrderDiscount, setCarriedOrderDiscount] = useState<{
    baseSubtotal: number;
    amount: number;
    label: string;
    percent: number;
  } | null>(null);
  const [redeemPointsEnabled, setRedeemPointsEnabled] = useState<boolean>(false);
  const [redeemPointsInput, setRedeemPointsInput] = useState<number>(0);
  const [redeemPointsDraft, setRedeemPointsDraft] = useState<string>('');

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
  const [cashierDeskOpen, setCashierDeskOpen] = useState(false);
  const [pcPrinterModalOpen, setPcPrinterModalOpen] = useState(false);
  const [pcBridgeConnected, setPcBridgeConnected] = useState(false);
  const [pcPrintersScanning, setPcPrintersScanning] = useState(false);
  const [pcPrinters, setPcPrinters] = useState<PcPrinterInfo[]>([]);
  const [defaultPcPrinter, setDefaultPcPrinter] = useState<string>(
    () => settings.defaultPrinterName?.trim() || getSavedDefaultPrinter()
  );
  const [kotPcPrinter, setKotPcPrinter] = useState<string>(
    () => settings.kotPrinterName?.trim() || getSavedKotPrinter()
  );
  const [directPrintingNow, setDirectPrintingNow] = useState(false);
  const [selectedListPrinter, setSelectedListPrinter] = useState<string>(
    () => settings.defaultPrinterName?.trim() || getSavedDefaultPrinter()
  );
  const [openingPrinterPrefs, setOpeningPrinterPrefs] = useState(false);
  const [previewRelayEnabled, setPreviewRelayEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('oms_pos_preview_relay_v23') === '1';
    } catch {
      return false;
    }
  });
  const [printBlockedPrompt, setPrintBlockedPrompt] = useState(false);
  const [counterQrUrl, setCounterQrUrl] = useState('');
  const [modalWhatsappPhone, setModalWhatsappPhone] = useState('');
  const [whatsappSending, setWhatsappSending] = useState(false);
  const [whatsappCloudConfigured, setWhatsappCloudConfigured] = useState(false);
  const [copiedBillImage, setCopiedBillImage] = useState(false);
  const [readyA4Pdf, setReadyA4Pdf] = useState<{
    blobUrl: string;
    hostedUrl?: string;
    downloadUrl: string;
    whatsappUrl: string;
    pngBlob?: Blob;
    copiedToClipboard: boolean;
    filename: string;
    phone: string;
    billNo: string;
    deliveredDirectly: boolean;
  } | null>(null);
  const [guestAvatarFailed, setGuestAvatarFailed] = useState(false);

  const scanPcPrinters = useCallback(
    async (silent = false) => {
      setPcPrintersScanning(true);
      try {
        const result = await fetchPcPrinters();
        setPcBridgeConnected(result.connected);
        setPcPrinters(result.printers);

        if (result.connected) {
          const savedOrSettings =
            defaultPcPrinter || settings.defaultPrinterName?.trim() || getSavedDefaultPrinter();
          const hasMatch =
            savedOrSettings &&
            result.printers.some(
              (p) => p.name.toLowerCase() === savedOrSettings.toLowerCase()
            );

          if (!hasMatch && result.windowsDefaultPrinter) {
            setDefaultPcPrinter(result.windowsDefaultPrinter);
            setSelectedListPrinter(result.windowsDefaultPrinter);
            saveDefaultPrinterLocally(result.windowsDefaultPrinter);
          } else if (savedOrSettings) {
            setSelectedListPrinter(savedOrSettings);
          } else if (result.printers.length > 0) {
            setSelectedListPrinter(result.printers[0].name);
          }

          if (!silent) {
            showToast(
              `Connected to PC Print Bridge · ${result.printers.length} printer${
                result.printers.length === 1 ? '' : 's'
              } found`
            );
          }
        } else if (!silent) {
          showToast(
            result.error ||
              'PC Print Bridge not detected yet — run OMS-Print-Bridge.cmd once on your PC'
          );
        }
      } finally {
        setPcPrintersScanning(false);
      }
    },
    [defaultPcPrinter, settings.defaultPrinterName, showToast]
  );

  // Auto-detect running Windows PC Print Bridge on POS screen mount
  useEffect(() => {
    void scanPcPrinters(true);
  }, []);

  const handleSetDefaultPcPrinter = async (printerName: string) => {
    const clean = printerName.trim();
    if (!clean) return;
    setDefaultPcPrinter(clean);
    setSelectedListPrinter(clean);
    saveDefaultPrinterLocally(clean);
    updateSettings({
      ...settings,
      defaultPrinterName: clean,
    });

    const res = await setWindowsDefaultPcPrinter(clean);
    if (res.ok) {
      if (res.printers) {
        setPcPrinters(res.printers);
      }
      showToast(`Default printer set to "${clean}" (Windows & POS synced)`);
    } else {
      showToast(`Saved "${clean}" as POS Default Printer`);
    }
  };

  const handleOpenPrinterPageSettings = async (printerName?: string) => {
    const target = (printerName || selectedListPrinter || defaultPcPrinter || '').trim();
    if (!target) {
      setPcPrinterModalOpen(true);
      void scanPcPrinters(true);
      return;
    }
    setOpeningPrinterPrefs(true);
    try {
      const res = await openWindowsPrinterPreferences(target);
      if (res.ok) {
        showToast(`Opened Windows Page Settings for "${target}"`);
      } else {
        showToast(res.error || `Connect PC Print Bridge to open page settings for ${target}`);
      }
    } finally {
      setOpeningPrinterPrefs(false);
    }
  };

  const handleSetKotPcPrinter = (printerName: string) => {
    const clean = printerName.trim();
    setKotPcPrinter(clean);
    saveKotPrinterLocally(clean);
    updateSettings({
      ...settings,
      kotPrinterName: clean,
    });
    showToast(
      clean
        ? `Kitchen KOT slips assigned to "${clean}"`
        : 'Kitchen KOT slips will use your Default Printer'
    );
  };

  useEffect(() => {
    let active = true;
    fetch('/api/whatsapp/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { configured?: boolean } | null) => {
        if (active && data && typeof data.configured === 'boolean') {
          setWhatsappCloudConfigured(data.configured);
        }
      })
      .catch(() => {
        // Keep false when status endpoint is unavailable
      });
    return () => {
      active = false;
    };
  }, []);

  const readyA4PdfUrlRef = useRef<string | null>(null);
  useEffect(() => {
    const prevUrl = readyA4PdfUrlRef.current;
    if (prevUrl && prevUrl !== readyA4Pdf?.blobUrl) {
      URL.revokeObjectURL(prevUrl);
    }
    readyA4PdfUrlRef.current = readyA4Pdf?.blobUrl ?? null;
  }, [readyA4Pdf?.blobUrl]);

  useEffect(() => {
    return () => {
      if (readyA4PdfUrlRef.current) {
        URL.revokeObjectURL(readyA4PdfUrlRef.current);
      }
    };
  }, []);

  const activeCashierStaff = useMemo(
    () =>
      staff.find((s) => s.role === 'POS Cashier' && s.active) ??
      staff.find((s) => s.role === 'POS Cashier'),
    [staff]
  );

  // Editable billing metadata state
  const [gstinDraft, setGstinDraft] = useState(settings.gstin ?? '09AAACO1289F1Z5');
  const [fssaiDraft, setFssaiDraft] = useState(settings.fssaiNo ?? '12724055000482');
  const [upiIdDraft, setUpiIdDraft] = useState(settings.upiId ?? 'onemorescoop.renukoot@upi');
  const [upiNameDraft, setUpiNameDraft] = useState(settings.upiPayeeName ?? 'One More Scoop');
  const [cashierNameDraft, setCashierNameDraft] = useState(
    settings.posCashierName ?? activeCashierStaff?.name ?? 'Deepak Keshari'
  );
  const [cashierPhoneDraft, setCashierPhoneDraft] = useState(
    settings.posCashierPhone ?? activeCashierStaff?.phone ?? '+91 97952 40890'
  );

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
    if (settings.posCashierName !== prev.posCashierName) {
      setCashierNameDraft(
        settings.posCashierName ?? activeCashierStaff?.name ?? 'Deepak Keshari'
      );
    }
    if (settings.posCashierPhone !== prev.posCashierPhone) {
      setCashierPhoneDraft(
        settings.posCashierPhone ?? activeCashierStaff?.phone ?? ''
      );
    }
  }, [settings, activeCashierStaff]);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const scanInputRef = useRef<HTMLInputElement | null>(null);
  const guestPhoneInputRef = useRef<HTMLInputElement | null>(null);
  const lastAutoFilledRef = useRef<{ phoneKey: string; name: string }>({ phoneKey: '', name: '' });
  const prevModalOpenRef = useRef<boolean>(false);
  const suppressNextPhonePointsResetRef = useRef<boolean>(false);
  const preservedReceiptSyncRef = useRef<{ billNo: string; lastEditedAtIso?: string } | null>(null);

  const focusSearchInput = useCallback(() => {
    const focusNow = () => {
      const el = searchInputRef.current;
      if (el && document.activeElement !== el) {
        el.focus({ preventScroll: true });
      }
    };
    focusNow();
    requestAnimationFrame(focusNow);
  }, []);

  // Auto-focus "Search item or SKU..." immediately when entering Billing & Walk-in POS
  useEffect(() => {
    focusSearchInput();
    const timer = window.setTimeout(focusSearchInput, 60);
    return () => window.clearTimeout(timer);
  }, [focusSearchInput]);

  // Return cursor to "Search item or SKU..." automatically after closing receipt/barcode/printer modals
  useEffect(() => {
    const anyModalOpen = receiptModalOpen || barcodeSheetOpen || pcPrinterModalOpen;
    if (prevModalOpenRef.current && !anyModalOpen) {
      focusSearchInput();
    }
    prevModalOpenRef.current = anyModalOpen;
  }, [receiptModalOpen, barcodeSheetOpen, focusSearchInput]);

  const occasionStatus = useMemo(() => getCalendarOccasionStatus(settings), [settings]);

  const enteredPhoneKey = useMemo(() => normalizePhoneKey(customerPhone), [customerPhone]);

  const matchedGuest = useMemo(() => {
    if (enteredPhoneKey.length !== 10) return null;

    const cloudUser = cloudUsers.find((u) => phonesMatch(u.phone, customerPhone));
    const crmCustomer = customers.find((c) => phonesMatch(c.phone, customerPhone));
    const localAcc =
      storefrontAccount && phonesMatch(storefrontAccount.phone, customerPhone)
        ? storefrontAccount
        : null;

    const pastOrders = orders.filter((o) => phonesMatch(o.customerPhone, customerPhone));
    const activePastOrders = pastOrders.filter((o) => o.status !== 'Cancelled');

    if (!cloudUser && !crmCustomer && !localAcc && pastOrders.length === 0) {
      return null;
    }

    const name =
      cloudUser?.displayName?.trim() ||
      localAcc?.name?.trim() ||
      crmCustomer?.name?.trim() ||
      pastOrders[0]?.customerName?.trim() ||
      `Guest (${enteredPhoneKey.slice(-4)})`;

    const photoURL =
      cloudUser?.photoURL || localAcc?.avatarUrl || crmCustomer?.avatarUrl || undefined;
    const email = cloudUser?.email || localAcc?.email || crmCustomer?.email || '';
    const locality =
      cloudUser?.locality || localAcc?.locality || crmCustomer?.locality || '';
    const birthday = cloudUser?.birthday || localAcc?.birthday || crmCustomer?.birthday || '';
    const isRegisteredAccount = Boolean(
      cloudUser ||
        localAcc ||
        crmCustomer?.source === 'Registered Account' ||
        crmCustomer?.accountUid ||
        (crmCustomer?.email && crmCustomer.email.includes('@'))
    );

    const pastOrdersTotal = activePastOrders.reduce((sum, o) => sum + o.total, 0);

    return {
      name,
      photoURL,
      email,
      phone: formatIndianPhoneDisplay(crmCustomer?.phone || cloudUser?.phone || customerPhone),
      locality,
      birthday,
      tier: crmCustomer?.tier || 'Bronze',
      points: crmCustomer?.points ?? 0,
      visits: Math.max(crmCustomer?.visits ?? 0, activePastOrders.length),
      lifetimeSpend: Math.max(crmCustomer?.lifetimeSpend ?? 0, pastOrdersTotal),
      favoriteItem: crmCustomer?.favoriteItem || '',
      lastVisit:
        crmCustomer?.lastVisit ||
        (pastOrders[0]
          ? formatOrderDateTimeParts(pastOrders[0].createdAt, pastOrders[0].id).combined
          : 'Today'),
      isRegisteredAccount,
      pastOrders,
    };
  }, [enteredPhoneKey, customerPhone, cloudUsers, customers, storefrontAccount, orders]);

  useEffect(() => {
    setGuestAvatarFailed(false);
  }, [matchedGuest?.photoURL, enteredPhoneKey]);

  useEffect(() => {
    if (enteredPhoneKey.length !== 10) {
      if (
        lastAutoFilledRef.current.name &&
        customerName === lastAutoFilledRef.current.name
      ) {
        setCustomerName('');
      }
      lastAutoFilledRef.current = { phoneKey: '', name: '' };
      return;
    }

    if (matchedGuest) {
      if (lastAutoFilledRef.current.phoneKey !== enteredPhoneKey) {
        const currentTrim = customerName.trim();
        if (!currentTrim || currentTrim === lastAutoFilledRef.current.name) {
          setCustomerName(matchedGuest.name);
        }
        lastAutoFilledRef.current = { phoneKey: enteredPhoneKey, name: matchedGuest.name };
      }
    } else if (
      lastAutoFilledRef.current.phoneKey &&
      lastAutoFilledRef.current.phoneKey !== enteredPhoneKey
    ) {
      if (customerName === lastAutoFilledRef.current.name) {
        setCustomerName('');
      }
      lastAutoFilledRef.current = { phoneKey: '', name: '' };
    }
  }, [enteredPhoneKey, matchedGuest, customerName]);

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
        const q = search.trim().toLowerCase();
        const sku = (skuById.get(m.id) ?? '').toLowerCase();
        return m.name.toLowerCase().includes(q) || sku.includes(q);
      }
      return true;
    });
  }, [menuItems, category, search, skuById]);

  const availableVisibleMenu = useMemo(
    () => visibleMenu.filter((m) => m.available),
    [visibleMenu]
  );

  const activeHighlightIdx =
    availableVisibleMenu.length > 0
      ? Math.min(highlightedMenuIdx, availableVisibleMenu.length - 1)
      : -1;

  const activeHighlightedItemId =
    search.trim() && activeHighlightIdx >= 0
      ? availableVisibleMenu[activeHighlightIdx]?.id ?? null
      : null;

  useEffect(() => {
    setHighlightedMenuIdx(0);
  }, [search, category]);

  const addToCart = (item: MenuItem, options?: { focusSearch?: boolean }) => {
    if (!item.available) return;
    const sku = skuById.get(item.id) ?? getProductSkuBarcode(item);
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.item.id === item.id && !c.addonName);
      if (idx >= 0) {
        return prev.map((c, i) => (i === idx ? { ...c, qty: c.qty + 1 } : c));
      }
      return [...prev, { item, sku, qty: 1, addonPrice: 0 }];
    });
    setSearch('');
    setHighlightedMenuIdx(0);
    if (options?.focusSearch !== false) {
      focusSearchInput();
    }
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      if (availableVisibleMenu.length === 0) return;
      e.preventDefault();
      setHighlightedMenuIdx((prev) => (prev + 1) % availableVisibleMenu.length);
      return;
    }

    if (e.key === 'ArrowUp') {
      if (availableVisibleMenu.length === 0) return;
      e.preventDefault();
      setHighlightedMenuIdx((prev) =>
        prev <= 0 ? availableVisibleMenu.length - 1 : prev - 1
      );
      return;
    }

    if (e.key === 'Escape') {
      if (search) {
        e.preventDefault();
        setSearch('');
        setHighlightedMenuIdx(0);
      }
      return;
    }

    if (e.key !== 'Enter') return;

    e.preventDefault();
    const raw = search.trim();
    if (!raw) return;

    const normalized = raw.replace(/\*/g, '').toUpperCase();

    // 1. Prefer exact SKU / ID / Name match across all menu items (works even if another category tab is active)
    const exactMatch = menuItems.find((m) => {
      const sku = (skuById.get(m.id) ?? '').toUpperCase();
      return (
        sku === normalized ||
        m.id.toUpperCase() === normalized ||
        m.name.toUpperCase() === normalized
      );
    });

    if (exactMatch) {
      if (!exactMatch.available) {
        showToast(`${exactMatch.name} is currently marked sold out`);
        setSearch('');
        setHighlightedMenuIdx(0);
        focusSearchInput();
        return;
      }
      addToCart(exactMatch);
      showToast(`Added ${exactMatch.name} (${skuById.get(exactMatch.id) ?? ''})`);
      return;
    }

    // 2. Next prefer the currently highlighted available item in visibleMenu
    const visibleTarget =
      activeHighlightIdx >= 0
        ? availableVisibleMenu[activeHighlightIdx]
        : availableVisibleMenu[0];

    if (visibleTarget) {
      addToCart(visibleTarget);
      showToast(`Added ${visibleTarget.name} (${skuById.get(visibleTarget.id) ?? ''})`);
      return;
    }

    // 3. Fallback: search across all categories in case cashier typed an item from another tab
    const anyCategoryMatch = menuItems.find((m) => {
      const sku = (skuById.get(m.id) ?? '').toUpperCase();
      return sku.includes(normalized) || m.name.toUpperCase().includes(normalized);
    });

    if (anyCategoryMatch) {
      if (!anyCategoryMatch.available) {
        showToast(`${anyCategoryMatch.name} is currently marked sold out`);
        setSearch('');
        setHighlightedMenuIdx(0);
        focusSearchInput();
        return;
      }
      addToCart(anyCategoryMatch);
      showToast(`Added ${anyCategoryMatch.name} (${skuById.get(anyCategoryMatch.id) ?? ''})`);
      return;
    }

    showToast(`No active menu item matched "${raw}"`);
    e.currentTarget.select();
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
        addToCart(partial, { focusSearch: false });
        showToast(`Scanned ${skuById.get(partial.id)}: Added ${partial.name}`);
        setBarcodeInput('');
        scanInputRef.current?.focus();
        return;
      }
      showToast(`No active menu item matched barcode "${raw}"`);
      return;
    }

    if (!matched.available) {
      showToast(`${matched.name} is currently marked sold out`);
      return;
    }

    addToCart(matched, { focusSearch: false });
    showToast(`Scanned ${skuById.get(matched.id)}: Added ${matched.name}`);
    setBarcodeInput('');
    scanInputRef.current?.focus();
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

  const [nowMs, setNowMs] = useState(() => getEffectiveNowMs());
  const wasEditingOpenOrderRef = useRef<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(getEffectiveNowMs()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const editingOrder = useMemo(
    () => (editingOrderId ? orders.find((o) => o.id === editingOrderId) ?? null : null),
    [editingOrderId, orders]
  );

  const editingOrderLockState = useMemo(
    () => (editingOrder ? getOrderLockState(editingOrder, settings, nowMs) : null),
    [editingOrder, settings, nowMs]
  );

  useEffect(() => {
    if (!editingOrder || !editingOrderLockState) {
      wasEditingOpenOrderRef.current = null;
      return;
    }
    if (!editingOrderLockState.isLocked) {
      wasEditingOpenOrderRef.current = editingOrder.id;
    } else if (
      editingOrderLockState.reason === 'expired' &&
      wasEditingOpenOrderRef.current === editingOrder.id
    ) {
      wasEditingOpenOrderRef.current = null;
      playOrderLockSound(normalizeBellVolumePercent(settings.newOrderBellVolume));
      showToast(
        `${editingOrder.id} modify timer ended — Order is now Locked (View, Print & PDF only)`
      );
    }
  }, [editingOrder, editingOrderLockState, settings.newOrderBellVolume, showToast]);

  // Reset loyalty redemption whenever guest mobile changes (unless loading an existing #OMS order)
  useEffect(() => {
    if (suppressNextPhonePointsResetRef.current) {
      suppressNextPhonePointsResetRef.current = false;
      return;
    }
    setRedeemPointsEnabled(false);
    setRedeemPointsInput(0);
  }, [enteredPhoneKey]);

  const subtotal = useMemo(
    () => cart.reduce((sum, l) => sum + (l.item.price + l.addonPrice) * l.qty, 0),
    [cart]
  );
  const discountAmount = carriedOrderDiscount
    ? subtotal === carriedOrderDiscount.baseSubtotal
      ? Math.min(subtotal, carriedOrderDiscount.amount)
      : discountPercent > 0
        ? Math.round((subtotal * discountPercent) / 100)
        : Math.min(subtotal, carriedOrderDiscount.amount)
    : Math.round((subtotal * discountPercent) / 100);
  const effectiveDiscountPercent =
    discountPercent > 0
      ? discountPercent
      : subtotal > 0 && discountAmount > 0
        ? Math.round((discountAmount / subtotal) * 100)
        : 0;
  const afterPromoAmount = Math.max(0, subtotal - discountAmount);
  const loyaltyRules = resolveLoyaltyRules(settings);
  const guestAvailablePoints =
    (matchedGuest?.points ?? 0) +
    (editingOrder && phonesMatch(editingOrder.customerPhone, customerPhone)
      ? (editingOrder.pointsRedeemed ?? 0)
      : 0);
  const loyaltyAllowance = computeRedemptionAllowance(
    guestAvailablePoints,
    afterPromoAmount,
    loyaltyRules
  );
  const maxRedeemablePoints = loyaltyAllowance.maxRedeemablePoints;
  const appliedRedeemPoints =
    redeemPointsEnabled && loyaltyAllowance.eligible
      ? clampRedeemPoints(
          redeemPointsInput || maxRedeemablePoints,
          loyaltyAllowance,
          loyaltyRules
        )
      : 0;
  const loyaltyDiscount = calculateLoyaltyDiscountRupees(
    appliedRedeemPoints,
    loyaltyRules
  );
  const taxable = Math.max(0, afterPromoAmount - loyaltyDiscount);
  const gstAmount = Math.round((taxable * settings.gstRatePercent) / 100);
  const grandTotal = taxable + gstAmount;
  const pointsEarned = calculateEarnedPoints(grandTotal, settings);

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

  const buildReceiptFromCart = (
    billNo: string,
    override?: Partial<ThermalReceiptData>
  ): ThermalReceiptData => ({
    billNo,
    dateTime: formatReceiptTimestamp(new Date()),
    cashierName:
      activeRole === 'Store Owner'
        ? (userProfile?.displayName?.trim() || 'Store Owner')
        : activeRole,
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
    discountPercent: effectiveDiscountPercent,
    discountAmount,
    ...(appliedRedeemPoints > 0
      ? { pointsRedeemed: appliedRedeemPoints, loyaltyDiscount }
      : {}),
    gstRatePercent: settings.gstRatePercent,
    gstAmount,
    grandTotal,
    pointsEarned,
    upiQrDataUrl: counterQrUrl || undefined,
    ...override,
  });

  const linkedModalOrder = useMemo(() => {
    if (!activeReceipt || activeReceipt.billNo === '#OMS-DRAFT') return null;
    const clean = activeReceipt.billNo.replace(/^#/, '').toUpperCase();
    return orders.find((o) => o.id.replace(/^#/, '').toUpperCase() === clean) ?? null;
  }, [activeReceipt, orders]);

  const buildReceiptFromOrder = useCallback(
    (order: Order, opts?: { isReprint?: boolean }): ThermalReceiptData => {
      return buildThermalReceiptDataFromOrder({
        order,
        skuById,
        settings,
        cashierLabel:
          activeRole === 'Store Owner'
            ? (userProfile?.displayName?.trim() || 'Store Owner')
            : activeRole,
        isReprint: opts?.isReprint ?? true,
      });
    },
    [skuById, settings, activeRole, userProfile]
  );

  const openExistingOrderReceipt = useCallback(
    (order: Order, opts?: { isReprint?: boolean }) => {
      preservedReceiptSyncRef.current = null;
      const receipt = buildReceiptFromOrder(order, { isReprint: opts?.isReprint ?? true });
      setCancelConfirmOpen(false);
      setCancelReasonInput('');
      setActiveReceipt(receipt);
      setLastCompletedReceipt(receipt);
      setReceiptMode('invoice');
      setModalWhatsappPhone(order.customerPhone ?? '');
      setReceiptModalOpen(true);

      if (order.customerPhone && !customerPhone.trim()) {
        setCustomerPhone(order.customerPhone);
        if (order.customerName && !customerName.trim()) {
          setCustomerName(order.customerName);
        }
      }
      showToast(
        order.status === 'Cancelled'
          ? `Loaded Cancelled Audit Bill ${order.id}`
          : `Loaded ${order.id} (${order.channel}) — Print, Save PDF, WhatsApp or Add Items`
      );
    },
    [buildReceiptFromOrder, customerPhone, customerName, showToast]
  );

  const loadOrderIntoCartForEdit = useCallback(
    (order: Order) => {
      if (order.status === 'Cancelled') {
        showToast(`${order.id} was cancelled and is locked for audit tracking`);
        openExistingOrderReceipt(order, { isReprint: true });
        return;
      }
      const lockState = getOrderLockState(order, settings);
      if (lockState.isLocked) {
        showToast(
          `${order.id} is locked (${lockState.totalWindowMinutes} min timer ended) — Print, PDF & WhatsApp only`
        );
        openExistingOrderReceipt(order, { isReprint: true });
        return;
      }

      const loadedLines: CartLine[] = order.items.map((it, idx) => {
        const matchedItem =
          menuItems.find((m) => m.id === it.menuItemId) ||
          menuItems.find((m) => m.name.toLowerCase() === it.name.toLowerCase());

        if (matchedItem) {
          const addonPrefix = `${matchedItem.name} + `;
          if (it.name.startsWith(addonPrefix)) {
            const addonName = it.name.slice(addonPrefix.length).trim();
            return {
              item: matchedItem,
              sku: skuById.get(matchedItem.id) ?? getProductSkuBarcode(matchedItem, idx),
              qty: Math.max(1, it.qty),
              addonName,
              addonPrice: Math.max(0, it.unitPrice - matchedItem.price),
            };
          }
          const exactItem =
            it.unitPrice === matchedItem.price && it.name === matchedItem.name
              ? matchedItem
              : { ...matchedItem, name: it.name, price: it.unitPrice };
          return {
            item: exactItem,
            sku: skuById.get(matchedItem.id) ?? getProductSkuBarcode(matchedItem, idx),
            qty: Math.max(1, it.qty),
            addonPrice: 0,
          };
        }

        const customItem: MenuItem = {
          id: it.menuItemId || `custom-${idx}`,
          name: it.name,
          category: 'Signature',
          price: it.unitPrice,
          unitLabel: '1 Serving',
          description: `Linked from ${order.id}`,
          dietary: ['Pure Veg'],
          available: true,
          prepMins: 5,
          popular: false,
        };
        return {
          item: customItem,
          sku: `OMS${1001 + idx}`,
          qty: Math.max(1, it.qty),
          addonPrice: 0,
        };
      });

      const receiptMeta = buildReceiptFromOrder(order, { isReprint: true });
      const normalizedPromo = (order.promoCode || '').trim().toUpperCase();
      const restoredDiscountPercent =
        normalizedPromo === 'SCOOP20' ||
        (receiptMeta.discountPercent >= 18 && receiptMeta.discountPercent <= 22)
          ? 20
          : normalizedPromo === 'BREW15' ||
              (receiptMeta.discountPercent >= 13 && receiptMeta.discountPercent <= 17)
            ? 15
            : 0;

      const targetPhoneKey = normalizePhoneKey(order.customerPhone);
      if (targetPhoneKey !== enteredPhoneKey) {
        suppressNextPhonePointsResetRef.current = true;
      }

      setCart(loadedLines);
      setEditingOrderId(order.id);
      setCustomerName(order.customerName);
      setCustomerPhone(order.customerPhone ?? '');
      lastAutoFilledRef.current = {
        phoneKey: targetPhoneKey,
        name: order.customerName,
      };
      setPaymentMethod(order.paymentMethod === 'Online Paid' ? 'UPI' : order.paymentMethod);
      setDiscountPercent(restoredDiscountPercent);
      if (receiptMeta.discountAmount > 0) {
        setCarriedOrderDiscount({
          baseSubtotal: receiptMeta.subtotal,
          amount: receiptMeta.discountAmount,
          label:
            order.promoCode?.trim() ||
            (receiptMeta.discountPercent > 0
              ? `${receiptMeta.discountPercent}%`
              : 'Bill Discount'),
          percent: restoredDiscountPercent || receiptMeta.discountPercent,
        });
      } else {
        setCarriedOrderDiscount(null);
      }
      if ((order.pointsRedeemed ?? 0) > 0) {
        setRedeemPointsEnabled(true);
        setRedeemPointsInput(order.pointsRedeemed ?? 0);
      } else {
        setRedeemPointsEnabled(false);
        setRedeemPointsInput(0);
      }
      setReceiptModalOpen(false);
      setCancelConfirmOpen(false);
      showToast(`Editing ${order.id} — add dishes & update SAME bill (Zero duplicate)`);
      focusSearchInput();
    },
    [
      menuItems,
      skuById,
      enteredPhoneKey,
      showToast,
      settings,
      openExistingOrderReceipt,
      buildReceiptFromOrder,
      focusSearchInput,
    ]
  );

  // Open target order when redirected from Kitchen Drawer ("Generate Bill" or "Edit / Add Items")
  useEffect(() => {
    if (!posTargetOrderId) return;
    const found = orders.find((o) => o.id === posTargetOrderId);
    const mode = posTargetMode;
    setPosTargetOrderId(null);
    setPosTargetMode('edit');
    if (found) {
      if (mode === 'bill' || found.status === 'Cancelled') {
        openExistingOrderReceipt(found, { isReprint: true });
      } else {
        loadOrderIntoCartForEdit(found);
      }
    }
  }, [
    posTargetOrderId,
    posTargetMode,
    orders,
    setPosTargetOrderId,
    setPosTargetMode,
    loadOrderIntoCartForEdit,
    openExistingOrderReceipt,
  ]);

  // Keep active receipt live-synced if cancelled or modified externally (without overwriting freshly saved POS receipt)
  useEffect(() => {
    if (!receiptModalOpen) {
      preservedReceiptSyncRef.current = null;
      return;
    }
    if (!linkedModalOrder) return;
    const preserved = preservedReceiptSyncRef.current;
    if (
      preserved &&
      preserved.billNo === linkedModalOrder.id &&
      preserved.lastEditedAtIso === linkedModalOrder.lastEditedAtIso &&
      linkedModalOrder.status !== 'Cancelled' &&
      (linkedModalOrder.reprintCount ?? 0) === (activeReceipt?.reprintCount ?? 0)
    ) {
      return;
    }
    preservedReceiptSyncRef.current = null;
    setActiveReceipt((prev) => ({
      ...buildReceiptFromOrder(linkedModalOrder, {
        isReprint: prev?.isReprint ?? true,
      }),
      ...(prev?.upiQrDataUrl ? { upiQrDataUrl: prev.upiQrDataUrl } : {}),
    }));
  }, [linkedModalOrder, receiptModalOpen, buildReceiptFromOrder]);

  const findOrderByCode = useCallback(
    (rawCode: string): Order | undefined => {
      const cleaned = rawCode.trim().replace(/^#/, '').toUpperCase();
      if (!cleaned) return undefined;
      const exact = orders.find((o) => (o.id || '').replace(/^#/, '').toUpperCase() === cleaned);
      if (exact) return exact;
      return orders.find((o) => (o.id || '').replace(/^#/, '').toUpperCase().endsWith(cleaned));
    },
    [orders]
  );

  const handleOmsCodeLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = omsLookupInput.trim();
    if (!raw) {
      showToast('Enter an #OMS bill code (e.g. OMS-01-48422) to recover or print a bill');
      return;
    }
    const found = findOrderByCode(raw);
    if (!found) {
      showToast(`No bill found matching "${raw}". Check the #OMS code or enter guest mobile.`);
      return;
    }
    openExistingOrderReceipt(found, { isReprint: true });
  };

  const exitEditOrderMode = () => {
    setEditingOrderId(null);
    setCart([]);
    setCustomerName('');
    setCustomerPhone('');
    setDiscountPercent(0);
    setCarriedOrderDiscount(null);
    setRedeemPointsEnabled(false);
    setRedeemPointsInput(0);
    lastAutoFilledRef.current = { phoneKey: '', name: '' };
    focusSearchInput();
  };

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

  const handleSaveCashierDesk = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedPhone = cashierPhoneDraft.trim();
    const cleanedName = cashierNameDraft.trim() || activeCashierStaff?.name || 'POS Cashier';
    updateSettings({
      ...settings,
      posCashierName: cleanedName,
      posCashierPhone: cleanedPhone,
    });
    setCashierDeskOpen(false);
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
      if (targetReceipt.billNo !== '#OMS-DRAFT') {
        recordOrderReprint(targetReceipt.billNo);
      }
      showToast(
        prefixMessage ? `${prefixMessage} Saved ${filename}` : `Saved ${filename}`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to generate bill PDF');
    }
  };

  const openExternalLink = (href: string) => {
    const link = document.createElement('a');
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const triggerBackgroundServerDownload = (url: string) => {
    const frame = document.createElement('iframe');
    frame.style.display = 'none';
    frame.src = url;
    document.body.appendChild(frame);
    window.setTimeout(() => {
      if (frame.parentNode) {
        frame.parentNode.removeChild(frame);
      }
    }, 10000);
  };

  const copyPngBlobToClipboard = async (pngBlob: Blob): Promise<boolean> => {
    try {
      if (
        typeof navigator !== 'undefined' &&
        navigator.clipboard &&
        typeof navigator.clipboard.write === 'function' &&
        typeof ClipboardItem !== 'undefined'
      ) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
        return true;
      }
    } catch {
      // Clipboard image write may be restricted in some iframe contexts
    }
    return false;
  };

  const handleCopyA4BillAgain = async (pngBlob: Blob) => {
    const ok = await copyPngBlobToClipboard(pngBlob);
    if (ok) {
      setCopiedBillImage(true);
      showToast('A4 Bill copied — press Ctrl+V inside WhatsApp chat to preview & send!');
      window.setTimeout(() => setCopiedBillImage(false), 2400);
    } else {
      showToast('Use Download PDF to attach the A4 PDF file in WhatsApp');
    }
  };

  const sendA4PdfOnWhatsApp = async (receipt: ThermalReceiptData, rawPhone: string) => {
    const normalized = normalizeIndianPhoneForWhatsapp(rawPhone);
    if (!normalized) {
      showToast('Enter a valid 10-digit mobile number to send A4 PDF bill on WhatsApp');
      guestPhoneInputRef.current?.focus();
      return;
    }

    if (whatsappSending) return;
    setWhatsappSending(true);
    setCopiedBillImage(false);

    try {
      // Ensure walk-in customer is saved immediately for future account auto-linking
      upsertPosCustomer({
        phone: rawPhone,
        name: receipt.customerName,
        avatarUrl: matchedGuest?.photoURL,
        email: matchedGuest?.email || undefined,
        birthday: matchedGuest?.birthday || undefined,
      });

      // Always build the A4 Tax Invoice PDF (never thermal or text-only invoice)
      const artifact = await buildA4InvoicePdfArtifact({
        receipt: {
          ...receipt,
          customerPhone: formatIndianPhoneDisplay(rawPhone),
        },
        outlet: posOutlet,
        settings,
      });

      const blobUrl = URL.createObjectURL(artifact.blob);
      const pdfBase64 = await blobToBase64(artifact.blob);
      const idToken = await auth.currentUser?.getIdToken().catch(() => undefined);

      // Tier 1: True 1-click direct A4 .pdf file delivery via Meta WhatsApp Cloud API (when configured)
      if (whatsappCloudConfigured && idToken) {
        const apiRes = await fetch('/api/whatsapp/send-invoice-pdf', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            phone: normalized,
            filename: artifact.filename,
            pdfBase64,
          }),
        });

        const contentType = apiRes.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const payload = (await apiRes.json()) as {
            ok?: boolean;
            configured?: boolean;
            fallbackAllowed?: boolean;
            error?: string;
          };

          if (apiRes.ok && payload.ok) {
            setReadyA4Pdf({
              blobUrl,
              downloadUrl: blobUrl,
              whatsappUrl: `https://wa.me/${normalized}`,
              copiedToClipboard: false,
              filename: artifact.filename,
              phone: normalized,
              billNo: receipt.billNo,
              deliveredDirectly: true,
            });
            showToast(`A4 PDF bill (${artifact.filename}) sent directly to +${normalized} on WhatsApp!`);
            return;
          }

          if (payload.configured && !payload.fallbackAllowed) {
            URL.revokeObjectURL(blobUrl);
            showToast(payload.error || 'WhatsApp Cloud API could not send the A4 PDF.');
            return;
          }
        }
      }

      // Tier 2: Instant WhatsApp Desktop Ready Flow (ZERO text/URL spam in WhatsApp!)
      // 1) Render Page 1 of the exact A4 PDF to crisp PNG & copy to clipboard -> Ctrl+V loads preview instantly in WhatsApp Desktop
      // 2) Host real A4 .pdf on server & download cleanly to Downloads without blocking WhatsApp launch
      const [pngBlob, hostResult] = await Promise.all([
        renderPdfBlobFirstPageToPngBlob(artifact.blob, 1240).catch(() => undefined),
        idToken
          ? fetch('/api/invoices/host-pdf', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idToken}`,
              },
              body: JSON.stringify({
                filename: artifact.filename,
                pdfBase64,
              }),
            })
              .then(async (res) => {
                if (!res.ok) return null;
                return (await res.json()) as {
                  ok?: boolean;
                  pdfUrl?: string;
                  downloadUrl?: string;
                };
              })
              .catch(() => null)
          : Promise.resolve(null),
      ]);

      // Copy A4 bill to clipboard BEFORE opening WhatsApp (while browser tab has focus)
      const copiedToClipboard = pngBlob ? await copyPngBlobToClipboard(pngBlob) : false;

      const hostedUrl = hostResult?.ok && hostResult.pdfUrl ? hostResult.pdfUrl : undefined;
      const downloadUrl =
        hostResult?.ok && hostResult.downloadUrl
          ? hostResult.downloadUrl
          : hostedUrl || blobUrl;

      // Open clean WhatsApp chat for this mobile number (strictly NO URL or text message!)
      const whatsappUrl = `https://wa.me/${normalized}`;

      setReadyA4Pdf({
        blobUrl,
        hostedUrl,
        downloadUrl,
        whatsappUrl,
        pngBlob,
        copiedToClipboard,
        filename: artifact.filename,
        phone: normalized,
        billNo: receipt.billNo,
        deliveredDirectly: false,
      });

      // Download the real A4 .pdf file cleanly in the background (server Content-Disposition: attachment never cancels wa.me)
      if (hostResult?.ok && hostResult.downloadUrl) {
        triggerBackgroundServerDownload(hostResult.downloadUrl);
      } else {
        artifact.save();
      }

      if (copiedToClipboard) {
        showToast(
          `A4 Bill copied & ${artifact.filename} downloaded — press Ctrl+V in WhatsApp (+${normalized}) to preview & send!`
        );
      } else {
        showToast(
          `A4 PDF (${artifact.filename}) downloaded — drop or attach in WhatsApp (+${normalized})`
        );
      }

      openExternalLink(whatsappUrl);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to generate A4 PDF bill');
    } finally {
      setWhatsappSending(false);
    }
  };

  const handleDownloadA4InvoicePdf = async (receipt: ThermalReceiptData) => {
    try {
      const artifact = await buildA4InvoicePdfArtifact({
        receipt,
        outlet: posOutlet,
        settings,
      });
      artifact.save();
      if (receipt.billNo !== '#OMS-DRAFT') {
        recordOrderReprint(receipt.billNo);
      }
      showToast(`Saved A4 Tax Invoice PDF (${artifact.filename})`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to generate A4 PDF bill');
    }
  };

  const handleQuickSendFromPanel = () => {
    const targetReceipt =
      cart.length > 0
        ? buildReceiptFromCart(editingOrderId || '#OMS-DRAFT', {
            channel: editingOrder?.channel ?? 'Walk-in POS',
            dateTime: editingOrder
              ? formatOrderDateTimeParts(editingOrder.createdAt, editingOrder.id).combined
              : formatReceiptTimestamp(new Date()),
          })
        : lastCompletedReceipt;
    if (!targetReceipt) {
      showToast('Add dishes to the bill first, then enter guest phone to send A4 PDF on WhatsApp');
      focusSearchInput();
      return;
    }
    const phone = customerPhone.trim() || targetReceipt.customerPhone || '';
    void sendA4PdfOnWhatsApp(targetReceipt, phone);
  };

  const handlePreviewDraftReceipt = () => {
    if (cart.length === 0) {
      showToast('Add at least 1 dish or scan a barcode first to preview bill');
      focusSearchInput();
      return;
    }
    const draft = buildReceiptFromCart(editingOrderId || '#OMS-DRAFT', {
      channel: editingOrder?.channel ?? 'Walk-in POS',
      dateTime: editingOrder
        ? formatOrderDateTimeParts(editingOrder.createdAt, editingOrder.id).combined
        : formatReceiptTimestamp(new Date()),
    });
    setReceiptMode('invoice');
    setActiveReceipt(draft);
    setModalWhatsappPhone(draft.customerPhone ?? '');
    setReceiptModalOpen(true);
  };

  const handleCheckout = (printImmediately: boolean) => {
    if (cart.length === 0) {
      showToast('Tap any dish on the left or scan a SKU barcode first to create a bill');
      focusSearchInput();
      return;
    }
    const resolvedName =
      customerName.trim() ||
      matchedGuest?.name ||
      (enteredPhoneKey.length === 10
        ? `Walk-in Guest (${enteredPhoneKey.slice(-4)})`
        : 'Walk-in Guest');

    if (enteredPhoneKey.length === 10 && matchedGuest?.photoURL) {
      upsertPosCustomer({
        phone: customerPhone,
        name: resolvedName,
        email: matchedGuest.email || undefined,
        birthday: matchedGuest.birthday || undefined,
        avatarUrl: matchedGuest.photoURL,
      });
    }

    const lineItemsPayload = cart.map((l) => ({
      menuItemId: l.item.id,
      name: l.addonName ? `${l.item.name} + ${l.addonName}` : l.item.name,
      qty: l.qty,
      unitPrice: l.item.price + l.addonPrice,
    }));

    // Same-Bill Update Mode (Zero Duplicate Order Creation)
    if (editingOrderId) {
      if (editingOrder) {
        const liveLock = getOrderLockState(editingOrder, settings);
        if (liveLock.isLocked) {
          showToast(
            `${editingOrder.id} is locked (${liveLock.totalWindowMinutes} min timer ended) — modifications disabled`
          );
          return;
        }
      }
      const resolvedPromoCode =
        carriedOrderDiscount && subtotal === carriedOrderDiscount.baseSubtotal
          ? editingOrder?.promoCode ||
            (discountPercent === 20
              ? 'SCOOP20'
              : discountPercent === 15
                ? 'BREW15'
                : carriedOrderDiscount.label)
          : discountPercent === 20
            ? 'SCOOP20'
            : discountPercent === 15
              ? 'BREW15'
              : '';

      const updated = updateExistingOrder({
        orderId: editingOrderId,
        customerName: resolvedName,
        customerPhone: customerPhone.trim() || undefined,
        items: lineItemsPayload,
        total: grandTotal,
        paymentMethod,
        promoCode: resolvedPromoCode,
        ...(appliedRedeemPoints > 0
          ? { pointsRedeemed: appliedRedeemPoints, loyaltyDiscount }
          : { pointsRedeemed: 0, loyaltyDiscount: 0 }),
      });

      if (!updated) return;

      const updatedReceipt = buildReceiptFromCart(updated.id, {
        dateTime: formatOrderDateTimeParts(updated.createdAt, updated.id).combined,
        customerName: updated.customerName,
        customerPhone: updated.customerPhone,
        channel: updated.channel,
        status: updated.status,
        isReprint: false,
        lastEditedAt: updated.lastEditedAtIso
          ? formatOrderDateTimeParts(updated.lastEditedAtIso, updated.id).combined
          : undefined,
        lastEditedBy: updated.lastEditedBy,
      });

      preservedReceiptSyncRef.current = {
        billNo: updated.id,
        lastEditedAtIso: updated.lastEditedAtIso,
      };

      if (printImmediately) {
        flushSync(() => {
          setActiveReceipt(updatedReceipt);
          setLastCompletedReceipt(updatedReceipt);
          setReceiptMode('invoice');
          setModalWhatsappPhone(updatedReceipt.customerPhone ?? '');
          setReceiptModalOpen(true);
        });
      } else {
        setActiveReceipt(updatedReceipt);
        setLastCompletedReceipt(updatedReceipt);
        setReceiptMode('invoice');
        setModalWhatsappPhone(updatedReceipt.customerPhone ?? '');
        setReceiptModalOpen(true);
      }

      setEditingOrderId(null);
      setCart([]);
      setCustomerName('');
      setCustomerPhone('');
      setDiscountPercent(0);
      setCarriedOrderDiscount(null);
      setRedeemPointsEnabled(false);
      setRedeemPointsInput(0);
      setRedeemPointsDraft('');
      lastAutoFilledRef.current = { phoneKey: '', name: '' };

      if (printImmediately) {
        void executeSmartPrint(updatedReceipt, 'invoice');
      }
      return;
    }

    const created = createPosOrder({
      outletId: posOutlet.id,
      channel: 'Walk-in POS',
      fulfillment: 'pickup',
      customerName: resolvedName,
      customerPhone: customerPhone.trim() || undefined,
      items: lineItemsPayload,
      total: grandTotal,
      paymentMethod,
      ...(appliedRedeemPoints > 0
        ? { pointsRedeemed: appliedRedeemPoints, loyaltyDiscount }
        : {}),
    });

    const receipt = {
      ...buildReceiptFromCart(created.id),
      customerName: resolvedName,
      customerPhone: created.customerPhone,
    };
    preservedReceiptSyncRef.current = {
      billNo: created.id,
      lastEditedAtIso: created.lastEditedAtIso,
    };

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
    setCarriedOrderDiscount(null);
    setRedeemPointsEnabled(false);
    setRedeemPointsInput(0);
    lastAutoFilledRef.current = { phoneKey: '', name: '' };

    if (printImmediately) {
      void executeSmartPrint(receipt, 'invoice');
    }
  };

  const buildReceiptPngForPrint = useCallback(
    async (targetReceipt: ThermalReceiptData, mode: 'invoice' | 'kot'): Promise<Blob> => {
      // For thermal rolls (TVS RP3160 80mm / 58mm), render directly onto a pure 1-bit jet-black
      // 203-DPI canvas (576px / 384px) so thermal print heads print razor-sharp dark ink at true
      // actual size without color-PDF dithering or shrinking.
      if (printerProfile === '80mm-tvs' || printerProfile === '58mm-compact') {
        return renderThermalReceiptToJetBlackPngBlob({
          receipt: targetReceipt,
          outlet: posOutlet,
          settings,
          printerProfile,
          mode,
        });
      }
      const artifact = await buildThermalReceiptPdfArtifact({
        receipt: targetReceipt,
        outlet: posOutlet,
        settings,
        printerProfile,
        mode,
      });
      const renderPx = getRenderPixelWidthForProfile(printerProfile);
      return renderPdfBlobFirstPageToPngBlob(artifact.blob, renderPx);
    },
    [posOutlet, printerProfile, settings]
  );

  const handlePrintSelectedPreviewOnly = (mode: 'invoice' | 'kot') => {
    if (!activeReceipt) return;
    if (activeReceipt.billNo !== '#OMS-DRAFT') {
      recordOrderReprint(activeReceipt.billNo);
    }
    flushSync(() => {
      setReceiptMode(mode);
    });
    triggerThermalPrint(() => {
      setPrintBlockedPrompt(true);
      setPcPrinterModalOpen(true);
      showToast(
        'Preview iframe blocked browser print dialog — use 1-Time Silent PC Bridge or open in a full browser tab'
      );
    });
  };

  const executeSmartPrint = async (
    targetReceipt: ThermalReceiptData,
    mode: 'invoice' | 'kot'
  ) => {
    if (directPrintingNow) return;

    const targetPrinterName =
      mode === 'kot' && kotPcPrinter
        ? kotPcPrinter
        : selectedListPrinter || defaultPcPrinter || settings.defaultPrinterName || '';
    const paperWidthMm = getPaperWidthMmForProfile(printerProfile);
    const inIframe = typeof window !== 'undefined' && window.self !== window.top;

    // Tier 1: Live Silent Background PC Print Service (127.0.0.1:18181) — Zero PNG files, zero CMD popup, true actual size
    setDirectPrintingNow(true);
    try {
      let bridgeReady = pcBridgeConnected;
      if (!bridgeReady) {
        const probe = await fetchPcPrinters();
        if (probe.connected) {
          bridgeReady = true;
          setPcBridgeConnected(true);
          setPcPrinters(probe.printers);
          if (!defaultPcPrinter && probe.windowsDefaultPrinter) {
            setDefaultPcPrinter(probe.windowsDefaultPrinter);
            setSelectedListPrinter(probe.windowsDefaultPrinter);
            saveDefaultPrinterLocally(probe.windowsDefaultPrinter);
          }
        }
      }

      if (bridgeReady) {
        const pngBlob = await buildReceiptPngForPrint(targetReceipt, mode);
        const bridgeResult = await printImageViaPcBridge({
          printerName: targetPrinterName || undefined,
          paperWidthMm,
          imageBlob: pngBlob,
          jobTitle: `OneMoreScoop-${mode === 'kot' ? 'KOT' : 'Bill'}-${targetReceipt.billNo}`,
        });

        if (bridgeResult.ok) {
          showToast(
            `Printed ${mode === 'kot' ? 'KOT Slip' : 'Tax Bill'} (Actual Size · Jet-Black) on ${
              bridgeResult.printerUsed || targetPrinterName || 'Default PC Printer'
            }`
          );
          return;
        }
        setPcBridgeConnected(false);
      }

      // Optional AI Studio Preview-Iframe Relay (only if explicitly enabled while inside preview iframe)
      if (inIframe && previewRelayEnabled) {
        const pngBlob = await buildReceiptPngForPrint(targetReceipt, mode);
        triggerWatchFolderDirectPrint({
          imageBlob: pngBlob,
          paperWidthMm,
          billNo: targetReceipt.billNo,
        });
        showToast(
          `Sent ${mode === 'kot' ? 'KOT Slip' : 'Tax Bill'} (Actual Size · Jet-Black) to Silent Print Bridge — printing now & auto-cleaning temp file!`
        );
        return;
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to prepare thermal print');
    } finally {
      setDirectPrintingNow(false);
    }

    // Tier 2: Direct Selected-Area Preview Print (prints ONLY the crisp pure-black receipt preview via Windows Printer Driver — zero CMD, zero PNG download!)
    if (!inIframe) {
      triggerThermalPrint();
      return;
    }

    // Tier 3: Sandboxed preview iframe where window.print() is blocked and Silent Bridge isn't running yet
    triggerThermalPrint(() => {
      setPrintBlockedPrompt(true);
      setPcPrinterModalOpen(true);
      showToast('Install 1-Time Silent Bridge once for automatic actual-size RP3160 printing');
    });
  };

  const handlePrintMode = (mode: 'invoice' | 'kot') => {
    if (!activeReceipt) return;
    if (activeReceipt.billNo !== '#OMS-DRAFT') {
      recordOrderReprint(activeReceipt.billNo);
    }
    flushSync(() => {
      setReceiptMode(mode);
    });
    void executeSmartPrint(activeReceipt, mode);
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

            {pcBridgeConnected && pcPrinters.length > 0 ? (
              <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-success/50 bg-success/10">
                <Printer className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
                <select
                  aria-label="Select installed PC printer"
                  value={selectedListPrinter || defaultPcPrinter || ''}
                  onChange={(e) => {
                    const chosen = e.target.value;
                    setSelectedListPrinter(chosen);
                    void handleSetDefaultPcPrinter(chosen);
                  }}
                  className="max-w-[180px] bg-transparent font-label text-label-sm text-light-on-surface focus:outline-none cursor-pointer truncate"
                >
                  {pcPrinters.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={openingPrinterPrefs}
                  onClick={() => void handleOpenPrinterPageSettings()}
                  title="Open this printer's Windows Page Settings (paper size, cut, darkness)"
                  className="p-1 rounded hover:bg-light-surface-container text-light-primary cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPcPrinterModalOpen(true);
                    void scanPcPrinters(true);
                  }}
                  className="text-[11px] font-label text-light-primary hover:underline px-1 whitespace-nowrap cursor-pointer"
                >
                  Manage
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setPcPrinterModalOpen(true);
                  void scanPcPrinters(true);
                }}
                className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded-md border border-light-primary/40 bg-light-surface-container-low text-light-primary hover:bg-light-surface-container font-label text-label-sm transition-colors whitespace-nowrap cursor-pointer"
                title="View installed PC printers, set default printer, and enable silent actual-size thermal printing"
              >
                <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="max-w-[170px] truncate">
                  {defaultPcPrinter ? `Printer: ${defaultPcPrinter}` : 'PC Printers'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setCashierDeskOpen((v) => !v);
                setPrinterConfigOpen(false);
              }}
              className={`inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded-md border font-label text-label-sm whitespace-nowrap cursor-pointer transition-colors ${
                cashierDeskOpen
                  ? 'border-light-primary bg-light-primary text-light-on-primary'
                  : 'border-light-outline-variant bg-light-surface-container-low text-light-primary hover:bg-light-surface-container'
              }`}
              title="Set live POS Cashier mobile number shown to customers on Track Your Order"
            >
              <Phone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="font-mono tabular-nums">
                Cashier: {cashierPhoneDraft.trim() || 'Set Mobile'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPrinterConfigOpen((v) => !v);
                setCashierDeskOpen(false);
              }}
              className="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-container-low font-label text-label-sm text-light-primary hover:bg-light-surface-container whitespace-nowrap cursor-pointer"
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

        {/* Lost Bill Recovery, Website-to-POS Bill Lookup & Reprint Strip (#OMS-Code) */}
        <form
          onSubmit={handleOmsCodeLookupSubmit}
          className="pt-gutter-sm border-t border-light-outline-variant/45 flex flex-wrap items-center justify-between gap-gutter-sm"
        >
          <div className="flex items-center gap-2 text-body-sm text-light-on-surface-variant">
            <Search className="w-4 h-4 text-light-primary shrink-0" />
            <span className="font-label text-label-sm text-light-on-surface">
              Find / Reprint Lost Bill (#OMS-Code):
            </span>
            <span className="hidden sm:inline text-[11px]">
              Retrieve any Walk-in or Website bill to print, save PDF, or add more items without duplicate entry
            </span>
          </div>
          <div className="flex items-center gap-1.5 w-full sm:w-auto sm:min-w-[330px]">
            <input
              type="text"
              value={omsLookupInput}
              onChange={(e) => setOmsLookupInput(e.target.value)}
              placeholder="Enter #OMS code (e.g. OMS-01-48422)"
              aria-label="Lookup bill by OMS code"
              className="flex-1 min-w-0 px-3 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span>Find &amp; Print / Edit</span>
            </button>
          </div>
        </form>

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

        {/* Inline POS Cashier Desk Mobile Number Editor (Shown on Customer Order Tracking) */}
        {cashierDeskOpen && (
          <form
            onSubmit={handleSaveCashierDesk}
            className="pt-gutter-md border-t border-light-outline-variant/50 grid grid-cols-1 sm:grid-cols-12 gap-gutter-sm items-end"
          >
            <div className="sm:col-span-4">
              <label className="block font-label text-label-sm mb-1">
                POS Cashier Name
              </label>
              <input
                type="text"
                value={cashierNameDraft}
                onChange={(e) => setCashierNameDraft(e.target.value)}
                placeholder="e.g. Deepak Keshari"
                className="w-full px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm"
              />
            </div>
            <div className="sm:col-span-5">
              <label className="block font-label text-label-sm mb-1">
                POS Cashier Desk Mobile No. (Customer Track Order Call)
              </label>
              <input
                type="tel"
                value={cashierPhoneDraft}
                onChange={(e) => setCashierPhoneDraft(e.target.value)}
                placeholder="+91 97952 40890"
                className="w-full px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm tabular-nums"
              />
            </div>
            <div className="sm:col-span-3 flex items-center gap-2">
              <button
                type="submit"
                className="flex-1 py-gutter-xs px-gutter-md rounded-md bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container whitespace-nowrap cursor-pointer"
              >
                Save Cashier No.
              </button>
              <button
                type="button"
                onClick={() => setCashierDeskOpen(false)}
                className="py-gutter-xs px-3 rounded-md border border-light-outline-variant bg-light-surface-container-low font-label text-label-sm text-light-on-surface whitespace-nowrap cursor-pointer"
              >
                Close
              </button>
            </div>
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
                  onClick={() => {
                    setCategory(cat);
                    focusSearchInput();
                  }}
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
            <div className="relative w-full sm:w-64">
              <span
                className="material-symbols-outlined text-body-lg text-light-primary absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                ref={searchInputRef}
                autoFocus
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Search item or SKU + Enter..."
                aria-label="Search item or SKU and press Enter to add"
                className="w-full pl-9 pr-16 py-gutter-xs rounded-md border border-light-primary/50 bg-light-surface-bright font-body text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary"
              />
              {search ? (
                <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                  <span className="px-1.5 py-0.5 rounded bg-light-primary/10 text-light-primary font-mono text-[10px] font-semibold pointer-events-none">
                    ↵
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setHighlightedMenuIdx(0);
                      focusSearchInput();
                    }}
                    aria-label="Clear search"
                    className="p-0.5 rounded text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <span className="absolute right-2 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-light-surface-container text-light-on-surface-variant font-mono text-[10px] pointer-events-none">
                  Enter ↵
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            {visibleMenu.map((item) => {
              const sku = skuById.get(item.id) ?? 'OMS1000';
              const isKeyboardTarget = activeHighlightedItemId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={!item.available}
                  onClick={() => addToCart(item)}
                  className={`text-left rounded-lg border p-gutter-md flex items-center gap-gutter-md transition-all ${
                    isKeyboardTarget
                      ? 'bg-light-primary/5 border-light-primary ring-2 ring-light-primary/70 shadow-sm cursor-pointer active:scale-[0.99]'
                      : item.available
                        ? 'bg-light-surface-container-lowest border-light-outline-variant/60 hover:border-light-primary hover:shadow-sm cursor-pointer active:scale-[0.99]'
                        : 'bg-light-surface-container-lowest border-light-outline-variant/60 opacity-50 cursor-not-allowed'
                  }`}
                >
                  <div className="w-16 h-16 rounded-md overflow-hidden shrink-0 bg-light-surface-container-low">
                    <MenuThumbnail item={item} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <p className="font-title text-title-md text-light-on-surface truncate">
                        {item.name}
                      </p>
                      {isKeyboardTarget && (
                        <span className="px-1.5 py-0.5 rounded bg-light-primary text-light-on-primary font-mono text-[10px] shrink-0">
                          Enter ↵
                        </span>
                      )}
                    </div>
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
          {editingOrder && editingOrderLockState && (
            <div
              className={`rounded-lg border px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 ${
                editingOrderLockState.isLocked
                  ? 'border-[#D7C2B9] bg-[#F5EFE6]'
                  : 'border-amber-700/35 bg-amber-50'
              }`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  {editingOrderLockState.isLocked ? (
                    <Lock className="w-4 h-4 text-[#7A6961] shrink-0" />
                  ) : (
                    <FilePenLine className="w-4 h-4 text-amber-900 shrink-0" />
                  )}
                  <span className="font-mono text-xs font-bold text-amber-950">
                    {editingOrderLockState.isLocked
                      ? `Locked ${editingOrder.id}`
                      : `Editing ${editingOrder.id}`}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-amber-900/10 text-amber-950 font-label text-[10px] font-semibold">
                    {editingOrder.channel}
                  </span>
                  {editingOrderLockState.isLocked ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-[#D7C2B9] font-label text-[10px] font-semibold text-[#52443D]">
                      <Lock className="w-2.5 h-2.5" />
                      Timer Ended
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-amber-700/30 font-mono text-[10.5px] font-bold text-amber-950 tabular-nums">
                      <Clock className="w-2.5 h-2.5 text-amber-800" />
                      {editingOrderLockState.formattedCountdown}
                    </span>
                  )}
                </div>
                <p className="font-body text-[11px] text-amber-900 mt-0.5">
                  {editingOrderLockState.isLocked
                    ? 'Bill Modify timer expired — item edits are locked. Exit edit to View, Print, PDF or WhatsApp.'
                    : 'Same-Bill Mode: POS Admin updates this exact #OMS record across Admin & Customer Account'}
                </p>
              </div>
              <button
                type="button"
                onClick={exitEditOrderMode}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-amber-800/30 bg-white text-amber-950 font-label text-[11px] hover:bg-amber-100 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <X className="w-3 h-3" />
                <span>Exit Edit</span>
              </button>
            </div>
          )}

          <div className="flex items-center justify-between border-b border-light-outline-variant/50 pb-gutter-md">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-md bg-light-surface-container-low text-light-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  point_of_sale
                </span>
              </div>
              <div>
                <h2 className="font-title text-title-lg text-light-on-surface">
                  {editingOrder ? `Update Bill ${editingOrder.id}` : 'Current Walk-in Bill'}
                </h2>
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
                  onClick={() => {
                    if (editingOrderId) {
                      exitEditOrderMode();
                    } else {
                      setCart([]);
                      focusSearchInput();
                    }
                  }}
                  className="font-label text-label-sm text-light-error hover:underline cursor-pointer"
                >
                  {editingOrder ? 'Cancel Edit' : 'Clear'}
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
                placeholder="Mobile No. (Lookup / WhatsApp)"
                className="flex-1 min-w-0 px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-body-sm"
              />
              <button
                type="button"
                disabled={whatsappSending}
                onClick={handleQuickSendFromPanel}
                title="Send A4 PDF bill only on WhatsApp (no text)"
                className="inline-flex items-center gap-1 px-3 py-gutter-sm rounded-md bg-success text-on-success font-label text-label-sm hover:opacity-95 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{whatsappSending ? 'PDF...' : 'WhatsApp'}</span>
              </button>
            </div>
          </div>

          {readyA4Pdf && (
            <div className="rounded-lg border border-success/35 bg-success/10 px-3 py-2.5 flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-success shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="font-label text-label-sm text-light-on-surface truncate">
                      {readyA4Pdf.deliveredDirectly
                        ? `Sent on WhatsApp: ${readyA4Pdf.filename}`
                        : `A4 Bill Ready: ${readyA4Pdf.filename}`}
                    </p>
                    <p className="font-body text-[11px] text-light-on-surface-variant">
                      {readyA4Pdf.deliveredDirectly
                        ? `A4 PDF delivered directly to +${readyA4Pdf.phone} via WhatsApp Cloud API`
                        : readyA4Pdf.copiedToClipboard
                          ? `Copied & PDF downloaded — press Ctrl+V in WhatsApp (+${readyA4Pdf.phone}) for instant preview, or drop the PDF`
                          : `A4 PDF saved to Downloads — drag/drop or attach in WhatsApp (+${readyA4Pdf.phone})`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setReadyA4Pdf(null)}
                  aria-label="Dismiss A4 PDF bar"
                  className="p-1 rounded text-light-on-surface-variant hover:text-light-on-surface cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {!readyA4Pdf.deliveredDirectly && (
                  <a
                    href={readyA4Pdf.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-success text-on-success font-label text-[11px] hover:opacity-95"
                  >
                    <MessageCircle className="w-3 h-3" />
                    <span>Open WhatsApp</span>
                  </a>
                )}
                {readyA4Pdf.pngBlob && !readyA4Pdf.deliveredDirectly && (
                  <button
                    type="button"
                    onClick={() => void handleCopyA4BillAgain(readyA4Pdf.pngBlob!)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-[11px] hover:bg-light-surface-container-low cursor-pointer"
                  >
                    {copiedBillImage ? (
                      <Check className="w-3 h-3 text-success" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedBillImage ? 'Copied (Ctrl+V)' : 'Copy A4 Bill (Ctrl+V)'}</span>
                  </button>
                )}
                <a
                  href={readyA4Pdf.downloadUrl}
                  download={readyA4Pdf.filename}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-light-primary text-light-on-primary font-label text-[11px] hover:bg-light-primary-container"
                >
                  <Download className="w-3 h-3" />
                  <span>Download A4 PDF</span>
                </a>
                <a
                  href={readyA4Pdf.hostedUrl || readyA4Pdf.blobUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-[11px] hover:bg-light-surface-container-low"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Preview PDF</span>
                </a>
              </div>
            </div>
          )}

          {/* Instant Mobile Lookup: Full Account Profile (with Photo) OR Auto-Save Walk-in Notice */}
          {enteredPhoneKey.length === 10 && matchedGuest && (
            <div className="rounded-lg border border-light-primary/25 bg-light-surface-container-low p-3 flex flex-col gap-2.5">
              <div className="flex items-start gap-3">
                {matchedGuest.photoURL && !guestAvatarFailed ? (
                  <img
                    src={matchedGuest.photoURL}
                    alt={matchedGuest.name}
                    referrerPolicy="no-referrer"
                    onError={() => setGuestAvatarFailed(true)}
                    className="w-12 h-12 rounded-full object-cover border-2 border-light-primary/30 shrink-0 bg-white"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-light-primary text-light-on-primary font-display font-bold text-base flex items-center justify-center shrink-0 border-2 border-light-primary/20">
                    {matchedGuest.name
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((part) => part[0]?.toUpperCase() || '')
                      .join('') || 'G'}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="font-title text-title-sm text-light-on-surface truncate">
                      {matchedGuest.name}
                    </p>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-label ${
                        matchedGuest.isRegisteredAccount
                          ? 'bg-success/15 text-success'
                          : 'bg-light-secondary-container text-light-on-secondary-container'
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                      {matchedGuest.isRegisteredAccount ? 'Registered Account' : 'Saved POS Guest'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-light-primary/10 text-light-primary text-[10px] font-label">
                      {matchedGuest.tier} Tier
                    </span>
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-light-on-surface-variant">
                    <span className="font-mono">{matchedGuest.phone}</span>
                    {matchedGuest.email && <span className="truncate">{matchedGuest.email}</span>}
                    {matchedGuest.locality && <span>{matchedGuest.locality}</span>}
                    {matchedGuest.birthday && <span>DOB: {matchedGuest.birthday}</span>}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-light-outline-variant/40 text-center">
                <div className="rounded bg-light-surface-container-lowest px-1.5 py-1">
                  <p className="text-[10px] text-light-on-surface-variant">Points</p>
                  <p className="font-mono text-xs font-bold text-light-primary tabular-nums">
                    {matchedGuest.points}
                    {matchedGuest.points >= 2 && (
                      <span className="text-[10px] font-semibold text-success ml-1">
                        (₹{Math.floor(matchedGuest.points / 2)})
                      </span>
                    )}
                  </p>
                </div>
                <div className="rounded bg-light-surface-container-lowest px-1.5 py-1">
                  <p className="text-[10px] text-light-on-surface-variant">Visits</p>
                  <p className="font-mono text-xs font-bold text-light-on-surface tabular-nums">
                    {matchedGuest.visits}
                  </p>
                </div>
                <div className="rounded bg-light-surface-container-lowest px-1.5 py-1">
                  <p className="text-[10px] text-light-on-surface-variant">Total Spend</p>
                  <p className="font-mono text-xs font-bold text-light-on-surface tabular-nums">
                    ₹{matchedGuest.lifetimeSpend.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="rounded bg-light-surface-container-lowest px-1.5 py-1">
                  <p className="text-[10px] text-light-on-surface-variant">Past Bills</p>
                  <p className="font-mono text-xs font-bold text-light-secondary tabular-nums">
                    {matchedGuest.pastOrders.length}
                  </p>
                </div>
              </div>

              {matchedGuest.pastOrders.length > 0 && (
                <div className="flex flex-col gap-1.5 text-[10px] text-light-on-surface-variant">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-light-on-surface">
                      Recent Bills (Click any #OMS to Print / PDF / Add Items):
                    </span>
                    <span className="text-[10px] text-light-primary font-medium">
                      Zero Duplicate
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {matchedGuest.pastOrders.slice(0, 4).map((ord) => {
                      const isCancelled = ord.status === 'Cancelled';
                      const isEditingThis = editingOrderId === ord.id;
                      const chipLock = getOrderLockState(ord, settings, nowMs);
                      return (
                        <button
                          key={ord.id}
                          type="button"
                          onClick={() => openExistingOrderReceipt(ord, { isReprint: true })}
                          title={
                            chipLock.isLocked
                              ? `${ord.id} is Locked (Print, Save PDF & WhatsApp active)`
                              : `Click to open ${ord.id} (${ord.channel}) — Print Bill, Save PDF, or Add/Edit Items (${chipLock.formattedCountdown} left)`
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border font-mono text-[10.5px] transition-all cursor-pointer ${
                            isEditingThis
                              ? 'bg-amber-100 border-amber-700 text-amber-950 font-bold ring-1 ring-amber-600'
                              : isCancelled
                                ? 'bg-red-50 border-red-300 text-red-800 hover:bg-red-100'
                                : 'bg-light-surface-container-lowest border-light-outline-variant/70 text-light-on-surface hover:border-light-primary hover:bg-light-primary/5 hover:text-light-primary'
                          }`}
                        >
                          <span className="font-bold">{ord.id}</span>
                          <span>·</span>
                          <span>₹{ord.total.toLocaleString('en-IN')}</span>
                          <span>·</span>
                          <span>{ord.channel}</span>
                          {ord.isMorningPreOrder && !isCancelled && !ord.preOrderConfirmedAtIso && (
                            <span className="ml-0.5 px-1 py-0.2 rounded bg-amber-200 border border-amber-400 text-amber-950 text-[9px] font-bold whitespace-nowrap">
                              🌅 Pre-Order
                            </span>
                          )}
                          {isCancelled ? (
                            <span className="ml-0.5 px-1 py-0.2 rounded bg-red-700 text-white text-[9px] font-label uppercase">
                              Cancelled
                            </span>
                          ) : chipLock.isLocked ? (
                            <Lock className="w-3 h-3 ml-0.5 text-[#7A6961] shrink-0" />
                          ) : (
                            <span className="ml-0.5 inline-flex items-center gap-0.5 px-1 py-0.2 rounded bg-amber-800/15 text-amber-950 text-[9px] font-mono font-bold tabular-nums">
                              <Clock className="w-2.5 h-2.5" />
                              {chipLock.formattedCountdown}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {enteredPhoneKey.length === 10 && !matchedGuest && (
            <div className="rounded-lg border border-dashed border-light-primary/35 bg-light-surface-container-low/80 px-3 py-2.5 flex items-center justify-between gap-2.5">
              <div className="flex items-start gap-2 min-w-0">
                <UserPlus className="w-4 h-4 text-light-primary shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="font-label text-label-sm text-light-on-surface">
                    New Walk-in Guest ({formatIndianPhoneDisplay(customerPhone)})
                  </p>
                  <p className="font-body text-[11px] text-light-on-surface-variant">
                    Not registered yet — details &amp; bills will save automatically and sync to their account whenever they sign up.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const saved = upsertPosCustomer({
                    phone: customerPhone,
                    name: customerName.trim() || undefined,
                  });
                  if (saved) {
                    showToast(`Saved walk-in guest ${saved.name} (${saved.phone})`);
                  }
                }}
                className="px-2.5 py-1 rounded-md border border-light-primary text-light-primary font-label text-[11px] hover:bg-light-primary hover:text-light-on-primary transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Save Guest
              </button>
            </div>
          )}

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
              <div className="flex flex-wrap items-center justify-end gap-1">
                {carriedOrderDiscount && discountAmount > 0 && discountPercent === 0 && (
                  <span className="px-2 py-1 rounded-sm font-mono text-[11px] bg-success-container/40 text-success border border-success/40">
                    {carriedOrderDiscount.label} (−₹{discountAmount})
                  </span>
                )}
                {[0, 15, 20].map((pct) => {
                  const isActive =
                    pct === 0
                      ? discountPercent === 0 && !carriedOrderDiscount
                      : discountPercent === pct;
                  return (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => {
                        setCarriedOrderDiscount(null);
                        setDiscountPercent(pct);
                      }}
                      className={`px-2.5 py-1 rounded-sm font-label text-label-sm border cursor-pointer ${
                        isActive
                          ? 'bg-light-primary text-light-on-primary border-light-primary'
                          : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant'
                      }`}
                    >
                      {pct === 0 ? 'None' : pct === 20 ? 'SCOOP20' : 'BREW15'}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Redeem Scoop Club Points Toggle (Auto-appears when guest has points) */}
            {matchedGuest && guestAvailablePoints > 0 && (
              <div className="rounded-md border border-success/35 bg-success-container/30 px-3 py-2.5 flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-label text-label-sm text-light-on-surface flex items-center gap-1.5">
                      <span
                        className="material-symbols-outlined text-body-md text-success"
                        aria-hidden="true"
                      >
                        stars
                      </span>
                      <span>
                        Scoop Points ({guestAvailablePoints} pts
                        {loyaltyAllowance.usableBalancePoints > 0
                          ? ` · ${loyaltyAllowance.usableBalancePoints} usable = ₹${loyaltyAllowance.walletRupeeValue}`
                          : ''}
                        )
                      </span>
                    </p>
                    <p className="font-body text-[11px] text-light-on-surface-variant">
                      {loyaltyRules.redeemPointsPerRupee} pts = ₹1 off · Min{' '}
                      {loyaltyRules.effectiveMinRedeemPoints} pts ·{' '}
                      {cart.length === 0
                        ? 'Add dishes to apply points discount'
                        : !loyaltyAllowance.eligible
                          ? loyaltyAllowance.blockedReason
                          : redeemPointsEnabled
                            ? `Applying ${appliedRedeemPoints} pts (−₹${loyaltyDiscount}) · ${
                                guestAvailablePoints - appliedRedeemPoints
                              } pts kept`
                            : `Up to ${maxRedeemablePoints} pts (−₹${loyaltyAllowance.maxRedeemableRupees}) usable on this bill`}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={
                      cart.length === 0 ||
                      !loyaltyAllowance.eligible ||
                      maxRedeemablePoints < loyaltyRules.effectiveMinRedeemPoints
                    }
                    onClick={() => {
                      if (redeemPointsEnabled) {
                        setRedeemPointsEnabled(false);
                        setRedeemPointsInput(0);
                        setRedeemPointsDraft('');
                      } else {
                        setRedeemPointsEnabled(true);
                        setRedeemPointsInput(maxRedeemablePoints);
                        setRedeemPointsDraft(String(maxRedeemablePoints));
                      }
                    }}
                    className={`px-3 py-1 rounded-full font-label text-label-sm border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                      redeemPointsEnabled
                        ? 'bg-success text-on-success border-success'
                        : 'bg-light-surface-container-lowest text-success border-success/50 hover:bg-success hover:text-on-success'
                    }`}
                  >
                    {redeemPointsEnabled
                      ? `Applied −₹${loyaltyDiscount} ✕`
                      : loyaltyAllowance.eligible
                        ? `Redeem −₹${loyaltyAllowance.maxRedeemableRupees}`
                        : `Min ${loyaltyRules.effectiveMinRedeemPoints} pts`}
                  </button>
                </div>

                {redeemPointsEnabled &&
                  loyaltyAllowance.eligible &&
                  maxRedeemablePoints >= loyaltyRules.effectiveMinRedeemPoints && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-success/20">
                      <div className="flex items-center gap-1">
                        {(() => {
                          const halfPts = clampRedeemPoints(
                            Math.floor(maxRedeemablePoints / 2),
                            loyaltyAllowance,
                            loyaltyRules
                          );
                          const presets =
                            halfPts < maxRedeemablePoints
                              ? [
                                  { label: '50%', pts: halfPts },
                                  { label: 'Max', pts: maxRedeemablePoints },
                                ]
                              : [{ label: 'Max', pts: maxRedeemablePoints }];
                          return presets.map((opt) => (
                            <button
                              key={opt.label}
                              type="button"
                              onClick={() => {
                                setRedeemPointsInput(opt.pts);
                                setRedeemPointsDraft(String(opt.pts));
                              }}
                              className={`px-2 py-0.5 rounded font-mono text-[11px] border cursor-pointer tabular-nums ${
                                appliedRedeemPoints === opt.pts
                                  ? 'bg-success text-on-success border-success'
                                  : 'bg-white text-light-on-surface border-light-outline-variant'
                              }`}
                            >
                              {opt.label} ({opt.pts} pts)
                            </button>
                          ));
                        })()}
                      </div>
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-label text-light-on-surface-variant">
                        <span>Pts:</span>
                        <input
                          type="number"
                          min={loyaltyRules.effectiveMinRedeemPoints}
                          max={maxRedeemablePoints}
                          step={loyaltyRules.redeemPointsPerRupee}
                          value={redeemPointsDraft}
                          onChange={(e) => {
                            const val = e.target.value;
                            setRedeemPointsDraft(val);
                            const parsed = Math.floor(Number(val));
                            if (
                              val.trim() !== '' &&
                              Number.isFinite(parsed) &&
                              parsed >= loyaltyRules.effectiveMinRedeemPoints
                            ) {
                              setRedeemPointsInput(
                                clampRedeemPoints(
                                  parsed,
                                  loyaltyAllowance,
                                  loyaltyRules
                                )
                              );
                            }
                          }}
                          onBlur={() => {
                            const parsed = Math.floor(Number(redeemPointsDraft));
                            if (
                              redeemPointsDraft.trim() === '' ||
                              !Number.isFinite(parsed) ||
                              parsed < loyaltyRules.effectiveMinRedeemPoints
                            ) {
                              setRedeemPointsInput(appliedRedeemPoints);
                              setRedeemPointsDraft(String(appliedRedeemPoints));
                              return;
                            }
                            const nextClamped = clampRedeemPoints(
                              parsed,
                              loyaltyAllowance,
                              loyaltyRules
                            );
                            setRedeemPointsInput(nextClamped);
                            setRedeemPointsDraft(String(nextClamped));
                          }}
                          className="w-16 h-6 px-1.5 rounded border border-light-outline-variant bg-white font-mono text-xs text-light-on-surface text-right tabular-nums"
                        />
                      </label>
                    </div>
                  )}
              </div>
            )}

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
                  <span>
                    {discountPercent === 20
                      ? 'Discount (SCOOP20 · 20%)'
                      : discountPercent === 15
                        ? 'Discount (BREW15 · 15%)'
                        : carriedOrderDiscount
                          ? `Discount (${carriedOrderDiscount.label})`
                          : `Discount (${effectiveDiscountPercent}%)`}
                  </span>
                  <span className="font-mono tabular-nums">
                    -₹{discountAmount.toLocaleString('en-IN')}
                  </span>
                </div>
              )}
              {loyaltyDiscount > 0 && (
                <div className="flex justify-between text-success font-semibold">
                  <span>Scoop Points ({appliedRedeemPoints} pts)</span>
                  <span className="font-mono tabular-nums">
                    -₹{loyaltyDiscount.toLocaleString('en-IN')}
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
                disabled={Boolean(editingOrderLockState?.isLocked)}
                onClick={() => handleCheckout(true)}
                className={`inline-flex items-center justify-center gap-1.5 py-gutter-md px-gutter-md rounded-full bg-light-primary text-light-on-primary font-label text-label-md transition-colors ${
                  editingOrderLockState?.isLocked
                    ? 'opacity-50 cursor-not-allowed'
                    : cart.length === 0
                      ? 'opacity-55 hover:opacity-75 cursor-pointer'
                      : 'hover:bg-light-primary-container cursor-pointer'
                }`}
              >
                {editingOrderLockState?.isLocked ? (
                  <Lock className="w-4 h-4 shrink-0" />
                ) : (
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    print
                  </span>
                )}
                <span>
                  {editingOrder
                    ? editingOrderLockState?.isLocked
                      ? `Bill Locked (${editingOrder.id})`
                      : `Update & Print ${editingOrder.id}`
                    : 'Bill & Print'}
                </span>
              </button>
              <button
                type="button"
                disabled={Boolean(editingOrderLockState?.isLocked)}
                onClick={() => handleCheckout(false)}
                className={`inline-flex items-center justify-center gap-1.5 py-gutter-md px-gutter-md rounded-full border border-light-primary text-light-primary font-label text-label-md transition-colors ${
                  editingOrderLockState?.isLocked
                    ? 'opacity-50 cursor-not-allowed'
                    : cart.length === 0
                      ? 'opacity-55 hover:opacity-80 cursor-pointer'
                      : 'hover:bg-light-surface-container-low cursor-pointer'
                }`}
              >
                {editingOrderLockState?.isLocked ? (
                  <Lock className="w-4 h-4 shrink-0" />
                ) : (
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    receipt_long
                  </span>
                )}
                <span>
                  {editingOrder
                    ? editingOrderLockState?.isLocked
                      ? 'Modify Time Ended'
                      : `Save Changes (${editingOrder.id})`
                    : 'Generate Preview'}
                </span>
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-light-on-surface/60 p-3 sm:p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Thermal Bill Print Preview"
        >
          <div className="w-full max-w-5xl max-h-[95vh] rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant shadow-2xl flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="px-5 py-3 bg-light-primary text-light-on-primary flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="material-symbols-outlined text-title-lg shrink-0" aria-hidden="true">
                  print
                </span>
                <div className="min-w-0">
                  <h3 className="font-headline text-title-md sm:text-title-lg truncate">
                    Branded Thermal Receipt · {activeReceipt.billNo}
                  </h3>
                  <p className="font-body text-[11px] sm:text-label-sm text-light-on-primary-container truncate">
                    Calibrated for TVS RP3160 (80mm), 58mm Thermal &amp; A4 Printers · Includes UPI QR &amp; Code-128 Barcode
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReceiptModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-light-primary-container shrink-0 cursor-pointer"
                aria-label="Close receipt preview"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {/* Modal Body: Controls + Realistic Thermal Paper Preview */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 bg-light-surface-container-low items-start">
              {/* Left: Live Thermal Roll Preview */}
              <div className="lg:col-span-7 flex flex-col items-center justify-start min-w-0">
                <div className="w-full rounded-xl bg-[#EFE9DF] border border-[#D7C2B9]/80 px-4 py-5 flex justify-center items-start overflow-auto max-h-[79vh] min-h-[460px]">
                  <div className="shadow-[0_14px_34px_-14px_rgba(29,27,23,0.3)] rounded-sm">
                    <ThermalReceipt
                      receipt={activeReceipt}
                      outlet={posOutlet}
                      settings={settings}
                      printerProfile={printerProfile}
                      mode={receiptMode}
                    />
                  </div>
                </div>
              </div>

              {/* Right: Existing #OMS Actions + WhatsApp Digital Bill + Printer Controls */}
              <div className="lg:col-span-5 flex flex-col gap-gutter-md min-w-0">
                {linkedModalOrder && (
                  <div
                    className={`rounded-lg p-gutter-lg border flex flex-col gap-2.5 ${
                      linkedModalOrder.status === 'Cancelled'
                        ? 'bg-red-50 border-red-300'
                        : 'bg-light-surface-container-lowest border-light-outline-variant/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-light-on-surface">
                        {linkedModalOrder.id} · {linkedModalOrder.channel}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-label font-semibold ${
                          linkedModalOrder.status === 'Cancelled'
                            ? 'bg-red-700 text-white'
                            : 'bg-light-secondary-container text-light-on-secondary-container'
                        }`}
                      >
                        {linkedModalOrder.status}
                        {(linkedModalOrder.reprintCount ?? 0) > 0
                          ? ` · Printed ${linkedModalOrder.reprintCount}×`
                          : ''}
                      </span>
                    </div>

                    {linkedModalOrder.status === 'Cancelled' ? (
                      <div className="text-[11px] text-red-900 leading-relaxed flex flex-col gap-0.5">
                        <p className="font-semibold">
                          Cancelled by {linkedModalOrder.cancelledBy || 'Store Owner'}
                          {linkedModalOrder.cancelledAtIso
                            ? ` · ${formatOrderDateTimeParts(linkedModalOrder.cancelledAtIso, linkedModalOrder.id).combined}`
                            : ''}
                        </p>
                        {linkedModalOrder.cancelReason && (
                          <p>Reason: {linkedModalOrder.cancelReason}</p>
                        )}
                        <p className="text-[10px] text-red-700 mt-0.5">
                          Record permanently retained for Store Owner tracking &amp; audit reprint.
                        </p>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {(() => {
                          const modalLock = getOrderLockState(linkedModalOrder, settings, nowMs);
                          return modalLock.isLocked ? (
                            <div className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-md border border-[#D7C2B9] bg-[#F5EFE6] text-[#52443D] font-label text-[11px] font-semibold">
                              <Lock className="w-3.5 h-3.5 text-[#7A6961] shrink-0" />
                              <span>
                                Bill Locked · Timer Ended (Print, PDF &amp; WhatsApp Active)
                              </span>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => loadOrderIntoCartForEdit(linkedModalOrder)}
                              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-md bg-amber-900 hover:bg-amber-950 text-white font-label text-label-sm cursor-pointer"
                            >
                              <FilePenLine className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                Add / Edit Items in {linkedModalOrder.id} (
                                {modalLock.formattedCountdown})
                              </span>
                            </button>
                          );
                        })()}

                        {linkedModalOrder.editHistory && linkedModalOrder.editHistory.length > 0 && (
                          <p className="text-[10.5px] text-light-on-surface-variant">
                            Last updated by{' '}
                            <strong className="text-light-on-surface">
                              {linkedModalOrder.editHistory[0].by}
                            </strong>{' '}
                            (₹{linkedModalOrder.editHistory[0].prevTotal} → ₹
                            {linkedModalOrder.editHistory[0].nextTotal}) ·{' '}
                            {linkedModalOrder.editHistory.length} edit
                            {linkedModalOrder.editHistory.length === 1 ? '' : 's'}
                          </p>
                        )}

                        {canCancelOrders ? (
                          !cancelConfirmOpen ? (
                            <button
                              type="button"
                              onClick={() => setCancelConfirmOpen(true)}
                              className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-md border border-red-300 bg-red-50 hover:bg-red-100 text-red-800 font-label text-[11px] cursor-pointer"
                            >
                              <Ban className="w-3.5 h-3.5 shrink-0" />
                              <span>Cancel Bill (Store Owner Only)</span>
                            </button>
                          ) : (
                            <div className="rounded-md border border-red-300 bg-red-50 p-2.5 flex flex-col gap-2">
                              <input
                                type="text"
                                value={cancelReasonInput}
                                onChange={(e) => setCancelReasonInput(e.target.value)}
                                placeholder="Reason (e.g. Wrong Walk-in Bill)"
                                className="w-full px-2.5 py-1.5 rounded border border-red-200 bg-white text-xs"
                              />
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const ok = cancelOrder(
                                      linkedModalOrder.id,
                                      cancelReasonInput || 'Wrong bill cancelled by Store Owner'
                                    );
                                    if (ok) {
                                      setCancelConfirmOpen(false);
                                      setCancelReasonInput('');
                                    }
                                  }}
                                  className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded bg-red-700 hover:bg-red-800 text-white font-label text-[11px] cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Confirm Cancel (Keep Tracking)</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCancelConfirmOpen(false);
                                    setCancelReasonInput('');
                                  }}
                                  className="px-2.5 py-1.5 rounded border border-light-outline-variant bg-white text-[11px] font-label cursor-pointer"
                                >
                                  Back
                                </button>
                              </div>
                            </div>
                          )
                        ) : (
                          <div className="inline-flex items-center gap-1.5 text-[10.5px] text-light-on-surface-variant bg-light-surface-container-low rounded px-2.5 py-1.5">
                            <Lock className="w-3 h-3 shrink-0 text-light-primary" />
                            <span>Only Store Owner can cancel a bill (record protected)</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* 1-Click Send A4 PDF Bill on WhatsApp (PDF Only — No Text) */}
                <div className="rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-light-outline-variant/60 flex flex-col gap-2.5">
                  <div className="flex items-center gap-2">
                    <MessageCircle className="w-4 h-4 text-success shrink-0" />
                    <p className="font-title text-title-sm text-light-on-surface">
                      Send A4 PDF Bill on WhatsApp
                    </p>
                  </div>
                  <p className="font-body text-[11px] text-light-on-surface-variant">
                    Sends only the generated A4 Tax Invoice PDF file — never a text message.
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
                      disabled={whatsappSending}
                      onClick={() => void sendA4PdfOnWhatsApp(activeReceipt, modalWhatsappPhone)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-success text-on-success font-label text-label-sm hover:opacity-95 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5 shrink-0" />
                      <span>{whatsappSending ? 'Generating...' : 'Send A4 PDF'}</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDownloadA4InvoicePdf(activeReceipt)}
                    className="self-start inline-flex items-center gap-1 text-[11px] font-label text-light-primary hover:underline cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 shrink-0" />
                    <span>Download A4 Invoice PDF</span>
                  </button>
                  {readyA4Pdf && (
                    <div className="rounded-md bg-success/10 border border-success/30 px-2.5 py-2 flex flex-col gap-1.5">
                      <span className="font-mono text-[10px] text-light-on-surface truncate">
                        {readyA4Pdf.deliveredDirectly
                          ? `Sent: ${readyA4Pdf.filename}`
                          : readyA4Pdf.copiedToClipboard
                            ? `Copied (Ctrl+V in WhatsApp): ${readyA4Pdf.filename}`
                            : readyA4Pdf.filename}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {!readyA4Pdf.deliveredDirectly && (
                          <a
                            href={readyA4Pdf.whatsappUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-success text-on-success font-label text-[10px]"
                          >
                            <MessageCircle className="w-3 h-3" />
                            <span>Open WhatsApp</span>
                          </a>
                        )}
                        {readyA4Pdf.pngBlob && !readyA4Pdf.deliveredDirectly && (
                          <button
                            type="button"
                            onClick={() => void handleCopyA4BillAgain(readyA4Pdf.pngBlob!)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-[10px] cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            <span>Copy (Ctrl+V)</span>
                          </button>
                        )}
                        <a
                          href={readyA4Pdf.downloadUrl}
                          download={readyA4Pdf.filename}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-light-primary text-light-on-primary font-label text-[10px]"
                        >
                          <Download className="w-3 h-3" />
                          <span>Download PDF</span>
                        </a>
                      </div>
                    </div>
                  )}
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

                  {/* Installed PC Printers Listbox + Set as Default + Printer Page Settings */}
                  <div className="pt-2 border-t border-light-outline-variant/40 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-label text-label-sm text-light-on-surface-variant">
                        Installed PC Printer
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setPcPrinterModalOpen(true);
                          void scanPcPrinters(true);
                        }}
                        className="font-label text-label-sm text-light-primary hover:underline whitespace-nowrap cursor-pointer"
                      >
                        {pcBridgeConnected ? 'Manage / Refresh' : 'Setup PC Printers'}
                      </button>
                    </div>

                    {pcBridgeConnected && pcPrinters.length > 0 ? (
                      <div className="rounded-md border border-light-outline-variant/60 bg-light-surface-container-low p-2.5 flex flex-col gap-2">
                        <select
                          aria-label="Choose installed PC printer"
                          value={selectedListPrinter || defaultPcPrinter || ''}
                          onChange={(e) => setSelectedListPrinter(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
                        >
                          {pcPrinters.map((p) => (
                            <option key={p.name} value={p.name}>
                              {p.name}
                              {p.isDefault ? ' (Default)' : ''}
                            </option>
                          ))}
                        </select>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              void handleSetDefaultPcPrinter(
                                selectedListPrinter || defaultPcPrinter || ''
                              )
                            }
                            className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-md font-label text-label-sm transition-colors cursor-pointer ${
                              (selectedListPrinter || '').toLowerCase() ===
                              (defaultPcPrinter || '').toLowerCase()
                                ? 'bg-success text-on-success'
                                : 'bg-light-primary text-light-on-primary hover:bg-light-primary-container'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>
                              {(selectedListPrinter || '').toLowerCase() ===
                              (defaultPcPrinter || '').toLowerCase()
                                ? 'Default Set'
                                : 'Set as Default'}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={openingPrinterPrefs}
                            onClick={() =>
                              void handleOpenPrinterPageSettings(
                                selectedListPrinter || defaultPcPrinter
                              )
                            }
                            className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-md border border-light-outline-variant bg-light-surface-bright text-light-on-surface hover:border-light-primary font-label text-label-sm transition-colors cursor-pointer disabled:opacity-60"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{openingPrinterPrefs ? 'Opening...' : 'Page Settings'}</span>
                          </button>
                        </div>
                        <p className="font-body text-[11px] text-success">
                          Silent Background Service Active · Actual Size Jet-Black · Zero PNG Downloads
                        </p>
                      </div>
                    ) : (
                      <div className="rounded-md border border-light-outline-variant/60 bg-light-surface-container-low px-3 py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-label text-label-sm text-light-on-surface truncate">
                            {defaultPcPrinter || 'Browser Selected-Area Print Ready'}
                          </p>
                          <p className="font-body text-[11px] text-light-on-surface-variant">
                            Prints ONLY the preview area cleanly, or click Setup PC Printers for 1-time silent RP3160 auto-start.
                          </p>
                        </div>
                        <Printer className="w-4 h-4 shrink-0 text-light-primary" aria-hidden="true" />
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col gap-2 pt-2">
                    <button
                      type="button"
                      disabled={directPrintingNow}
                      onClick={() => handlePrintMode('invoice')}
                      className="w-full py-gutter-sm px-gutter-lg rounded-md bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        print
                      </span>
                      <span className="truncate">
                        {directPrintingNow
                          ? 'Sending Jet-Black Bill...'
                          : pcBridgeConnected && (selectedListPrinter || defaultPcPrinter)
                            ? `Print Bill (${selectedListPrinter || defaultPcPrinter})`
                            : `Print Tax Bill (${PRINTER_PROFILES.find((p) => p.id === printerProfile)?.label})`}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handlePrintSelectedPreviewOnly(receiptMode)}
                      className="w-full py-gutter-xs px-gutter-lg rounded-md border border-light-primary/60 bg-light-surface-container-low text-light-primary font-label text-label-sm hover:bg-light-surface-container inline-flex items-center justify-center gap-2 cursor-pointer"
                      title="Prints ONLY the crisp jet-black receipt preview directly through your Windows printer driver — no CMD and no PNG download"
                    >
                      <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Print Selected Preview Only (Printer Driver)</span>
                    </button>

                    <button
                      type="button"
                      disabled={directPrintingNow}
                      onClick={() => handlePrintMode('kot')}
                      className="w-full py-gutter-sm px-gutter-lg rounded-md border border-light-primary text-light-primary font-label text-label-md hover:bg-light-surface-container-low inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        skillet
                      </span>
                      <span className="truncate">
                        {pcBridgeConnected && kotPcPrinter
                          ? `Print KOT (${kotPcPrinter})`
                          : 'Print Kitchen KOT Slip'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleDownloadReceiptPdf(activeReceipt, receiptMode)}
                      className="w-full py-gutter-xs px-gutter-lg rounded-md border border-light-outline-variant bg-light-surface-bright text-light-on-surface font-label text-label-sm hover:border-light-primary inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
                        picture_as_pdf
                      </span>
                      <span>Save {receiptMode === 'kot' ? 'KOT' : 'Tax Bill'} PDF Copy</span>
                    </button>
                  </div>
                </div>

                <div className="rounded-lg bg-info-container/60 text-on-info-container p-gutter-md text-body-sm">
                  <p className="font-label text-label-md mb-1">Actual-Size Thermal Print Tip</p>
                  <p>
                    Use <strong>Print Selected Preview Only</strong> to print pure jet-black vector text directly through your printer driver, OR install the{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setPrintBlockedPrompt(false);
                        setPcPrinterModalOpen(true);
                        void scanPcPrinters(true);
                      }}
                      className="underline font-semibold cursor-pointer"
                    >
                      1-Time Silent PC Printer Service
                    </button>{' '}
                    to pick any PC printer from a listbox &amp; print <strong>RP3160 GOLD</strong> bills automatically with zero CMD window and zero PNG files.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PC INSTALLED PRINTERS & DEFAULT SETUP MODAL */}
      {pcPrinterModalOpen && (
        <Suspense fallback={null}>
          <PcPrinterManagerModal
            open={pcPrinterModalOpen}
            onClose={() => {
              setPcPrinterModalOpen(false);
              setPrintBlockedPrompt(false);
            }}
            bridgeConnected={pcBridgeConnected}
            previewRelayEnabled={previewRelayEnabled}
            triggeredFromBlockedPrint={printBlockedPrompt}
            scanning={pcPrintersScanning}
            printers={pcPrinters}
            defaultPrinterName={defaultPcPrinter}
            kotPrinterName={kotPcPrinter}
            printerProfile={printerProfile}
            outletName={posOutlet.name}
            onRefreshPrinters={() => scanPcPrinters(false)}
            onSilentPollPrinters={() => scanPcPrinters(true)}
            onTogglePreviewRelay={(enabled) => {
              setPreviewRelayEnabled(enabled);
              try {
                localStorage.setItem('oms_pos_preview_relay_v23', enabled ? '1' : '0');
              } catch {
                // ignore storage errors
              }
              showToast(
                enabled
                  ? 'Preview Print Relay ON — bills print via silent background bridge & auto-delete temp file'
                  : 'Preview Print Relay turned OFF'
              );
            }}
            onSetDefaultPrinter={handleSetDefaultPcPrinter}
            onSetKotPrinter={handleSetKotPcPrinter}
            onSelectPrinterProfile={handleSelectPrinterProfile}
            onNotify={showToast}
          />
        </Suspense>
      )}

      {/* PRODUCT SKU BARCODE & A4 STICKER PRINT DIRECTORY MODAL */}
      {barcodeSheetOpen && (
        <Suspense fallback={null}>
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
        </Suspense>
      )}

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
