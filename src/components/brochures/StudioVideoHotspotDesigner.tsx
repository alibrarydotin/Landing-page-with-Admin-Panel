import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Film,
  MousePointer2,
  Play,
  Plus,
  Trash2,
  Video,
} from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist/types/src/display/api';
import {
  type BrochureVideoButtonShape,
  type BrochureVideoButtonSize,
  type BrochureVideoHotspot,
  type BrochureVideoHotspotMode,
  normalizeVideoButtonShape,
  normalizeVideoButtonSize,
  normalizeVideoHotspotMode,
} from '../../types/brochure';
import { pdfjsLib } from '../../utils/pdfCanvasRenderer';
import { parseYouTubeVideo } from '../../utils/youtube';
import { CustomPlayButtonVisual } from './CleanYouTubeHotspot';

const BUTTON_SHAPE_OPTIONS: Array<{
  id: BrochureVideoButtonShape;
  label: string;
}> = [
  { id: 'circle_solid', label: 'Solid Circle' },
  { id: 'outline_ring', label: 'Outline Ring' },
  { id: 'rounded_pill', label: 'Pill Badge' },
  { id: 'rounded_square', label: 'Soft Squircle' },
  { id: 'glass_circle', label: 'Glass Circle' },
];

const BUTTON_SIZE_OPTIONS: Array<{
  id: BrochureVideoButtonSize;
  label: string;
}> = [
  { id: 'sm', label: 'Small' },
  { id: 'md', label: 'Medium' },
  { id: 'lg', label: 'Large' },
];

const MIN_BOX_WIDTH_PCT = 10;
const MIN_BOX_HEIGHT_PCT = 7;

function getBoxSizeBadge(width: number, height: number): { label: string; isOptimal: boolean } {
  const w = Math.round(width);
  const h = Math.round(height);
  if (width <= MIN_BOX_WIDTH_PCT + 0.25 || height <= MIN_BOX_HEIGHT_PCT + 0.25) {
    return { label: `${w}% × ${h}% • Min Safe`, isOptimal: false };
  }
  if (width >= 18 && height >= 11) {
    return { label: `${w}% × ${h}% • Optimal`, isOptimal: true };
  }
  return { label: `${w}% × ${h}% • Auto-Scaled`, isOptimal: true };
}

interface StudioVideoHotspotDesignerProps {
  pdfUrl?: string;
  pdfFile?: File | null;
  totalPages: number;
  hotspots: BrochureVideoHotspot[];
  onChange: (next: BrochureVideoHotspot[]) => void;
  onTotalPagesDetected?: (pages: number) => void;
  onOpenFlipPreview?: (pageNumber: number) => void;
}

const ACCENT_SWATCHES = [
  '#d97706',
  '#dc2626',
  '#1c1917',
  '#0284c7',
  '#059669',
  '#7c3aed',
];

