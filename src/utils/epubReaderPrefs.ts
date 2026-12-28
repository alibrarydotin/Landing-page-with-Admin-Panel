export type EpubFontFamilyId =
  | 'merriweather'
  | 'lora'
  | 'georgia'
  | 'inter'
  | 'plus-jakarta'
  | 'system'
  | 'noto-devanagari'
  | 'poppins';

export type EpubLineHeightId = 'compact' | 'comfortable' | 'spacious';

export type EpubThemeId = 'paper' | 'sepia' | 'mist' | 'dark' | 'midnight';

export type EpubHighlightColor = 'yellow' | 'green' | 'pink';

export interface EpubReaderPreferences {
  fontFamily: EpubFontFamilyId;
  fontSize: number; // 14 to 28
  lineHeight: EpubLineHeightId;
  theme: EpubThemeId;
  lockAsDefault: boolean;
  centerSpineShadow: boolean;
}

export interface EpubHighlightItem {
  id: string;
  cfiRange: string;
  text: string;
  color: EpubHighlightColor;
  chapterTitle: string;
  createdAt: string;
}

export interface EpubFontOption {
  id: EpubFontFamilyId;
  label: string;
  group: 'Editorial Serif' | 'Clean Sans-Serif' | 'Devanagari / Hindi';
  css: string;
}

export const EPUB_FONT_OPTIONS: EpubFontOption[] = [
  {
    id: 'merriweather',
    label: 'Merriweather',
    group: 'Editorial Serif',
    css: "'Merriweather', Georgia, serif",
  },
  {
    id: 'lora',
    label: 'Lora',
    group: 'Editorial Serif',
    css: "'Lora', Georgia, serif",
  },
  {
    id: 'georgia',
    label: 'Georgia',
    group: 'Editorial Serif',
    css: 'Georgia, Cambria, serif',
  },
  {
    id: 'inter',
    label: 'Inter',
    group: 'Clean Sans-Serif',
    css: "'Inter', system-ui, sans-serif",
  },
  {
    id: 'plus-jakarta',
    label: 'Plus Jakarta',
    group: 'Clean Sans-Serif',
    css: "'Plus Jakarta Sans', system-ui, sans-serif",
  },
  {
    id: 'system',
    label: 'System UI',
    group: 'Clean Sans-Serif',
    css: 'system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
  },
  {
    id: 'noto-devanagari',
    label: 'Noto Devanagari',
    group: 'Devanagari / Hindi',
    css: "'Noto Serif Devanagari', 'Lora', serif",
  },
  {
    id: 'poppins',
    label: 'Poppins',
    group: 'Devanagari / Hindi',
    css: "'Poppins', 'Inter', sans-serif",
  },
];

export const EPUB_LINE_HEIGHTS: Record<EpubLineHeightId, { label: string; value: number }> = {
  compact: { label: 'Compact', value: 1.42 },
  comfortable: { label: 'Comfortable', value: 1.68 },
  spacious: { label: 'Spacious', value: 1.92 },
};

export interface EpubThemeOption {
  id: EpubThemeId;
  label: string;
  bg: string;
  pageBg: string;
  text: string;
  muted: string;
  border: string;
  chromeBg: string;
  isDark: boolean;
}

export const EPUB_THEMES: EpubThemeOption[] = [
  {
    id: 'paper',
    label: 'Paper White',
    bg: '#f2eee7',
    pageBg: '#ffffff',
    text: '#1c1917',
    muted: '#6b645c',
    border: '#ddd6ca',
    chromeBg: 'rgba(255, 255, 255, 0.94)',
    isDark: false,
  },
  {
    id: 'sepia',
    label: 'Warm Sepia',
    bg: '#e9dfd0',
    pageBg: '#f5efe2',
    text: '#2d241c',
    muted: '#73604e',
    border: '#d6c6ae',
    chromeBg: 'rgba(245, 239, 226, 0.94)',
    isDark: false,
  },
  {
    id: 'mist',
    label: 'Soft Mist',
    bg: '#d7dbe0',
    pageBg: '#e5e7eb',
    text: '#1f2937',
    muted: '#4b5563',
    border: '#c5cbd3',
    chromeBg: 'rgba(229, 231, 235, 0.94)',
    isDark: false,
  },
  {
    id: 'dark',
    label: 'Classic Dark',
    bg: '#181a20',
    pageBg: '#24262e',
    text: '#e6e4df',
    muted: '#9ea3b0',
    border: 'rgba(255,255,255,0.1)',
    chromeBg: 'rgba(26, 28, 34, 0.94)',
    isDark: true,
  },
  {
    id: 'midnight',
    label: 'Midnight OLED',
    bg: '#050608',
    pageBg: '#0f1115',
    text: '#dcdad5',
    muted: '#8b92a1',
    border: 'rgba(255,255,255,0.09)',
    chromeBg: 'rgba(12, 14, 18, 0.95)',
    isDark: true,
  },
];

export const HIGHLIGHT_COLOR_STYLES: Record<
  EpubHighlightColor,
  { label: string; fill: string; swatch: string }
> = {
  yellow: { label: 'Yellow', fill: 'rgba(253, 224, 71, 0.42)', swatch: '#facc15' },
  green: { label: 'Green', fill: 'rgba(134, 239, 172, 0.42)', swatch: '#4ade80' },
  pink: { label: 'Pink', fill: 'rgba(249, 168, 212, 0.44)', swatch: '#f472b6' },
};

