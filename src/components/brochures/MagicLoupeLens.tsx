import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { BrochurePageAccess } from '../../utils/brochureAccess';

interface MagicLoupeLensProps {
  active: boolean;
  pdfDoc: PDFDocumentProxy | null;
  /** Visible FREE page numbers allowed for magnification */
  freeVisiblePageNumbers: number[];
  getPageAccess: (pageNumber: number) => BrochurePageAccess;
}

const LENS_DIAMETER_PX = 170;
const LENS_ZOOM = 3.0;
const TOUCH_GAP_ABOVE_FINGER_PX = 65;
const TOUCH_OFFSET_Y_PX = -(LENS_DIAMETER_PX / 2 + TOUCH_GAP_ABOVE_FINGER_PX);
const MAX_BUFFER_SIDE_PX = 2600;
const MAX_CACHED_BUFFERS = 6;

interface HighResPageBuffer {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
}

interface LensState {
  visible: boolean;
  screenX: number;
  screenY: number;
  isTouch: boolean;
  pageNumber: number | null;
}

export function MagicLoupeLens({
  active,
  pdfDoc,
  freeVisiblePageNumbers,
  getPageAccess,
}: MagicLoupeLensProps) {
  const lensCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const bufferCacheRef = useRef<Map<number, HighResPageBuffer>>(new Map());
  const inFlightRef = useRef<Set<number>>(new Set());
  const lastPointerRef = useRef<{ x: number; y: number; isTouch: boolean } | null>(null);

  const [lens, setLens] = useState<LensState>({
    visible: false,
    screenX: 0,
    screenY: 0,
    isTouch: false,
    pageNumber: null,
  });

  // Reset buffer cache when PDF document changes
  useEffect(() => {
    bufferCacheRef.current.clear();
    inFlightRef.current.clear();
  }, [pdfDoc]);

  const drawLensAtPoint = useCallback(
    (clientX: number, clientY: number, isTouch: boolean) => {
      const nodes = document.querySelectorAll<HTMLElement>('[data-brochure-page]');
      let hitPage: number | null = null;
      let hitRect: DOMRect | null = null;

      for (const el of nodes) {
        const rect = el.getBoundingClientRect();
        if (
          rect.width > 10 &&
          rect.height > 10 &&
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom
        ) {
          const p = Number(el.getAttribute('data-brochure-page'));
          if (Number.isFinite(p) && p >= 1 && getPageAccess(p) === 'free') {
            hitPage = p;
            hitRect = rect;
            break;
          }
        }
      }

      if (!hitPage || !hitRect) {
        setLens((prev) => (prev.visible ? { ...prev, visible: false, pageNumber: null } : prev));
        return;
      }

      const half = LENS_DIAMETER_PX / 2;
      const offsetY = isTouch ? TOUCH_OFFSET_Y_PX : 0;
      const targetScreenX = Math.max(half + 6, Math.min(window.innerWidth - half - 6, clientX));
      const targetScreenY = Math.max(
        half + 6,
        Math.min(window.innerHeight - half - 6, clientY + offsetY)
      );

      setLens({
        visible: true,
        screenX: targetScreenX,
        screenY: targetScreenY,
        isTouch,
        pageNumber: hitPage,
      });

      const outCanvas = lensCanvasRef.current;
      const buffer = bufferCacheRef.current.get(hitPage);
      if (!outCanvas || !buffer) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pixelDim = Math.round(LENS_DIAMETER_PX * dpr);
      if (outCanvas.width !== pixelDim || outCanvas.height !== pixelDim) {
        outCanvas.width = pixelDim;
        outCanvas.height = pixelDim;
      }

      const ctx = outCanvas.getContext('2d');
      if (!ctx) return;

      // Exact underlying normalized PDF coordinates under pointer/finger
      const nx = (clientX - hitRect.left) / hitRect.width;
      const ny = (clientY - hitRect.top) / hitRect.height;

      // Source slice size matching 3.0x optical magnification relative to displayed page width
      const srcW = (LENS_DIAMETER_PX / (hitRect.width * LENS_ZOOM)) * buffer.width;
      const srcH = (LENS_DIAMETER_PX / (hitRect.height * LENS_ZOOM)) * buffer.height;
      const srcX = nx * buffer.width - srcW / 2;
      const srcY = ny * buffer.height - srcH / 2;

      ctx.clearRect(0, 0, pixelDim, pixelDim);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, pixelDim, pixelDim);

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(buffer.canvas, srcX, srcY, srcW, srcH, 0, 0, pixelDim, pixelDim);
    },
    [getPageAccess]
  );

  // Pre-render high-DPI vector-sharp 3x PDF buffers strictly for visible FREE pages
  useEffect(() => {
    if (!active || !pdfDoc) return;
    let cancelled = false;

    const ensureHighResBuffer = async (pageNum: number) => {
      if (
        bufferCacheRef.current.has(pageNum) ||
        inFlightRef.current.has(pageNum) ||
        getPageAccess(pageNum) !== 'free'
      ) {
        return;
      }
      inFlightRef.current.add(pageNum);
      try {
        const page = await pdfDoc.getPage(pageNum);
        const baseVp = page.getViewport({ scale: 1 });
        const maxDim = Math.max(baseVp.width, baseVp.height, 1);
        const targetScale = Math.min(3.5, MAX_BUFFER_SIDE_PX / maxDim);
        const vp = page.getViewport({ scale: targetScale });

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(vp.width));
        canvas.height = Math.max(1, Math.round(vp.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvasContext: ctx, canvas, viewport: vp }).promise;
        if (cancelled) return;

        bufferCacheRef.current.set(pageNum, {
          canvas,
          width: canvas.width,
          height: canvas.height,
        });
        while (bufferCacheRef.current.size > MAX_CACHED_BUFFERS) {
          const oldest = bufferCacheRef.current.keys().next().value;
          if (oldest === undefined) break;
          bufferCacheRef.current.delete(oldest);
        }

        // Redraw lens immediately if user is already hovering this page
        const lp = lastPointerRef.current;
        if (lp) {
          drawLensAtPoint(lp.x, lp.y, lp.isTouch);
        }
      } catch {
        // ignore render error
      } finally {
        inFlightRef.current.delete(pageNum);
      }
    };

    freeVisiblePageNumbers.forEach((p) => {
      void ensureHighResBuffer(p);
    });

    return () => {
      cancelled = true;
    };
  }, [active, pdfDoc, freeVisiblePageNumbers, getPageAccess, drawLensAtPoint]);

  // Listen to pointer movement (mouse hover + touch drag) while loupe is active
  useEffect(() => {
    if (!active) {
      setLens({ visible: false, screenX: 0, screenY: 0, isTouch: false, pageNumber: null });
      lastPointerRef.current = null;
      return;
    }

    const onPointerMove = (e: PointerEvent) => {
      const isTouch = e.pointerType === 'touch';
      lastPointerRef.current = { x: e.clientX, y: e.clientY, isTouch };
      if (isTouch) {
        e.preventDefault();
      }
      drawLensAtPoint(e.clientX, e.clientY, isTouch);
    };

    const onPointerDown = (e: PointerEvent) => {
      if ((e.target as HTMLElement)?.closest('footer, header, button, a, input, select')) return;
      const isTouch = e.pointerType === 'touch';
      lastPointerRef.current = { x: e.clientX, y: e.clientY, isTouch };
      drawLensAtPoint(e.clientX, e.clientY, isTouch);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        setLens((prev) => ({ ...prev, visible: false }));
      }
    };

    const onMouseLeave = () => {
      setLens((prev) => ({ ...prev, visible: false }));
    };

    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });
    document.addEventListener('mouseleave', onMouseLeave);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      document.removeEventListener('mouseleave', onMouseLeave);
    };
  }, [active, drawLensAtPoint]);

  if (!active || !lens.visible) return null;

  const half = LENS_DIAMETER_PX / 2;

  return (
    <div
      aria-hidden="true"
      style={{
        width: `${LENS_DIAMETER_PX}px`,
        height: `${LENS_DIAMETER_PX}px`,
        left: 0,
        top: 0,
        transform: `translate3d(${Math.round(lens.screenX - half)}px, ${Math.round(lens.screenY - half)}px, 0)`,
        willChange: 'transform',
        border: '3px solid rgba(255, 255, 255, 0.92)',
        boxShadow:
          'inset 0 2px 6px rgba(255, 255, 255, 0.75), inset 0 -3px 8px rgba(0, 0, 0, 0.22), 0 18px 38px rgba(0, 0, 0, 0.42), 0 4px 12px rgba(0, 0, 0, 0.25)',
      }}
      className="fixed z-[165] rounded-full pointer-events-none overflow-hidden bg-white"
    >
      {/* 3x Vector-Sharp High-DPI PDF Canvas */}
      <canvas ref={lensCanvasRef} className="w-full h-full block" />

      {/* Authentic iPadOS Optical Glass Refraction Ring & Curved Top-Left Specular Highlight */}
      <div
        className="absolute inset-0 rounded-full pointer-events-none"
        style={{
          background:
            'linear-gradient(135deg, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0.06) 38%, transparent 60%)',
          boxShadow:
            'inset 0 2px 6px rgba(255, 255, 255, 0.75), inset 0 -3px 8px rgba(0, 0, 0, 0.22), inset 0 0 0 1px rgba(255, 255, 255, 0.5)',
        }}
      />

      {/* Compact 3.0× Optical Magnification Pill */}
      <span className="absolute bottom-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-black/58 text-white/95 font-mono text-[9px] font-semibold tracking-wider backdrop-blur-sm shadow-sm">
        3.0×
      </span>
    </div>
  );
}
