import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import ePub, { type Book, type NavItem, type Rendition } from 'epubjs';
import {
  AlertCircle,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Headphones,
  Highlighter,
  List,
  Lock,
  Maximize2,
  Minimize2,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  type BrochureRecord,
  getEffectiveAccessType,
} from '../../types/brochure';
import { parsePageRanges } from '../../utils/brochureAccess';
import {
  exitDocumentFullscreen,
  getFullscreenElement,
  requestElementFullscreen,
  useBodyScrollLock,
} from '../../utils/readerFullscreen';
import {
  EPUB_FONT_OPTIONS,
  EPUB_LINE_HEIGHTS,
  EPUB_THEMES,
  type EpubHighlightColor,
  type EpubHighlightItem,
  type EpubLineHeightId,
  type EpubReaderPreferences,
  HIGHLIGHT_COLOR_STYLES,
  getEpubFontOption,
  getEpubThemeOption,
  readEpubHighlights,
  readEpubLastLocation,
  readEpubPreferences,
  saveEpubHighlights,
  saveEpubLastLocation,
  saveEpubPreferences,
} from '../../utils/epubReaderPrefs';
import { AudioBookMiniPlayer } from './AudioBookMiniPlayer';

interface EpubBookReaderProps {
  brochure: BrochureRecord;
  localFile?: File | null;
  initialPage?: number;
  allowAdminBypass?: boolean;
  visitorLabel?: string;
  onPageChange?: (page: number, totalPages: number) => void;
  onClose: () => void;
  onContactUnlock?: () => void;
}

interface SearchHit {
  cfi: string;
  excerpt: string;
  chapterTitle: string;
  spineIndex: number;
}

interface PendingSelection {
  cfiRange: string;
  text: string;
}

interface SpineLikeItem {
  index: number;
  href: string;
  load?: (fn: unknown) => Promise<Document>;
  find?: (query: string) => Array<{ cfi: string; excerpt: string }>;
  unload?: () => void;
}

const LANDSCAPE_COLUMN_GAP = 48;
const PORTRAIT_COLUMN_GAP = 20;
const TURN_DURATION_MS = 500;
const TURN_FLIP_MIDPOINT_MS = 145;

function detectLandscapeViewport(): boolean {
  if (typeof window === 'undefined') return true;
  return window.innerWidth >= window.innerHeight;
}

function flattenToc(items: NavItem[], depth = 0): Array<{ item: NavItem; depth: number }> {
  const result: Array<{ item: NavItem; depth: number }> = [];
  for (const it of items) {
    result.push({ item: it, depth });
    if (Array.isArray(it.subitems) && it.subitems.length > 0) {
      result.push(...flattenToc(it.subitems, depth + 1));
    }
  }
  return result;
}

