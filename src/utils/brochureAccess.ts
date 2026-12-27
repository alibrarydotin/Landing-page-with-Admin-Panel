import { type BrochureRecord, getEffectiveAccessType } from '../types/brochure';

export type BrochurePageAccess = 'free' | 'blur' | 'hard-locked';

/**
 * Parses comma-separated page ranges such as "1-4, 12, 20-21" into a sorted Set of 1-based page numbers.
 */
export function parsePageRanges(raw: string | undefined, maxPages = 2000): Set<number> {
  const result = new Set<number>();
  if (!raw || !raw.trim()) return result;

  const limit = Math.max(1, Math.min(2000, Math.floor(maxPages)));
  const parts = raw.split(/[,;\s]+/).map((p) => p.trim()).filter(Boolean);

  for (const part of parts) {
    const rangeMatch = part.match(/^(\d+)\s*[-–—]\s*(\d+)$/);
    if (rangeMatch) {
      const a = Math.max(1, Math.min(limit, Number(rangeMatch[1])));
      const b = Math.max(1, Math.min(limit, Number(rangeMatch[2])));
      const start = Math.min(a, b);
      const end = Math.max(a, b);
      for (let p = start; p <= end; p++) {
        result.add(p);
      }
      continue;
    }
    const singleMatch = part.match(/^(\d+)$/);
    if (singleMatch) {
      const n = Number(singleMatch[1]);
      if (n >= 1 && n <= limit) result.add(n);
    }
  }
  return result;
}

export function formatPageSetSummary(pages: Set<number>, maxChips = 8): string {
  if (pages.size === 0) return 'None';
  const sorted = Array.from(pages).sort((a, b) => a - b);
  const ranges: string[] = [];
  let start = sorted[0];
  let prev = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i];
    if (cur === prev + 1) {
      prev = cur;
    } else {
      ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
      start = cur;
      prev = cur;
    }
  }
  ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
  if (ranges.length <= maxChips) return ranges.join(', ');
  return `${ranges.slice(0, maxChips).join(', ')} +${ranges.length - maxChips} more`;
}

/**
 * Resolves exact access policy for a 1-based page number.
 * - Admin full view bypasses preview/blur/lock restrictions.
 * - FREE tier: all pages are crisp vector quality.
 * - PAID tier:
 *   - Hard lock (`hardLockAfterPage > 0`) completely prevents byte-range fetching beyond that page.
 *   - Explicit `blurTeaserPages` always render at ultra-low 0.12 scale blurred canvas.
 *   - If `freePreviewRanges` is non-empty, only listed pages stay sharp; other pages blur.
 *   - If a PAID doc has no explicit rules configured yet, only page 1 (cover) stays sharp and all others blur.
 */
export function resolveBrochurePageAccess(
  brochure: Pick<
    BrochureRecord,
    'accessType' | 'totalPages' | 'freePreviewRanges' | 'blurTeaserPages' | 'hardLockAfterPage'
  >,
  pageNumber: number,
  isAdminFullView: boolean
): BrochurePageAccess {
  if (isAdminFullView) return 'free';

  const tier = getEffectiveAccessType(brochure);
  if (tier === 'FREE') {
    return 'free';
  }

  const hardLock = Number(brochure.hardLockAfterPage) || 0;
  if (hardLock > 0 && pageNumber > hardLock) {
    return 'hard-locked';
  }

  const blurSet = parsePageRanges(brochure.blurTeaserPages, brochure.totalPages || 2000);
  if (blurSet.has(pageNumber)) {
    return 'blur';
  }

  const freeSet = parsePageRanges(brochure.freePreviewRanges, brochure.totalPages || 2000);
  if (freeSet.size > 0) {
    return freeSet.has(pageNumber) ? 'free' : 'blur';
  }

  // PAID with no explicit freePreviewRanges/blurTeaserPages/hardLock: protect interior pages by default
  if (blurSet.size === 0 && hardLock === 0) {
    return pageNumber === 1 ? 'free' : 'blur';
  }

  return 'free';
}

export interface ReaderBackdropPreset {
  id: string;
  label: string;
  color: string;
  isLight: boolean;
}

export const READER_BACKDROP_PRESETS: ReaderBackdropPreset[] = [
  { id: 'classic-dark', label: 'Classic Dark', color: '#24262e', isLight: false },
  { id: 'warm-ivory', label: 'Warm Ivory', color: '#f5f2eb', isLight: true },
  { id: 'soft-mist', label: 'Soft Mist', color: '#e5e7eb', isLight: true },
  { id: 'midnight-black', label: 'Midnight Black', color: '#0f1115', isLight: false },
  { id: 'espresso-charcoal', label: 'Deep Umber', color: '#1f1916', isLight: false },
];

export const READER_BG_COLOR_KEY = 'reader_bg_color';
export const READER_BG_LOCKED_KEY = 'reader_bg_locked';
export const DEFAULT_READER_BG_COLOR = '#24262e';

export function isValidHexColor(value: string | null | undefined): value is string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

export function isLightHexColor(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62;
}

export function loadReaderBackdropPrefs(): { color: string; locked: boolean } {
  if (typeof window === 'undefined') {
    return { color: DEFAULT_READER_BG_COLOR, locked: false };
  }
  try {
    const locked = window.localStorage.getItem(READER_BG_LOCKED_KEY) === 'true';
    const storedColor = window.localStorage.getItem(READER_BG_COLOR_KEY);
    if (locked && isValidHexColor(storedColor)) {
      return { color: storedColor.toLowerCase(), locked: true };
    }
  } catch {
    // ignore storage errors
  }
  return { color: DEFAULT_READER_BG_COLOR, locked: false };
}

export function saveReaderBackdropPrefs(color: string, locked: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (locked && isValidHexColor(color)) {
      window.localStorage.setItem(READER_BG_COLOR_KEY, color.toLowerCase());
      window.localStorage.setItem(READER_BG_LOCKED_KEY, 'true');
    } else {
      window.localStorage.setItem(READER_BG_LOCKED_KEY, 'false');
    }
  } catch {
    // ignore storage errors
  }
}
