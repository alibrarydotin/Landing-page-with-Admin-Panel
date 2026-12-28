import ePub from 'epubjs';

export interface EpubBrochureAnalysis {
  extractedTitle: string;
  titleSource: 'metadata' | 'filename';
  author: string;
  description: string;
  chapterCount: number;
  coverThumbnailUrl: string;
  chaptersPreview: Array<{ label: string; href: string }>;
}

function prettifyEpubFilename(fileName: string): string {
  const base = fileName
    .replace(/\.epub$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!base) return 'Untitled eBook';
  return base
    .split(' ')
    .map((word) => {
      if (word.length <= 2) return word.toLowerCase();
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ')
    .replace(/^./, (c) => c.toUpperCase())
    .slice(0, 160);
}

function stripHtmlTags(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

async function compressCoverUrlToDataUrl(coverUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(''), 6000);
    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const maxW = 540;
        const maxH = 760;
        const natW = img.naturalWidth || 400;
        const natH = img.naturalHeight || 560;
        const scale = Math.min(1, maxW / natW, maxH / natH);
        const w = Math.max(120, Math.round(natW * scale));
        const h = Math.max(160, Math.round(natH * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve('');
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        let quality = 0.84;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > 155_000 && quality > 0.45) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        resolve(dataUrl.length <= 190_000 ? dataUrl : '');
      } catch {
        resolve('');
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve('');
    };
    img.src = coverUrl;
  });
}

/**
 * Parses an EPUB file in-browser via `epubjs` to auto-extract title, author,
 * description, chapter/spine count, TOC preview, and embedded cover image thumbnail.
 */
export async function analyzeBrochureEpubFile(file: File): Promise<EpubBrochureAnalysis> {
  const buffer = await file.arrayBuffer();
  const book = ePub(buffer);
  let objectCoverUrl: string | null = null;

  try {
    await book.ready;

    const meta = await book.loaded.metadata.catch(() => ({
      title: '',
      creator: '',
      description: '',
    }));

    const nav = await book.loaded.navigation.catch(() => null);
    const spineItems =
      (book.spine as unknown as { spineItems?: Array<unknown>; length?: number })?.spineItems || [];
    const tocList = Array.isArray(nav?.toc) ? nav.toc : [];
    const chapterCount = Math.max(
      1,
      spineItems.length ||
        (typeof (book.spine as unknown as { length?: number })?.length === 'number'
          ? ((book.spine as unknown as { length?: number }).length as number)
          : 0) ||
        tocList.length ||
        1
    );

    const rawTitle = stripHtmlTags(String(meta?.title || '')).slice(0, 160);
    const extractedTitle = rawTitle || prettifyEpubFilename(file.name);
    const titleSource: 'metadata' | 'filename' = rawTitle ? 'metadata' : 'filename';

    const author = stripHtmlTags(String(meta?.creator || '')).slice(0, 160);
    const description = stripHtmlTags(String(meta?.description || '')).slice(0, 1200);

    let coverThumbnailUrl = '';
    try {
      const resolvedCover = await book.coverUrl();
      if (resolvedCover) {
        objectCoverUrl = resolvedCover.startsWith('blob:') ? resolvedCover : null;
        coverThumbnailUrl = await compressCoverUrlToDataUrl(resolvedCover);
      }
    } catch {
      coverThumbnailUrl = '';
    }

    const chaptersPreview = tocList.slice(0, 12).map((item) => ({
      label: stripHtmlTags(item.label || 'Chapter'),
      href: item.href || '',
    }));

    return {
      extractedTitle,
      titleSource,
      author,
      description,
      chapterCount,
      coverThumbnailUrl,
      chaptersPreview,
    };
  } finally {
    if (objectCoverUrl) {
      try {
        URL.revokeObjectURL(objectCoverUrl);
      } catch {
        // ignore
      }
    }
    try {
      book.destroy();
    } catch {
      // ignore
    }
  }
}

export function isEpubFile(file: File): boolean {
  const name = file.name.toLowerCase();
  return name.endsWith('.epub') || file.type === 'application/epub+zip';
}
