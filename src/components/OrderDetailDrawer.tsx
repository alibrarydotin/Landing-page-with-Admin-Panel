import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { lazyWithRetry } from '../utils/chunkLoadRecovery';
import { Lock, Timer } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import { Customer, Order, OrderStatus, PrinterProfile } from '../types/oms';
import { normalizeBellVolumePercent, playOrderLockSound } from '../utils/kitchenSounds';
import { getEffectiveNowMs, getOrderLockState } from '../utils/orderLockTimer';
import { buildMenuSkuMap, buildThermalReceiptDataFromOrder } from '../utils/orderReceiptBuilder';
import {
  fetchPcPrinters,
  getPaperWidthMmForProfile,
  getRenderPixelWidthForProfile,
  getSavedDefaultPrinter,
  getSavedKotPrinter,
  PcPrinterInfo,
  printImageViaPcBridge,
  saveDefaultPrinterLocally,
  saveKotPrinterLocally,
  setWindowsDefaultPcPrinter,
} from '../utils/pcPrinterBridge';
import { renderPdfBlobFirstPageToPngBlob } from '../utils/pdfCanvasRenderer';
import { OrderCakeSpecCard } from './cake/OrderCakeSpecCard';
import {
  buildCatalogImageLookup,
  OrderItemThumbnail,
  resolveOrderItemImage,
} from './OrderItemThumbnail';
import { resolveOrderItemCakeSpec } from '../utils/customerCakeStorage';
import { OrderDateTimeBadge } from './OrderDateTimeBadge';
const PcPrinterManagerModal = lazyWithRetry(() =>
  import('./PcPrinterManagerModal').then((m) => ({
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
  triggerThermalPrint,
} from './ThermalReceipt';

function normalizePhone10(raw?: string): string {
  const digits = (raw ?? '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function findMatchedCustomer(order: Order, customers: Customer[]): Customer | undefined {
  const orderPhone = normalizePhone10(order.customerPhone);
  if (orderPhone.length === 10) {
    const byPhone = customers.find((c) => normalizePhone10(c.phone) === orderPhone);
    if (byPhone) return byPhone;
  }
  const cleanName = order.customerName.trim().toLowerCase();
  if (cleanName && cleanName !== 'walk-in guest') {
    return customers.find((c) => c.name.trim().toLowerCase() === cleanName);
  }
  return undefined;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'OM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const STAGE_THEME: Record<
  OrderStatus,
  {
    headerGrad: string;
    tagLabel: string;
    ctaBg: string;
    stepBg: string;
    icon: string;
  }
> = {
  Queued: {
    headerGrad: 'from-[#9F1239] via-[#B41440] to-[#881337]',
    tagLabel: 'NEW ORDER · WAITING IN QUEUE',
    ctaBg: 'bg-[#9F1239] hover:bg-[#881337] text-white',
    stepBg: 'bg-[#BE123C]',
    icon: 'notifications_active',
  },
  Preparing: {
    headerGrad: 'from-[#92400E] via-[#B45309] to-[#78350F]',
    tagLabel: 'PREPARING IN KITCHEN',
    ctaBg: 'bg-[#B45309] hover:bg-[#92400E] text-white',
    stepBg: 'bg-[#D97706]',
    icon: 'skillet',
  },
  Ready: {
    headerGrad: 'from-[#065F46] via-[#047857] to-[#064E3B]',
    tagLabel: 'READY FOR HANDOFF',
    ctaBg: 'bg-[#047857] hover:bg-[#065F46] text-white',
    stepBg: 'bg-[#059669]',
    icon: 'takeout_dining',
  },
  Delivering: {
    headerGrad: 'from-[#1E40AF] via-[#1D4ED8] to-[#1E3A8A]',
    tagLabel: 'OUT FOR DELIVERY',
    ctaBg: 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white',
    stepBg: 'bg-[#2563EB]',
    icon: 'local_shipping',
  },
  Completed: {
    headerGrad: 'from-[#2B170E] via-[#21110A] to-[#160B06]',
    tagLabel: 'ORDER COMPLETED',
    ctaBg: 'bg-[#411902] hover:bg-[#5C2E14] text-white',
    stepBg: 'bg-[#166534]',
    icon: 'task_alt',
  },
  Cancelled: {
    headerGrad: 'from-[#991B1B] via-[#7F1D1D] to-[#450A0A]',
    tagLabel: 'ORDER CANCELLED · RECORD RETAINED',
    ctaBg: 'bg-[#991B1B] hover:bg-[#7F1D1D] text-white',
    stepBg: 'bg-[#B91C1C]',
    icon: 'cancel',
  },
};

function getNextStepConfig(
  order: Order
): { label: string; targetStatus: OrderStatus } | null {
  switch (order.status) {
    case 'Queued':
      return { label: 'Accept & Start Preparing →', targetStatus: 'Preparing' };
    case 'Preparing':
      return {
        label:
          order.fulfillment === 'delivery'
            ? 'Mark Ready for Dispatch →'
            : 'Mark Ready for Pickup →',
        targetStatus: 'Ready',
      };
    case 'Ready':
      return order.fulfillment === 'delivery'
        ? { label: 'Dispatch Rider (Out for Delivery) →', targetStatus: 'Delivering' }
        : { label: 'Hand Over & Mark Completed ✓', targetStatus: 'Completed' };
    case 'Delivering':
      return { label: 'Mark Delivered & Complete ✓', targetStatus: 'Completed' };
    default:
      return null;
  }
}

export function OrderDetailDrawer() {
  const { userProfile } = useAuth();
  const {
    selectedOrderId,
    setSelectedOrderId,
    orders,
    outlets,
    customers,
    lockedCakeDesigns,
    menuItems,
    decorItems,
    giftItems,
    settings,
    activeRole,
    advanceOrderStatus,
    confirmMorningPreOrder,
    cancelOrder,
    canCancelOrders,
    recordOrderReprint,
    setPosTargetOrderId,
    setPosTargetMode,
    setActiveModule,
    updateSettings,
    showToast,
  } = useOms();
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [billModalOpen, setBillModalOpen] = useState(false);
  const [billPaperProfile, setBillPaperProfile] = useState<PrinterProfile>(
    settings.printerProfile ?? '80mm-tvs'
  );
  const [billMode, setBillMode] = useState<'invoice' | 'kot'>('invoice');
  const [downloadingPdf, setDownloadingPdf] = useState<'thermal' | 'a4' | null>(null);
  const [directPrintingNow, setDirectPrintingNow] = useState(false);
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

  const order = selectedOrderId ? orders.find((o) => o.id === selectedOrderId) : undefined;
  const matchedCustomer = order ? findMatchedCustomer(order, customers) : undefined;
  const customerAvatarUrl = matchedCustomer?.avatarUrl;
  const skuById = useMemo(() => buildMenuSkuMap(menuItems), [menuItems]);
  const itemImageLookup = useMemo(
    () => buildCatalogImageLookup(menuItems, decorItems, giftItems),
    [menuItems, decorItems, giftItems]
  );
  const [nowMs, setNowMs] = useState(() => getEffectiveNowMs());
  const wasOpenBeforeRef = useRef<string | null>(null);

  useEffect(() => {
    if (!selectedOrderId) return;
    setNowMs(getEffectiveNowMs());
    const id = window.setInterval(() => setNowMs(getEffectiveNowMs()), 1000);
    return () => window.clearInterval(id);
  }, [selectedOrderId]);

  useEffect(() => {
    setAvatarFailed(false);
    setCancelDialogOpen(false);
    setCancelReason('');
    setBillModalOpen(false);
    setBillMode('invoice');
    setPcPrinterModalOpen(false);
    wasOpenBeforeRef.current = null;
  }, [selectedOrderId, customerAvatarUrl]);

  const lockState = order ? getOrderLockState(order, settings, nowMs) : null;

  useEffect(() => {
    if (!order || !lockState) return;
    if (!lockState.isLocked) {
      wasOpenBeforeRef.current = order.id;
    } else if (
      lockState.reason === 'expired' &&
      wasOpenBeforeRef.current === order.id
    ) {
      wasOpenBeforeRef.current = null;
      playOrderLockSound(normalizeBellVolumePercent(settings.newOrderBellVolume));
      showToast(`${order.id} modify timer ended — Bill is now Locked (View, Print & Track only)`);
    }
  }, [order, lockState, settings.newOrderBellVolume, showToast]);

  useEffect(() => {
    if (!selectedOrderId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (billModalOpen) {
          setBillModalOpen(false);
        } else {
          setSelectedOrderId(null);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedOrderId, billModalOpen, setSelectedOrderId]);

  if (!selectedOrderId || !order || !lockState) return null;

  const outlet = outlets.find((o) => o.id === order.outletId) ?? outlets[0];
  const theme = STAGE_THEME[order.status];
  const nextStep = getNextStepConfig(order);
  const generatedReceipt = buildThermalReceiptDataFromOrder({
    order,
    skuById,
    settings,
    cashierLabel:
      activeRole === 'Store Owner'
        ? (userProfile?.displayName?.trim() || 'Store Owner')
        : activeRole,
    isReprint: (order.reprintCount ?? 0) > 0,
  });

  const handleDirectThermalPdf = async () => {
    if (downloadingPdf) return;
    setDownloadingPdf('thermal');
    try {
      const filename = await saveThermalReceiptPdf({
        receipt: generatedReceipt,
        outlet,
        settings,
        printerProfile: billPaperProfile,
        mode: billMode,
      });
      recordOrderReprint(order.id);
      showToast(`Saved ${billMode === 'kot' ? 'KOT' : 'Bill'} PDF (${filename})`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to generate bill PDF');
    } finally {
      setDownloadingPdf(null);
    }
  };

  const handleDirectA4Pdf = async () => {
    if (downloadingPdf) return;
    setDownloadingPdf('a4');
    try {
      const artifact = await buildA4InvoicePdfArtifact({
        receipt: generatedReceipt,
        outlet,
        settings,
      });
      artifact.save();
      recordOrderReprint(order.id);
      showToast(`Saved A4 Tax Invoice PDF (${artifact.filename})`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to generate A4 PDF');
    } finally {
      setDownloadingPdf(null);
    }
  };

  const scanPcPrintersForDrawer = async (silent = false) => {
    setPcPrintersScanning(true);
    try {
      const result = await fetchPcPrinters();
      setPcBridgeConnected(result.connected);
      setPcPrinters(result.printers);
      if (result.connected) {
        const saved =
          defaultPcPrinter || settings.defaultPrinterName?.trim() || getSavedDefaultPrinter();
        if (!saved && result.windowsDefaultPrinter) {
          setDefaultPcPrinter(result.windowsDefaultPrinter);
          saveDefaultPrinterLocally(result.windowsDefaultPrinter);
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
  };

  const handleSetDefaultDrawerPrinter = async (printerName: string) => {
    const clean = printerName.trim();
    if (!clean) return;
    setDefaultPcPrinter(clean);
    saveDefaultPrinterLocally(clean);
    updateSettings({ ...settings, defaultPrinterName: clean });
    const res = await setWindowsDefaultPcPrinter(clean);
    if (res.ok && res.printers) {
      setPcPrinters(res.printers);
      showToast(`Default printer set to "${clean}"`);
    } else {
      showToast(`POS default printer saved as "${clean}"`);
    }
  };

  const handleDirectPrint = async () => {
    if (directPrintingNow) return;
    const targetPrinterName =
      billMode === 'kot' && kotPcPrinter
        ? kotPcPrinter
        : defaultPcPrinter || settings.defaultPrinterName || '';
    const paperWidthMm = getPaperWidthMmForProfile(billPaperProfile);
    const inIframe = typeof window !== 'undefined' && window.self !== window.top;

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
            saveDefaultPrinterLocally(probe.windowsDefaultPrinter);
          }
        }
      }

      if (bridgeReady) {
        let pngBlob: Blob;
        if (billPaperProfile === '80mm-tvs' || billPaperProfile === '58mm-compact') {
          pngBlob = await renderThermalReceiptToJetBlackPngBlob({
            receipt: generatedReceipt,
            outlet,
            settings,
            printerProfile: billPaperProfile,
            mode: billMode,
          });
        } else {
          const artifact = await buildThermalReceiptPdfArtifact({
            receipt: generatedReceipt,
            outlet,
            settings,
            printerProfile: billPaperProfile,
            mode: billMode,
          });
          pngBlob = await renderPdfBlobFirstPageToPngBlob(
            artifact.blob,
            getRenderPixelWidthForProfile(billPaperProfile)
          );
        }

        const bridgeResult = await printImageViaPcBridge({
          printerName: targetPrinterName || undefined,
          paperWidthMm,
          imageBlob: pngBlob,
          jobTitle: `OneMoreScoop-${billMode === 'kot' ? 'KOT' : 'Bill'}-${generatedReceipt.billNo}`,
        });

        if (bridgeResult.ok) {
          recordOrderReprint(order.id);
          showToast(
            `Printed ${billMode === 'kot' ? 'KOT Slip' : 'Tax Bill'} on ${
              bridgeResult.printerUsed || targetPrinterName || 'Default PC Printer'
            }`
          );
          return;
        }
        setPcBridgeConnected(false);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to send thermal print');
    } finally {
      setDirectPrintingNow(false);
    }

    if (!inIframe) {
      recordOrderReprint(order.id);
      triggerThermalPrint();
      return;
    }

    triggerThermalPrint(() => {
      void scanPcPrintersForDrawer(true);
      setPcPrinterModalOpen(true);
      showToast(
        'Preview iframe blocked browser print dialog — connect 1-Time Silent PC Bridge or open in full browser tab'
      );
    });
  };

  const workflowSteps: Array<{ status: OrderStatus; shortLabel: string }> =
    order.fulfillment === 'delivery'
      ? [
          { status: 'Queued', shortLabel: 'New' },
          { status: 'Preparing', shortLabel: 'Prep' },
          { status: 'Ready', shortLabel: 'Ready' },
          { status: 'Delivering', shortLabel: 'Rider' },
          { status: 'Completed', shortLabel: 'Done' },
        ]
      : [
          { status: 'Queued', shortLabel: 'New' },
          { status: 'Preparing', shortLabel: 'Prep' },
          { status: 'Ready', shortLabel: 'Ready' },
          { status: 'Completed', shortLabel: 'Done' },
        ];

  const currentStepIdx = Math.max(
    0,
    workflowSteps.findIndex((s) => s.status === order.status)
  );

  const itemsSubtotal = order.items.reduce((sum, it) => sum + it.qty * it.unitPrice, 0);
  const totalItemCount = order.items.reduce((sum, it) => sum + it.qty, 0);
  const loyaltyDiscount = order.loyaltyDiscount ?? 0;
  const taxAndFees = Math.max(0, order.total - itemsSubtotal + loyaltyDiscount);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#140A05]/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-drawer-title"
    >
      <div className="fixed inset-0" onClick={() => setSelectedOrderId(null)} />
      <aside className="relative w-full max-w-[460px] bg-[#FFFDF9] border-l border-[#D7C2B9]/80 h-full shadow-2xl flex flex-col justify-between z-10 overflow-hidden">
        {/* STAGE COLOR-CODED HEADER BANNER */}
        <div
          className={`relative overflow-hidden bg-gradient-to-br ${theme.headerGrad} text-white px-6 pt-5 pb-5 shrink-0`}
        >
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-white/45 to-transparent"
          />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.12em] text-white/90">
                <span className="material-symbols-outlined text-sm" aria-hidden="true">
                  {theme.icon}
                </span>
                <span>{theme.tagLabel}</span>
              </div>
              <h2
                id="order-drawer-title"
                className="font-mono text-2xl font-bold text-white tabular-nums mt-1 tracking-tight"
              >
                {order.id}
              </h2>
              <div className="mt-1.5 text-xs text-white/85 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <span className="font-medium">{order.channel}</span>
                <span aria-hidden="true" className="opacity-50">
                  ·
                </span>
                <span>
                  {order.fulfillment === 'delivery' ? 'Dry-Ice Delivery' : 'Renukoot Flagship Pickup'}
                </span>
              </div>
              <div className="mt-1 text-xs bg-white/12 rounded-md px-2.5 py-1 inline-flex items-center gap-1.5">
                <span className="material-symbols-outlined text-xs text-white/85" aria-hidden="true">
                  schedule
                </span>
                <span className="[&_span]:!text-white/95">
                  <OrderDateTimeBadge value={order.createdAt} recordId={order.id} />
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSelectedOrderId(null)}
              className="w-9 h-9 rounded-full border border-white/25 bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              aria-label="Close order details"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                close
              </span>
            </button>
          </div>

          {/* Interactive 4/5-Stage Kitchen Progress Rail */}
          {order.status !== 'Cancelled' ? (
            <div className="mt-4 pt-3.5 border-t border-white/15">
              <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${workflowSteps.length}, minmax(0, 1fr))` }}>
                {workflowSteps.map((step, idx) => {
                  const isDone = idx <= currentStepIdx;
                  const isCurrent = idx === currentStepIdx;
                  return (
                    <button
                      key={step.status}
                      type="button"
                      onClick={() => advanceOrderStatus(order.id, step.status)}
                      title={`Set status to ${step.status}`}
                      className="flex flex-col items-start gap-1 text-left group cursor-pointer"
                    >
                      <div
                        className={`w-full h-1.5 rounded-full transition-all ${
                          isDone ? 'bg-white' : 'bg-white/25 group-hover:bg-white/45'
                        }`}
                      />
                      <span
                        className={`text-[10.5px] font-label truncate ${
                          isCurrent
                            ? 'text-white font-bold'
                            : isDone
                              ? 'text-white/85 font-medium'
                              : 'text-white/55'
                        }`}
                      >
                        {idx + 1}. {step.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="mt-4 pt-3 border-t border-white/15 text-xs text-white/90 flex flex-wrap items-center gap-2">
              <span className="font-semibold">
                Cancelled by {order.cancelledBy || 'Store Owner'}
              </span>
              {order.cancelReason && (
                <span className="text-white/80">· Reason: {order.cancelReason}</span>
              )}
            </div>
          )}
        </div>

        {/* SCROLLABLE BODY */}
        <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-5 bg-[#FAF6F0]/55">
          {order.isMorningPreOrder && order.status !== 'Cancelled' && (
            !order.preOrderConfirmedAtIso ? (
              <section className="rounded-2xl bg-amber-50 border border-amber-300 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-xs">
                <div className="space-y-0.5 min-w-0">
                  <p className="text-xs font-bold text-amber-950">
                    🌅 Morning Pre-Order • Call to Confirm
                  </p>
                  <p className="text-[11.5px] text-amber-900/90 leading-relaxed">
                    Placed after hours with online payment. Call the customer to confirm their delivery/pickup slot
                    {order.preOrderOpenAtIso
                      ? ` (outlet opens at ${new Date(order.preOrderOpenAtIso).toLocaleTimeString('en-IN', {
                          hour: 'numeric',
                          minute: '2-digit',
                          hour12: true,
                        })})`
                      : ''}
                    . Marking confirmed locks the edit window and moves the order into preparation.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    confirmMorningPreOrder(
                      order.id,
                      userProfile?.displayName || activeRole || 'POS Cashier'
                    );
                  }}
                  className="px-3.5 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer shadow-xs transition-colors"
                >
                  Mark Confirmed (Called Customer)
                </button>
              </section>
            ) : (
              <section className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900">
                <span className="font-bold">
                  ✓ Morning Pre-Order Confirmed
                </span>
                <span className="text-[11px] text-emerald-800">
                  By {order.preOrderConfirmedBy || 'POS Cashier'} ·{' '}
                  {new Date(order.preOrderConfirmedAtIso).toLocaleTimeString('en-IN', {
                    hour: 'numeric',
                    minute: '2-digit',
                    hour12: true,
                  })}
                </span>
              </section>
            )
          )}

          {/* CUSTOMER IDENTITY CARD WITH PROFILE PHOTO */}
          <section className="rounded-2xl bg-[#FFFDF9] border border-[#D7C2B9]/85 p-4 flex flex-col gap-3 shadow-xs">
            <div className="flex items-start gap-3.5">
              {customerAvatarUrl && !avatarFailed ? (
                <img
                  src={customerAvatarUrl}
                  alt={order.customerName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="w-14 h-14 rounded-full object-cover ring-2 ring-[#C98A1A]/40 border-2 border-white shrink-0 bg-[#F9F1E6] shadow-xs"
                />
              ) : (
                <div className="w-14 h-14 rounded-full bg-gradient-to-br from-[#F9EFE3] to-[#EADACA] border border-[#D7C2B9] text-[#411902] font-display font-bold text-base flex items-center justify-center shrink-0">
                  {getInitials(order.customerName)}
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#85746C]">
                    Customer Profile
                  </span>
                  {matchedCustomer && (
                    <span className="text-[11px] font-semibold text-[#A5374F]">
                      {matchedCustomer.tier} Tier
                    </span>
                  )}
                </div>
                <p className="font-display text-lg font-bold text-[#1D1B17] leading-snug truncate mt-0.5">
                  {order.customerName}
                </p>
                {order.customerPhone && (
                  <a
                    href={`tel:${order.customerPhone.replace(/\s+/g, '')}`}
                    className="inline-flex items-center gap-1 font-mono text-xs font-medium text-[#411902] hover:underline tabular-nums mt-0.5"
                  >
                    <span className="material-symbols-outlined text-sm text-[#85746C]" aria-hidden="true">
                      call
                    </span>
                    <span>{order.customerPhone}</span>
                  </a>
                )}
              </div>
            </div>

            {matchedCustomer && (
              <div className="grid grid-cols-3 divide-x divide-[#D7C2B9]/50 border-t border-[#D7C2B9]/45 pt-3 text-center">
                <div className="pr-2">
                  <p className="font-mono text-sm font-bold text-[#411902] tabular-nums">
                    {matchedCustomer.points}
                  </p>
                  <p className="text-[10.5px] text-[#7A6961]">Scoop Pts</p>
                </div>
                <div className="px-2">
                  <p className="font-mono text-sm font-bold text-[#411902] tabular-nums">
                    {matchedCustomer.visits}
                  </p>
                  <p className="text-[10.5px] text-[#7A6961]">Visits</p>
                </div>
                <div className="pl-2">
                  <p className="font-mono text-sm font-bold text-[#411902] tabular-nums">
                    ₹{matchedCustomer.lifetimeSpend.toLocaleString('en-IN')}
                  </p>
                  <p className="text-[10.5px] text-[#7A6961]">Total Spend</p>
                </div>
              </div>
            )}

            <div className="border-t border-[#D7C2B9]/45 pt-2.5 flex flex-col gap-1 text-xs text-[#52443D]">
              <div className="flex items-start gap-1.5">
                <span className="material-symbols-outlined text-sm text-[#85746C] shrink-0 mt-0.5" aria-hidden="true">
                  storefront
                </span>
                <span>{outlet ? `${outlet.code}: ${outlet.name}` : 'Renukoot Flagship'}</span>
              </div>
              {order.address && (
                <div className="flex items-start gap-1.5 text-[#411902] font-medium">
                  <span className="material-symbols-outlined text-sm text-[#A5374F] shrink-0 mt-0.5" aria-hidden="true">
                    location_on
                  </span>
                  <span>{order.address}</span>
                </div>
              )}
            </div>
          </section>

          {/* KITCHEN ORDER ITEMS CHECKLIST */}
          <section className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs">
              <h3 className="font-label font-bold text-[#411902] uppercase tracking-[0.08em]">
                Kitchen Items ({totalItemCount})
              </h3>
              {order.promoCode && (
                <span className="font-mono text-[11px] font-semibold text-[#1E6B43]">
                  Promo: {order.promoCode}
                </span>
              )}
            </div>

            <div className="rounded-2xl bg-[#FFFDF9] border border-[#D7C2B9]/85 divide-y divide-[#D7C2B9]/45 overflow-hidden">
              {order.items.map((item, idx) => {
                const cakeSpec = resolveOrderItemCakeSpec(item, lockedCakeDesigns);
                const itemImg = resolveOrderItemImage(item, itemImageLookup, cakeSpec);
                return (
                  <div key={idx} className="px-4 py-3 flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <OrderItemThumbnail
                          src={itemImg}
                          alt={item.name}
                          size="md"
                          isCake={Boolean(cakeSpec)}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-md bg-[#FAF4EC] border border-[#D7C2B9]/80 font-mono text-[11px] font-bold text-[#411902] tabular-nums shrink-0">
                              {item.qty}×
                            </span>
                            <p className="text-sm font-semibold text-[#1D1B17] leading-snug truncate">
                              {item.name}
                            </p>
                          </div>
                          <p className="font-mono text-[11px] text-[#85746C] tabular-nums mt-0.5">
                            ₹{item.unitPrice.toLocaleString('en-IN')} each
                          </p>
                          {!cakeSpec && item.notes && (
                            <p className="text-xs text-[#92400E] bg-[#FEF3C7]/70 rounded-md px-2 py-1 mt-1.5 font-medium">
                              Note: {item.notes}
                            </p>
                          )}
                        </div>
                      </div>
                      <span className="font-mono text-sm font-bold text-[#1D1B17] tabular-nums shrink-0 pt-0.5">
                        ₹{(item.qty * item.unitPrice).toLocaleString('en-IN')}
                      </span>
                    </div>
                    {cakeSpec && (
                      <OrderCakeSpecCard
                        spec={cakeSpec}
                        order={order}
                        outlet={outlet}
                        settings={settings}
                        itemQty={item.qty}
                        itemUnitPrice={item.unitPrice}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* PAYMENT & FINANCIAL SUMMARY LEDGER */}
          <section className="rounded-2xl bg-[#FFFDF9] border border-[#D7C2B9]/85 p-4 flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs text-[#52443D]">
              <span>Items Subtotal</span>
              <span className="font-mono font-semibold text-[#1D1B17] tabular-nums">
                ₹{itemsSubtotal.toLocaleString('en-IN')}
              </span>
            </div>

            {taxAndFees > 0 && (
              <div className="flex items-center justify-between text-xs text-[#52443D]">
                <span>GST &amp; Packaging</span>
                <span className="font-mono font-semibold text-[#1D1B17] tabular-nums">
                  +₹{taxAndFees.toLocaleString('en-IN')}
                </span>
              </div>
            )}

            {loyaltyDiscount > 0 && (
              <div className="flex items-center justify-between text-xs font-semibold text-[#1E6B43]">
                <span>Scoop Points Redeemed ({order.pointsRedeemed ?? 0} pts)</span>
                <span className="font-mono tabular-nums">
                  −₹{loyaltyDiscount.toLocaleString('en-IN')}
                </span>
              </div>
            )}

            <div className="pt-3 mt-1 border-t border-[#D7C2B9]/55 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-medium text-[#7A6961]">Payment Method</p>
                <p className="text-sm font-bold text-[#1D1B17] inline-flex items-center gap-1.5 mt-0.5">
                  <span className="material-symbols-outlined text-base text-[#411902]" aria-hidden="true">
                    {order.paymentMethod === 'Cash' ? 'payments' : 'account_balance_wallet'}
                  </span>
                  <span>{order.paymentMethod}</span>
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] font-medium text-[#7A6961]">Grand Total</p>
                <p className="font-display text-2xl font-bold text-[#411902] tabular-nums leading-none mt-0.5">
                  ₹{order.total.toLocaleString('en-IN')}
                </p>
              </div>
            </div>
          </section>
          {/* BILL AUDIT, EDIT HISTORY & OWNER CANCELLATION CONTROL */}
          <section className="rounded-2xl bg-[#FFFDF9] border border-[#D7C2B9]/85 p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-bold text-[#411902]">
                    {order.status === 'Cancelled'
                      ? 'Cancelled Bill Audit Record'
                      : 'POS Bill & #OMS Controls'}
                  </p>
                  {order.status !== 'Cancelled' && (
                    lockState.isLocked ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F5EFE6] border border-[#D7C2B9] text-[10.5px] font-semibold text-[#52443D]">
                        <Lock className="w-3 h-3 text-[#7A6961] shrink-0" />
                        <span>Bill Locked</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFF8EB] border border-[#C98A1A]/40 text-[10.5px] font-mono font-bold text-[#92400E] tabular-nums">
                        <Timer className="w-3 h-3 text-[#B45309] shrink-0" />
                        <span>{lockState.formattedCountdown} left</span>
                      </span>
                    )
                  )}
                </div>
                <p className="text-[11px] text-[#7A6961] mt-0.5">
                  {order.status === 'Cancelled'
                    ? 'Retained permanently for tracking & audit PDF reprints.'
                    : lockState.isLocked
                      ? 'Modify timer ended — Bill view, Print, PDF & Live Tracking remain available.'
                      : 'Generate thermal/A4 bill or POS Admin can add items before timer ends.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setBillModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    receipt_long
                  </span>
                  <span>{order.status === 'Cancelled' ? 'Audit Bill / PDF' : 'Generate Bill'}</span>
                </button>
                {order.status !== 'Cancelled' && (
                  lockState.isLocked ? (
                    <span
                      title="Bill modify timer ended — order is locked against edits"
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-full border border-[#D7C2B9] bg-[#F5EFE6] text-[#7A6961] text-[11px] font-semibold whitespace-nowrap"
                    >
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>Locked</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setPosTargetMode('edit');
                        setPosTargetOrderId(order.id);
                        setSelectedOrderId(null);
                        setActiveModule('pos');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-full border border-[#D7C2B9] bg-white hover:bg-[#FAF4EC] text-[#411902] text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <span className="material-symbols-outlined text-sm" aria-hidden="true">
                        edit_note
                      </span>
                      <span>Add Items</span>
                    </button>
                  )
                )}
              </div>
            </div>

            {order.status === 'Cancelled' && (
              <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-3 text-xs text-[#991B1B] flex flex-col gap-1">
                <p className="font-bold">Cancelled Bill · Audit Retained</p>
                <p>
                  By: <strong>{order.cancelledBy || 'Store Owner'}</strong>
                  {order.cancelledAtIso && (
                    <span className="ml-1.5 inline-flex items-center">
                      · <OrderDateTimeBadge value={order.cancelledAtIso} recordId={`${order.id}-cancel`} />
                    </span>
                  )}
                </p>
                {order.cancelReason && <p>Reason: {order.cancelReason}</p>}
              </div>
            )}

            {order.editHistory && order.editHistory.length > 0 && (
              <div className="rounded-xl bg-[#FAF4EC] border border-[#D7C2B9]/70 p-3 flex flex-col gap-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#52443D]">
                  Same-Bill Edit History ({order.editHistory.length})
                </p>
                <div className="flex flex-col gap-1 max-h-28 overflow-y-auto">
                  {order.editHistory.map((ev, i) => (
                    <div key={i} className="text-[11px] text-[#52443D] flex flex-wrap items-center justify-between gap-1">
                      <span className="truncate">{ev.by}: {ev.summary}</span>
                      <span className="font-mono font-semibold text-[#411902] shrink-0">
                        ₹{ev.prevTotal} → ₹{ev.nextTotal}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {order.status !== 'Cancelled' && (
              <div className="pt-2 border-t border-[#D7C2B9]/50">
                {canCancelOrders ? (
                  !cancelDialogOpen ? (
                    <button
                      type="button"
                      onClick={() => setCancelDialogOpen(true)}
                      className="w-full py-2 px-3 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#991B1B] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <span className="material-symbols-outlined text-sm" aria-hidden="true">
                        cancel
                      </span>
                      <span>Cancel Wrong Bill (Store Owner Only)</span>
                    </button>
                  ) : (
                    <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-3 flex flex-col gap-2">
                      <p className="text-xs font-bold text-[#991B1B]">
                        Confirm Store Owner Cancellation ({order.id})
                      </p>
                      <input
                        type="text"
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                        placeholder="Reason (e.g. Wrong walk-in bill entry)..."
                        className="w-full px-3 py-1.5 rounded-lg border border-[#FCA5A5] bg-white text-xs text-[#1D1B17] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/30"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const ok = cancelOrder(order.id, cancelReason);
                            if (ok) {
                              setCancelDialogOpen(false);
                              setCancelReason('');
                            }
                          }}
                          className="flex-1 py-1.5 px-3 rounded-lg bg-[#991B1B] hover:bg-[#7F1D1D] text-white text-xs font-semibold cursor-pointer"
                        >
                          Confirm Cancel &amp; Keep Record
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCancelDialogOpen(false);
                            setCancelReason('');
                          }}
                          className="py-1.5 px-3 rounded-lg border border-[#D7C2B9] bg-white text-xs font-semibold text-[#52443D] cursor-pointer"
                        >
                          Back
                        </button>
                      </div>
                    </div>
                  )
                ) : (
                  <p className="text-[11px] text-[#7A6961] flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-sm text-[#991B1B]" aria-hidden="true">
                      lock
                    </span>
                    <span>Only the Store Owner can cancel a bill (full audit trail stays saved).</span>
                  </p>
                )}
              </div>
            )}
          </section>
        </div>

        {/* STAGE-MATCHED ACTION FOOTER WITH DIRECT GENERATE BILL BUTTON */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-[#D7C2B9]/75 bg-[#FFFDF9] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSelectedOrderId(null)}
            className="px-3.5 py-2.5 rounded-full border border-[#D7C2B9] hover:bg-[#F6EFE6] font-label text-xs font-semibold text-[#52443D] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => setBillModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full border border-[#411902]/35 bg-[#FAF4EC] hover:bg-[#411902] text-[#411902] hover:text-white font-label text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              receipt_long
            </span>
            <span>{order.status === 'Cancelled' ? 'Audit Bill' : 'Generate Bill'}</span>
          </button>
          {order.status === 'Cancelled' ? (
            <span className="flex-1 text-center text-xs font-semibold text-[#991B1B] inline-flex items-center justify-center gap-1 whitespace-nowrap">
              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                cancel
              </span>
              <span>Cancelled · Saved</span>
            </span>
          ) : nextStep ? (
            <button
              type="button"
              onClick={() => advanceOrderStatus(order.id, nextStep.targetStatus)}
              className={`flex-1 min-w-[150px] px-4 py-2.5 rounded-full font-label text-xs font-semibold shadow-sm transition-all cursor-pointer whitespace-nowrap truncate ${theme.ctaBg}`}
            >
              {nextStep.label}
            </button>
          ) : (
            <span className="flex-1 text-center text-xs font-semibold text-[#1E6B43] inline-flex items-center justify-center gap-1.5">
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                verified
              </span>
              <span>Order Fulfilled</span>
            </span>
          )}
        </div>
      </aside>

      {/* DIRECT BILL GENERATOR & PDF MODAL OVER ORDER DRAWER */}
      {billModalOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Generated Bill for ${order.id}`}
        >
          <div className="bg-[#FFFDF9] rounded-2xl border border-[#D7C2B9] shadow-2xl w-full max-w-5xl max-h-[95vh] overflow-hidden flex flex-col">
            <div className="px-5 py-3.5 border-b border-[#D7C2B9]/60 bg-[#FAF4EC] flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-lg font-bold text-[#1D1B17]">
                    {order.status === 'Cancelled' ? 'Cancelled Bill Audit' : 'Generated Bill'} ·{' '}
                    <span className="font-mono text-[#411902]">{order.id}</span>
                  </h3>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white border border-[#D7C2B9] text-[#52443D]">
                    {order.channel} · Zero Duplicate
                  </span>
                </div>
                <p className="text-xs text-[#6B5A52]">
                  Print thermal copy, download A4 Tax Invoice PDF, or edit items on this same #OMS bill.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBillModalOpen(false)}
                className="w-8 h-8 rounded-full border border-[#D7C2B9] bg-white hover:bg-[#F6EFE6] flex items-center justify-center text-[#52443D] cursor-pointer"
                aria-label="Close generated bill preview"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left: Live Thermal / A4 Receipt Preview */}
              <div className="lg:col-span-7 flex flex-col items-center gap-3">
                <div className="w-full flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-xl bg-[#F5EFE6] p-1 border border-[#D7C2B9]/60">
                    {(['invoice', 'kot'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setBillMode(m)}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                          billMode === m
                            ? 'bg-[#411902] text-white'
                            : 'text-[#52443D] hover:text-[#1D1B17]'
                        }`}
                      >
                        {m === 'invoice' ? 'Tax Invoice' : 'Kitchen KOT'}
                      </button>
                    ))}
                  </div>
                  <div className="inline-flex rounded-xl bg-[#F5EFE6] p-1 border border-[#D7C2B9]/60">
                    {(
                      [
                        { id: '80mm-tvs', label: '80mm' },
                        { id: '58mm-compact', label: '58mm' },
                        { id: 'a4-invoice', label: 'A4' },
                      ] as const
                    ).map((prof) => (
                      <button
                        key={prof.id}
                        type="button"
                        onClick={() => setBillPaperProfile(prof.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                          billPaperProfile === prof.id
                            ? 'bg-white text-[#411902] shadow-xs'
                            : 'text-[#52443D] hover:text-[#1D1B17]'
                        }`}
                      >
                        {prof.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="w-full rounded-xl bg-[#EFE9DF] border border-[#D7C2B9]/80 px-4 py-5 flex justify-center items-start overflow-auto max-h-[76vh] min-h-[440px]">
                  <div className="shadow-[0_14px_34px_-14px_rgba(29,27,23,0.3)] rounded-sm">
                    <ThermalReceipt
                      receipt={generatedReceipt}
                      outlet={outlet}
                      settings={settings}
                      printerProfile={billPaperProfile}
                      mode={billMode}
                    />
                  </div>
                </div>
              </div>

              {/* Right: Instant Print, PDF & POS Actions */}
              <div className="lg:col-span-5 flex flex-col gap-3">
                <div className="rounded-xl bg-[#FAF4EC] border border-[#D7C2B9]/80 p-3.5 text-xs text-[#52443D] flex flex-col gap-1">
                  <div className="flex justify-between font-bold text-[#1D1B17]">
                    <span>{order.customerName}</span>
                    <span className="font-mono text-[#411902]">
                      ₹{order.total.toLocaleString('en-IN')}
                    </span>
                  </div>
                  {order.customerPhone && (
                    <span className="font-mono text-[11px]">{order.customerPhone}</span>
                  )}
                  <span className="text-[11px] text-[#7A6961]">
                    {order.items.reduce((s, i) => s + i.qty, 0)} item(s) · {order.paymentMethod}
                    {(order.reprintCount ?? 0) > 0 ? ` · Reprints: ${order.reprintCount}` : ''}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={directPrintingNow}
                  onClick={() => void handleDirectPrint()}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#411902] hover:bg-[#5C2E14] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    print
                  </span>
                  <span>
                    {directPrintingNow
                      ? 'Sending to Printer...'
                      : `Print ${billMode === 'kot' ? 'KOT Slip' : 'Bill'} (${
                          billPaperProfile === 'a4-invoice'
                            ? 'A4'
                            : billPaperProfile === '58mm-compact'
                              ? '58mm'
                              : '80mm'
                        })`}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={downloadingPdf !== null}
                  onClick={handleDirectA4Pdf}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#1E6B43] hover:bg-[#175434] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    picture_as_pdf
                  </span>
                  <span>
                    {downloadingPdf === 'a4'
                      ? 'Building A4 Invoice PDF...'
                      : 'Download A4 Tax Invoice PDF'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={downloadingPdf !== null}
                  onClick={handleDirectThermalPdf}
                  className="w-full py-2.5 px-4 rounded-xl border border-[#D7C2B9] bg-white hover:bg-[#FAF4EC] disabled:opacity-60 text-[#411902] text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    download
                  </span>
                  <span>
                    {downloadingPdf === 'thermal'
                      ? 'Building Thermal PDF...'
                      : 'Download Thermal PDF Copy'}
                  </span>
                </button>

                <div className="pt-2 border-t border-[#D7C2B9]/60 flex flex-col gap-2">
                  {order.status !== 'Cancelled' && (
                    lockState.isLocked ? (
                      <div className="w-full py-2.5 px-3.5 rounded-xl border border-[#D7C2B9] bg-[#F5EFE6] text-[#52443D] text-xs font-semibold flex items-center justify-center gap-2">
                        <Lock className="w-4 h-4 text-[#7A6961] shrink-0" />
                        <span>Bill Locked · Timer Ended (View, Print &amp; PDF Active)</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setBillModalOpen(false);
                          setPosTargetMode('edit');
                          setPosTargetOrderId(order.id);
                          setSelectedOrderId(null);
                          setActiveModule('pos');
                        }}
                        className="w-full py-2 px-4 rounded-xl border border-[#C98A1A]/50 bg-[#FFF8EB] hover:bg-[#FCEFD7] text-[#411902] text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-base" aria-hidden="true">
                          edit_note
                        </span>
                        <span>
                          Add / Edit Items on Same {order.id} ({lockState.formattedCountdown})
                        </span>
                      </button>
                    )
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setBillModalOpen(false);
                      setPosTargetMode('bill');
                      setPosTargetOrderId(order.id);
                      setSelectedOrderId(null);
                      setActiveModule('pos');
                    }}
                    className="w-full py-2 px-4 rounded-xl border border-[#D7C2B9] bg-white hover:bg-[#FAF4EC] text-[#52443D] text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      point_of_sale
                    </span>
                    <span>Open Full Bill in POS (WhatsApp / PC Printer)</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <ThermalPrintPortal
            receipt={generatedReceipt}
            outlet={outlet}
            settings={settings}
            printerProfile={billPaperProfile}
            mode={billMode}
          />
        </div>
      )}

      {pcPrinterModalOpen && (
        <Suspense fallback={null}>
          <PcPrinterManagerModal
            open={pcPrinterModalOpen}
            onClose={() => setPcPrinterModalOpen(false)}
            bridgeConnected={pcBridgeConnected}
            triggeredFromBlockedPrint
            scanning={pcPrintersScanning}
            printers={pcPrinters}
            defaultPrinterName={defaultPcPrinter}
            kotPrinterName={kotPcPrinter}
            printerProfile={billPaperProfile}
            outletName={outlet.name}
            onRefreshPrinters={() => scanPcPrintersForDrawer(false)}
            onSilentPollPrinters={() => scanPcPrintersForDrawer(true)}
            onSetDefaultPrinter={handleSetDefaultDrawerPrinter}
            onSetKotPrinter={(name) => {
              setKotPcPrinter(name);
              saveKotPrinterLocally(name);
              updateSettings({ ...settings, kotPrinterName: name });
            }}
            onSelectPrinterProfile={(prof) => {
              setBillPaperProfile(prof);
              updateSettings({ ...settings, printerProfile: prof });
            }}
            onNotify={showToast}
          />
        </Suspense>
      )}
    </div>
  );
}