function normalizeHref(href: string): string {
  return (href || '').split('#')[0].replace(/^\.\//, '').toLowerCase();
}

function buildEditorialThemeRules(
  prefs: EpubReaderPreferences,
  isLandscape: boolean
): Record<string, Record<string, string>> {
  const theme = getEpubThemeOption(prefs.theme);
  const font = getEpubFontOption(prefs.fontFamily);
  const lh = EPUB_LINE_HEIGHTS[prefs.lineHeight].value;

  return {
    html: {
      background: `${theme.pageBg} !important`,
      color: `${theme.text} !important`,
      overflow: 'hidden !important',
      'box-sizing': 'border-box !important',
      'margin': '0 !important',
      'padding': '0 !important',
    },
    body: {
      background: `${theme.pageBg} !important`,
      color: `${theme.text} !important`,
      'font-family': `${font.css} !important`,
      'font-size': `${prefs.fontSize}px !important`,
      'line-height': `${lh} !important`,
      'box-sizing': 'border-box !important',
      'column-fill': 'auto !important',
      '-webkit-column-fill': 'auto !important',
      'padding-top': isLandscape ? '22px !important' : '24px !important',
      'padding-bottom': isLandscape ? '24px !important' : '24px !important',
      'padding-left': isLandscape ? '28px !important' : '20px !important',
      'padding-right': isLandscape ? '28px !important' : '20px !important',
      'text-rendering': 'optimizeLegibility',
      'overflow-wrap': 'break-word !important',
      'word-break': 'normal !important',
    },
    'p, li, div, span, blockquote, td, th, dd, dt': {
      color: `${theme.text} !important`,
      'font-family': `${font.css} !important`,
      'line-height': `${lh} !important`,
    },
    p: {
      'margin-top': '0 !important',
      'margin-bottom': '0.78em !important',
      'orphans': '2 !important',
      'widows': '2 !important',
    },
    'h1, h2, h3, h4, h5, h6': {
      color: `${theme.text} !important`,
      'font-family': `${font.css} !important`,
      'line-height': '1.26 !important',
      'break-after': 'avoid !important',
      'page-break-after': 'avoid !important',
      'break-inside': 'avoid !important',
      'page-break-inside': 'avoid !important',
      'margin-top': '0.65em !important',
      'margin-bottom': '0.45em !important',
    },
    'ul, ol': {
      'padding-left': '1.35em !important',
      'margin-top': '0.25em !important',
      'margin-bottom': '0.8em !important',
    },
    li: {
      'margin-bottom': '0.35em !important',
      'break-inside': 'avoid !important',
      'page-break-inside': 'avoid !important',
    },
    'blockquote, figure, pre, table, tr': {
      'break-inside': 'avoid !important',
      'page-break-inside': 'avoid !important',
    },
    img: {
      'max-width': '100% !important',
      'max-height': '75vh !important',
      'width': 'auto !important',
      'height': 'auto !important',
      'object-fit': 'contain !important',
      'display': 'block !important',
      'margin': '0.65em auto !important',
      'break-inside': 'avoid !important',
      'page-break-inside': 'avoid !important',
    },
    svg: {
      'max-width': '100% !important',
      'max-height': '75vh !important',
      'break-inside': 'avoid !important',
    },
    a: {
      color: theme.isDark ? '#f5c27b !important' : '#8b5e2d !important',
    },
    '::selection': {
      background: theme.isDark ? 'rgba(217, 119, 6, 0.42)' : 'rgba(250, 204, 21, 0.42)',
    },
  };
}

export function EpubBookReader({
  brochure,
  localFile = null,
  allowAdminBypass = false,
  onPageChange,
  onClose,
  onContactUnlock,
}: EpubBookReaderProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<HTMLDivElement | null>(null);
  const bookRef = useRef<Book | null>(null);
  const renditionRef = useRef<Rendition | null>(null);

  const touchStartXRef = useRef<number | null>(null);
  const mouseDownXRef = useRef<number | null>(null);
  const turnTimerRef = useRef<number | null>(null);
  const turnFlipTimerRef = useRef<number | null>(null);
  const isTurningRef = useRef<boolean>(false);
  const searchHighlightCfisRef = useRef<string[]>([]);
  const lastDimsRef = useRef<{ w: number; h: number; landscape: boolean }>({
    w: 0,
    h: 0,
    landscape: detectLandscapeViewport(),
  });
  const resizeRafRef = useRef<number | null>(null);

  const [prefs, setPrefs] = useState<EpubReaderPreferences>(() => readEpubPreferences(brochure.id));
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toc, setToc] = useState<NavItem[]>([]);
  const [chapterCount, setChapterCount] = useState<number>(Math.max(1, brochure.totalPages || 1));
  const [currentChapterIdx, setCurrentChapterIdx] = useState<number>(0);
  const [currentChapterTitle, setCurrentChapterTitle] = useState<string>(brochure.title);
  const [currentCfi, setCurrentCfi] = useState<string>('');
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);
  const [spreadToken, setSpreadToken] = useState<string>('0');
  const [isLandscape, setIsLandscape] = useState<boolean>(() => detectLandscapeViewport());

  // 3D Page-Fold Overlay Sheet state (increments key to restart animation cleanly)
  const [turnState, setTurnState] = useState<{ dir: 'none' | 'next' | 'prev'; seq: number }>({
    dir: 'none',
    seq: 0,
  });

  // Auto-hide UI chrome
  const [headerVisible, setHeaderVisible] = useState(true);
  const [bottomBarAutoHide, setBottomBarAutoHide] = useState(false);
  const [bottomBarHover, setBottomBarHover] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => Boolean(getFullscreenElement()));
  const userExitedFsRef = useRef<boolean>(false);
  useBodyScrollLock();

  // Drawers & Popovers
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'chapters' | 'highlights'>('chapters');
  const [aaOpen, setAaOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [audioOpen, setAudioOpen] = useState(false);
  const [audioSpeaking, setAudioSpeaking] = useState(false);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchHit[]>([]);
  const [searchDone, setSearchDone] = useState(false);

  // Highlights state
  const [highlights, setHighlights] = useState<EpubHighlightItem[]>(() =>
    readEpubHighlights(brochure.id)
  );
  const [pendingSelection, setPendingSelection] = useState<PendingSelection | null>(null);

  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const highlightsRef = useRef<EpubHighlightItem[]>(highlights);
  highlightsRef.current = highlights;
  const currentChapterTitleRef = useRef(currentChapterTitle);
  currentChapterTitleRef.current = currentChapterTitle;
  const onPageChangeRef = useRef(onPageChange);
  onPageChangeRef.current = onPageChange;
  const isLandscapeRef = useRef(isLandscape);
  isLandscapeRef.current = isLandscape;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const activeTheme = useMemo(() => getEpubThemeOption(prefs.theme), [prefs.theme]);
  const activeFont = useMemo(() => getEpubFontOption(prefs.fontFamily), [prefs.fontFamily]);
  const flatToc = useMemo(() => flattenToc(toc), [toc]);

  // Paid DRM check mapped cleanly to 1-based chapter/spine index
  const accessType = useMemo(() => getEffectiveAccessType(brochure), [brochure]);
  const freeChapterSet = useMemo(() => {
    if (allowAdminBypass || accessType === 'FREE') return null;
    const raw = (brochure.freePreviewRanges || '').trim();
    if (!raw) return new Set<number>([1]);
    const parsed = parsePageRanges(raw, Math.max(chapterCount, 2000));
    return parsed.size > 0 ? parsed : new Set<number>([1]);
  }, [allowAdminBypass, accessType, brochure.freePreviewRanges, chapterCount]);

  const currentChapterNumber = currentChapterIdx + 1;
  const isCurrentChapterLocked = useMemo(() => {
    if (allowAdminBypass || accessType === 'FREE') return false;
    if (brochure.hardLockAfterPage > 0 && currentChapterNumber > brochure.hardLockAfterPage) {
      return true;
    }
    if (freeChapterSet && !freeChapterSet.has(currentChapterNumber)) {
      return true;
    }
    return false;
  }, [allowAdminBypass, accessType, brochure.hardLockAfterPage, currentChapterNumber, freeChapterSet]);

  const applyRenditionStyles = useCallback(
    (rendition: Rendition, targetPrefs: EpubReaderPreferences, landscapeMode: boolean) => {
      const theme = getEpubThemeOption(targetPrefs.theme);
      const font = getEpubFontOption(targetPrefs.fontFamily);
      const lh = EPUB_LINE_HEIGHTS[targetPrefs.lineHeight].value;
      const rules = buildEditorialThemeRules(targetPrefs, landscapeMode);

      try {
        rendition.themes.default(rules);
        rendition.themes.register('oms-active', rules);
        rendition.themes.select('oms-active');
        rendition.themes.fontSize(`${targetPrefs.fontSize}px`);
        rendition.themes.override('color', theme.text, true);
        rendition.themes.override('background', theme.pageBg, true);
        rendition.themes.override('font-family', font.css, true);
        rendition.themes.override('line-height', String(lh), true);
      } catch {
        // ignore if iframe not yet attached
      }

      // Also inject/update a live <style> tag directly inside mounted iframe documents so overrides take effect instantly
      try {
        const contentsList = (rendition as unknown as {
          getContents?: () => Array<{ document?: Document }>;
        }).getContents?.();
        contentsList?.forEach((c) => {
          const doc = c?.document;
          if (!doc?.head) return;
          let styleEl = doc.getElementById('oms-epub-editorial-css') as HTMLStyleElement | null;
          if (!styleEl) {
            styleEl = doc.createElement('style');
            styleEl.id = 'oms-epub-editorial-css';
            doc.head.appendChild(styleEl);
          }
          const padH = landscapeMode ? '28px' : '20px';
          const padV = landscapeMode ? '22px' : '24px';
          styleEl.textContent = `
            html, body {
              background: ${theme.pageBg} !important;
              color: ${theme.text} !important;
              box-sizing: border-box !important;
              overflow: hidden !important;
            }
            body {
              font-family: ${font.css} !important;
              font-size: ${targetPrefs.fontSize}px !important;
              line-height: ${lh} !important;
              padding-top: ${padV} !important;
              padding-bottom: ${padV} !important;
              padding-left: ${padH} !important;
              padding-right: ${padH} !important;
              column-fill: auto !important;
              -webkit-column-fill: auto !important;
              overflow-wrap: break-word !important;
            }
            p, li, div, span, blockquote, td, th, dd, dt {
              color: ${theme.text} !important;
              font-family: ${font.css} !important;
              line-height: ${lh} !important;
            }
            p {
              margin-top: 0 !important;
              margin-bottom: 0.78em !important;
              orphans: 2 !important;
              widows: 2 !important;
            }
            h1, h2, h3, h4, h5, h6 {
              color: ${theme.text} !important;
              font-family: ${font.css} !important;
              line-height: 1.26 !important;
              break-after: avoid !important;
              page-break-after: avoid !important;
              break-inside: avoid !important;
              page-break-inside: avoid !important;
            }
            ul, ol {
              padding-left: 1.35em !important;
              margin-bottom: 0.8em !important;
            }
            li, blockquote, figure, pre, table, tr {
              break-inside: avoid !important;
              page-break-inside: avoid !important;
            }
            img, svg {
              max-width: 100% !important;
              max-height: 75vh !important;
              width: auto !important;
              height: auto !important;
              object-fit: contain !important;
              break-inside: avoid !important;
              page-break-inside: avoid !important;
            }
            img {
              display: block !important;
              margin: 0.65em auto !important;
            }
            a {
              color: ${theme.isDark ? '#f5c27b' : '#8b5e2d'} !important;
            }
          `;
        });
      } catch {
        // ignore
      }
    },
    []
  );

  const updatePrefs = useCallback(
    (patch: Partial<EpubReaderPreferences>) => {
      setPrefs((prev) => {
        const next: EpubReaderPreferences = {
          ...prev,
          ...patch,
          fontSize:
            typeof patch.fontSize === 'number'
              ? Math.max(14, Math.min(28, Math.round(patch.fontSize)))
              : prev.fontSize,
        };
        prefsRef.current = next;
        saveEpubPreferences(brochure.id, next);
        if (renditionRef.current) {
          applyRenditionStyles(renditionRef.current, next, isLandscapeRef.current);
        }
        return next;
      });
    },
    [brochure.id, applyRenditionStyles]
  );

  const reapplySavedHighlights = useCallback((rendition: Rendition) => {
    for (const hl of highlightsRef.current) {
      const style = HIGHLIGHT_COLOR_STYLES[hl.color] || HIGHLIGHT_COLOR_STYLES.yellow;
      try {
        rendition.annotations.remove(hl.cfiRange, 'highlight');
      } catch {
        // ignore
      }
      try {
        rendition.annotations.highlight(
          hl.cfiRange,
          { id: hl.id },
          () => {},
          'oms-hl',
          { fill: style.fill, 'fill-opacity': '1', 'mix-blend-mode': 'multiply' }
        );
      } catch {
        // ignore non-visible chapter CFIs
      }
    }
  }, []);

  /**
   * Synchronized 500ms 3D Page-Fold Overlay Sheet turn across arrows, keyboard, touch & drag.
   */
  const turnPage = useCallback((dir: 'next' | 'prev') => {
    const r = renditionRef.current;
    if (!r || isTurningRef.current) return;

    isTurningRef.current = true;
    setPendingSelection(null);

    if (turnTimerRef.current !== null) window.clearTimeout(turnTimerRef.current);
    if (turnFlipTimerRef.current !== null) window.clearTimeout(turnFlipTimerRef.current);

    setTurnState((prev) => ({ dir, seq: prev.seq + 1 }));

    // Advance the underlying epubjs spread right as the curling leaf crosses midpoint
    turnFlipTimerRef.current = window.setTimeout(() => {
      turnFlipTimerRef.current = null;
      if (dir === 'next') void r.next();
      else void r.prev();
    }, TURN_FLIP_MIDPOINT_MS);

    turnTimerRef.current = window.setTimeout(() => {
      turnTimerRef.current = null;
      isTurningRef.current = false;
      setTurnState((prev) => ({ dir: 'none', seq: prev.seq }));
    }, TURN_DURATION_MS + 20);
  }, []);

  const goNext = useCallback(() => turnPage('next'), [turnPage]);
  const goPrev = useCallback(() => turnPage('prev'), [turnPage]);

  // Ref for iframe keyboard forwarding so listeners never hold stale closures
  const actionRefs = useRef({
    goNext,
    goPrev,
    handleEscape: () => {},
  });
  actionRefs.current.goNext = goNext;
  actionRefs.current.goPrev = goPrev;
  actionRefs.current.handleEscape = () => {
    if (aaOpen) setAaOpen(false);
    else if (searchOpen) setSearchOpen(false);
    else if (drawerOpen) setDrawerOpen(false);
    else onCloseRef.current();
  };

  /**
   * Exact integer pixel measurement + spread switching (`landscape >= height` -> 2-page, `portrait` -> 1-page).
   */
  const syncRenditionDimensions = useCallback(
    (force = false) => {
      const r = renditionRef.current;
      const frame = frameRef.current;
      if (!r || !frame) return;

      const rect = frame.getBoundingClientRect();
      const w = Math.floor(rect.width);
      const h = Math.floor(rect.height);
      if (w < 80 || h < 80) return;

      const landscape = detectLandscapeViewport();
      const prev = lastDimsRef.current;
      const changedOrientation = prev.landscape !== landscape;
      const changedSize = Math.abs(prev.w - w) > 2 || Math.abs(prev.h - h) > 2;

      if (!force && !changedOrientation && !changedSize) return;

      lastDimsRef.current = { w, h, landscape };
      setIsLandscape(landscape);
      isLandscapeRef.current = landscape;

      const desiredGap = landscape ? LANDSCAPE_COLUMN_GAP : PORTRAIT_COLUMN_GAP;
      const desiredSpread = landscape ? 'always' : 'none';

      try {
        const settings = (r as unknown as {
          settings?: { gap?: number; spread?: string; minSpreadWidth?: number };
        }).settings;
        if (settings) {
          settings.gap = desiredGap;
          settings.spread = desiredSpread;
          settings.minSpreadWidth = 0;
        }
        r.spread(desiredSpread, 0);
        r.resize(w, h);
        applyRenditionStyles(r, prefsRef.current, landscape);
      } catch {
        // ignore during teardown
      }
    },
    [applyRenditionStyles]
  );

  // Load EPUB book & mount strictly paginated rendition with exact pixel container dimensions
  useEffect(() => {
    const container = viewerRef.current;
    const frame = frameRef.current;
    if (!container || !frame) return;

    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);
    container.innerHTML = '';

    const loadBook = async () => {
      try {
        let buffer: ArrayBuffer;
        if (localFile) {
          buffer = await localFile.arrayBuffer();
        } else {
          if (!brochure.fileUrl) {
            throw new Error('No EPUB file source available to preview.');
          }
          const res = await fetch(brochure.fileUrl, { mode: 'cors' });
          if (!res.ok) {
            throw new Error(`Could not fetch eBook (HTTP ${res.status}).`);
          }
          buffer = await res.arrayBuffer();
        }
        if (cancelled) return;

        const book = ePub(buffer);
        bookRef.current = book;
        await book.ready;
        if (cancelled) {
          book.destroy();
          return;
        }

        const nav = await book.loaded.navigation.catch(() => null);
        const tocItems = Array.isArray(nav?.toc) ? nav.toc : [];
        if (!cancelled) setToc(tocItems);

        const spineObj = book.spine as unknown as {
          spineItems?: SpineLikeItem[];
          length?: number;
        };
        const totalChapters = Math.max(
          1,
          spineObj?.spineItems?.length || spineObj?.length || tocItems.length || 1
        );
        if (!cancelled) setChapterCount(totalChapters);

        // Wait one layout frame so exact pixel dimensions are measured reliably
        await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
        if (cancelled) return;

        const rect = frame.getBoundingClientRect();
        const initW = Math.max(240, Math.floor(rect.width || window.innerWidth - 32));
        const initH = Math.max(240, Math.floor(rect.height || window.innerHeight - 128));
        const landscape = detectLandscapeViewport();
        lastDimsRef.current = { w: initW, h: initH, landscape };
        setIsLandscape(landscape);
        isLandscapeRef.current = landscape;

        const rendition = book.renderTo(container, {
          manager: 'default',
          flow: 'paginated',
          width: initW,
          height: initH,
          spread: landscape ? 'always' : 'none',
          minSpreadWidth: 0,
          gap: landscape ? LANDSCAPE_COLUMN_GAP : PORTRAIT_COLUMN_GAP,
          allowScriptedContent: false,
        } as unknown as Parameters<Book['renderTo']>[1]);
        renditionRef.current = rendition;

        // Immediately force spread mode & register editorial typography defaults
        try {
          rendition.spread(landscape ? 'always' : 'none', 0);
        } catch {
          // ignore
        }
        applyRenditionStyles(rendition, prefsRef.current, landscape);

        // Text selection listener for Yellow / Green / Pink highlighting
        rendition.on('selected', (cfiRange: string, contents: { window?: Window }) => {
          try {
            const selText = contents?.window?.getSelection()?.toString()?.trim() || '';
            if (selText.length >= 2) {
              setPendingSelection({ cfiRange, text: selText.slice(0, 600) });
              setAaOpen(false);
            }
          } catch {
            // ignore
          }
        });

        // Re-apply editorial CSS, fonts, highlights, keyboard forwarding, touch swipe & mouse drag inside iframe
        rendition.on('rendered', (_section: unknown, view: { window?: Window; document?: Document }) => {
          applyRenditionStyles(rendition, prefsRef.current, isLandscapeRef.current);
          reapplySavedHighlights(rendition);
          try {
            const win = view?.window;
            const doc = view?.document;
            if (doc) {
              if (!doc.getElementById('oms-epub-fonts')) {
                const link = doc.createElement('link');
                link.id = 'oms-epub-fonts';
                link.rel = 'stylesheet';
                link.href =
                  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Lora:wght@400;500;600&family=Merriweather:ital,wght@0,400;0,700;1,400&family=Noto+Serif+Devanagari:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=Poppins:wght@400;500;600;700&display=swap';
                doc.head?.appendChild(link);
              }

              // Touch swipe inside EPUB iframe
              doc.addEventListener(
                'touchstart',
                (ev: TouchEvent) => {
                  if (ev.touches.length === 1) {
                    touchStartXRef.current = ev.touches[0].clientX;
                  }
                },
                { passive: true }
              );
              doc.addEventListener(
                'touchend',
                (ev: TouchEvent) => {
                  if (touchStartXRef.current === null || ev.changedTouches.length !== 1) return;
                  const dx = ev.changedTouches[0].clientX - touchStartXRef.current;
                  touchStartXRef.current = null;
                  if (Math.abs(dx) > 48) {
                    if (dx < 0) actionRefs.current.goNext();
                    else actionRefs.current.goPrev();
                  }
                },
                { passive: true }
              );

              // Mouse drag inside EPUB iframe (only when no text selection is active so highlighting stays seamless)
              doc.addEventListener('mousedown', (ev: MouseEvent) => {
                if (ev.button !== 0) return;
                mouseDownXRef.current = ev.clientX;
              });
              doc.addEventListener('mouseup', (ev: MouseEvent) => {
                if (mouseDownXRef.current === null) return;
                const dx = ev.clientX - mouseDownXRef.current;
                mouseDownXRef.current = null;
                const selectedLen = win?.getSelection()?.toString()?.trim().length || 0;
                if (selectedLen === 0 && Math.abs(dx) > 65) {
                  if (dx < 0) actionRefs.current.goNext();
                  else actionRefs.current.goPrev();
                }
              });

              // Wake auto-hiding top header when moving cursor inside book pages
              doc.addEventListener(
                'mousemove',
                () => {
                  setHeaderVisible((v) => (v ? v : true));
                },
                { passive: true }
              );
            }

            // Forward keyboard events from inside the EPUB iframe up to parent reader
            if (win) {
              win.addEventListener('keydown', (ev: KeyboardEvent) => {
                if (ev.key === 'ArrowRight') {
                  ev.preventDefault();
                  actionRefs.current.goNext();
                } else if (ev.key === 'ArrowLeft') {
                  ev.preventDefault();
                  actionRefs.current.goPrev();
                } else if (ev.key === 'Escape') {
                  ev.preventDefault();
                  actionRefs.current.handleEscape();
                }
              });
            }
          } catch {
            // ignore cross-frame edge cases
          }
        });

        rendition.on(
          'relocated',
          (location: {
            start?: { index?: number; href?: string; cfi?: string };
            atStart?: boolean;
            atEnd?: boolean;
          }) => {
            const idx = Math.max(0, Number(location?.start?.index ?? 0));
            const cfi = String(location?.start?.cfi || '');
            const hrefNorm = normalizeHref(String(location?.start?.href || ''));
            const matchedToc = flattenToc(tocItems).find(
              ({ item }) => normalizeHref(item.href) === hrefNorm
            );
            setCurrentChapterIdx(idx);
            setCurrentChapterTitle(matchedToc?.item.label?.trim() || `Chapter ${idx + 1}`);
            setCurrentCfi(cfi);
            setSpreadToken(`${idx}-${cfi.slice(-18).replace(/[^a-zA-Z0-9]/g, '') || '0'}`);
            setAtStart(Boolean(location?.atStart));
            setAtEnd(Boolean(location?.atEnd));
            if (cfi) saveEpubLastLocation(brochure.id, cfi);
            onPageChangeRef.current?.(idx + 1, totalChapters);
          }
        );

        const savedCfi = readEpubLastLocation(brochure.id);
        try {
          if (savedCfi) {
            await rendition.display(savedCfi);
          } else {
            await rendition.display();
          }
        } catch {
          await rendition.display();
        }

        // Re-sync once after fonts/first render settle so columns never leave a blank right page
        window.setTimeout(() => {
          if (!cancelled) syncRenditionDimensions(true);
        }, 120);

        if (!cancelled) setLoading(false);
      } catch (err) {
        if (!cancelled) {
          setLoading(false);
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Unable to open this EPUB eBook. Check storage CORS settings.'
          );
        }
      }
    };

    void loadBook();

    return () => {
      cancelled = true;
      if (turnTimerRef.current !== null) window.clearTimeout(turnTimerRef.current);
      if (turnFlipTimerRef.current !== null) window.clearTimeout(turnFlipTimerRef.current);
      if (resizeRafRef.current !== null) window.cancelAnimationFrame(resizeRafRef.current);
      try {
        renditionRef.current?.destroy();
      } catch {
        // ignore
      }
      try {
        bookRef.current?.destroy();
      } catch {
        // ignore
      }
      renditionRef.current = null;
      bookRef.current = null;
    };
  }, [
    brochure.id,
    brochure.fileUrl,
    localFile,
    applyRenditionStyles,
    reapplySavedHighlights,
    syncRenditionDimensions,
  ]);

  // Dynamic ResizeObserver + window resize + tablet/mobile orientationchange re-pagination
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;

    const scheduleSync = () => {
      if (resizeRafRef.current !== null) window.cancelAnimationFrame(resizeRafRef.current);
      resizeRafRef.current = window.requestAnimationFrame(() => {
        resizeRafRef.current = null;
        syncRenditionDimensions(false);
      });
    };

    const ro = new ResizeObserver(scheduleSync);
    ro.observe(frame);

    const onOrientationChange = () => {
      // Allow browser viewport metrics to settle after physical device rotation
      window.setTimeout(() => syncRenditionDimensions(true), 120);
      window.setTimeout(() => syncRenditionDimensions(true), 320);
    };

    window.addEventListener('resize', scheduleSync);
    window.addEventListener('orientationchange', onOrientationChange);

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', scheduleSync);
      window.removeEventListener('orientationchange', onOrientationChange);
    };
  }, [syncRenditionDimensions]);

  // Parent window keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        actionRefs.current.goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        actionRefs.current.goPrev();
      } else if (e.key === 'Escape') {
        actionRefs.current.handleEscape();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Fullscreen sync (standard + WebKit)
  useEffect(() => {
    const onFs = () => {
      const entered = Boolean(getFullscreenElement());
      setIsFullscreen((prev) => {
        if (prev && !entered) userExitedFsRef.current = true;
        return entered;
      });
      window.setTimeout(() => syncRenditionDimensions(true), 150);
    };
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('webkitfullscreenchange', onFs);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      document.removeEventListener('webkitfullscreenchange', onFs);
    };
  }, [syncRenditionDimensions]);

  const toggleFullscreen = async () => {
    if (!getFullscreenElement()) {
      userExitedFsRef.current = false;
      const entered = await requestElementFullscreen(rootRef.current);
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

  // Auto-hide top header after 3.2s when idle unless a popover/drawer is open
  useEffect(() => {
    if (drawerOpen || aaOpen || searchOpen || audioOpen || loading) {
      setHeaderVisible(true);
      return;
    }
    const timer = window.setTimeout(() => setHeaderVisible(false), 3200);
    return () => window.clearTimeout(timer);
  }, [headerVisible, drawerOpen, aaOpen, searchOpen, audioOpen, loading]);

  // Highlighting handlers
  const handleAddHighlight = (color: EpubHighlightColor) => {
    if (!pendingSelection || !renditionRef.current) return;
    const item: EpubHighlightItem = {
      id: `hl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      cfiRange: pendingSelection.cfiRange,
      text: pendingSelection.text,
      color,
      chapterTitle: currentChapterTitleRef.current,
      createdAt: new Date().toISOString(),
    };
    const next = [item, ...highlights];
    setHighlights(next);
    highlightsRef.current = next;
    saveEpubHighlights(brochure.id, next);

    const style = HIGHLIGHT_COLOR_STYLES[color];
    try {
      renditionRef.current.annotations.highlight(
        item.cfiRange,
        { id: item.id },
        () => {},
        'oms-hl',
        { fill: style.fill, 'fill-opacity': '1', 'mix-blend-mode': 'multiply' }
      );
      const contentsList = (renditionRef.current as unknown as {
        getContents?: () => Array<{ window?: Window }>;
      }).getContents?.();
      contentsList?.forEach((c) => c.window?.getSelection()?.removeAllRanges());
    } catch {
      // ignore
    }
    setPendingSelection(null);
  };

  const handleDeleteHighlight = (hl: EpubHighlightItem) => {
    const next = highlights.filter((h) => h.id !== hl.id);
    setHighlights(next);
    highlightsRef.current = next;
    saveEpubHighlights(brochure.id, next);
    try {
      renditionRef.current?.annotations.remove(hl.cfiRange, 'highlight');
    } catch {
      // ignore
    }
  };

  const handleJumpToHref = (href: string) => {
    if (!renditionRef.current) return;
    setDrawerOpen(false);
    void renditionRef.current.display(href);
  };

  const handleJumpToCfi = (cfi: string) => {
    if (!renditionRef.current) return;
    setDrawerOpen(false);
    void renditionRef.current.display(cfi);
  };

  // Keyword Search across book spine (highlighting matches in light orange)
  const clearSearchHighlights = useCallback(() => {
    const r = renditionRef.current;
    if (!r) return;
    for (const cfi of searchHighlightCfisRef.current) {
      try {
        r.annotations.remove(cfi, 'highlight');
      } catch {
        // ignore
      }
    }
    searchHighlightCfisRef.current = [];
  }, []);

  const handleRunSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    const book = bookRef.current;
    if (!q || !book) return;

    clearSearchHighlights();
    setSearching(true);
    setSearchDone(false);
    setSearchResults([]);

    try {
      const spineObj = book.spine as unknown as { spineItems?: SpineLikeItem[] };
      const items = spineObj?.spineItems || [];
      const hits: SearchHit[] = [];

      for (let i = 0; i < items.length && hits.length < 60; i += 1) {
        const chapterNum = i + 1;
        if (!allowAdminBypass && accessType === 'PAID') {
          if (brochure.hardLockAfterPage > 0 && chapterNum > brochure.hardLockAfterPage) continue;
          if (freeChapterSet && !freeChapterSet.has(chapterNum)) continue;
        }
        const sec = items[i];
        if (!sec?.load || !sec?.find) continue;
        try {
          await sec.load(book.load.bind(book));
          const found = sec.find(q);
          const hrefNorm = normalizeHref(sec.href);
          const tocMatch = flatToc.find(({ item }) => normalizeHref(item.href) === hrefNorm);
          const label = tocMatch?.item.label?.trim() || `Chapter ${chapterNum}`;
          for (const m of found || []) {
            if (hits.length >= 60) break;
            hits.push({
              cfi: m.cfi,
              excerpt: String(m.excerpt || '').replace(/\s+/g, ' ').trim(),
              chapterTitle: label,
              spineIndex: i,
            });
          }
          sec.unload?.();
        } catch {
          // ignore unreadable section
        }
      }

      setSearchResults(hits);
      setSearchDone(true);
    } finally {
      setSearching(false);
    }
  };

  const handleJumpToSearchHit = async (hit: SearchHit) => {
    const r = renditionRef.current;
    if (!r) return;
    clearSearchHighlights();
    await r.display(hit.cfi);
    try {
      r.annotations.highlight(
        hit.cfi,
        {},
        () => {},
        'oms-search-hl',
        { fill: 'rgba(251, 146, 60, 0.42)', 'fill-opacity': '1', 'mix-blend-mode': 'multiply' }
      );
      searchHighlightCfisRef.current.push(hit.cfi);
    } catch {
      // ignore
    }
  };

  // Extract visible text from active EPUB iframe for Audio Book Narrator
  const extractVisibleEpubParagraphs = useCallback(async (): Promise<string[]> => {
    if (isCurrentChapterLocked) return [];
    const r = renditionRef.current;
    if (!r) return [];
    try {
      const contents = (r as unknown as {
        getContents?: () => Array<{ document?: Document; window?: Window }>;
      }).getContents?.();
      if (!contents || contents.length === 0) return [];

      const paras: string[] = [];
      for (const content of contents) {
        const doc = content?.document;
        if (!doc?.body) continue;
        const nodes = doc.body.querySelectorAll('h1, h2, h3, h4, p, li, blockquote');
        if (nodes.length > 0) {
          nodes.forEach((node) => {
            const txt = (node.textContent || '').replace(/\s+/g, ' ').trim();
            if (txt.length >= 2) paras.push(txt);
          });
        } else {
          const fallback = (doc.body.innerText || doc.body.textContent || '')
            .split(/\n{2,}/)
            .map((s) => s.replace(/\s+/g, ' ').trim())
            .filter(Boolean);
          paras.push(...fallback);
        }
      }
      const deduped: string[] = [];
      for (const p of paras) {
        if (deduped[deduped.length - 1] !== p) deduped.push(p);
      }
      return deduped.slice(0, 45);
    } catch {
      return [];
    }
  }, [isCurrentChapterLocked]);

  const progressPct = useMemo(
    () => Math.min(100, Math.max(1, Math.round((currentChapterNumber / Math.max(1, chapterCount)) * 100))),
    [currentChapterNumber, chapterCount]
  );

  const showBottomBar =
    !bottomBarAutoHide || bottomBarHover || aaOpen || drawerOpen || searchOpen || audioOpen;
  const mutedColor = activeTheme.muted;
  const textColor = activeTheme.text;
  const borderColor = activeTheme.border;
  const spineShadowEnabled = prefs.centerSpineShadow && isLandscape;

  const readerNode = (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={`${brochure.title} EPUB Reader`}
      onMouseMove={() => {
        if (!headerVisible) setHeaderVisible(true);
      }}
      style={{ backgroundColor: activeTheme.bg, color: textColor }}
      className="fixed inset-0 z-[9999] w-screen h-[100dvh] flex flex-col select-none overflow-hidden bg-neutral-950 transition-colors duration-300"
    >
      {/* Clean Flush Auto-Hiding Top Header — Book Title/Badge left, Close X right */}
      <header
        style={{
          backgroundColor: activeTheme.chromeBg,
          borderColor,
          color: textColor,
        }}
        className={`absolute top-0 inset-x-0 z-40 pt-[env(safe-area-inset-top)] border-b backdrop-blur-md transition-transform duration-300 ${
          headerVisible ? 'translate-y-0' : '-translate-y-full'
        }`}
      >
        <div className="h-12 sm:h-14 px-3 sm:px-5 flex items-center justify-between gap-3 min-w-0">
          <div className="min-w-0 flex items-center gap-2.5 flex-1">
            <BookOpen className="w-4 h-4 shrink-0 opacity-70" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 min-w-0">
                <h1
                  className={`font-serif sm:font-sans font-semibold text-sm sm:text-base leading-tight truncate min-w-0 ${
                    activeTheme.isDark ? 'text-white' : 'text-[#1c1917]'
                  }`}
                >
                  {(brochure.title || '')
                    .replace(/\.(pdf|epub)$/i, '')
                    .replace(/_+/g, ' ')
                    .replace(/\s{2,}/g, ' ')
                    .trim() || 'Untitled Edition'}
                </h1>
                <span
                  className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider leading-none ${
                    accessType === 'PAID'
                      ? activeTheme.isDark
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-400/35'
                        : 'bg-amber-100 text-amber-800 border border-amber-300/70'
                      : activeTheme.isDark
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                        : 'bg-emerald-100 text-emerald-800 border border-emerald-300/70'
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
                  activeTheme.isDark ? 'text-neutral-400' : 'text-neutral-500'
                }`}
              >
                {brochure.category || 'Edition'} · {chapterCount}{' '}
                {chapterCount === 1 ? 'Chapter' : 'Chapters'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCloseReader}
            aria-label="Close reader"
            title="Close reader"
            style={{ borderColor, color: textColor }}
            className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 rounded-xl flex items-center justify-center border hover:opacity-80 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main 3D Paginated Hardcover Stage */}
      <main
        className="flex-1 relative flex items-center justify-center px-2 sm:px-14 pt-[calc(3rem+env(safe-area-inset-top))] sm:pt-[calc(3.5rem+env(safe-area-inset-top))] pb-[calc(3.5rem+env(safe-area-inset-bottom))] min-h-0 overflow-hidden"
        onTouchStart={(e) => {
          if (e.touches.length === 1) touchStartXRef.current = e.touches[0].clientX;
        }}
        onTouchEnd={(e) => {
          if (touchStartXRef.current === null || e.changedTouches.length !== 1) return;
          const dx = e.changedTouches[0].clientX - touchStartXRef.current;
          touchStartXRef.current = null;
          if (Math.abs(dx) > 48) {
            if (dx < 0) goNext();
            else goPrev();
          }
        }}
        onMouseDown={(e) => {
          if (e.button === 0) mouseDownXRef.current = e.clientX;
        }}
        onMouseUp={(e) => {
          if (mouseDownXRef.current === null) return;
          const dx = e.clientX - mouseDownXRef.current;
          mouseDownXRef.current = null;
          const sel = window.getSelection()?.toString()?.trim().length || 0;
          if (sel === 0 && Math.abs(dx) > 65) {
            if (dx < 0) goNext();
            else goPrev();
          }
        }}
        onClick={() => {
          if (aaOpen) setAaOpen(false);
        }}
      >
        {/* Left Navigation Arrow */}
        <button
          type="button"
          onClick={goPrev}
          disabled={atStart && currentChapterIdx === 0}
          aria-label="Previous page"
          style={{
            backgroundColor: activeTheme.chromeBg,
            borderColor,
            color: textColor,
          }}
          className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 z-20 w-10 h-16 items-center justify-center border shadow-md backdrop-blur-sm disabled:opacity-25 hover:scale-105 transition cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        {/* Hardcover Book Wrapper (subtle stacked outer paper edges when Center Spine Shadow is ON) */}
        <div
          className={`relative w-full h-full min-h-[260px] flex items-stretch justify-center ${
            isLandscape ? 'max-w-[1260px]' : 'max-w-[600px]'
          }`}
        >
          {/* Left Outer Stacked Paper Page Edges */}
          {spineShadowEnabled && (
            <div
              aria-hidden="true"
              className="hidden sm:block w-[9px] shrink-0 rounded-l-[3px] border-y border-l oms-epub-paper-edges-left shadow-[-8px_12px_28px_rgba(0,0,0,0.2)]"
              style={{
                borderColor: activeTheme.isDark ? 'rgba(255,255,255,0.14)' : 'rgba(28,25,23,0.18)',
                backgroundColor: activeTheme.pageBg,
              }}
            />
          )}

          {/* Open Book Surface with Exact Pixel Container Ref + 3D Perspective */}
          <div
            ref={frameRef}
            style={{
              backgroundColor: activeTheme.pageBg,
              borderColor,
            }}
            className="oms-epub-stage-perspective relative flex-1 min-w-0 h-full border shadow-[0_26px_70px_-20px_rgba(0,0,0,0.38)] overflow-hidden transition-colors duration-300"
          >
            {/* epubjs mount container (exact pixel dimensions synced via ResizeObserver) */}
            <div ref={viewerRef} className="w-full h-full overflow-hidden" />

            {/* Optional Center Book-Crease Spine Shadow (Landscape 2-page spread) */}
            {isLandscape && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 right-0 z-10 transition-opacity duration-300"
                style={{
                  background: prefs.centerSpineShadow
                    ? activeTheme.isDark
                      ? 'linear-gradient(90deg, transparent 46%, rgba(0,0,0,0.32) 49.4%, rgba(0,0,0,0.52) 50%, rgba(0,0,0,0.32) 50.6%, transparent 54%)'
                      : 'linear-gradient(90deg, transparent 46%, rgba(0,0,0,0.08) 49.5%, rgba(0,0,0,0.14) 50%, rgba(0,0,0,0.08) 50.5%, transparent 54%)'
                    : 'none',
                  opacity: prefs.centerSpineShadow ? 1 : 0,
                }}
              />
            )}

            {/* Dedicated 500ms 3D Page-Fold Overlay Sheet (Apple Books / Kobo Curl) */}
            {turnState.dir !== 'none' && (
              <div
                key={turnState.seq}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
              >
                {/* Soft ambient drop shadow cast onto the underlying revealed page */}
                <div
                  className="oms-epub-under-shadow absolute inset-y-0"
                  style={{
                    left: turnState.dir === 'next' ? (isLandscape ? '50%' : '0%') : '0%',
                    width: isLandscape ? '50%' : '100%',
                    background:
                      turnState.dir === 'next'
                        ? 'linear-gradient(90deg, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0.06) 45%, transparent 100%)'
                        : 'linear-gradient(270deg, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0.06) 45%, transparent 100%)',
                  }}
                />

                {/* Physically rotating paper leaf with glossy specular sheen */}
                <div
                  className={`absolute inset-y-0 overflow-hidden border ${
                    turnState.dir === 'next' ? 'oms-epub-leaf-next' : 'oms-epub-leaf-prev'
                  }`}
                  style={{
                    left: turnState.dir === 'next' ? (isLandscape ? '50%' : '0%') : '0%',
                    width: isLandscape ? '50%' : '100%',
                    backgroundColor: activeTheme.pageBg,
                    borderColor: activeTheme.isDark
                      ? 'rgba(255,255,255,0.12)'
                      : 'rgba(28,25,23,0.12)',
                  }}
                >
                  {/* Subtle faint paper grain gradient on the curling sheet */}
                  <div
                    className="absolute inset-0"
                    style={{
                      background:
                        turnState.dir === 'next'
                          ? 'linear-gradient(90deg, rgba(0,0,0,0.06) 0%, rgba(255,255,255,0.04) 22%, rgba(0,0,0,0.04) 100%)'
                          : 'linear-gradient(270deg, rgba(0,0,0,0.06) 0%, rgba(255,255,255,0.04) 22%, rgba(0,0,0,0.04) 100%)',
                    }}
                  />
                  {/* Glossy specular paper highlight sweep */}
                  <div
                    className={`absolute inset-0 ${
                      turnState.dir === 'next' ? 'oms-epub-sheen-next' : 'oms-epub-sheen-prev'
                    }`}
                  />
                </div>
              </div>
            )}

            {/* Paid Chapter Lock Overlay */}
            {isCurrentChapterLocked && !loading && (
              <div
                style={{ backgroundColor: activeTheme.chromeBg, color: textColor }}
                className="absolute inset-0 z-30 flex flex-col items-center justify-center p-6 text-center backdrop-blur-lg"
              >
                <div className="w-12 h-12 rounded-full bg-amber-500/15 border border-amber-500/40 flex items-center justify-center mb-4">
                  <Lock className="w-5 h-5 text-amber-600" />
                </div>
                <h2 className="font-display text-2xl mb-2">Premium Chapter Locked</h2>
                <p className="text-sm max-w-md mb-5 leading-relaxed" style={{ color: mutedColor }}>
                  Chapter {currentChapterNumber} of “{brochure.title}” is part of the full paid
                  edition. Enjoy all free preview chapters or request full access.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  {!atStart && (
                    <button
                      type="button"
                      onClick={goPrev}
                      style={{ borderColor, color: textColor }}
                      className="px-4 py-2 border text-xs font-medium hover:opacity-80 cursor-pointer"
                    >
                      Back to Preview
                    </button>
                  )}
                  {onContactUnlock && (
                    <button
                      type="button"
                      onClick={onContactUnlock}
                      className="px-4 py-2 bg-[#1c1917] text-[#fbf9f5] text-xs font-medium hover:bg-[#322d29] cursor-pointer"
                    >
                      Unlock Full Edition
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Loading State */}
            {loading && (
              <div
                style={{ backgroundColor: activeTheme.pageBg, color: textColor }}
                className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3"
              >
                <div className="w-8 h-8 border-2 border-current/20 border-t-current rounded-full animate-spin" />
                <p className="font-mono text-xs uppercase tracking-[0.16em]" style={{ color: mutedColor }}>
                  Opening EPUB Edition…
                </p>
              </div>
            )}

            {/* Error State */}
            {errorMsg && !loading && (
              <div
                style={{ backgroundColor: activeTheme.pageBg, color: textColor }}
                className="absolute inset-0 z-30 flex flex-col items-center justify-center p-6 text-center gap-3"
              >
                <AlertCircle className="w-8 h-8 text-rose-500" />
                <h2 className="font-display text-xl">Could Not Load eBook</h2>
                <p className="text-xs max-w-md" style={{ color: mutedColor }}>
                  {errorMsg}
                </p>
                <button
                  type="button"
                  onClick={handleCloseReader}
                  className="px-4 py-2 bg-[#1c1917] text-[#fbf9f5] text-xs font-medium cursor-pointer"
                >
                  Return to Library
                </button>
              </div>
            )}
          </div>

          {/* Right Outer Stacked Paper Page Edges */}
          {spineShadowEnabled && (
            <div
              aria-hidden="true"
              className="hidden sm:block w-[9px] shrink-0 rounded-r-[3px] border-y border-r oms-epub-paper-edges-right shadow-[8px_12px_28px_rgba(0,0,0,0.2)]"
              style={{
                borderColor: activeTheme.isDark ? 'rgba(255,255,255,0.14)' : 'rgba(28,25,23,0.18)',
                backgroundColor: activeTheme.pageBg,
              }}
            />
          )}
        </div>

        {/* Right Navigation Arrow */}
        <button
          type="button"
          onClick={goNext}
          disabled={atEnd && currentChapterIdx >= chapterCount - 1}
          aria-label="Next page"
          style={{
            backgroundColor: activeTheme.chromeBg,
            borderColor,
            color: textColor,
          }}
          className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 z-20 w-10 h-16 items-center justify-center border shadow-md backdrop-blur-sm disabled:opacity-25 hover:scale-105 transition cursor-pointer"
        >
          <ChevronRight className="w-5 h-5" />
        </button>

        {/* Mobile Tap Edge Zones */}
        <button
          type="button"
          aria-label="Previous page"
          onClick={goPrev}
          className="sm:hidden absolute left-0 inset-y-16 w-8 z-10 cursor-pointer bg-transparent"
        />
        <button
          type="button"
          aria-label="Next page"
          onClick={goNext}
          className="sm:hidden absolute right-0 inset-y-16 w-8 z-10 cursor-pointer bg-transparent"
        />

        {/* Floating Text Selection Highlight Bar */}
        {pendingSelection && (
          <div
            role="toolbar"
            aria-label="Highlight selected text"
            style={{ backgroundColor: activeTheme.chromeBg, borderColor, color: textColor }}
            className="fixed bottom-[70px] left-1/2 -translate-x-1/2 z-50 px-3 py-2 border shadow-2xl backdrop-blur-md flex items-center gap-2.5"
          >
            <Highlighter className="w-3.5 h-3.5 shrink-0" style={{ color: mutedColor }} />
            <span className="text-[11px] font-medium whitespace-nowrap">Highlight:</span>
            {(['yellow', 'green', 'pink'] as EpubHighlightColor[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => handleAddHighlight(c)}
                title={`Highlight ${HIGHLIGHT_COLOR_STYLES[c].label}`}
                aria-label={`Highlight ${HIGHLIGHT_COLOR_STYLES[c].label}`}
                style={{ backgroundColor: HIGHLIGHT_COLOR_STYLES[c].swatch }}
                className="w-6 h-6 rounded-full border border-black/20 hover:scale-110 transition cursor-pointer"
              />
            ))}
            <button
              type="button"
              onClick={() => setPendingSelection(null)}
              aria-label="Cancel highlight"
              className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </main>

      {/* Bottom Hover Trigger Strip when Auto-Hide is active */}
      {bottomBarAutoHide && (
        <div
          onMouseEnter={() => setBottomBarHover(true)}
          className="fixed bottom-0 inset-x-0 h-5 z-30"
        />
      )}

      {/* Sleek Responsive Bottom Bar (Zero Overflow on < 640px Mobile Portrait) */}
      <footer
        onMouseEnter={() => setBottomBarHover(true)}
        onMouseLeave={() => setBottomBarHover(false)}
        style={{
          height: 'calc(3.5rem + env(safe-area-inset-bottom, 0px))',
          backgroundColor: activeTheme.chromeBg,
          borderColor,
          color: textColor,
        }}
        className={`fixed bottom-0 inset-x-0 z-40 oms-safe-bottom px-2 sm:px-5 border-t backdrop-blur-md flex items-center justify-between gap-1.5 sm:gap-3 transition-transform duration-300 ${
          showBottomBar ? 'translate-y-0' : 'translate-y-full'
        }`}
      >
        {/* Left: Progress + Chapters/Highlights Button */}
        <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              setDrawerTab('chapters');
              setDrawerOpen(true);
              setAaOpen(false);
              setSearchOpen(false);
            }}
            title="Chapters & Highlights"
            aria-label="Open chapters and highlights"
            style={{ borderColor, color: textColor }}
            className="inline-flex items-center gap-1.5 h-9 px-2 sm:px-3 border text-xs font-medium hover:opacity-80 cursor-pointer shrink-0"
          >
            <List className="w-4 h-4" />
            <span className="hidden sm:inline">Chapters</span>
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono text-[11px] tabular-nums whitespace-nowrap">
              Ch {currentChapterNumber}/{chapterCount}
            </span>
            <div
              className="hidden md:block w-24 h-1 rounded-full overflow-hidden"
              style={{ backgroundColor: borderColor }}
            >
              <div
                className="h-full bg-amber-600 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Center/Right Primary Controls */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {/* Typography & Backdrop Popover Trigger (Aa) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setAaOpen((v) => !v);
                setSearchOpen(false);
                setDrawerOpen(false);
              }}
              aria-expanded={aaOpen}
              aria-label="Reading typography and theme"
              title="Typography & Eye-Comfort Theme (Aa)"
              style={{
                borderColor: aaOpen ? '#d97706' : borderColor,
                color: aaOpen ? '#d97706' : textColor,
              }}
              className="inline-flex items-center justify-center h-9 px-2.5 sm:px-3 border font-display text-sm font-semibold hover:opacity-85 cursor-pointer"
            >
              Aa
            </button>

            {aaOpen && (
              <div
                role="dialog"
                aria-label="Typography and Reading Theme"
                style={{
                  backgroundColor: activeTheme.chromeBg,
                  borderColor,
                  color: textColor,
                }}
                className="fixed bottom-[62px] right-2 sm:absolute sm:bottom-12 sm:right-0 w-[calc(100vw-16px)] max-w-[332px] max-h-[74vh] overflow-y-auto border shadow-2xl backdrop-blur-xl p-4 space-y-4 z-50"
              >
                <div className="flex items-center justify-between border-b pb-2" style={{ borderColor }}>
                  <span className="font-mono text-[10px] uppercase tracking-[0.16em]" style={{ color: mutedColor }}>
                    Typography &amp; Comfort
                  </span>
                  <button
                    type="button"
                    onClick={() => setAaOpen(false)}
                    aria-label="Close typography menu"
                    className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Font Size Stepper (14px - 28px) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span style={{ color: mutedColor }}>Font Size</span>
                    <span className="font-mono tabular-nums font-medium">{prefs.fontSize}px</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={prefs.fontSize <= 14}
                      onClick={() => updatePrefs({ fontSize: prefs.fontSize - 2 })}
                      style={{ borderColor, color: textColor }}
                      className="h-9 border text-xs font-medium hover:opacity-80 disabled:opacity-35 cursor-pointer"
                    >
                      A−
                    </button>
                    <button
                      type="button"
                      disabled={prefs.fontSize >= 28}
                      onClick={() => updatePrefs({ fontSize: prefs.fontSize + 2 })}
                      style={{ borderColor, color: textColor }}
                      className="h-9 border text-sm font-semibold hover:opacity-80 disabled:opacity-35 cursor-pointer"
                    >
                      A+
                    </button>
                  </div>
                </div>

                {/* Font Families Grouped */}
                {(['Editorial Serif', 'Clean Sans-Serif', 'Devanagari / Hindi'] as const).map(
                  (groupName) => (
                    <div key={groupName} className="space-y-1.5">
                      <p className="font-mono text-[9px] uppercase tracking-[0.14em]" style={{ color: mutedColor }}>
                        {groupName}
                      </p>
                      <div className="grid grid-cols-3 gap-1.5">
                        {EPUB_FONT_OPTIONS.filter((f) => f.group === groupName).map((opt) => {
                          const selected = prefs.fontFamily === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => updatePrefs({ fontFamily: opt.id })}
                              style={{
                                fontFamily: opt.css,
                                borderColor: selected ? '#d97706' : borderColor,
                                backgroundColor: selected
                                  ? activeTheme.isDark
                                    ? 'rgba(217,119,6,0.2)'
                                    : 'rgba(217,119,6,0.12)'
                                  : 'transparent',
                                color: textColor,
                              }}
                              className="px-1.5 py-2 border text-[11px] leading-tight truncate cursor-pointer transition"
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )
                )}

                {/* Line Height */}
                <div className="space-y-1.5">
                  <p className="font-mono text-[9px] uppercase tracking-[0.14em]" style={{ color: mutedColor }}>
                    Line Spacing
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['compact', 'comfortable', 'spacious'] as EpubLineHeightId[]).map((lhKey) => {
                      const active = prefs.lineHeight === lhKey;
                      return (
                        <button
                          key={lhKey}
                          type="button"
                          onClick={() => updatePrefs({ lineHeight: lhKey })}
                          style={{
                            borderColor: active ? '#d97706' : borderColor,
                            backgroundColor: active
                              ? activeTheme.isDark
                                ? 'rgba(217,119,6,0.2)'
                                : 'rgba(217,119,6,0.12)'
                              : 'transparent',
                            color: textColor,
                          }}
                          className="py-1.5 border text-[11px] cursor-pointer"
                        >
                          {EPUB_LINE_HEIGHTS[lhKey].label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 5 Eye-Comfort Themes */}
                <div className="space-y-1.5">
                  <p className="font-mono text-[9px] uppercase tracking-[0.14em]" style={{ color: mutedColor }}>
                    Eye-Comfort Theme
                  </p>
                  <div className="grid grid-cols-5 gap-1.5">
                    {EPUB_THEMES.map((t) => {
                      const selected = prefs.theme === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          title={t.label}
                          aria-label={t.label}
                          onClick={() => updatePrefs({ theme: t.id })}
                          style={{
                            backgroundColor: t.pageBg,
                            color: t.text,
                            borderColor: selected ? '#d97706' : 'rgba(128,128,128,0.35)',
                          }}
                          className={`h-10 border-2 flex items-center justify-center text-[10px] font-medium cursor-pointer transition ${
                            selected ? 'scale-105 shadow-md' : 'opacity-85 hover:opacity-100'
                          }`}
                        >
                          Aa
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[10px] text-center" style={{ color: mutedColor }}>
                    {activeTheme.label} · {activeFont.label}
                  </p>
                </div>

                {/* Toggles: Center Spine Shadow & Lock Preferences as Default */}
                <div className="pt-2 border-t space-y-2.5" style={{ borderColor }}>
                  <label className="flex items-center justify-between gap-2.5 cursor-pointer select-none">
                    <div>
                      <span className="text-[11px] font-medium block leading-tight">
                        Center Spine Shadow
                      </span>
                      <span className="text-[10px]" style={{ color: mutedColor }}>
                        Realistic gutter crease &amp; page edges
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={prefs.centerSpineShadow}
                      onClick={() => updatePrefs({ centerSpineShadow: !prefs.centerSpineShadow })}
                      className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer shrink-0 ${
                        prefs.centerSpineShadow ? 'bg-amber-600' : 'bg-stone-400/50'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                          prefs.centerSpineShadow ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </label>

                  <label className="flex items-center justify-between gap-2.5 cursor-pointer select-none">
                    <div>
                      <span className="text-[11px] font-medium block leading-tight">
                        Auto-hide Bottom Bar
                      </span>
                      <span className="text-[10px]" style={{ color: mutedColor }}>
                        Fade toolbar out while reading
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={bottomBarAutoHide}
                      onClick={() => setBottomBarAutoHide((v) => !v)}
                      className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer shrink-0 ${
                        bottomBarAutoHide ? 'bg-amber-600' : 'bg-stone-400/50'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                          bottomBarAutoHide ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </label>

                  <label className="flex items-center justify-between gap-2.5 cursor-pointer select-none">
                    <span className="text-[11px] font-medium">Lock Preferences as Default</span>
                    <input
                      type="checkbox"
                      checked={prefs.lockAsDefault}
                      onChange={(e) => updatePrefs({ lockAsDefault: e.target.checked })}
                      className="w-4 h-4 accent-amber-600"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* Audio Book Button */}
          <button
            type="button"
            onClick={() => {
              setAudioOpen((v) => !v);
              setAaOpen(false);
            }}
            title="AI Hindi & English Audio Book Narrator"
            aria-label="Open Audio Book Narrator"
            style={{
              borderColor: audioOpen || audioSpeaking ? '#d97706' : borderColor,
              color: audioOpen || audioSpeaking ? '#d97706' : textColor,
            }}
            className="w-9 h-9 flex items-center justify-center border hover:opacity-85 cursor-pointer"
          >
            <Headphones className="w-4 h-4" />
          </button>

          {/* Keyword Search */}
          <button
            type="button"
            onClick={() => {
              setSearchOpen((v) => !v);
              setAaOpen(false);
              setDrawerOpen(false);
            }}
            title="Search inside book"
            aria-label="Search inside book"
            style={{
              borderColor: searchOpen ? '#d97706' : borderColor,
              color: searchOpen ? '#d97706' : textColor,
            }}
            className="w-9 h-9 flex items-center justify-center border hover:opacity-85 cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>

          {/* Single Fullscreen Toggle Button (far right of bottom bar) */}
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            style={{ borderColor, color: textColor }}
            className="w-9 h-9 flex items-center justify-center border hover:opacity-85 cursor-pointer shrink-0"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </footer>

      {/* Chapters & Highlights Slide-Over Drawer */}
      {drawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Chapters and Highlights"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex justify-start"
        >
          <div
            style={{ backgroundColor: activeTheme.pageBg, borderColor, color: textColor }}
            className="w-full max-w-[340px] h-full border-r shadow-2xl flex flex-col"
          >
            <div className="px-4 py-3.5 border-b flex items-center justify-between" style={{ borderColor }}>
              <div className="flex items-center gap-2 min-w-0">
                <BookOpen className="w-4 h-4 text-amber-600 shrink-0" />
                <h2 className="font-display text-base truncate">{brochure.title}</h2>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close chapters drawer"
                className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 border-b text-xs font-medium" style={{ borderColor }}>
              <button
                type="button"
                onClick={() => setDrawerTab('chapters')}
                style={{
                  borderBottomColor: drawerTab === 'chapters' ? '#d97706' : 'transparent',
                  color: drawerTab === 'chapters' ? '#d97706' : mutedColor,
                }}
                className="py-2.5 border-b-2 cursor-pointer"
              >
                Chapters ({flatToc.length})
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('highlights')}
                style={{
                  borderBottomColor: drawerTab === 'highlights' ? '#d97706' : 'transparent',
                  color: drawerTab === 'highlights' ? '#d97706' : mutedColor,
                }}
                className="py-2.5 border-b-2 cursor-pointer"
              >
                Highlights ({highlights.length})
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {drawerTab === 'chapters' ? (
                flatToc.length === 0 ? (
                  <p className="text-xs text-center py-8" style={{ color: mutedColor }}>
                    No table of contents entries embedded in this eBook.
                  </p>
                ) : (
                  flatToc.map(({ item, depth }, idx) => (
                    <button
                      key={`${item.href}-${idx}`}
                      type="button"
                      onClick={() => handleJumpToHref(item.href)}
                      style={{
                        paddingLeft: `${12 + depth * 14}px`,
                        borderColor: 'transparent',
                        color: textColor,
                      }}
                      className="w-full text-left py-2.5 pr-3 text-xs hover:bg-amber-500/10 rounded-sm transition cursor-pointer flex items-center justify-between gap-2"
                    >
                      <span className="truncate">{item.label.trim() || `Chapter ${idx + 1}`}</span>
                    </button>
                  ))
                )
              ) : highlights.length === 0 ? (
                <p className="text-xs text-center py-8 px-4 leading-relaxed" style={{ color: mutedColor }}>
                  Select any sentence inside the book to highlight it in Yellow, Green, or Pink.
                  Saved highlights stay right here on this device.
                </p>
              ) : (
                highlights.map((hl) => (
                  <div
                    key={hl.id}
                    style={{ borderColor }}
                    className="p-3 border space-y-1.5 rounded-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.1em]"
                        style={{ color: mutedColor }}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full inline-block"
                          style={{ backgroundColor: HIGHLIGHT_COLOR_STYLES[hl.color].swatch }}
                        />
                        {hl.chapterTitle}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteHighlight(hl)}
                        aria-label="Delete highlight"
                        className="p-1 opacity-60 hover:opacity-100 hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleJumpToCfi(hl.cfiRange)}
                      className="text-left text-xs leading-relaxed line-clamp-3 hover:underline cursor-pointer w-full"
                    >
                      “{hl.text}”
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Keyword Search Slide-Over Drawer */}
      {searchOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Search inside eBook"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSearchOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex justify-end"
        >
          <div
            style={{ backgroundColor: activeTheme.pageBg, borderColor, color: textColor }}
            className="w-full max-w-[350px] h-full border-l shadow-2xl flex flex-col"
          >
            <div className="px-4 py-3.5 border-b flex items-center justify-between" style={{ borderColor }}>
              <span className="font-mono text-[11px] uppercase tracking-[0.16em]">
                Search Inside Book
              </span>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search drawer"
                className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRunSearch} className="p-3 border-b flex gap-2" style={{ borderColor }}>
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search keyword or phrase…"
                style={{ borderColor, color: textColor, backgroundColor: 'transparent' }}
                className="flex-1 h-9 px-3 border text-xs focus:outline-none focus:border-amber-600"
              />
              <button
                type="submit"
                disabled={searching || !searchQuery.trim()}
                className="h-9 px-3.5 bg-amber-600 text-white text-xs font-medium disabled:opacity-45 cursor-pointer"
              >
                {searching ? '…' : 'Find'}
              </button>
            </form>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {searching && (
                <p className="text-xs text-center py-8" style={{ color: mutedColor }}>
                  Searching chapters…
                </p>
              )}
              {!searching && searchDone && searchResults.length === 0 && (
                <p className="text-xs text-center py-8" style={{ color: mutedColor }}>
                  No matches found for “{searchQuery.trim()}”.
                </p>
              )}
              {searchResults.map((hit, idx) => (
                <button
                  key={`${hit.cfi}-${idx}`}
                  type="button"
                  onClick={() => {
                    void handleJumpToSearchHit(hit);
                    setSearchOpen(false);
                  }}
                  style={{ borderColor }}
                  className="w-full text-left p-2.5 border hover:bg-orange-500/10 transition cursor-pointer space-y-1"
                >
                  <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-amber-600">
                    {hit.chapterTitle}
                  </p>
                  <p className="text-xs leading-relaxed line-clamp-3">
                    {hit.excerpt || 'Jump to matching passage'}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Studio Hindi & English AI Audio Book Player wired to active EPUB text */}
      <AudioBookMiniPlayer
        open={audioOpen}
        onClose={() => setAudioOpen(false)}
        bookId={brochure.id}
        bookTitle={brochure.title}
        pdfDoc={null}
        visiblePageNumbers={[currentChapterNumber]}
        freeVisiblePageNumbers={isCurrentChapterLocked ? [] : [currentChapterNumber]}
        canGoNext={!atEnd || currentChapterIdx < chapterCount - 1}
        onAutoFlipNext={goNext}
        isVideoPlaying={false}
        onSpeakingChange={setAudioSpeaking}
        externalTextProvider={extractVisibleEpubParagraphs}
        externalSpreadToken={spreadToken || currentCfi}
      />
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(readerNode, document.body) : readerNode;
}
