import { pdfjsLib } from './pdfCanvasRenderer';

export interface AnalyzedBrochurePdf {
  totalPages: number;
  coverThumbnailUrl: string;
  isLinearized: boolean;
  extractedTitle: string;
  titleSource: 'metadata' | 'filename';
}

const GENERIC_TITLE_PATTERNS = [
  /^untitled(\s*\d*)?$/i,
  /^document(\s*\d*)?$/i,
  /^new\s+document(\s*\d*)?$/i,
  /^microsoft\s+word\b/i,
  /^powerpoint\s+presentation\b/i,
  /^presentation(\s*\d*)?$/i,
  /^adobe\s+(acrobat|illustrator|indesign|photoshop)\b/i,
  /^pdf\s+document$/i,
  /^slide\s*\d*$/i,
  /^print$/i,
  /^output$/i,
  /^export$/i,
  /^[0-9a-f]{8,}$/i,
  /^[0-9\-_\s.]+$/,
];

/**
 * Converts a filename like "summer-catalog-2026.pdf" into "Summer Catalog 2026".
 */
export function formatFilenameToTitle(fileName: string): string {
  const withoutExt = fileName.replace(/\.pdf$/i, '');
  const spaced = withoutExt
    .replace(/[_\-.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!spaced) return 'Untitled Brochure';

  return spaced
    .split(' ')
    .map((word) => {
      if (word.length <= 1) return word.toUpperCase();
      // Preserve common acronyms like PDF, Q4, FAQ, VIP, B2B
      if (/^[A-Z0-9]{2,5}$/.test(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

function isGenericPdfTitle(raw: string | undefined): boolean {
  if (!raw) return true;
  const trimmed = raw.replace(/\s+/g, ' ').trim();
  if (trimmed.length < 3) return true;
  if (/\.pdf$/i.test(trimmed)) return true;
  return GENERIC_TITLE_PATTERNS.some((rx) => rx.test(trimmed));
}

/**
 * Inspects the first 1024 bytes of a PDF File header for the `/Linearized`
 * dictionary flag (Fast Web View) enabling instant HTTP Byte-Range streaming.
 */
export async function checkPdfLinearization(file: File): Promise<boolean> {
  try {
    const slice = file.slice(0, 1024);
    const buffer = await slice.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let header = '';
    for (let i = 0; i < bytes.length; i++) {
      header += String.fromCharCode(bytes[i]);
    }
    return /\/Linearized\b/.test(header);
  } catch {
    return false;
  }
}

/**
 * Inspects a local PDF File in the browser using pdfjs-dist:
 * 1. Linearization check (first 1024 bytes for /Linearized)
 * 2. Auto-extract Title from PDF metadata (falling back to cleanly formatted filename)
 * 3. Auto-detect exact totalPages (pdf.numPages)
 * 4. Render Page 1 into a crisp, Firestore-safe cover thumbnail
 */
export async function analyzeBrochurePdfFile(file: File): Promise<AnalyzedBrochurePdf> {
  const [isLinearized, buffer] = await Promise.all([
    checkPdfLinearization(file),
    file.arrayBuffer(),
  ]);
  const bytes = new Uint8Array(buffer);
  const loadingTask = pdfjsLib.getDocument({
    data: bytes,
    useSystemFonts: true,
  });
  const pdfDoc = await loadingTask.promise;

  try {
    const totalPages = Math.max(1, pdfDoc.numPages || 1);

    // Extract internal PDF Title metadata when meaningful
    let extractedTitle = formatFilenameToTitle(file.name);
    let titleSource: 'metadata' | 'filename' = 'filename';
    try {
      const metadata = await pdfDoc.getMetadata();
      const info = metadata?.info as { Title?: unknown } | undefined;
      const metaTitle = typeof info?.Title === 'string' ? info.Title.replace(/\s+/g, ' ').trim() : '';
      if (metaTitle && !isGenericPdfTitle(metaTitle)) {
        extractedTitle = metaTitle.slice(0, 160);
        titleSource = 'metadata';
      }
    } catch {
      // Fallback cleanly to formatted filename
    }

    const page = await pdfDoc.getPage(1);
    const baseViewport = page.getViewport({ scale: 1 });
    const targetWidth = 640;
    const scale = targetWidth / Math.max(1, baseViewport.width);
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { totalPages, coverThumbnailUrl: '', isLinearized, extractedTitle, titleSource };
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvasContext: ctx,
      canvas,
      viewport,
    }).promise;

    let dataUrl = canvas.toDataURL('image/webp', 0.84);
    if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 175000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    }
    if (dataUrl.length > 185000) {
      const midCanvas = document.createElement('canvas');
      const ratio = 460 / Math.max(1, canvas.width);
      midCanvas.width = 460;
      midCanvas.height = Math.max(1, Math.round(canvas.height * ratio));
      const mCtx = midCanvas.getContext('2d');
      if (mCtx) {
        mCtx.fillStyle = '#FFFFFF';
        mCtx.fillRect(0, 0, midCanvas.width, midCanvas.height);
        mCtx.drawImage(canvas, 0, 0, midCanvas.width, midCanvas.height);
        dataUrl = midCanvas.toDataURL('image/webp', 0.8);
        if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 185000) {
          dataUrl = midCanvas.toDataURL('image/jpeg', 0.76);
        }
      }
    }
    if (dataUrl.length > 190000) {
      const smallCanvas = document.createElement('canvas');
      const ratio = 340 / Math.max(1, canvas.width);
      smallCanvas.width = 340;
      smallCanvas.height = Math.max(1, Math.round(canvas.height * ratio));
      const sCtx = smallCanvas.getContext('2d');
      if (sCtx) {
        sCtx.fillStyle = '#FFFFFF';
        sCtx.fillRect(0, 0, smallCanvas.width, smallCanvas.height);
        sCtx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
        dataUrl = smallCanvas.toDataURL('image/jpeg', 0.72);
      }
    }

    return {
      totalPages,
      coverThumbnailUrl: dataUrl.length <= 190000 ? dataUrl : '',
      isLinearized,
      extractedTitle,
      titleSource,
    };
  } finally {
    await loadingTask.destroy();
  }
}

/**
 * Compresses a user-selected custom cover image into a crisp Firestore-safe data URL.
 */
export async function compressCoverImageFile(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read selected cover image.'));
      el.src = objectUrl;
    });

    const maxW = 560;
    const scale = Math.min(1, maxW / Math.max(1, img.naturalWidth || img.width));
    const width = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    let dataUrl = canvas.toDataURL('image/webp', 0.82);
    if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 170000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    }
    if (dataUrl.length > 190000) {
      throw new Error('Cover image is too large even after compression. Choose a simpler image.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
