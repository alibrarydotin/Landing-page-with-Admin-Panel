import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  AlertCircle,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Headphones,
  LayoutGrid,
  Lock,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Palette,
  RefreshCw,
  ScanSearch,
  Scissors,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Square,
  Unlock,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  type BrochureRecord,
  type BrochureVideoHotspot,
  getEffectiveAccessType,
  isDynamicWatermarkActive,
} from '../../types/brochure';
import {
  buildBrochureShareCopy,
  resetDocumentSocialMeta,
  shareWithRichPreview,
  syncDocumentSocialMeta,
} from '../../utils/shareHelper';
import {
  exitDocumentFullscreen,
  getFullscreenElement,
  requestElementFullscreen,
  useBodyScrollLock,
} from '../../utils/readerFullscreen';
import {
  type BrochurePageAccess,
  DEFAULT_READER_BG_COLOR,
  isLightHexColor,
  isValidHexColor,
  loadReaderBackdropPrefs,
  READER_BACKDROP_PRESETS,
  resolveBrochurePageAccess,
  saveReaderBackdropPrefs,
} from '../../utils/brochureAccess';
import { pdfjsLib } from '../../utils/pdfCanvasRenderer';
import { CleanYouTubeHotspot } from './CleanYouTubeHotspot';
import { AudioBookMiniPlayer } from './AudioBookMiniPlayer';
import { SnipAndShareOverlay } from './SnipAndShareOverlay';
import { MagicLoupeLens } from './MagicLoupeLens';
import { useOms } from '../../context/OmsContext';
import { resolveSlotLogoInfo } from '../../utils/logoResolver';

interface IssuuFlipbookReaderProps {
  brochure: BrochureRecord;
  localFile?: File | null;
  initialPage?: number;
  onClose: () => void;
  onContactUnlock?: (brochure: BrochureRecord, pageNumber: number) => void;
  onPageChange?: (pageNumber: number, totalPages: number) => void;
  allowAdminBypass?: boolean;
  visitorLabel?: string;
}

interface SpreadSlot {
  left: number | null;
  right: number | null;
  label: string;
}

interface AccessiblePageData {
  text: string;
  links: Array<{ url: string; label: string }>;
}

interface CachedPageBitmap {
  canvas: HTMLCanvasElement;
  aspectRatio: number;
  widthPx: number;
  access: BrochurePageAccess;
  watermarkKey: string;
}

interface FlipState {
  phase: 'dragging' | 'animating' | 'snapping';
  direction: 'next' | 'prev';
  fromSpreadIndex: number;
  toSpreadIndex: number;
  /** Progress from 0 (flat starting spread) to 1 (fully turned target spread) */
  progress: number;
}

const MIN_ZOOM = 0.65;
const MAX_ZOOM = 3.0;
const DOUBLE_TAP_ZOOM = 2.2;
const TOUCH_DOUBLE_TAP_MID_ZOOM = 1.8;
const TOUCH_DOUBLE_TAP_MAX_ZOOM = 2.8;
const DOUBLE_TAP_ANIM_MS = 300;
const DOUBLE_TAP_MAX_DELAY_MS = 300;
const DOUBLE_TAP_MAX_DIST_PX = 24;
const TAP_SLOP_PX = 16;
const MAX_CANVAS_SIDE_PX = 6144;
const FLIP_DURATION_MS = 500;
const SNAP_BACK_DURATION_MS = 280;
const DRAG_FLIP_THRESHOLD_PX = 25;
const MAX_CACHE_ENTRIES = 18;
const THUMBNAIL_BATCH_SIZE = 24;
const ARROWS_IDLE_HIDE_MS = 4500;
const BOOK_EASING_CSS = 'cubic-bezier(0.22, 1, 0.36, 1)';

/**
 * Pure orientation-based responsive mode across mobile, tablet, and desktop:
 * - Portrait (window.innerHeight > window.innerWidth): always 1-page mode (`1 -> 2 -> 3 -> 4 -> 5`)
 * - Landscape / Horizontal (window.innerWidth >= window.innerHeight): always zero-gap 2-page spread
 */
function detectSinglePageOrientation(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerHeight > window.innerWidth;
}

/**
 * Exact solver for CSS cubic-bezier(0.22, 1, 0.36, 1) so JS RAF 3D leaf rotation
 * matches the CSS cover-to-spread glide transition frame-for-frame.
 */
function easeBookBezier(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  if (x === 0 || x === 1) return x;
  const p1x = 0.22;
  const p1y = 1.0;
  const p2x = 0.36;
  const p2y = 1.0;

  // Newton-Raphson on B_x(u) = x
  let u = x;
  for (let i = 0; i < 6; i++) {
    const inv = 1 - u;
    const bx = 3 * inv * inv * u * p1x + 3 * inv * u * u * p2x + u * u * u;
    const dx =
      3 * inv * inv * p1x +
      6 * inv * u * (p2x - p1x) +
      3 * u * u * (1 - p2x);
    if (Math.abs(dx) < 1e-5) break;
    u -= (bx - x) / dx;
    u = Math.max(0, Math.min(1, u));
  }
  const inv = 1 - u;
  return 3 * inv * inv * u * p1y + 3 * inv * u * u * p2y + u * u * u;
}

/**
 * Spread slot rules:
 * - 1-page PDF or single-page mode (portrait orientation / manual single): centered single page (`left: null, right: p`)
 * - 2-page spread mode:
 *   - Page 1 (Cover): single centered page (`left: null, right: 1` rendered centered via `isCenteredSingle`)
 *   - Interior spreads: flush 0px-gap even left + odd right (`2-3`, `4-5`, ...)
 *   - Last page when totalPages is EVEN: left half of 2-page spread (`left: N, right: null`)
 */
function buildSpreads(totalPages: number, singleMode: boolean): SpreadSlot[] {
  const safeTotal = Math.max(1, totalPages);
  if (safeTotal === 1 || singleMode) {
    return Array.from({ length: safeTotal }, (_, i) => ({
      left: null,
      right: i + 1,
      label: `${i + 1}`,
    }));
  }

  const spreads: SpreadSlot[] = [];
  spreads.push({ left: null, right: 1, label: '1' });

  let p = 2;
  while (p <= safeTotal) {
    const left = p;
    const right = p + 1 <= safeTotal ? p + 1 : null;
    spreads.push({
      left,
      right,
      label: right ? `${left}-${right}` : `${left}`,
    });
    p += 2;
  }
  return spreads;
}

function findSpreadIndexForPage(spreads: SpreadSlot[], pageNum: number): number {
  const idx = spreads.findIndex((s) => s.left === pageNum || s.right === pageNum);
  return idx >= 0 ? idx : 0;
}

function formatWatermarkStamp(label?: string): string {
  const now = new Date();
  const datePart = now.toISOString().slice(0, 16).replace('T', ' ');
  const identity = label?.trim() || 'Protected Preview';
  return `${identity} · ${datePart} UTC`;
}

function paintCanvasWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  text: string
): void {
  ctx.save();
  const fontSize = Math.max(11, Math.round(width / 28));
  ctx.font = `500 ${fontSize}px sans-serif`;
  ctx.fillStyle = 'rgba(28, 25, 23, 0.12)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const stepX = Math.max(200, Math.round(width * 0.56));
  const stepY = Math.max(130, Math.round(height * 0.26));
  ctx.translate(width / 2, height / 2);
  ctx.rotate((-28 * Math.PI) / 180);

  for (let y = -height; y <= height; y += stepY) {
    for (let x = -width; x <= width; x += stepX) {
      ctx.fillText(text, x, y);
    }
  }
  ctx.restore();
}

function isSafeExternalUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:' || u.protocol === 'mailto:';
  } catch {
    return false;
  }
}

/**
 * Dynamically clamps panX / panY so at least 30% of the zoomed page always remains
 * visible inside the viewport while letting the user comfortably inspect all corners.
 */
function clampPanToViewport(
  x: number,
  y: number,
  contentW: number,
  contentH: number,
  viewW: number,
  viewH: number
): { x: number; y: number } {
  const keepW = contentW * 0.3;
  const keepH = contentH * 0.3;
  const hardMaxX = Math.max(0, (viewW + contentW) / 2 - keepW);
  const hardMaxY = Math.max(0, (viewH + contentH) / 2 - keepH);

  const edgeMaxX =
    contentW > viewW
      ? (contentW - viewW) / 2 + 48
      : Math.min(hardMaxX, (viewW - contentW) / 2 + contentW * 0.12);
  const edgeMaxY =
    contentH > viewH
      ? (contentH - viewH) / 2 + 48
      : Math.min(hardMaxY, (viewH - contentH) / 2 + contentH * 0.12);

  const maxX = Math.min(hardMaxX, Math.max(0, edgeMaxX));
  const maxY = Math.min(hardMaxY, Math.max(0, edgeMaxY));

  return {
    x: Math.max(-maxX, Math.min(maxX, x)),
    y: Math.max(-maxY, Math.min(maxY, y)),
  };
}

/**
 * Renders a PDF page onto a standalone offscreen HTMLCanvasElement.
 * Hard-locked pages are never passed here.
 */
async function renderPdfPageOffscreen(
  pdfDoc: PDFDocumentProxy,
  pageNumber: number,
  access: BrochurePageAccess,
  cssWidth: number,
  showWatermark: boolean,
  watermarkText: string
): Promise<CachedPageBitmap> {
  const page = await pdfDoc.getPage(pageNumber);
  const baseViewport = page.getViewport({ scale: 1 });
  const aspectRatio = baseViewport.height > 0 ? baseViewport.width / baseViewport.height : 0.707;

  const offscreen = document.createElement('canvas');
  const ctx = offscreen.getContext('2d');
  if (!ctx) {
    return {
      canvas: offscreen,
      aspectRatio,
      widthPx: cssWidth,
      access,
      watermarkKey: showWatermark ? watermarkText : '',
    };
  }

  if (access === 'blur') {
    // Ultra-low resolution 0.12 scale so Inspect Element cannot extract sharp text
    const lowViewport = page.getViewport({ scale: 0.12 });
    const w = Math.max(18, Math.floor(lowViewport.width));
    const h = Math.max(24, Math.floor(lowViewport.height));
    offscreen.width = w;
    offscreen.height = h;
    ctx.fillStyle = '#faf9f7';
    ctx.fillRect(0, 0, w, h);

    await page.render({ canvasContext: ctx, canvas: offscreen, viewport: lowViewport }).promise;
    if (showWatermark) {
      paintCanvasWatermark(ctx, w, h, watermarkText);
    }
  } else {
    const safeCssW = Math.max(120, Math.round(cssWidth));
    const baseFitScale = safeCssW / Math.max(1, baseViewport.width);
    const dpiMultiplier = Math.min(Math.max(window.devicePixelRatio || 1, 2) * 1, 4.5);
    const rawScale = baseFitScale * dpiMultiplier;
    const maxScaleByW = MAX_CANVAS_SIDE_PX / Math.max(1, baseViewport.width);
    const maxScaleByH = MAX_CANVAS_SIDE_PX / Math.max(1, baseViewport.height);
    const scale = Math.min(rawScale, maxScaleByW, maxScaleByH);
    const viewport = page.getViewport({ scale });

    offscreen.width = Math.max(1, Math.floor(viewport.width));
    offscreen.height = Math.max(1, Math.floor(viewport.height));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, offscreen.width, offscreen.height);

    await page.render({ canvasContext: ctx, canvas: offscreen, viewport }).promise;
    if (showWatermark) {
      paintCanvasWatermark(ctx, offscreen.width, offscreen.height, watermarkText);
    }
  }

  return {
    canvas: offscreen,
    aspectRatio,
    widthPx: cssWidth,
    access,
    watermarkKey: showWatermark ? watermarkText : '',
  };
}

interface SearchHighlightRect {
  key: string;
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
}

interface PdfLinkHotspot {
  key: string;
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
  url?: string;
  targetPage?: number;
  tooltip: string;
}

interface CachedPageTextItem {
  str: string;
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
}

interface BrochurePageCanvasProps {
  pdfDoc: PDFDocumentProxy | null;
  brochure: BrochureRecord;
  pageNumber: number;
  access: BrochurePageAccess;
  targetWidth: number;
  renderWidth?: number;
  zoom: number;
  watermarkText: string;
  showWatermark: boolean;
  protectPage: boolean;
  pageCache: React.MutableRefObject<Map<number, CachedPageBitmap>>;
  searchQuery?: string;
  isActiveSearchPage?: boolean;
  videoHotspots?: BrochureVideoHotspot[];
  isFlipping?: boolean;
  disableInteractiveOverlays?: boolean;
  onVideoPlayingChange?: (hotspotId: string, isPlaying: boolean) => void;
  onInternalLinkJump?: (targetPage: number) => void;
  onAspectDetected?: (ratio: number) => void;
  onContactUnlock?: () => void;
}

