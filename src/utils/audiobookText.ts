import type { PDFDocumentProxy } from 'pdfjs-dist';

export interface AudiobookSentenceItem {
  id: string;
  pageNumber: number;
  paragraphIndex: number;
  text: string;
}

export interface ExtractedPageParagraphs {
  pageNumber: number;
  paragraphs: string[];
  rawText: string;
  sentences: AudiobookSentenceItem[];
}

export interface CachedHindiTranslation {
  paragraphs: string[][];
  updatedAt: number;
}

const MAX_CHUNK_CHARS = 210;
const HINDI_CACHE_STORAGE_KEY = 'oms_audiobook_hi_cache_v1';
const MAX_LOCAL_CACHE_ENTRIES = 60;

const memoryHindiCache = new Map<string, CachedHindiTranslation>();
let localCacheLoaded = false;

interface PdfTextItemLike {
  str?: string;
  transform?: number[];
  height?: number;
  width?: number;
  hasEOL?: boolean;
}

/**
 * Reconstruct clean, properly ordered reading lines & paragraphs from PDF.js getTextContent().
 * Respects vertical reading flow (top-to-bottom), horizontal order (left-to-right),
 * merges hyphenated line wraps, and filters stray standalone page numbers.
 */
export async function extractOrderedPageParagraphs(
  pdfDoc: PDFDocumentProxy,
  pageNumber: number
): Promise<ExtractedPageParagraphs> {
  const page = await pdfDoc.getPage(pageNumber);
  const textContent = await page.getTextContent();
  const rawItems = (textContent.items || []) as PdfTextItemLike[];

  const positioned: Array<{
    str: string;
    x: number;
    y: number;
    h: number;
    w: number;
  }> = [];

  for (const item of rawItems) {
    if (typeof item.str !== 'string') continue;
    const cleaned = item.str.replace(/\u0000/g, '').replace(/\s+/g, ' ');
    if (!cleaned.trim()) continue;
    const tr = Array.isArray(item.transform) && item.transform.length >= 6 ? item.transform : [1, 0, 0, 1, 0, 0];
    const x = Number(tr[4]) || 0;
    const y = Number(tr[5]) || 0;
    const h = Math.max(4, Math.abs(Number(item.height) || Math.hypot(tr[2] || 0, tr[3] || 0) || 10));
    const w = Math.max(0, Number(item.width) || 0);
    positioned.push({ str: cleaned, x, y, h, w });
  }

  if (positioned.length === 0) {
    return { pageNumber, paragraphs: [], rawText: '', sentences: [] };
  }

  // Group into visual lines by baseline Y proximity
  interface LineBucket {
    y: number;
    height: number;
    items: typeof positioned;
  }

  positioned.sort((a, b) => {
    const dy = b.y - a.y;
    if (Math.abs(dy) > Math.max(a.h, b.h) * 0.45) return dy;
    return a.x - b.x;
  });

  const lines: LineBucket[] = [];
  for (const item of positioned) {
    let matched: LineBucket | null = null;
    for (let i = lines.length - 1; i >= Math.max(0, lines.length - 6); i -= 1) {
      const candidate = lines[i];
      const tol = Math.max(candidate.height, item.h) * 0.48;
      if (Math.abs(candidate.y - item.y) <= tol) {
        matched = candidate;
        break;
      }
    }
    if (matched) {
      matched.items.push(item);
      matched.height = Math.max(matched.height, item.h);
      matched.y = (matched.y * (matched.items.length - 1) + item.y) / matched.items.length;
    } else {
      lines.push({ y: item.y, height: item.h, items: [item] });
    }
  }

  // Sort lines strictly top-to-bottom, and items inside each line left-to-right
  lines.sort((a, b) => b.y - a.y);

  const builtLines: Array<{ text: string; y: number; h: number }> = [];
  for (const line of lines) {
    line.items.sort((a, b) => a.x - b.x);
    let text = '';
    for (let i = 0; i < line.items.length; i += 1) {
      const cur = line.items[i];
      const piece = cur.str.trim();
      if (!piece) continue;
      if (!text) {
        text = piece;
        continue;
      }
      const prev = line.items[i - 1];
      const gap = cur.x - (prev.x + prev.w);
      const needsSpace = gap > Math.min(prev.h, cur.h) * 0.12 && !text.endsWith(' ') && !/^[,.;:!?%)]/.test(piece);
      text += (needsSpace ? ' ' : gap > 0.5 && !/^[,.;:!?%)]/.test(piece) ? ' ' : '') + piece;
    }

    const normalized = text.replace(/\s+/g, ' ').trim();
    if (!normalized) continue;

    // Skip stray standalone page numbers at very top/bottom margins
    if (/^\d{1,4}$/.test(normalized)) continue;
    if (/^page\s+\d{1,4}(\s+of\s+\d{1,4})?$/i.test(normalized)) continue;

    builtLines.push({ text: normalized, y: line.y, h: line.height });
  }

  if (builtLines.length === 0) {
    return { pageNumber, paragraphs: [], rawText: '', sentences: [] };
  }

  // Estimate typical line spacing so larger vertical gaps start new paragraphs
  const gaps: number[] = [];
  for (let i = 1; i < builtLines.length; i += 1) {
    const gap = builtLines[i - 1].y - builtLines[i].y;
    if (gap > 2 && gap < 100) gaps.push(gap);
  }
  gaps.sort((a, b) => a - b);
  const medianGap = gaps.length > 0 ? gaps[Math.floor(gaps.length / 2)] : 14;

  const paragraphs: string[] = [];
  let current = '';

  const flushParagraph = () => {
    const trimmed = current.replace(/\s+/g, ' ').trim();
    if (trimmed) paragraphs.push(trimmed);
    current = '';
  };

  for (let i = 0; i < builtLines.length; i += 1) {
    const line = builtLines[i];
    const prev = i > 0 ? builtLines[i - 1] : null;
    const isListBullet = /^([•●◦▪▸\-*]|\d+[.)])\s+/.test(line.text);
    const vGap = prev ? prev.y - line.y : 0;
    const bigVerticalBreak = prev !== null && vGap > Math.max(medianGap * 1.48, Math.max(prev.h, line.h) * 1.85);
    const fontShift = prev !== null && Math.abs(line.h - prev.h) > Math.max(2.5, Math.min(line.h, prev.h) * 0.28);

    if (prev && (bigVerticalBreak || fontShift || isListBullet)) {
      flushParagraph();
    }

    if (!current) {
      current = line.text;
    } else if (current.endsWith('-') && !current.endsWith(' -') && /^[a-z]/.test(line.text)) {
      // Repair hyphenated line breaks: "ingre-" + "dients" -> "ingredients"
      current = current.slice(0, -1) + line.text;
    } else {
      current = `${current} ${line.text}`;
    }
  }
  flushParagraph();

  // Cap overly long text blobs safely for API translation limits
  const cappedParagraphs: string[] = [];
  let runningChars = 0;
  for (const para of paragraphs) {
    if (cappedParagraphs.length >= 75 || runningChars >= 11500) break;
    const cleanPara = para.replace(/[•●◦▪▸]/g, '').replace(/\s+/g, ' ').trim();
    if (!cleanPara) continue;
    const slice =
      runningChars + cleanPara.length > 11500
        ? cleanPara.slice(0, Math.max(0, 11500 - runningChars)).trim()
        : cleanPara;
    if (!slice) continue;
    cappedParagraphs.push(slice);
    runningChars += slice.length;
  }

  const sentences = buildSentenceItemsFromParagraphs(pageNumber, cappedParagraphs);
  return {
    pageNumber,
    paragraphs: cappedParagraphs,
    rawText: cappedParagraphs.join('\n\n'),
    sentences,
  };
}

