import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, Lock, Search } from 'lucide-react';
import { IssuuFlipbookReader } from '../components/brochures/IssuuFlipbookReader';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import { listPublicBrochures } from '../services/brochureService';
import { type BrochureRecord, getEffectiveAccessType } from '../types/brochure';
import type { StorefrontRoute } from '../types/storefront';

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

function parseBrochureDeepLink(): { id: string | null; page: number } {
  if (typeof window === 'undefined') return { id: null, page: 1 };

  // Support /brochures/<id>/<pageNumber>
  const pathMatch = window.location.pathname.match(/^\/brochures\/([^/]+)(?:\/(\d+))?\/?$/i);
  if (pathMatch) {
    const id = decodeURIComponent(pathMatch[1]);
    const page = pathMatch[2] ? Math.max(1, Number(pathMatch[2]) || 1) : 1;
    return { id, page };
  }

  // Support /brochures?open=<id>&page=<n>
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

function EditorialCover({
  brochure,
  className = '',
}: {
  brochure: BrochureRecord;
  className?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(brochure.coverThumbnailUrl && !imgFailed);

  return (
    <div
      className={`relative aspect-[3/4] w-full overflow-hidden bg-[#2b2623] text-[#fbf9f5] shadow-[10px_14px_30px_-10px_rgba(28,25,23,0.28)] transition-transform duration-500 ease-out group-hover:-translate-y-1.5 group-hover:shadow-[14px_22px_38px_-12px_rgba(28,25,23,0.36)] ${className}`}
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
        <div className="w-full h-full p-6 flex flex-col justify-between bg-gradient-to-br from-[#352d27] via-[#26201c] to-[#171412]">
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#d6cfc2]">
            {brochure.category}
          </span>
          <div>
            <h3 className="font-display text-2xl leading-tight text-[#fbf9f5] line-clamp-4">
              {brochure.title}
            </h3>
            <div className="w-10 h-px bg-[#d6cfc2]/50 mt-4" />
          </div>
          <span className="font-mono text-[10px] tabular-nums text-[#a8a29e]">
            {brochure.totalPages} {brochure.totalPages === 1 ? 'Page' : 'Pages'}
          </span>
        </div>
      )}

      {/* Subtle realistic book-spine depth & crease */}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/32 via-white/18 to-transparent pointer-events-none"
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
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('All');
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
        setError('Unable to load the brochure library right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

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
        b.category.toLowerCase().includes(q)
      );
    });
  }, [brochures, activeCategory, searchQuery]);

  const featuredEdition = useMemo(() => {
    if (searchQuery.trim() || activeCategory !== 'All') return null;
    return brochures.find((b) => b.featured) || null;
  }, [brochures, searchQuery, activeCategory]);

  const openBrochureReader = (brochure: BrochureRecord, initialPage = 1) => {
    setActiveReader({ brochure, initialPage });
    try {
      const nextPath =
        initialPage > 1
          ? `/brochures/${encodeURIComponent(brochure.id)}/${initialPage}`
          : `/brochures/${encodeURIComponent(brochure.id)}`;
      window.history.replaceState(null, '', nextPath);
    } catch {
      // ignore history errors inside restricted frames
    }
  };

  const closeBrochureReader = () => {
    setActiveReader(null);
    try {
      window.history.replaceState(null, '', '/brochures');
    } catch {
      // ignore
    }
  };

  const handleOpenContact = () => {
    closeBrochureReader();
    if (onNavigateSection) {
      onNavigateSection('contact');
    } else {
      onBackToWebsite();
    }
  };

  const visitorWatermarkIdentity =
    firebaseUser?.email || (firebaseUser?.uid ? `ID:${firebaseUser.uid.slice(0, 8)}` : undefined);

  return (
    <div className="min-h-screen bg-[#fbf9f5] text-[#1c1917] flex flex-col">
      {/* Minimalist 3-Zone Editorial Top Bar */}
      <header className="sticky top-0 z-40 h-16 bg-[#fbf9f5]/92 backdrop-blur-md border-b border-[#e5ded3]">
        <div className="max-w-7xl h-full mx-auto px-5 sm:px-8 flex items-center justify-between gap-8">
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
            className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#d6cfc2] bg-white/70 text-xs font-medium text-[#1c1917] hover:bg-[#1c1917] hover:text-[#fbf9f5] hover:border-[#1c1917] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Back to Website</span>
            <span className="sm:hidden">Home</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-5 sm:px-8 py-12 sm:py-16">
        {/* Editorial Hero Header */}
        <section className="max-w-3xl pb-10 sm:pb-12 border-b border-[#e5ded3]">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#78716c] mb-3">
            Digital Archive
          </p>
          <h1 className="font-display text-4xl sm:text-5xl lg:text-[54px] leading-[1.08] tracking-tight text-[#1c1917] text-balance mb-4">
            Company Brochures &amp; Catalogs
          </h1>
          <p className="text-base sm:text-lg text-[#57534e] leading-relaxed max-w-2xl">
            Explore our latest seasonal editions, product catalogs, and curated lookbooks in a
            distraction-free magazine reader.
          </p>
        </section>

        {/* Minimalist Search & Category Filter Row */}
        <section className="py-7 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#eee9df]">
          <div className="relative w-full lg:w-80">
            <Search className="w-4 h-4 text-[#78716c] absolute left-0 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search brochures & catalogs…"
              aria-label="Search brochures and catalogs"
              className="w-full h-10 pl-6 pr-2 bg-transparent border-b border-[#d6cfc2] text-sm text-[#1c1917] placeholder:text-[#a8a29e] focus:outline-none focus:border-[#1c1917]"
            />
          </div>

          <div
            role="tablist"
            aria-label="Filter brochures by category"
            className="flex items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]"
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
                  className={`px-3.5 py-2 text-xs tracking-wide whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                    selected
                      ? 'bg-[#1c1917] text-[#fbf9f5] border-[#1c1917]'
                      : 'bg-transparent text-[#57534e] border-[#e5ded3] hover:border-[#1c1917]/50 hover:text-[#1c1917]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </section>

        {loading ? (
          <div className="py-16 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-8 gap-y-12">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="space-y-4 animate-pulse">
                <div className="aspect-[3/4] w-full bg-[#ebe6dd]" />
                <div className="h-3 w-28 bg-[#ebe6dd]" />
                <div className="h-5 w-4/5 bg-[#ebe6dd]" />
                <div className="h-9 w-36 bg-[#ebe6dd]" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="py-20 text-center max-w-md mx-auto">
            <BookOpen className="w-8 h-8 text-[#a8a29e] mx-auto mb-3" />
            <h2 className="font-display text-2xl text-[#1c1917] mb-2">Library Unavailable</h2>
            <p className="text-sm text-[#57534e]">{error}</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-24 text-center max-w-md mx-auto">
            <BookOpen className="w-8 h-8 text-[#a8a29e] mx-auto mb-3" />
            <h2 className="font-display text-2xl text-[#1c1917] mb-2">
              {brochures.length === 0 ? 'New Editions Coming Soon' : 'No Matching Editions'}
            </h2>
            <p className="text-sm text-[#57534e] leading-relaxed">
              {brochures.length === 0
                ? 'Our curated digital brochures and catalogs will appear here as soon as they are published.'
                : 'Try clearing your search query or choosing another category.'}
            </p>
          </div>
        ) : (
          <div className="pt-10 sm:pt-12 space-y-16">
            {/* Optional Featured Edition Spotlight */}
            {featuredEdition && (
              <section className="grid grid-cols-1 md:grid-cols-[240px_1fr] lg:grid-cols-[280px_1fr] gap-8 lg:gap-12 items-center pb-12 border-b border-[#e5ded3]">
                <button
                  type="button"
                  onClick={() => openBrochureReader(featuredEdition)}
                  className="group text-left cursor-pointer w-full max-w-[280px]"
                  aria-label={`Read ${featuredEdition.title}`}
                >
                  <EditorialCover brochure={featuredEdition} />
                </button>
                <div className="max-w-xl">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mb-2.5 text-xs text-[#78716c]">
                    <span>Featured</span>
                    <span aria-hidden="true">·</span>
                    <span>{featuredEdition.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {featuredEdition.totalPages}{' '}
                      {featuredEdition.totalPages === 1 ? 'Page' : 'Pages'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`inline-flex items-center gap-1 font-medium tracking-wider uppercase text-[10px] ${
                        getEffectiveAccessType(featuredEdition) === 'PAID'
                          ? 'text-amber-800'
                          : 'text-emerald-800'
                      }`}
                    >
                      {getEffectiveAccessType(featuredEdition) === 'PAID' && (
                        <Lock className="w-3 h-3" />
                      )}
                      {getEffectiveAccessType(featuredEdition) === 'PAID' ? 'PREMIUM' : 'FREE'}
                    </span>
                  </div>
                  <h2 className="font-display text-3xl sm:text-4xl text-[#1c1917] leading-tight text-balance mb-3">
                    {featuredEdition.title}
                  </h2>
                  {featuredEdition.subtitle && (
                    <p className="text-base text-[#57534e] leading-relaxed mb-6">
                      {featuredEdition.subtitle}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => openBrochureReader(featuredEdition)}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-[#1c1917] text-[#fbf9f5] text-xs font-medium tracking-wide hover:bg-[#322d29] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <BookOpen className="w-4 h-4" />
                    Read Brochure
                  </button>
                </div>
              </section>
            )}

            {/* 3-to-4 Column Responsive Editorial Brochures Grid */}
            <section>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-8 gap-y-12">
                {filtered.map((item) => {
                  const isPremium = getEffectiveAccessType(item) === 'PAID';
                  return (
                    <article key={item.id} className="group flex flex-col">
                      <button
                        type="button"
                        onClick={() => openBrochureReader(item)}
                        className="text-left cursor-pointer mb-5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1c1917]"
                        aria-label={`Open ${item.title}`}
                      >
                        <EditorialCover brochure={item} />
                      </button>

                      <div className="flex items-center gap-2 text-[11px] text-[#78716c] mb-1.5 min-w-0">
                        <span className="truncate">{item.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums shrink-0">
                          {item.totalPages} {item.totalPages === 1 ? 'Page' : 'Pages'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`inline-flex items-center gap-1 font-medium uppercase tracking-wider text-[10px] shrink-0 ${
                            isPremium ? 'text-amber-800' : 'text-emerald-800'
                          }`}
                        >
                          {isPremium && <Lock className="w-2.5 h-2.5" />}
                          {isPremium ? 'PREMIUM' : 'FREE'}
                        </span>
                      </div>

                      <h3 className="font-display text-xl leading-snug text-[#1c1917] mb-1.5">
                        {item.title}
                      </h3>
                      {item.subtitle && (
                        <p className="text-sm text-[#57534e] leading-relaxed line-clamp-2 mb-5">
                          {item.subtitle}
                        </p>
                      )}

                      <div className="mt-auto pt-1">
                        <button
                          type="button"
                          onClick={() => openBrochureReader(item)}
                          className="inline-flex items-center gap-2 px-4 py-2.5 border border-[#1c1917] text-[#1c1917] text-xs font-medium tracking-wide hover:bg-[#1c1917] hover:text-[#fbf9f5] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          Read Brochure
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          </div>
        )}
      </main>

      <footer className="border-t border-[#e5ded3] py-8 px-5 sm:px-8 text-center">
        <p className="text-xs text-[#78716c]">
          © {new Date().getFullYear()} {brandName} · Company Brochures &amp; Catalogs
        </p>
      </footer>

      {activeReader && (
        <IssuuFlipbookReader
          brochure={activeReader.brochure}
          initialPage={activeReader.initialPage}
          visitorLabel={visitorWatermarkIdentity}
          onClose={closeBrochureReader}
          onContactUnlock={handleOpenContact}
        />
      )}
    </div>
  );
}