function BrochurePageCanvas({
  pdfDoc,
  brochure,
  pageNumber,
  access,
  targetWidth,
  renderWidth,
  zoom,
  watermarkText,
  showWatermark,
  protectPage,
  pageCache,
  searchQuery = '',
  isActiveSearchPage = false,
  videoHotspots,
  isFlipping = false,
  disableInteractiveOverlays = false,
  onVideoPlayingChange,
  onInternalLinkJump,
  onAspectDetected,
  onContactUnlock,
}: BrochurePageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [rendering, setRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [textItems, setTextItems] = useState<CachedPageTextItem[]>([]);
  const [linkHotspots, setLinkHotspots] = useState<PdfLinkHotspot[]>([]);
  const [aspectRatio, setAspectRatio] = useState<number>(() => {
    const cached = pageCache.current.get(pageNumber);
    return cached?.aspectRatio || 0.707;
  });

  // Visual layout width scales smoothly immediately on fullscreen/resize;
  // heavy PDF.js vector re-render uses the 180ms-debounced renderWidth to eliminate stutter.
  const cssWidthPx = Math.max(120, Math.round(targetWidth));
  const rasterWidthPx = Math.max(120, Math.round(renderWidth ?? targetWidth));
  // Track effective pixel tier for crystal-clear high-DPI vector re-rendering at any zoom level
  const dpiFactor =
    typeof window !== 'undefined' ? Math.max(window.devicePixelRatio || 1, 2) : 2;
  const effectiveMultiplier = Math.min(dpiFactor * Math.max(zoom, 1), 4.5);
  const desiredPixelTier = Math.round(rasterWidthPx * effectiveMultiplier);
  const wmKey = showWatermark ? watermarkText : '';

  useEffect(() => {
    // Hard-locked pages MUST NEVER call pdfDoc.getPage() or trigger byte-range requests
    if (access === 'hard-locked' || !pdfDoc) {
      setRendering(false);
      setRenderError(null);
      return;
    }

    const canvas = canvasRef.current;
    const cached = pageCache.current.get(pageNumber);
    const cacheFitsTarget =
      cached &&
      cached.access === access &&
      cached.watermarkKey === wmKey &&
      Math.abs(cached.widthPx - rasterWidthPx) <= 14 &&
      Math.abs(zoom - 1) <= 0.04;

    // Immediately paint cached offscreen bitmap so page turns & zoom starts never flash blank
    if (
      cached &&
      canvas &&
      cached.access === access &&
      cached.watermarkKey === wmKey &&
      (canvas.width === 0 || Math.abs(zoom - 1) <= 0.04)
    ) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        canvas.width = cached.canvas.width;
        canvas.height = cached.canvas.height;
        ctx.drawImage(cached.canvas, 0, 0);
        setAspectRatio(cached.aspectRatio);
        onAspectDetected?.(cached.aspectRatio);
      }
      if (cacheFitsTarget) {
        setRendering(false);
        setRenderError(null);
        return;
      }
    }

    let cancelled = false;
    let renderTask: ReturnType<Awaited<ReturnType<PDFDocumentProxy['getPage']>>['render']> | null =
      null;

    // Brief debounce only when actively zooming beyond 1x so wheel/slider stays silky 60fps
    const debounceMs = zoom > 1.02 ? 90 : 0;
    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      // Only show spinner if canvas has never painted a valid frame for this page
      if (!cached || cached.access !== access) {
        setRendering(true);
      }
      setRenderError(null);
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const ratio =
          baseViewport.height > 0 ? baseViewport.width / baseViewport.height : 0.707;
        setAspectRatio(ratio);
        onAspectDetected?.(ratio);

        const targetCanvas = canvasRef.current;
        if (!targetCanvas) return;
        const ctx = targetCanvas.getContext('2d');
        if (!ctx) return;

        if (access === 'blur') {
          const lowViewport = page.getViewport({ scale: 0.12 });
          const w = Math.max(18, Math.floor(lowViewport.width));
          const h = Math.max(24, Math.floor(lowViewport.height));
          targetCanvas.width = w;
          targetCanvas.height = h;
          ctx.fillStyle = '#faf9f7';
          ctx.fillRect(0, 0, w, h);

          renderTask = page.render({
            canvasContext: ctx,
            canvas: targetCanvas,
            viewport: lowViewport,
          });
          await renderTask.promise;
          if (!cancelled && showWatermark) {
            paintCanvasWatermark(ctx, w, h, watermarkText);
          }
        } else {
          // Exact high-DPI vector multiplier: keeps tiny body text razor-sharp at 1x and deep zoom
          const baseFitScale = rasterWidthPx / Math.max(1, baseViewport.width);
          const renderScale =
            baseFitScale *
            Math.min(Math.max(window.devicePixelRatio || 1, 2) * zoom, 4.5);
          const maxScaleByW = MAX_CANVAS_SIDE_PX / Math.max(1, baseViewport.width);
          const maxScaleByH = MAX_CANVAS_SIDE_PX / Math.max(1, baseViewport.height);
          const clampedScale = Math.min(renderScale, maxScaleByW, maxScaleByH);
          const viewport = page.getViewport({ scale: clampedScale });

          // Render to a temporary canvas first so the visible canvas never flickers blank mid-zoom
          const scratch = document.createElement('canvas');
          scratch.width = Math.max(1, Math.floor(viewport.width));
          scratch.height = Math.max(1, Math.floor(viewport.height));
          const sCtx = scratch.getContext('2d');
          if (!sCtx) return;
          sCtx.fillStyle = '#ffffff';
          sCtx.fillRect(0, 0, scratch.width, scratch.height);

          renderTask = page.render({ canvasContext: sCtx, canvas: scratch, viewport });
          await renderTask.promise;
          if (cancelled) return;

          if (showWatermark) {
            paintCanvasWatermark(sCtx, scratch.width, scratch.height, watermarkText);
          }

          targetCanvas.width = scratch.width;
          targetCanvas.height = scratch.height;
          ctx.drawImage(scratch, 0, 0);
        }

        // Store fit-scale bitmap (zoom ~ 1) in offscreen cache for instant 3D curl & turns
        if (!cancelled && Math.abs(zoom - 1) <= 0.04) {
          const copy = document.createElement('canvas');
          copy.width = targetCanvas.width;
          copy.height = targetCanvas.height;
          const copyCtx = copy.getContext('2d');
          if (copyCtx) {
            copyCtx.drawImage(targetCanvas, 0, 0);
            if (pageCache.current.size >= MAX_CACHE_ENTRIES) {
              const oldestKey = pageCache.current.keys().next().value;
              if (oldestKey !== undefined) pageCache.current.delete(oldestKey);
            }
            pageCache.current.set(pageNumber, {
              canvas: copy,
              aspectRatio: ratio,
              widthPx: rasterWidthPx,
              access,
              watermarkKey: wmKey,
            });
          }
        }
      } catch (err: unknown) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        if (!msg.toLowerCase().includes('cancel')) {
          setRenderError('Unable to render this page.');
        }
      } finally {
        if (!cancelled) {
          setRendering(false);
        }
      }
    }, debounceMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      try {
        renderTask?.cancel();
      } catch {
        // ignore cancellation race
      }
    };
  }, [
    pdfDoc,
    pageNumber,
    access,
    rasterWidthPx,
    desiredPixelTier,
    zoom,
    showWatermark,
    watermarkText,
    wmKey,
    pageCache,
    onAspectDetected,
  ]);

  // Extract PDF.js text geometry (for exact Search highlights) & Link annotations (clickable hotspots)
  // Strictly disabled on blurred/hard-locked Paid pages.
  useEffect(() => {
    if (!pdfDoc || access !== 'free') {
      setTextItems([]);
      setLinkHotspots([]);
      return;
    }

    let cancelled = false;

    const loadOverlays = async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        const baseViewport = page.getViewport({ scale: 1 });
        const vpW = Math.max(1, baseViewport.width);
        const vpH = Math.max(1, baseViewport.height);

        const [tc, annots] = await Promise.all([
          page.getTextContent().catch(() => null),
          page.getAnnotations({ intent: 'display' }).catch(() => []),
        ]);
        if (cancelled) return;

        if (tc && Array.isArray(tc.items)) {
          const parsedText: CachedPageTextItem[] = [];
          for (const rawItem of tc.items) {
            if (!('str' in rawItem) || !rawItem.str) continue;
            const tx = pdfjsLib.Util.transform(baseViewport.transform, rawItem.transform);
            const fontHeight = Math.hypot(tx[2], tx[3]) || Math.abs(rawItem.height || 0) || 10;
            const widthRaw = Math.max(0, Number(rawItem.width || 0));
            if (widthRaw <= 0) continue;
            const left = tx[4];
            const top = tx[5] - fontHeight * 0.9;
            const height = fontHeight * 1.14;
            parsedText.push({
              str: rawItem.str,
              leftPct: (left / vpW) * 100,
              topPct: (top / vpH) * 100,
              widthPct: (widthRaw / vpW) * 100,
              heightPct: (height / vpH) * 100,
            });
          }
          setTextItems(parsedText);
        } else {
          setTextItems([]);
        }

        const resolvedLinks: PdfLinkHotspot[] = [];
        for (let idx = 0; idx < annots.length; idx++) {
          const annot = annots[idx] as {
            subtype?: string;
            rect?: number[];
            url?: string;
            unsafeUrl?: string;
            dest?: string | unknown[] | null;
          };
          if (annot?.subtype !== 'Link' || !Array.isArray(annot.rect) || annot.rect.length !== 4) {
            continue;
          }

          const [a, b, c, d, e, f] = baseViewport.transform;
          const p1x = annot.rect[0] * a + annot.rect[1] * c + e;
          const p1y = annot.rect[0] * b + annot.rect[1] * d + f;
          const p2x = annot.rect[2] * a + annot.rect[3] * c + e;
          const p2y = annot.rect[2] * b + annot.rect[3] * d + f;
          const x1 = Math.min(p1x, p2x);
          const x2 = Math.max(p1x, p2x);
          const y1 = Math.min(p1y, p2y);
          const y2 = Math.max(p1y, p2y);
          const w = x2 - x1;
          const h = y2 - y1;
          if (w < 2 || h < 2) continue;

          const baseBox = {
            key: `link-${pageNumber}-${idx}`,
            leftPct: Math.max(0, (x1 / vpW) * 100),
            topPct: Math.max(0, (y1 / vpH) * 100),
            widthPct: Math.min(100, (w / vpW) * 100),
            heightPct: Math.min(100, (h / vpH) * 100),
          };

          const rawUrl = typeof annot.url === 'string' && annot.url ? annot.url : undefined;
          if (rawUrl && isSafeExternalUrl(rawUrl)) {
            resolvedLinks.push({
              ...baseBox,
              url: rawUrl,
              tooltip: rawUrl,
            });
            continue;
          }

          if (annot.dest) {
            try {
              const destArray =
                typeof annot.dest === 'string'
                  ? await pdfDoc.getDestination(annot.dest)
                  : annot.dest;
              if (Array.isArray(destArray) && destArray[0]) {
                const pageIdx = await pdfDoc.getPageIndex(
                  destArray[0] as Parameters<PDFDocumentProxy['getPageIndex']>[0]
                );
                const targetPage = pageIdx + 1;
                if (targetPage >= 1 && targetPage <= pdfDoc.numPages) {
                  resolvedLinks.push({
                    ...baseBox,
                    targetPage,
                    tooltip: `Go to Page ${targetPage}`,
                  });
                }
              }
            } catch {
              // Skip unresolvable destination annotations safely
            }
          }
        }
        if (!cancelled) {
          setLinkHotspots(resolvedLinks);
        }
      } catch {
        if (!cancelled) {
          setTextItems([]);
          setLinkHotspots([]);
        }
      }
    };

    void loadOverlays();
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, pageNumber, access]);

  // Compute exact Light-Orange highlight pills for matching words inside visible free page
  const searchHighlightRects = useMemo<SearchHighlightRect[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || access !== 'free' || textItems.length === 0) return [];

    const rects: SearchHighlightRect[] = [];
    for (let i = 0; i < textItems.length; i++) {
      const item = textItems[i];
      const lower = item.str.toLowerCase();
      let fromIdx = 0;
      while (fromIdx < lower.length) {
        const hitIdx = lower.indexOf(q, fromIdx);
        if (hitIdx === -1) break;
        const totalChars = Math.max(1, item.str.length);
        const startRatio = hitIdx / totalChars;
        const lenRatio = q.length / totalChars;
        const padX = 0.14;
        const leftPct = Math.max(0, item.leftPct + item.widthPct * startRatio - padX);
        const widthPct = Math.min(100 - leftPct, Math.max(0.6, item.widthPct * lenRatio + padX * 2));
        rects.push({
          key: `hl-${pageNumber}-${i}-${hitIdx}`,
          leftPct,
          topPct: Math.max(0, item.topPct),
          widthPct,
          heightPct: Math.min(100, item.heightPct),
        });
        fromIdx = hitIdx + Math.max(1, q.length);
      }
    }
    return rects;
  }, [searchQuery, access, textItems, pageNumber]);

  return (
    <div
      className="relative bg-[#faf9f6] shrink-0 select-none transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
      style={{
        width: `${cssWidthPx}px`,
        aspectRatio: `${aspectRatio}`,
      }}
      onContextMenu={(e) => {
        if (protectPage || access !== 'free' || showWatermark) {
          e.preventDefault();
        }
      }}
      onDragStart={(e) => e.preventDefault()}
    >
      {access === 'hard-locked' ? (
        <div className="w-full h-full flex flex-col items-center justify-center p-6 sm:p-8 text-center bg-gradient-to-b from-[#f4f1ea] to-[#ebe6db] text-[#1c1917] border border-[#d6cfc2]/70">
          <div className="w-12 h-12 rounded-full bg-[#1c1917] text-[#fbf9f5] flex items-center justify-center mb-4">
            <Lock className="w-5 h-5" />
          </div>
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#78716c] mb-1.5">
            Page {pageNumber} · Locked
          </p>
          <h4 className="font-display text-xl sm:text-2xl text-[#1c1917] mb-2 leading-snug">
            Unlock Full Edition
          </h4>
          <p className="text-xs sm:text-sm text-[#57534e] max-w-[260px] leading-relaxed mb-5">
            Preview stops at page {brochure.hardLockAfterPage}. Contact our team to unlock the
            complete publication.
          </p>
          {onContactUnlock && (
            <button
              type="button"
              onClick={onContactUnlock}
              className="px-5 py-2.5 bg-[#1c1917] text-[#fbf9f5] text-xs font-medium tracking-wide hover:bg-[#322d29] transition-colors cursor-pointer whitespace-nowrap"
            >
              Unlock Full Access
            </button>
          )}
        </div>
      ) : (
        <>
          <canvas
            ref={canvasRef}
            draggable={false}
            onDragStart={(e) => e.preventDefault()}
            className={`w-full h-full block select-none ${
              access === 'blur' ? 'blur-md scale-[1.06] opacity-90 pointer-events-none' : ''
            }`}
          />

          {/* Non-blocking exact PDF.js Search Text Highlight Overlay (auto-scales with zoom/pan) */}
          {access === 'free' && searchHighlightRects.length > 0 && (
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none z-[5] overflow-hidden"
            >
              {searchHighlightRects.map((r) => (
                <span
                  key={r.key}
                  className={`absolute rounded-[3px] transition-colors duration-150 ${
                    isActiveSearchPage
                      ? 'shadow-[0_0_8px_rgba(255,140,0,0.45)]'
                      : ''
                  }`}
                  style={{
                    left: `${r.leftPct.toFixed(3)}%`,
                    top: `${r.topPct.toFixed(3)}%`,
                    width: `${r.widthPct.toFixed(3)}%`,
                    height: `${r.heightPct.toFixed(3)}%`,
                    backgroundColor: isActiveSearchPage
                      ? 'rgba(255, 120, 0, 0.52)'
                      : 'rgba(255, 159, 28, 0.35)',
                    border: isActiveSearchPage
                      ? '1px solid rgba(255, 120, 0, 0.9)'
                      : '1px solid rgba(255, 140, 0, 0.65)',
                  }}
                />
              ))}
            </div>
          )}

          {/* Interactive PDF Hyperlink Hotspots (external URLs + internal 3D TOC page jumps) */}
          {access === 'free' && linkHotspots.length > 0 && (
            <div
              style={{ touchAction: 'none' }}
              className="absolute inset-0 pointer-events-none z-[6] overflow-hidden"
            >
              {linkHotspots.map((link) => {
                const style: React.CSSProperties = {
                  left: `${link.leftPct.toFixed(3)}%`,
                  top: `${link.topPct.toFixed(3)}%`,
                  width: `${link.widthPct.toFixed(3)}%`,
                  height: `${link.heightPct.toFixed(3)}%`,
                  pointerEvents: disableInteractiveOverlays ? 'none' : 'auto',
                  touchAction: 'none',
                };
                if (link.url) {
                  return (
                    <a
                      key={link.key}
                      data-oms-interactive-overlay="link"
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={link.tooltip}
                      aria-label={`Open link: ${link.tooltip}`}
                      style={style}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                      className="oms-pdf-link-hotspot absolute"
                    />
                  );
                }
                if (link.targetPage !== undefined) {
                  const destPage = link.targetPage;
                  return (
                    <button
                      key={link.key}
                      data-oms-interactive-overlay="link"
                      type="button"
                      title={link.tooltip}
                      aria-label={link.tooltip}
                      style={style}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onInternalLinkJump?.(destPage);
                      }}
                      className="oms-pdf-link-hotspot absolute p-0 m-0"
                    />
                  );
                }
                return null;
              })}
            </div>
          )}

          {/* Interactive Clean YouTube Video Hotspots (1:1 aligned, CSS auto-scaled for small boxes, hidden on Paid restricted pages & unmounted mid-flip) */}
          {access === 'free' &&
            !isFlipping &&
            Array.isArray(videoHotspots) &&
            videoHotspots.length > 0 && (
              <div
                style={{ touchAction: 'none' }}
                className="absolute inset-0 pointer-events-none z-[7] overflow-hidden"
              >
                {videoHotspots
                  .filter((h) => h.page === pageNumber)
                  .map((hotspot) => (
                    <CleanYouTubeHotspot
                      key={`${hotspot.id}-${pageNumber}`}
                      hotspot={hotspot}
                      disablePointerEvents={disableInteractiveOverlays}
                      onPlayingStateChange={onVideoPlayingChange}
                    />
                  ))}
              </div>
            )}

          {rendering && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#faf9f6]/55 pointer-events-none">
              <div className="w-5 h-5 border-2 border-[#1c1917]/20 border-t-[#1c1917] rounded-full animate-spin" />
            </div>
          )}

          {renderError && !rendering && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#faf9f6] text-[#57534e]">
              <AlertCircle className="w-6 h-6 mb-2 text-[#9f1239]" />
              <p className="text-xs">{renderError}</p>
            </div>
          )}

          {access === 'blur' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-5 sm:p-7 bg-[#14161c]/34 backdrop-blur-[2px]">
              <div className="w-full max-w-[278px] bg-[#fbf9f5]/96 border border-[#e7e2d9] shadow-xl p-5 sm:p-6 text-center text-[#1c1917]">
                <div className="w-10 h-10 rounded-full bg-[#1c1917] text-[#fbf9f5] flex items-center justify-center mx-auto mb-3">
                  <Lock className="w-4 h-4" />
                </div>
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#78716c] mb-1">
                  Page {pageNumber} · Premium Preview
                </p>
                <h4 className="font-display text-lg sm:text-xl leading-tight mb-2">
                  Unlock Full Edition
                </h4>
                <p className="text-xs text-[#57534e] leading-relaxed mb-4">
                  This page is shown as a low-resolution preview. Contact us to read the crisp full
                  edition.
                </p>
                {onContactUnlock && (
                  <button
                    type="button"
                    onClick={onContactUnlock}
                    className="w-full px-4 py-2.5 bg-[#1c1917] text-[#fbf9f5] text-xs font-medium tracking-wide hover:bg-[#322d29] transition-colors cursor-pointer"
                  >
                    Unlock Full Access
                  </button>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Draws a cached offscreen bitmap immediately onto a 3D flip leaf face (zero re-fetch flash).
 */
function CachedLeafFace({
  bitmap,
  pageNumber,
  access,
  fallbackWidth,
  aspectRatio,
}: {
  bitmap: CachedPageBitmap | undefined;
  pageNumber: number | null;
  access: BrochurePageAccess;
  fallbackWidth: number;
  aspectRatio: number;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !bitmap || access === 'hard-locked') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.width = bitmap.canvas.width;
    canvas.height = bitmap.canvas.height;
    ctx.drawImage(bitmap.canvas, 0, 0);
  }, [bitmap, access]);

  if (pageNumber === null) {
    return (
      <div
        className="w-full h-full bg-[#f5f2eb]"
        style={{ width: `${fallbackWidth}px`, aspectRatio: `${aspectRatio}` }}
      />
    );
  }

  if (access === 'hard-locked') {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-[#ede8de] text-[#1c1917]">
        <Lock className="w-6 h-6 opacity-60 mb-1.5" />
        <span className="font-mono text-[10px] uppercase tracking-wider opacity-60">
          Page {pageNumber}
        </span>
      </div>
    );
  }

  if (!bitmap) {
    return (
      <div className="w-full h-full bg-[#faf9f6] flex items-center justify-center">
        <span className="font-mono text-[11px] text-[#78716c]/50 tabular-nums">{pageNumber}</span>
      </div>
    );
  }

  return (
    <canvas
      ref={ref}
      draggable={false}
      onDragStart={(e) => e.preventDefault()}
      className={`w-full h-full block select-none ${
        access === 'blur' ? 'blur-md scale-[1.06] opacity-90' : ''
      }`}
    />
  );
}

interface ThumbnailTileProps {
  pdfDoc: PDFDocumentProxy | null;
  pageNumber: number;
  aspectRatio: number;
  access: BrochurePageAccess;
  isCurrent: boolean;
  onSelect: () => void;
}

function ThumbnailTile({
  pdfDoc,
  pageNumber,
  aspectRatio,
  access,
  isCurrent,
  onSelect,
}: ThumbnailTileProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    // Hard-locked pages MUST NEVER call pdfDoc.getPage()
    if (!pdfDoc || access === 'hard-locked') {
      setLoaded(true);
      return;
    }
    let cancelled = false;
    let task: ReturnType<Awaited<ReturnType<PDFDocumentProxy['getPage']>>['render']> | null = null;
    setLoaded(false);

    pdfDoc
      .getPage(pageNumber)
      .then((page) => {
        if (cancelled) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        if (access === 'blur') {
          // Paid preview pages stay ultra-low-res to protect content
          const lowVp = page.getViewport({ scale: 0.12 });
          canvas.width = Math.max(18, Math.floor(lowVp.width));
          canvas.height = Math.max(24, Math.floor(lowVp.height));
          ctx.fillStyle = '#faf9f7';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          task = page.render({ canvasContext: ctx, canvas, viewport: lowVp });
          return task.promise.then(() => {
            if (!cancelled) setLoaded(true);
          });
        }

        // High-resolution crisp thumbnail rendering (0.65 * devicePixelRatio, capped for huge canvases)
        const base = page.getViewport({ scale: 1 });
        const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2);
        const rawScale = 0.65 * dpr;
        const maxSideScale = 1280 / Math.max(1, base.width, base.height);
        const scale = Math.min(rawScale, maxSideScale);
        const vp = page.getViewport({ scale });
        canvas.width = Math.max(1, Math.floor(vp.width));
        canvas.height = Math.max(1, Math.floor(vp.height));
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        task = page.render({ canvasContext: ctx, canvas, viewport: vp });
        return task.promise.then(() => {
          if (!cancelled) setLoaded(true);
        });
      })
      .catch(() => {
        if (!cancelled) setLoaded(true);
      });

    return () => {
      cancelled = true;
      try {
        task?.cancel();
      } catch {
        // ignore
      }
    };
  }, [pdfDoc, pageNumber, access]);

  const safeTileAspect = Math.max(0.55, Math.min(1.5, aspectRatio || 0.707));

  return (
    <button
      type="button"
      onClick={onSelect}
      className="group flex flex-col items-center gap-2.5 p-2 rounded-sm focus-visible:outline-none cursor-pointer transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:scale-[1.03]"
    >
      <div
        style={{ aspectRatio: `${safeTileAspect}` }}
        className={`relative w-full overflow-hidden flex items-center justify-center bg-[#f5f2eb] transition-shadow duration-200 ${
          isCurrent
            ? 'ring-2 ring-amber-300 shadow-[0_0_0_4px_rgba(252,211,77,0.18),0_14px_30px_-8px_rgba(0,0,0,0.8)]'
            : 'ring-1 ring-white/12 shadow-[0_10px_24px_-10px_rgba(0,0,0,0.72)] group-hover:shadow-[0_18px_36px_-10px_rgba(0,0,0,0.88)] group-hover:ring-white/30'
        }`}
      >
        {access === 'hard-locked' ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 bg-gradient-to-b from-[#2c303a] to-[#1f222a] text-[#f5f2eb]/75">
            <Lock className="w-4 h-4 text-amber-200/80" />
            <span className="font-mono text-[9px] uppercase tracking-[0.14em]">Locked</span>
          </div>
        ) : (
          <>
            <canvas
              ref={canvasRef}
              draggable={false}
              onDragStart={(e) => e.preventDefault()}
              className={`w-full h-full block object-cover transition-opacity duration-300 ${
                loaded ? 'opacity-100' : 'opacity-0'
              } ${access === 'blur' ? 'blur-md scale-[1.08]' : ''}`}
            />
            {!loaded && (
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-br from-[#ede9e0] to-[#dfd9cd] animate-pulse"
              />
            )}
            {access === 'blur' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-[#14161c]/40 backdrop-blur-[1px] text-[#f5f2eb]">
                <Lock className="w-3.5 h-3.5 text-amber-200" />
                <span className="font-mono text-[9px] uppercase tracking-[0.14em]">Preview</span>
              </div>
            )}
          </>
        )}
      </div>
      <span
        className={`px-2 py-0.5 rounded-full font-mono text-[10px] tabular-nums tracking-wide transition-colors ${
          isCurrent
            ? 'bg-amber-300 text-[#1c1917] font-semibold'
            : 'bg-white/8 text-[#f5f2eb]/75 group-hover:bg-white/15 group-hover:text-white'
        }`}
      >
        {pageNumber}
      </span>
    </button>
  );
}