type DragMode =
  | { kind: 'draw'; startX: number; startY: number; currX: number; currY: number }
  | {
      kind: 'move';
      id: string;
      startX: number;
      startY: number;
      origX: number;
      origY: number;
      width: number;
      height: number;
    }
  | {
      kind: 'resize';
      id: string;
      startX: number;
      startY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
    };

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function createHotspotId(): string {
  return `vh-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function StudioVideoHotspotDesigner({
  pdfUrl,
  pdfFile,
  totalPages,
  hotspots,
  onChange,
  onTotalPagesDetected,
  onOpenFlipPreview,
}: StudioVideoHotspotDesignerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const urlInputRef = useRef<HTMLInputElement | null>(null);

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [docLoading, setDocLoading] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);
  const [detectedPages, setDetectedPages] = useState(Math.max(1, totalPages || 1));

  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [pageAspect, setPageAspect] = useState(0.707);
  const [renderingPage, setRenderingPage] = useState(false);

  const [drawEnabled, setDrawEnabled] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dragState, setDragState] = useState<DragMode | null>(null);

  // Sync page count when parent totalPages changes (before doc loads)
  useEffect(() => {
    if (!pdfDoc && totalPages > 0) {
      setDetectedPages(Math.max(1, totalPages));
    }
  }, [pdfDoc, totalPages]);

  const effectiveTotalPages = Math.max(1, detectedPages, totalPages || 1);

  // Clamp currentPage when total pages shrinks
  useEffect(() => {
    if (currentPage > effectiveTotalPages) {
      setCurrentPage(effectiveTotalPages);
      setPageInput(String(effectiveTotalPages));
    }
  }, [currentPage, effectiveTotalPages]);

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  // Load PDF document from local File (preferred when newly dropped) or remote HTTPS URL
  useEffect(() => {
    if (!pdfFile && !pdfUrl?.trim()) {
      setPdfDoc(null);
      setDocError(null);
      setDocLoading(false);
      return;
    }

    let cancelled = false;
    let loadingTask: ReturnType<typeof pdfjsLib.getDocument> | null = null;
    let objectUrl: string | null = null;

    setDocLoading(true);
    setDocError(null);

    const sourcePromise = async () => {
      if (pdfFile) {
        objectUrl = URL.createObjectURL(pdfFile);
        loadingTask = pdfjsLib.getDocument({ url: objectUrl });
      } else {
        loadingTask = pdfjsLib.getDocument({
          url: pdfUrl!.trim(),
          disableAutoFetch: true,
          disableStream: false,
        });
      }
      const doc = await loadingTask.promise;
      if (cancelled) {
        return;
      }
      setPdfDoc(doc);
      setDetectedPages(doc.numPages);
      onTotalPagesDetected?.(doc.numPages);
      setCurrentPage((prev) => clamp(prev, 1, doc.numPages));
    };

    sourcePromise()
      .catch((err) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        setDocError(
          msg.toLowerCase().includes('cors') || msg.toLowerCase().includes('fetch')
            ? 'Could not stream PDF preview for hotspot design (check CORS or upload a local file).'
            : 'Unable to load PDF preview in Studio Designer.'
        );
        setPdfDoc(null);
      })
      .finally(() => {
        if (!cancelled) setDocLoading(false);
      });

    return () => {
      cancelled = true;
      try {
        loadingTask?.destroy();
      } catch {
        // ignore
      }
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
    // Intentionally only re-load when pdfFile or pdfUrl changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdfFile, pdfUrl]);

  // Render active page to high-DPI canvas
  useEffect(() => {
    if (!pdfDoc) return;
    let cancelled = false;
    let renderTask: ReturnType<Awaited<ReturnType<PDFDocumentProxy['getPage']>>['render']> | null =
      null;

    setRenderingPage(true);
    pdfDoc
      .getPage(clamp(currentPage, 1, pdfDoc.numPages))
      .then((page) => {
        if (cancelled) return;
        const baseViewport = page.getViewport({ scale: 1 });
        const ratio =
          baseViewport.height > 0 ? baseViewport.width / baseViewport.height : 0.707;
        setPageAspect(ratio);

        const targetCssWidth = Math.min(760, Math.max(420, overlayRef.current?.clientWidth || 620));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const scale = (targetCssWidth * dpr) / Math.max(1, baseViewport.width);
        const viewport = page.getViewport({ scale });

        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        renderTask = page.render({ canvasContext: ctx, canvas, viewport });
        return renderTask.promise;
      })
      .catch((err) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        if (!msg.toLowerCase().includes('cancel')) {
          setDocError('Failed to render selected PDF page.');
        }
      })
      .finally(() => {
        if (!cancelled) setRenderingPage(false);
      });

    return () => {
      cancelled = true;
      try {
        renderTask?.cancel();
      } catch {
        // ignore
      }
    };
  }, [pdfDoc, currentPage]);

  const pageHotspots = useMemo(
    () => hotspots.filter((h) => h.page === currentPage),
    [hotspots, currentPage]
  );

  const selectedHotspot = useMemo(
    () => hotspots.find((h) => h.id === selectedId) || null,
    [hotspots, selectedId]
  );

  const sortedAllHotspots = useMemo(
    () => [...hotspots].sort((a, b) => a.page - b.page),
    [hotspots]
  );

  const invalidCount = useMemo(
    () => hotspots.filter((h) => !parseYouTubeVideo(h.youtubeUrl || h.youtubeId)).length,
    [hotspots]
  );

  const updateHotspot = useCallback(
    (id: string, patch: Partial<BrochureVideoHotspot>) => {
      onChange(
        hotspots.map((h) => (h.id === id ? { ...h, ...patch } : h))
      );
    },
    [hotspots, onChange]
  );

  const deleteHotspot = useCallback(
    (id: string) => {
      onChange(hotspots.filter((h) => h.id !== id));
      if (selectedId === id) setSelectedId(null);
    },
    [hotspots, onChange, selectedId]
  );

  const addQuickHotspot = useCallback(() => {
    const newId = createHotspotId();
    const offset = (pageHotspots.length % 4) * 4;
    const next: BrochureVideoHotspot = {
      id: newId,
      page: currentPage,
      x: clamp(22 + offset, 5, 55),
      y: clamp(28 + offset, 5, 65),
      width: 34,
      height: 22,
      youtubeUrl: '',
      youtubeId: '',
      label: 'Watch Video',
      mode: 'custom_button',
      accentColor: '#d97706',
      buttonShape: 'circle_solid',
      buttonSize: 'md',
    };
    onChange([...hotspots, next]);
    setSelectedId(newId);
    window.setTimeout(() => urlInputRef.current?.focus(), 60);
  }, [currentPage, hotspots, onChange, pageHotspots.length]);

  const toPctCoords = (clientX: number, clientY: number): { x: number; y: number } => {
    const el = overlayRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    const x = clamp(((clientX - rect.left) / Math.max(1, rect.width)) * 100, 0, 100);
    const y = clamp(((clientY - rect.top) / Math.max(1, rect.height)) * 100, 0, 100);
    return { x: round2(x), y: round2(y) };
  };

  const handleOverlayPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pdfDoc || e.button !== 0) return;
    if (!drawEnabled) {
      setSelectedId(null);
      return;
    }
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toPctCoords(e.clientX, e.clientY);
    setSelectedId(null);
    setDragState({
      kind: 'draw',
      startX: pt.x,
      startY: pt.y,
      currX: pt.x,
      currY: pt.y,
    });
  };

  const handleHotspotPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    hotspot: BrochureVideoHotspot
  ) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    e.preventDefault();
    overlayRef.current?.setPointerCapture(e.pointerId);
    setSelectedId(hotspot.id);
    const pt = toPctCoords(e.clientX, e.clientY);
    setDragState({
      kind: 'move',
      id: hotspot.id,
      startX: pt.x,
      startY: pt.y,
      origX: hotspot.x,
      origY: hotspot.y,
      width: hotspot.width,
      height: hotspot.height,
    });
  };

  const handleResizePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    hotspot: BrochureVideoHotspot
  ) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    e.preventDefault();
    overlayRef.current?.setPointerCapture(e.pointerId);
    setSelectedId(hotspot.id);
    const pt = toPctCoords(e.clientX, e.clientY);
    setDragState({
      kind: 'resize',
      id: hotspot.id,
      startX: pt.x,
      startY: pt.y,
      origX: hotspot.x,
      origY: hotspot.y,
      origW: hotspot.width,
      origH: hotspot.height,
    });
  };

  const handleOverlayPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState) return;
    const pt = toPctCoords(e.clientX, e.clientY);

    if (dragState.kind === 'draw') {
      setDragState({ ...dragState, currX: pt.x, currY: pt.y });
      return;
    }

    if (dragState.kind === 'move') {
      const dx = pt.x - dragState.startX;
      const dy = pt.y - dragState.startY;
      const nx = round2(clamp(dragState.origX + dx, 0, 100 - dragState.width));
      const ny = round2(clamp(dragState.origY + dy, 0, 100 - dragState.height));
      updateHotspot(dragState.id, { x: nx, y: ny });
      return;
    }

    if (dragState.kind === 'resize') {
      const dw = pt.x - dragState.startX;
      const dh = pt.y - dragState.startY;
      const nw = round2(clamp(dragState.origW + dw, MIN_BOX_WIDTH_PCT, 100 - dragState.origX));
      const nh = round2(clamp(dragState.origH + dh, MIN_BOX_HEIGHT_PCT, 100 - dragState.origY));
      updateHotspot(dragState.id, { width: nw, height: nh });
    }
  };

  const handleOverlayPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (dragState.kind === 'draw') {
      const rawLeft = Math.min(dragState.startX, dragState.currX);
      const rawTop = Math.min(dragState.startY, dragState.currY);
      const rawWidth = Math.abs(dragState.currX - dragState.startX);
      const rawHeight = Math.abs(dragState.currY - dragState.startY);

      if (rawWidth >= 4 && rawHeight >= 4) {
        const safeW = round2(clamp(Math.max(rawWidth, MIN_BOX_WIDTH_PCT), MIN_BOX_WIDTH_PCT, 100));
        const safeH = round2(clamp(Math.max(rawHeight, MIN_BOX_HEIGHT_PCT), MIN_BOX_HEIGHT_PCT, 100));
        const safeLeft = round2(clamp(rawLeft, 0, 100 - safeW));
        const safeTop = round2(clamp(rawTop, 0, 100 - safeH));
        const newId = createHotspotId();
        const created: BrochureVideoHotspot = {
          id: newId,
          page: currentPage,
          x: safeLeft,
          y: safeTop,
          width: safeW,
          height: safeH,
          youtubeUrl: '',
          youtubeId: '',
          label: 'Watch Video',
          mode: 'custom_button',
          accentColor: '#d97706',
          buttonShape: 'circle_solid',
          buttonSize: 'md',
        };
        onChange([...hotspots, created]);
        setSelectedId(newId);
        window.setTimeout(() => urlInputRef.current?.focus(), 60);
      }
    }

    setDragState(null);
  };

  const commitPageInput = () => {
    const num = Math.floor(Number(pageInput));
    if (Number.isFinite(num) && num >= 1) {
      setCurrentPage(clamp(num, 1, effectiveTotalPages));
    } else {
      setPageInput(String(currentPage));
    }
  };

  const previewDrawRect =
    dragState?.kind === 'draw'
      ? {
          left: Math.min(dragState.startX, dragState.currX),
          top: Math.min(dragState.startY, dragState.currY),
          width: Math.abs(dragState.currX - dragState.startX),
          height: Math.abs(dragState.currY - dragState.startY),
        }
      : null;

  const selectedParsedYt = selectedHotspot
    ? parseYouTubeVideo(selectedHotspot.youtubeUrl || selectedHotspot.youtubeId)
    : null;

  return (
    <div className="bg-white border border-[#d6cfc2] flex flex-col overflow-hidden">
      {/* Designer Header Toolbar */}
      <div className="px-3 sm:px-4 py-2.5 sm:py-3 border-b border-[#e5ded3] bg-[#faf8f4] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 flex items-center justify-center bg-[#1c1917] text-[#fbf9f5] shrink-0">
            <Video className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="font-mono text-[11px] uppercase tracking-[0.15em] text-[#1c1917] font-medium truncate">
              Interactive Video Hotspot Designer
            </h3>
            <p className="text-[11px] text-[#78716c] truncate">
              Overlay YouTube videos with 0 KB added to your PDF
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2 flex-wrap w-full sm:w-auto">
          {onOpenFlipPreview && (pdfFile || pdfUrl?.trim()) && (
            <button
              type="button"
              onClick={() => onOpenFlipPreview(currentPage)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1c1917] text-[#fbf9f5] text-[11px] font-medium hover:bg-[#322d29] transition-colors cursor-pointer whitespace-nowrap shadow-xs"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>3D Flip Preview</span>
            </button>
          )}

          <span className="font-mono text-[10px] uppercase tracking-[0.12em] px-2 py-1 border border-[#d6cfc2] bg-white text-[#57534e] tabular-nums whitespace-nowrap">
            {hotspots.length} {hotspots.length === 1 ? 'Hotspot' : 'Hotspots'}
          </span>

          {/* Page Stepper */}
          <div className="inline-flex items-center border border-[#d6cfc2] bg-white">
            <button
              type="button"
              disabled={!pdfDoc || currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              aria-label="Previous page"
              className="w-8 h-8 flex items-center justify-center text-[#44403c] hover:bg-[#f2eee7] disabled:opacity-35 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-1 px-2 border-x border-[#e5ded3] font-mono text-[11px] text-[#1c1917] tabular-nums">
              <span className="text-[#78716c] hidden sm:inline">Page</span>
              <input
                type="number"
                min={1}
                max={effectiveTotalPages}
                value={pageInput}
                disabled={!pdfDoc}
                onChange={(e) => setPageInput(e.target.value)}
                onBlur={commitPageInput}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitPageInput();
                  }
                }}
                className="w-9 sm:w-10 text-center bg-transparent focus:outline-none focus:bg-[#faf8f4] disabled:opacity-50"
              />
              <span className="text-[#78716c]">/ {effectiveTotalPages}</span>
            </div>
            <button
              type="button"
              disabled={!pdfDoc || currentPage >= effectiveTotalPages}
              onClick={() => setCurrentPage((p) => Math.min(effectiveTotalPages, p + 1))}
              aria-label="Next page"
              className="w-8 h-8 flex items-center justify-center text-[#44403c] hover:bg-[#f2eee7] disabled:opacity-35 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Mode Sub-bar */}
      {pdfDoc && (
        <div className="px-3 sm:px-4 py-2 border-b border-[#e5ded3] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDrawEnabled(true)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 border text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                drawEnabled
                  ? 'bg-[#1c1917] border-[#1c1917] text-[#fbf9f5]'
                  : 'bg-white border-[#d6cfc2] text-[#44403c] hover:bg-[#f7f4ee]'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" />
              Draw Box
            </button>
            <button
              type="button"
              onClick={() => setDrawEnabled(false)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 border text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                !drawEnabled
                  ? 'bg-[#1c1917] border-[#1c1917] text-[#fbf9f5]'
                  : 'bg-white border-[#d6cfc2] text-[#44403c] hover:bg-[#f7f4ee]'
              }`}
            >
              <MousePointer2 className="w-3.5 h-3.5" />
              Select &amp; Adjust
            </button>
            <button
              type="button"
              onClick={addQuickHotspot}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#d6cfc2] bg-[#faf8f4] text-[#1c1917] text-[11px] font-medium hover:bg-[#f2eee7] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Quick Add
            </button>
          </div>
          <span className="text-[11px] text-[#78716c]">
            {drawEnabled
              ? 'Drag anywhere on the page to place a YouTube box'
              : 'Tap a hotspot to move or resize via its corner handle'}
          </span>
        </div>
      )}

      {/* Live PDF Canvas Stage */}
      <div className="p-3 sm:p-5 lg:p-6 bg-[#ece6dc] flex flex-col items-center justify-center min-h-[260px] sm:min-h-[400px] relative">
        {!pdfFile && !pdfUrl?.trim() ? (
          <div className="max-w-sm text-center py-14 px-6 border border-dashed border-[#c7beaf] bg-[#faf8f4]/80">
            <Film className="w-8 h-8 text-[#78716c] mx-auto mb-3" />
            <p className="font-display text-lg text-[#1c1917] mb-1">
              Live Page Studio Awaits Your PDF
            </p>
            <p className="text-xs text-[#57534e] leading-relaxed">
              Drop or upload a PDF brochure in the left column to inspect every page and draw
              interactive YouTube video hotspots directly over your layout.
            </p>
          </div>
        ) : docLoading ? (
          <div className="py-16 flex flex-col items-center gap-3 text-center">
            <div className="w-7 h-7 border-2 border-[#1c1917]/20 border-t-[#1c1917] rounded-full animate-spin" />
            <p className="text-xs font-medium text-[#44403c]">
              Loading crisp page preview…
            </p>
          </div>
        ) : docError ? (
          <div className="max-w-md p-4 bg-[#fff1f2] border border-[#fecdd3] text-[#881337] text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{docError}</span>
          </div>
        ) : (
          /* Outer frame holds ring/shadow so inner overlayRef matches the exact 0px-padding, 0px-border PDF page box 1:1 with the Flipbook Reader */
          <div className="w-full max-w-[620px] shadow-[0_22px_50px_-18px_rgba(28,25,23,0.45)] ring-1 ring-[#d6cfc2] bg-white p-0 m-0">
            <div
              ref={overlayRef}
              onPointerDown={handleOverlayPointerDown}
              onPointerMove={handleOverlayPointerMove}
              onPointerUp={handleOverlayPointerUp}
              onPointerCancel={handleOverlayPointerUp}
              style={{
                aspectRatio: `${pageAspect}`,
                touchAction: 'none',
              }}
              className={`relative w-full p-0 m-0 border-0 bg-white select-none overflow-hidden ${
                drawEnabled ? 'cursor-crosshair' : 'cursor-default'
              }`}
            >
              <canvas
                ref={canvasRef}
                className="w-full h-full block pointer-events-none"
              />

              {renderingPage && (
                <div className="absolute top-2.5 right-2.5 px-2 py-1 bg-[#1c1917]/80 text-[#fbf9f5] font-mono text-[10px] tracking-[0.08em] uppercase pointer-events-none">
                  Rendering…
                </div>
              )}

              {/* Existing Hotspots on Current Page */}
              {pageHotspots.map((hotspot) => {
                const isSelected = hotspot.id === selectedId;
                const isActiveDragging =
                  dragState && (dragState.kind === 'move' || dragState.kind === 'resize') && dragState.id === hotspot.id;
                const normalizedMode = normalizeVideoHotspotMode(hotspot.mode);
                const parsed = parseYouTubeVideo(hotspot.youtubeUrl || hotspot.youtubeId);
                const accent = hotspot.accentColor || '#d97706';
                const sizeBadge = getBoxSizeBadge(hotspot.width, hotspot.height);

                return (
                  <div
                    key={hotspot.id}
                    onPointerDown={(e) => handleHotspotPointerDown(e, hotspot)}
                    style={{
                      left: `${hotspot.x}%`,
                      top: `${hotspot.y}%`,
                      width: `${hotspot.width}%`,
                      height: `${hotspot.height}%`,
                      boxShadow: isSelected
                        ? `inset 0 0 0 2px #1c1917, 0 0 0 1.5px rgba(255,255,255,0.9)`
                        : `inset 0 0 0 1.5px ${accent}`,
                    }}
                    className={`absolute group cursor-move transition-shadow ${
                      isSelected ? 'z-20' : 'z-10'
                    }`}
                  >
                    {normalizedMode === 'autoplay_on_open' ? (
                      <div className="relative w-full h-full overflow-hidden bg-[#141312] flex items-center justify-center">
                        {parsed && (
                          <img
                            src={parsed.thumbnailUrl}
                            alt={hotspot.label}
                            draggable={false}
                            className="w-full h-full object-cover opacity-80 pointer-events-none"
                          />
                        )}
                        <div className="absolute inset-0 bg-black/28 flex flex-col items-center justify-center gap-1 p-1 pointer-events-none">
                          <span className="px-2 py-0.5 rounded-full bg-black/65 backdrop-blur-xs text-white font-mono text-[9px] uppercase tracking-wider border border-white/25">
                            Auto-Play · Muted
                          </span>
                        </div>
                      </div>
                    ) : normalizedMode === 'subtle_blink_overlay' ? (
                      /* Live 4.5s gentle low-opacity blink preview right over the real PDF artwork */
                      <div className="oms-subtle-hotspot-blink w-full h-full flex items-center justify-center pointer-events-none">
                        <span className="px-1.5 py-0.5 rounded-sm bg-black/55 text-white font-mono text-[9px] uppercase tracking-wider opacity-85">
                          4.5s Blink
                        </span>
                      </div>
                    ) : (
                      /* Live Custom Play Button Shape & Size Preview */
                      <div className="w-full h-full flex items-center justify-center p-1 bg-black/6 pointer-events-none">
                        <CustomPlayButtonVisual
                          shape={hotspot.buttonShape}
                          size={hotspot.buttonSize}
                          accentColor={accent}
                          label={hotspot.label}
                          interactive={false}
                        />
                      </div>
                    )}

                    {/* Missing URL warning indicator */}
                    {!parsed && (
                      <span className="absolute top-1 left-1 px-1.5 py-0.5 bg-amber-600 text-white font-mono text-[9px] uppercase tracking-wider pointer-events-none">
                        Needs URL
                      </span>
                    )}

                    {/* Live Size Quality Badge while moving/resizing or when selected */}
                    {(isSelected || isActiveDragging) && (
                      <span
                        className={`absolute -bottom-6 left-0 px-1.5 py-0.5 font-mono text-[9px] whitespace-nowrap pointer-events-none shadow-sm z-30 ${
                          sizeBadge.isOptimal
                            ? 'bg-emerald-900 text-emerald-50'
                            : 'bg-amber-800 text-amber-50'
                        }`}
                      >
                        {sizeBadge.label}
                      </span>
                    )}

                    {/* Selected Quick Delete */}
                    {isSelected && (
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteHotspot(hotspot.id);
                        }}
                        title="Delete hotspot"
                        className="absolute -top-2.5 -right-2.5 w-6 h-6 rounded-full bg-[#9f1239] text-white flex items-center justify-center shadow-md hover:bg-[#881337] cursor-pointer z-30"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}

                    {/* Resize Corner Handle */}
                    <button
                      type="button"
                      aria-label="Resize video box"
                      onPointerDown={(e) => handleResizePointerDown(e, hotspot)}
                      style={{ backgroundColor: isSelected ? '#1c1917' : accent }}
                      className="absolute -bottom-2 -right-2 sm:-bottom-1.5 sm:-right-1.5 w-5 h-5 sm:w-4 sm:h-4 rounded-sm border-2 border-white shadow cursor-nwse-resize z-30"
                    />
                  </div>
                );
              })}

              {/* Live Rubberband Draw Rectangle with Safe Min Size Badge */}
              {previewDrawRect && (() => {
                const effW = Math.max(previewDrawRect.width, MIN_BOX_WIDTH_PCT);
                const effH = Math.max(previewDrawRect.height, MIN_BOX_HEIGHT_PCT);
                const drawBadge = getBoxSizeBadge(previewDrawRect.width, previewDrawRect.height);
                return (
                  <div
                    style={{
                      left: `${previewDrawRect.left}%`,
                      top: `${previewDrawRect.top}%`,
                      width: `${previewDrawRect.width}%`,
                      height: `${previewDrawRect.height}%`,
                    }}
                    className="absolute border-2 border-dashed border-amber-600 bg-amber-500/20 pointer-events-none z-30 flex items-center justify-center"
                  >
                    <span className="px-1.5 py-0.5 bg-[#1c1917]/90 text-[#fbf9f5] font-mono text-[10px] tabular-nums whitespace-nowrap shadow">
                      {previewDrawRect.width < MIN_BOX_WIDTH_PCT || previewDrawRect.height < MIN_BOX_HEIGHT_PCT
                        ? `${Math.round(effW)}% × ${Math.round(effH)}% • Min Safe`
                        : drawBadge.label}
                    </span>
                  </div>
                );
              })()}
            </div>
          </div>
        )}
      </div>

      {/* Invalid URL Notice */}
      {invalidCount > 0 && (
        <div className="px-4 py-2.5 bg-amber-50 border-t border-amber-200 text-amber-950 text-[11px] flex items-center gap-2">
          <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
          <span>
            {invalidCount} {invalidCount === 1 ? 'hotspot needs' : 'hotspots need'} a valid
            YouTube URL before saving (incomplete boxes are skipped automatically).
          </span>
        </div>
      )}

      {/* Selected Hotspot Configuration Inspector */}
      {selectedHotspot ? (
        <div className="p-3 sm:p-4 border-t border-[#e5ded3] bg-[#faf8f4] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#78716c]">
                Editing Hotspot · Page {selectedHotspot.page}
              </p>
              <p className="font-mono text-[11px] text-[#44403c] tabular-nums">
                X {selectedHotspot.x}% · Y {selectedHotspot.y}% · {selectedHotspot.width}% ×{' '}
                {selectedHotspot.height}%
              </p>
            </div>
            <button
              type="button"
              onClick={() => deleteHotspot(selectedHotspot.id)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-[#fecdd3] bg-[#fff1f2] text-[#9f1239] text-[11px] font-medium hover:bg-[#ffe4e6] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remove
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* YouTube URL Input */}
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="hotspot-youtube-url"
                  className="text-xs font-medium text-[#1c1917]"
                >
                  YouTube Video URL *
                </label>
                {selectedHotspot.youtubeUrl.trim() ? (
                  selectedParsedYt ? (
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] text-emerald-700">
                      <CheckCircle2 className="w-3 h-3" />
                      ID: {selectedParsedYt.videoId}
                    </span>
                  ) : (
                    <span className="font-mono text-[10px] text-[#9f1239]">
                      Invalid YouTube URL
                    </span>
                  )
                ) : null}
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <input
                  ref={urlInputRef}
                  id="hotspot-youtube-url"
                  type="url"
                  value={selectedHotspot.youtubeUrl}
                  onChange={(e) => {
                    const val = e.target.value;
                    const parsed = parseYouTubeVideo(val);
                    updateHotspot(selectedHotspot.id, {
                      youtubeUrl: val,
                      youtubeId: parsed?.videoId || '',
                    });
                  }}
                  placeholder="https://www.youtube.com/watch?v=... or youtu.be/..."
                  className="flex-1 min-w-0 w-full h-9 px-3 bg-white border border-[#d6cfc2] text-xs text-[#1c1917] focus:outline-none focus:border-[#1c1917]"
                />
                {selectedParsedYt && (
                  <img
                    src={selectedParsedYt.thumbnailUrl}
                    alt="YouTube thumbnail"
                    className="w-20 h-11 sm:w-16 sm:h-9 object-cover border border-[#d6cfc2] shrink-0 bg-[#1c1917]"
                  />
                )}
              </div>
            </div>

            {/* Display Mode (3 Clean Trigger Options) */}
            <div className="sm:col-span-2">
              <span className="block text-xs font-medium text-[#1c1917] mb-1.5">
                Video Trigger Mode in Reader
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 border border-[#d6cfc2] bg-white">
                {(
                  [
                    {
                      id: 'autoplay_on_open',
                      title: 'Auto-Play on Open',
                      desc: 'Starts muted inline automatically when page opens',
                    },
                    {
                      id: 'subtle_blink_overlay',
                      title: '4.5s Subtle Blink',
                      desc: 'Keeps PDF art visible with gentle low-opacity shimmer',
                    },
                    {
                      id: 'custom_button',
                      title: 'Custom Play Icon',
                      desc: 'Minimal translucent ▶ button plays inline on click',
                    },
                  ] as Array<{ id: BrochureVideoHotspotMode; title: string; desc: string }>
                ).map((opt, idx) => {
                  const active = normalizeVideoHotspotMode(selectedHotspot.mode) === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateHotspot(selectedHotspot.id, { mode: opt.id })}
                      className={`p-2.5 text-left cursor-pointer transition-colors ${
                        idx < 2 ? 'border-b sm:border-b-0 sm:border-r border-[#d6cfc2]' : ''
                      } ${
                        active
                          ? 'bg-[#1c1917] text-[#fbf9f5]'
                          : 'text-[#57534e] hover:bg-[#f7f4ee]'
                      }`}
                    >
                      <p className="text-xs font-medium">{opt.title}</p>
                      <p
                        className={`text-[10px] mt-0.5 leading-snug ${
                          active ? 'text-[#fbf9f5]/75' : 'text-[#78716c]'
                        }`}
                      >
                        {opt.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Button Shape & Size Controls (shown when custom_button mode is active) */}
            {normalizeVideoHotspotMode(selectedHotspot.mode) === 'custom_button' && (
              <div className="sm:col-span-2 space-y-3 pt-1">
                <div>
                  <span className="block text-xs font-medium text-[#1c1917] mb-1.5">
                    Button Shape
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
                    {BUTTON_SHAPE_OPTIONS.map((opt) => {
                      const active =
                        normalizeVideoButtonShape(selectedHotspot.buttonShape) === opt.id;
                      const isLightPreview =
                        opt.id === 'glass_circle' || opt.id === 'outline_ring';
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateHotspot(selectedHotspot.id, { buttonShape: opt.id })
                          }
                          className={`p-2 border flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                            active
                              ? 'border-[#1c1917] bg-[#f4efe6] ring-1 ring-[#1c1917]'
                              : 'border-[#d6cfc2] bg-white hover:bg-[#faf8f4]'
                          }`}
                        >
                          <div
                            className={`w-full h-10 rounded-sm flex items-center justify-center overflow-hidden ${
                              isLightPreview
                                ? 'bg-gradient-to-br from-[#6b5d50] via-[#4a4037] to-[#2c2520]'
                                : 'bg-[#f4efe6]'
                            }`}
                          >
                            <CustomPlayButtonVisual
                              shape={opt.id}
                              size="sm"
                              accentColor={selectedHotspot.accentColor || '#d97706'}
                              label={selectedHotspot.label}
                              interactive={false}
                              swatch
                            />
                          </div>
                          <span className="text-[10px] font-medium text-[#1c1917] whitespace-nowrap">
                            {opt.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-[#1c1917] mb-1.5">
                    Button Size
                  </span>
                  <div className="flex sm:inline-flex w-full sm:w-auto border border-[#d6cfc2] bg-white">
                    {BUTTON_SIZE_OPTIONS.map((opt, idx) => {
                      const active =
                        normalizeVideoButtonSize(selectedHotspot.buttonSize) === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateHotspot(selectedHotspot.id, { buttonSize: opt.id })
                          }
                          className={`flex-1 sm:flex-none px-4 py-1.5 text-xs font-medium cursor-pointer transition-colors text-center ${
                            idx < 2 ? 'border-r border-[#d6cfc2]' : ''
                          } ${
                            active
                              ? 'bg-[#1c1917] text-[#fbf9f5]'
                              : 'text-[#57534e] hover:bg-[#f7f4ee]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Button Label */}
            <div>
              <label
                htmlFor="hotspot-label"
                className="block text-xs font-medium text-[#1c1917] mb-1"
              >
                Label / Callout
              </label>
              <input
                id="hotspot-label"
                type="text"
                maxLength={60}
                value={selectedHotspot.label}
                onChange={(e) =>
                  updateHotspot(selectedHotspot.id, { label: e.target.value })
                }
                placeholder="Watch Video"
                className="w-full h-9 px-3 bg-white border border-[#d6cfc2] text-xs text-[#1c1917] focus:outline-none focus:border-[#1c1917]"
              />
            </div>

            {/* Accent Color */}
            <div>
              <span className="block text-xs font-medium text-[#1c1917] mb-1">
                Accent Color
              </span>
              <div className="flex flex-wrap items-center gap-2 min-h-[36px] py-0.5">
                {ACCENT_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Color ${hex}`}
                    onClick={() => updateHotspot(selectedHotspot.id, { accentColor: hex })}
                    style={{ backgroundColor: hex }}
                    className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform shrink-0 ${
                      selectedHotspot.accentColor.toLowerCase() === hex
                        ? 'border-[#1c1917] scale-110 ring-2 ring-white'
                        : 'border-white shadow-xs hover:scale-105'
                    }`}
                  />
                ))}
                <input
                  type="color"
                  aria-label="Custom accent color"
                  value={selectedHotspot.accentColor || '#d97706'}
                  onChange={(e) =>
                    updateHotspot(selectedHotspot.id, { accentColor: e.target.value })
                  }
                  className="w-7 h-7 border border-[#d6cfc2] bg-white p-0.5 cursor-pointer shrink-0"
                />
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* All Placed Hotspots Directory */}
      {sortedAllHotspots.length > 0 && (
        <div className="border-t border-[#e5ded3] bg-white px-4 py-3 space-y-2">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#78716c]">
            Placed Video Hotspots ({sortedAllHotspots.length})
          </p>
          <div className="max-h-48 overflow-y-auto divide-y divide-[#f0ebe2] border border-[#e5ded3]">
            {sortedAllHotspots.map((h) => {
              const parsed = parseYouTubeVideo(h.youtubeUrl || h.youtubeId);
              const isSelected = h.id === selectedId;
              return (
                <div
                  key={h.id}
                  onClick={() => {
                    setCurrentPage(h.page);
                    setSelectedId(h.id);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setCurrentPage(h.page);
                      setSelectedId(h.id);
                    }
                  }}
                  className={`px-3 py-2 flex items-center justify-between gap-2.5 text-xs cursor-pointer transition-colors ${
                    isSelected ? 'bg-[#f4efe6]' : 'hover:bg-[#faf8f4]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      style={{ backgroundColor: h.accentColor || '#d97706' }}
                      className="px-1.5 py-0.5 font-mono text-[10px] text-white shrink-0 tabular-nums"
                    >
                      P.{h.page}
                    </span>
                    <div className="min-w-0">
                      <p className="font-medium text-[#1c1917] truncate">
                        {h.label || 'Watch Video'}
                      </p>
                      <p className="text-[10px] text-[#78716c] truncate font-mono">
                        {parsed ? parsed.videoId : 'Missing YouTube URL'} ·{' '}
                        {(() => {
                          const m = normalizeVideoHotspotMode(h.mode);
                          if (m === 'autoplay_on_open') return 'Auto-Play';
                          if (m === 'subtle_blink_overlay') return '4.5s Blink';
                          return 'Play Icon';
                        })()}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteHotspot(h.id);
                    }}
                    title="Delete hotspot"
                    className="p-1.5 text-[#78716c] hover:text-[#9f1239] hover:bg-[#fff1f2] cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