/**
 * Splits a paragraph cleanly into speakable sentence chunks (handles English `.?!` and Hindi `।?!`)
 * and breaks overly long clauses gently at commas/semicolons so browser speechSynthesis never cuts off.
 */
export function splitIntoSpeakableSentences(text: string): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];

  // Split on sentence endings (English period/question/exclamation + Hindi danda ।)
  const rawParts = cleaned
    .split(/(?<=[।?!.])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const part of rawParts) {
    if (part.length <= MAX_CHUNK_CHARS) {
      chunks.push(part);
      continue;
    }

    // Break overly long sentences at natural pause punctuation (commas, semicolons, colons, dashes)
    const clauses = part
      .split(/(?<=[,;:\u2014-])\s+/)
      .map((c) => c.trim())
      .filter(Boolean);

    let buffer = '';
    for (const clause of clauses) {
      if (!buffer) {
        if (clause.length <= MAX_CHUNK_CHARS) {
          buffer = clause;
        } else {
          // Last-resort split on word boundaries
          const words = clause.split(/\s+/);
          let wBuf = '';
          for (const w of words) {
            if (wBuf && wBuf.length + w.length + 1 > MAX_CHUNK_CHARS) {
              chunks.push(wBuf);
              wBuf = w;
            } else {
              wBuf = wBuf ? `${wBuf} ${w}` : w;
            }
          }
          buffer = wBuf;
        }
      } else if (buffer.length + clause.length + 1 <= MAX_CHUNK_CHARS) {
        buffer = `${buffer} ${clause}`;
      } else {
        chunks.push(buffer);
        buffer = clause;
      }
    }
    if (buffer) chunks.push(buffer);
  }

  return chunks.filter(Boolean);
}

