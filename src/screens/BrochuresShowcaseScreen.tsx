import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  FolderPlus,
  Layers,
  Lock,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { EpubBookReader } from '../components/brochures/EpubBookReader';
import { IssuuFlipbookReader } from '../components/brochures/IssuuFlipbookReader';
import { PWAInstallButton } from '../components/pwa/PWAInstallButton';
import { resolveAppBranding } from '../utils/appBranding';
import { exitDocumentFullscreen, requestElementFullscreen } from '../utils/readerFullscreen';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import { listPublicBrochures } from '../services/brochureService';
import {
  type BrochureRecord,
  getBrochureFileFormat,
  getEffectiveAccessType,
} from '../types/brochure';
import type { StorefrontRoute } from '../types/storefront';
import {
  createUserStack,
  deleteUserStack,
  getStackIdsForBook,
  loadReadingHistory,
  loadUserStacks,
  type ReadingHistoryItem,
  recordReadingProgress,
  removeReadingHistoryItem,
  renameUserStack,
  toggleBookInStack,
  type UserBookStack,
} from '../utils/brochureLibraryPrefs';

interface BrochuresShowcaseScreenProps {
  onBackToWebsite: () => void;
  onNavigateSection?: (route: StorefrontRoute) => void;
}

const DEFAULT_FILTER_CATEGORIES = [
  'All',
  'Corporate',
  'Product Catalog',
  'Menu & Catering',
  'Event',
];

const SUGGESTED_STACK_NAMES = ['Favorite Recipes', 'Must Read', 'Seasonal Picks'];
const MAX_BOOKS_PER_SHELF = 15;

