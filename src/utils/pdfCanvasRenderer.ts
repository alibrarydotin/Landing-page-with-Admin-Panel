import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { Outlet, StoreSettings, TrustCredential } from '../types/oms';
import { buildCredentialPdfBytes } from './pdfReportEngine';

// Configure local Vite-bundled PDF.js worker once
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export { pdfjsLib };

interface CachedThumbnail {
  dataUrl: string;
  pageCount: number;
  isUploadedOriginal: boolean;
}

const thumbnailCache = new Map<string, CachedThumbnail>();
const pendingRenders = new Map<string, Promise<CachedThumbnail>>();

function getCredentialCacheKey(cred: TrustCredential): string {
  const pdfSig = cred.pdfDataUrl
    ? `up:${cred.pdfDataUrl.length}:${cred.pdfDataUrl.slice(-24)}:${cred.pdfFileName ?? ''}`
    : `gen:${cred.title}|${cred.registrationNo}|${cred.issuingAuthority}|${cred.validUntil}|${cred.verified}`;
  return `${cred.id}::${pdfSig}`;
}

/**
 * Renders Page 1 of a credential's PDF (either uploaded original .pdf or auto-generated official PDF)
 * into a crisp miniature PNG thumbnail using PDF.js — works natively in all browsers & iframes.
 */
export async function renderCredentialPdfThumbnail(params: {
  credential: TrustCredential;
  settings: StoreSettings;
  outlet?: Outlet;
}): Promise<CachedThumbnail> {
  const key = getCredentialCacheKey(params.credential);
  const cached = thumbnailCache.get(key);
  if (cached) return cached;

  const existingPromise = pendingRenders.get(key);
  if (existingPromise) return existingPromise;

  const promise = (async (): Promise<CachedThumbnail> => {
    const { bytes, isUploadedOriginal } = await buildCredentialPdfBytes(params);
    // Pass a fresh copy of the Uint8Array since PDF.js transfers the buffer to its worker
    const loadingTask = pdfjsLib.getDocument({
      data: bytes.slice(),
      useSystemFonts: true,
    });
    const pdfDoc = await loadingTask.promise;
    try {
      const page = await pdfDoc.getPage(1);
      const baseViewport = page.getViewport({ scale: 1 });
      const targetRenderWidth = 300;
      const scale = targetRenderWidth / Math.max(1, baseViewport.width);
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({
        canvasContext: ctx,
        canvas,
        viewport,
      }).promise;

      const result: CachedThumbnail = {
        dataUrl: canvas.toDataURL('image/png'),
        pageCount: pdfDoc.numPages,
        isUploadedOriginal,
      };
      thumbnailCache.set(key, result);
      return result;
    } finally {
      await loadingTask.destroy();
    }
  })();

  pendingRenders.set(key, promise);
  try {
    return await promise;
  } finally {
    pendingRenders.delete(key);
  }
}

/**
 * Renders Page 1 of any PDF Blob (such as the generated A4 Tax Invoice PDF) into a crisp
 * high-resolution PNG Blob so POS cashiers can paste (Ctrl+V) the exact A4 Bill directly
 * into WhatsApp Desktop's attachment preview screen.
 */
export async function renderPdfBlobFirstPageToPngBlob(
  pdfBlob: Blob,
  targetWidth = 1240
): Promise<Blob> {
  const bytes = new Uint8Array(await pdfBlob.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({
    data: bytes,
    useSystemFonts: true,
  });
  const pdfDoc = await loadingTask.promise;
  try {
    const page = await pdfDoc.getPage(1);
    const baseViewport = page.getViewport({ scale: 1 });
    const scale = targetWidth / Math.max(1, baseViewport.width);
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvasContext: ctx,
      canvas,
      viewport,
    }).promise;

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((blob) => resolve(blob), 'image/png', 1)
    );
    if (!pngBlob) throw new Error('Unable to encode A4 bill preview image');
    return pngBlob;
  } finally {
    await loadingTask.destroy();
  }
}

