import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  Loader2,
  Lock,
  MessageCircle,
  RotateCcw,
  Scissors,
  Sparkles,
  X,
} from 'lucide-react';
import type { BrochurePageAccess } from '../../utils/brochureAccess';
import { getPublicShareOrigin } from '../../utils/shareHelper';

interface SnipAndShareOverlayProps {
  active: boolean;
  onClose: () => void;
  pdfDoc: PDFDocumentProxy | null;
  bookId: string;
  bookTitle: string;
  brandName?: string;
  logoUrl?: string;
  logoShape?: 'circle' | 'rounded' | 'square';
  getPageAccess: (pageNumber: number) => BrochurePageAccess;
  /** Live spread container used to locate exact rendered PDF page rects */
  stageRef: React.RefObject<HTMLDivElement | null>;
}

interface NormalizedRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface PageSelection {
  pageNumber: number;
  /** Screen coordinates relative to viewport for crisp interactive overlay */
  screenX: number;
  screenY: number;
  screenW: number;
  screenH: number;
  /** Normalized 0..1 coordinates inside the target PDF page bounding box */
  norm: NormalizedRect;
}

type DragHandle = 'draw' | 'move' | 'nw' | 'ne' | 'sw' | 'se';

const MIN_CROP_PX = 42;
const DEFAULT_BRAND_NAME = 'One More Scoop';

