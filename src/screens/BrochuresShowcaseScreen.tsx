import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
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
import { IssuuFlipbookReader } from '../components/brochures/IssuuFlipbookReader';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import { listPublicBrochures } from '../services/brochureService';
import { type BrochureRecord, getEffectiveAccessType } from '../types/brochure';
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

  return { id: null, page: 1 };
}

function BookSpineCover({
  brochure,
  className = '',
  compact = false,
}: {
  brochure: BrochureRecord;
  className?: string;
  compact?: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(brochure.coverThumbnailUrl && !imgFailed);

  useEffect(() => {
    setImgFailed(false);
  }, [brochure.coverThumbnailUrl]);

  return (
    <div
      className={`relative aspect-[3/4] w-full overflow-hidden rounded-[2px] bg-[#2a2421] text-[#fbf9f5] shadow-[-3px_0_6px_rgba(28,25,23,0.12),6px_12px_22px_-8px_rgba(28,25,23,0.34)] transition-all duration-300 ease-out group-hover:-translate-y-1 group-hover:shadow-[-4px_0_8px_rgba(28,25,23,0.14),10px_18px_28px_-10px_rgba(28,25,23,0.42)] ${className}`}
    >
      {showImage ? (
        <img
          src={brochure.coverThumbnailUrl}
          alt={brochure.title}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <div
          className={`w-full h-full flex flex-col justify-between bg-gradient-to-br from-[#3a312b] via-[#27211d] to-[#171412] ${
            compact ? 'p-3' : 'p-4'
          }`}
        >
          <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-[#d6cfc2] truncate">
            {brochure.category}
          </span>
          <div>
            <h3
              className={`font-display leading-snug text-[#fbf9f5] line-clamp-3 ${
                compact ? 'text-sm' : 'text-base sm:text-lg'
              }`}
            >
              {brochure.title}
            </h3>
            <div className="w-7 h-px bg-[#d6cfc2]/45 mt-2.5" />
          </div>
          <span className="font-mono text-[9px] tabular-nums text-[#a8a29e]">
            {brochure.totalPages} {brochure.totalPages === 1 ? 'Page' : 'Pages'}
          </span>
        </div>
      )}

      {/* Realistic 3D book-spine hinge crease & glossy page edge highlight */}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-[10px] bg-gradient-to-r from-black/38 via-white/20 to-transparent pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-[10px] w-px bg-black/15 pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-y-0 right-0 w-[2px] bg-gradient-to-l from-white/28 to-transparent pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 ring-1 ring-inset ring-black/10 pointer-events-none"
      />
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
      .slice(0, 10);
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
    setActiveReader({ brochure, initialPage });
    setReadingHistory(recordReadingProgress(brochure.id, initialPage, brochure.totalPages || 1));
    try {
      const nextPath =
        initialPage > 1
          ? `/brochures/${encodeURIComponent(brochure.id)}/${initialPage}`
          : `/brochures/${encodeURIComponent(brochure.id)}`;
      window.history.replaceState(null, '', nextPath);
    } catch {
      // ignore history errors inside restricted frames
    }
  }, []);

  const closeBrochureReader = useCallback(() => {
    setActiveReader(null);
    try {
      window.history.replaceState(null, '', '/brochures');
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
      <header className="sticky top-0 z-40 h-15 bg-[#fbf9f5]/94 backdrop-blur-md border-b border-[#e5ded3]">
        <div className="max-w-7xl h-full mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6">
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
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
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
              Browse curated editions, resume where you left off, and organize personal reading
              stacks.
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

        {/* Continue Reading Horizontal Shelf (only when history matches published books) */}
        {!loading && !error && continueReadingItems.length > 0 && activeTab === 'library' && (
          <section aria-label="Continue Reading" className="space-y-3.5">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#1c1917]" aria-hidden="true" />
                <h2 className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#44403c]">
                  Continue Reading
                </h2>
              </div>
              <span className="font-mono text-[10px] tabular-nums text-[#78716c]">
                {continueReadingItems.length} recent
              </span>
            </div>

            <div className="relative">
              <div className="flex items-stretch gap-4 overflow-x-auto pb-4 pt-1 snap-x snap-mandatory [scrollbar-width:thin]">
                {continueReadingItems.map(({ book, page, total, pct }) => (
                  <div
                    key={book.id}
                    className="group relative flex-none w-[124px] sm:w-[136px] snap-start flex flex-col"
                  >
                    <button
                      type="button"
                      onClick={(e) => handleDismissHistory(e, book.id)}
                      aria-label={`Remove ${book.title} from Continue Reading`}
                      title="Remove from history"
                      className="absolute -top-1.5 -right-1.5 z-10 w-5 h-5 rounded-full bg-[#1c1917] text-[#fbf9f5] flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer shadow-sm"
                    >
                      <X className="w-3 h-3" />
                    </button>

                    <button
                      type="button"
                      onClick={() => openBrochureReader(book, page)}
                      className="text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1c1917]"
                    >
                      <BookSpineCover brochure={book} compact />
                      <div className="mt-2.5 space-y-1.5">
                        <p className="text-[12px] font-medium text-[#1c1917] leading-snug line-clamp-1">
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
                  </div>
                ))}
              </div>
              {/* Subtle architectural shelf line */}
              <div
                aria-hidden="true"
                className="h-px w-full bg-gradient-to-r from-[#d6cfc2] via-[#e5ded3] to-transparent"
              />
            </div>
          </section>
        )}

        {/* TAB 1: All Books Compact Digital Library Grid */}
        {activeTab === 'library' && (
          <div className="space-y-6">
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

            {/* Bookshelf Grid States */}
            {loading ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 md:gap-5 lg:grid-cols-5 lg:gap-6 pt-2">
                {Array.from({ length: 10 }).map((_, idx) => (
                  <div key={idx} className="space-y-2.5 animate-pulse">
                    <div className="aspect-[3/4] w-full rounded-[2px] bg-[#ebe6dd]" />
                    <div className="h-3.5 w-4/5 bg-[#ebe6dd]" />
                    <div className="h-2.5 w-1/2 bg-[#ebe6dd]" />
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="py-16 text-center max-w-md mx-auto">
                <BookOpen className="w-7 h-7 text-[#a8a29e] mx-auto mb-3" />
                <h2 className="font-display text-2xl text-[#1c1917] mb-1.5">Library Unavailable</h2>
                <p className="text-sm text-[#57534e]">{error}</p>
              </div>
            ) : filtered.length === 0 ? (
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
              <section aria-label="Digital Bookshelf">
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 md:gap-5 lg:grid-cols-5 lg:gap-6 pt-2">
                  {filtered.map((item) => {
                    const isPremium = getEffectiveAccessType(item) === 'PAID';
                    const savedCount = getStackIdsForBook(userStacks, item.id).length;
                    const progress = historyById.get(item.id);
                    const progressPct = progress
                      ? Math.max(
                          4,
                          Math.min(
                            100,
                            Math.round(
                              (progress.lastPage / Math.max(1, progress.totalPages)) * 100
                            )
                          )
                        )
                      : 0;

                    return (
                      <article key={item.id} className="group flex flex-col">
                        <button
                          type="button"
                          onClick={() => openBookQuickView(item)}
                          className="relative text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1c1917] rounded-[2px]"
                          aria-label={`View details for ${item.title}`}
                        >
                          <BookSpineCover brochure={item} />

                          {/* Subtle saved-in-stack indicator pill on cover */}
                          {savedCount > 0 && (
                            <span
                              title={`Saved in ${savedCount} stack${savedCount === 1 ? '' : 's'}`}
                              className="absolute top-2 right-2 w-6 h-6 rounded-full bg-[#1c1917]/82 backdrop-blur-xs text-[#fbf9f5] flex items-center justify-center shadow-sm"
                            >
                              <Bookmark className="w-3 h-3 fill-current" />
                            </span>
                          )}

                          {/* Bottom shelf hairline progress if started */}
                          {progress && progress.lastPage > 1 && (
                            <div
                              aria-hidden="true"
                              className="absolute inset-x-0 bottom-0 h-[3px] bg-black/25"
                            >
                              <div
                                className="h-full bg-[#fbf9f5]"
                                style={{ width: `${progressPct}%` }}
                              />
                            </div>
                          )}
                        </button>

                        {/* Compact Book Metadata Under Cover */}
                        <div className="pt-2.5 space-y-1 flex-1 flex flex-col">
                          <button
                            type="button"
                            onClick={() => openBookQuickView(item)}
                            className="text-left font-display text-[15px] sm:text-base leading-snug text-[#1c1917] group-hover:underline underline-offset-2 line-clamp-2 cursor-pointer"
                          >
                            {item.title}
                          </button>

                          <div className="mt-auto pt-0.5 flex items-center justify-between gap-2 text-[10px] text-[#78716c]">
                            <span className="font-mono tabular-nums truncate">
                              {item.totalPages} {item.totalPages === 1 ? 'pg' : 'pgs'}
                            </span>
                            <span
                              className={`inline-flex items-center gap-0.5 font-mono uppercase tracking-[0.12em] font-medium px-1.5 py-0.5 rounded-[2px] shrink-0 ${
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
                      </article>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}

        {/* TAB 2: My Stacks (Architectural Editable Bookshelf Tracks) */}
        {activeTab === 'stacks' && (
          <section aria-label="My Reading Stacks" className="space-y-8">
            {/* Create New Stack Bar */}
            <div className="p-5 sm:p-6 bg-white/80 border border-[#e5ded3] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl text-[#1c1917]">Curate Your Reading Stacks</h2>
                <p className="text-xs sm:text-sm text-[#57534e] mt-0.5">
                  Organize your favorite books and catalogs into custom shelves saved on this device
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
              <div className="space-y-8">
                {userStacks.map((stack) => {
                  const stackBooks = stack.brochureIds
                    .map((id) => brochureById.get(id))
                    .filter((b): b is BrochureRecord => Boolean(b));
                  const isEditing = editingStackId === stack.id;
                  const isConfirmingDelete = confirmDeleteStackId === stack.id;
                  const isPickingBooks = addBookPickerStackId === stack.id;

                  return (
                    <article
                      key={stack.id}
                      className="border-b border-[#d6cfc2] pb-6 space-y-4"
                    >
                      {/* Architectural Shelf Header */}
                      <div className="flex flex-wrap items-center justify-between gap-3">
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

                      {/* Inline Book Picker for adding/removing titles in this stack */}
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

                      {/* Architectural Bookshelf Track */}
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
                        <div className="relative">
                          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 md:gap-5 lg:grid-cols-5 lg:gap-6">
                            {stackBooks.map((book) => {
                              const isPremium = getEffectiveAccessType(book) === 'PAID';
                              return (
                                <div key={book.id} className="group relative flex flex-col">
                                  <button
                                    type="button"
                                    onClick={() => handleToggleBookInStack(stack.id, book.id)}
                                    aria-label={`Remove ${book.title} from ${stack.name}`}
                                    title="Remove from stack"
                                    className="absolute -top-1.5 -right-1.5 z-10 w-6 h-6 rounded-full bg-[#1c1917] text-[#fbf9f5] flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer shadow-sm"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => openBookQuickView(book)}
                                    className="text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1c1917]"
                                  >
                                    <BookSpineCover brochure={book} />
                                  </button>

                                  <div className="pt-2 flex items-start justify-between gap-2">
                                    <button
                                      type="button"
                                      onClick={() => openBookQuickView(book)}
                                      className="text-left font-display text-sm leading-snug text-[#1c1917] group-hover:underline underline-offset-2 line-clamp-2 cursor-pointer"
                                    >
                                      {book.title}
                                    </button>
                                    {isPremium && (
                                      <Lock
                                        aria-label="Premium edition"
                                        className="w-3 h-3 text-amber-800 shrink-0 mt-1"
                                      />
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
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

            <div className="grid grid-cols-1 sm:grid-cols-[190px_1fr] gap-6 sm:gap-8 items-start">
              {/* Crisp 3D Book Cover */}
              <div className="w-[155px] sm:w-full mx-auto sm:mx-0">
                <BookSpineCover brochure={quickViewBook} />
              </div>

              {/* Editorial Book Info & Controls */}
              <div className="space-y-4 min-w-0">
                <div className="flex flex-wrap items-center gap-2 pr-6">
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] px-2 py-0.5 bg-[#f2ede4] border border-[#d6cfc2] text-[#44403c]">
                    {quickViewBook.category}
                  </span>
                  <span className="font-mono text-[10px] tabular-nums text-[#78716c]">
                    {quickViewBook.totalPages}{' '}
                    {quickViewBook.totalPages === 1 ? 'Page' : 'Pages'}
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

                  {/* Strictly enforce DRM: show Download PDF ONLY when FREE AND allowDownload === true */}
                  {quickViewCanDownload && (
                    <a
                      href={quickViewBook.fileUrl}
                      download={quickViewBook.fileName || `${quickViewBook.title}.pdf`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 border border-[#d6cfc2] bg-white text-[#1c1917] text-xs font-medium hover:border-[#1c1917] hover:bg-[#f4efe6] transition-colors whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download PDF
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

      {activeReader && (
        <IssuuFlipbookReader
          brochure={activeReader.brochure}
          initialPage={activeReader.initialPage}
          visitorLabel={visitorWatermarkIdentity}
          onPageChange={handleReaderPageChange}
          onClose={closeBrochureReader}
          onContactUnlock={handleOpenContact}
        />
      )}
    </div>
  );
}