function chunkItems<T>(items: T[], size: number): T[][] {
  if (items.length <= size) return items.length > 0 ? [items] : [];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function parseBrochureDeepLink(): { id: string | null; page: number } {
  if (typeof window === 'undefined') return { id: null, page: 1 };

  const pathMatch = window.location.pathname.match(/^\/brochures\/([^/]+)(?:\/(\d+))?\/?$/i);
  if (pathMatch) {
    const id = decodeURIComponent(pathMatch[1]);
    const page = pathMatch[2] ? Math.max(1, Number(pathMatch[2]) || 1) : 1;
    return { id, page };
  }

  const params = new URLSearchParams(window.location.search);
  const openParam = params.get('open');
  if (openParam) {
    const parts = openParam.split('/');
    const id = parts[0] || null;
    const rawPage = parts[1] || params.get('page');
    const page = rawPage ? Math.max(1, Number(rawPage) || 1) : 1;
    return { id, page };
  }

  const rawHash = (window.location.hash || '').replace(/^#\/?/, '').trim();
  if (rawHash) {
    const cleanedHash = rawHash.replace(/^brochures\/?/i, '');
    const hashMatch = cleanedHash.match(/^([^/?#]+)(?:\/(\d+))?$/);
    if (hashMatch) {
      const id = decodeURIComponent(hashMatch[1]);
      const page = hashMatch[2] ? Math.max(1, Number(hashMatch[2]) || 1) : 1;
      return { id, page };
    }
  }

  return { id: null, page: 1 };
}

/**
 * Realistic 3D Hardcover Book preserving the cover's true uncropped original aspect ratio
 * (A4, A5, square, or wide horizontal brochures).
 */
function HardcoverBook3D({
  brochure,
  variant = 'shelf',
  overlay,
}: {
  brochure: BrochureRecord;
  variant?: 'shelf' | 'modal';
  overlay?: React.ReactNode;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(brochure.coverThumbnailUrl && !imgFailed);

  useEffect(() => {
    setImgFailed(false);
  }, [brochure.coverThumbnailUrl]);

  const imgHeightClass =
    variant === 'modal'
      ? 'max-h-[260px] sm:max-h-[300px] max-w-full'
      : 'max-h-[165px] sm:max-h-[215px] max-w-full';

  const fallbackSizeClass =
    variant === 'modal'
      ? 'w-[175px] h-[240px] sm:w-[195px] sm:h-[265px] p-5'
      : 'w-[116px] h-[158px] sm:w-[148px] sm:h-[202px] p-3.5';

  return (
    <div className="oms-book-perspective relative inline-flex max-w-full items-end justify-center">
      <div className="oms-book-3d max-w-full">
        {/* Main Uncropped Cover Face */}
        <div className="relative overflow-hidden rounded-l-[1px] bg-[#2a2421] text-[#fbf9f5]">
          {showImage ? (
            <img
              src={brochure.coverThumbnailUrl}
              alt={brochure.title}
              referrerPolicy="no-referrer"
              loading="lazy"
              draggable={false}
              onError={() => setImgFailed(true)}
              className={`block h-auto w-auto object-contain select-none ${imgHeightClass}`}
            />
          ) : (
            <div
              className={`flex flex-col justify-between bg-gradient-to-br from-[#3a312b] via-[#27211d] to-[#171412] ${fallbackSizeClass}`}
            >
              <span className="font-mono text-[8px] sm:text-[9px] uppercase tracking-[0.16em] text-[#d6cfc2] truncate">
                {brochure.category}
              </span>
              <div>
                <h3
                  className={`font-display leading-snug text-[#fbf9f5] line-clamp-3 ${
                    variant === 'modal' ? 'text-xl' : 'text-sm sm:text-base'
                  }`}
                >
                  {brochure.title}
                </h3>
                <div className="w-7 h-px bg-[#d6cfc2]/45 mt-2" />
              </div>
              <span className="font-mono text-[9px] tabular-nums text-[#a8a29e]">
                {brochure.totalPages} {brochure.totalPages === 1 ? 'Page' : 'Pages'}
              </span>
            </div>
          )}

          {/* Realistic Left Book Spine Crease Gradient */}
          <div
            aria-hidden="true"
            className="oms-book-spine-sheen absolute inset-y-0 left-0 w-[14px] pointer-events-none"
          />

          {/* Subtle Cover Edge Sheen */}
          <div
            aria-hidden="true"
            className="absolute inset-0 ring-1 ring-inset ring-black/10 pointer-events-none"
          />

          {overlay}
        </div>

        {/* Crisp 3D Stacked Paper Page Edges along Right Side */}
        <div aria-hidden="true" className="oms-book-page-edges" />

        {/* True 3D Depth Face revealed during interactive hover tilt */}
        <div aria-hidden="true" className="oms-book-side-depth" />
      </div>

      {/* Grounded Ambient Contact Shadow resting on the shelf ledge */}
      <div aria-hidden="true" className="oms-book-contact-shadow" />
    </div>
  );
}

/**
 * Horizontal sliding bookshelf rack holding up to 15 bottom-aligned 3D books on an architectural shelf ledge.
 * Mobile (<640px): shows 2 full books side-by-side with smooth swipe snapping.
 * Desktop: natural variable-width placement + subtle left/right scroll chevrons.
 */
function SlidingShelfRack({
  label,
  countLabel,
  headerSlot,
  children,
}: {
  label?: string;
  countLabel?: string;
  headerSlot?: React.ReactNode;
  children: React.ReactNode;
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = scrollRef.current;
    if (!el) return;

    const ro = new ResizeObserver(updateScrollState);
    ro.observe(el);
    window.addEventListener('resize', updateScrollState);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateScrollState);
    };
  }, [updateScrollState, children]);

  const scrollByAmount = (direction: -1 | 1) => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = Math.max(260, Math.round(el.clientWidth * 0.72));
    el.scrollBy({ left: direction * distance, behavior: 'smooth' });
  };

  return (
    <div className="space-y-3">
      {(label || headerSlot) && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-0.5">
          {headerSlot ? (
            headerSlot
          ) : (
            <div className="inline-flex items-center gap-2.5 min-w-0">
              <span
                aria-hidden="true"
                className="w-1.5 h-3.5 rounded-[1px] bg-gradient-to-b from-[#c8a368] to-[#8c6738] shadow-[inset_0_1px_0_rgba(255,255,255,0.45)] shrink-0"
              />
              <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[#3a2a1d] truncate">
                {label}
              </h2>
              <span
                aria-hidden="true"
                className="hidden sm:inline-block w-10 h-px bg-gradient-to-r from-[#b08d57]/75 to-transparent"
              />
            </div>
          )}
          {countLabel && !headerSlot && (
            <span className="font-mono text-[10px] tabular-nums uppercase tracking-[0.12em] text-[#6e5a44] bg-[#f4eee4] border border-[#e0d4c0] px-2 py-0.5 rounded-[2px] shrink-0">
              {countLabel}
            </span>
          )}
        </div>
      )}

      <div className="relative group/rack">
        {/* Desktop Left Scroll Chevron */}
        {canScrollLeft && (
          <button
            type="button"
            onClick={() => scrollByAmount(-1)}
            aria-label="Scroll shelf left"
            className="hidden md:flex absolute left-2 top-[96px] z-30 w-9 h-9 rounded-full items-center justify-center bg-[#fbf9f5]/95 border border-[#d6cfc2] text-[#1c1917] shadow-md hover:bg-[#1c1917] hover:text-[#fbf9f5] hover:border-[#1c1917] transition-all opacity-0 group-hover/rack:opacity-100 focus:opacity-100 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}

        {/* Desktop Right Scroll Chevron */}
        {canScrollRight && (
          <button
            type="button"
            onClick={() => scrollByAmount(1)}
            aria-label="Scroll shelf right"
            className="hidden md:flex absolute right-2 top-[96px] z-30 w-9 h-9 rounded-full items-center justify-center bg-[#fbf9f5]/95 border border-[#d6cfc2] text-[#1c1917] shadow-md hover:bg-[#1c1917] hover:text-[#fbf9f5] hover:border-[#1c1917] transition-all opacity-0 group-hover/rack:opacity-100 focus:opacity-100 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        )}

        {/* Luxurious 3D Perspective Wooden Bookshelf Ledge (angled top surface + thick front lip + under-shelf wall shadow) */}
        <div
          aria-hidden="true"
          className="oms-wooden-shelf-3d absolute inset-x-0 bottom-[74px] z-0"
        >
          <div className="oms-wooden-shelf-top" />
          <div className="oms-wooden-shelf-lip" />
        </div>

        {/* Scrollable Track: Books seated directly onto top wooden plane (-6px overlap); refined gallery label strip sits cleanly below the shelf under-shadow */}
        <div
          ref={scrollRef}
          onScroll={updateScrollState}
          className="oms-shelf-scrollbar relative z-10 flex items-end gap-4 sm:gap-7 overflow-x-auto snap-x snap-mandatory scroll-smooth px-3 sm:px-6 pt-5"
        >
          {children}
        </div>
      </div>
    </div>
  );
}

export function BrochuresShowcaseScreen({
  onBackToWebsite,
  onNavigateSection,
}: BrochuresShowcaseScreenProps) {
  const { settings } = useOms();
  const { firebaseUser } = useAuth();

  const [brochures, setBrochures] = useState<BrochureRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'library' | 'stacks'>('library');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('All');

  // Persisted reading history & user-created editable stacks (localStorage)
  const [readingHistory, setReadingHistory] = useState<ReadingHistoryItem[]>(() =>
    loadReadingHistory()
  );
  const [userStacks, setUserStacks] = useState<UserBookStack[]>(() => loadUserStacks());

  // Quick-View Detail Modal
  const [quickViewBook, setQuickViewBook] = useState<BrochureRecord | null>(null);
  const [stackPopoverOpen, setStackPopoverOpen] = useState(false);
  const [popoverNewStackName, setPopoverNewStackName] = useState('');
  const stackPopoverRef = useRef<HTMLDivElement | null>(null);

  // My Stacks tab management states
  const [newStackInput, setNewStackInput] = useState('');
  const [editingStackId, setEditingStackId] = useState<string | null>(null);
  const [editingStackName, setEditingStackName] = useState('');
  const [confirmDeleteStackId, setConfirmDeleteStackId] = useState<string | null>(null);
  const [addBookPickerStackId, setAddBookPickerStackId] = useState<string | null>(null);

  // Active Flipbook Reader
  const [activeReader, setActiveReader] = useState<{
    brochure: BrochureRecord;
    initialPage: number;
  } | null>(null);

  const brandName = settings.theme.footerBrandTitle?.trim() || 'One More Scoop';

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    listPublicBrochures()
      .then((rows) => {
        if (!active) return;
        setBrochures(rows);

        const deepLink = parseBrochureDeepLink();
        if (deepLink.id) {
          const match = rows.find((r) => r.id === deepLink.id);
          if (match) {
            setActiveReader({ brochure: match, initialPage: deepLink.page });
          }
        }
      })
      .catch(() => {
        if (!active) return;
        setError('Unable to load the digital library right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // Close Quick-View modal on Escape & close "+ Save to Stack" dropdown on outside click
  useEffect(() => {
    if (!quickViewBook) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (stackPopoverOpen) {
          setStackPopoverOpen(false);
        } else {
          setQuickViewBook(null);
        }
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (
        stackPopoverOpen &&
        stackPopoverRef.current &&
        !stackPopoverRef.current.contains(e.target as Node)
      ) {
        setStackPopoverOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [quickViewBook, stackPopoverOpen]);

  const brochureById = useMemo(() => {
    const map = new Map<string, BrochureRecord>();
    brochures.forEach((b) => map.set(b.id, b));
    return map;
  }, [brochures]);

  const historyById = useMemo(() => {
    const map = new Map<string, ReadingHistoryItem>();
    readingHistory.forEach((h) => map.set(h.brochureId, h));
    return map;
  }, [readingHistory]);

  const continueReadingItems = useMemo(() => {
    return readingHistory
      .map((entry) => {
        const book = brochureById.get(entry.brochureId);
        if (!book) return null;
        const total = Math.max(1, entry.totalPages || book.totalPages || 1);
        const page = Math.max(1, Math.min(total, entry.lastPage || 1));
        const pct = Math.max(4, Math.min(100, Math.round((page / total) * 100)));
        return { book, page, total, pct };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .slice(0, MAX_BOOKS_PER_SHELF);
  }, [readingHistory, brochureById]);

  const categories = useMemo(() => {
    const distinct = new Set<string>(DEFAULT_FILTER_CATEGORIES);
    brochures.forEach((b) => {
      if (b.category?.trim()) distinct.add(b.category.trim());
    });
    return Array.from(distinct);
  }, [brochures]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return brochures.filter((b) => {
      if (activeCategory !== 'All' && b.category !== activeCategory) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        (b.subtitle || '').toLowerCase().includes(q) ||
        (b.description || '').toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q)
      );
    });
  }, [brochures, activeCategory, searchQuery]);

  // Organize library into 15-book horizontal sliding shelf racks (grouped by category in All view)
  const libraryShelves = useMemo(() => {
    const isFiltering = activeCategory !== 'All' || Boolean(searchQuery.trim());
    if (isFiltering) {
      const baseLabel = activeCategory !== 'All' ? activeCategory : 'Search Results';
      return chunkItems(filtered, MAX_BOOKS_PER_SHELF).map((items, idx, arr) => ({
        key: `filtered-${baseLabel}-${idx}`,
        label: arr.length > 1 ? `${baseLabel} · Shelf ${idx + 1}` : baseLabel,
        items,
      }));
    }

    const grouped = new Map<string, BrochureRecord[]>();
    filtered.forEach((b) => {
      const cat = b.category?.trim() || 'Featured Editions';
      if (!grouped.has(cat)) grouped.set(cat, []);
      grouped.get(cat)!.push(b);
    });

    const rows: Array<{ key: string; label: string; items: BrochureRecord[] }> = [];
    grouped.forEach((books, cat) => {
      chunkItems(books, MAX_BOOKS_PER_SHELF).forEach((chunk, idx, arr) => {
        rows.push({
          key: `cat-${cat}-${idx}`,
          label: arr.length > 1 ? `${cat} · Shelf ${idx + 1}` : cat,
          items: chunk,
        });
      });
    });
    return rows;
  }, [filtered, activeCategory, searchQuery]);

  const totalSavedBooksAcrossStacks = useMemo(() => {
    const ids = new Set<string>();
    userStacks.forEach((s) => s.brochureIds.forEach((id) => ids.add(id)));
    return ids.size;
  }, [userStacks]);

  const openBookQuickView = (book: BrochureRecord) => {
    setStackPopoverOpen(false);
    setPopoverNewStackName('');
    setQuickViewBook(book);
  };

  const openBrochureReader = useCallback((brochure: BrochureRecord, initialPage = 1) => {
    setQuickViewBook(null);
    setStackPopoverOpen(false);
    // Invoke native fullscreen directly inside the user click gesture (gracefully falls back to 100dvh)
    void requestElementFullscreen(document.documentElement);
    setActiveReader({ brochure, initialPage });
    setReadingHistory(recordReadingProgress(brochure.id, initialPage, brochure.totalPages || 1));
    try {
      const nextUrl =
        initialPage > 1
          ? `/brochures/${encodeURIComponent(brochure.id)}/${initialPage}`
          : `/brochures/${encodeURIComponent(brochure.id)}`;
      window.history.replaceState(null, '', nextUrl);
    } catch {
      // ignore history errors inside restricted frames
    }
  }, []);

  const closeBrochureReader = useCallback(() => {
    void exitDocumentFullscreen();
    setActiveReader(null);
    try {
      window.history.replaceState(null, '', '/#/brochures');
    } catch {
      // ignore
    }
  }, []);

  const handleReaderPageChange = useCallback(
    (pageNumber: number, totalPages: number) => {
      if (!activeReader) return;
      setReadingHistory(recordReadingProgress(activeReader.brochure.id, pageNumber, totalPages));
    },
    [activeReader]
  );

  const handleOpenContact = () => {
    closeBrochureReader();
    if (onNavigateSection) {
      onNavigateSection('contact');
    } else {
      onBackToWebsite();
    }
  };

  // Stack CRUD handlers
  const handleCreateStack = (rawName: string, autoAddBookId?: string) => {
    const name = rawName.trim();
    if (!name) return;
    const { stacks } = createUserStack(name, autoAddBookId);
    setUserStacks(stacks);
    setNewStackInput('');
    setPopoverNewStackName('');
  };

  const startRenameStack = (stack: UserBookStack) => {
    setConfirmDeleteStackId(null);
    setEditingStackId(stack.id);
    setEditingStackName(stack.name);
  };

  const commitRenameStack = (stackId: string) => {
    if (editingStackName.trim()) {
      setUserStacks(renameUserStack(stackId, editingStackName));
    }
    setEditingStackId(null);
    setEditingStackName('');
  };

  const handleDeleteStack = (stackId: string) => {
    setUserStacks(deleteUserStack(stackId));
    setConfirmDeleteStackId(null);
    if (addBookPickerStackId === stackId) setAddBookPickerStackId(null);
  };

  const handleToggleBookInStack = (stackId: string, brochureId: string) => {
    setUserStacks(toggleBookInStack(stackId, brochureId));
  };

  const handleDismissHistory = (e: React.MouseEvent, brochureId: string) => {
    e.stopPropagation();
    setReadingHistory(removeReadingHistoryItem(brochureId));
  };

  const visitorWatermarkIdentity =
    firebaseUser?.email || (firebaseUser?.uid ? `ID:${firebaseUser.uid.slice(0, 8)}` : undefined);

  const quickViewCanDownload =
    quickViewBook !== null &&
    getEffectiveAccessType(quickViewBook) === 'FREE' &&
    Boolean(quickViewBook.allowDownload);

  const quickViewHistory = quickViewBook ? historyById.get(quickViewBook.id) : undefined;
  const quickViewStackIds = quickViewBook ? getStackIdsForBook(userStacks, quickViewBook.id) : [];

  return (
    <div className="min-h-screen bg-[#fbf9f5] text-[#1c1917] flex flex-col">
      {/* Minimalist Editorial Top Bar */}
      <header className="sticky top-0 z-40 oms-safe-top bg-[#fbf9f5]/94 backdrop-blur-md border-b border-[#e5ded3]">
        <div className="max-w-7xl h-[60px] mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={onBackToWebsite}
            className="font-display text-lg sm:text-xl tracking-tight text-[#1c1917] hover:opacity-75 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
          >
            {brandName}
          </button>

          <nav
            aria-label="Library navigation"
            className="hidden md:flex items-center gap-7 text-xs font-medium text-[#57534e]"
          >
            <button
              type="button"
              onClick={() => (onNavigateSection ? onNavigateSection('home') : onBackToWebsite())}
              className="hover:text-[#1c1917] hover:underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => (onNavigateSection ? onNavigateSection('menu') : onBackToWebsite())}
              className="hover:text-[#1c1917] hover:underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Menu
            </button>
            <button
              type="button"
              onClick={() =>
                onNavigateSection ? onNavigateSection('catering') : onBackToWebsite()
              }
              className="hover:text-[#1c1917] hover:underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Catering
            </button>
            <button
              type="button"
              onClick={() =>
                onNavigateSection ? onNavigateSection('contact') : onBackToWebsite()
              }
              className="hover:text-[#1c1917] hover:underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Contact
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {(() => {
              const appBranding = resolveAppBranding(settings);
              return (
                <PWAInstallButton
                  compact
                  alwaysShow={appBranding.showHomeDownloadBanner}
                  showInstalledBadge
                  appIconUrl={
                    appBranding.iosSquircleIconUrl ||
                    appBranding.appleTouchIconUrl ||
                    appBranding.appIconUrl
                  }
                  appName={appBranding.appName}
                />
              );
            })()}
            <button
              type="button"
              onClick={onBackToWebsite}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#d6cfc2] bg-white/80 text-xs font-medium text-[#1c1917] hover:bg-[#1c1917] hover:text-[#fbf9f5] hover:border-[#1c1917] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Back to Website</span>
              <span className="sm:hidden">Home</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-10">
        {/* Compact Editorial Library Heading & Primary View Switch */}
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-6 border-b border-[#e5ded3]">
          <div className="max-w-xl">
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#78716c] mb-1.5">
              Digital Library &amp; Recipe Bookshelf
            </p>
            <h1 className="font-display text-3xl sm:text-4xl leading-[1.1] tracking-tight text-[#1c1917]">
              Brochures, Books &amp; Catalogs
            </h1>
            <p className="text-sm text-[#57534e] mt-1.5 leading-relaxed">
              Every edition sits in its true original proportion. Browse by shelf, resume reading,
              or curate your own stacks.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Library sections"
            className="inline-flex items-center border border-[#d6cfc2] bg-white/75 p-0.5 self-start md:self-auto shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'library'}
              onClick={() => setActiveTab('library')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'library'
                  ? 'bg-[#1c1917] text-[#fbf9f5]'
                  : 'text-[#57534e] hover:text-[#1c1917]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              All Books
              <span
                className={`font-mono text-[10px] tabular-nums ml-0.5 ${
                  activeTab === 'library' ? 'text-[#fbf9f5]/70' : 'text-[#a8a29e]'
                }`}
              >
                {brochures.length}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'stacks'}
              onClick={() => setActiveTab('stacks')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'stacks'
                  ? 'bg-[#1c1917] text-[#fbf9f5]'
                  : 'text-[#57534e] hover:text-[#1c1917]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              My Stacks
              <span
                className={`font-mono text-[10px] tabular-nums ml-0.5 ${
                  activeTab === 'stacks' ? 'text-[#fbf9f5]/70' : 'text-[#a8a29e]'
                }`}
              >
                {userStacks.length}
              </span>
            </button>
          </div>
        </section>

        {/* Continue Reading Horizontal 3D Bookshelf Rack */}
        {!loading && !error && continueReadingItems.length > 0 && activeTab === 'library' && (
          <section aria-label="Continue Reading">
            <SlidingShelfRack
              label="Continue Reading"
              countLabel={`${continueReadingItems.length} recent`}
            >
              {continueReadingItems.map(({ book, page, total, pct }) => (
                <article
                  key={book.id}
                  className="relative flex-none w-[calc((100%-16px)/2)] sm:w-auto sm:max-w-[260px] snap-start flex flex-col justify-end"
                >
                  <button
                    type="button"
                    onClick={() => openBrochureReader(book, page)}
                    className="oms-book-trigger group relative flex flex-col items-center sm:items-start text-left cursor-pointer"
                  >
                    {/* Bottom-aligned Book Slot seated -6px onto the angled oak wood surface */}
                    <div className="relative flex items-end justify-center w-full min-h-[168px] sm:min-h-[218px] pb-[91px] sm:pb-[93px]">
                      <div className="relative">
                        <span
                          role="button"
                          tabIndex={0}
                          onClick={(e) => handleDismissHistory(e, book.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              e.stopPropagation();
                              setReadingHistory(removeReadingHistoryItem(book.id));
                            }
                          }}
                          aria-label={`Remove ${book.title} from Continue Reading`}
                          title="Remove from history"
                          className="absolute -top-2 -right-2 z-20 w-5 h-5 rounded-full bg-[#1c1917] text-[#fbf9f5] flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer shadow-md"
                        >
                          <X className="w-3 h-3" />
                        </span>
                        <HardcoverBook3D brochure={book} />
                      </div>
                    </div>

                    {/* Refined gallery label strip cleanly below the shelf under-shadow */}
                    <div className="absolute inset-x-0 bottom-0 h-[66px] pt-2.5 flex flex-col justify-start space-y-1.5">
                      <p className="font-display text-[13px] sm:text-sm font-medium text-[#1c1917] leading-tight line-clamp-1">
                        {book.title}
                      </p>
                      <div className="h-[3px] w-full bg-[#e5ded3] overflow-hidden rounded-full">
                        <div
                          className="h-full bg-[#1c1917] transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="font-mono text-[10px] tabular-nums text-[#78716c]">
                        Page {page} / {total}
                      </p>
                    </div>
                  </button>
                </article>
              ))}
            </SlidingShelfRack>
          </section>
        )}

        {/* TAB 1: All Books Bottom-Aligned 3D Bookshelf Racks */}
        {activeTab === 'library' && (
          <div className="space-y-8">
            {/* Search & Category Filter Row */}
            <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="relative w-full sm:w-72 shrink-0">
                <Search className="w-3.5 h-3.5 text-[#78716c] absolute left-0 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search library…"
                  aria-label="Search brochures and books"
                  className="w-full h-9 pl-5 pr-6 bg-transparent border-b border-[#d6cfc2] text-xs sm:text-sm text-[#1c1917] placeholder:text-[#a8a29e] focus:outline-none focus:border-[#1c1917]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-0 top-1/2 -translate-y-1/2 text-[#78716c] hover:text-[#1c1917] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div
                role="tablist"
                aria-label="Filter library by category"
                className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1 [scrollbar-width:none]"
              >
                {categories.map((cat) => {
                  const selected = activeCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveCategory(cat)}
                      className={`px-3 py-1.5 text-[11px] tracking-wide whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                        selected
                          ? 'bg-[#1c1917] text-[#fbf9f5] border-[#1c1917]'
                          : 'bg-white/60 text-[#57534e] border-[#e5ded3] hover:border-[#1c1917]/50 hover:text-[#1c1917]'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Bookshelf Rack States */}
            {loading ? (
              <SlidingShelfRack label="Loading Bookshelf">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="flex-none w-[calc((100%-16px)/2)] sm:w-[144px] flex flex-col justify-end animate-pulse"
                  >
                    <div className="flex items-end justify-center pb-[91px] sm:pb-[93px]">
                      <div
                        className={`w-[116px] sm:w-[138px] rounded-[2px] bg-[#ebe6dd] ${
                          idx % 3 === 0
                            ? 'h-[160px] sm:h-[205px]'
                            : idx % 3 === 1
                              ? 'h-[135px] sm:h-[170px]'
                              : 'h-[145px] sm:h-[188px]'
                        }`}
                      />
                    </div>
                  </div>
                ))}
              </SlidingShelfRack>
            ) : error ? (
              <div className="py-16 text-center max-w-md mx-auto">
                <BookOpen className="w-7 h-7 text-[#a8a29e] mx-auto mb-3" />
                <h2 className="font-display text-2xl text-[#1c1917] mb-1.5">Library Unavailable</h2>
                <p className="text-sm text-[#57534e]">{error}</p>
              </div>
            ) : libraryShelves.length === 0 ? (
              <div className="py-16 text-center max-w-md mx-auto">
                <BookOpen className="w-7 h-7 text-[#a8a29e] mx-auto mb-3" />
                <h2 className="font-display text-2xl text-[#1c1917] mb-1.5">
                  {brochures.length === 0 ? 'New Editions Coming Soon' : 'No Matching Books'}
                </h2>
                <p className="text-sm text-[#57534e] leading-relaxed">
                  {brochures.length === 0
                    ? 'Our curated digital brochures and recipe books will appear here as soon as they are published.'
                    : 'Try clearing your search query or switching categories.'}
                </p>
              </div>
            ) : (
              <div className="space-y-10">
                {libraryShelves.map((shelf) => (
                  <section key={shelf.key} aria-label={shelf.label}>
                    <SlidingShelfRack
                      label={shelf.label}
                      countLabel={`${shelf.items.length} ${shelf.items.length === 1 ? 'book' : 'books'}`}
                    >
                      {shelf.items.map((item) => {
                        const isPremium = getEffectiveAccessType(item) === 'PAID';
                        const savedCount = getStackIdsForBook(userStacks, item.id).length;

                        return (
                          <article
                            key={item.id}
                            className="flex-none w-[calc((100%-16px)/2)] sm:w-auto sm:max-w-[260px] snap-start flex flex-col justify-end"
                          >
                            <button
                              type="button"
                              onClick={() => openBookQuickView(item)}
                              aria-label={`View details for ${item.title}`}
                              className="oms-book-trigger group relative flex flex-col items-center text-left cursor-pointer w-full"
                            >
                              {/* True Uncropped 3D Hardcover seated -6px onto the angled oak wood surface */}
                              <div className="flex items-end justify-center w-full min-h-[168px] sm:min-h-[218px] pb-[91px] sm:pb-[93px]">
                                <HardcoverBook3D
                                  brochure={item}
                                  overlay={
                                    savedCount > 0 ? (
                                      <span
                                        title={`Saved in ${savedCount} stack${savedCount === 1 ? '' : 's'}`}
                                        className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#1c1917]/84 text-[#fbf9f5] flex items-center justify-center shadow-sm"
                                      >
                                        <Bookmark className="w-2.5 h-2.5 fill-current" />
                                      </span>
                                    ) : undefined
                                  }
                                />
                              </div>

                              {/* Refined gallery label strip cleanly below the shelf under-shadow */}
                              <div className="absolute inset-x-0 bottom-0 h-[66px] pt-2.5 flex flex-col justify-start">
                                <h3 className="font-display text-[13px] sm:text-sm leading-tight text-[#1c1917] group-hover:underline underline-offset-2 line-clamp-1">
                                  {item.title}
                                </h3>
                                <div className="mt-1.5 flex items-center justify-between gap-1.5 text-[10px] text-[#78716c]">
                                  <span className="inline-flex items-center gap-1 min-w-0 truncate">
                                    <span
                                      className={`font-mono text-[8px] uppercase tracking-[0.08em] px-1 py-px rounded-[2px] border shrink-0 ${
                                        getBrochureFileFormat(item) === 'epub'
                                          ? 'bg-violet-50 border-violet-300/80 text-violet-900'
                                          : 'bg-[#f2ede4] border-[#d6cfc2] text-[#57534e]'
                                      }`}
                                    >
                                      {getBrochureFileFormat(item) === 'epub' ? 'EPUB' : 'PDF'}
                                    </span>
                                    <span className="font-mono tabular-nums truncate">
                                      {item.totalPages} {getBrochureFileFormat(item) === 'epub' ? 'ch' : item.totalPages === 1 ? 'pg' : 'pgs'}
                                    </span>
                                  </span>
                                  <span
                                    className={`inline-flex items-center gap-0.5 font-mono uppercase tracking-[0.1em] font-medium px-1.5 py-0.5 rounded-[2px] shrink-0 ${
                                      isPremium
                                        ? 'bg-amber-100/90 text-amber-900 border border-amber-300/70'
                                        : 'bg-emerald-50 text-emerald-900 border border-emerald-200/80'
                                    }`}
                                  >
                                    {isPremium && <Lock className="w-2.5 h-2.5" />}
                                    {isPremium ? 'PREMIUM' : 'FREE'}
                                  </span>
                                </div>
                              </div>
                            </button>
                          </article>
                        );
                      })}
                    </SlidingShelfRack>
                  </section>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: My Stacks (Architectural Bottom-Aligned 3D Bookshelf Racks) */}
        {activeTab === 'stacks' && (
          <section aria-label="My Reading Stacks" className="space-y-8">
            {/* Create New Stack Bar */}
            <div className="p-5 sm:p-6 bg-white/80 border border-[#e5ded3] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl text-[#1c1917]">Curate Your Reading Stacks</h2>
                <p className="text-xs sm:text-sm text-[#57534e] mt-0.5">
                  Organize favorite books and catalogs onto personal sliding shelves saved locally
                  {totalSavedBooksAcrossStacks > 0
                    ? ` · ${totalSavedBooksAcrossStacks} saved`
                    : ''}
                  .
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleCreateStack(newStackInput);
                }}
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto"
              >
                <input
                  type="text"
                  maxLength={48}
                  value={newStackInput}
                  onChange={(e) => setNewStackInput(e.target.value)}
                  placeholder="New stack name (e.g., Favorite Recipes)"
                  aria-label="New stack name"
                  className="h-10 px-3 bg-[#fbf9f5] border border-[#d6cfc2] text-sm text-[#1c1917] placeholder:text-[#a8a29e] focus:outline-none focus:border-[#1c1917] sm:w-64"
                />
                <button
                  type="submit"
                  disabled={!newStackInput.trim()}
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-4 bg-[#1c1917] text-[#fbf9f5] text-xs font-medium hover:bg-[#322d29] disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create Stack
                </button>
              </form>
            </div>

            {userStacks.length === 0 ? (
              <div className="py-12 px-4 border border-dashed border-[#d6cfc2] text-center space-y-4">
                <FolderPlus className="w-8 h-8 text-[#a8a29e] mx-auto" />
                <div className="max-w-md mx-auto">
                  <h3 className="font-display text-xl text-[#1c1917] mb-1">No Stacks Yet</h3>
                  <p className="text-sm text-[#57534e]">
                    Create your first custom bookshelf above, or start quickly with a suggestion:
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {SUGGESTED_STACK_NAMES.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleCreateStack(preset)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#d6cfc2] bg-white text-xs text-[#1c1917] hover:border-[#1c1917] hover:bg-[#f4efe6] transition-colors cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-10">
                {userStacks.map((stack) => {
                  const stackBooks = stack.brochureIds
                    .map((id) => brochureById.get(id))
                    .filter((b): b is BrochureRecord => Boolean(b));
                  const stackChunks = chunkItems(stackBooks, MAX_BOOKS_PER_SHELF);
                  const isEditing = editingStackId === stack.id;
                  const isConfirmingDelete = confirmDeleteStackId === stack.id;
                  const isPickingBooks = addBookPickerStackId === stack.id;

                  const stackHeader = (
                    <div className="w-full flex flex-wrap items-center justify-between gap-3 pb-1">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        {isEditing ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              commitRenameStack(stack.id);
                            }}
                            className="flex items-center gap-2 w-full max-w-sm"
                          >
                            <input
                              type="text"
                              autoFocus
                              maxLength={48}
                              value={editingStackName}
                              onChange={(e) => setEditingStackName(e.target.value)}
                              aria-label="Edit stack name"
                              className="flex-1 h-8 px-2.5 bg-white border border-[#1c1917] text-sm font-medium text-[#1c1917] focus:outline-none"
                            />
                            <button
                              type="submit"
                              className="h-8 px-2.5 bg-[#1c1917] text-[#fbf9f5] text-[11px] font-medium cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingStackId(null)}
                              className="h-8 px-2 border border-[#d6cfc2] bg-white text-[#57534e] text-[11px] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </form>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => startRenameStack(stack)}
                              title="Click to rename stack"
                              className="font-display text-2xl text-[#1c1917] hover:underline underline-offset-4 truncate cursor-pointer text-left"
                            >
                              {stack.name}
                            </button>
                            <span className="font-mono text-[10px] tabular-nums uppercase tracking-[0.14em] text-[#78716c] shrink-0">
                              {stackBooks.length} {stackBooks.length === 1 ? 'book' : 'books'}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setAddBookPickerStackId(isPickingBooks ? null : stack.id)
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 border text-[11px] font-medium transition-colors cursor-pointer ${
                            isPickingBooks
                              ? 'bg-[#1c1917] text-[#fbf9f5] border-[#1c1917]'
                              : 'bg-white text-[#1c1917] border-[#d6cfc2] hover:border-[#1c1917]'
                          }`}
                        >
                          <Plus className="w-3 h-3" />
                          Add Books
                        </button>

                        {!isEditing && (
                          <button
                            type="button"
                            onClick={() => startRenameStack(stack)}
                            aria-label={`Rename ${stack.name}`}
                            title="Rename stack"
                            className="p-1.5 border border-[#e5ded3] bg-white text-[#57534e] hover:text-[#1c1917] hover:border-[#1c1917] transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {isConfirmingDelete ? (
                          <div className="inline-flex items-center gap-1 pl-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteStack(stack.id)}
                              className="px-2.5 py-1.5 bg-[#9f1239] text-white text-[11px] font-medium cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteStackId(null)}
                              className="px-2 py-1.5 border border-[#d6cfc2] bg-white text-[#57534e] text-[11px] cursor-pointer"
                            >
                              Keep
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteStackId(stack.id)}
                            aria-label={`Delete ${stack.name}`}
                            title="Delete stack"
                            className="p-1.5 border border-[#e5ded3] bg-white text-[#78716c] hover:text-[#9f1239] hover:border-[#fecdd3] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );

                  return (
                    <article key={stack.id} className="space-y-4">
                      {stackHeader}

                      {/* Inline Book Picker */}
                      {isPickingBooks && (
                        <div className="p-3.5 bg-white border border-[#e5ded3] space-y-2.5">
                          <div className="flex items-center justify-between">
                            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#57534e]">
                              Select books for “{stack.name}”
                            </p>
                            <button
                              type="button"
                              onClick={() => setAddBookPickerStackId(null)}
                              className="text-[11px] text-[#57534e] hover:text-[#1c1917] cursor-pointer"
                            >
                              Done
                            </button>
                          </div>
                          {brochures.length === 0 ? (
                            <p className="text-xs text-[#78716c]">No books available yet.</p>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
                              {brochures.map((b) => {
                                const inStack = stack.brochureIds.includes(b.id);
                                return (
                                  <button
                                    key={b.id}
                                    type="button"
                                    onClick={() => handleToggleBookInStack(stack.id, b.id)}
                                    className={`flex items-center justify-between gap-2 px-3 py-2 text-left border text-xs transition-colors cursor-pointer ${
                                      inStack
                                        ? 'border-[#1c1917] bg-[#f4efe6] text-[#1c1917] font-medium'
                                        : 'border-[#e5ded3] bg-[#fbf9f5] text-[#57534e] hover:border-[#1c1917]/50'
                                    }`}
                                  >
                                    <span className="truncate">{b.title}</span>
                                    <span
                                      className={`w-4 h-4 shrink-0 flex items-center justify-center border ${
                                        inStack
                                          ? 'bg-[#1c1917] border-[#1c1917] text-[#fbf9f5]'
                                          : 'border-[#d6cfc2] bg-white'
                                      }`}
                                    >
                                      {inStack && <Check className="w-2.5 h-2.5" />}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}

                      {stackBooks.length === 0 ? (
                        <div className="py-7 px-4 bg-[#f5f1ea]/65 border border-dashed border-[#d6cfc2] flex flex-col sm:flex-row items-center justify-between gap-3">
                          <p className="text-xs text-[#57534e]">
                            This shelf is empty. Add books from your library or use “+ Save to Stack”
                            inside any book preview.
                          </p>
                          <button
                            type="button"
                            onClick={() => setAddBookPickerStackId(stack.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#1c1917] text-[11px] font-medium text-[#1c1917] hover:bg-[#1c1917] hover:text-[#fbf9f5] transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Plus className="w-3 h-3" />
                            Browse Books
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-6">
                          {stackChunks.map((chunk, chunkIdx) => (
                            <SlidingShelfRack
                              key={`${stack.id}-row-${chunkIdx}`}
                              label={stackChunks.length > 1 ? `Shelf ${chunkIdx + 1}` : undefined}
                            >
                              {chunk.map((book) => {
                                const isPremium = getEffectiveAccessType(book) === 'PAID';
                                return (
                                  <article
                                    key={book.id}
                                    className="flex-none w-[calc((100%-16px)/2)] sm:w-auto sm:max-w-[260px] snap-start flex flex-col justify-end"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => openBookQuickView(book)}
                                      className="oms-book-trigger group relative flex flex-col items-center text-left cursor-pointer w-full"
                                    >
                                      <div className="relative flex items-end justify-center w-full min-h-[168px] sm:min-h-[218px] pb-[91px] sm:pb-[93px]">
                                        <div className="relative">
                                          <span
                                            role="button"
                                            tabIndex={0}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleToggleBookInStack(stack.id, book.id);
                                            }}
                                            onKeyDown={(e) => {
                                              if (e.key === 'Enter' || e.key === ' ') {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                handleToggleBookInStack(stack.id, book.id);
                                              }
                                            }}
                                            aria-label={`Remove ${book.title} from ${stack.name}`}
                                            title="Remove from stack"
                                            className="absolute -top-2 -right-2 z-20 w-5 h-5 rounded-full bg-[#1c1917] text-[#fbf9f5] flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer shadow-md"
                                          >
                                            <X className="w-3 h-3" />
                                          </span>
                                          <HardcoverBook3D brochure={book} />
                                        </div>
                                      </div>

                                      <div className="absolute inset-x-0 bottom-0 h-[66px] pt-2.5 flex flex-col justify-start">
                                        <p className="font-display text-[13px] sm:text-sm leading-tight text-[#1c1917] group-hover:underline underline-offset-2 line-clamp-1">
                                          {book.title}
                                        </p>
                                        <div className="mt-1.5 flex items-center justify-between gap-1.5 text-[10px] text-[#78716c]">
                                          <span className="inline-flex items-center gap-1 min-w-0 truncate">
                                            <span
                                              className={`font-mono text-[8px] uppercase tracking-[0.08em] px-1 py-px rounded-[2px] border shrink-0 ${
                                                getBrochureFileFormat(book) === 'epub'
                                                  ? 'bg-violet-50 border-violet-300/80 text-violet-900'
                                                  : 'bg-[#f2ede4] border-[#d6cfc2] text-[#57534e]'
                                              }`}
                                            >
                                              {getBrochureFileFormat(book) === 'epub' ? 'EPUB' : 'PDF'}
                                            </span>
                                            <span className="font-mono tabular-nums truncate">
                                              {book.totalPages} {getBrochureFileFormat(book) === 'epub' ? 'ch' : book.totalPages === 1 ? 'pg' : 'pgs'}
                                            </span>
                                          </span>
                                          {isPremium ? (
                                            <span className="inline-flex items-center gap-0.5 font-mono uppercase tracking-[0.1em] font-medium px-1.5 py-0.5 rounded-[2px] bg-amber-100/90 text-amber-900 border border-amber-300/70 shrink-0">
                                              <Lock className="w-2.5 h-2.5" />
                                              PREMIUM
                                            </span>
                                          ) : (
                                            <span className="font-mono uppercase tracking-[0.1em] font-medium px-1.5 py-0.5 rounded-[2px] bg-emerald-50 text-emerald-900 border border-emerald-200/80 shrink-0">
                                              FREE
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    </button>
                                  </article>
                                );
                              })}
                            </SlidingShelfRack>
                          ))}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      <footer className="border-t border-[#e5ded3] py-7 px-4 sm:px-6 lg:px-8 text-center">
        <p className="text-xs text-[#78716c]">
          © {new Date().getFullYear()} {brandName} · Digital Library &amp; Recipe Bookshelf
        </p>
      </footer>

      {/* Book Quick-View Detail Modal */}
      {quickViewBook && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${quickViewBook.title} details`}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setStackPopoverOpen(false);
              setQuickViewBook(null);
            }
          }}
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
        >
          <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#fbf9f5] border border-[#d6cfc2] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.45)] p-5 sm:p-8">
            <button
              type="button"
              onClick={() => {
                setStackPopoverOpen(false);
                setQuickViewBook(null);
              }}
              aria-label="Close book preview"
              className="absolute top-3.5 right-3.5 w-8 h-8 flex items-center justify-center text-[#57534e] hover:text-[#1c1917] hover:bg-[#efeae1] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-6 sm:gap-8 items-center sm:items-start">
              {/* Uncropped 3D Hardcover Preview */}
              <div className="oms-book-trigger flex items-center justify-center sm:max-w-[230px] mx-auto sm:mx-0 py-2">
                <HardcoverBook3D brochure={quickViewBook} variant="modal" />
              </div>

              {/* Editorial Book Info & Controls */}
              <div className="space-y-4 min-w-0">
                <div className="flex flex-wrap items-center gap-2 pr-6">
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] px-2 py-0.5 bg-[#f2ede4] border border-[#d6cfc2] text-[#44403c]">
                    {quickViewBook.category}
                  </span>
                  <span
                    className={`font-mono text-[10px] uppercase tracking-[0.12em] font-medium px-2 py-0.5 border ${
                      getBrochureFileFormat(quickViewBook) === 'epub'
                        ? 'bg-violet-50 border-violet-300 text-violet-900'
                        : 'bg-stone-100 border-stone-300 text-stone-700'
                    }`}
                  >
                    {getBrochureFileFormat(quickViewBook) === 'epub' ? 'EPUB' : 'PDF'}
                  </span>
                  <span className="font-mono text-[10px] tabular-nums text-[#78716c]">
                    {quickViewBook.totalPages}{' '}
                    {getBrochureFileFormat(quickViewBook) === 'epub'
                      ? quickViewBook.totalPages === 1
                        ? 'Chapter'
                        : 'Chapters'
                      : quickViewBook.totalPages === 1
                        ? 'Page'
                        : 'Pages'}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.12em] font-medium px-2 py-0.5 ${
                      getEffectiveAccessType(quickViewBook) === 'PAID'
                        ? 'bg-amber-100 text-amber-900 border border-amber-300'
                        : 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                    }`}
                  >
                    {getEffectiveAccessType(quickViewBook) === 'PAID' && (
                      <Lock className="w-2.5 h-2.5" />
                    )}
                    {getEffectiveAccessType(quickViewBook) === 'PAID' ? 'PREMIUM' : 'FREE'}
                  </span>
                </div>

                <div>
                  <h2 className="font-display text-2xl sm:text-3xl leading-tight text-[#1c1917] text-balance">
                    {quickViewBook.title}
                  </h2>
                  {quickViewBook.author && (
                    <p className="text-xs font-medium text-[#78716c] mt-1">
                      by {quickViewBook.author}
                    </p>
                  )}
                  {quickViewBook.subtitle && (
                    <p className="text-sm text-[#57534e] mt-1.5 leading-relaxed">
                      {quickViewBook.subtitle}
                    </p>
                  )}
                </div>

                {quickViewBook.description?.trim() && (
                  <p className="text-sm text-[#44403c] leading-relaxed whitespace-pre-line border-t border-[#e5ded3] pt-3.5">
                    {quickViewBook.description.trim()}
                  </p>
                )}

                {/* Primary Actions: Read Book, + Save to Stack, Conditional Download PDF */}
                <div className="pt-2 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      openBrochureReader(quickViewBook, quickViewHistory?.lastPage || 1)
                    }
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#1c1917] text-[#fbf9f5] text-xs font-medium tracking-wide hover:bg-[#322d29] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    {quickViewHistory && quickViewHistory.lastPage > 1
                      ? `Read Book · Page ${quickViewHistory.lastPage}`
                      : 'Read Book'}
                  </button>

                  {/* + Save to Stack Quick Selector Dropdown */}
                  <div ref={stackPopoverRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setStackPopoverOpen((o) => !o)}
                      aria-expanded={stackPopoverOpen}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        quickViewStackIds.length > 0
                          ? 'border-[#1c1917] bg-[#f4efe6] text-[#1c1917]'
                          : 'border-[#d6cfc2] bg-white text-[#1c1917] hover:border-[#1c1917]'
                      }`}
                    >
                      <Bookmark
                        className={`w-3.5 h-3.5 ${quickViewStackIds.length > 0 ? 'fill-current' : ''}`}
                      />
                      {quickViewStackIds.length > 0
                        ? `Saved (${quickViewStackIds.length})`
                        : '+ Save to Stack'}
                      <ChevronDown className="w-3 h-3 opacity-70" />
                    </button>

                    {stackPopoverOpen && (
                      <div className="absolute left-0 sm:left-auto sm:right-0 bottom-full mb-2 w-64 bg-white border border-[#d6cfc2] shadow-xl z-20 p-3 space-y-2.5">
                        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#78716c]">
                          Save to Reading Stack
                        </p>

                        {userStacks.length > 0 ? (
                          <div className="max-h-40 overflow-y-auto space-y-1">
                            {userStacks.map((stack) => {
                              const checked = stack.brochureIds.includes(quickViewBook.id);
                              return (
                                <button
                                  key={stack.id}
                                  type="button"
                                  onClick={() =>
                                    handleToggleBookInStack(stack.id, quickViewBook.id)
                                  }
                                  className="w-full flex items-center justify-between gap-2 px-2 py-1.5 text-xs text-left text-[#1c1917] hover:bg-[#f7f4ee] cursor-pointer"
                                >
                                  <span className="truncate">{stack.name}</span>
                                  <span
                                    className={`w-4 h-4 shrink-0 flex items-center justify-center border ${
                                      checked
                                        ? 'bg-[#1c1917] border-[#1c1917] text-[#fbf9f5]'
                                        : 'border-[#d6cfc2] bg-white'
                                    }`}
                                  >
                                    {checked && <Check className="w-2.5 h-2.5" />}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-[11px] text-[#78716c]">
                            Create your first stack below to bookmark this book.
                          </p>
                        )}

                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleCreateStack(popoverNewStackName, quickViewBook.id);
                          }}
                          className="pt-2 border-t border-[#eee9df] flex items-center gap-1.5"
                        >
                          <input
                            type="text"
                            maxLength={48}
                            value={popoverNewStackName}
                            onChange={(e) => setPopoverNewStackName(e.target.value)}
                            placeholder="New stack name…"
                            aria-label="Create new stack"
                            className="flex-1 min-w-0 h-8 px-2 bg-[#fbf9f5] border border-[#d6cfc2] text-xs text-[#1c1917] focus:outline-none focus:border-[#1c1917]"
                          />
                          <button
                            type="submit"
                            disabled={!popoverNewStackName.trim()}
                            className="h-8 px-2.5 bg-[#1c1917] text-[#fbf9f5] text-[11px] font-medium disabled:opacity-40 cursor-pointer shrink-0"
                          >
                            Add
                          </button>
                        </form>
                      </div>
                    )}
                  </div>

                  {/* Strictly enforce DRM: show Download ONLY when FREE AND allowDownload === true */}
                  {quickViewCanDownload && (
                    <a
                      href={quickViewBook.fileUrl}
                      download={
                        quickViewBook.fileName ||
                        `${quickViewBook.title}.${getBrochureFileFormat(quickViewBook)}`
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 border border-[#d6cfc2] bg-white text-[#1c1917] text-xs font-medium hover:border-[#1c1917] hover:bg-[#f4efe6] transition-colors whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download {getBrochureFileFormat(quickViewBook) === 'epub' ? 'EPUB' : 'PDF'}
                    </a>
                  )}
                </div>

                {quickViewHistory && quickViewHistory.lastPage > 1 && (
                  <p className="font-mono text-[10px] tabular-nums text-[#78716c]">
                    Last read on Page {quickViewHistory.lastPage} of{' '}
                    {Math.max(quickViewBook.totalPages, quickViewHistory.totalPages)}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeReader &&
        (getBrochureFileFormat(activeReader.brochure) === 'epub' ? (
          <EpubBookReader
            brochure={activeReader.brochure}
            initialPage={activeReader.initialPage}
            visitorLabel={visitorWatermarkIdentity}
            onPageChange={handleReaderPageChange}
            onClose={closeBrochureReader}
            onContactUnlock={handleOpenContact}
          />
        ) : (
          <IssuuFlipbookReader
            brochure={activeReader.brochure}
            initialPage={activeReader.initialPage}
            visitorLabel={visitorWatermarkIdentity}
            onPageChange={handleReaderPageChange}
            onClose={closeBrochureReader}
            onContactUnlock={handleOpenContact}
          />
        ))}
    </div>
  );
}