export function IssuuFlipbookReader({
  brochure,
  localFile = null,
  initialPage = 1,
  onClose,
  onContactUnlock,
  onPageChange,
  allowAdminBypass = false,
  visitorLabel,
}: IssuuFlipbookReaderProps) {
  const { settings, seoSocial } = useOms();
  const shareCardLogo = useMemo(
    () => resolveSlotLogoInfo(settings?.theme, 'shareCards'),
    [settings?.theme]
  );
  const shareCardBrandName =
    seoSocial?.localBusinessSchema?.businessName?.trim() || 'One More Scoop';

  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const spreadWrapperRef = useRef<HTMLDivElement | null>(null);
  const backdropBtnRef = useRef<HTMLDivElement | null>(null);
  const shareBtnRef = useRef<HTMLDivElement | null>(null);
  const mobileMoreBtnRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const pageCacheRef = useRef<Map<number, CachedPageBitmap>>(new Map());
  const flipRafRef = useRef<number | null>(null);
  const activeFlipTargetRef = useRef<number | null>(null);

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [detectedTotalPages, setDetectedTotalPages] = useState<number>(
    Math.max(1, brochure.totalPages || 1)
  );
  const [pageAspectRatio, setPageAspectRatio] = useState<number>(0.707);
  const [loadingPdf, setLoadingPdf] = useState<boolean>(true);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState<number>(0);

  // Pure orientation-based mode: portrait (innerHeight > innerWidth) = 1-page; landscape (innerWidth >= innerHeight) = 2-page spread
  const [isNarrowPortrait, setIsNarrowPortrait] = useState<boolean>(() =>
    detectSinglePageOrientation()
  );
  const [viewMode, setViewMode] = useState<'spread' | 'single'>(() =>
    detectSinglePageOrientation() ? 'single' : 'spread'
  );
  const [stageWidth, setStageWidth] = useState<number>(960);
  const [stageHeight, setStageHeight] = useState<number>(640);

  const [spreadIndex, setSpreadIndex] = useState<number>(0);
  const [hasAppliedInitialPage, setHasAppliedInitialPage] = useState<boolean>(false);
  const [pageJumpInput, setPageJumpInput] = useState<string>('1');
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const panRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const zoomRef = useRef<number>(1);
  const velocityRef = useRef<{ vx: number; vy: number }>({ vx: 0, vy: 0 });
  const panSamplesRef = useRef<Array<{ x: number; y: number; t: number }>>([]);
  const inertiaRafRef = useRef<number | null>(null);
  const dragMoveRafRef = useRef<number | null>(null);
  const pendingPanDragRef = useRef<{ x: number; y: number } | null>(null);
  const [isScrubbing, setIsScrubbing] = useState<boolean>(false);

  // Silent 3D page-fold / curl animation state
  const [flipState, setFlipState] = useState<FlipState | null>(null);

  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => Boolean(getFullscreenElement()));
  const userExitedFsRef = useRef<boolean>(false);
  const [fsHeaderVisible, setFsHeaderVisible] = useState<boolean>(true);
  const fsHideTimerRef = useRef<number | null>(null);
  useBodyScrollLock();
  const [autoHideBottomBar, setAutoHideBottomBar] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem('reader_autohide_bottom_bar') === 'true';
    } catch {
      return false;
    }
  });
  const [bottomBarVisible, setBottomBarVisible] = useState<boolean>(true);
  const bottomHideTimerRef = useRef<number | null>(null);
  const [arrowsVisible, setArrowsVisible] = useState<boolean>(true);
  const [playingVideoIds, setPlayingVideoIds] = useState<Set<string>>(() => new Set());
  const isVideoPlaying = playingVideoIds.size > 0;
  const handleVideoPlayingChange = useCallback((hotspotId: string, playing: boolean) => {
    setPlayingVideoIds((prev) => {
      const has = prev.has(hotspotId);
      if (playing && has) return prev;
      if (!playing && !has) return prev;
      const next = new Set(prev);
      if (playing) next.add(hotspotId);
      else next.delete(hotspotId);
      return next;
    });
  }, []);
  const arrowsHideTimerRef = useRef<number | null>(null);
  const [debouncedStageSize, setDebouncedStageSize] = useState<{ w: number; h: number }>({
    w: 960,
    h: 640,
  });
  const [thumbnailGridOpen, setThumbnailGridOpen] = useState<boolean>(false);
  const [thumbBatchIndex, setThumbBatchIndex] = useState<number>(0);
  const thumbScrollRef = useRef<HTMLDivElement | null>(null);
  const [accessibleMode, setAccessibleMode] = useState<boolean>(false);
  const [accessibleDataMap, setAccessibleDataMap] = useState<Record<number, AccessiblePageData>>({});
  const [accessibleLoading, setAccessibleLoading] = useState<boolean>(false);
  const [adminFullView, setAdminFullView] = useState<boolean>(false);

  // Floating Search bar state (indexes FREE pages only)
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchMatches, setSearchMatches] = useState<number[]>([]);
  const [searchMatchIdx, setSearchMatchIdx] = useState<number>(0);
  const [searchingPdf, setSearchingPdf] = useState<boolean>(false);
  const textCacheRef = useRef<Record<number, string>>({});

  // Share popover state
  const [shareOpen, setShareOpen] = useState<boolean>(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState<boolean>(false);
  const [shareStartAtPage, setShareStartAtPage] = useState<boolean>(true);
  const [shareCopied, setShareCopied] = useState<boolean>(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  // AI Hindi & English Audio Book Narrator state
  const [audioBookOpen, setAudioBookOpen] = useState<boolean>(false);
  const [audioBookSpeaking, setAudioBookSpeaking] = useState<boolean>(false);
  const handleCloseAudioBook = useCallback(() => {
    setAudioBookOpen(false);
    setAudioBookSpeaking(false);
  }, []);

  // Editorial Snip & Share Scissors tool + 3x Crystal Magic Loupe Lens state
  const [snipToolOpen, setSnipToolOpen] = useState<boolean>(false);
  const [loupeActive, setLoupeActive] = useState<boolean>(false);
  const handleCloseSnipTool = useCallback(() => setSnipToolOpen(false), []);

  // Hardened anti-piracy state
  const [privacyVeilActive, setPrivacyVeilActive] = useState<boolean>(false);
  const [securityNotice, setSecurityNotice] = useState<string | null>(null);
  const securityNoticeTimer = useRef<number | null>(null);

  // Reading Backdrop state + one-click localStorage Lock
  const initialBackdrop = useMemo(() => loadReaderBackdropPrefs(), []);
  const [backdropColor, setBackdropColor] = useState<string>(initialBackdrop.color);
  const [backdropLocked, setBackdropLocked] = useState<boolean>(initialBackdrop.locked);
  const [paletteOpen, setPaletteOpen] = useState<boolean>(false);
  const [customHexInput, setCustomHexInput] = useState<string>(initialBackdrop.color);

  // Pointer drag state for panning (when zoomed > 1) and interactive page curl (when zoom <= 1)
  const pointerRef = useRef<{
    startX: number;
    startY: number;
    panX: number;
    panY: number;
    active: boolean;
    pointerId: number;
    mode: 'idle' | 'pan' | 'curl';
    startedOnRightHalf: boolean;
    direction: 'next' | 'prev' | null;
    progress: number;
    lastDx: number;
    lastDy: number;
    downTime: number;
    pointerType: string;
  }>({
    startX: 0,
    startY: 0,
    panX: 0,
    panY: 0,
    active: false,
    pointerId: -1,
    mode: 'idle',
    startedOnRightHalf: true,
    direction: null,
    progress: 0,
    lastDx: 0,
    lastDy: 0,
    downTime: 0,
    pointerType: 'mouse',
  });

  // Multi-touch Pinch-to-Zoom & Double-Tap state
  const activeTouchesRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{
    active: boolean;
    initialDist: number;
    initialZoom: number;
    baseCx: number;
    baseCy: number;
    anchorLocalX: number;
    anchorLocalY: number;
  }>({
    active: false,
    initialDist: 1,
    initialZoom: 1,
    baseCx: 0,
    baseCy: 0,
    anchorLocalX: 0,
    anchorLocalY: 0,
  });
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const lastPinchEndTimeRef = useRef<number>(0);
  const [activeTouchCount, setActiveTouchCount] = useState<number>(0);
  const [isPinching, setIsPinching] = useState<boolean>(false);
  const pinchPassthrough = activeTouchCount >= 2 || isPinching;
  const [doubleTapAnimating, setDoubleTapAnimating] = useState<boolean>(false);
  const doubleTapTimerRef = useRef<number | null>(null);
  const lastReportedPageRef = useRef<string>('');

  const accessType = getEffectiveAccessType(brochure);
  const effectiveAdminBypass = allowAdminBypass && adminFullView;
  const isPaidProtected = accessType === 'PAID' && !effectiveAdminBypass;
  const canDownloadFree = accessType === 'FREE' && Boolean(brochure.allowDownload);
  const showWatermark =
    !effectiveAdminBypass &&
    isDynamicWatermarkActive(brochure) &&
    (accessType === 'PAID' || brochure.watermarkEnabled);
  const wmKey = showWatermark
    ? formatWatermarkStamp(visitorLabel || `${brochure.title.slice(0, 18)}`)
    : '';

  const isSinglePagePdf = detectedTotalPages <= 1;
  const effectiveSingleMode = isSinglePagePdf || isNarrowPortrait || viewMode === 'single';
  const spreads = useMemo(
    () => buildSpreads(detectedTotalPages, effectiveSingleMode),
    [detectedTotalPages, effectiveSingleMode]
  );

  const safeSpreadIndex = Math.min(Math.max(0, spreadIndex), Math.max(0, spreads.length - 1));
  const currentSpread = spreads[safeSpreadIndex] || { left: null, right: 1, label: '1' };
  const primaryPageNumber = currentSpread.left ?? currentSpread.right ?? 1;

  // Exact positioning flags:
  // - 1-page PDF or single-page mode: single centered page
  // - Cover (Page 1) in 2-page mode: centered single page (`margin: 0 auto`)
  // - Last page when total pages is EVEN in 2-page mode: left side of spread, right half empty
  // - Normal interior spread: flush 0px-gap 2-page spread
  const isTwoPageLayout = !effectiveSingleMode && !isSinglePagePdf;
  const isCenteredCover = isTwoPageLayout && currentSpread.left === null && currentSpread.right === 1;
  const isEvenLastSpread =
    isTwoPageLayout && currentSpread.left !== null && currentSpread.right === null;
  const isDualSpreadVisible =
    isTwoPageLayout && currentSpread.left !== null && currentSpread.right !== null;

  const canGoPrev = !isSinglePagePdf && safeSpreadIndex > 0;
  const canGoNext = !isSinglePagePdf && safeSpreadIndex < spreads.length - 1;

  const isLightBackdrop = isLightHexColor(backdropColor);
  const watermarkText = useMemo(
    () => formatWatermarkStamp(visitorLabel || `${brochure.title.slice(0, 18)}`),
    [visitorLabel, brochure.title]
  );

  // Compute fitted page width & displayed spread footprint for clamping (supports compact landscape phones like 640x360)
  const availWidth = Math.max(240, stageWidth - (isTwoPageLayout ? 104 : 48));
  const availHeight = Math.max(180, stageHeight - 88);
  const safeAspect = Math.max(0.45, Math.min(1.6, pageAspectRatio || 0.707));
  const heightConstrainedWidth = availHeight * safeAspect;
  const widthConstrainedPage = isTwoPageLayout ? availWidth / 2 : availWidth;
  const basePageWidth = Math.max(
    120,
    Math.min(isTwoPageLayout ? 560 : 680, Math.min(heightConstrainedWidth, widthConstrainedPage))
  );

  const displayedPageWidth = Math.max(120, Math.round(basePageWidth * zoom));
  const displayedPageHeight = displayedPageWidth / safeAspect;
  const displayedContentWidth =
    isDualSpreadVisible || isEvenLastSpread ? displayedPageWidth * 2 : displayedPageWidth;

  const clampPan = useCallback(
    (x: number, y: number, nextZoom = zoom) => {
      const nextPageW = Math.max(120, Math.round(basePageWidth * nextZoom));
      const nextPageH = nextPageW / safeAspect;
      const nextContentW =
        isDualSpreadVisible || isEvenLastSpread ? nextPageW * 2 : nextPageW;
      return clampPanToViewport(x, y, nextContentW, nextPageH, stageWidth, stageHeight);
    },
    [zoom, basePageWidth, safeAspect, isDualSpreadVisible, isEvenLastSpread, stageWidth, stageHeight]
  );

  const triggerSecurityNotice = useCallback((msg: string) => {
    setSecurityNotice(msg);
    if (securityNoticeTimer.current) {
      window.clearTimeout(securityNoticeTimer.current);
    }
    securityNoticeTimer.current = window.setTimeout(() => {
      setSecurityNotice(null);
    }, 3200);
  }, []);

  const cancelFlipAnimation = useCallback(() => {
    if (flipRafRef.current !== null) {
      window.cancelAnimationFrame(flipRafRef.current);
      flipRafRef.current = null;
    }
  }, []);

  // Keep live GPU refs aligned with React zoom/pan state
  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);
  useEffect(() => {
    panRef.current = pan;
  }, [pan]);

  const applyGpuTransform = useCallback((x: number, y: number, z: number) => {
    panRef.current = { x, y };
    const el = spreadWrapperRef.current;
    if (el) {
      el.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${z})`;
    }
  }, []);

  const stopInertia = useCallback(() => {
    if (inertiaRafRef.current !== null) {
      window.cancelAnimationFrame(inertiaRafRef.current);
      inertiaRafRef.current = null;
    }
    if (dragMoveRafRef.current !== null) {
      window.cancelAnimationFrame(dragMoveRafRef.current);
      dragMoveRafRef.current = null;
    }
    pendingPanDragRef.current = null;
    velocityRef.current = { vx: 0, vy: 0 };
    panSamplesRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      cancelFlipAnimation();
      stopInertia();
      if (securityNoticeTimer.current) {
        window.clearTimeout(securityNoticeTimer.current);
      }
    };
  }, [cancelFlipAnimation, stopInertia]);

  const resetZoomAndPan = useCallback(() => {
    stopInertia();
    zoomRef.current = 1;
    applyGpuTransform(0, 0, 1);
    setZoom((z) => (z !== 1 ? 1 : z));
    setPan((p) => (p.x !== 0 || p.y !== 0 ? { x: 0, y: 0 } : p));
  }, [stopInertia, applyGpuTransform]);

  useEffect(() => {
    setPageJumpInput(String(primaryPageNumber));
  }, [primaryPageNumber]);

  // Clear cache when PDF document or watermark identity changes
  useEffect(() => {
    pageCacheRef.current.clear();
  }, [brochure.fileUrl, localFile, effectiveAdminBypass, wmKey]);

  // Load PDF document via localFile ArrayBuffer (instant Admin Studio preview) OR HTTP Byte-Range streaming
  useEffect(() => {
    let active = true;
    let task: ReturnType<typeof pdfjsLib.getDocument> | null = null;

    setLoadingPdf(true);
    setPdfError(null);
    setPdfDoc(null);
    setAccessibleDataMap({});
    textCacheRef.current = {};

    const startLoad = async () => {
      try {
        if (localFile) {
          const data = new Uint8Array(await localFile.arrayBuffer());
          if (!active) return;
          task = pdfjsLib.getDocument({
            data,
            useSystemFonts: true,
          });
        } else {
          if (!brochure.fileUrl) {
            setPdfError('No PDF file source available to preview.');
            setLoadingPdf(false);
            return;
          }
          task = pdfjsLib.getDocument({
            url: brochure.fileUrl,
            withCredentials: false,
            useSystemFonts: true,
            disableAutoFetch: true,
            disableStream: true,
            rangeChunkSize: 65536,
          });
        }

        const doc = await task.promise;
        if (!active) {
          task.destroy().catch(() => {});
          return;
        }
        setPdfDoc(doc);
        setDetectedTotalPages(Math.max(1, doc.numPages || brochure.totalPages || 1));
        setLoadingPdf(false);
      } catch (err: unknown) {
        if (!active) return;
        const message = err instanceof Error ? err.message : String(err);
        console.error('Flipbook PDF load error:', message);
        setPdfError(
          'Could not stream this PDF document. Verify the storage URL allows cross-origin (CORS) & HTTP Range requests, then retry.'
        );
        setLoadingPdf(false);
      }
    };

    void startLoad();

    return () => {
      active = false;
      if (task) task.destroy().catch(() => {});
    };
  }, [brochure.fileUrl, localFile, brochure.totalPages, reloadNonce]);

  // Background pre-rendering of previous spread (current-2, current-1) & next spread (current+2, current+3)
  useEffect(() => {
    if (!pdfDoc || loadingPdf) return;
    let cancelled = false;

    const pagesToPrefetch = new Set<number>();
    const prevSpread = spreads[safeSpreadIndex - 1];
    const nextSpread = spreads[safeSpreadIndex + 1];
    [prevSpread?.left, prevSpread?.right, nextSpread?.left, nextSpread?.right].forEach((p) => {
      if (typeof p === 'number' && p >= 1 && p <= detectedTotalPages) {
        pagesToPrefetch.add(p);
      }
    });

    const fitW = Math.max(200, Math.round(basePageWidth));
    const timer = window.setTimeout(async () => {
      for (const pageNum of pagesToPrefetch) {
        if (cancelled) break;
        const access = resolveBrochurePageAccess(
          { ...brochure, totalPages: detectedTotalPages },
          pageNum,
          effectiveAdminBypass
        );
        // Never prefetch hard-locked pages!
        if (access === 'hard-locked') continue;

        const existing = pageCacheRef.current.get(pageNum);
        if (
          existing &&
          existing.access === access &&
          existing.watermarkKey === wmKey &&
          Math.abs(existing.widthPx - fitW) <= 16
        ) {
          continue;
        }

        try {
          const bmp = await renderPdfPageOffscreen(
            pdfDoc,
            pageNum,
            access,
            fitW,
            showWatermark,
            watermarkText
          );
          if (cancelled) break;
          if (pageCacheRef.current.size >= MAX_CACHE_ENTRIES) {
            const oldestKey = pageCacheRef.current.keys().next().value;
            if (oldestKey !== undefined) pageCacheRef.current.delete(oldestKey);
          }
          pageCacheRef.current.set(pageNum, bmp);
        } catch {
          // ignore background prefetch failures silently
        }
      }
    }, 80);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    pdfDoc,
    loadingPdf,
    safeSpreadIndex,
    spreads,
    detectedTotalPages,
    basePageWidth,
    brochure,
    effectiveAdminBypass,
    showWatermark,
    watermarkText,
    wmKey,
  ]);

  // Apply deep-linked initialPage once PDF total pages are known
  useEffect(() => {
    if (loadingPdf || hasAppliedInitialPage) return;
    if (initialPage > 1) {
      const clamped = Math.max(1, Math.min(detectedTotalPages, Math.floor(initialPage)));
      setSpreadIndex(findSpreadIndexForPage(spreads, clamped));
    }
    setHasAppliedInitialPage(true);
  }, [loadingPdf, hasAppliedInitialPage, initialPage, detectedTotalPages, spreads]);

  // Hardened Anti-Piracy: blur reader on tab switch / window blur
  useEffect(() => {
    if (!isPaidProtected) {
      setPrivacyVeilActive(false);
      return;
    }

    const onWindowBlur = () => setPrivacyVeilActive(true);
    const onWindowFocus = () => setPrivacyVeilActive(false);
    const onVisibilityChange = () => setPrivacyVeilActive(document.hidden);

    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('focus', onWindowFocus);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('focus', onWindowFocus);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [isPaidProtected]);

  // Keep live refs for orientation changes so rotating portrait <-> landscape preserves the exact current page
  const primaryPageRef = useRef<number>(primaryPageNumber);
  const detectedTotalPagesRef = useRef<number>(detectedTotalPages);
  useEffect(() => {
    primaryPageRef.current = primaryPageNumber;
    detectedTotalPagesRef.current = detectedTotalPages;
  }, [primaryPageNumber, detectedTotalPages]);

  // Report live page changes to parent library (e.g., Continue Reading history persistence)
  useEffect(() => {
    if (!onPageChange || loadingPdf || pdfError || !hasAppliedInitialPage) return;
    const key = `${brochure.id}:${primaryPageNumber}:${detectedTotalPages}`;
    if (lastReportedPageRef.current === key) return;
    lastReportedPageRef.current = key;
    onPageChange(primaryPageNumber, detectedTotalPages);
  }, [onPageChange, loadingPdf, pdfError, hasAppliedInitialPage, brochure.id, primaryPageNumber, detectedTotalPages]);

  // Cleanup double-tap animation timer on unmount
  useEffect(() => {
    return () => {
      if (doubleTapTimerRef.current !== null) {
        window.clearTimeout(doubleTapTimerRef.current);
      }
    };
  }, []);

  // Auto-orientation & stage size tracking (portrait 1-page <-> landscape 2-page spread, preserving current page)
  useEffect(() => {
    const updateSize = () => {
      const nextSingle = detectSinglePageOrientation();
      setIsNarrowPortrait((prevSingle) => {
        if (prevSingle !== nextSingle) {
          const savedPage = primaryPageRef.current;
          const nextSpreads = buildSpreads(detectedTotalPagesRef.current, nextSingle);
          cancelFlipAnimation();
          setFlipState(null);
          setViewMode(nextSingle ? 'single' : 'spread');
          setSpreadIndex(findSpreadIndexForPage(nextSpreads, savedPage));
          resetZoomAndPan();
        }
        return nextSingle;
      });
      if (stageRef.current) {
        setStageWidth(stageRef.current.clientWidth || window.innerWidth);
        setStageHeight(stageRef.current.clientHeight || window.innerHeight - 112);
      }
    };
    const restoreReaderFocus = () => {
      const active = document.activeElement as HTMLElement | null;
      const tag = active?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || active?.isContentEditable) {
        return;
      }
      containerRef.current?.focus({ preventScroll: true });
    };

    const handleResize = () => {
      updateSize();
      restoreReaderFocus();
    };

    let rotateRafId: number | null = null;
    const handleOrientation = () => {
      updateSize();
      restoreReaderFocus();
      if (rotateRafId !== null) window.cancelAnimationFrame(rotateRafId);
      // Re-measure one frame later so mobile/tablet browsers supply settled post-rotation dimensions
      rotateRafId = window.requestAnimationFrame(() => {
        rotateRafId = null;
        updateSize();
        restoreReaderFocus();
      });
    };

    updateSize();
    restoreReaderFocus();
    const screenOrientation =
      typeof window !== 'undefined' ? window.screen?.orientation : undefined;
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleOrientation);
    screenOrientation?.addEventListener?.('change', handleOrientation);
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateSize) : null;
    if (observer && stageRef.current) {
      observer.observe(stageRef.current);
    }
    return () => {
      if (rotateRafId !== null) window.cancelAnimationFrame(rotateRafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleOrientation);
      screenOrientation?.removeEventListener?.('change', handleOrientation);
      observer?.disconnect();
    };
  }, [cancelFlipAnimation, resetZoomAndPan]);

  // Auto-open the Thumbnail Grid on the batch containing the currently open page
  useEffect(() => {
    if (thumbnailGridOpen) {
      setThumbBatchIndex(Math.floor(Math.max(0, primaryPageRef.current - 1) / THUMBNAIL_BATCH_SIZE));
    }
  }, [thumbnailGridOpen]);

  // Auto-hide side navigation arrows (< and >) after 4.5s of mouse/touch inactivity
  const clearArrowsTimer = useCallback(() => {
    if (arrowsHideTimerRef.current !== null) {
      window.clearTimeout(arrowsHideTimerRef.current);
      arrowsHideTimerRef.current = null;
    }
  }, []);

  const revealArrowsWithIdleTimer = useCallback(() => {
    setArrowsVisible(true);
    clearArrowsTimer();
    arrowsHideTimerRef.current = window.setTimeout(() => {
      setArrowsVisible(false);
    }, ARROWS_IDLE_HIDE_MS);
  }, [clearArrowsTimer]);

  useEffect(() => {
    revealArrowsWithIdleTimer();
    window.addEventListener('mousemove', revealArrowsWithIdleTimer, { passive: true });
    window.addEventListener('pointerdown', revealArrowsWithIdleTimer, { passive: true });
    window.addEventListener('touchstart', revealArrowsWithIdleTimer, { passive: true });
    window.addEventListener('keydown', revealArrowsWithIdleTimer, { passive: true });
    return () => {
      clearArrowsTimer();
      window.removeEventListener('mousemove', revealArrowsWithIdleTimer);
      window.removeEventListener('pointerdown', revealArrowsWithIdleTimer);
      window.removeEventListener('touchstart', revealArrowsWithIdleTimer);
      window.removeEventListener('keydown', revealArrowsWithIdleTimer);
    };
  }, [revealArrowsWithIdleTimer, clearArrowsTimer]);

  /**
   * Silent 3D page-fold / curl animator (320ms forward/back, 210ms snap back).
   * Always clears pending RAF cleanly before starting a new turn.
   */
  const runFlipAnimation = useCallback(
    (
      direction: 'next' | 'prev',
      fromIdx: number,
      toIdx: number,
      startProgress: number,
      targetProgress: 0 | 1,
      durationMs: number
    ) => {
      cancelFlipAnimation();
      activeFlipTargetRef.current = targetProgress === 1 ? toIdx : null;
      const startTime = performance.now();
      const phase: FlipState['phase'] = targetProgress === 1 ? 'animating' : 'snapping';

      const step = (now: number) => {
        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / Math.max(80, durationMs));
        // Silky cubic-bezier(0.22, 1, 0.36, 1) curve matching CSS cover-to-spread glide
        const eased = easeBookBezier(t);
        const progress = startProgress + (targetProgress - startProgress) * eased;

        if (t >= 1) {
          flipRafRef.current = null;
          activeFlipTargetRef.current = null;
          setFlipState(null);
          if (targetProgress === 1) {
            setSpreadIndex(toIdx);
          }
          return;
        }

        setFlipState({
          phase,
          direction,
          fromSpreadIndex: fromIdx,
          toSpreadIndex: toIdx,
          progress,
        });
        flipRafRef.current = window.requestAnimationFrame(step);
      };

      // Paint first frame immediately so arrows/keyboard feel instantaneous
      setFlipState({
        phase,
        direction,
        fromSpreadIndex: fromIdx,
        toSpreadIndex: toIdx,
        progress: startProgress,
      });
      flipRafRef.current = window.requestAnimationFrame(step);
    },
    [cancelFlipAnimation]
  );

  /**
   * Single unified entry point for ALL page-turn triggers:
   * side arrows (< >), keyboard (ArrowLeft / ArrowRight), and mouse/touch drag.
   * Resets zoom/pan immediately before playing the silent 320ms 3D curl animation.
   */
  const triggerAnimatedPageTurn = useCallback(
    (direction: 'next' | 'prev', initialProgress = 0, customFromIdx?: number) => {
      // If a previous turn is mid-flight, settle it synchronously so rapid clicks never freeze
      const baseIdx =
        customFromIdx !== undefined
          ? customFromIdx
          : activeFlipTargetRef.current !== null
            ? activeFlipTargetRef.current
            : safeSpreadIndex;

      if (activeFlipTargetRef.current !== null && customFromIdx === undefined) {
        cancelFlipAnimation();
        setSpreadIndex(activeFlipTargetRef.current);
        activeFlipTargetRef.current = null;
      }

      const targetSpreadIdx = direction === 'next' ? baseIdx + 1 : baseIdx - 1;
      if (targetSpreadIdx < 0 || targetSpreadIdx >= spreads.length) return;
      if (targetSpreadIdx === baseIdx) return;

      // Always reset zoom/pan cleanly when turning pages (including from zoomed arrow/keyboard triggers)
      resetZoomAndPan();

      // Skip 3D curl while in Accessible Text view or during loading
      if (accessibleMode || loadingPdf || pdfError) {
        setFlipState(null);
        setSpreadIndex(targetSpreadIdx);
        return;
      }

      const clampedStart = Math.max(0, Math.min(0.95, initialProgress));
      const durationMs =
        clampedStart > 0
          ? Math.max(130, Math.round(FLIP_DURATION_MS * (1 - clampedStart)))
          : FLIP_DURATION_MS;

      runFlipAnimation(direction, baseIdx, targetSpreadIdx, clampedStart, 1, durationMs);
    },
    [
      safeSpreadIndex,
      spreads.length,
      cancelFlipAnimation,
      resetZoomAndPan,
      accessibleMode,
      loadingPdf,
      pdfError,
      runFlipAnimation,
    ]
  );

  const goPrev = useCallback(() => {
    if (!canGoPrev && activeFlipTargetRef.current === null) return;
    triggerAnimatedPageTurn('prev');
  }, [canGoPrev, triggerAnimatedPageTurn]);

  const goNext = useCallback(() => {
    if (!canGoNext && activeFlipTargetRef.current === null) return;
    triggerAnimatedPageTurn('next');
  }, [canGoNext, triggerAnimatedPageTurn]);

  const jumpToPage = useCallback(
    (target: number) => {
      const clamped = Math.max(1, Math.min(detectedTotalPages, Math.floor(target)));
      const nextIdx = findSpreadIndexForPage(spreads, clamped);
      if (nextIdx === safeSpreadIndex) return;
      resetZoomAndPan();
      setSpreadIndex(nextIdx);
    },
    [detectedTotalPages, spreads, safeSpreadIndex, resetZoomAndPan]
  );

  // Smooth 3D page-turn jump used by internal PDF hyperlink destinations (e.g., Table of Contents / Index)
  const flipToPage = useCallback(
    (target: number) => {
      const clamped = Math.max(1, Math.min(detectedTotalPages, Math.floor(target)));
      const nextIdx = findSpreadIndexForPage(spreads, clamped);
      if (nextIdx === safeSpreadIndex) return;
      resetZoomAndPan();
      if (accessibleMode || loadingPdf || pdfError) {
        setFlipState(null);
        setSpreadIndex(nextIdx);
        return;
      }
      const direction: 'next' | 'prev' = nextIdx > safeSpreadIndex ? 'next' : 'prev';
      runFlipAnimation(direction, safeSpreadIndex, nextIdx, 0, 1, FLIP_DURATION_MS);
    },
    [
      detectedTotalPages,
      spreads,
      safeSpreadIndex,
      resetZoomAndPan,
      accessibleMode,
      loadingPdf,
      pdfError,
      runFlipAnimation,
    ]
  );

  const handleToggleViewMode = useCallback(() => {
    const currentPage = primaryPageNumber;
    const nextMode = viewMode === 'spread' ? 'single' : 'spread';
    cancelFlipAnimation();
    setFlipState(null);
    setViewMode(nextMode);
    const nextSpreads = buildSpreads(detectedTotalPages, nextMode === 'single');
    setSpreadIndex(findSpreadIndexForPage(nextSpreads, currentPage));
    resetZoomAndPan();
  }, [primaryPageNumber, viewMode, detectedTotalPages, resetZoomAndPan, cancelFlipAnimation]);

  // Focus search input when toggled open
  useEffect(() => {
    if (searchOpen) {
      window.setTimeout(() => searchInputRef.current?.focus(), 40);
    }
  }, [searchOpen]);

  // Run search strictly across accessible 'free' pages only
  const handleRunSearch = useCallback(
    async (rawQuery: string) => {
      const q = rawQuery.trim().toLowerCase();
      if (!q || !pdfDoc) {
        setSearchMatches([]);
        setSearchMatchIdx(0);
        return;
      }

      setSearchingPdf(true);
      const matches: number[] = [];
      try {
        for (let p = 1; p <= detectedTotalPages; p++) {
          const access = resolveBrochurePageAccess(
            { ...brochure, totalPages: detectedTotalPages },
            p,
            effectiveAdminBypass
          );
          if (access !== 'free') continue;

          let text = textCacheRef.current[p];
          if (text === undefined) {
            const page = await pdfDoc.getPage(p);
            const tc = await page.getTextContent();
            text = tc.items
              .map((item) => ('str' in item ? item.str : ''))
              .join(' ')
              .toLowerCase();
            textCacheRef.current[p] = text;
          }
          if (text.includes(q)) {
            matches.push(p);
          }
        }
        setSearchMatches(matches);
        setSearchMatchIdx(0);
        if (matches.length > 0) {
          jumpToPage(matches[0]);
        }
      } finally {
        setSearchingPdf(false);
      }
    },
    [pdfDoc, detectedTotalPages, brochure, effectiveAdminBypass, jumpToPage]
  );

  const cycleSearchMatch = (delta: number) => {
    if (searchMatches.length === 0) return;
    const nextIdx = (searchMatchIdx + delta + searchMatches.length) % searchMatches.length;
    setSearchMatchIdx(nextIdx);
    jumpToPage(searchMatches[nextIdx]);
  };

  // Smooth mouse scroll wheel zooming synced with zoom slider + automatic boundary re-clamp
  const handleStageWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      if (accessibleMode || thumbnailGridOpen) return;
      e.preventDefault();
      stopInertia();
      const step = e.deltaY < 0 ? 0.15 : -0.15;
      setZoom((prev) => {
        const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number((prev + step).toFixed(2))));
        zoomRef.current = next;
        if (next <= 1) {
          applyGpuTransform(0, 0, next);
          setPan({ x: 0, y: 0 });
        } else {
          const clamped = clampPan(panRef.current.x, panRef.current.y, next);
          applyGpuTransform(clamped.x, clamped.y, next);
          setPan(clamped);
        }
        return next;
      });
    },
    [accessibleMode, thumbnailGridOpen, clampPan, stopInertia, applyGpuTransform]
  );

  const toggleDoubleTapZoom = useCallback(
    (clientX: number, clientY: number) => {
      stopInertia();
      if (doubleTapTimerRef.current !== null) {
        window.clearTimeout(doubleTapTimerRef.current);
      }
      setDoubleTapAnimating(true);
      doubleTapTimerRef.current = window.setTimeout(() => {
        setDoubleTapAnimating(false);
        doubleTapTimerRef.current = null;
      }, 240);

      const curZoom = zoomRef.current;
      const curPan = panRef.current;

      if (curZoom > 1.05) {
        zoomRef.current = 1;
        panRef.current = { x: 0, y: 0 };
        setZoom(1);
        setPan({ x: 0, y: 0 });
        return;
      }

      const rect = spreadWrapperRef.current?.getBoundingClientRect();
      const baseCx = rect ? rect.left + rect.width / 2 - curPan.x : window.innerWidth / 2;
      const baseCy = rect ? rect.top + rect.height / 2 - curPan.y : window.innerHeight / 2;
      const localX = (clientX - baseCx - curPan.x) / Math.max(0.1, curZoom);
      const localY = (clientY - baseCy - curPan.y) / Math.max(0.1, curZoom);
      const targetZoom = DOUBLE_TAP_ZOOM;
      const nextPanX = clientX - baseCx - localX * targetZoom;
      const nextPanY = clientY - baseCy - localY * targetZoom;
      const clamped = clampPan(nextPanX, nextPanY, targetZoom);
      zoomRef.current = targetZoom;
      panRef.current = clamped;
      setZoom(targetZoom);
      setPan(clamped);
    },
    [clampPan, stopInertia]
  );

  // Touch-only 3-step Adobe-style smart double-tap zoom: 1.0x -> 1.8x -> 2.8x -> 1.0x
  // Centers the tapped text region cleanly in the reading viewport with strict edge clamping.
  const cycleTouchDoubleTapZoom = useCallback(
    (clientX: number, clientY: number) => {
      stopInertia();
      if (doubleTapTimerRef.current !== null) {
        window.clearTimeout(doubleTapTimerRef.current);
      }
      setDoubleTapAnimating(true);
      doubleTapTimerRef.current = window.setTimeout(() => {
        setDoubleTapAnimating(false);
        doubleTapTimerRef.current = null;
      }, DOUBLE_TAP_ANIM_MS + 20);

      const curZoom = zoomRef.current;
      const curPan = panRef.current;

      // Tap 3 (from >= 2.5x): reset cleanly back to 1.0x
      if (curZoom >= 2.5) {
        zoomRef.current = 1;
        panRef.current = { x: 0, y: 0 };
        setZoom(1);
        setPan({ x: 0, y: 0 });
        return;
      }

      // Tap 1 (~1.0x) -> 1.8x | Tap 2 (~1.8x) -> 2.8x
      const targetZoom = curZoom < 1.35 ? TOUCH_DOUBLE_TAP_MID_ZOOM : TOUCH_DOUBLE_TAP_MAX_ZOOM;

      const spreadRect = spreadWrapperRef.current?.getBoundingClientRect();
      const stageRect = stageRef.current?.getBoundingClientRect();
      const viewportCx = stageRect ? stageRect.left + stageRect.width / 2 : window.innerWidth / 2;
      const viewportCy = stageRect ? stageRect.top + stageRect.height / 2 : window.innerHeight / 2;
      const baseCx = spreadRect ? spreadRect.left + spreadRect.width / 2 - curPan.x : viewportCx;
      const baseCy = spreadRect ? spreadRect.top + spreadRect.height / 2 - curPan.y : viewportCy;

      // Unscaled coordinate of the tapped text point relative to spread center
      const localX = (clientX - baseCx - curPan.x) / Math.max(0.1, curZoom);
      const localY = (clientY - baseCy - curPan.y) / Math.max(0.1, curZoom);

      // Move that exact text point to the horizontal & vertical center of the reading viewport
      const centeredPanX = viewportCx - baseCx - localX * targetZoom;
      const centeredPanY = viewportCy - baseCy - localY * targetZoom;
      const clamped = clampPan(centeredPanX, centeredPanY, targetZoom);

      zoomRef.current = targetZoom;
      panRef.current = clamped;
      setZoom(targetZoom);
      setPan(clamped);
    },
    [clampPan, stopInertia]
  );

  // Live refs for window-level pointermove/pointerup listeners so fast drags & pinches never read stale closures
  const gestureContextRef = useRef({
    zoom,
    pan,
    canGoNext,
    canGoPrev,
    safeSpreadIndex,
    spreadsLength: spreads.length,
    basePageWidth,
    isDualSpreadVisible,
    isEvenLastSpread,
    clampPan,
    applyGpuTransform,
    stopInertia,
    cancelFlipAnimation,
    runFlipAnimation,
    triggerAnimatedPageTurn,
    toggleDoubleTapZoom,
    cycleTouchDoubleTapZoom,
  });
  useEffect(() => {
    gestureContextRef.current = {
      zoom,
      pan,
      canGoNext,
      canGoPrev,
      safeSpreadIndex,
      spreadsLength: spreads.length,
      basePageWidth,
      isDualSpreadVisible,
      isEvenLastSpread,
      clampPan,
      applyGpuTransform,
      stopInertia,
      cancelFlipAnimation,
      runFlipAnimation,
      triggerAnimatedPageTurn,
      toggleDoubleTapZoom,
      cycleTouchDoubleTapZoom,
    };
  }, [
    zoom,
    pan,
    canGoNext,
    canGoPrev,
    safeSpreadIndex,
    spreads.length,
    basePageWidth,
    isDualSpreadVisible,
    isEvenLastSpread,
    clampPan,
    applyGpuTransform,
    stopInertia,
    cancelFlipAnimation,
    runFlipAnimation,
    triggerAnimatedPageTurn,
    toggleDoubleTapZoom,
    cycleTouchDoubleTapZoom,
  ]);

  // Global window listeners for multi-touch pinch-to-zoom, double-tap zoom, smooth hand panning & 3D curl
  useEffect(() => {
    const startPinchFromActiveTouches = () => {
      const pts = Array.from(activeTouchesRef.current.values());
      if (pts.length < 2) return;
      const [p1, p2] = pts;
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      if (dist < 8) return;

      const ctx = gestureContextRef.current;
      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;

      // Cancel any ongoing curl, pan, inertia glide, flip animation, or double-tap transition immediately
      ctx.stopInertia();
      ctx.cancelFlipAnimation();
      setFlipState(null);
      if (doubleTapTimerRef.current !== null) {
        window.clearTimeout(doubleTapTimerRef.current);
        doubleTapTimerRef.current = null;
      }
      setDoubleTapAnimating(false);
      lastTapRef.current = null;
      pointerRef.current.active = false;
      pointerRef.current.mode = 'idle';
      pointerRef.current.direction = null;
      pointerRef.current.progress = 0;
      setIsPanning(false);

      const curPan = panRef.current;
      const z0 = Math.max(0.1, zoomRef.current);
      const rect = spreadWrapperRef.current?.getBoundingClientRect();
      const baseCx = rect ? rect.left + rect.width / 2 - curPan.x : window.innerWidth / 2;
      const baseCy = rect ? rect.top + rect.height / 2 - curPan.y : window.innerHeight / 2;

      pinchRef.current = {
        active: true,
        initialDist: dist,
        initialZoom: zoomRef.current,
        baseCx,
        baseCy,
        anchorLocalX: (midX - baseCx - curPan.x) / z0,
        anchorLocalY: (midY - baseCy - curPan.y) / z0,
      };
      if (stageRef.current) {
        stageRef.current.dataset.omsPinchActive = 'true';
      }
      setIsPinching(true);
    };

    const onWindowPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch' && activeTouchesRef.current.has(e.pointerId)) {
        activeTouchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      // Priority 1: Active two-finger Pinch-to-Zoom around live finger midpoint
      if (pinchRef.current.active && activeTouchesRef.current.size >= 2) {
        e.preventDefault();
        const pts = Array.from(activeTouchesRef.current.values());
        const [p1, p2] = pts;
        const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        if (dist < 4) return;

        const midX = (p1.x + p2.x) / 2;
        const midY = (p1.y + p2.y) / 2;
        const pr = pinchRef.current;
        const ctx = gestureContextRef.current;
        const rawZoom = pr.initialZoom * (dist / Math.max(8, pr.initialDist));
        const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(rawZoom.toFixed(3))));

        zoomRef.current = nextZoom;
        setZoom(nextZoom);
        if (nextZoom <= 1) {
          ctx.applyGpuTransform(0, 0, nextZoom);
          setPan({ x: 0, y: 0 });
        } else {
          const nextPanX = midX - pr.baseCx - pr.anchorLocalX * nextZoom;
          const nextPanY = midY - pr.baseCy - pr.anchorLocalY * nextZoom;
          const clamped = ctx.clampPan(nextPanX, nextPanY, nextZoom);
          ctx.applyGpuTransform(clamped.x, clamped.y, nextZoom);
        }
        return;
      }

      const st = pointerRef.current;
      if (!st.active || st.pointerId !== e.pointerId) return;

      const ctx = gestureContextRef.current;
      const dx = e.clientX - st.startX;
      const dy = e.clientY - st.startY;
      st.lastDx = dx;
      st.lastDy = dy;

      if (st.mode === 'pan') {
        const activeZoom = zoomRef.current;
        if (activeZoom <= 1) return;
        e.preventDefault();
        const clamped = ctx.clampPan(st.panX + dx, st.panY + dy, activeZoom);
        const now = performance.now();
        panSamplesRef.current.push({ x: clamped.x, y: clamped.y, t: now });
        // Keep a rolling 110ms window for crisp release velocity estimation
        while (
          panSamplesRef.current.length > 2 &&
          now - panSamplesRef.current[0].t > 110
        ) {
          panSamplesRef.current.shift();
        }
        // Direct GPU translate3d update coalesced onto rAF (zero React re-renders while dragging!)
        pendingPanDragRef.current = clamped;
        if (dragMoveRafRef.current === null) {
          dragMoveRafRef.current = window.requestAnimationFrame(() => {
            dragMoveRafRef.current = null;
            const target = pendingPanDragRef.current;
            if (!target) return;
            pendingPanDragRef.current = null;
            ctx.applyGpuTransform(target.x, target.y, zoomRef.current);
          });
        }
        return;
      }

      if (st.mode === 'curl') {
        // Require deliberate directional drag (> 25px) and respect left/right page side on 2-page spreads
        let dir: 'next' | 'prev' | null = null;
        if (ctx.isDualSpreadVisible) {
          if (st.startedOnRightHalf && dx < -DRAG_FLIP_THRESHOLD_PX) dir = 'next';
          else if (!st.startedOnRightHalf && dx > DRAG_FLIP_THRESHOLD_PX) dir = 'prev';
        } else if (ctx.isEvenLastSpread) {
          if (dx > DRAG_FLIP_THRESHOLD_PX) dir = 'prev';
        } else {
          // Single centered page or cover page: allow swipe left (next) or swipe right (prev)
          if (dx < -DRAG_FLIP_THRESHOLD_PX) dir = 'next';
          else if (dx > DRAG_FLIP_THRESHOLD_PX) dir = 'prev';
        }

        if (!dir) {
          if (st.direction !== null) {
            st.direction = null;
            st.progress = 0;
            setFlipState(null);
          }
          return;
        }

        if ((dir === 'next' && !ctx.canGoNext) || (dir === 'prev' && !ctx.canGoPrev)) {
          st.direction = null;
          st.progress = 0;
          setFlipState(null);
          return;
        }

        const span = Math.max(160, ctx.basePageWidth);
        const adjusted = Math.max(0, Math.abs(dx) - DRAG_FLIP_THRESHOLD_PX);
        const progress = Math.max(0.02, Math.min(1, adjusted / span));
        st.direction = dir;
        st.progress = progress;
        ctx.cancelFlipAnimation();
        setFlipState({
          phase: 'dragging',
          direction: dir,
          fromSpreadIndex: ctx.safeSpreadIndex,
          toSpreadIndex: dir === 'next' ? ctx.safeSpreadIndex + 1 : ctx.safeSpreadIndex - 1,
          progress,
        });
      }
    };

    const onWindowPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        activeTouchesRef.current.delete(e.pointerId);
        const nextCount = activeTouchesRef.current.size;
        setActiveTouchCount(nextCount);
        if (nextCount < 2 && stageRef.current) {
          delete stageRef.current.dataset.omsPinchActive;
        }
      }

      // If lifting from a 2-finger pinch down to 1 finger, seamlessly hand off to single-finger pan when zoomed > 1
      if (pinchRef.current.active) {
        if (activeTouchesRef.current.size < 2) {
          pinchRef.current.active = false;
          lastPinchEndTimeRef.current = performance.now();
          if (stageRef.current) {
            delete stageRef.current.dataset.omsPinchActive;
          }
          setIsPinching(false);

          const remaining = Array.from(activeTouchesRef.current.entries());
          setPan(panRef.current);
          if (remaining.length === 1 && zoomRef.current > 1) {
            const [remId, remPt] = remaining[0];
            panSamplesRef.current = [{ x: panRef.current.x, y: panRef.current.y, t: performance.now() }];
            pointerRef.current = {
              startX: remPt.x,
              startY: remPt.y,
              panX: panRef.current.x,
              panY: panRef.current.y,
              active: true,
              pointerId: remId,
              mode: 'pan',
              startedOnRightHalf: true,
              direction: null,
              progress: 0,
              lastDx: 0,
              lastDy: 0,
              downTime: performance.now(),
              pointerType: 'touch',
            };
            setIsPanning(true);
          } else {
            pointerRef.current.active = false;
            pointerRef.current.mode = 'idle';
            setIsPanning(false);
          }
        }
        return;
      }

      const st = pointerRef.current;
      if (!st.active || st.pointerId !== e.pointerId) return;
      const ctx = gestureContextRef.current;
      const completedMode = st.mode;
      st.active = false;
      setIsPanning(false);

      // Flush any queued rAF GPU pan frame & launch exponential inertia decay coasting (0.92 per 60Hz frame)
      if (completedMode === 'pan') {
        if (dragMoveRafRef.current !== null) {
          window.cancelAnimationFrame(dragMoveRafRef.current);
          dragMoveRafRef.current = null;
        }
        if (pendingPanDragRef.current) {
          ctx.applyGpuTransform(
            pendingPanDragRef.current.x,
            pendingPanDragRef.current.y,
            zoomRef.current
          );
          pendingPanDragRef.current = null;
        }

        const samples = panSamplesRef.current;
        const now = performance.now();
        let vx = 0;
        let vy = 0;

        if (samples.length >= 2) {
          const newest = samples[samples.length - 1];
          // Only launch inertia if the finger/mouse was still moving right before release
          if (now - newest.t < 85) {
            const oldest = samples[0];
            const dtMs = Math.max(8, newest.t - oldest.t);
            const frameFactor = 16.667 / dtMs;
            vx = (newest.x - oldest.x) * frameFactor;
            vy = (newest.y - oldest.y) * frameFactor;
            const speed = Math.hypot(vx, vy);
            const maxLaunchSpeed = 62;
            if (speed > maxLaunchSpeed) {
              const scale = maxLaunchSpeed / speed;
              vx *= scale;
              vy *= scale;
            }
          }
        }
        panSamplesRef.current = [];

        if (zoomRef.current > 1 && Math.hypot(vx, vy) > 0.35) {
          velocityRef.current = { vx, vy };
          let lastFrameTime = performance.now();
          const glideStep = (frameNow: number) => {
            const dtScale = Math.min(2.5, Math.max(0.5, (frameNow - lastFrameTime) / 16.667));
            lastFrameTime = frameNow;
            const decay = Math.pow(0.92, dtScale);
            let nextVx = velocityRef.current.vx * decay;
            let nextVy = velocityRef.current.vy * decay;

            const activeCtx = gestureContextRef.current;
            const activeZoom = zoomRef.current;
            const rawX = panRef.current.x + nextVx * dtScale;
            const rawY = panRef.current.y + nextVy * dtScale;
            const clamped = activeCtx.clampPan(rawX, rawY, activeZoom);

            if (Math.abs(clamped.x - rawX) > 0.5) nextVx = 0;
            if (Math.abs(clamped.y - rawY) > 0.5) nextVy = 0;

            velocityRef.current = { vx: nextVx, vy: nextVy };
            activeCtx.applyGpuTransform(clamped.x, clamped.y, activeZoom);

            if (Math.hypot(nextVx, nextVy) < 0.14) {
              inertiaRafRef.current = null;
              velocityRef.current = { vx: 0, vy: 0 };
              setPan({ x: clamped.x, y: clamped.y });
              return;
            }
            inertiaRafRef.current = window.requestAnimationFrame(glideStep);
          };
          inertiaRafRef.current = window.requestAnimationFrame(glideStep);
        } else {
          velocityRef.current = { vx: 0, vy: 0 };
          setPan({ x: panRef.current.x, y: panRef.current.y });
        }
      }

      const moveDist = Math.hypot(st.lastDx, st.lastDy);
      const elapsed = performance.now() - st.downTime;

      // Double-tap 3-step zoom detection strictly for touch pointers (Mobile & Tablet only)
      if (
        e.type === 'pointerup' &&
        e.pointerType === 'touch' &&
        st.pointerType === 'touch' &&
        moveDist < TAP_SLOP_PX &&
        elapsed < 280
      ) {
        const now = performance.now();
        const prevTap = lastTapRef.current;
        if (
          prevTap &&
          now - prevTap.time <= DOUBLE_TAP_MAX_DELAY_MS &&
          Math.hypot(e.clientX - prevTap.x, e.clientY - prevTap.y) <= DOUBLE_TAP_MAX_DIST_PX
        ) {
          lastTapRef.current = null;
          ctx.cycleTouchDoubleTapZoom(e.clientX, e.clientY);
          st.mode = 'idle';
          st.direction = null;
          st.progress = 0;
          st.lastDx = 0;
          st.lastDy = 0;
          return;
        }
        lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };
      } else if (moveDist >= TAP_SLOP_PX) {
        lastTapRef.current = null;
      }

      if (st.mode === 'curl' && st.direction && st.progress > 0) {
        const toIdx = st.direction === 'next' ? ctx.safeSpreadIndex + 1 : ctx.safeSpreadIndex - 1;
        // Release past threshold (> 25px directional drag) completes unified 3D turn; otherwise snaps flat
        if (Math.abs(st.lastDx) > DRAG_FLIP_THRESHOLD_PX && toIdx >= 0 && toIdx < ctx.spreadsLength) {
          ctx.triggerAnimatedPageTurn(st.direction, st.progress, ctx.safeSpreadIndex);
        } else {
          ctx.runFlipAnimation(
            st.direction,
            ctx.safeSpreadIndex,
            toIdx,
            st.progress,
            0,
            SNAP_BACK_DURATION_MS
          );
        }
      }

      st.mode = 'idle';
      st.direction = null;
      st.progress = 0;
      st.lastDx = 0;
      st.lastDy = 0;
    };

    // Expose helper via ref so handleStagePointerDown can initiate pinch when 2nd touch lands
    startPinchHelperRef.current = startPinchFromActiveTouches;

    const onWindowBlur = () => {
      activeTouchesRef.current.clear();
      setActiveTouchCount(0);
      if (pinchRef.current.active) {
        pinchRef.current.active = false;
        setIsPinching(false);
      }
      if (stageRef.current) {
        delete stageRef.current.dataset.omsPinchActive;
      }
    };

    window.addEventListener('pointermove', onWindowPointerMove, { passive: false });
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('pointercancel', onWindowPointerUp);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointercancel', onWindowPointerUp);
      window.removeEventListener('blur', onWindowBlur);
      startPinchHelperRef.current = null;
    };
  }, []);

  const startPinchHelperRef = useRef<(() => void) | null>(null);

  // Desktop double-click zoom toggle (1x <-> 2.2x)
  const handleStageDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (accessibleMode || thumbnailGridOpen || loadingPdf || pdfError) return;
    if ((e.target as HTMLElement)?.closest('button, a, input, label, form, select, textarea')) return;
    e.preventDefault();
    toggleDoubleTapZoom(e.clientX, e.clientY);
  };

  // Capture-phase touch tracker: runs BEFORE hyperlinks, video buttons, or active video wrappers can call stopPropagation()
  // As soon as 2+ fingers land anywhere (even directly over a link or video), immediately disable overlay pointer-events & engage pinch-zoom.
  const handleStagePointerDownCapture = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'touch') return;
    if (accessibleMode || thumbnailGridOpen || loadingPdf || pdfError || snipToolOpen || loupeActive) return;

    activeTouchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const count = activeTouchesRef.current.size;
    setActiveTouchCount(count);

    if (count >= 2) {
      if (stageRef.current) {
        stageRef.current.dataset.omsPinchActive = 'true';
      }
      e.preventDefault();
      e.stopPropagation();
      startPinchHelperRef.current?.();
    }
  };

  // Prevent accidental link navigation or video play/pause click right after a 2-finger pinch releases
  const handleStageClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (
      pinchRef.current.active ||
      activeTouchesRef.current.size >= 2 ||
      performance.now() - lastPinchEndTimeRef.current < 260
    ) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  // Pointer Down on stage/spread:
  // - Two-finger touch: locks immediately to smooth midpoint Pinch-to-Zoom
  // - When zoomed in (zoom > 1.0): lock strictly to smooth 2D hand-panning (drag-to-flip completely paused)
  // - When at normal size (zoom <= 1.0): track directional mouse/touch curl from left or right page surface
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (accessibleMode || thumbnailGridOpen || loadingPdf || pdfError || snipToolOpen || loupeActive) return;
    if ((e.target as HTMLElement)?.closest('button, a, input, label, form, select, textarea')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    // Prevent native ghost-dragging or text selection from hijacking pointermove
    e.preventDefault();

    // Cancel double-tap transition if user immediately starts a new interaction
    if (doubleTapTimerRef.current !== null) {
      window.clearTimeout(doubleTapTimerRef.current);
      doubleTapTimerRef.current = null;
      setDoubleTapAnimating(false);
    }

    // Cancel any ongoing inertia glide immediately so user can catch the page mid-coast
    stopInertia();

    if (e.pointerType === 'touch') {
      activeTouchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activeTouchesRef.current.size >= 2) {
        startPinchHelperRef.current?.();
        return;
      }
    }

    if (zoomRef.current > 1) {
      const livePan = panRef.current;
      panSamplesRef.current = [{ x: livePan.x, y: livePan.y, t: performance.now() }];
      pointerRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        panX: livePan.x,
        panY: livePan.y,
        active: true,
        pointerId: e.pointerId,
        mode: 'pan',
        startedOnRightHalf: true,
        direction: null,
        progress: 0,
        lastDx: 0,
        lastDy: 0,
        downTime: performance.now(),
        pointerType: e.pointerType,
      };
      setIsPanning(true);
      return;
    }

    // Determine whether the pointer started on the right or left half of the spread/viewport
    const rect =
      spreadWrapperRef.current?.getBoundingClientRect() || stageRef.current?.getBoundingClientRect();
    const centerX = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;

    pointerRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      panX: 0,
      panY: 0,
      active: true,
      pointerId: e.pointerId,
      mode: 'curl',
      startedOnRightHalf: e.clientX >= centerX,
      direction: null,
      progress: 0,
      lastDx: 0,
      lastDy: 0,
      downTime: performance.now(),
      pointerType: e.pointerType,
    };
  };

  // Keyboard navigation + Anti-Piracy blocking
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;

      if (isPaidProtected) {
        if (
          e.key === 'PrintScreen' ||
          (mod && (key === 's' || key === 'p')) ||
          (mod && e.shiftKey && key === 's')
        ) {
          e.preventDefault();
          e.stopPropagation();
          if (e.key === 'PrintScreen') {
            setPrivacyVeilActive(true);
            window.setTimeout(() => setPrivacyVeilActive(false), 1800);
          }
          triggerSecurityNotice('Saving, printing, and screenshots are disabled for Premium editions.');
          return;
        }
      }

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }

      if (e.key === 'Escape') {
        if (thumbnailGridOpen) {
          setThumbnailGridOpen(false);
        } else if (mobileMoreOpen) {
          setMobileMoreOpen(false);
        } else if (paletteOpen) {
          setPaletteOpen(false);
        } else if (shareOpen) {
          setShareOpen(false);
        } else if (searchOpen) {
          setSearchOpen(false);
        } else {
          onClose();
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setZoom((z) => {
          const next = Math.min(MAX_ZOOM, Number((z + 0.15).toFixed(2)));
          setPan((p) => clampPan(p.x, p.y, next));
          return next;
        });
      } else if (e.key === '-') {
        e.preventDefault();
        setZoom((z) => {
          const next = Math.max(MIN_ZOOM, Number((z - 0.15).toFixed(2)));
          if (next <= 1) setPan({ x: 0, y: 0 });
          else setPan((p) => clampPan(p.x, p.y, next));
          return next;
        });
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (isPaidProtected && e.key === 'PrintScreen') {
        setPrivacyVeilActive(true);
        triggerSecurityNotice('Screen capture protection active for Premium editions.');
        window.setTimeout(() => setPrivacyVeilActive(false), 1800);
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
    };
  }, [
    goPrev,
    goNext,
    onClose,
    paletteOpen,
    shareOpen,
    mobileMoreOpen,
    searchOpen,
    thumbnailGridOpen,
    isPaidProtected,
    triggerSecurityNotice,
    clampPan,
  ]);

  // Close popovers on outside click
  useEffect(() => {
    if (!paletteOpen && !shareOpen && !mobileMoreOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (paletteOpen && backdropBtnRef.current && !backdropBtnRef.current.contains(e.target as Node)) {
        setPaletteOpen(false);
      }
      if (shareOpen && shareBtnRef.current && !shareBtnRef.current.contains(e.target as Node)) {
        setShareOpen(false);
      }
      if (mobileMoreOpen && mobileMoreBtnRef.current && !mobileMoreBtnRef.current.contains(e.target as Node)) {
        setMobileMoreOpen(false);
      }
    };
    window.addEventListener('mousedown', onClickOutside);
    return () => window.removeEventListener('mousedown', onClickOutside);
  }, [paletteOpen, shareOpen, mobileMoreOpen]);

  // Debounce heavy PDF.js vector re-render by 180ms when viewport/fullscreen resizes
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedStageSize({ w: stageWidth, h: stageHeight });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [stageWidth, stageHeight]);

  // Auto-hide strictly the Top Reader Header after 1.5s on open AND whenever entering Fullscreen.
  // Never auto-hide the bottom navigation toolbar.
  const clearHeaderHideTimer = useCallback(() => {
    if (fsHideTimerRef.current !== null) {
      window.clearTimeout(fsHideTimerRef.current);
      fsHideTimerRef.current = null;
    }
  }, []);

  const scheduleHeaderHide = useCallback(() => {
    clearHeaderHideTimer();
    if (searchOpen) return;
    fsHideTimerRef.current = window.setTimeout(() => {
      setFsHeaderVisible(false);
    }, 1500);
  }, [clearHeaderHideTimer, searchOpen]);

  const revealHeader = useCallback(() => {
    clearHeaderHideTimer();
    setFsHeaderVisible(true);
  }, [clearHeaderHideTimer]);

  // Trigger initial 1.5s slide-up on reader open, and on every fullscreen transition
  useEffect(() => {
    setFsHeaderVisible(true);
    scheduleHeaderHide();

    const onFsChange = () => {
      const entered = Boolean(getFullscreenElement());
      setIsFullscreen((prev) => {
        if (prev && !entered) userExitedFsRef.current = true;
        return entered;
      });
      setFsHeaderVisible(true);
      scheduleHeaderHide();
    };

    const onTopEdgeMove = (e: MouseEvent) => {
      if (e.clientY <= 36) {
        revealHeader();
      } else if (e.clientY > 76 && fsHideTimerRef.current === null && !searchOpen) {
        scheduleHeaderHide();
      }
    };

    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    window.addEventListener('mousemove', onTopEdgeMove, { passive: true });
    return () => {
      clearHeaderHideTimer();
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
      window.removeEventListener('mousemove', onTopEdgeMove);
    };
  }, [clearHeaderHideTimer, scheduleHeaderHide, revealHeader]);

  // Keep header visible while top Search bar is open; re-arm 1.5s hide when closed
  useEffect(() => {
    if (searchOpen) {
      clearHeaderHideTimer();
      setFsHeaderVisible(true);
    } else {
      scheduleHeaderHide();
    }
  }, [searchOpen, clearHeaderHideTimer, scheduleHeaderHide]);

  // Persist optional Auto-hide Bottom Bar preference (default false = pinned)
  const handleToggleAutoHideBottomBar = useCallback(() => {
    setAutoHideBottomBar((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('reader_autohide_bottom_bar', String(next));
      } catch {
        // ignore storage restrictions
      }
      return next;
    });
  }, []);

  const bottomBarLockedOpen =
    searchOpen ||
    shareOpen ||
    paletteOpen ||
    isScrubbing ||
    thumbnailGridOpen ||
    audioBookOpen ||
    snipToolOpen ||
    loupeActive;
  const headerEffectiveVisible = !isVideoPlaying && fsHeaderVisible;
  const bottomBarEffectiveVisible =
    !isVideoPlaying && (!autoHideBottomBar || bottomBarLockedOpen || bottomBarVisible);
  const arrowsEffectiveVisible = !isVideoPlaying && arrowsVisible;

  const clearBottomHideTimer = useCallback(() => {
    if (bottomHideTimerRef.current !== null) {
      window.clearTimeout(bottomHideTimerRef.current);
      bottomHideTimerRef.current = null;
    }
  }, []);

  const scheduleBottomBarHide = useCallback(() => {
    clearBottomHideTimer();
    if (!autoHideBottomBar || bottomBarLockedOpen) return;
    bottomHideTimerRef.current = window.setTimeout(() => {
      setBottomBarVisible(false);
    }, 1500);
  }, [clearBottomHideTimer, autoHideBottomBar, bottomBarLockedOpen]);

  const revealBottomBar = useCallback(() => {
    clearBottomHideTimer();
    setBottomBarVisible(true);
  }, [clearBottomHideTimer]);

  useEffect(() => {
    if (!autoHideBottomBar) {
      clearBottomHideTimer();
      setBottomBarVisible(true);
      return;
    }
    if (bottomBarLockedOpen) {
      clearBottomHideTimer();
      setBottomBarVisible(true);
      return;
    }
    setBottomBarVisible(true);
    scheduleBottomBarHide();

    const onBottomEdgeMove = (e: MouseEvent) => {
      const distFromBottom = window.innerHeight - e.clientY;
      if (distFromBottom <= 36) {
        revealBottomBar();
      } else if (distFromBottom > 88 && bottomHideTimerRef.current === null && !bottomBarLockedOpen) {
        scheduleBottomBarHide();
      }
    };

    window.addEventListener('mousemove', onBottomEdgeMove, { passive: true });
    return () => {
      clearBottomHideTimer();
      window.removeEventListener('mousemove', onBottomEdgeMove);
    };
  }, [autoHideBottomBar, bottomBarLockedOpen, clearBottomHideTimer, scheduleBottomBarHide, revealBottomBar]);

  const toggleFullscreen = async () => {
    if (!getFullscreenElement()) {
      userExitedFsRef.current = false;
      const entered = await requestElementFullscreen(containerRef.current);
      setIsFullscreen(entered);
    } else {
      userExitedFsRef.current = true;
      await exitDocumentFullscreen();
      setIsFullscreen(Boolean(getFullscreenElement()));
    }
  };

  const handleCloseReader = useCallback(() => {
    void exitDocumentFullscreen();
    onClose();
  }, [onClose]);

  const visiblePageNumbers = useMemo(
    () => [currentSpread.left, currentSpread.right].filter((p): p is number => typeof p === 'number'),
    [currentSpread.left, currentSpread.right]
  );

  const freeVisiblePageNumbers = useMemo(
    () =>
      visiblePageNumbers.filter(
        (p) =>
          resolveBrochurePageAccess(
            { ...brochure, totalPages: detectedTotalPages },
            p,
            effectiveAdminBypass
          ) === 'free'
      ),
    [visiblePageNumbers, brochure, detectedTotalPages, effectiveAdminBypass]
  );

  const spreadHasProtectedPage = useMemo(
    () =>
      visiblePageNumbers.some(
        (p) =>
          resolveBrochurePageAccess(
            { ...brochure, totalPages: detectedTotalPages },
            p,
            effectiveAdminBypass
          ) !== 'free'
      ),
    [visiblePageNumbers, brochure, detectedTotalPages, effectiveAdminBypass]
  );

  // Auto-deactivate Magic Loupe Lens when turning pages or opening any other overlay
  const prevLoupeSpreadRef = useRef<number>(safeSpreadIndex);
  useEffect(() => {
    if (prevLoupeSpreadRef.current !== safeSpreadIndex) {
      prevLoupeSpreadRef.current = safeSpreadIndex;
      setLoupeActive(false);
    }
  }, [safeSpreadIndex]);

  useEffect(() => {
    if (
      searchOpen ||
      shareOpen ||
      paletteOpen ||
      mobileMoreOpen ||
      thumbnailGridOpen ||
      audioBookOpen ||
      snipToolOpen ||
      accessibleMode ||
      isVideoPlaying
    ) {
      setLoupeActive(false);
    }
  }, [
    searchOpen,
    shareOpen,
    paletteOpen,
    mobileMoreOpen,
    thumbnailGridOpen,
    audioBookOpen,
    snipToolOpen,
    accessibleMode,
    isVideoPlaying,
  ]);

  // Allow Escape key to turn off Magic Loupe Lens cleanly
  useEffect(() => {
    if (!loupeActive) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLoupeActive(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [loupeActive]);

  // Auto-close Snip & Share tool if page becomes protected or video plays
  useEffect(() => {
    if (snipToolOpen && (freeVisiblePageNumbers.length === 0 || isVideoPlaying)) {
      setSnipToolOpen(false);
    }
  }, [snipToolOpen, freeVisiblePageNumbers.length, isVideoPlaying]);

  // Extract accessible plain text + clickable links strictly for 'free' pages only
  useEffect(() => {
    if (!accessibleMode || !pdfDoc) return;
    const neededFreePages = visiblePageNumbers.filter((pageNum) => {
      const access = resolveBrochurePageAccess(
        { ...brochure, totalPages: detectedTotalPages },
        pageNum,
        effectiveAdminBypass
      );
      return access === 'free' && accessibleDataMap[pageNum] === undefined;
    });

    if (neededFreePages.length === 0) return;

    let cancelled = false;
    setAccessibleLoading(true);
    Promise.all(
      neededFreePages.map(async (pageNum) => {
        const page = await pdfDoc.getPage(pageNum);
        const [content, annotations] = await Promise.all([
          page.getTextContent(),
          page.getAnnotations({ intent: 'display' }).catch(() => []),
        ]);
        const text = content.items
          .map((item) => ('str' in item ? item.str : ''))
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();

        const linksSeen = new Set<string>();
        const links: Array<{ url: string; label: string }> = [];
        for (const ann of annotations as Array<{ subtype?: string; url?: string; title?: string }>) {
          if (ann?.subtype === 'Link' && typeof ann.url === 'string' && isSafeExternalUrl(ann.url)) {
            if (!linksSeen.has(ann.url)) {
              linksSeen.add(ann.url);
              links.push({
                url: ann.url,
                label: ann.title?.trim() || ann.url.replace(/^https?:\/\//, '').slice(0, 64),
              });
            }
          }
        }
        return [pageNum, { text, links }] as const;
      })
    )
      .then((pairs) => {
        if (cancelled) return;
        setAccessibleDataMap((prev) => {
          const next = { ...prev };
          for (const [p, data] of pairs) {
            next[p] = data;
          }
          return next;
        });
      })
      .catch(() => {
        // ignore extraction errors
      })
      .finally(() => {
        if (!cancelled) setAccessibleLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    accessibleMode,
    pdfDoc,
    visiblePageNumbers,
    brochure,
    detectedTotalPages,
    effectiveAdminBypass,
    accessibleDataMap,
  ]);

  const shareUrl = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const base = `${origin}/brochures/${encodeURIComponent(brochure.id)}`;
    return shareStartAtPage && primaryPageNumber > 1 ? `${base}/${primaryPageNumber}` : base;
  }, [brochure.id, shareStartAtPage, primaryPageNumber]);

  useEffect(() => {
    const cleanTitle = brochure.title.replace(/\.(pdf|epub)$/i, '').replace(/_/g, ' ').trim();
    syncDocumentSocialMeta({
      title: `${cleanTitle} — One More Scoop`,
      description:
        brochure.description?.trim() ||
        `Explore ${cleanTitle} (${brochure.category}) in the One More Scoop Digital Library.`,
      imageUrl: brochure.coverThumbnailUrl || undefined,
    });
    return () => {
      resetDocumentSocialMeta();
    };
  }, [brochure.title, brochure.description, brochure.category, brochure.coverThumbnailUrl]);

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2000);
    } catch {
      // clipboard blocked
    }
  };

  const handleNativeShareBrochure = async () => {
    const copy = buildBrochureShareCopy({
      title: brochure.title,
      category: brochure.category,
      pageNumber: shareStartAtPage ? primaryPageNumber : undefined,
    });
    const result = await shareWithRichPreview(
      {
        title: copy.title,
        text: copy.text,
        url: shareUrl,
        imageUrl: brochure.coverThumbnailUrl || undefined,
        filename: `${brochure.id}-edition`,
      },
      { fallbackToWhatsApp: true }
    );
    if (result === 'shared' || result === 'copied') {
      setShareFeedback(result === 'shared' ? 'Shared!' : 'Copied link!');
      window.setTimeout(() => setShareFeedback(null), 2000);
    }
  };

  // Reading Backdrop handlers
  const handleSelectBackdropColor = (hex: string) => {
    if (!isValidHexColor(hex)) return;
    const normalized = hex.toLowerCase();
    setBackdropColor(normalized);
    setCustomHexInput(normalized);
    if (backdropLocked) {
      saveReaderBackdropPrefs(normalized, true);
    }
  };

  const handleToggleBackdropLock = () => {
    const nextLocked = !backdropLocked;
    setBackdropLocked(nextLocked);
    if (nextLocked) {
      saveReaderBackdropPrefs(backdropColor, true);
    } else {
      saveReaderBackdropPrefs(DEFAULT_READER_BG_COLOR, false);
    }
  };

  const handlePageJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(pageJumpInput);
    if (Number.isFinite(parsed) && parsed >= 1) {
      jumpToPage(parsed);
    } else {
      setPageJumpInput(String(primaryPageNumber));
    }
  };

  const handleAspectDetected = useCallback((ratio: number) => {
    if (Number.isFinite(ratio) && ratio > 0.3 && ratio < 2.2) {
      setPageAspectRatio(ratio);
    }
  }, []);

  // Resolve 3D curl overlay geometry strictly during active drag / animated turn
  const activeFlipOverlay = useMemo(() => {
    if (!flipState) return null;
    const fromSpread = spreads[flipState.fromSpreadIndex];
    const toSpread = spreads[flipState.toSpreadIndex];
    if (!fromSpread || !toSpread) return null;

    const isForward = flipState.direction === 'next';
    const isSinglePortraitPrev = !isTwoPageLayout && !isForward;
    const frontPage = isSinglePortraitPrev
      ? toSpread.right
      : isForward
        ? fromSpread.right
        : fromSpread.left ?? fromSpread.right;
    const backPage = isSinglePortraitPrev
      ? null
      : isForward
        ? toSpread.left ?? toSpread.right
        : toSpread.right;
    const angleDeg = isSinglePortraitPrev
      ? -180 + flipState.progress * 180
      : isForward
        ? -flipState.progress * 180
        : flipState.progress * 180;
    const shadowStrength = Math.sin(flipState.progress * Math.PI);

    return {
      isForward,
      isSinglePortraitPrev,
      fromSpread,
      toSpread,
      frontPage,
      backPage,
      angleDeg,
      shadowStrength,
      progress: flipState.progress,
      fromIsSingle: fromSpread.left === null || fromSpread.right === null,
    };
  }, [flipState, spreads, isTwoPageLayout]);

  const getPageAccess = (pageNum: number | null): BrochurePageAccess => {
    if (pageNum === null) return 'free';
    return resolveBrochurePageAccess(
      { ...brochure, totalPages: detectedTotalPages },
      pageNum,
      effectiveAdminBypass
    );
  };

  // Suppress unused variable warning for displayedContentWidth/Height telemetry helpers
  void displayedContentWidth;
  void displayedPageHeight;

  const readerNode = (
    <div
      ref={containerRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={`Reading ${brochure.title}`}
      className={`flipbook-reader-root fixed inset-0 z-[9999] w-screen h-[100dvh] flex flex-col overflow-hidden bg-neutral-950 outline-none focus:outline-none focus-visible:outline-none transition-colors duration-300 ${
        isPaidProtected ? 'select-none' : ''
      }`}
      style={{ backgroundColor: backdropColor, outline: 'none' }}
      onContextMenu={(e) => {
        if (isPaidProtected) {
          e.preventDefault();
          triggerSecurityNotice('Right-click is disabled for protected Premium editions.');
        }
      }}
    >
      {/* Invisible top-edge hover trigger strip (disabled in Cinema Clean Mode while video plays) */}
      {!headerEffectiveVisible && !isVideoPlaying && (
        <div
          aria-hidden="true"
          onMouseEnter={revealHeader}
          style={{ height: 'calc(32px + env(safe-area-inset-top, 0px))' }}
          className="fixed top-0 left-0 right-0 z-[150] bg-transparent"
        />
      )}

      {/* Clean Flush Top Reader Bar — Book Title/Badge on left, Close X on right */}
      <header
        onMouseEnter={!isVideoPlaying ? revealHeader : undefined}
        onMouseLeave={!isVideoPlaying ? scheduleHeaderHide : undefined}
        style={{
          transform: !headerEffectiveVisible ? 'translateY(-100%)' : 'translateY(0)',
          transition: 'transform 350ms ease, background-color 300ms ease, border-color 300ms ease',
          pointerEvents: headerEffectiveVisible ? 'auto' : 'none',
        }}
        className={`fixed top-0 left-0 right-0 pt-[env(safe-area-inset-top)] border-b shrink-0 z-[145] will-change-transform ${
          isLightBackdrop
            ? isVideoPlaying
              ? 'border-black/10 text-[#1c1917] bg-white/95'
              : 'border-black/10 text-[#1c1917] bg-white/55 backdrop-blur-md'
            : isVideoPlaying
              ? 'border-white/10 text-[#f5f2eb] bg-[#24262e]'
              : 'border-white/10 text-[#f5f2eb] bg-[#24262e]/88 backdrop-blur-md'
        }`}
      >
        <div className="h-12 sm:h-14 px-3 sm:px-5 flex items-center justify-between gap-3 min-w-0">
          <div className="min-w-0 flex items-center gap-2.5 sm:gap-3 flex-1">
            <BookOpen className="w-4 h-4 shrink-0 opacity-70" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 min-w-0">
                <h2
                  className={`font-serif sm:font-sans font-semibold text-sm sm:text-base leading-tight truncate min-w-0 ${
                    isLightBackdrop ? 'text-[#1c1917]' : 'text-white'
                  }`}
                >
                  {(brochure.title || '')
                    .replace(/\.(pdf|epub)$/i, '')
                    .replace(/_+/g, ' ')
                    .replace(/\s{2,}/g, ' ')
                    .trim() || 'Untitled Edition'}
                </h2>
                <span
                  className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider leading-none ${
                    accessType === 'PAID'
                      ? isLightBackdrop
                        ? 'bg-amber-100 text-amber-800 border border-amber-300/70'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-400/35'
                      : isLightBackdrop
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300/70'
                        : 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                  }`}
                >
                  {accessType === 'FREE'
                    ? 'FREE'
                    : brochure.freePreviewRanges?.trim()
                      ? 'PREVIEW'
                      : 'PAID'}
                </span>
              </div>
              <p
                className={`text-[10px] sm:text-[11px] tracking-wider uppercase truncate mt-0.5 ${
                  isLightBackdrop ? 'text-neutral-600' : 'text-neutral-400'
                }`}
              >
                {brochure.category || 'Edition'} · {detectedTotalPages}{' '}
                {detectedTotalPages === 1 ? 'Page' : 'Pages'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCloseReader}
            aria-label="Close reader"
            title="Close reader"
            className={`w-9 h-9 sm:w-10 sm:h-10 shrink-0 rounded-xl flex items-center justify-center cursor-pointer transition-colors border ${
              isLightBackdrop
                ? 'border-black/12 text-[#1c1917] hover:bg-black/8'
                : 'border-white/15 text-[#f5f2eb] hover:bg-white/10'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Floating Top Search Bar (triggered from bottom toolbar Search button) */}
        {searchOpen && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleRunSearch(searchQuery);
            }}
            className="absolute top-[calc(3.25rem+env(safe-area-inset-top))] sm:top-[calc(3.75rem+env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-40 w-[min(92vw,420px)] flex items-center gap-2 px-3 py-2 bg-[#24262e]/96 border border-white/15 shadow-2xl text-[#f5f2eb] backdrop-blur-md"
          >
            <Search className="w-4 h-4 text-[#f5f2eb]/60 shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search..."
              aria-label="Search text inside brochure"
              className="flex-1 min-w-0 bg-transparent text-sm text-[#f5f2eb] placeholder:text-[#f5f2eb]/45 focus:outline-none"
            />
            {searchingPdf ? (
              <span className="font-mono text-[10px] text-[#f5f2eb]/60 shrink-0">Searching…</span>
            ) : searchMatches.length > 0 ? (
              <div className="flex items-center gap-1 shrink-0">
                <span className="font-mono text-[10px] tabular-nums text-[#f5f2eb]/70">
                  {searchMatchIdx + 1}/{searchMatches.length}
                </span>
                <button
                  type="button"
                  onClick={() => cycleSearchMatch(-1)}
                  aria-label="Previous search match"
                  className="w-6 h-6 flex items-center justify-center hover:bg-white/10 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => cycleSearchMatch(1)}
                  aria-label="Next search match"
                  className="w-6 h-6 flex items-center justify-center hover:bg-white/10 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : searchQuery.trim() ? (
              <span className="font-mono text-[10px] text-[#f5f2eb]/50 shrink-0">0 hits</span>
            ) : null}
            <button
              type="submit"
              className="px-2.5 py-1 bg-white/10 hover:bg-white/20 text-[11px] font-medium cursor-pointer shrink-0"
            >
              Find
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(false)}
              aria-label="Close search bar"
              className="w-6 h-6 flex items-center justify-center text-[#f5f2eb]/70 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </form>
        )}
      </header>

      {/* Brief Anti-Piracy Feedback Banner */}
      {securityNotice && (
        <div
          role="status"
          className="fixed oms-safe-top-offset-4 left-1/2 -translate-x-1/2 z-[140] px-4 py-2 bg-[#14161c]/95 border border-amber-300/35 text-amber-100 text-xs flex items-center gap-2 shadow-xl"
        >
          <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0" />
          <span>{securityNotice}</span>
        </div>
      )}

      {/* Fixed High-Contrast Side Navigation Arrows — auto-hide smoothly after 4.5s of inactivity */}
      {!loadingPdf && !pdfError && !thumbnailGridOpen && canGoPrev && (
        <button
          type="button"
          onClick={goPrev}
          onMouseEnter={() => {
            clearArrowsTimer();
            setArrowsVisible(true);
          }}
          onMouseLeave={revealArrowsWithIdleTimer}
          aria-label="Previous page"
          style={{
            left: 0,
            width: '60px',
            height: '120px',
            opacity: arrowsEffectiveVisible ? 1 : 0,
            transform: arrowsEffectiveVisible
              ? 'translateY(-50%) translateX(0)'
              : 'translateY(-50%) translateX(-18px)',
            transition: 'opacity 400ms ease, transform 400ms ease',
            pointerEvents: arrowsEffectiveVisible ? 'auto' : 'none',
            outline: 'none',
          }}
          className="flipbook-nav-arrow group fixed top-1/2 z-[125] flex items-center justify-center cursor-pointer bg-transparent border-0 outline-none focus:outline-none focus-visible:outline-none ring-0 focus:ring-0 focus-visible:opacity-100"
        >
          <span
            className={`w-11 h-11 rounded-full flex items-center justify-center bg-[rgba(18,20,26,0.35)] group-hover:bg-[rgba(18,20,26,0.65)] group-focus-visible:bg-[rgba(18,20,26,0.65)] border border-white/18 transition-all duration-150 group-hover:scale-105 ${
              isVideoPlaying ? '' : 'backdrop-blur-[2px]'
            }`}
          >
            <ChevronLeft
              size={28}
              strokeWidth={2.5}
              color="#ffffff"
              style={{
                filter:
                  'drop-shadow(0 1px 3px rgba(0, 0, 0, 0.85)) drop-shadow(0 0 1px rgba(0, 0, 0, 0.95))',
              }}
            />
          </span>
        </button>
      )}

      {!loadingPdf && !pdfError && !thumbnailGridOpen && canGoNext && (
        <button
          type="button"
          onClick={goNext}
          onMouseEnter={() => {
            clearArrowsTimer();
            setArrowsVisible(true);
          }}
          onMouseLeave={revealArrowsWithIdleTimer}
          aria-label="Next page"
          style={{
            right: 0,
            width: '60px',
            height: '120px',
            opacity: arrowsEffectiveVisible ? 1 : 0,
            transform: arrowsEffectiveVisible
              ? 'translateY(-50%) translateX(0)'
              : 'translateY(-50%) translateX(18px)',
            transition: 'opacity 400ms ease, transform 400ms ease',
            pointerEvents: arrowsEffectiveVisible ? 'auto' : 'none',
            outline: 'none',
          }}
          className="flipbook-nav-arrow group fixed top-1/2 z-[125] flex items-center justify-center cursor-pointer bg-transparent border-0 outline-none focus:outline-none focus-visible:outline-none ring-0 focus:ring-0 focus-visible:opacity-100"
        >
          <span
            className={`w-11 h-11 rounded-full flex items-center justify-center bg-[rgba(18,20,26,0.35)] group-hover:bg-[rgba(18,20,26,0.65)] group-focus-visible:bg-[rgba(18,20,26,0.65)] border border-white/18 transition-all duration-150 group-hover:scale-105 ${
              isVideoPlaying ? '' : 'backdrop-blur-[2px]'
            }`}
          >
            <ChevronRight
              size={28}
              strokeWidth={2.5}
              color="#ffffff"
              style={{
                filter:
                  'drop-shadow(0 1px 3px rgba(0, 0, 0, 0.85)) drop-shadow(0 0 1px rgba(0, 0, 0, 0.95))',
              }}
            />
          </span>
        </button>
      )}

      {/* Main Magazine Stage (min-h-0 keeps flex bounded; fixed bottom toolbar stays 100% visible) */}
      <div
        ref={stageRef}
        onWheel={handleStageWheel}
        onPointerDownCapture={handleStagePointerDownCapture}
        onClickCapture={handleStageClickCapture}
        onPointerDown={handleStagePointerDown}
        onDoubleClick={handleStageDoubleClick}
        onDragStart={(e) => e.preventDefault()}
        style={{
          perspective: isVideoPlaying ? 'none' : '2000px',
          touchAction: 'none',
          transition: `padding-top 300ms ${BOOK_EASING_CSS}, padding-bottom 350ms ${BOOK_EASING_CSS}`,
        }}
        className={`relative z-10 flex-1 min-h-0 overflow-visible flex items-center justify-center px-3 sm:px-8 select-none ${
          !fsHeaderVisible ? 'pt-4' : 'pt-[68px]'
        } ${autoHideBottomBar && !bottomBarLockedOpen && !bottomBarVisible ? 'pb-4' : 'pb-[68px]'} ${
          zoom > 1 ? (isPanning ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-default'
        }`}
      >
        {/* Tab-switch / window-blur Anti-Screenshot Shield */}
        {privacyVeilActive && isPaidProtected && (
          <div className="fixed inset-0 z-[135] bg-[#0f1115]/88 backdrop-blur-xl flex flex-col items-center justify-center text-center p-6 text-[#f5f2eb]">
            <div className="w-12 h-12 rounded-full border border-white/20 flex items-center justify-center mb-4">
              <EyeOff className="w-5 h-5 text-amber-200" />
            </div>
            <h3 className="font-display text-2xl mb-2">Protected Reading Paused</h3>
            <p className="text-sm text-[#f5f2eb]/70 max-w-sm leading-relaxed">
              This Premium edition automatically conceals content when the window loses focus or
              switches tabs. Click back into this window to resume.
            </p>
          </div>
        )}

        {/* Luxury Issuu-Style Paginated Thumbnail Grid Overlay (24 high-res pages per batch, scales to 15,000+ pages) */}
        {thumbnailGridOpen && !loadingPdf && !pdfError && (() => {
          const totalBatches = Math.max(1, Math.ceil(detectedTotalPages / THUMBNAIL_BATCH_SIZE));
          const safeBatch = Math.min(Math.max(0, thumbBatchIndex), totalBatches - 1);
          const batchStart = safeBatch * THUMBNAIL_BATCH_SIZE + 1;
          const batchEnd = Math.min(detectedTotalPages, batchStart + THUMBNAIL_BATCH_SIZE - 1);
          const batchPages = Array.from(
            { length: batchEnd - batchStart + 1 },
            (_, i) => batchStart + i
          );

          const goToBatch = (idx: number) => {
            const clamped = Math.min(Math.max(0, idx), totalBatches - 1);
            setThumbBatchIndex(clamped);
            thumbScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          };

          const paginationControls = totalBatches > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safeBatch === 0}
                  onClick={() => goToBatch(safeBatch - 1)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/8 border border-white/15 text-xs text-[#f5f2eb] hover:bg-white/16 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Previous {THUMBNAIL_BATCH_SIZE}
                </button>
                <span className="font-mono text-[11px] tabular-nums text-[#f5f2eb]/75 px-2 whitespace-nowrap">
                  Pages {batchStart}–{batchEnd} of {detectedTotalPages.toLocaleString()}
                </span>
                <button
                  type="button"
                  disabled={safeBatch >= totalBatches - 1}
                  onClick={() => goToBatch(safeBatch + 1)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/8 border border-white/15 text-xs text-[#f5f2eb] hover:bg-white/16 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  Next {THUMBNAIL_BATCH_SIZE}
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <label className="inline-flex items-center gap-2 text-[11px] text-[#f5f2eb]/65">
                <span>Range</span>
                <select
                  aria-label="Jump to thumbnail page range"
                  value={safeBatch}
                  onChange={(e) => goToBatch(Number(e.target.value))}
                  className="h-8 px-2.5 rounded-full bg-[#24262e] border border-white/18 font-mono text-[11px] text-[#f5f2eb] focus:outline-none focus:border-amber-300/60 cursor-pointer"
                >
                  {Array.from({ length: totalBatches }, (_, b) => {
                    const s = b * THUMBNAIL_BATCH_SIZE + 1;
                    const e = Math.min(detectedTotalPages, s + THUMBNAIL_BATCH_SIZE - 1);
                    return (
                      <option key={b} value={b}>
                        {s}–{e}
                      </option>
                    );
                  })}
                </select>
              </label>
            </div>
          );

          return (
            <div
              ref={thumbScrollRef}
              className="fixed inset-0 z-[155] bg-[#16181e]/96 backdrop-blur-md overflow-y-auto px-5 py-6 sm:px-10 sm:py-8"
            >
              <div className="max-w-6xl mx-auto">
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 mb-5 border-b border-white/10 text-[#f5f2eb]">
                  <div>
                    <h3 className="font-display text-2xl tracking-tight">All Pages</h3>
                    <p className="font-mono text-[11px] tabular-nums text-[#f5f2eb]/60 mt-0.5">
                      {detectedTotalPages.toLocaleString()} pages total · Showing{' '}
                      {batchStart}–{batchEnd}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setThumbnailGridOpen(false)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-white/20 bg-white/6 text-xs text-[#f5f2eb] hover:bg-white/14 cursor-pointer transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                    Close Grid
                  </button>
                </div>

                {totalBatches > 1 && <div className="mb-6">{paginationControls}</div>}

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-x-5 gap-y-7">
                  {batchPages.map((p) => {
                    const pAccess = getPageAccess(p);
                    const isCurrent = visiblePageNumbers.includes(p);
                    return (
                      <ThumbnailTile
                        key={p}
                        pdfDoc={pdfDoc}
                        pageNumber={p}
                        aspectRatio={safeAspect}
                        access={pAccess}
                        isCurrent={isCurrent}
                        onSelect={() => {
                          jumpToPage(p);
                          setThumbnailGridOpen(false);
                        }}
                      />
                    );
                  })}
                </div>

                {totalBatches > 1 && (
                  <div className="mt-8 pt-5 border-t border-white/10">{paginationControls}</div>
                )}
              </div>
            </div>
          );
        })()}

        {loadingPdf ? (
          <div
            role="status"
            aria-label="Streaming brochure pages"
            style={{
              width: `${Math.round(basePageWidth)}px`,
              aspectRatio: `${safeAspect}`,
              backdropFilter: 'blur(16px)',
              WebkitBackdropFilter: 'blur(16px)',
              border: isLightBackdrop
                ? '1px solid rgba(28, 25, 23, 0.14)'
                : '1px solid rgba(255, 255, 255, 0.18)',
              background: isLightBackdrop
                ? 'linear-gradient(145deg, rgba(255,255,255,0.68), rgba(244,240,232,0.46))'
                : 'linear-gradient(145deg, rgba(255,255,255,0.11), rgba(255,255,255,0.04))',
            }}
            className="relative overflow-hidden shadow-[0_28px_80px_-20px_rgba(0,0,0,0.45)] flex flex-col items-center justify-center gap-3.5 text-center p-6"
          >
            {/* Gentle diagonal glass shimmer wave */}
            <div
              aria-hidden="true"
              className="oms-glass-shimmer pointer-events-none absolute inset-y-0 -left-1/2 w-[85%]"
              style={{
                background: isLightBackdrop
                  ? 'linear-gradient(105deg, transparent 0%, rgba(255,255,255,0.65) 50%, transparent 100%)'
                  : 'linear-gradient(105deg, transparent 0%, rgba(255,255,255,0.16) 50%, transparent 100%)',
              }}
            />
            <div
              className={`relative z-10 w-7 h-7 border-2 rounded-full animate-spin ${
                isLightBackdrop
                  ? 'border-[#1c1917]/15 border-t-[#1c1917]/80'
                  : 'border-white/20 border-t-white/90'
              }`}
            />
            <p
              className={`relative z-10 font-mono text-[11px] uppercase tracking-[0.18em] ${
                isLightBackdrop ? 'text-[#1c1917]/75' : 'text-[#f5f2eb]/80'
              }`}
            >
              Streaming Pages...
            </p>
          </div>
        ) : pdfError ? (
          <div className="max-w-md w-full bg-[#fbf9f5] text-[#1c1917] border border-[#d6cfc2] p-8 text-center shadow-2xl">
            <AlertCircle className="w-7 h-7 text-[#9f1239] mx-auto mb-3" />
            <h3 className="font-display text-xl mb-2">Unable to Open Brochure</h3>
            <p className="text-sm text-[#57534e] leading-relaxed mb-5">{pdfError}</p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1c1917] text-[#fbf9f5] text-xs font-medium cursor-pointer hover:bg-[#322d29]"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry
              </button>
              <button
                type="button"
                onClick={handleCloseReader}
                aria-label="Close reader"
                className="px-4 py-2 border border-[#d6cfc2] text-[#1c1917] text-xs font-medium cursor-pointer hover:bg-[#f2eee7]"
              >
                Close
              </button>
            </div>
          </div>
        ) : accessibleMode && brochure.allowAccessibleView && !spreadHasProtectedPage ? (
          <article className="w-full max-w-2xl max-h-full overflow-y-auto my-auto bg-[#fbf9f5] text-[#1c1917] border border-[#e7e2d9] shadow-2xl p-6 sm:p-10">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#78716c] mb-2">
              Accessible Text Reader · Pages {currentSpread.label}
            </p>
            <div className="divide-y divide-[#e7e2d9]">
              {visiblePageNumbers.map((pageNum) => {
                const entry = accessibleDataMap[pageNum];
                return (
                  <section key={pageNum} className="py-5 first:pt-2 last:pb-0">
                    <h3 className="font-mono text-xs uppercase tracking-[0.14em] text-[#78716c] mb-2.5">
                      Page {pageNum}
                    </h3>
                    {accessibleLoading && !entry ? (
                      <p className="text-sm text-[#78716c]">Extracting readable text…</p>
                    ) : (
                      <>
                        <p className="text-[15px] leading-relaxed text-[#292524] whitespace-pre-line">
                          {entry?.text?.trim() ||
                            'No selectable text was found on this page (it may contain artwork or scanned imagery).'}
                        </p>
                        {entry?.links && entry.links.length > 0 && (
                          <div className="mt-4 pt-3 border-t border-[#e7e2d9] space-y-1.5">
                            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#78716c]">
                              Links on this page
                            </p>
                            {entry.links.map((link) => (
                              <a
                                key={link.url}
                                href={link.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs text-[#1c1917] underline underline-offset-2 hover:opacity-75 mr-4"
                              >
                                <ExternalLink className="w-3 h-3 shrink-0" />
                                {link.label}
                              </a>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </section>
                );
              })}
            </div>
          </article>
        ) : (
          <div
            ref={spreadWrapperRef}
            onDragStart={(e) => e.preventDefault()}
            style={{
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
              transformOrigin: 'center center',
              transformStyle: isVideoPlaying ? 'flat' : 'preserve-3d',
              touchAction: 'none',
              willChange: 'transform',
              transition:
                doubleTapAnimating && !isPinching && !isPanning
                  ? `transform ${DOUBLE_TAP_ANIM_MS}ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease`
                  : 'opacity 200ms ease',
            }}
            className={`relative mx-auto my-auto flex items-stretch justify-center select-none ${
              privacyVeilActive && isPaidProtected ? 'blur-2xl opacity-25' : ''
            }`}
          >
            {(() => {
              // Debounced raster target width prevents stuttering during fullscreen resize transitions
              const debAvailW = Math.max(
                240,
                debouncedStageSize.w - (isTwoPageLayout ? 104 : 48)
              );
              const debAvailH = Math.max(180, debouncedStageSize.h - 88);
              const debHeightW = debAvailH * safeAspect;
              const debWidthP = isTwoPageLayout ? debAvailW / 2 : debAvailW;
              const debouncedRenderWidth = Math.max(
                120,
                Math.min(isTwoPageLayout ? 560 : 680, Math.min(debHeightW, debWidthP))
              );

              // Smooth Cover <-> Spread horizontal glide:
              // In 2-page layout, keep a constant 2-page-wide spine anchor (`2 * basePageWidth`)
              // and glide `-25%` (Cover Page 1 dead center) <-> `0%` (Pages 2-3 spread centered) over 500ms.
              const targetIsCover =
                isTwoPageLayout &&
                (activeFlipOverlay
                  ? activeFlipOverlay.toSpread.left === null &&
                    activeFlipOverlay.toSpread.right === 1
                  : isCenteredCover);
              const bookGlideShiftX = isTwoPageLayout && targetIsCover ? '-25%' : '0%';
              const isFlippingActive = Boolean(activeFlipOverlay);
              const sheenPos = activeFlipOverlay
                ? Math.round(activeFlipOverlay.progress * 140 - 20)
                : 0;
              const sheenOpacity = activeFlipOverlay
                ? Math.sin(activeFlipOverlay.progress * Math.PI)
                : 0;

              return (
                <div
                  style={{
                    width: isTwoPageLayout
                      ? `${Math.round(basePageWidth) * 2}px`
                      : `${Math.round(basePageWidth)}px`,
                    transform: `translateX(${bookGlideShiftX})`,
                    transition: `transform ${FLIP_DURATION_MS}ms ${BOOK_EASING_CSS}, width 300ms ${BOOK_EASING_CSS}`,
                    transformStyle: isVideoPlaying ? 'flat' : 'preserve-3d',
                  }}
                  className="relative flex items-stretch gap-0 shrink-0"
                >
                  {/* Left slot: empty on Cover (Page 1), populated on Interior Spreads & Even Last Page */}
                  {isTwoPageLayout && (
                    <div
                      data-brochure-page={currentSpread.left ?? undefined}
                      className={`shrink-0 ${
                        currentSpread.left !== null
                          ? isVideoPlaying
                            ? 'ring-1 ring-black/15'
                            : 'shadow-[0_24px_70px_-18px_rgba(0,0,0,0.65)]'
                          : 'pointer-events-none'
                      }`}
                      style={{
                        width: `${Math.round(basePageWidth)}px`,
                        transition: `width 300ms ${BOOK_EASING_CSS}`,
                        opacity:
                          isFlippingActive &&
                          activeFlipOverlay &&
                          !activeFlipOverlay.isForward &&
                          activeFlipOverlay.toSpread.left === null
                            ? 0
                            : 1,
                      }}
                    >
                      {currentSpread.left !== null && (
                        <BrochurePageCanvas
                          pdfDoc={pdfDoc}
                          brochure={brochure}
                          pageNumber={currentSpread.left}
                          access={getPageAccess(currentSpread.left)}
                          targetWidth={basePageWidth}
                          renderWidth={debouncedRenderWidth}
                          zoom={zoom}
                          watermarkText={watermarkText}
                          showWatermark={showWatermark}
                          protectPage={isPaidProtected}
                          pageCache={pageCacheRef}
                          searchQuery={searchQuery}
                          isActiveSearchPage={searchMatches[searchMatchIdx] === currentSpread.left}
                          videoHotspots={brochure.videoHotspots}
                          isFlipping={isFlippingActive}
                          disableInteractiveOverlays={pinchPassthrough}
                          onVideoPlayingChange={handleVideoPlayingChange}
                          onInternalLinkJump={flipToPage}
                          onAspectDetected={handleAspectDetected}
                          onContactUnlock={
                            onContactUnlock
                              ? () => onContactUnlock(brochure, currentSpread.left!)
                              : undefined
                          }
                        />
                      )}
                    </div>
                  )}

                  {/* Right slot: Cover (Page 1), right page of spreads, or single-page view */}
                  <div
                    data-brochure-page={currentSpread.right ?? undefined}
                    className={`shrink-0 ${
                      currentSpread.right !== null
                        ? isVideoPlaying
                          ? 'ring-1 ring-black/15'
                          : 'shadow-[0_24px_70px_-18px_rgba(0,0,0,0.65)]'
                        : 'pointer-events-none'
                    }`}
                    style={{
                      width: `${Math.round(basePageWidth)}px`,
                      transition: `width 300ms ${BOOK_EASING_CSS}`,
                      opacity:
                        isFlippingActive &&
                        activeFlipOverlay &&
                        activeFlipOverlay.isForward &&
                        activeFlipOverlay.toSpread.right === null
                          ? 0
                          : 1,
                    }}
                  >
                    {currentSpread.right !== null && (
                      <BrochurePageCanvas
                        pdfDoc={pdfDoc}
                        brochure={brochure}
                        pageNumber={currentSpread.right}
                        access={getPageAccess(currentSpread.right)}
                        targetWidth={basePageWidth}
                        renderWidth={debouncedRenderWidth}
                        zoom={zoom}
                        watermarkText={watermarkText}
                        showWatermark={showWatermark}
                        protectPage={isPaidProtected}
                        pageCache={pageCacheRef}
                        searchQuery={searchQuery}
                        isActiveSearchPage={searchMatches[searchMatchIdx] === currentSpread.right}
                        videoHotspots={brochure.videoHotspots}
                        isFlipping={isFlippingActive}
                        disableInteractiveOverlays={pinchPassthrough}
                        onVideoPlayingChange={handleVideoPlayingChange}
                        onInternalLinkJump={flipToPage}
                        onAspectDetected={handleAspectDetected}
                        onContactUnlock={
                          onContactUnlock
                            ? () => onContactUnlock(brochure, currentSpread.right!)
                            : undefined
                        }
                      />
                    )}
                  </div>

                  {/* Silent 3D Page-Fold / Curl Leaf Overlay with Specular Glossy Paper Shine */}
                  {isFlippingActive && activeFlipOverlay && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 pointer-events-none z-20"
                      style={{ perspective: '2000px' }}
                    >
                      {/* Pre-rendered underlying target half revealed beneath the curling page */}
                      {activeFlipOverlay.isForward && activeFlipOverlay.toSpread.right !== null && (
                        <div
                          className="absolute top-0 bottom-0 overflow-hidden shadow-[0_24px_70px_-18px_rgba(0,0,0,0.55)]"
                          style={{
                            left: isTwoPageLayout ? '50%' : 0,
                            width: `${Math.round(basePageWidth)}px`,
                          }}
                        >
                          <CachedLeafFace
                            bitmap={pageCacheRef.current.get(activeFlipOverlay.toSpread.right)}
                            pageNumber={activeFlipOverlay.toSpread.right}
                            access={getPageAccess(activeFlipOverlay.toSpread.right)}
                            fallbackWidth={basePageWidth}
                            aspectRatio={safeAspect}
                          />
                          {/* Retreating spine fold shadow */}
                          <div
                            className="absolute inset-0 pointer-events-none"
                            style={{
                              background: `linear-gradient(to right, rgba(0,0,0,${(
                                activeFlipOverlay.shadowStrength * 0.32
                              ).toFixed(3)}), transparent 50%)`,
                            }}
                          />
                        </div>
                      )}

                      {!activeFlipOverlay.isForward && activeFlipOverlay.toSpread.left !== null && (
                        <div
                          className="absolute top-0 bottom-0 overflow-hidden shadow-[0_24px_70px_-18px_rgba(0,0,0,0.55)]"
                          style={{
                            left: 0,
                            width: `${Math.round(basePageWidth)}px`,
                          }}
                        >
                          <CachedLeafFace
                            bitmap={pageCacheRef.current.get(activeFlipOverlay.toSpread.left)}
                            pageNumber={activeFlipOverlay.toSpread.left}
                            access={getPageAccess(activeFlipOverlay.toSpread.left)}
                            fallbackWidth={basePageWidth}
                            aspectRatio={safeAspect}
                          />
                          <div
                            className="absolute inset-0 pointer-events-none"
                            style={{
                              background: `linear-gradient(to left, rgba(0,0,0,${(
                                activeFlipOverlay.shadowStrength * 0.32
                              ).toFixed(3)}), transparent 50%)`,
                            }}
                          />
                        </div>
                      )}

                      {/* Subtle cast shadow on the locked outgoing base page during Single-Page Portrait backward sweep */}
                      {activeFlipOverlay.isSinglePortraitPrev && (
                        <div
                          className="absolute inset-0 pointer-events-none"
                          style={{
                            background: `linear-gradient(to right, rgba(0,0,0,${(
                              activeFlipOverlay.shadowStrength * 0.28
                            ).toFixed(3)}), transparent 55%)`,
                          }}
                        />
                      )}

                      {/* Turning 3D Leaf pivoting around the central spine (or left edge on Single-Page Portrait backward sweep) */}
                      <div
                        className="absolute top-0 bottom-0"
                        style={{
                          width: `${Math.round(basePageWidth)}px`,
                          left: isTwoPageLayout
                            ? activeFlipOverlay.isForward
                              ? '50%'
                              : 0
                            : 0,
                          transformOrigin:
                            activeFlipOverlay.isForward || activeFlipOverlay.isSinglePortraitPrev
                              ? 'left center'
                              : 'right center',
                          transform: `rotateY(${activeFlipOverlay.angleDeg.toFixed(2)}deg)`,
                          transformStyle: 'preserve-3d',
                          willChange: 'transform',
                        }}
                      >
                        {/* Front face of turning page + soft spine crease shadow + glossy specular reflection sweep */}
                        <div
                          className="absolute inset-0 overflow-hidden bg-[#faf9f6]"
                          style={{ backfaceVisibility: 'hidden' }}
                        >
                          <CachedLeafFace
                            bitmap={
                              activeFlipOverlay.frontPage !== null
                                ? pageCacheRef.current.get(activeFlipOverlay.frontPage)
                                : undefined
                            }
                            pageNumber={activeFlipOverlay.frontPage}
                            access={getPageAccess(activeFlipOverlay.frontPage)}
                            fallbackWidth={basePageWidth}
                            aspectRatio={safeAspect}
                          />
                          <div
                            className="absolute inset-0 pointer-events-none"
                            style={{
                              background: activeFlipOverlay.isSinglePortraitPrev
                                ? `linear-gradient(to right, rgba(0,0,0,${(
                                    activeFlipOverlay.shadowStrength * 0.3
                                  ).toFixed(3)}), transparent 58%)`
                                : activeFlipOverlay.isForward
                                  ? `linear-gradient(to left, rgba(0,0,0,${(
                                      activeFlipOverlay.shadowStrength * 0.36
                                    ).toFixed(3)}), transparent 62%)`
                                  : `linear-gradient(to right, rgba(0,0,0,${(
                                      activeFlipOverlay.shadowStrength * 0.36
                                    ).toFixed(3)}), transparent 62%)`,
                            }}
                          />
                          {/* Dynamic glossy paper shine (specular light sweep) */}
                          <div
                            className="absolute inset-0 pointer-events-none"
                            style={{
                              background:
                                'linear-gradient(115deg, transparent 20%, rgba(255,255,255,0.32) 48%, rgba(255,255,255,0.08) 55%, transparent 80%)',
                              backgroundSize: '200% 100%',
                              backgroundPosition: `${sheenPos}% 0%`,
                              opacity: Number((sheenOpacity * 0.95).toFixed(3)),
                            }}
                          />
                        </div>

                        {/* Back face of turning page + spine shadow + glossy specular sweep */}
                        <div
                          className="absolute inset-0 overflow-hidden bg-[#faf9f6]"
                          style={{
                            backfaceVisibility: 'hidden',
                            transform: 'rotateY(180deg)',
                          }}
                        >
                          <CachedLeafFace
                            bitmap={
                              activeFlipOverlay.backPage !== null
                                ? pageCacheRef.current.get(activeFlipOverlay.backPage)
                                : undefined
                            }
                            pageNumber={activeFlipOverlay.backPage}
                            access={getPageAccess(activeFlipOverlay.backPage)}
                            fallbackWidth={basePageWidth}
                            aspectRatio={safeAspect}
                          />
                          <div
                            className="absolute inset-0 pointer-events-none"
                            style={{
                              background: activeFlipOverlay.isForward
                                ? `linear-gradient(to right, rgba(0,0,0,${(
                                    activeFlipOverlay.shadowStrength * 0.32
                                  ).toFixed(3)}), transparent 58%)`
                                : `linear-gradient(to left, rgba(0,0,0,${(
                                    activeFlipOverlay.shadowStrength * 0.32
                                  ).toFixed(3)}), transparent 58%)`,
                            }}
                          />
                          {/* Dynamic glossy paper shine on arriving face */}
                          <div
                            className="absolute inset-0 pointer-events-none"
                            style={{
                              background:
                                'linear-gradient(115deg, transparent 20%, rgba(255,255,255,0.32) 48%, rgba(255,255,255,0.08) 55%, transparent 80%)',
                              backgroundSize: '200% 100%',
                              backgroundPosition: `${120 - sheenPos}% 0%`,
                              opacity: Number((sheenOpacity * 0.9).toFixed(3)),
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        )}
      </div>

      {/* Invisible bottom-edge hover/touch trigger zone (disabled in Cinema Clean Mode while video plays) */}
      {autoHideBottomBar && !bottomBarEffectiveVisible && !isVideoPlaying && (
        <div
          aria-hidden="true"
          onMouseEnter={revealBottomBar}
          onTouchStart={revealBottomBar}
          onPointerDown={revealBottomBar}
          className="fixed bottom-0 left-0 right-0 h-[36px] z-[150] bg-transparent"
        />
      )}

      {/* Bottom Dark Control Bar (#24262e) — hides cleanly during active video playback */}
      <footer
        onMouseEnter={autoHideBottomBar && !isVideoPlaying ? revealBottomBar : undefined}
        onMouseLeave={autoHideBottomBar && !isVideoPlaying ? scheduleBottomBarHide : undefined}
        onTouchStart={autoHideBottomBar && !isVideoPlaying ? revealBottomBar : undefined}
        style={{
          transform: !bottomBarEffectiveVisible ? 'translateY(100%)' : 'translateY(0)',
          transition: `transform 350ms ${BOOK_EASING_CSS}`,
          pointerEvents: bottomBarEffectiveVisible ? 'auto' : 'none',
        }}
        className={`fixed bottom-0 left-0 right-0 oms-safe-bottom bg-[#24262e] text-[#f5f2eb] flex flex-col shrink-0 z-[140] will-change-transform ${
          isVideoPlaying ? '' : 'shadow-[0_-6px_24px_rgba(0,0,0,0.4)]'
        }`}
      >
        {/* Full-Width (100% edge-to-edge) Interactive Page Scrubber Progress Bar with Visible White Thumb Handle */}
        {(() => {
          const scrubPercent =
            spreads.length <= 1
              ? 100
              : Math.max(0, Math.min(100, (safeSpreadIndex / Math.max(1, spreads.length - 1)) * 100));
          return (
            <div
              className={`group relative w-full h-5 -mt-2.5 flex items-center select-none ${
                isSinglePagePdf ? 'pointer-events-none opacity-45' : 'cursor-pointer'
              }`}
              title="Scrub through pages"
            >
              {/* Background Track */}
              <div className="relative w-full h-[3px] group-hover:h-[4px] bg-white/20 transition-all duration-150">
                {/* Active Progress Fill */}
                <div
                  className="h-full bg-[#ffffff] transition-all duration-100"
                  style={{ width: `${scrubPercent}%` }}
                />
              </div>

              {/* Clearly Visible Solid White Circular Thumb Handle (14px -> 18px on hover/drag) */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full bg-white border border-black/35 shadow-[0_1px_6px_rgba(0,0,0,0.55)] transition-transform duration-150 z-10 ${
                  isScrubbing
                    ? 'scale-[1.285]'
                    : 'group-hover:scale-[1.285]'
                }`}
                style={{
                  width: '14px',
                  height: '14px',
                  left: `clamp(7px, ${scrubPercent}%, calc(100% - 7px))`,
                }}
              />

              <input
                type="range"
                aria-label="Scrub pages"
                min={0}
                max={Math.max(0, spreads.length - 1)}
                value={safeSpreadIndex}
                disabled={isSinglePagePdf}
                onPointerDown={() => setIsScrubbing(true)}
                onPointerUp={() => setIsScrubbing(false)}
                onPointerCancel={() => setIsScrubbing(false)}
                onBlur={() => setIsScrubbing(false)}
                onChange={(e) => {
                  cancelFlipAnimation();
                  setFlipState(null);
                  resetZoomAndPan();
                  setSpreadIndex(Number(e.target.value));
                }}
                className="absolute inset-0 z-20 w-full h-full opacity-0 cursor-grab active:cursor-grabbing disabled:cursor-default m-0"
              />
            </div>
          );
        })()}

        {/* Controls Row: Mobile (<640px) exact 6 evenly spaced items: Page # | Thumbnails | Search | Share | More Tools | Fullscreen */}
        <div className="h-[52px] px-3 sm:px-5 flex items-center justify-between sm:gap-2 min-w-0">
          {/* 1. Page Counter (4-5 / 5 or 1 / 140) */}
          <form onSubmit={handlePageJumpSubmit} className="flex items-center gap-1 shrink-0 min-w-0">
            <span className="hidden sm:inline font-mono text-xs tabular-nums text-[#f5f2eb]/95 whitespace-nowrap">
              {currentSpread.label}
            </span>
            <input
              type="text"
              inputMode="numeric"
              aria-label="Jump to page number"
              value={pageJumpInput}
              onChange={(e) => setPageJumpInput(e.target.value.replace(/[^\d]/g, ''))}
              onBlur={() => {
                const parsed = Number(pageJumpInput);
                if (Number.isFinite(parsed) && parsed >= 1) {
                  jumpToPage(parsed);
                } else {
                  setPageJumpInput(String(primaryPageNumber));
                }
              }}
              className="sm:hidden w-8 h-7 bg-white/10 border border-white/15 rounded-sm text-center font-mono text-xs tabular-nums text-[#f5f2eb] focus:outline-none focus:border-white/40"
            />
            <span className="font-mono text-[11px] sm:text-xs tabular-nums text-[#f5f2eb]/55 whitespace-nowrap">
              / {detectedTotalPages}
            </span>
          </form>

          {/* 2. Page Thumbnails (direct flex child on mobile; grouped with Zoom Slider on desktop) */}
          <button
            type="button"
            onClick={() => {
              setMobileMoreOpen(false);
              setThumbnailGridOpen((v) => !v);
            }}
            aria-label="Toggle page thumbnails"
            aria-pressed={thumbnailGridOpen}
            className={`sm:hidden w-9 h-9 flex items-center justify-center cursor-pointer transition-colors shrink-0 rounded-sm ${
              thumbnailGridOpen ? 'bg-white/20 text-white' : 'hover:bg-white/10 text-[#f5f2eb]/85'
            }`}
            title="Page thumbnails"
          >
            <LayoutGrid className="w-[18px] h-[18px]" />
          </button>

          {/* Desktop Center Group: Thumbnail Grid Icon directly next to - / + Zoom Slider & Percentage Badge */}
          <div className="hidden sm:flex items-center justify-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setMobileMoreOpen(false);
                setThumbnailGridOpen((v) => !v);
              }}
              aria-label="Toggle page thumbnails"
              aria-pressed={thumbnailGridOpen}
              className={`w-8 h-8 flex items-center justify-center cursor-pointer transition-colors shrink-0 rounded-sm ${
                thumbnailGridOpen ? 'bg-white/20 text-white' : 'hover:bg-white/10 text-[#f5f2eb]/85'
              }`}
              title="Page thumbnails"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>

            <div className="w-px h-4 bg-white/15 shrink-0" />

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setZoom((z) => {
                    const next = Math.max(MIN_ZOOM, Number((z - 0.15).toFixed(2)));
                    if (next <= 1) setPan({ x: 0, y: 0 });
                    else setPan((p) => clampPan(p.x, p.y, next));
                    return next;
                  })
                }
                aria-label="Zoom out"
                className="w-7 h-7 flex items-center justify-center hover:bg-white/10 cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <input
                type="range"
                aria-label="Zoom level"
                min={MIN_ZOOM}
                max={MAX_ZOOM}
                step={0.05}
                value={zoom}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setZoom(next);
                  if (next <= 1) setPan({ x: 0, y: 0 });
                  else setPan((p) => clampPan(p.x, p.y, next));
                }}
                className="w-24 lg:w-28 h-1 accent-[#f5f2eb] bg-white/20 cursor-pointer"
              />
              <button
                type="button"
                onClick={() =>
                  setZoom((z) => {
                    const next = Math.min(MAX_ZOOM, Number((z + 0.15).toFixed(2)));
                    setPan((p) => clampPan(p.x, p.y, next));
                    return next;
                  })
                }
                aria-label="Zoom in"
                className="w-7 h-7 flex items-center justify-center hover:bg-white/10 cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={resetZoomAndPan}
                className="w-11 h-7 font-mono text-[11px] tabular-nums text-[#f5f2eb]/85 hover:bg-white/10 cursor-pointer text-center"
                title="Reset zoom to fit"
              >
                {Math.round(zoom * 100)}%
              </button>
            </div>
          </div>

          {/* 3. Mobile Search Trigger (direct flex child for even 6-item spacing) */}
          <button
            type="button"
            onClick={() => {
              setMobileMoreOpen(false);
              setSearchOpen((v) => !v);
            }}
            aria-label="Search inside brochure"
            aria-expanded={searchOpen}
            className={`sm:hidden w-9 h-9 flex items-center justify-center cursor-pointer transition-colors rounded-sm shrink-0 ${
              searchOpen ? 'bg-white/20 text-white' : 'text-[#f5f2eb]/85 hover:bg-white/10'
            }`}
            title="Search text"
          >
            <Search className="w-[18px] h-[18px]" />
          </button>

          {/* Desktop Right Group (on mobile <640px, Share/More/Fullscreen sit directly in the row) */}
          <div className="contents sm:flex sm:items-center sm:gap-1 sm:shrink-0">
          {!isNarrowPortrait && !isSinglePagePdf && (
            <button
              type="button"
              onClick={handleToggleViewMode}
              aria-label={viewMode === 'spread' ? 'Switch to single page' : 'Switch to two-page spread'}
              className="hidden xl:inline-flex items-center justify-center w-8 h-8 text-[#f5f2eb]/85 hover:bg-white/10 cursor-pointer"
              title={viewMode === 'spread' ? 'Single page view' : 'Two-page spread'}
            >
              {viewMode === 'spread' ? (
                <Square className="w-3.5 h-3.5" />
              ) : (
                <Columns2 className="w-3.5 h-3.5" />
              )}
            </button>
          )}

          {brochure.allowAccessibleView && (
            <button
              type="button"
              disabled={spreadHasProtectedPage}
              onClick={() => setAccessibleMode((v) => !v)}
              aria-pressed={accessibleMode && !spreadHasProtectedPage}
              className={`hidden sm:inline-flex items-center gap-1 px-2 h-8 text-xs transition-colors whitespace-nowrap ${
                spreadHasProtectedPage
                  ? 'opacity-35 cursor-not-allowed text-[#f5f2eb]/60'
                  : accessibleMode
                    ? 'bg-[#f5f2eb] text-[#24262e] font-medium cursor-pointer'
                    : 'text-[#f5f2eb]/85 hover:bg-white/10 cursor-pointer'
              }`}
              title={
                spreadHasProtectedPage
                  ? 'Accessible view is disabled on locked or preview pages'
                  : 'Accessible View'
              }
            >
              <FileText className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Text</span>
            </button>
          )}

          {/* Listen / AI Audio Book — desktop bar only (inside More Tools on mobile portrait) */}
          <button
            type="button"
            onClick={() => {
              setMobileMoreOpen(false);
              setAudioBookOpen((v) => {
                const next = !v;
                if (next) {
                  setShareOpen(false);
                  setPaletteOpen(false);
                }
                return next;
              });
            }}
            aria-label="Listen / हिंदी में सुनें (Audio Book)"
            aria-pressed={audioBookOpen}
            className={`hidden sm:inline-flex relative items-center justify-center gap-1 px-2 h-8 text-xs cursor-pointer transition-colors whitespace-nowrap rounded-sm ${
              audioBookOpen
                ? 'bg-amber-500/25 text-amber-200 border border-amber-400/40'
                : audioBookSpeaking
                  ? 'bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                  : 'text-[#f5f2eb]/85 hover:bg-white/10'
            }`}
            title="Listen / हिंदी में सुनें (AI Audio Book)"
          >
            <Headphones className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden xl:inline font-medium">Listen</span>
            {audioBookSpeaking && (
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse shrink-0"
              />
            )}
          </button>

          {/* 3x Magic Loupe Lens — desktop bar only (inside More Tools on mobile portrait) */}
          <button
            type="button"
            disabled={accessibleMode || freeVisiblePageNumbers.length === 0}
            onClick={() => {
              setMobileMoreOpen(false);
              setLoupeActive((v) => {
                const next = !v;
                if (next) {
                  setSnipToolOpen(false);
                  setSearchOpen(false);
                  setShareOpen(false);
                  setPaletteOpen(false);
                  setAudioBookOpen(false);
                }
                return next;
              });
            }}
            aria-label="Toggle 3x Magic Loupe Lens"
            aria-pressed={loupeActive}
            className={`hidden sm:flex w-8 h-8 items-center justify-center transition-colors rounded-sm ${
              accessibleMode || freeVisiblePageNumbers.length === 0
                ? 'opacity-35 cursor-not-allowed text-[#f5f2eb]/60'
                : loupeActive
                  ? 'bg-sky-500/25 text-sky-200 border border-sky-400/45 cursor-pointer'
                  : 'text-[#f5f2eb]/85 hover:bg-white/10 cursor-pointer'
            }`}
            title={
              freeVisiblePageNumbers.length === 0
                ? 'Magic Loupe is disabled on locked or preview-blur pages'
                : loupeActive
                  ? 'Turn off 3x Magic Loupe Lens (Esc)'
                  : 'Magic Loupe Lens (3× vector magnifier)'
            }
          >
            <ScanSearch className="w-4 h-4" />
          </button>

          {/* Branded QR Snip & Share — desktop bar only (inside More Tools on mobile portrait) */}
          {!spreadHasProtectedPage && !accessibleMode && freeVisiblePageNumbers.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMobileMoreOpen(false);
                setLoupeActive(false);
                setSearchOpen(false);
                setShareOpen(false);
                setPaletteOpen(false);
                setSnipToolOpen(true);
              }}
              aria-label="Snip and Share clipped poster card"
              aria-pressed={snipToolOpen}
              className={`hidden sm:flex w-8 h-8 items-center justify-center transition-colors rounded-sm cursor-pointer ${
                snipToolOpen
                  ? 'bg-amber-500/25 text-amber-200 border border-amber-400/45'
                  : 'text-[#f5f2eb]/85 hover:bg-white/10'
              }`}
              title="Snip & Share (clip recipe/quote as branded card)"
            >
              <Scissors className="w-4 h-4" />
            </button>
          )}

          {/* Desktop/Landscape Search Trigger */}
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            aria-label="Search inside brochure"
            aria-expanded={searchOpen}
            className={`hidden sm:flex w-8 h-8 items-center justify-center cursor-pointer transition-colors ${
              searchOpen ? 'bg-white/20 text-white' : 'text-[#f5f2eb]/85 hover:bg-white/10'
            }`}
            title="Search text"
          >
            <Search className="w-4 h-4" />
          </button>

          {/* 4. Share Trigger + Popover (visible directly on mobile portrait & desktop) */}
          <div ref={shareBtnRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                setMobileMoreOpen(false);
                setPaletteOpen(false);
                setShareOpen((v) => !v);
              }}
              aria-label="Share brochure link"
              aria-expanded={shareOpen}
              className={`flex w-9 h-9 sm:w-8 sm:h-8 items-center justify-center cursor-pointer transition-colors rounded-sm ${
                shareOpen ? 'bg-white/20 text-white' : 'text-[#f5f2eb]/85 hover:bg-white/10'
              }`}
              title="Share"
            >
              <Share2 className="w-[18px] h-[18px] sm:w-4 sm:h-4" />
            </button>

            {shareOpen && (
              <div
                role="dialog"
                aria-label="Share brochure"
                className="fixed bottom-[60px] right-2 sm:absolute sm:bottom-11 sm:right-0 w-[min(18rem,calc(100vw-16px))] sm:w-80 bg-[#1a1d24] border border-white/15 rounded-xl sm:rounded-none shadow-2xl p-4 text-[#f5f2eb] z-50"
              >
                <p className="text-xs font-medium tracking-wide mb-2.5">Share this Edition</p>
                <div className="flex items-center gap-1.5 mb-3">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    aria-label="Shareable link"
                    onFocus={(e) => e.currentTarget.select()}
                    className="flex-1 min-w-0 h-8 px-2.5 bg-white/10 border border-white/15 font-mono text-[11px] text-[#f5f2eb] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCopyShareLink}
                    className="h-8 px-3 bg-[#f5f2eb] text-[#1c1917] text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-white shrink-0"
                  >
                    {shareCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {shareCopied ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <label className="flex items-center gap-2 text-xs text-[#f5f2eb]/80 cursor-pointer select-none mb-3">
                  <input
                    type="checkbox"
                    checked={shareStartAtPage}
                    onChange={(e) => setShareStartAtPage(e.target.checked)}
                    className="accent-amber-400"
                  />
                  <span>
                    Start at page{' '}
                    <strong className="font-mono tabular-nums">{primaryPageNumber}</strong>
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => void handleNativeShareBrochure()}
                  className="w-full h-9 rounded-md bg-[#b50b12] hover:bg-[#99090f] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  {shareFeedback ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>{shareFeedback}</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Share with Preview</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Reading Backdrop Control + Popover (popover also reused by Mobile More menu without phantom mobile flex slot) */}
          <div
            ref={backdropBtnRef}
            className={
              paletteOpen
                ? 'fixed bottom-0 right-0 w-0 h-0 z-50 sm:w-auto sm:h-auto sm:relative'
                : 'hidden sm:block sm:relative'
            }
          >
            <button
              type="button"
              onClick={() => setPaletteOpen((o) => !o)}
              aria-expanded={paletteOpen}
              aria-label="Reading Backdrop color settings"
              className={`hidden sm:inline-flex items-center gap-1 px-2 h-8 text-xs cursor-pointer transition-colors whitespace-nowrap ${
                paletteOpen ? 'bg-white/15 text-white' : 'text-[#f5f2eb]/90 hover:bg-white/10'
              }`}
              title="Reading Backdrop"
            >
              <Palette className="w-3.5 h-3.5" />
              <span
                className="w-3 h-3 rounded-full border border-white/40 shrink-0"
                style={{ backgroundColor: backdropColor }}
              />
              {backdropLocked && <Lock className="w-3 h-3 text-amber-300 shrink-0" />}
            </button>

            {paletteOpen && (
              <div
                role="dialog"
                aria-label="Reading Backdrop preferences"
                className="fixed bottom-[60px] right-2 sm:absolute sm:bottom-11 sm:right-0 w-[min(18rem,calc(100vw-16px))] sm:w-72 bg-[#1a1d24] border border-white/15 rounded-xl sm:rounded-none shadow-2xl p-4 text-[#f5f2eb] z-50"
              >
                <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-white/10">
                  <div>
                    <p className="text-xs font-medium tracking-wide">Reading Backdrop</p>
                    <p className="text-[11px] text-[#f5f2eb]/55">
                      {backdropLocked ? 'Locked across all brochures' : 'Session only'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleBackdropLock}
                    aria-pressed={backdropLocked}
                    title={
                      backdropLocked
                        ? 'Unlock background preference'
                        : 'Lock this background for all future brochures'
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium cursor-pointer border transition-colors whitespace-nowrap ${
                      backdropLocked
                        ? 'bg-amber-400/15 border-amber-300/50 text-amber-200 hover:bg-amber-400/25'
                        : 'bg-white/5 border-white/15 text-[#f5f2eb]/80 hover:bg-white/10'
                    }`}
                  >
                    {backdropLocked ? (
                      <>
                        <Lock className="w-3 h-3" />
                        Locked
                      </>
                    ) : (
                      <>
                        <Unlock className="w-3 h-3" />
                        Lock
                      </>
                    )}
                  </button>
                </div>

                {/* Eye-Comfort Preset Swatches */}
                <div className="grid grid-cols-5 gap-2 mb-3.5">
                  {READER_BACKDROP_PRESETS.map((preset) => {
                    const selected = backdropColor.toLowerCase() === preset.color.toLowerCase();
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectBackdropColor(preset.color)}
                        title={preset.label}
                        aria-label={`${preset.label} (${preset.color})`}
                        className="group flex flex-col items-center gap-1 cursor-pointer"
                      >
                        <span
                          className={`w-9 h-9 rounded-full border-2 transition-transform group-hover:scale-105 ${
                            selected ? 'border-amber-300 scale-105' : 'border-white/25'
                          }`}
                          style={{ backgroundColor: preset.color }}
                        />
                        <span className="text-[9px] text-[#f5f2eb]/65 leading-none text-center truncate w-full">
                          {preset.label.split(' ')[1] || preset.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Custom Color Picker */}
                <div className="flex items-center justify-between gap-2 pt-3 border-t border-white/10">
                  <label
                    htmlFor="reader-custom-bg-picker"
                    className="text-[11px] text-[#f5f2eb]/75 whitespace-nowrap"
                  >
                    Custom Color
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="reader-custom-bg-picker"
                      type="color"
                      value={
                        isValidHexColor(backdropColor) ? backdropColor : DEFAULT_READER_BG_COLOR
                      }
                      onChange={(e) => handleSelectBackdropColor(e.target.value)}
                      className="w-7 h-7 bg-transparent border border-white/20 cursor-pointer p-0"
                    />
                    <input
                      type="text"
                      aria-label="Custom background hex code"
                      value={customHexInput}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomHexInput(val);
                        if (isValidHexColor(val)) {
                          handleSelectBackdropColor(val);
                        }
                      }}
                      className="w-20 h-7 px-2 bg-white/10 border border-white/15 font-mono text-[11px] uppercase text-[#f5f2eb] focus:outline-none focus:border-white/40"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Desktop-only Download & Admin View controls (kept in More Tools on mobile; keeps top header spotless) */}
          {canDownloadFree && (
            <a
              href={brochure.fileUrl}
              download={brochure.fileName || `${brochure.title}.pdf`}
              target="_blank"
              rel="noopener noreferrer"
              title="Download PDF"
              aria-label="Download PDF"
              className="hidden sm:inline-flex items-center justify-center w-8 h-8 text-[#f5f2eb]/85 hover:bg-white/10 transition-colors rounded-sm"
            >
              <Download className="w-3.5 h-3.5" />
            </a>
          )}

          {allowAdminBypass && (
            <button
              type="button"
              onClick={() => setAdminFullView((v) => !v)}
              title="Switch between full Admin view and restricted Visitor view"
              aria-label={adminFullView ? 'Switch to Visitor View' : 'Switch to Admin View'}
              className={`hidden sm:inline-flex items-center justify-center w-8 h-8 cursor-pointer transition-colors rounded-sm ${
                adminFullView
                  ? 'bg-emerald-700/70 text-emerald-50'
                  : 'text-[#f5f2eb]/85 hover:bg-white/10'
              }`}
            >
              {adminFullView ? <ShieldCheck className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
          )}

          {/* 5. Mobile Portrait (<640px) More Tools (⋯) Menu Popover */}
          <div ref={mobileMoreBtnRef} className="relative sm:hidden shrink-0">
            <button
              type="button"
              onClick={() => {
                setShareOpen(false);
                setPaletteOpen(false);
                setMobileMoreOpen((v) => !v);
              }}
              aria-label="More reader tools"
              aria-expanded={mobileMoreOpen}
              title="More Tools"
              className={`relative w-9 h-9 flex items-center justify-center rounded-sm cursor-pointer transition-colors ${
                mobileMoreOpen
                  ? 'bg-white/20 text-white'
                  : 'text-[#f5f2eb]/85 hover:bg-white/10'
              }`}
            >
              <MoreHorizontal className="w-[18px] h-[18px]" />
              {(autoHideBottomBar ||
                audioBookOpen ||
                audioBookSpeaking ||
                loupeActive ||
                snipToolOpen ||
                accessibleMode ||
                paletteOpen ||
                Math.round(zoom * 100) !== 100) && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-amber-400"
                />
              )}
            </button>

            {mobileMoreOpen && (
              <div
                role="dialog"
                aria-label="More reader tools"
                className="fixed bottom-[60px] right-2 w-[min(17.5rem,calc(100vw-16px))] rounded-xl bg-[#1a1d24]/98 backdrop-blur-xl border border-white/15 shadow-2xl p-2 text-[#f5f2eb] z-50 flex flex-col gap-1"
              >
                <p className="px-2 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-white/45">
                  More Tools
                </p>

                {/* Auto-hide Bars Toggle Switch */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoHideBottomBar}
                  onClick={handleToggleAutoHideBottomBar}
                  className="w-full h-9 px-2.5 rounded-lg flex items-center justify-between text-xs text-[#f5f2eb]/90 hover:bg-white/10 cursor-pointer transition-colors"
                >
                  <span className="inline-flex items-center gap-2.5">
                    {autoHideBottomBar ? (
                      <EyeOff className="w-4 h-4 shrink-0 text-amber-300" />
                    ) : (
                      <Eye className="w-4 h-4 shrink-0" />
                    )}
                    Auto-hide Bars
                  </span>
                  <span
                    aria-hidden="true"
                    className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors duration-200 ${
                      autoHideBottomBar ? 'bg-amber-400' : 'bg-white/25'
                    }`}
                  >
                    <span
                      className={`inline-block h-3 w-3 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                        autoHideBottomBar ? 'translate-x-3.5' : 'translate-x-0.5'
                      }`}
                    />
                  </span>
                </button>

                {/* Listen / Studio AI Audio Book */}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMoreOpen(false);
                    setAudioBookOpen((v) => {
                      const next = !v;
                      if (next) {
                        setShareOpen(false);
                        setPaletteOpen(false);
                      }
                      return next;
                    });
                  }}
                  className={`w-full h-9 px-2.5 rounded-lg flex items-center justify-between text-xs cursor-pointer transition-colors ${
                    audioBookOpen || audioBookSpeaking
                      ? 'bg-amber-500/20 text-amber-200 font-semibold'
                      : 'text-[#f5f2eb]/90 hover:bg-white/10'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Headphones className="w-4 h-4 shrink-0" />
                    Listen (AI Audio Book)
                  </span>
                  {audioBookSpeaking && (
                    <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
                  )}
                </button>

                {/* 3x Glass Loupe Lens */}
                <button
                  type="button"
                  disabled={accessibleMode || freeVisiblePageNumbers.length === 0}
                  onClick={() => {
                    setMobileMoreOpen(false);
                    setLoupeActive((v) => {
                      const next = !v;
                      if (next) {
                        setSnipToolOpen(false);
                        setSearchOpen(false);
                        setShareOpen(false);
                        setPaletteOpen(false);
                        setAudioBookOpen(false);
                      }
                      return next;
                    });
                  }}
                  className={`w-full h-9 px-2.5 rounded-lg flex items-center justify-between text-xs transition-colors ${
                    accessibleMode || freeVisiblePageNumbers.length === 0
                      ? 'opacity-35 cursor-not-allowed text-white/60'
                      : loupeActive
                        ? 'bg-sky-500/20 text-sky-200 font-semibold cursor-pointer'
                        : 'text-[#f5f2eb]/90 hover:bg-white/10 cursor-pointer'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <ScanSearch className="w-4 h-4 shrink-0" />
                    3× Glass Loupe Lens
                  </span>
                  {loupeActive && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>

                {/* Branded QR Snip & Share */}
                {!spreadHasProtectedPage && !accessibleMode && freeVisiblePageNumbers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMoreOpen(false);
                      setLoupeActive(false);
                      setSearchOpen(false);
                      setShareOpen(false);
                      setPaletteOpen(false);
                      setSnipToolOpen(true);
                    }}
                    className={`w-full h-9 px-2.5 rounded-lg flex items-center justify-between text-xs cursor-pointer transition-colors ${
                      snipToolOpen
                        ? 'bg-amber-500/20 text-amber-200 font-semibold'
                        : 'text-[#f5f2eb]/90 hover:bg-white/10'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Scissors className="w-4 h-4 shrink-0" />
                      Branded QR Snip &amp; Share
                    </span>
                    {snipToolOpen && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                )}

                {brochure.allowAccessibleView && (
                  <button
                    type="button"
                    disabled={spreadHasProtectedPage}
                    onClick={() => {
                      setMobileMoreOpen(false);
                      setAccessibleMode((v) => !v);
                    }}
                    className={`w-full h-9 px-2.5 rounded-lg flex items-center justify-between text-xs transition-colors ${
                      spreadHasProtectedPage
                        ? 'opacity-35 cursor-not-allowed text-white/60'
                        : accessibleMode
                          ? 'bg-[#f5f2eb] text-[#24262e] font-semibold cursor-pointer'
                          : 'text-[#f5f2eb]/90 hover:bg-white/10 cursor-pointer'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <FileText className="w-4 h-4 shrink-0" />
                      Accessible Text View
                    </span>
                    {accessibleMode && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setMobileMoreOpen(false);
                    setShareOpen(false);
                    setPaletteOpen(true);
                  }}
                  className="w-full h-9 px-2.5 rounded-lg flex items-center justify-between text-xs text-[#f5f2eb]/90 hover:bg-white/10 cursor-pointer transition-colors"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Palette className="w-4 h-4 shrink-0" />
                    Reading Backdrop
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-white/40"
                      style={{ backgroundColor: backdropColor }}
                    />
                    {backdropLocked && <Lock className="w-3 h-3 text-amber-300" />}
                  </span>
                </button>

                {canDownloadFree && (
                  <a
                    href={brochure.fileUrl}
                    download={brochure.fileName || `${brochure.title}.pdf`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setMobileMoreOpen(false)}
                    className="w-full h-9 px-2.5 rounded-lg flex items-center justify-between text-xs text-[#f5f2eb]/90 hover:bg-white/10 cursor-pointer transition-colors"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Download className="w-4 h-4 shrink-0" />
                      Download PDF
                    </span>
                  </a>
                )}

                {allowAdminBypass && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMoreOpen(false);
                      setAdminFullView((v) => !v);
                    }}
                    className={`w-full h-9 px-2.5 rounded-lg flex items-center justify-between text-xs cursor-pointer transition-colors ${
                      adminFullView
                        ? 'bg-emerald-700/50 text-emerald-100 font-semibold'
                        : 'text-[#f5f2eb]/90 hover:bg-white/10'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      {adminFullView ? (
                        <ShieldCheck className="w-4 h-4 shrink-0" />
                      ) : (
                        <Eye className="w-4 h-4 shrink-0" />
                      )}
                      {adminFullView ? 'Admin View (Full)' : 'Visitor View (Preview)'}
                    </span>
                  </button>
                )}

                {/* Compact Zoom Controls for single-thumb convenience */}
                <div className="mt-1 pt-2 px-2 pb-1 border-t border-white/10 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-white/60">Zoom</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setZoom((z) => {
                          const next = Math.max(MIN_ZOOM, Number((z - 0.15).toFixed(2)));
                          if (next <= 1) setPan({ x: 0, y: 0 });
                          else setPan((p) => clampPan(p.x, p.y, next));
                          return next;
                        })
                      }
                      aria-label="Zoom out"
                      className="w-8 h-7 rounded-md bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={resetZoomAndPan}
                      className="w-12 h-7 rounded-md font-mono text-[11px] tabular-nums text-[#f5f2eb]/90 bg-white/5 hover:bg-white/15 cursor-pointer"
                      title="Reset zoom"
                    >
                      {Math.round(zoom * 100)}%
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setZoom((z) => {
                          const next = Math.min(MAX_ZOOM, Number((z + 0.15).toFixed(2)));
                          setPan((p) => clampPan(p.x, p.y, next));
                          return next;
                        })
                      }
                      aria-label="Zoom in"
                      className="w-8 h-7 rounded-md bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 6. Single Fullscreen Toggle Button (far right) */}
          <button
            type="button"
            onClick={() => {
              setMobileMoreOpen(false);
              void toggleFullscreen();
            }}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center rounded-sm hover:bg-white/10 cursor-pointer transition-colors shrink-0"
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          >
            {isFullscreen ? (
              <Minimize2 className="w-[18px] h-[18px] sm:w-4 sm:h-4" />
            ) : (
              <Maximize2 className="w-[18px] h-[18px] sm:w-4 sm:h-4" />
            )}
          </button>
          </div>
        </div>
      </footer>

      {/* Floating Glass AI Audio Book Narrator (Hindi AI & English) */}
      <AudioBookMiniPlayer
        open={audioBookOpen}
        onClose={handleCloseAudioBook}
        bookId={brochure.id}
        bookTitle={brochure.title}
        pdfDoc={pdfDoc}
        visiblePageNumbers={visiblePageNumbers}
        freeVisiblePageNumbers={freeVisiblePageNumbers}
        canGoNext={canGoNext}
        onAutoFlipNext={goNext}
        isVideoPlaying={isVideoPlaying}
        onSpeakingChange={setAudioBookSpeaking}
      />

      {/* Compact Top Hint Badge while 3x Magic Loupe Lens is Active */}
      {loupeActive && (
        <div
          role="status"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[166] flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#181a21]/90 backdrop-blur-lg border border-sky-400/35 text-sky-100 text-[11px] font-medium shadow-xl pointer-events-auto"
        >
          <ScanSearch className="w-3.5 h-3.5 text-sky-300 shrink-0" />
          <span>Magic Loupe 3.0× · Move cursor or drag finger</span>
          <button
            type="button"
            onClick={() => setLoupeActive(false)}
            className="ml-1 w-5 h-5 rounded-full hover:bg-white/15 flex items-center justify-center text-white/75 hover:text-white cursor-pointer"
            aria-label="Exit Magic Loupe"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* 3x Vector-Sharp Circular Magic Loupe Lens */}
      <MagicLoupeLens
        active={loupeActive}
        pdfDoc={pdfDoc}
        freeVisiblePageNumbers={freeVisiblePageNumbers}
        getPageAccess={getPageAccess}
      />

      {/* Snip & Share Scissors Crop Overlay + Branded Poster Share Modal */}
      <SnipAndShareOverlay
        active={snipToolOpen}
        onClose={handleCloseSnipTool}
        pdfDoc={pdfDoc}
        bookId={brochure.id}
        bookTitle={brochure.title}
        brandName={shareCardBrandName}
        logoUrl={shareCardLogo.src}
        logoShape={shareCardLogo.shape}
        getPageAccess={getPageAccess}
        stageRef={stageRef}
      />
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(readerNode, document.body) : readerNode;
}