export function buildSentenceItemsFromParagraphs(
  pageNumber: number,
  paragraphs: string[] | string[][]
): AudiobookSentenceItem[] {
  const out: AudiobookSentenceItem[] = [];
  paragraphs.forEach((para, pIdx) => {
    const rawSents = Array.isArray(para)
      ? para.flatMap((s) => splitIntoSpeakableSentences(s))
      : splitIntoSpeakableSentences(para);

    rawSents.forEach((text, sIdx) => {
      out.push({
        id: `p${pageNumber}-par${pIdx}-s${sIdx}`,
        pageNumber,
        paragraphIndex: pIdx,
        text,
      });
    });
  });
  return out;
}

function hydrateLocalHindiCache(): void {
  if (localCacheLoaded) return;
  localCacheLoaded = true;
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(HINDI_CACHE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, CachedHindiTranslation>;
    if (!parsed || typeof parsed !== 'object') return;
    const entries = Object.entries(parsed)
      .filter(([, val]) => Array.isArray(val?.paragraphs) && val.paragraphs.length > 0)
      .sort((a, b) => (a[1].updatedAt || 0) - (b[1].updatedAt || 0));
    for (const [k, v] of entries.slice(-MAX_LOCAL_CACHE_ENTRIES)) {
      memoryHindiCache.set(k, v);
    }
  } catch {
    // ignore corrupt localStorage
  }
}

function persistLocalHindiCache(): void {
  if (typeof window === 'undefined') return;
  try {
    const obj: Record<string, CachedHindiTranslation> = {};
    const entries = Array.from(memoryHindiCache.entries()).slice(-MAX_LOCAL_CACHE_ENTRIES);
    for (const [k, v] of entries) {
      obj[k] = v;
    }
    window.localStorage.setItem(HINDI_CACHE_STORAGE_KEY, JSON.stringify(obj));
  } catch {
    // ignore storage quota limits
  }
}

export function getHindiCacheKey(bookId: string, pageNumber: number): string {
  return `${bookId}::p${pageNumber}`;
}

export function readCachedHindiPage(bookId: string, pageNumber: number): CachedHindiTranslation | null {
  hydrateLocalHindiCache();
  const key = getHindiCacheKey(bookId, pageNumber);
  const hit = memoryHindiCache.get(key);
  if (!hit) return null;
  // Refresh LRU order
  memoryHindiCache.delete(key);
  memoryHindiCache.set(key, hit);
  return hit;
}

export function saveCachedHindiPage(
  bookId: string,
  pageNumber: number,
  paragraphs: string[][]
): void {
  hydrateLocalHindiCache();
  const key = getHindiCacheKey(bookId, pageNumber);
  memoryHindiCache.set(key, { paragraphs, updatedAt: Date.now() });
  while (memoryHindiCache.size > MAX_LOCAL_CACHE_ENTRIES) {
    const oldest = memoryHindiCache.keys().next().value;
    if (!oldest) break;
    memoryHindiCache.delete(oldest);
  }
  persistLocalHindiCache();
}