function sanitizeFilename(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'brochure-clip'
  );
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const test = `${current} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      lines.push(current);
      if (lines.length === maxLines) {
        const last = lines[maxLines - 1];
        let trimmed = last;
        while (trimmed.length > 3 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
          trimmed = trimmed.slice(0, -1);
        }
        lines[maxLines - 1] = `${trimmed}…`;
        return lines;
      }
      current = words[i];
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

function findPageRectAtPoint(
  clientX: number,
  clientY: number,
  getPageAccess: (p: number) => BrochurePageAccess
): { pageNumber: number; rect: DOMRect; access: BrochurePageAccess } | null {
  const nodes = document.querySelectorAll<HTMLElement>('[data-brochure-page]');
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
      const pageNum = Number(el.getAttribute('data-brochure-page'));
      if (Number.isFinite(pageNum) && pageNum >= 1) {
        return { pageNumber: pageNum, rect, access: getPageAccess(pageNum) };
      }
    }
  }
  return null;
}

function getPageElementRect(pageNumber: number): DOMRect | null {
  const el = document.querySelector<HTMLElement>(`[data-brochure-page="${pageNumber}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width > 10 && r.height > 10 ? r : null;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function loadCorsImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!url) {
      resolve(null);
      return;
    }
    const img = new Image();
    if (!url.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    const timer = window.setTimeout(() => resolve(null), 5000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const iw = img.naturalWidth || img.width || 1;
  const ih = img.naturalHeight || img.height || 1;
  const scale = Math.max(w / iw, h / ih);
  const sw = w / scale;
  const sh = h / scale;
  const sx = (iw - sw) / 2;
  const sy = (ih - sh) / 2;
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

export function SnipAndShareOverlay({
  active,
  onClose,
  pdfDoc,
  bookId,
  bookTitle,
  brandName = DEFAULT_BRAND_NAME,
  logoUrl,
  logoShape = 'circle',
  getPageAccess,
  stageRef,
}: SnipAndShareOverlayProps) {
  const [selection, setSelection] = useState<PageSelection | null>(null);
  const [lockNotice, setLockNotice] = useState<string | null>(null);
  const [generating, setGenerating] = useState<boolean>(false);
  const [posterUrl, setPosterUrl] = useState<string | null>(null);
  const [posterBlob, setPosterBlob] = useState<Blob | null>(null);
  const [posterPageNum, setPosterPageNum] = useState<number>(1);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const dragRef = useRef<{
    handle: DragHandle;
    pageNumber: number;
    pageRect: DOMRect;
    startX: number;
    startY: number;
    initialScreen: { x: number; y: number; w: number; h: number };
  } | null>(null);
  const lockNoticeTimerRef = useRef<number | null>(null);

  const getDeepLinkUrl = useCallback(
    (pageNum: number) => {
      const origin = getPublicShareOrigin();
      return `${origin}/brochures#${encodeURIComponent(bookId)}/${pageNum}`;
    },
    [bookId]
  );

  // Reset state cleanly when tool opens/closes
  useEffect(() => {
    if (!active) {
      setSelection(null);
      setLockNotice(null);
      setGenerating(false);
      setPosterUrl(null);
      setPosterBlob(null);
      setCopiedLink(false);
      setShareFeedback(null);
      setErrorMsg(null);
      dragRef.current = null;
    }
  }, [active]);

  // Cancel with Escape key
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (posterUrl) {
          setPosterUrl(null);
          setPosterBlob(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, posterUrl, onClose]);

  const showTemporaryLockNotice = useCallback((msg: string) => {
    setLockNotice(msg);
    if (lockNoticeTimerRef.current !== null) window.clearTimeout(lockNoticeTimerRef.current);
    lockNoticeTimerRef.current = window.setTimeout(() => {
      setLockNotice(null);
      lockNoticeTimerRef.current = null;
    }, 2400);
  }, []);

  const updateSelectionFromScreenRect = useCallback(
    (pageNumber: number, pageRect: DOMRect, sx: number, sy: number, sw: number, sh: number) => {
      const x1 = Math.max(pageRect.left, Math.min(pageRect.right, sx));
      const y1 = Math.max(pageRect.top, Math.min(pageRect.bottom, sy));
      const x2 = Math.max(pageRect.left, Math.min(pageRect.right, sx + sw));
      const y2 = Math.max(pageRect.top, Math.min(pageRect.bottom, sy + sh));
      const clampedW = x2 - x1;
      const clampedH = y2 - y1;
      if (clampedW < 4 || clampedH < 4) return;
      setSelection({
        pageNumber,
        screenX: x1,
        screenY: y1,
        screenW: clampedW,
        screenH: clampedH,
        norm: {
          x: (x1 - pageRect.left) / pageRect.width,
          y: (y1 - pageRect.top) / pageRect.height,
          w: clampedW / pageRect.width,
          h: clampedH / pageRect.height,
        },
      });
    },
    []
  );

  // Global pointer move/up for smooth drawing, moving, and corner resizing on desktop + touch
  useEffect(() => {
    if (!active || posterUrl) return;

    const onMove = (e: PointerEvent) => {
      const st = dragRef.current;
      if (!st) return;
      e.preventDefault();

      const { handle, pageNumber, pageRect, startX, startY, initialScreen } = st;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;

      if (handle === 'draw') {
        const x = Math.min(startX, e.clientX);
        const y = Math.min(startY, e.clientY);
        const w = Math.abs(e.clientX - startX);
        const h = Math.abs(e.clientY - startY);
        updateSelectionFromScreenRect(pageNumber, pageRect, x, y, w, h);
        return;
      }

      if (handle === 'move') {
        const maxX = pageRect.right - initialScreen.w;
        const maxY = pageRect.bottom - initialScreen.h;
        const nx = Math.max(pageRect.left, Math.min(maxX, initialScreen.x + dx));
        const ny = Math.max(pageRect.top, Math.min(maxY, initialScreen.y + dy));
        updateSelectionFromScreenRect(
          pageNumber,
          pageRect,
          nx,
          ny,
          initialScreen.w,
          initialScreen.h
        );
        return;
      }

      // Corner resize handles
      let left = initialScreen.x;
      let top = initialScreen.y;
      let right = initialScreen.x + initialScreen.w;
      let bottom = initialScreen.y + initialScreen.h;

      if (handle === 'nw' || handle === 'sw') {
        left = Math.max(pageRect.left, Math.min(right - MIN_CROP_PX, initialScreen.x + dx));
      }
      if (handle === 'ne' || handle === 'se') {
        right = Math.min(pageRect.right, Math.max(left + MIN_CROP_PX, right + dx));
      }
      if (handle === 'nw' || handle === 'ne') {
        top = Math.max(pageRect.top, Math.min(bottom - MIN_CROP_PX, initialScreen.y + dy));
      }
      if (handle === 'sw' || handle === 'se') {
        bottom = Math.min(pageRect.bottom, Math.max(top + MIN_CROP_PX, bottom + dy));
      }

      updateSelectionFromScreenRect(pageNumber, pageRect, left, top, right - left, bottom - top);
    };

    const onUp = () => {
      const st = dragRef.current;
      dragRef.current = null;
      if (!st) return;
      setSelection((prev) => {
        if (!prev) return null;
        if (prev.screenW < MIN_CROP_PX || prev.screenH < MIN_CROP_PX) {
          return null;
        }
        return prev;
      });
    };

    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [active, posterUrl, updateSelectionFromScreenRect]);

  const handleBackdropPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement)?.closest('[data-snip-ui="true"]')) return;
    const hit = findPageRectAtPoint(e.clientX, e.clientY, getPageAccess);
    if (!hit) {
      return;
    }
    if (hit.access !== 'free') {
      showTemporaryLockNotice('Clipping is disabled on locked or preview-blur pages.');
      return;
    }
    e.preventDefault();
    setLockNotice(null);
    setErrorMsg(null);
    dragRef.current = {
      handle: 'draw',
      pageNumber: hit.pageNumber,
      pageRect: hit.rect,
      startX: e.clientX,
      startY: e.clientY,
      initialScreen: { x: e.clientX, y: e.clientY, w: 0, h: 0 },
    };
    setSelection(null);
  };

  const handleStartAdjust = (e: React.PointerEvent, handle: DragHandle) => {
    e.stopPropagation();
    e.preventDefault();
    if (!selection) return;
    const pageRect = getPageElementRect(selection.pageNumber);
    if (!pageRect) return;
    dragRef.current = {
      handle,
      pageNumber: selection.pageNumber,
      pageRect,
      startX: e.clientX,
      startY: e.clientY,
      initialScreen: {
        x: selection.screenX,
        y: selection.screenY,
        w: selection.screenW,
        h: selection.screenH,
      },
    };
  };

  // High-DPI Offscreen Branded Editorial Poster Generator
  const handleGeneratePoster = async () => {
    if (!selection || !pdfDoc) return;
    if (getPageAccess(selection.pageNumber) !== 'free') {
      showTemporaryLockNotice('This page is restricted and cannot be clipped.');
      return;
    }

    setGenerating(true);
    setErrorMsg(null);

    try {
      const page = await pdfDoc.getPage(selection.pageNumber);
      const baseVp = page.getViewport({ scale: 1 });
      // Target crisp high-DPI crop while keeping canvas safely bounded for mobile GPUs
      const desiredScale = Math.min(
        3.5,
        Math.max(1.8, 1650 / Math.max(1, baseVp.width * selection.norm.w))
      );
      const fullVp = page.getViewport({ scale: Math.min(desiredScale, 2600 / Math.max(baseVp.width, baseVp.height)) });

      const fullCanvas = document.createElement('canvas');
      fullCanvas.width = Math.max(1, Math.round(fullVp.width));
      fullCanvas.height = Math.max(1, Math.round(fullVp.height));
      const fullCtx = fullCanvas.getContext('2d');
      if (!fullCtx) throw new Error('Canvas rendering context unavailable.');

      fullCtx.fillStyle = '#ffffff';
      fullCtx.fillRect(0, 0, fullCanvas.width, fullCanvas.height);

      await page.render({
        canvasContext: fullCtx,
        canvas: fullCanvas,
        viewport: fullVp,
      }).promise;

      const sx = Math.max(0, Math.floor(selection.norm.x * fullCanvas.width));
      const sy = Math.max(0, Math.floor(selection.norm.y * fullCanvas.height));
      const sw = Math.max(
        1,
        Math.min(fullCanvas.width - sx, Math.round(selection.norm.w * fullCanvas.width))
      );
      const sh = Math.max(
        1,
        Math.min(fullCanvas.height - sy, Math.round(selection.norm.h * fullCanvas.height))
      );

      // Compute balanced luxury editorial poster layout
      const posterWidth = Math.max(780, Math.min(1200, sw + 88));
      const innerPad = 44;
      const contentMaxW = posterWidth - innerPad * 2;
      const drawScale = contentMaxW / sw;
      const drawW = contentMaxW;
      const drawH = Math.round(sh * drawScale);
      const topHeaderH = 26;
      const footerH = 216;
      const posterHeight = topHeaderH + innerPad + drawH + 34 + footerH;

      const posterCanvas = document.createElement('canvas');
      posterCanvas.width = posterWidth;
      posterCanvas.height = posterHeight;
      const ctx = posterCanvas.getContext('2d');
      if (!ctx) throw new Error('Poster canvas unavailable.');

      // 1. Luxury warm ivory paper background
      ctx.fillStyle = '#fbf8f2';
      ctx.fillRect(0, 0, posterWidth, posterHeight);

      // Subtle hairline outer border
      ctx.strokeStyle = '#e5dccb';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, posterWidth - 2, posterHeight - 2);

      // Gold editorial accent ribbon across the very top
      const accentGrad = ctx.createLinearGradient(0, 0, posterWidth, 0);
      accentGrad.addColorStop(0, '#b56e23');
      accentGrad.addColorStop(0.5, '#f0c47a');
      accentGrad.addColorStop(1, '#b56e23');
      ctx.fillStyle = accentGrad;
      ctx.fillRect(0, 0, posterWidth, 9);

      // 2. Clipped PDF artwork inside soft elevated card frame
      const clipX = innerPad;
      const clipY = topHeaderH + innerPad;

      ctx.save();
      ctx.shadowColor = 'rgba(28, 25, 23, 0.16)';
      ctx.shadowBlur = 28;
      ctx.shadowOffsetY = 12;
      ctx.fillStyle = '#ffffff';
      drawRoundedRect(ctx, clipX, clipY, drawW, drawH, 16);
      ctx.fill();
      ctx.restore();

      ctx.save();
      drawRoundedRect(ctx, clipX, clipY, drawW, drawH, 16);
      ctx.clip();
      ctx.drawImage(fullCanvas, sx, sy, sw, sh, clipX, clipY, drawW, drawH);
      ctx.restore();

      ctx.strokeStyle = 'rgba(28, 25, 23, 0.11)';
      ctx.lineWidth = 1.5;
      drawRoundedRect(ctx, clipX, clipY, drawW, drawH, 16);
      ctx.stroke();

      // 3. Luxury Dark Espresso Editorial Footer Banner with Real Circular Brand Logo
      const footerY = posterHeight - footerH;
      const footerGrad = ctx.createLinearGradient(0, footerY, posterWidth, posterHeight);
      footerGrad.addColorStop(0, '#171310');
      footerGrad.addColorStop(0.55, '#221c17');
      footerGrad.addColorStop(1, '#1a1512');
      ctx.fillStyle = footerGrad;
      ctx.fillRect(0, footerY, posterWidth, footerH);

      // Subtle warm golden ambient glow behind the brand logo
      const logoSize = 86;
      const logoX = innerPad;
      const logoY = footerY + Math.round((footerH - logoSize) / 2);
      const glow = ctx.createRadialGradient(
        logoX + logoSize / 2,
        logoY + logoSize / 2,
        8,
        logoX + logoSize / 2,
        logoY + logoSize / 2,
        logoSize * 1.35
      );
      glow.addColorStop(0, 'rgba(232, 185, 118, 0.24)');
      glow.addColorStop(1, 'rgba(232, 185, 118, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, footerY, posterWidth * 0.5, footerH);

      // Double hairline gold divider along top of footer
      const divGrad = ctx.createLinearGradient(0, footerY, posterWidth, footerY);
      divGrad.addColorStop(0, '#b56e23');
      divGrad.addColorStop(0.5, '#f0c47a');
      divGrad.addColorStop(1, '#b56e23');
      ctx.fillStyle = divGrad;
      ctx.fillRect(0, footerY, posterWidth, 3);
      ctx.fillStyle = 'rgba(232, 185, 118, 0.22)';
      ctx.fillRect(innerPad, footerY + 10, posterWidth - innerPad * 2, 1);

      // Load real Brand Logo + QR Code in parallel
      const deepLink = getDeepLinkUrl(selection.pageNumber);
      const qrBoxSize = 132;
      const qrX = posterWidth - innerPad - qrBoxSize;
      const qrY = footerY + 34;

      const qrCanvas = document.createElement('canvas');
      const [logoImg] = await Promise.all([
        logoUrl ? loadCorsImage(logoUrl) : Promise.resolve(null),
        QRCode.toCanvas(qrCanvas, deepLink, {
          width: qrBoxSize - 14,
          margin: 1,
          color: { dark: '#1c1917', light: '#ffffff' },
        }),
      ]);

      // Framed QR Card with mini "SCAN TO OPEN" caption
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = '#ffffff';
      drawRoundedRect(ctx, qrX, qrY, qrBoxSize, qrBoxSize, 14);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = 'rgba(240, 196, 122, 0.55)';
      ctx.lineWidth = 1.5;
      drawRoundedRect(ctx, qrX, qrY, qrBoxSize, qrBoxSize, 14);
      ctx.stroke();
      ctx.drawImage(qrCanvas, qrX + 7, qrY + 7, qrBoxSize - 14, qrBoxSize - 14);

      ctx.fillStyle = 'rgba(240, 196, 122, 0.85)';
      ctx.font = '700 10px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText('SCAN TO OPEN PAGE', qrX + qrBoxSize / 2, qrY + qrBoxSize + 20);

      // Draw Real Circular Brand Logo (Admin-selected logo slot, crisp double-gold bezel)
      const cx = logoX + logoSize / 2;
      const cy = logoY + logoSize / 2;
      const r = logoSize / 2;

      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 4;
      ctx.fillStyle = '#ffffff';
      if (logoShape === 'rounded') {
        drawRoundedRect(ctx, logoX, logoY, logoSize, logoSize, 18);
        ctx.fill();
      } else if (logoShape === 'square') {
        ctx.fillRect(logoX, logoY, logoSize, logoSize);
      } else {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      if (logoImg) {
        ctx.save();
        if (logoShape === 'rounded') {
          drawRoundedRect(ctx, logoX + 3, logoY + 3, logoSize - 6, logoSize - 6, 15);
          ctx.clip();
        } else if (logoShape === 'square') {
          ctx.beginPath();
          ctx.rect(logoX + 3, logoY + 3, logoSize - 6, logoSize - 6);
          ctx.clip();
        } else {
          ctx.beginPath();
          ctx.arc(cx, cy, r - 3, 0, Math.PI * 2);
          ctx.clip();
        }
        drawCoverImage(ctx, logoImg, logoX + 3, logoY + 3, logoSize - 6, logoSize - 6);
        ctx.restore();
      } else {
        // Offline / fallback luxury gold monogram seal
        ctx.fillStyle = '#c88332';
        ctx.beginPath();
        ctx.arc(cx, cy, r - 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1c1917';
        ctx.font = 'bold 24px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const monogram =
          brandName
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 3)
            .map((w) => w[0]?.toUpperCase() || '')
            .join('') || 'OMS';
        ctx.fillText(monogram, cx, cy + 1);
      }

      // Outer gold double bezel ring around logo
      ctx.strokeStyle = '#e8b976';
      ctx.lineWidth = 2.5;
      if (logoShape === 'rounded') {
        drawRoundedRect(ctx, logoX, logoY, logoSize, logoSize, 18);
        ctx.stroke();
      } else if (logoShape === 'square') {
        ctx.strokeRect(logoX, logoY, logoSize, logoSize);
      } else {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 244, 222, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Brand Eyebrow + Serif Book Title + Gold PAGE Pill (cleanly centered — no raw URL line)
      const textX = logoX + logoSize + 24;
      const textMaxW = qrX - textX - 28;

      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.font = '700 28px Georgia, "Times New Roman", serif';
      const titleLines = wrapCanvasText(ctx, bookTitle, Math.max(180, textMaxW), 2);

      const textBlockH = 26 + titleLines.length * 34 + 34;
      const eyebrowY = footerY + Math.round((footerH + 10 - textBlockH) / 2) + 14;

      ctx.fillStyle = '#e8b976';
      ctx.font = '700 13px system-ui, -apple-system, sans-serif';
      ctx.fillText(`${brandName.toUpperCase()}  ·  EDITION CLIP`, textX, eyebrowY);

      ctx.fillStyle = '#fbf8f2';
      ctx.font = '700 28px Georgia, "Times New Roman", serif';
      titleLines.forEach((line, i) => {
        ctx.fillText(line, textX, eyebrowY + 34 + i * 34);
      });

      const metaY = eyebrowY + 34 + titleLines.length * 34 + 12;

      // Sleek gold-outlined PAGE pill badge
      const pillLabel = `PAGE ${selection.pageNumber}`;
      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      const pillW = Math.ceil(ctx.measureText(pillLabel).width) + 20;
      const pillH = 24;
      ctx.fillStyle = 'rgba(232, 185, 118, 0.16)';
      drawRoundedRect(ctx, textX, metaY - 17, pillW, pillH, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(232, 185, 118, 0.6)';
      ctx.lineWidth = 1;
      drawRoundedRect(ctx, textX, metaY - 17, pillW, pillH, 12);
      ctx.stroke();
      ctx.fillStyle = '#f3cb8f';
      ctx.fillText(pillLabel, textX + 10, metaY - 1);

      const hintX = textX + pillW + 12;
      if (qrX - hintX > 120) {
        ctx.fillStyle = 'rgba(245, 240, 230, 0.72)';
        ctx.font = '500 13px system-ui, -apple-system, sans-serif';
        ctx.fillText('Interactive Flipbook Edition', hintX, metaY - 1);
      }

      // Export PNG DataURL & Blob
      const dataUrl = posterCanvas.toDataURL('image/png');
      const blob = await new Promise<Blob>((resolve, reject) => {
        posterCanvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Could not export PNG card.'))),
          'image/png'
        );
      });

      setPosterPageNum(selection.pageNumber);
      setPosterUrl(dataUrl);
      setPosterBlob(blob);
      setSelection(null);
      setShareFeedback(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to generate poster card. Please try again.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadPoster = () => {
    if (!posterUrl) return;
    const a = document.createElement('a');
    a.href = posterUrl;
    a.download = `${sanitizeFilename(bookTitle)}-page-${posterPageNum}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setShareFeedback('Poster downloaded as PNG');
    window.setTimeout(() => setShareFeedback(null), 2200);
  };

  const handleCopyDeepLink = async () => {
    try {
      await navigator.clipboard.writeText(getDeepLinkUrl(posterPageNum));
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // clipboard blocked
    }
  };

  const canShareImageViaWebShare =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof File !== 'undefined' &&
    Boolean(posterBlob);

  const handleNativeShare = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!canShareImageViaWebShare || !posterBlob) {
      // Let anchor href navigate cleanly to WhatsApp web/app link (no window.open needed)
      return;
    }
    const file = new File([posterBlob], `${sanitizeFilename(bookTitle)}-p${posterPageNum}.png`, {
      type: 'image/png',
    });
    const shareData: ShareData = {
      title: `${bookTitle} — Page ${posterPageNum}`,
      text: `Check out Page ${posterPageNum} from "${bookTitle}" (${brandName})\n\n${getDeepLinkUrl(posterPageNum)}`,
      files: [file],
    };
    if (typeof navigator.canShare === 'function' && navigator.canShare(shareData)) {
      e.preventDefault();
      try {
        await navigator.share(shareData);
        setShareFeedback('Shared successfully');
        window.setTimeout(() => setShareFeedback(null), 2000);
      } catch {
        // user cancelled share sheet
      }
    }
  };

  if (!active) return null;

  const deepLink = getDeepLinkUrl(posterPageNum);
  const whatsappFallbackHref = `https://wa.me/?text=${encodeURIComponent(
    `✨ Check out Page ${posterPageNum} from "${bookTitle}" (${brandName}):\n${deepLink}`
  )}`;

  // Suppress stageRef unused lint warning safely (reserved for future resize sync)
  void stageRef;

  return (
    <>
      {/* 1. Interactive Crop Selection Overlay */}
      {!posterUrl && (
        <div
          role="dialog"
          aria-label="Snip and Share crop tool"
          onPointerDown={handleBackdropPointerDown}
          style={{ touchAction: 'none' }}
          className="fixed inset-0 z-[170] cursor-crosshair select-none bg-black/42"
        >
          {/* Floating Editorial Hint Bar */}
          <div
            data-snip-ui="true"
            className="fixed top-4 left-1/2 -translate-x-1/2 z-[180] flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-[#181a21]/92 backdrop-blur-xl border border-white/15 shadow-2xl text-[#f5f2eb] max-w-[calc(100vw-24px)]"
          >
            <Scissors className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="text-xs font-medium truncate">
              {selection
                ? `Page ${selection.pageNumber} clipped · drag corners to adjust`
                : 'Drag over any free page to clip & create a share card'}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cancel clipping"
              className="w-6 h-6 rounded-full hover:bg-white/15 flex items-center justify-center text-white/75 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Lock Warning Toast */}
          {lockNotice && (
            <div
              data-snip-ui="true"
              className="fixed oms-safe-top-offset-4 left-1/2 -translate-x-1/2 z-[180] flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-950/95 border border-amber-400/45 text-amber-100 text-xs shadow-xl"
            >
              <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>{lockNotice}</span>
            </div>
          )}

          {errorMsg && (
            <div
              data-snip-ui="true"
              className="fixed oms-safe-top-offset-4 left-1/2 -translate-x-1/2 z-[180] px-3.5 py-2 rounded-xl bg-rose-950/95 border border-rose-400/45 text-rose-100 text-xs shadow-xl"
            >
              {errorMsg}
            </div>
          )}

          {/* Crisp Crop Box Cutout with Corner Resize Handles & Action Pill */}
          {selection && (
            <div
              data-snip-ui="true"
              onPointerDown={(e) => handleStartAdjust(e, 'move')}
              style={{
                left: `${selection.screenX}px`,
                top: `${selection.screenY}px`,
                width: `${selection.screenW}px`,
                height: `${selection.screenH}px`,
                boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.45)',
              }}
              className="fixed border-2 border-amber-400 cursor-move z-[175]"
            >
              {/* Subtle rule-of-thirds guides */}
              <div className="absolute inset-0 pointer-events-none grid grid-cols-3 grid-rows-3 opacity-35">
                <div className="border-r border-b border-white/60" />
                <div className="border-r border-b border-white/60" />
                <div className="border-b border-white/60" />
                <div className="border-r border-b border-white/60" />
                <div className="border-r border-b border-white/60" />
                <div className="border-b border-white/60" />
                <div className="border-r border-white/60" />
                <div className="border-r border-white/60" />
                <div />
              </div>

              {/* 4 Corner Drag Handles (touch-friendly target sizes) */}
              {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => {
                const posClass =
                  corner === 'nw'
                    ? '-top-2.5 -left-2.5 cursor-nwse-resize'
                    : corner === 'ne'
                      ? '-top-2.5 -right-2.5 cursor-nesw-resize'
                      : corner === 'sw'
                        ? '-bottom-2.5 -left-2.5 cursor-nesw-resize'
                        : '-bottom-2.5 -right-2.5 cursor-nwse-resize';
                return (
                  <button
                    key={corner}
                    type="button"
                    aria-label={`Resize ${corner} corner`}
                    onPointerDown={(e) => handleStartAdjust(e, corner)}
                    className={`absolute ${posClass} w-5 h-5 rounded-full bg-amber-400 border-2 border-[#181a21] shadow-md`}
                  />
                );
              })}

              {/* Action Pill anchored neatly below (or above if near bottom edge) */}
              <div
                onPointerDown={(e) => e.stopPropagation()}
                style={{
                  top:
                    selection.screenY + selection.screenH + 62 > window.innerHeight
                      ? '-52px'
                      : 'calc(100% + 12px)',
                }}
                className="absolute left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2 py-1.5 rounded-full bg-[#181a21]/95 backdrop-blur-xl border border-white/15 shadow-2xl whitespace-nowrap"
              >
                <button
                  type="button"
                  disabled={generating}
                  onClick={() => void handleGeneratePoster()}
                  className="inline-flex items-center gap-1.5 px-3.5 h-8 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-[#1c1917] text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {generating ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  {generating ? 'Creating Card…' : 'Create Share Card'}
                </button>
                <button
                  type="button"
                  disabled={generating}
                  onClick={() => setSelection(null)}
                  title="Redraw crop"
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  title="Cancel"
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. Luxury Branded Poster Preview & Share Modal */}
      {posterUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Share clipped editorial card"
          onClick={onClose}
          className="fixed inset-0 z-[190] bg-black/78 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-2xl bg-[#181a21] border border-white/15 shadow-[0_28px_80px_rgba(0,0,0,0.75)] text-[#f5f2eb] overflow-hidden flex flex-col max-h-[92vh]"
          >
            {/* Modal Header */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0">
                  <Scissors className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">Branded Share Card Ready</p>
                  <p className="text-[11px] text-white/55 truncate">
                    {bookTitle} · Page {posterPageNum}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close share card preview"
                className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-white/75 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Poster Preview */}
            <div className="p-4 sm:p-5 bg-[#0f1015] overflow-y-auto flex items-center justify-center">
              <img
                src={posterUrl}
                alt={`Clipped share card from ${bookTitle}, Page ${posterPageNum}`}
                className="max-h-[54vh] w-auto rounded-lg shadow-[0_18px_50px_rgba(0,0,0,0.65)] border border-white/10"
              />
            </div>

            {/* One-Click Share Actions */}
            <div className="p-4 sm:p-5 border-t border-white/10 flex flex-col gap-2.5 bg-[#181a21]">
              {shareFeedback && (
                <p className="text-center text-[11px] text-emerald-300 font-medium">{shareFeedback}</p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <a
                  href={whatsappFallbackHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleNativeShare}
                  className="h-10 px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#0d2215] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>Share on WhatsApp</span>
                </a>

                <button
                  type="button"
                  onClick={handleDownloadPoster}
                  className="h-10 px-3.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-[#1c1917] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>Download Card</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopyDeepLink()}
                  className="h-10 px-3.5 rounded-xl bg-white/10 hover:bg-white/18 border border-white/15 text-[#f5f2eb] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {copiedLink ? (
                    <Check className="w-4 h-4 text-emerald-300 shrink-0" />
                  ) : (
                    <Copy className="w-4 h-4 shrink-0" />
                  )}
                  <span>{copiedLink ? 'Copied!' : 'Copy Link'}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPosterUrl(null);
                  setPosterBlob(null);
                }}
                className="text-[11px] text-white/55 hover:text-white/90 text-center cursor-pointer pt-0.5"
              >
                Clip another section from this page
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