export const DEFAULT_EPUB_PREFS: EpubReaderPreferences = {
  fontFamily: 'lora',
  fontSize: 18,
  lineHeight: 'comfortable',
  theme: 'sepia',
  lockAsDefault: true,
  centerSpineShadow: true,
};

const LS_DEFAULT_PREFS_KEY = 'oms_epub_prefs_default_v1';
const LS_BOOK_PREFS_PREFIX = 'oms_epub_prefs_book_v1_';
const LS_BOOK_LOC_PREFIX = 'oms_epub_loc_v1_';
const LS_BOOK_HIGHLIGHTS_PREFIX = 'oms_epub_highlights_v1_';

function sanitizePrefs(raw: Partial<EpubReaderPreferences> | null | undefined): EpubReaderPreferences {
  const fontValid = EPUB_FONT_OPTIONS.some((f) => f.id === raw?.fontFamily);
  const lineValid = raw?.lineHeight === 'compact' || raw?.lineHeight === 'comfortable' || raw?.lineHeight === 'spacious';
  const themeValid = EPUB_THEMES.some((t) => t.id === raw?.theme);
  const size = Number(raw?.fontSize);
  return {
    fontFamily: fontValid ? (raw!.fontFamily as EpubFontFamilyId) : DEFAULT_EPUB_PREFS.fontFamily,
    fontSize: Number.isFinite(size) ? Math.max(14, Math.min(28, Math.round(size))) : DEFAULT_EPUB_PREFS.fontSize,
    lineHeight: lineValid ? (raw!.lineHeight as EpubLineHeightId) : DEFAULT_EPUB_PREFS.lineHeight,
    theme: themeValid ? (raw!.theme as EpubThemeId) : DEFAULT_EPUB_PREFS.theme,
    lockAsDefault: typeof raw?.lockAsDefault === 'boolean' ? raw.lockAsDefault : DEFAULT_EPUB_PREFS.lockAsDefault,
    centerSpineShadow:
      typeof raw?.centerSpineShadow === 'boolean'
        ? raw.centerSpineShadow
        : DEFAULT_EPUB_PREFS.centerSpineShadow,
  };
}

export function readEpubPreferences(bookId: string): EpubReaderPreferences {
  try {
    const defaultRaw = window.localStorage.getItem(LS_DEFAULT_PREFS_KEY);
    const defaultParsed = defaultRaw
      ? sanitizePrefs(JSON.parse(defaultRaw) as Partial<EpubReaderPreferences>)
      : DEFAULT_EPUB_PREFS;

    if (defaultParsed.lockAsDefault) {
      return defaultParsed;
    }

    const bookRaw = window.localStorage.getItem(`${LS_BOOK_PREFS_PREFIX}${bookId}`);
    if (bookRaw) {
      return sanitizePrefs({
        ...(JSON.parse(bookRaw) as Partial<EpubReaderPreferences>),
        lockAsDefault: false,
      });
    }
    return defaultParsed;
  } catch {
    return DEFAULT_EPUB_PREFS;
  }
}

export function saveEpubPreferences(bookId: string, prefs: EpubReaderPreferences): void {
  const clean = sanitizePrefs(prefs);
  try {
    if (clean.lockAsDefault) {
      window.localStorage.setItem(LS_DEFAULT_PREFS_KEY, JSON.stringify(clean));
    } else {
      window.localStorage.setItem(`${LS_BOOK_PREFS_PREFIX}${bookId}`, JSON.stringify(clean));
      window.localStorage.setItem(
        LS_DEFAULT_PREFS_KEY,
        JSON.stringify({ ...clean, lockAsDefault: false })
      );
    }
  } catch {
    // ignore storage quota failures
  }
}

export function readEpubLastLocation(bookId: string): string | null {
  try {
    return window.localStorage.getItem(`${LS_BOOK_LOC_PREFIX}${bookId}`) || null;
  } catch {
    return null;
  }
}

export function saveEpubLastLocation(bookId: string, cfi: string): void {
  try {
    if (cfi) {
      window.localStorage.setItem(`${LS_BOOK_LOC_PREFIX}${bookId}`, cfi);
    }
  } catch {
    // ignore
  }
}

export function readEpubHighlights(bookId: string): EpubHighlightItem[] {
  try {
    const raw = window.localStorage.getItem(`${LS_BOOK_HIGHLIGHTS_PREFIX}${bookId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is EpubHighlightItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as EpubHighlightItem).id === 'string' &&
        typeof (item as EpubHighlightItem).cfiRange === 'string'
    );
  } catch {
    return [];
  }
}

export function saveEpubHighlights(bookId: string, items: EpubHighlightItem[]): void {
  try {
    window.localStorage.setItem(`${LS_BOOK_HIGHLIGHTS_PREFIX}${bookId}`, JSON.stringify(items.slice(0, 250)));
  } catch {
    // ignore
  }
}

export function getEpubFontOption(id: EpubFontFamilyId): EpubFontOption {
  return EPUB_FONT_OPTIONS.find((f) => f.id === id) || EPUB_FONT_OPTIONS[1];
}

export function getEpubThemeOption(id: EpubThemeId): EpubThemeOption {
  return EPUB_THEMES.find((t) => t.id === id) || EPUB_THEMES[1];
}
