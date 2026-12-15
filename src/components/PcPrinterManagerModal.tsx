import {
  Check,
  Download,
  Printer,
  RefreshCw,
  Send,
  SlidersHorizontal,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { PrinterProfile } from '../types/oms';
import {
  downloadWindowsPrintBridgeScript,
  getPaperWidthMmForProfile,
  openWindowsPrinterPreferences,
  PcPrinterInfo,
  printTestSlipViaPcBridge,
} from '../utils/pcPrinterBridge';

interface PcPrinterManagerModalProps {
  open: boolean;
  onClose: () => void;
  bridgeConnected: boolean;
  previewRelayEnabled?: boolean;
  triggeredFromBlockedPrint?: boolean;
  scanning: boolean;
  printers: PcPrinterInfo[];
  defaultPrinterName: string;
  kotPrinterName: string;
  printerProfile: PrinterProfile;
  outletName: string;
  onRefreshPrinters: () => Promise<void>;
  onSilentPollPrinters?: () => Promise<void>;
  onTogglePreviewRelay?: (enabled: boolean) => void;
  onSetDefaultPrinter: (printerName: string) => Promise<void>;
  onSetKotPrinter: (printerName: string) => void;
  onSelectPrinterProfile: (profile: PrinterProfile) => void;
  onNotify: (message: string) => void;
}

const PAPER_PROFILES: Array<{
  id: PrinterProfile;
  label: string;
  spec: string;
}> = [
  { id: '80mm-tvs', label: 'TVS RP3160 (80mm)', spec: '3-inch roll · 72mm actual size · Jet-black' },
  { id: '58mm-compact', label: '58mm Thermal', spec: '2-inch roll · 48mm actual size · Jet-black' },
  { id: 'a4-invoice', label: 'A4 Tax Invoice', spec: 'Standard office laser / inkjet' },
];

export function PcPrinterManagerModal({
  open,
  onClose,
  bridgeConnected,
  previewRelayEnabled = false,
  triggeredFromBlockedPrint = false,
  scanning,
  printers,
  defaultPrinterName,
  kotPrinterName,
  printerProfile,
  outletName,
  onRefreshPrinters,
  onSilentPollPrinters,
  onTogglePreviewRelay,
  onSetDefaultPrinter,
  onSetKotPrinter,
  onSelectPrinterProfile,
  onNotify,
}: PcPrinterManagerModalProps) {
  const [settingDefaultFor, setSettingDefaultFor] = useState<string | null>(null);
  const [testingPrinter, setTestingPrinter] = useState<string | null>(null);
  const [openingPrefsFor, setOpeningPrefsFor] = useState<string | null>(null);
  const [bridgeDownloaded, setBridgeDownloaded] = useState(false);
  const [listboxPrinter, setListboxPrinter] = useState<string>(defaultPrinterName || '');

  // Auto-detect background print service every 2.5s silently while setup modal is open & not yet connected
  useEffect(() => {
    if (!open || bridgeConnected) return;
    const pollFn = onSilentPollPrinters || onRefreshPrinters;
    const timer = window.setInterval(() => {
      if (!scanning) {
        void pollFn();
      }
    }, 2500);
    return () => window.clearInterval(timer);
  }, [open, bridgeConnected, scanning, onSilentPollPrinters, onRefreshPrinters]);

  useEffect(() => {
    if (!open) return;
    if (
      defaultPrinterName &&
      printers.some((p) => p.name.toLowerCase() === defaultPrinterName.toLowerCase())
    ) {
      setListboxPrinter(defaultPrinterName);
      return;
    }
    const winDefault = printers.find((p) => p.isDefault);
    if (winDefault) {
      setListboxPrinter(winDefault.name);
      return;
    }
    if (printers.length > 0) {
      setListboxPrinter(printers[0].name);
    }
  }, [open, defaultPrinterName, printers]);

  if (!open) return null;

  const physicalPrinters = printers.filter((p) => !p.isVirtual);
  const virtualPrinters = printers.filter((p) => p.isVirtual);

  const handleSetDefault = async (printerName: string) => {
    const clean = printerName.trim();
    if (!clean) return;
    setSettingDefaultFor(clean);
    try {
      await onSetDefaultPrinter(clean);
      setListboxPrinter(clean);
    } finally {
      setSettingDefaultFor(null);
    }
  };

  const handleOpenPageSettings = async (printerName: string) => {
    const clean = printerName.trim();
    if (!clean) return;
    setOpeningPrefsFor(clean);
    try {
      const result = await openWindowsPrinterPreferences(clean);
      if (result.ok) {
        onNotify(`Opened Windows Page Settings for "${clean}"`);
      } else {
        onNotify(result.error || `Could not open page settings for ${clean}`);
      }
    } finally {
      setOpeningPrefsFor(null);
    }
  };

  const handleTestPrint = async (printerName: string) => {
    setTestingPrinter(printerName);
    try {
      const result = await printTestSlipViaPcBridge({
        printerName,
        outletName,
        paperWidthMm: getPaperWidthMmForProfile(printerProfile),
      });
      if (result.ok) {
        onNotify(`Jet-black actual-size test slip printed on ${result.printerUsed || printerName}`);
      } else {
        onNotify(result.error || `Could not print test slip on ${printerName}`);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Test print failed');
    } finally {
      setTestingPrinter(null);
    }
  };

  const handleDownloadBridge = () => {
    downloadWindowsPrintBridgeScript();
    setBridgeDownloaded(true);
    onNotify(
      'Downloaded OMS-Print-Bridge.cmd (v2.0 Silent Startup) — double-click ONCE to install permanently in the background (no CMD window, no PNG downloads).'
    );
  };

  const selectedIsCurrentDefault =
    listboxPrinter.length > 0 &&
    (defaultPrinterName
      ? defaultPrinterName.toLowerCase() === listboxPrinter.toLowerCase()
      : Boolean(printers.find((p) => p.name === listboxPrinter)?.isDefault));

  const renderPrinterRow = (printer: PcPrinterInfo) => {
    const isSelectedDefault =
      defaultPrinterName
        ? defaultPrinterName.toLowerCase() === printer.name.toLowerCase()
        : printer.isDefault;
    const isSelectedKot =
      kotPrinterName.length > 0 &&
      kotPrinterName.toLowerCase() === printer.name.toLowerCase();

    return (
      <div
        key={printer.name}
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 rounded-lg border transition-colors ${
          isSelectedDefault
            ? 'border-light-primary bg-light-surface-container-low'
            : 'border-light-outline-variant/60 bg-light-surface-container-lowest'
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <Printer
              className={`w-4 h-4 shrink-0 ${
                isSelectedDefault ? 'text-light-primary' : 'text-light-on-surface-variant'
              }`}
              aria-hidden="true"
            />
            <p className="font-title text-title-sm text-light-on-surface truncate">
              {printer.name}
            </p>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-label-sm text-light-on-surface-variant font-mono tabular-nums">
            <span>{printer.portName || 'Windows Spooler'}</span>
            <span aria-hidden="true">·</span>
            <span className={printer.status === 'Offline' ? 'text-error' : 'text-success'}>
              {printer.status}
            </span>
            {printer.isDefault && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-light-primary font-semibold">Windows Default</span>
              </>
            )}
            {isSelectedKot && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-light-secondary font-semibold">Kitchen KOT Printer</span>
              </>
            )}
            {printer.isVirtual && (
              <>
                <span aria-hidden="true">·</span>
                <span>Virtual / PDF Driver</span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isSelectedDefault ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-light-primary text-light-on-primary font-label text-label-sm whitespace-nowrap">
              <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Default Printer</span>
            </span>
          ) : (
            <button
              type="button"
              disabled={settingDefaultFor === printer.name}
              onClick={() => void handleSetDefault(printer.name)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-light-primary text-light-primary hover:bg-light-primary hover:text-light-on-primary font-label text-label-sm transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
            >
              <span>
                {settingDefaultFor === printer.name ? 'Setting...' : 'Set as Default'}
              </span>
            </button>
          )}

          <button
            type="button"
            disabled={openingPrefsFor === printer.name}
            onClick={() => void handleOpenPageSettings(printer.name)}
            title="Open this printer's Windows driver Page Settings (paper size, darkness, auto-cut)"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-bright text-light-on-surface hover:border-light-primary font-label text-label-sm transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{openingPrefsFor === printer.name ? 'Opening...' : 'Page Settings'}</span>
          </button>

          <button
            type="button"
            onClick={() => onSetKotPrinter(isSelectedKot ? '' : printer.name)}
            title="Assign this printer for Kitchen KOT slips"
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border font-label text-label-sm transition-colors whitespace-nowrap cursor-pointer ${
              isSelectedKot
                ? 'border-light-secondary bg-light-secondary text-light-on-secondary'
                : 'border-light-outline-variant bg-light-surface-bright text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <UtensilsCrossed className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{isSelectedKot ? 'KOT Active' : 'Use for KOT'}</span>
          </button>

          {!printer.isVirtual && (
            <button
              type="button"
              disabled={testingPrinter === printer.name}
              onClick={() => void handleTestPrint(printer.name)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-bright text-light-on-surface hover:border-light-primary font-label text-label-sm transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{testingPrinter === printer.name ? 'Printing...' : 'Test Print'}</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-light-on-surface/55 p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-label="PC Printers and Direct Thermal Print Setup"
    >
      <div className="w-full max-w-3xl max-h-[90vh] rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-light-primary text-light-on-primary flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 className="font-headline text-title-lg truncate">
              PC Printers, Default Selector &amp; Actual-Size Thermal Setup
            </h3>
            <p className="font-body text-label-sm text-light-on-primary-container mt-0.5">
              {bridgeConnected
                ? `Silent Background Print Service Active · ${printers.length} installed PC printer${printers.length === 1 ? '' : 's'} detected · Zero PNG downloads`
                : '1-Time silent Windows Startup setup — no repeated CMD window, no PNG downloads'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={scanning}
              onClick={() => void onRefreshPrinters()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-light-on-primary/15 hover:bg-light-on-primary/25 text-light-on-primary font-label text-label-sm whitespace-nowrap disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 shrink-0 ${scanning ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{scanning ? 'Scanning...' : 'Refresh PC Printers'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full hover:bg-light-primary-container cursor-pointer"
              aria-label="Close PC printers modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-6 bg-light-surface-container-low">
          {/* Paper Format Selector */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-title text-title-sm text-light-on-surface">
                Thermal Paper Roll &amp; Actual-Size Profile
              </p>
              <span className="font-mono text-label-sm text-light-on-surface-variant">
                203-DPI 1-Bit Jet-Black Output
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {PAPER_PROFILES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectPrinterProfile(item.id)}
                  className={`text-left px-3.5 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                    printerProfile === item.id
                      ? 'border-light-primary bg-light-surface-container-lowest ring-1 ring-light-primary'
                      : 'border-light-outline-variant/60 bg-light-surface-container-lowest/70 hover:border-light-primary/50'
                  }`}
                >
                  <p className="font-label text-label-md text-light-on-surface">{item.label}</p>
                  <p className="font-body text-label-sm text-light-on-surface-variant mt-0.5">
                    {item.spec}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {/* Detected PC Printers Section */}
          {bridgeConnected ? (
            <div className="flex flex-col gap-4">
              {/* Installed PC Printers Listbox + Set as Default + Printer Page Settings */}
              {printers.length > 0 && (
                <div className="rounded-lg border border-light-primary/40 bg-light-surface-container-lowest p-4 flex flex-col gap-3">
                  <div>
                    <label
                      htmlFor="pc-printer-listbox"
                      className="block font-title text-title-sm text-light-on-surface"
                    >
                      Select Installed PC Printer (Listbox)
                    </label>
                    <p className="font-body text-label-sm text-light-on-surface-variant mt-0.5">
                      Choose any installed printer on this PC, set it as Default, or open its Windows driver Page Settings directly.
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <select
                      id="pc-printer-listbox"
                      value={listboxPrinter}
                      onChange={(e) => setListboxPrinter(e.target.value)}
                      className="flex-1 min-w-0 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
                    >
                      {physicalPrinters.length > 0 && (
                        <optgroup label={`Physical Printers (${physicalPrinters.length})`}>
                          {physicalPrinters.map((p) => (
                            <option key={p.name} value={p.name}>
                              {p.name}
                              {p.isDefault ? ' (Windows Default)' : ''} · {p.status}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {virtualPrinters.length > 0 && (
                        <optgroup label={`Virtual / PDF Printers (${virtualPrinters.length})`}>
                          {virtualPrinters.map((p) => (
                            <option key={p.name} value={p.name}>
                              {p.name}
                              {p.isDefault ? ' (Windows Default)' : ''}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>

                    <button
                      type="button"
                      disabled={!listboxPrinter || settingDefaultFor === listboxPrinter}
                      onClick={() => void handleSetDefault(listboxPrinter)}
                      className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md font-label text-label-sm whitespace-nowrap transition-colors cursor-pointer disabled:opacity-60 ${
                        selectedIsCurrentDefault
                          ? 'bg-success text-on-success'
                          : 'bg-light-primary text-light-on-primary hover:bg-light-primary-container'
                      }`}
                    >
                      <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        {settingDefaultFor === listboxPrinter
                          ? 'Setting...'
                          : selectedIsCurrentDefault
                            ? 'Default Active'
                            : 'Set as Default'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={!listboxPrinter || openingPrefsFor === listboxPrinter}
                      onClick={() => void handleOpenPageSettings(listboxPrinter)}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md border border-light-primary text-light-primary hover:bg-light-surface-container-low font-label text-label-sm whitespace-nowrap transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <SlidersHorizontal className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        {openingPrefsFor === listboxPrinter ? 'Opening...' : 'Page Settings'}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-light-outline-variant/50">
                <div>
                  <p className="font-title text-title-md text-light-on-surface">
                    All Installed Printers on This PC
                  </p>
                  <p className="font-body text-label-sm text-light-on-surface-variant">
                    Bills print directly in pure jet-black at true 80mm/72mm actual size — zero PNG files saved and no CMD window.
                  </p>
                </div>
              </div>

              {physicalPrinters.length > 0 && (
                <div className="flex flex-col gap-2.5">
                  <p className="font-label text-label-sm text-light-on-surface-variant">
                    Physical Thermal &amp; Office Printers ({physicalPrinters.length})
                  </p>
                  {physicalPrinters.map(renderPrinterRow)}
                </div>
              )}

              {virtualPrinters.length > 0 && (
                <div className="flex flex-col gap-2">
                  <p className="font-label text-label-sm text-light-on-surface-variant">
                    Virtual / System Printers ({virtualPrinters.length})
                  </p>
                  {virtualPrinters.map(renderPrinterRow)}
                </div>
              )}

              {printers.length === 0 && (
                <div className="rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-5 text-center">
                  <p className="font-title text-title-sm text-light-on-surface">
                    No printers reported by Windows yet
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                    Make sure your USB thermal printer is powered on and installed in Windows Printers &amp; Scanners, then click Refresh PC Printers.
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-5 flex flex-col gap-4">
              {typeof window !== 'undefined' && window.self !== window.top && (
                <div className="rounded-lg border-2 border-light-primary bg-light-surface-container-low p-4 flex flex-col gap-3">
                  <div>
                    <p className="font-title text-title-sm text-light-primary">
                      Why &ldquo;Bridge Not Detected&rdquo; Appears Inside AI Studio Preview
                    </p>
                    <p className="font-body text-label-sm text-light-on-surface-variant mt-1 leading-relaxed">
                      Google AI Studio&apos;s preview iframe blocks Chrome from reaching <span className="font-mono">127.0.0.1:18181</span> (and opening the internal <span className="font-mono">ais-dev</span> link directly gives 403). You have <strong>2 easy ways</strong> to print right now:
                    </p>
                    <ul className="mt-2 space-y-1 text-label-sm text-light-on-surface list-disc pl-5">
                      <li>
                        <strong>Best (Full Browser Tab · Zero Temp Files):</strong> Click <strong>Share</strong> or <strong>Publish</strong> in Google AI Studio&apos;s top-right toolbar and open your <strong>Shared / Published App URL</strong> in Chrome — your installed PC printers listbox connects automatically in 1 second!
                      </li>
                      <li>
                        <strong>Print Right Here Inside Preview (Instant Auto-Clean):</strong> Turn ON <strong>Preview-Frame Print Relay</strong> below while <span className="font-mono">OMS-Print-Bridge.cmd (v2.3)</span> runs silently in the background — it prints in pure jet-black actual size on your saved Default Printer and deletes the temp file immediately.
                      </li>
                    </ul>
                  </div>

                  {onTogglePreviewRelay && (
                    <div className="pt-2 border-t border-light-outline-variant/50 flex flex-wrap items-center justify-between gap-3">
                      <span className="font-label text-label-sm text-light-on-surface">
                        AI Studio Preview-Frame Print Relay (auto-deletes temp file after print)
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={previewRelayEnabled}
                        onClick={() => onTogglePreviewRelay(!previewRelayEnabled)}
                        className={`px-3.5 py-1.5 rounded-md font-label text-label-sm border transition-colors whitespace-nowrap cursor-pointer ${
                          previewRelayEnabled
                            ? 'bg-success text-on-success border-success'
                            : 'bg-light-surface-bright text-light-primary border-light-primary hover:bg-light-primary hover:text-light-on-primary'
                        }`}
                      >
                        {previewRelayEnabled
                          ? 'Preview Print Relay: ON'
                          : 'Enable Preview Print Relay'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {triggeredFromBlockedPrint && (
                <div className="rounded-md border border-warning/40 bg-warning/10 px-3.5 py-2.5 text-body-sm text-light-on-surface">
                  <strong>Preview frame blocked browser print dialog:</strong> Open the <strong>Shared / Published App</strong> from Google AI Studio&apos;s top-right <strong>Share / Publish</strong> button, OR enable <strong>Preview Print Relay</strong> above after running <span className="font-mono">OMS-Print-Bridge.cmd (v2.3)</span> once.
                </div>
              )}

              <div>
                <p className="font-title text-title-md text-light-on-surface">
                  1-Time Silent Windows Printer Setup (Never Run CMD Again)
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant mt-1 leading-relaxed">
                  Download and double-click <span className="font-mono">OMS-Print-Bridge.cmd</span>{' '}
                  <strong>just ONCE</strong> on your POS PC. It automatically installs a silent Windows Startup background service, closes the window immediately, lists every installed PC printer in a listbox (with <strong>Set as Default</strong> &amp; <strong>Page Settings</strong>), and prints crisp <strong>Actual Size (80mm / 72mm) jet-black</strong> bills directly to <strong>TVS RP3160 GOLD</strong> with <strong>zero PNG downloads</strong>.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-body-sm">
                <div className="p-3 rounded-md bg-light-surface-container-low border border-light-outline-variant/50">
                  <p className="font-label text-label-md text-light-primary">1. Download v2.0 Installer</p>
                  <p className="text-light-on-surface-variant mt-1 text-label-sm">
                    Save <span className="font-mono">OMS-Print-Bridge.cmd</span>. No admin password needed.
                  </p>
                </div>
                <div className="p-3 rounded-md bg-light-surface-container-low border border-light-outline-variant/50">
                  <p className="font-label text-label-md text-light-primary">2. Double-Click ONCE</p>
                  <p className="text-light-on-surface-variant mt-1 text-label-sm">
                    Installs to Windows Startup &amp; runs completely hidden in the background — no black CMD window ever again.
                  </p>
                </div>
                <div className="p-3 rounded-md bg-light-surface-container-low border border-light-outline-variant/50">
                  <p className="font-label text-label-md text-light-primary">3. Pick Printer &amp; Print</p>
                  <p className="text-light-on-surface-variant mt-1 text-label-sm">
                    Click Detect PC Printers, choose RP3160 GOLD from the listbox, click Set as Default, and print dark actual-size bills in 1 click.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleDownloadBridge}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Download 1-Time Silent Bridge (.cmd)</span>
                </button>
                <button
                  type="button"
                  disabled={scanning}
                  onClick={() => void onRefreshPrinters()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md border border-light-primary text-light-primary hover:bg-light-surface-container-low font-label text-label-md whitespace-nowrap disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-4 h-4 shrink-0 ${scanning ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{scanning ? 'Detecting...' : 'Detect PC Printers'}</span>
                </button>
              </div>

              {bridgeDownloaded && (
                <p className="font-body text-label-sm text-success">
                  OMS-Print-Bridge.cmd downloaded! Double-click it ONCE (if Windows SmartScreen shows, click More info → Run anyway). It will install silently to Windows Startup and close itself — then click &ldquo;Detect PC Printers&rdquo;.
                </p>
              )}

              <div className="pt-3 border-t border-light-outline-variant/50">
                <p className="font-body text-label-sm text-light-on-surface-variant">
                  <strong>Prefer printing without any bridge?</strong> Open the app in a normal browser tab and use{' '}
                  <strong>Print Selected Preview (Driver)</strong> inside any bill — it prints <em>only</em> the crisp pure-black receipt preview area directly through your printer&apos;s own Windows driver settings (zero PNG files saved).
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-light-surface-container-lowest border-t border-light-outline-variant/60 flex flex-wrap items-center justify-between gap-2">
          <p className="font-body text-label-sm text-light-on-surface-variant">
            {defaultPrinterName
              ? `Active Default Printer: ${defaultPrinterName}`
              : 'Active Default Printer: Windows System Default'}
          </p>
          <div className="flex items-center gap-2">
            {bridgeConnected && (
              <button
                type="button"
                onClick={handleDownloadBridge}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-light-outline-variant text-light-on-surface-variant hover:text-light-on-surface font-label text-label-sm whitespace-nowrap cursor-pointer"
                title="Update your installed silent background bridge to v2.0"
              >
                <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Update Silent Bridge (v2.0)</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-md bg-light-primary text-light-on-primary font-label text-label-sm whitespace-nowrap cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
