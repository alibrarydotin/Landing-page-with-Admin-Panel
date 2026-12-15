import { PrinterProfile } from '../types/oms';

export const PC_BRIDGE_PORT = 18181;
const PC_BRIDGE_URLS = [
  `http://127.0.0.1:${PC_BRIDGE_PORT}`,
  `http://localhost:${PC_BRIDGE_PORT}`,
];

const LOCAL_DEFAULT_PRINTER_KEY = 'oms_pos_default_printer_v1';
const LOCAL_KOT_PRINTER_KEY = 'oms_pos_kot_printer_v1';

export interface PcPrinterInfo {
  name: string;
  isDefault: boolean;
  portName: string;
  driverName: string;
  status: string;
  isVirtual: boolean;
}

export interface PcBridgeScanResult {
  connected: boolean;
  bridgeUrl: string | null;
  printers: PcPrinterInfo[];
  windowsDefaultPrinter: string | null;
  error?: string;
}

export function getSavedDefaultPrinter(): string {
  try {
    return (localStorage.getItem(LOCAL_DEFAULT_PRINTER_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function saveDefaultPrinterLocally(printerName: string): void {
  try {
    const clean = printerName.trim();
    if (clean) {
      localStorage.setItem(LOCAL_DEFAULT_PRINTER_KEY, clean);
    } else {
      localStorage.removeItem(LOCAL_DEFAULT_PRINTER_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function getSavedKotPrinter(): string {
  try {
    return (localStorage.getItem(LOCAL_KOT_PRINTER_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function saveKotPrinterLocally(printerName: string): void {
  try {
    const clean = printerName.trim();
    if (clean) {
      localStorage.setItem(LOCAL_KOT_PRINTER_KEY, clean);
    } else {
      localStorage.removeItem(LOCAL_KOT_PRINTER_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Returns the exact thermal printhead width in mm for 100% Actual Size printing:
 * - 80mm roll (TVS RP3160 GOLD): 80mm paper roll with 72mm (576-dot @ 203 DPI) printhead
 * - 58mm roll: 58mm paper roll with 48mm (384-dot @ 203 DPI) printhead
 */
export function getPaperWidthMmForProfile(profile: PrinterProfile): number {
  if (profile === '58mm-compact') return 48;
  if (profile === 'a4-invoice') return 210;
  return 72;
}

export function getRenderPixelWidthForProfile(profile: PrinterProfile): number {
  if (profile === '58mm-compact') return 384;
  if (profile === 'a4-invoice') return 1654;
  return 576;
}

type LoopbackRequestInit = RequestInit & {
  targetAddressSpace?: 'loopback' | 'local' | 'public';
};

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 2600
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const loopbackInit: LoopbackRequestInit = {
    ...init,
    mode: 'cors',
    targetAddressSpace: 'loopback',
    signal: controller.signal,
  };
  try {
    return await fetch(url, loopbackInit);
  } catch (err) {
    // Fallback for browsers that reject unknown targetAddressSpace option
    if (err instanceof TypeError && !controller.signal.aborted) {
      try {
        return await fetch(url, {
          ...init,
          mode: 'cors',
          signal: controller.signal,
        });
      } catch {
        throw err;
      }
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

interface RawPcPrinterRecord {
  name?: string;
  Name?: string;
  isDefault?: boolean;
  Default?: boolean;
  portName?: string;
  PortName?: string;
  driverName?: string;
  DriverName?: string;
  status?: string;
  PrinterStatus?: string | number;
  isVirtual?: boolean;
}

const VIRTUAL_PRINTER_PATTERN =
  /Microsoft Print to PDF|Adobe PDF|Nitro PDF|OneNote|XPS Document|Fax|Send To/i;

function normalizePrinterStatus(raw: string | number | undefined): string {
  if (typeof raw === 'number') {
    if (raw === 0 || raw === 3) return 'Ready';
    if (raw === 4) return 'Printing';
    if (raw === 7 || raw === 128) return 'Offline';
    return 'Ready';
  }
  const text = String(raw || '').trim();
  if (!text || text.toLowerCase() === 'normal') return 'Ready';
  return text;
}

function normalizePrinterList(raw: unknown): PcPrinterInfo[] {
  const arr: RawPcPrinterRecord[] = Array.isArray(raw)
    ? (raw as RawPcPrinterRecord[])
    : raw && typeof raw === 'object'
      ? [raw as RawPcPrinterRecord]
      : [];

  return arr
    .map((item) => {
      const name = String(item.name ?? item.Name ?? '').trim();
      if (!name) return null;
      const isVirtual =
        typeof item.isVirtual === 'boolean'
          ? item.isVirtual
          : VIRTUAL_PRINTER_PATTERN.test(name);
      return {
        name,
        isDefault: Boolean(item.isDefault ?? item.Default ?? false),
        portName: String(item.portName ?? item.PortName ?? 'Local'),
        driverName: String(item.driverName ?? item.DriverName ?? ''),
        status: normalizePrinterStatus(item.status ?? item.PrinterStatus),
        isVirtual,
      } satisfies PcPrinterInfo;
    })
    .filter((p): p is PcPrinterInfo => p !== null);
}

let cachedActiveBridgeUrl: string | null = null;

async function resolveBridgeUrl(): Promise<string | null> {
  const candidates = cachedActiveBridgeUrl
    ? [cachedActiveBridgeUrl, ...PC_BRIDGE_URLS.filter((u) => u !== cachedActiveBridgeUrl)]
    : PC_BRIDGE_URLS;

  for (const baseUrl of candidates) {
    for (const checkPath of ['/health', '/status']) {
      try {
        const res = await fetchWithTimeout(`${baseUrl}${checkPath}`, { method: 'GET' }, 2200);
        if (res.ok) {
          cachedActiveBridgeUrl = baseUrl;
          return baseUrl;
        }
      } catch {
        // try next endpoint / loopback host
      }
    }
  }
  cachedActiveBridgeUrl = null;
  return null;
}

export async function fetchPcPrinters(): Promise<PcBridgeScanResult> {
  const bridgeUrl = await resolveBridgeUrl();
  if (!bridgeUrl) {
    const inIframe = typeof window !== 'undefined' && window.self !== window.top;
    return {
      connected: false,
      bridgeUrl: null,
      printers: [],
      windowsDefaultPrinter: null,
      error: inIframe
        ? 'AI Studio preview iframe blocks local PC bridge (127.0.0.1:18181). Open POS in a Full Browser Tab to connect instantly.'
        : 'PC Print Bridge is not running on this computer.',
    };
  }

  try {
    const res = await fetchWithTimeout(`${bridgeUrl}/printers`, { method: 'GET' }, 4500);
    if (!res.ok) {
      throw new Error(`Bridge returned HTTP ${res.status}`);
    }
    const payload = (await res.json()) as {
      ok?: boolean;
      success?: boolean;
      printers?: unknown;
      defaultPrinter?: string | null;
      error?: string;
    };
    const printers = normalizePrinterList(payload.printers);
    const windowsDefault =
      payload.defaultPrinter ||
      printers.find((p) => p.isDefault)?.name ||
      printers.find((p) => !p.isVirtual)?.name ||
      printers[0]?.name ||
      null;

    return {
      connected: true,
      bridgeUrl,
      printers,
      windowsDefaultPrinter: windowsDefault,
    };
  } catch (err) {
    cachedActiveBridgeUrl = null;
    return {
      connected: false,
      bridgeUrl: null,
      printers: [],
      windowsDefaultPrinter: null,
      error: err instanceof Error ? err.message : 'Unable to read installed PC printers.',
    };
  }
}

export async function setWindowsDefaultPcPrinter(printerName: string): Promise<{
  ok: boolean;
  printers?: PcPrinterInfo[];
  error?: string;
}> {
  const cleanName = printerName.trim();
  if (!cleanName) {
    return { ok: false, error: 'Printer name is required.' };
  }

  saveDefaultPrinterLocally(cleanName);

  const bridgeUrl = await resolveBridgeUrl();
  if (!bridgeUrl) {
    return { ok: false, error: 'PC Print Bridge is not running.' };
  }

  try {
    const res = await fetchWithTimeout(
      `${bridgeUrl}/set-default`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ printerName: cleanName }),
      },
      5000
    );
    const data = (await res.json()) as {
      ok?: boolean;
      printers?: PcPrinterInfo[] | PcPrinterInfo;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Could not update Windows default printer.' };
    }
    const normalizedPrinters = data.printers ? normalizePrinterList(data.printers) : undefined;
    return { ok: true, printers: normalizedPrinters };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to communicate with PC Print Bridge.',
    };
  }
}

export async function openWindowsPrinterPreferences(printerName: string): Promise<{
  ok: boolean;
  error?: string;
}> {
  const cleanName = printerName.trim();
  if (!cleanName) return { ok: false, error: 'Please select a printer first.' };
  const bridgeUrl = await resolveBridgeUrl();
  if (!bridgeUrl) {
    return { ok: false, error: 'PC Print Bridge is not running.' };
  }
  try {
    const res = await fetchWithTimeout(
      `${bridgeUrl}/printer-prefs`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ printerName: cleanName }),
      },
      4000
    );
    const data = (await res.json()) as { ok?: boolean; error?: string };
    return { ok: Boolean(res.ok && data.ok), error: data.error };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not open printer settings.',
    };
  }
}

function blobToPureBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not encode print image'));
    reader.readAsDataURL(blob);
  });
}

export async function printImageViaPcBridge(params: {
  printerName?: string;
  paperWidthMm: number;
  imageBlob: Blob;
  jobTitle: string;
}): Promise<{ ok: boolean; printerUsed?: string; error?: string }> {
  // Fast path: reuse cached live bridge URL immediately without an extra /health roundtrip
  const bridgeUrl = cachedActiveBridgeUrl || (await resolveBridgeUrl());
  if (!bridgeUrl) {
    return { ok: false, error: 'PC Print Bridge is not connected.' };
  }

  const sendToUrl = async (targetUrl: string) => {
    const imageBase64 = await blobToPureBase64(params.imageBlob);
    const res = await fetchWithTimeout(
      `${targetUrl}/print-image`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          printerName: (params.printerName || '').trim(),
          paperWidthMm: params.paperWidthMm,
          jobTitle: params.jobTitle.slice(0, 80),
          imageBase64,
        }),
      },
      12000
    );

    const payload = (await res.json()) as {
      ok?: boolean;
      printer?: string;
      error?: string;
    };
    if (!res.ok || !payload.ok) {
      return { ok: false, error: payload.error || 'Windows printer rejected the print job.' };
    }
    return { ok: true, printerUsed: payload.printer || params.printerName };
  };

  try {
    return await sendToUrl(bridgeUrl);
  } catch (err) {
    // Retry once via fresh probe in case cached URL changed
    cachedActiveBridgeUrl = null;
    const freshUrl = await resolveBridgeUrl();
    if (freshUrl && freshUrl !== bridgeUrl) {
      try {
        return await sendToUrl(freshUrl);
      } catch (retryErr) {
        return {
          ok: false,
          error:
            retryErr instanceof Error
              ? retryErr.message
              : 'Unable to send print job to PC Print Bridge.',
        };
      }
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to send print job to PC Print Bridge.',
    };
  }
}

export async function buildTestSlipPngBlob(params: {
  printerName: string;
  outletName: string;
  paperWidthMm: number;
}): Promise<Blob> {
  const is58 = params.paperWidthMm <= 55;
  const width = is58 ? 384 : params.paperWidthMm >= 180 ? 900 : 576;
  const height = is58 ? 360 : 420;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 4;
  ctx.strokeRect(12, 12, width - 24, height - 24);

  ctx.fillStyle = '#000000';
  ctx.textAlign = 'center';

  ctx.font = `bold ${is58 ? 24 : 34}px "Segoe UI", Arial, sans-serif`;
  ctx.fillText('ONE MORE SCOOP', width / 2, 72);

  ctx.font = `bold ${is58 ? 15 : 20}px Consolas, monospace`;
  ctx.fillText('DIRECT PC PRINTER TEST · OK', width / 2, 114);

  ctx.beginPath();
  ctx.setLineDash([8, 6]);
  ctx.moveTo(28, 138);
  ctx.lineTo(width - 28, 138);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.textAlign = 'left';
  const left = 28;
  ctx.font = `bold ${is58 ? 14 : 18}px Consolas, monospace`;
  const formatLabel = is58
    ? '58mm Roll (48mm Actual)'
    : params.paperWidthMm >= 180
      ? 'A4 Invoice (210mm)'
      : '80mm Roll (72mm Actual)';
  ctx.fillText(`Printer : ${params.printerName.slice(0, 26)}`, left, 182);
  ctx.fillText(`Format  : ${formatLabel}`, left, 218);
  ctx.fillText(`Branch  : ${params.outletName.slice(0, 26)}`, left, 254);
  ctx.fillText(
    `Time    : ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`,
    left,
    290
  );

  ctx.textAlign = 'center';
  ctx.font = `bold ${is58 ? 15 : 18}px "Segoe UI", Arial, sans-serif`;
  ctx.fillText('1-Click Silent POS Printing is Ready!', width / 2, height - 46);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png', 1)
  );
  if (!blob) throw new Error('Could not generate test slip image');
  return blob;
}

export async function printTestSlipViaPcBridge(params: {
  printerName: string;
  outletName: string;
  paperWidthMm: number;
}): Promise<{ ok: boolean; printerUsed?: string; error?: string }> {
  const imageBlob = await buildTestSlipPngBlob(params);
  return printImageViaPcBridge({
    printerName: params.printerName,
    paperWidthMm: params.paperWidthMm,
    imageBlob,
    jobTitle: 'OneMoreScoop-Test-Print',
  });
}

/**
 * Generates a self-contained, zero-dependency Windows 10/11 Print Bridge installer (.cmd).
 * Run ONCE: installs a silent background service into Windows Startup (no CMD window ever stays
 * open and you never need to run CMD again!). Prints 1-bit jet-black thermal receipts at true
 * 100% Actual Size (72mm printhead on 80mm RP3160 GOLD paper, 48mm on 58mm paper) with zero
 * PNG files saved to Downloads.
 */
export function buildWindowsPrintBridgeCmdContent(): string {
  const lines = [
    '@echo off',
    'title One More Scoop - PC Thermal Print Bridge Setup (1-Time Auto-Start)',
    'powershell -NoProfile -ExecutionPolicy Bypass -Command "$q = [char]34; $marker = \'#PS_BRIDGE_\' + \'START#\'; $src = Get-Content -Raw -LiteralPath \'%~f0\'; $idx = $src.LastIndexOf($marker); if ($idx -lt 0) { Write-Host \'Installer marker error\' -ForegroundColor Red; exit 1 }; $psCode = $src.Substring($idx); $dir = Join-Path $env:LOCALAPPDATA \'OneMoreScoop\'; New-Item -ItemType Directory -Force -Path $dir | Out-Null; $psPath = Join-Path $dir \'OMS-Print-Bridge.ps1\'; $logPath = Join-Path $dir \'bridge.log\'; Set-Content -LiteralPath $psPath -Value $psCode -Encoding UTF8; $startup = [Environment]::GetFolderPath(\'Startup\'); $vbsPath = Join-Path $startup \'OMS-Print-Bridge-Silent.vbs\'; $vbs = \'CreateObject(\' + $q + \'WScript.Shell\' + $q + \').Run \' + $q + \'powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \' + $q + $q + $psPath + $q + $q + $q + \', 0, False\'; Set-Content -LiteralPath $vbsPath -Value $vbs -Encoding ASCII; Start-Process -FilePath \'powershell.exe\' -WindowStyle Hidden -ArgumentList @(\'-NoProfile\', \'-ExecutionPolicy\', \'Bypass\', \'-File\', $psPath); $ok = $false; for ($t = 0; $t -lt 14; $t++) { Start-Sleep -Milliseconds 350; try { $r = Invoke-WebRequest -Uri \'http://127.0.0.1:18181/health\' -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200) { $ok = $true; break } } catch {} }; Write-Host \'\'; Write-Host \'==========================================================\' -ForegroundColor Cyan; Write-Host \'  ONE MORE SCOOP - SILENT PC PRINT SERVICE (v2.1)\' -ForegroundColor Green; Write-Host \'==========================================================\' -ForegroundColor Cyan; if ($ok) { Write-Host \'[OK] Background Print Service is LIVE on 127.0.0.1:18181!\' -ForegroundColor Green; Write-Host \'[OK] Windows Startup Auto-Start installed (No CMD needed again!).\' -ForegroundColor Green; try { $pResp = Invoke-RestMethod -Uri \'http://127.0.0.1:18181/printers\' -TimeoutSec 4; $plist = @($pResp.printers); if ($plist.Count -gt 0) { Write-Host \'\'; Write-Host \'Installed Printers Detected on This PC:\' -ForegroundColor Yellow; for ($i = 0; $i -lt $plist.Count; $i++) { $tag = if ($plist[$i].isDefault) { \'  [DEFAULT]\' } else { \'\' }; Write-Host (\'  [\' + ($i + 1) + \'] \' + $plist[$i].name + $tag) -ForegroundColor White }; Write-Host \'\'; $choice = Read-Host \'Enter printer number to set as Default (or press Enter to keep current Default)\'; if ($choice -match \'^\\d+$\') { $ci = [int]$choice - 1; if ($ci -ge 0 -and $ci -lt $plist.Count) { $picked = $plist[$ci].name; $body = (@{ printerName = $picked } | ConvertTo-Json -Compress); Invoke-RestMethod -Uri \'http://127.0.0.1:18181/set-default\' -Method Post -ContentType \'application/json\' -Body $body -TimeoutSec 5 | Out-Null; Write-Host (\'[OK] Default Printer permanently set to: \' + $picked) -ForegroundColor Green } } } } catch {} } else { Write-Host \'[ERROR] Background Print Service did not respond on port 18181.\' -ForegroundColor Red; if (Test-Path $logPath) { Get-Content -LiteralPath $logPath | ForEach-Object { Write-Host $_ -ForegroundColor Yellow } } }; Write-Host \'\'; Write-Host \'Return to One More Scoop POS -> Your printers will appear automatically!\' -ForegroundColor Cyan"',
    'timeout /t 4 >nul',
    'exit /b',
    '#PS_BRIDGE_START#',
    'Add-Type -AssemblyName System.Drawing',
    'Add-Type -AssemblyName System.Web.Extensions',
    '',
    '$Port = 18181',
    '$ErrorActionPreference = "Stop"',
    '$script:OmsDataDir = Join-Path $env:LOCALAPPDATA "OneMoreScoop"',
    '$script:OmsLogFile = Join-Path $script:OmsDataDir "bridge.log"',
    '$script:OmsDefaultFile = Join-Path $script:OmsDataDir "default-printer.txt"',
    'try { New-Item -ItemType Directory -Force -Path $script:OmsDataDir | Out-Null } catch {}',
    'function Write-OmsLog([string]$msg) { try { Add-Content -LiteralPath $script:OmsLogFile -Value ("[" + (Get-Date -Format "yyyy-MM-dd HH:mm:ss") + "] " + $msg) } catch {} }',
    '',
    'function Get-InstalledPrintersList {',
    '  $list = @()',
    '  $defaultName = ""',
    '  try {',
    '    $ps = New-Object System.Drawing.Printing.PrinterSettings',
    '    $defaultName = $ps.PrinterName',
    '  } catch {}',
    '  try {',
    '    $cimPrinters = Get-CimInstance -ClassName Win32_Printer -ErrorAction Stop',
    '    foreach ($p in $cimPrinters) {',
    '      $name = [string]$p.Name',
    '      $isDef = [bool]$p.Default -or ($name -eq $defaultName)',
    '      $port = if ($p.PortName) { [string]$p.PortName } else { "Local" }',
    '      $driver = if ($p.DriverName) { [string]$p.DriverName } else { "" }',
    '      $isVirtual = ($name -match "(?i)Microsoft Print to PDF|Adobe PDF|Nitro PDF|OneNote|XPS Document|Fax|Send To")',
    '      $status = if ($p.WorkOffline) { "Offline" } elseif ($p.PrinterStatus -eq 3) { "Ready" } elseif ($p.PrinterStatus -eq 4) { "Printing" } else { "Ready" }',
    '      $list += [ordered]@{',
    '        name = $name',
    '        isDefault = $isDef',
    '        portName = $port',
    '        driverName = $driver',
    '        status = $status',
    '        isVirtual = $isVirtual',
    '      }',
    '    }',
    '  } catch {',
    '    foreach ($name in [System.Drawing.Printing.PrinterSettings]::InstalledPrinters) {',
    '      $isVirtual = ($name -match "(?i)Microsoft Print to PDF|Adobe PDF|Nitro PDF|OneNote|XPS Document|Fax|Send To")',
    '      $list += [ordered]@{',
    '        name = [string]$name',
    '        isDefault = ([string]$name -eq $defaultName)',
    '        portName = "Windows Spooler"',
    '        driverName = ""',
    '        status = "Ready"',
    '        isVirtual = $isVirtual',
    '      }',
    '    }',
    '  }',
    '  $sorted = @($list | Sort-Object @{Expression={$_.isVirtual}; Ascending=$true}, @{Expression={$_.isDefault}; Descending=$true}, @{Expression={$_.name}; Ascending=$true})',
    '  return $sorted',
    '}',
    '',
    'function Print-ReceiptPng {',
    '  param([string]$PrinterName, [double]$PaperWidthMm, [string]$ImageBase64, [string]$JobTitle)',
    '  $bytes = [Convert]::FromBase64String($ImageBase64)',
    '  $ms = New-Object System.IO.MemoryStream(,$bytes)',
    '  $img = [System.Drawing.Image]::FromStream($ms)',
    '  try {',
    '    $pd = New-Object System.Drawing.Printing.PrintDocument',
    '    $pd.PrintController = New-Object System.Drawing.Printing.StandardPrintController',
    '    $pd.DocumentName = if ($JobTitle) { $JobTitle } else { "OneMoreScoop-Bill" }',
    '    if ($PrinterName -and $PrinterName.Trim().Length -gt 0) {',
    '      $pd.PrinterSettings.PrinterName = $PrinterName.Trim()',
    '    }',
    '    if (-not $pd.PrinterSettings.IsValid) {',
    '      throw "Printer not found or invalid: $($pd.PrinterSettings.PrinterName)"',
    '    }',
    '    $pd.OriginAtMargins = $false',
    '    $pd.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(0, 0, 0, 0)',
    '',
    '    # Use true physical roll width (80mm = 315, 58mm = 228) so RP3160 driver does NOT shrink content',
    '    if ($PaperWidthMm -gt 0 -and $PaperWidthMm -le 95) {',
    '      $is58Roll = ($PaperWidthMm -le 55)',
    '      $rollMm = if ($is58Roll) { 58.0 } else { 80.0 }',
    '      $contentMm = if ($is58Roll) { 48.0 } else { 72.0 }',
    '      $rollHundredths = [int][Math]::Round(($rollMm / 25.4) * 100)',
    '      $contentHundredths = [int][Math]::Round(($contentMm / 25.4) * 100)',
    '      $hHundredths = [int][Math]::Round($contentHundredths * ($img.Height / [double]$img.Width)) + 30',
    '      if ($hHundredths -lt 160) { $hHundredths = 160 }',
    '      $pd.DefaultPageSettings.PaperSize = New-Object System.Drawing.Printing.PaperSize("OMSThermalRoll", $rollHundredths, $hHundredths)',
    '    }',
    '',
    '    $script:OmsImgToPrint = $img',
    '    $script:OmsPaperWidthMm = $PaperWidthMm',
    '    $handler = [System.Drawing.Printing.PrintPageEventHandler]{',
    '      param($sender, $ev)',
    '      $g = $ev.Graphics',
    '      $g.Clear([System.Drawing.Color]::White)',
    '      $bounds = $ev.PageBounds',
    '      if ($script:OmsPaperWidthMm -gt 0 -and $script:OmsPaperWidthMm -le 95) {',
    '        # NearestNeighbor preserves 1-bit pure jet-black pixels without gray blur on thermal heads',
    '        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor',
    '        $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::None',
    '        $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half',
    '        $is58Roll = ($script:OmsPaperWidthMm -le 55)',
    '        $contentMm = if ($is58Roll) { 48.0 } else { 72.0 }',
    '        $targetW = [int][Math]::Round(($contentMm / 25.4) * 100)',
    '        $maxPageW = if ($bounds.Width -gt 80) { $bounds.Width - 2 } else { $targetW }',
    '        $drawW = [Math]::Min($targetW, $maxPageW)',
    '        $drawH = [int][Math]::Round($drawW * ($script:OmsImgToPrint.Height / [double]$script:OmsImgToPrint.Width))',
    '        $g.DrawImage($script:OmsImgToPrint, 0, 0, $drawW, $drawH)',
    '      } else {',
    '        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic',
    '        $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality',
    '        $margin = 24',
    '        $availW = [Math]::Max(100, $bounds.Width - ($margin * 2))',
    '        $availH = [Math]::Max(100, $bounds.Height - ($margin * 2))',
    '        $scaleW = $availW / [double]$script:OmsImgToPrint.Width',
    '        $scaleH = $availH / [double]$script:OmsImgToPrint.Height',
    '        $scale = [Math]::Min($scaleW, $scaleH)',
    '        $drawW = [int][Math]::Round($script:OmsImgToPrint.Width * $scale)',
    '        $drawH = [int][Math]::Round($script:OmsImgToPrint.Height * $scale)',
    '        $x = [int][Math]::Round(($bounds.Width - $drawW) / 2)',
    '        $g.DrawImage($script:OmsImgToPrint, $x, $margin, $drawW, $drawH)',
    '      }',
    '      $ev.HasMorePages = $false',
    '    }',
    '',
    '    $pd.add_PrintPage($handler)',
    '    $usedPrinter = $pd.PrinterSettings.PrinterName',
    '    $pd.Print()',
    '    $pd.remove_PrintPage($handler)',
    '    $pd.Dispose()',
    '    return $usedPrinter',
    '  } finally {',
    '    $img.Dispose()',
    '    $ms.Dispose()',
    '  }',
    '}',
    '',
    '$script:CRLF = ([string][char]13) + ([string][char]10)',
    '$script:CRLF2 = $script:CRLF + $script:CRLF',
    '',
    'function Send-HttpJson {',
    '  param($Stream, [int]$StatusCode, [string]$StatusText, $PayloadObj, [string]$Origin = "")',
    '  $allowOrigin = if ($Origin -and $Origin.Trim().Length -gt 0) { $Origin.Trim() } else { "*" }',
    '  $bodyBytes = [byte[]]@()',
    '  $headerLines = @(',
    '    "HTTP/1.1 $StatusCode $StatusText",',
    '    "Access-Control-Allow-Origin: $allowOrigin",',
    '    "Vary: Origin",',
    '    "Access-Control-Allow-Methods: GET, POST, OPTIONS",',
    '    "Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With",',
    '    "Access-Control-Allow-Private-Network: true",',
    '    "Access-Control-Max-Age: 600",',
    '    "Cache-Control: no-store",',
    '    "Connection: close"',
    '  )',
    '  if ($StatusCode -eq 204) {',
    '    $headerLines += "Content-Length: 0"',
    '  } else {',
    '    $json = if ($null -eq $PayloadObj) { "{}" } else { ($PayloadObj | ConvertTo-Json -Depth 5 -Compress) }',
    '    $bodyBytes = [System.Text.Encoding]::UTF8.GetBytes($json)',
    '    $headerLines += "Content-Type: application/json; charset=utf-8"',
    '    $headerLines += "Content-Length: $($bodyBytes.Length)"',
    '  }',
    '  $headers = ($headerLines -join $script:CRLF) + $script:CRLF2',
    '  $headerBytes = [System.Text.Encoding]::ASCII.GetBytes($headers)',
    '  try {',
    '    $Stream.Write($headerBytes, 0, $headerBytes.Length)',
    '    if ($bodyBytes.Length -gt 0) { $Stream.Write($bodyBytes, 0, $bodyBytes.Length) }',
    '    $Stream.Flush()',
    '  } catch {}',
    '}',
    '',
    'function Read-HttpRequest {',
    '  param($Stream)',
    '  $waited = 0',
    '  while (-not $Stream.DataAvailable -and $waited -lt 250) {',
    '    Start-Sleep -Milliseconds 10',
    '    $waited += 10',
    '  }',
    '  if (-not $Stream.DataAvailable) { return $null }',
    '',
    '  $Stream.ReadTimeout = 1500',
    '  $buffer = New-Object System.Collections.Generic.List[byte]',
    '  $chunk = New-Object byte[] 8192',
    '  $headerEnd = -1',
    '  while ($headerEnd -lt 0) {',
    '    $read = 0',
    '    try { $read = $Stream.Read($chunk, 0, $chunk.Length) } catch { break }',
    '    if ($read -le 0) { break }',
    '    for ($i = 0; $i -lt $read; $i++) { $buffer.Add($chunk[$i]) }',
    '    if ($buffer.Count -gt 0 -and $buffer[0] -eq 22) { return $null }',
    '    $textSoFar = [System.Text.Encoding]::ASCII.GetString($buffer.ToArray())',
    '    $headerEnd = $textSoFar.IndexOf($script:CRLF2)',
    '    if ($buffer.Count -gt 65536) { break }',
    '  }',
    '  if ($headerEnd -lt 0) { return $null }',
    '  $allBytes = $buffer.ToArray()',
    '  $headerText = [System.Text.Encoding]::ASCII.GetString($allBytes, 0, $headerEnd)',
    '  $headerLines = $headerText.Split([string[]]@($script:CRLF), [System.StringSplitOptions]::None)',
    '  if ($headerLines.Length -eq 0) { return $null }',
    '  $reqParts = $headerLines[0] -split " "',
    '  $method = $reqParts[0].ToUpperInvariant()',
    '  $rawPath = if ($reqParts.Length -gt 1) { ($reqParts[1] -split "\?")[0] } else { "/" }',
    '  $contentLength = 0',
    '  $origin = ""',
    '  for ($li = 1; $li -lt $headerLines.Length; $li++) {',
    '    if ($headerLines[$li] -match "^(?i)Content-Length:\s*(\d+)") {',
    '      $contentLength = [int]$Matches[1]',
    '    } elseif ($headerLines[$li] -match "^(?i)Origin:\s*(.+)$") {',
    '      $origin = $Matches[1].Trim()',
    '    }',
    '  }',
    '  $bodyStart = $headerEnd + 4',
    '  $bodyList = New-Object System.Collections.Generic.List[byte]',
    '  for ($i = $bodyStart; $i -lt $allBytes.Length; $i++) { $bodyList.Add($allBytes[$i]) }',
    '  if ($contentLength -gt 0) {',
    '    $Stream.ReadTimeout = 15000',
    '    while ($bodyList.Count -lt $contentLength) {',
    '      $remaining = $contentLength - $bodyList.Count',
    '      $toRead = [Math]::Min($chunk.Length, $remaining)',
    '      $read = 0',
    '      try { $read = $Stream.Read($chunk, 0, $toRead) } catch { break }',
    '      if ($read -le 0) { break }',
    '      for ($i = 0; $i -lt $read; $i++) { $bodyList.Add($chunk[$i]) }',
    '    }',
    '  }',
    '  $bodyText = if ($bodyList.Count -gt 0) { [System.Text.Encoding]::UTF8.GetString($bodyList.ToArray()) } else { "" }',
    '  return @{ method = $method; path = $rawPath; body = $bodyText; origin = $origin }',
    '}',
    '',
    '$script:PreferredPrinterName = ""',
    'try { if (Test-Path $script:OmsDefaultFile) { $script:PreferredPrinterName = (Get-Content -Raw -LiteralPath $script:OmsDefaultFile).Trim() } } catch {}',
    'try {',
    '  $existingConns = @(Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)',
    '  foreach ($conn in $existingConns) {',
    '    $proc = Get-Process -Id $conn.OwningProcess -ErrorAction SilentlyContinue',
    '    if ($proc -and $proc.ProcessName -match "^(?i)(powershell|pwsh)$" -and $proc.Id -ne $PID) {',
    '      Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue',
    '      Start-Sleep -Milliseconds 300',
    '    }',
    '  }',
    '} catch {}',
    '',
    'try {',
    '  $listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $Port)',
    '  $listener.Server.SetSocketOption([System.Net.Sockets.SocketOptionLevel]::Socket, [System.Net.Sockets.SocketOptionName]::ReuseAddress, $true)',
    '  $listener.Start()',
    '  Write-OmsLog "OMS Print Bridge v2.1 listening on 127.0.0.1:$Port"',
    '} catch {',
    '  Write-OmsLog ("Failed to start listener on port " + $Port + ": " + $_.Exception.Message)',
    '  throw',
    '}',
    '',
    'try {',
    '  $downloadsDir = Join-Path $env:USERPROFILE "Downloads"',
    '  $spoolTick = 0',
    '  while ($true) {',
    '    $handled = 0',
    '    while ($listener.Pending() -and $handled -lt 10) {',
    '      $handled++',
    '      $client = $listener.AcceptTcpClient()',
    '      try {',
    '        $client.NoDelay = $true',
    '        $stream = $client.GetStream()',
    '        $req = Read-HttpRequest -Stream $stream',
    '        if ($null -eq $req) { continue }',
    '        $reqOrigin = [string]$req.origin',
    '',
    '        if ($req.method -eq "OPTIONS") {',
    '          Send-HttpJson -Stream $stream -StatusCode 204 -StatusText "No Content" -PayloadObj $null -Origin $reqOrigin',
    '          continue',
    '        }',
    '',
    '        if ($req.method -eq "GET" -and ($req.path -eq "/health" -or $req.path -eq "/status")) {',
    '          Send-HttpJson -Stream $stream -StatusCode 200 -StatusText "OK" -PayloadObj @{ ok = $true; running = $true; service = "One More Scoop Local Print Bridge"; app = "OneMoreScoop-PrintBridge"; version = "2.3" } -Origin $reqOrigin',
    '          continue',
    '        }',
    '',
    '        if ($req.method -eq "GET" -and $req.path -eq "/printers") {',
    '          $printers = @(Get-InstalledPrintersList)',
    '          $winDef = ($printers | Where-Object { $_.isDefault } | Select-Object -First 1).name',
    '          $def = if ($script:PreferredPrinterName -and ($printers | Where-Object { $_.name -eq $script:PreferredPrinterName })) { $script:PreferredPrinterName } else { $winDef }',
    '          Send-HttpJson -Stream $stream -StatusCode 200 -StatusText "OK" -PayloadObj @{ ok = $true; success = $true; printers = @($printers); defaultPrinter = $def } -Origin $reqOrigin',
    '          continue',
    '        }',
    '',
    '        if ($req.method -eq "POST" -and $req.path -eq "/set-default") {',
    '          $data = $req.body | ConvertFrom-Json',
    '          $target = [string]$data.printerName',
    '          if (-not $target) {',
    '            Send-HttpJson -Stream $stream -StatusCode 400 -StatusText "Bad Request" -PayloadObj @{ ok = $false; error = "Missing printerName" } -Origin $reqOrigin',
    '            continue',
    '          }',
    '          try {',
    '            (New-Object -ComObject WScript.Network).SetDefaultPrinter($target)',
    '            $script:PreferredPrinterName = $target',
    '            try { Set-Content -LiteralPath $script:OmsDefaultFile -Value $target -Encoding UTF8 } catch {}',
    '            $printers = @(Get-InstalledPrintersList)',
    '            Send-HttpJson -Stream $stream -StatusCode 200 -StatusText "OK" -PayloadObj @{ ok = $true; defaultPrinter = $target; printers = @($printers) } -Origin $reqOrigin',
    '          } catch {',
    '            Send-HttpJson -Stream $stream -StatusCode 500 -StatusText "Error" -PayloadObj @{ ok = $false; error = $_.Exception.Message } -Origin $reqOrigin',
    '          }',
    '          continue',
    '        }',
    '',
    '        if ($req.method -eq "POST" -and $req.path -eq "/printer-prefs") {',
    '          $data = $req.body | ConvertFrom-Json',
    '          $target = [string]$data.printerName',
    '          if ($target) {',
    '            Start-Process -FilePath "rundll32.exe" -ArgumentList ("printui.dll,PrintUIEntry /e /n `"" + $target + "`"")',
    '            Send-HttpJson -Stream $stream -StatusCode 200 -StatusText "OK" -PayloadObj @{ ok = $true } -Origin $reqOrigin',
    '          } else {',
    '            Send-HttpJson -Stream $stream -StatusCode 400 -StatusText "Bad Request" -PayloadObj @{ ok = $false; error = "Missing printerName" } -Origin $reqOrigin',
    '          }',
    '          continue',
    '        }',
    '',
    '        if ($req.method -eq "POST" -and ($req.path -eq "/print-image" -or $req.path -eq "/print")) {',
    '          $data = $req.body | ConvertFrom-Json',
    '          try {',
    '            $targetPrinter = if ($data.printerName) { [string]$data.printerName } else { $script:PreferredPrinterName }',
    '            $used = Print-ReceiptPng -PrinterName $targetPrinter -PaperWidthMm ([double]$data.paperWidthMm) -ImageBase64 ([string]$data.imageBase64) -JobTitle ([string]$data.jobTitle)',
    '            Send-HttpJson -Stream $stream -StatusCode 200 -StatusText "OK" -PayloadObj @{ ok = $true; success = $true; printer = $used } -Origin $reqOrigin',
    '          } catch {',
    '            Write-OmsLog ("Print error: " + $_.Exception.Message)',
    '            Send-HttpJson -Stream $stream -StatusCode 500 -StatusText "Error" -PayloadObj @{ ok = $false; error = $_.Exception.Message } -Origin $reqOrigin',
    '          }',
    '          continue',
    '        }',
    '',
    '        Send-HttpJson -Stream $stream -StatusCode 404 -StatusText "Not Found" -PayloadObj @{ ok = $false; error = "Unknown endpoint" } -Origin $reqOrigin',
    '      } catch {',
    '        # Ignore transient connection errors silently in background service',
    '      } finally {',
    '        try { $client.Close() } catch {}',
    '      }',
    '    }',
    '    $spoolTick++',
    '    if ($spoolTick -ge 12) {',
    '      $spoolTick = 0',
    '      try {',
    '        if (Test-Path $downloadsDir) {',
    '          $jobs = @(Get-ChildItem -LiteralPath $downloadsDir -Filter "OMS-DIRECT-PRINT-*.png" -File -ErrorAction SilentlyContinue)',
    '          foreach ($jf in $jobs) {',
    '            if ($jf.Length -lt 256) { continue }',
    '            try {',
    '              $rawBytes = [System.IO.File]::ReadAllBytes($jf.FullName)',
    '              $b64 = [Convert]::ToBase64String($rawBytes)',
    '              $wMm = 72.0',
    '              if ($jf.Name -match "OMS-DIRECT-PRINT-(\\d+)mm-") { $wMm = [double]$Matches[1] }',
    '              $null = Print-ReceiptPng -PrinterName $script:PreferredPrinterName -PaperWidthMm $wMm -ImageBase64 $b64 -JobTitle $jf.BaseName',
    '              Remove-Item -LiteralPath $jf.FullName -Force -ErrorAction SilentlyContinue',
    '            } catch {',
    '              Write-OmsLog ("Relay spool error: " + $_.Exception.Message)',
    '            }',
    '          }',
    '        }',
    '      } catch {}',
    '    }',
    '    Start-Sleep -Milliseconds 15',
    '  }',
    '} finally {',
    '  try { $listener.Stop() } catch {}',
    '}',
  ];
  return lines.join('\r\n').replace(/[^\x00-\x7F]/g, '-');
}

const WATCH_FOLDER_MODE_KEY = 'oms_pos_watch_folder_autoprint_v1';

export function getWatchFolderAutoPrintEnabled(): boolean {
  try {
    return localStorage.getItem(WATCH_FOLDER_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setWatchFolderAutoPrintEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(WATCH_FOLDER_MODE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

export function triggerWatchFolderDirectPrint(params: {
  imageBlob: Blob;
  paperWidthMm: number;
  billNo: string;
}): string {
  const cleanId = params.billNo.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 28) || 'BILL';
  const widthMm = Math.max(44, Math.min(210, Math.round(params.paperWidthMm || 69)));
  const filename = `OMS-DIRECT-PRINT-${widthMm}mm-${cleanId}-${Date.now().toString().slice(-4)}.png`;
  const url = URL.createObjectURL(params.imageBlob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  return filename;
}

export function downloadWindowsPrintBridgeScript(): void {
  const content = buildWindowsPrintBridgeCmdContent();
  const blob = new Blob([content], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'OMS-Print-Bridge.cmd';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}
