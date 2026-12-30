import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  FolderOpen,
  LayoutGrid,
  List,
  Lock,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { PageIconDisplay } from '../PageIconDisplay';
import { formatRemainingCountdown } from '../../services/recycleBinService';
import {
  CATALOGUE_HERO_HEIGHT_OPTIONS,
  hexToRgba,
  resolveCatalogueHubHero,
} from '../../utils/catalogueHero';
import {
  CatalogueCategoryDoc,
  CatalogueHubHeroConfig,
  CatalogueItemDoc,
  MasterCataloguePageDoc,
  RetiredPageNotice,
} from '../../types/oms';

interface CatalogueHubViewProps {
  pages: MasterCataloguePageDoc[];
  categories: CatalogueCategoryDoc[];
  items: CatalogueItemDoc[];
  heroConfig?: Partial<CatalogueHubHeroConfig> | null;
  retiredPageNotices?: RetiredPageNotice[];
  nowMs?: number;
  onBackToHome?: () => void;
  onOpenMasterPage: (slug: string) => void;
  onSelectItem: (item: CatalogueItemDoc, page: MasterCataloguePageDoc) => void;
  onAddCollectionToEventPlan?: (
    page: MasterCataloguePageDoc,
    starterItem?: CatalogueItemDoc | null
  ) => void;
}

interface CoverImageProps {
  src?: string;
  alt: string;
  icon: string;
  fallbackLabel?: string;
  className?: string;
  iconSizePx?: number;
}

const ResilientCoverImage: React.FC<CoverImageProps> = ({
  src,
  alt,
  icon,
  fallbackLabel,
  className = '',
  iconSizePx = 36,
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#3A1608] via-[#5A1E2E] to-[#240D04] text-[#F5D8A8] px-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <PageIconDisplay icon={icon} sizePx={iconSizePx} />
        {fallbackLabel && (
          <span
            className="text-xs font-semibold tracking-wide text-[#FFF4E0]/90 line-clamp-1"
            style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
          >
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full h-full object-cover ${className}`}
    />
  );
};

export const CatalogueHubView: React.FC<CatalogueHubViewProps> = ({
  pages,
  categories,
  items,
  heroConfig,
  retiredPageNotices = [],
  nowMs = Date.now(),
  onBackToHome,
  onOpenMasterPage,
  onSelectItem,
  onAddCollectionToEventPlan,
}) => {
  const hero = useMemo(() => resolveCatalogueHubHero(heroConfig), [heroConfig]);
  const heroPaddingClass =
    CATALOGUE_HERO_HEIGHT_OPTIONS.find((h) => h.id === hero.bannerHeight)?.paddingClass ||
    'p-7 sm:p-10 lg:p-12';
  const alphaStart = Math.min(0.97, Math.max(0.55, hero.overlayOpacity / 100 + 0.18));
  const alphaMid = Math.min(0.92, Math.max(0.35, hero.overlayOpacity / 100));
  const alphaEnd = Math.min(0.88, Math.max(0.22, hero.overlayOpacity / 100 - 0.14));
  const heroOverlayBg =
    hero.showBannerImage && hero.bannerImageUrl
      ? `linear-gradient(115deg, ${hexToRgba(hero.gradientStart, alphaStart)} 0%, ${hexToRgba(hero.gradientMid, alphaMid)} 52%, ${hexToRgba(hero.gradientEnd, alphaEnd)} 100%)`
      : `linear-gradient(125deg, ${hero.gradientStart} 0%, ${hero.gradientMid} 52%, ${hero.gradientEnd} 100%)`;

  const [search, setSearch] = useState('');
  const [selectedSlug, setSelectedSlug] = useState<string>('ALL');
  const [directoryTab, setDirectoryTab] = useState<'collections' | 'categories' | 'services'>('collections');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [expandedPageIds, setExpandedPageIds] = useState<string[]>([]);
  const [activeCatByPageId, setActiveCatByPageId] = useState<Record<string, string>>({});
  const [addedPageId, setAddedPageId] = useState<string | null>(null);
  const [addedItemId, setAddedItemId] = useState<string | null>(null);
  const pillStripRef = useRef<HTMLDivElement | null>(null);
  const directorySectionRef = useRef<HTMLDivElement | null>(null);

  const publishedPages = useMemo(
    () =>
      pages
        .filter((p) => p.status === 'published' && p.showInCatalogueHub !== false)
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [pages]
  );

  const featuredSpotlightPages = useMemo(
    () => publishedPages.filter((p) => p.showInStorefrontNav),
    [publishedPages]
  );

  const totalCategories = useMemo(
    () =>
      categories.filter(
        (c) => c.active !== false && publishedPages.some((p) => p.id === c.pageId)
      ).length,
    [categories, publishedPages]
  );

  const totalServices = useMemo(
    () =>
      items.filter(
        (i) => i.status === 'published' && publishedPages.some((p) => p.id === i.pageId)
      ).length,
    [items, publishedPages]
  );

  const pageMetaMap = useMemo(() => {
    const map = new Map<
      string,
      {
        pgCats: CatalogueCategoryDoc[];
        pgItems: CatalogueItemDoc[];
        catCount: number;
        itemCount: number;
        minPrice: number | null;
        starterItem: CatalogueItemDoc | null;
        coverImage: string;
      }
    >();

    publishedPages.forEach((pg) => {
      const pgCats = categories
        .filter((c) => c.pageId === pg.id && c.active !== false)
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      const pgItems = items
        .filter((i) => i.pageId === pg.id && i.status === 'published')
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      const priced = pgItems.map((i) => Number(i.basePrice || 0)).filter((n) => n > 0);
      const minPrice = priced.length > 0 ? Math.min(...priced) : null;
      const starterItem =
        pgItems.find((i) => i.featuredPopular) ||
        pgItems.find((i) => Number(i.basePrice || 0) > 0) ||
        pgItems[0] ||
        null;
      const coverImage =
        pg.bannerImageUrl || pgItems.find((i) => Boolean(i.mainImageUrl))?.mainImageUrl || '';
      map.set(pg.id, {
        pgCats,
        pgItems,
        catCount: pgCats.length,
        itemCount: pgItems.length,
        minPrice,
        starterItem,
        coverImage,
      });
    });

    return map;
  }, [publishedPages, categories, items]);

  const selectedPageObj = useMemo(
    () => (selectedSlug === 'ALL' ? null : publishedPages.find((p) => p.slug === selectedSlug) || null),
    [publishedPages, selectedSlug]
  );

  const filteredPages = useMemo(() => {
    const q = search.trim().toLowerCase();
    return publishedPages.filter((pg) => {
      if (selectedSlug !== 'ALL' && pg.slug !== selectedSlug) return false;
      if (!q) return true;
      const matchesPage =
        pg.title.toLowerCase().includes(q) ||
        pg.buttonLabel.toLowerCase().includes(q) ||
        pg.subtitle.toLowerCase().includes(q) ||
        pg.categoryLabel.toLowerCase().includes(q) ||
        pg.pageCode.toLowerCase().includes(q);
      if (matchesPage) return true;
      const meta = pageMetaMap.get(pg.id);
      if (!meta) return false;
      if (meta.pgCats.some((c) => c.name.toLowerCase().includes(q))) return true;
      return meta.pgItems.some(
        (it) =>
          it.title.toLowerCase().includes(q) || it.shortDescription.toLowerCase().includes(q)
      );
    });
  }, [publishedPages, selectedSlug, search, pageMetaMap]);

  const activeRetiredNotices = useMemo(
    () =>
      retiredPageNotices.filter(
        (n) =>
          n.showInCatalogueHub !== false &&
          !publishedPages.some((pg) => pg.slug === n.slug) &&
          new Date(n.expiresAtIso).getTime() > nowMs &&
          selectedSlug === 'ALL' &&
          (!search.trim() ||
            n.title.toLowerCase().includes(search.trim().toLowerCase()) ||
            n.categoryLabel.toLowerCase().includes(search.trim().toLowerCase()))
      ),
    [retiredPageNotices, publishedPages, nowMs, selectedSlug, search]
  );

  const focusedCollectionItems = useMemo(() => {
    if (!selectedPageObj) return [];
    return pageMetaMap.get(selectedPageObj.id)?.pgItems || [];
  }, [selectedPageObj, pageMetaMap]);

  const featuredItems = useMemo(
    () =>
      items
        .filter(
          (it) =>
            it.status === 'published' &&
            it.featuredPopular &&
            publishedPages.some((p) => p.id === it.pageId)
        )
        .slice(0, 6),
    [items, publishedPages]
  );

  const showSpotlight =
    selectedSlug === 'ALL' && !search.trim() && featuredSpotlightPages.length > 0;

  const handleQuickAdd = (pg: MasterCataloguePageDoc) => {
    const meta = pageMetaMap.get(pg.id);
    if (onAddCollectionToEventPlan) {
      onAddCollectionToEventPlan(pg, meta?.starterItem ?? null);
    } else {
      onOpenMasterPage(pg.slug);
      return;
    }
    setAddedPageId(pg.id);
    window.setTimeout(() => {
      setAddedPageId((cur) => (cur === pg.id ? null : cur));
    }, 1800);
  };

  const filteredCategoriesList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return categories
      .filter((c) => c.active !== false)
      .map((cat) => {
        const parentPg = publishedPages.find((p) => p.id === cat.pageId);
        if (!parentPg) return null;
        if (selectedSlug !== 'ALL' && parentPg.slug !== selectedSlug) return null;
        const catItems = items.filter(
          (it) => it.categoryId === cat.id && it.status === 'published'
        );
        if (q) {
          const hay = `${cat.name} ${cat.description || ''} ${parentPg.title} ${parentPg.categoryLabel}`.toLowerCase();
          if (!hay.includes(q) && !catItems.some((it) => it.title.toLowerCase().includes(q))) {
            return null;
          }
        }
        return { cat, parentPg, catItems };
      })
      .filter(Boolean) as Array<{
        cat: CatalogueCategoryDoc;
        parentPg: MasterCataloguePageDoc;
        catItems: CatalogueItemDoc[];
      }>;
  }, [categories, publishedPages, items, selectedSlug, search]);

  const filteredServicesList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .filter((it) => it.status === 'published')
      .map((it) => {
        const parentPg = publishedPages.find((p) => p.id === it.pageId);
        if (!parentPg) return null;
        if (selectedSlug !== 'ALL' && parentPg.slug !== selectedSlug) return null;
        const parentCat = categories.find((c) => c.id === it.categoryId);
        if (q) {
          const hay = `${it.title} ${it.shortDescription} ${parentPg.title} ${parentCat?.name || ''}`.toLowerCase();
          if (!hay.includes(q)) return null;
        }
        return { item: it, parentPg, catName: parentCat?.name || parentPg.categoryLabel };
      })
      .filter(Boolean) as Array<{
        item: CatalogueItemDoc;
        parentPg: MasterCataloguePageDoc;
        catName: string;
      }>;
  }, [items, publishedPages, categories, selectedSlug, search]);

  const jumpToDirectoryTab = (
    tab: 'collections' | 'categories' | 'services',
    mode?: 'grid' | 'list'
  ) => {
    setDirectoryTab(tab);
    if (mode) setViewMode(mode);
    window.setTimeout(() => {
      directorySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  };

  const handleQuickAddItem = (pg: MasterCataloguePageDoc, item: CatalogueItemDoc) => {
    if (onAddCollectionToEventPlan) {
      onAddCollectionToEventPlan(pg, item);
    } else {
      onSelectItem(item, pg);
      return;
    }
    setAddedItemId(item.id);
    window.setTimeout(() => {
      setAddedItemId((cur) => (cur === item.id ? null : cur));
    }, 1800);
  };

  const toggleExpandPage = (pageId: string) => {
    setExpandedPageIds((prev) =>
      prev.includes(pageId) ? prev.filter((id) => id !== pageId) : [...prev, pageId]
    );
  };

  const setCollectionCategory = (pageId: string, catId: string) => {
    setActiveCatByPageId((prev) => ({ ...prev, [pageId]: catId }));
  };

  const scrollPillStrip = (dir: 'left' | 'right') => {
    if (!pillStripRef.current) return;
    const offset = dir === 'left' ? -300 : 300;
    pillStripRef.current.scrollBy({ left: offset, behavior: 'smooth' });
  };

  return (
    <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-10">
      {/* Top Breadcrumb & Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[#6E5B4F]">
          {onBackToHome && (
            <>
              <button
                type="button"
                onClick={onBackToHome}
                className="inline-flex items-center gap-1.5 font-semibold text-[#411902] hover:text-[#A5374F] transition-colors cursor-pointer whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Home</span>
              </button>
              <ChevronRight className="w-3.5 h-3.5 text-[#C7B2A5]" aria-hidden="true" />
            </>
          )}
          <button
            type="button"
            onClick={() => {
              setSelectedSlug('ALL');
              setSearch('');
            }}
            className={`transition-colors cursor-pointer whitespace-nowrap ${
              selectedPageObj
                ? 'font-medium text-[#6E5B4F] hover:text-[#411902]'
                : 'font-semibold text-[#411902]'
            }`}
          >
            All Collections
          </button>
          {selectedPageObj && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-[#C7B2A5]" aria-hidden="true" />
              <span className="font-semibold text-[#A5374F] truncate max-w-[200px] sm:max-w-[320px]">
                {selectedPageObj.title}
              </span>
            </>
          )}
        </nav>

        {/* Interactive Summary Pills: Tap any count to inspect in List View */}
        <div
          className="flex flex-wrap items-center gap-1.5 sm:gap-2"
          role="group"
          aria-label="Browse catalogue counts"
        >
          <button
            type="button"
            onClick={() => jumpToDirectoryTab('collections', 'list')}
            className={`px-3 py-1.5 rounded-[10px] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
              directoryTab === 'collections' && viewMode === 'list'
                ? 'bg-[#411902] text-[#FFF8F0]'
                : 'bg-[#FFF8F0] hover:bg-[#F3E5D5] border border-[#E5D4C8] text-[#411902]'
            }`}
            title="View all collections in a clean list"
          >
            <strong className="font-mono tabular-nums font-bold">{publishedPages.length}</strong>
            <span>Collections</span>
          </button>
          <button
            type="button"
            onClick={() => jumpToDirectoryTab('categories', 'list')}
            className={`px-3 py-1.5 rounded-[10px] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
              directoryTab === 'categories'
                ? 'bg-[#411902] text-[#FFF8F0]'
                : 'bg-[#FFF8F0] hover:bg-[#F3E5D5] border border-[#E5D4C8] text-[#411902]'
            }`}
            title="Browse all categories in a clean list"
          >
            <strong className="font-mono tabular-nums font-bold">{totalCategories}</strong>
            <span>Categories</span>
          </button>
          <button
            type="button"
            onClick={() => jumpToDirectoryTab('services', 'list')}
            className={`px-3 py-1.5 rounded-[10px] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
              directoryTab === 'services'
                ? 'bg-[#411902] text-[#FFF8F0]'
                : 'bg-[#FFF8F0] hover:bg-[#F3E5D5] border border-[#E5D4C8] text-[#411902]'
            }`}
            title="Browse all services with prices in a clean list"
          >
            <strong className="font-mono tabular-nums font-bold">{totalServices}</strong>
            <span>Services</span>
          </button>
        </div>
      </div>

      {/* Luxury Editorial Hero */}
      <div
        className={`group relative overflow-hidden rounded-[20px] border shadow-xl ${heroPaddingClass}`}
        style={{
          borderColor: hexToRgba(hero.accentColor, 0.35),
          backgroundColor: hero.gradientStart,
          color: hero.textColor,
        }}
      >
        {hero.showBannerImage && hero.bannerImageUrl && (
          <img
            src={hero.bannerImageUrl}
            alt={hero.headline}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover scale-[1.02] group-hover:scale-[1.05] transition-transform duration-[1800ms] ease-out"
          />
        )}

        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{ background: heroOverlayBg }}
        />

        {hero.effectStyle === 'gold_shimmer' && (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-3 sm:inset-4 rounded-[14px] border"
              style={{ borderColor: hexToRgba(hero.accentColor, 0.28) }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background: `linear-gradient(118deg, transparent 22%, ${hexToRgba(hero.accentColor, 0.14)} 48%, transparent 74%)`,
              }}
            />
          </>
        )}

        {hero.effectStyle === 'silk_glow' && (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-20 w-96 h-96 rounded-full blur-3xl"
              style={{ backgroundColor: hexToRgba(hero.accentColor, 0.25) }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-28 -left-20 w-80 h-80 rounded-full blur-3xl"
              style={{ backgroundColor: hexToRgba(hero.gradientEnd, 0.45) }}
            />
          </>
        )}

        {hero.effectStyle === 'editorial_vignette' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              boxShadow: 'inset 0 0 120px rgba(0, 0, 0, 0.65)',
            }}
          />
        )}

        <div className="relative max-w-3xl space-y-4">
          <div className="flex items-center gap-3">
            <span
              className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.14em]"
              style={{ color: hero.accentColor }}
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              {hero.eyebrow}
            </span>
            <span
              aria-hidden="true"
              className="hidden sm:block h-px w-12"
              style={{ backgroundColor: hexToRgba(hero.accentColor, 0.5) }}
            />
          </div>

          <h1
            className="text-3xl sm:text-4xl lg:text-5xl font-bold leading-[1.12] tracking-tight text-balance"
            style={{
              fontFamily: '"Playfair Display", Georgia, serif',
              color: hero.textColor,
            }}
          >
            {hero.headline}
          </h1>

          <p
            className="text-sm sm:text-base max-w-2xl leading-relaxed opacity-90"
            style={{ color: hero.textColor }}
          >
            {hero.subtitle}
          </p>

          {/* Search Input */}
          <div className="pt-2 relative max-w-xl">
            <Search
              className="w-4 h-4 text-[#5E4A3E] absolute left-4 top-1/2 -translate-y-1/2 mt-1"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={hero.searchPlaceholder}
              className="w-full pl-11 pr-10 py-3.5 rounded-[12px] bg-[#FFFDF9]/95 backdrop-blur-md text-[#1D1B17] placeholder:text-[#8C7A72] text-sm shadow-lg border border-white/60 focus:outline-none focus:ring-2"
              style={{ '--tw-ring-color': hero.accentColor } as React.CSSProperties}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 mt-1 p-1 rounded-full hover:bg-[#F3E5D5] text-[#6E5B4F] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Featured Spotlight Strip */}
      {showSpotlight && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2 border-b border-[#E7D8CD] pb-3">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A5374F]">
                <Star className="w-3.5 h-3.5 fill-[#A5374F]" aria-hidden="true" />
                Signature Spotlight
              </span>
              <h2
                className="text-2xl font-bold text-[#411902] mt-0.5"
                style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
              >
                Featured Collections
              </h2>
            </div>
            <span className="text-xs text-[#6E5B4F]">
              Handpicked highlights from our event planners
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {featuredSpotlightPages.slice(0, 6).map((pg) => {
              const meta = pageMetaMap.get(pg.id);
              const itemCount = meta?.itemCount ?? 0;
              const minPrice = meta?.minPrice ?? null;
              return (
                <button
                  key={`spot-${pg.id}`}
                  type="button"
                  onClick={() => onOpenMasterPage(pg.slug)}
                  className="group relative aspect-[16/10] sm:aspect-[16/10] rounded-2xl overflow-hidden text-left border border-[#D7A16B]/45 shadow-sm hover:shadow-xl transition-all duration-300 cursor-pointer bg-[#160A07]"
                >
                  <ResilientCoverImage
                    src={meta?.coverImage}
                    alt={pg.title}
                    icon={pg.icon}
                    fallbackLabel={pg.title}
                    className="group-hover:scale-105 transition-transform duration-500"
                  />
                  {/* Multi-stop espresso scrim across bottom 72% — upper photo stays bright & unobstructed */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[72%] pointer-events-none bg-gradient-to-t from-[#160A07]/95 via-[#160A07]/65 to-transparent"
                  />

                  <div className="absolute bottom-0 inset-x-0 p-4 sm:p-5 text-white space-y-1">
                    <span className="block text-[10px] font-bold tracking-[0.14em] uppercase text-[#F3D79B] drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] line-clamp-1">
                      {pg.categoryLabel}
                    </span>
                    <h3 className="font-serif text-lg sm:text-xl font-bold text-white leading-snug line-clamp-2 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
                      {pg.title}
                    </h3>
                    <div className="flex items-center justify-between gap-2 pt-2 mt-2 border-t border-white/15">
                      <span className="px-2.5 py-1 rounded-full bg-black/35 backdrop-blur-xs text-xs font-medium text-[#FAF3E8] tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] whitespace-nowrap">
                        {itemCount} {itemCount === 1 ? 'Service' : 'Services'}
                        {minPrice !== null
                          ? ` · From ₹${minPrice.toLocaleString('en-IN')}`
                          : ' · Quote'}
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-white/15 backdrop-blur-xs text-[#F3D79B] text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 group-hover:bg-[#D8B26E] group-hover:text-[#1C0D08] transition-colors">
                        <span>Open</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Quick-Jump Collection Pills + Directory Tabs (Collections / Categories / Services) & Grid/List View */}
      <div ref={directorySectionRef} className="space-y-4 scroll-mt-24">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E7D8CD] pb-3">
          <div>
            <span className="text-xs font-semibold text-[#A5374F]">
              Complete Directory
            </span>
            <h2
              className="text-2xl sm:text-3xl font-bold text-[#411902] mt-0.5"
              style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
            >
              {directoryTab === 'collections'
                ? 'Browse All Collections'
                : directoryTab === 'categories'
                  ? 'All Categories Directory'
                  : 'All Services & Starting Prices'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Segmented Directory Tab Switcher */}
            <div className="inline-flex items-center p-1 rounded-[12px] bg-[#F5ECE2] border border-[#E5D4C8]">
              <button
                type="button"
                onClick={() => setDirectoryTab('collections')}
                className={`px-3 py-1.5 rounded-[8px] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  directoryTab === 'collections'
                    ? 'bg-[#411902] text-[#FFF8F0] shadow-xs'
                    : 'text-[#5E4A3E] hover:text-[#411902]'
                }`}
              >
                Collections <span className="font-mono tabular-nums opacity-85">({publishedPages.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setDirectoryTab('categories')}
                className={`px-3 py-1.5 rounded-[8px] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  directoryTab === 'categories'
                    ? 'bg-[#411902] text-[#FFF8F0] shadow-xs'
                    : 'text-[#5E4A3E] hover:text-[#411902]'
                }`}
              >
                Categories <span className="font-mono tabular-nums opacity-85">({totalCategories})</span>
              </button>
              <button
                type="button"
                onClick={() => setDirectoryTab('services')}
                className={`px-3 py-1.5 rounded-[8px] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  directoryTab === 'services'
                    ? 'bg-[#411902] text-[#FFF8F0] shadow-xs'
                    : 'text-[#5E4A3E] hover:text-[#411902]'
                }`}
              >
                Services <span className="font-mono tabular-nums opacity-85">({totalServices})</span>
              </button>
            </div>

            {/* Grid / List View Switcher for Collections */}
            {directoryTab === 'collections' && (
              <div className="inline-flex items-center p-1 rounded-[12px] bg-white border border-[#D7C2B9]">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-label="Grid view"
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] text-xs font-semibold transition-colors cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-[#A5374F] text-white'
                      : 'text-[#5E4A3E] hover:text-[#411902]'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Grid</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label="List view"
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] text-xs font-semibold transition-colors cursor-pointer ${
                    viewMode === 'list'
                      ? 'bg-[#A5374F] text-white'
                      : 'text-[#5E4A3E] hover:text-[#411902]'
                  }`}
                >
                  <List className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">List</span>
                </button>
              </div>
            )}

            {(selectedSlug !== 'ALL' || search.trim()) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedSlug('ALL');
                  setSearch('');
                }}
                className="text-xs font-semibold text-[#A5374F] hover:underline cursor-pointer mr-1 whitespace-nowrap"
              >
                Show all ({publishedPages.length})
              </button>
            )}
            <div className="hidden lg:flex items-center gap-1">
              <button
                type="button"
                onClick={() => scrollPillStrip('left')}
                aria-label="Scroll collections left"
                className="w-8 h-8 rounded-[10px] border border-[#D7C2B9] bg-white hover:bg-[#FFF8F0] text-[#411902] flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollPillStrip('right')}
                aria-label="Scroll collections right"
                className="w-8 h-8 rounded-[10px] border border-[#D7C2B9] bg-white hover:bg-[#FFF8F0] text-[#411902] flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Instant Live Search + Friendly 3-Step Guide Bar */}
        <div className="space-y-2.5">
          <div className="relative">
            <Search
              className="w-4 h-4 text-[#7D6557] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search any service, mandap, catering menu, cake, tent or collection..."
              aria-label="Search collections, categories, and services"
              className="w-full pl-10 pr-10 py-3 rounded-[12px] bg-[#FFFDF9] border border-[#D7C2B9] text-[#1D1B17] placeholder:text-[#8C7A72] text-xs sm:text-sm shadow-2xs focus:outline-none focus:border-[#A5374F] focus:ring-2 focus:ring-[#A5374F]/20 transition"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear directory search"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-[#F3E5D5] text-[#6E5B4F] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs text-[#5E4A3E] bg-[#FAF4EC] border border-[#E8D8C8] rounded-[10px] px-3 py-2">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-semibold text-[#411902]">Step 1:</span>
              <span>Pick Collection</span>
              <span className="text-[#A5374F] font-bold" aria-hidden="true">→</span>
              <span className="font-semibold text-[#411902]">Step 2:</span>
              <span>Choose Category</span>
              <span className="text-[#A5374F] font-bold" aria-hidden="true">→</span>
              <span className="font-semibold text-[#411902]">Step 3:</span>
              <span>Select Service</span>
            </div>
            {search.trim() && (
              <span className="font-mono text-[11px] font-semibold text-[#A5374F] tabular-nums">
                {directoryTab === 'collections'
                  ? `${filteredPages.length} matching`
                  : directoryTab === 'categories'
                    ? `${filteredCategoriesList.length} matching`
                    : `${filteredServicesList.length} matching`}
              </span>
            )}
          </div>
        </div>

        {/* Single-Row Horizontal Scrollable Quick-Jump Strip */}
        <div
          ref={pillStripRef}
          className="flex items-center gap-2 overflow-x-auto pb-2 snap-x scroll-smooth"
          style={{ scrollbarWidth: 'thin' }}
        >
          <button
            type="button"
            onClick={() => setSelectedSlug('ALL')}
            className={`snap-start shrink-0 px-4 py-2 rounded-[10px] text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              selectedSlug === 'ALL'
                ? 'bg-[#411902] text-[#FFF8F0] shadow-xs'
                : 'bg-white border border-[#D7C2B9] text-[#411902] hover:bg-[#FFF8F0]'
            }`}
          >
            All <span className="font-mono tabular-nums">({publishedPages.length})</span>
          </button>

          {publishedPages.map((pg) => {
            const count = pageMetaMap.get(pg.id)?.itemCount ?? 0;
            const active = selectedSlug === pg.slug;
            return (
              <button
                key={`pill-${pg.id}`}
                type="button"
                onClick={() => setSelectedSlug(pg.slug)}
                className={`snap-start shrink-0 px-3.5 py-2 rounded-[10px] text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-[#A5374F] text-white shadow-xs'
                    : 'bg-white border border-[#D7C2B9] text-[#411902] hover:bg-[#FFF8F0] hover:border-[#A5374F]/50'
                }`}
              >
                <span>{pg.buttonLabel || pg.title}</span>
                <span className={`font-mono tabular-nums text-[11px] ${active ? 'text-white/90' : 'text-[#8C7A72]'}`}>
                  ({count})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Directory Content: Collections (Grid / List), Categories List, or Services List */}
      {directoryTab === 'categories' ? (
        filteredCategoriesList.length === 0 ? (
          <div className="rounded-[16px] border border-dashed border-[#D7C2B9] bg-[#FFFDF9] p-12 text-center space-y-3">
            <FolderOpen className="w-8 h-8 mx-auto text-[#A5374F]/60" aria-hidden="true" />
            <h3 className="font-serif text-lg font-bold text-[#411902]">No matching categories found</h3>
            <button
              type="button"
              onClick={() => {
                setSelectedSlug('ALL');
                setSearch('');
              }}
              className="px-4 py-2 rounded-[10px] bg-[#411902] text-white text-xs font-semibold cursor-pointer"
            >
              Show All Categories ({totalCategories})
            </button>
          </div>
        ) : (
          <div className="rounded-[16px] border border-[#E5D4C8] bg-[#FFFDF9] overflow-hidden divide-y divide-[#EDE0D4] shadow-xs">
            {filteredCategoriesList.map(({ cat, parentPg, catItems }, idx) => (
              <div
                key={cat.id}
                className="p-4 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FFF8F0]/70 transition-colors"
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <span className="font-mono text-xs font-semibold text-[#A5374F] tabular-nums w-6 shrink-0 pt-1">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="w-10 h-10 rounded-[10px] bg-[#FAF1E4] border border-[#E5D4C8] text-[#411902] flex items-center justify-center shrink-0">
                    <PageIconDisplay icon={cat.icon || parentPg.icon} sizePx={20} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-medium text-[#7D6557] truncate">
                      {parentPg.title} <span aria-hidden="true">·</span>{' '}
                      <span className="tabular-nums">
                        {catItems.length} {catItems.length === 1 ? 'Service' : 'Services'}
                      </span>
                    </p>
                    <h3 className="font-serif text-base sm:text-lg font-bold text-[#411902] leading-snug">
                      {cat.name}
                    </h3>
                    {cat.description && (
                      <p className="text-xs text-[#5E4A3E] line-clamp-1 mt-0.5">{cat.description}</p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 pl-9 sm:pl-0 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenMasterPage(parentPg.slug)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#411902] hover:bg-[#5B2606] text-[#FFF8F0] text-xs font-semibold whitespace-nowrap cursor-pointer"
                  >
                    <span>Explore</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : directoryTab === 'services' ? (
        filteredServicesList.length === 0 ? (
          <div className="rounded-[16px] border border-dashed border-[#D7C2B9] bg-[#FFFDF9] p-12 text-center space-y-3">
            <FolderOpen className="w-8 h-8 mx-auto text-[#A5374F]/60" aria-hidden="true" />
            <h3 className="font-serif text-lg font-bold text-[#411902]">No matching services found</h3>
            <button
              type="button"
              onClick={() => {
                setSelectedSlug('ALL');
                setSearch('');
              }}
              className="px-4 py-2 rounded-[10px] bg-[#411902] text-white text-xs font-semibold cursor-pointer"
            >
              Show All Services ({totalServices})
            </button>
          </div>
        ) : (
          <div className="rounded-[16px] border border-[#E5D4C8] bg-[#FFFDF9] overflow-hidden divide-y divide-[#EDE0D4] shadow-xs">
            {filteredServicesList.map(({ item, parentPg, catName }) => {
              const justAdded = addedItemId === item.id;
              return (
                <div
                  key={item.id}
                  className="p-4 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 hover:bg-[#FFF8F0]/70 transition-colors"
                >
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onSelectItem(item, parentPg)}
                      className="w-24 h-[64px] sm:w-28 sm:h-[72px] rounded-[10px] overflow-hidden shrink-0 bg-[#2B170E] border border-[#E5D4C8] cursor-pointer"
                    >
                      <ResilientCoverImage
                        src={item.mainImageUrl}
                        alt={item.title}
                        icon={parentPg.icon}
                        iconSizePx={22}
                      />
                    </button>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="text-[11px] font-medium text-[#A5374F] truncate">
                        {parentPg.title} <span aria-hidden="true">·</span>{' '}
                        <span className="text-[#7D6557]">{catName}</span>
                      </p>
                      <button
                        type="button"
                        onClick={() => onSelectItem(item, parentPg)}
                        className="text-left cursor-pointer block"
                      >
                        <h3 className="font-serif text-base font-bold text-[#411902] hover:text-[#A5374F] transition-colors line-clamp-1">
                          {item.title}
                        </h3>
                      </button>
                      <p className="text-xs text-[#5E4A3E] line-clamp-1">
                        {item.shortDescription}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#F3E9E0]">
                    <div className="sm:text-right">
                      <p className="font-mono text-sm font-bold text-[#411902] tabular-nums whitespace-nowrap">
                        {item.pricingType === 'custom_quotation'
                          ? 'On Quote'
                          : `₹${Number(item.basePrice || 0).toLocaleString('en-IN')}`}
                      </p>
                      <p className="text-[11px] text-[#7D6557] whitespace-nowrap">
                        {item.unitLabel || 'per setup'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSelectItem(item, parentPg)}
                        className="px-3 py-2 rounded-[10px] border border-[#D7C2B9] bg-white hover:border-[#411902] text-xs font-semibold text-[#411902] whitespace-nowrap cursor-pointer"
                      >
                        Details
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickAddItem(parentPg, item)}
                        className={`inline-flex items-center gap-1 px-3 py-2 rounded-[10px] text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                          justAdded
                            ? 'bg-[#1E6B43] text-white'
                            : 'bg-[#411902] hover:bg-[#5B2606] text-[#FFF8F0]'
                        }`}
                      >
                        {justAdded ? (
                          <>
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Added</span>
                          </>
                        ) : (
                          <>
                            <CalendarPlus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Add</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : filteredPages.length === 0 && activeRetiredNotices.length === 0 ? (
        <div className="rounded-[16px] border border-dashed border-[#D7C2B9] bg-[#FFFDF9] p-12 text-center space-y-3">
          <FolderOpen className="w-8 h-8 mx-auto text-[#A5374F]/60" aria-hidden="true" />
          <h3
            className="text-lg font-bold text-[#411902]"
            style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
          >
            No matching collections found
          </h3>
          <p className="text-xs text-[#6E5B4F] max-w-md mx-auto">
            Try clearing your search or selecting &ldquo;All&rdquo; to explore every available event &amp;
            catering collection.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedSlug('ALL');
              setSearch('');
            }}
            className="px-4 py-2 rounded-[10px] bg-[#411902] text-white text-xs font-semibold cursor-pointer"
          >
            Show All Collections ({publishedPages.length})
          </button>
        </div>
      ) : viewMode === 'list' ? (
        <div className="rounded-[16px] border border-[#E5D4C8] bg-[#FFFDF9] overflow-hidden divide-y divide-[#EDE0D4] shadow-xs">
          {filteredPages.map((pg, idx) => {
            const meta = pageMetaMap.get(pg.id);
            const pgCats = meta?.pgCats ?? [];
            const pgItems = meta?.pgItems ?? [];
            const itemCount = meta?.itemCount ?? 0;
            const catCount = meta?.catCount ?? 0;
            const minPrice = meta?.minPrice ?? null;
            const justAdded = addedPageId === pg.id;

            const searchLower = search.trim().toLowerCase();
            const isSearchActive = searchLower.length > 0;
            const autoExpandForSearch =
              isSearchActive &&
              (pgItems.some(
                (it) =>
                  it.title.toLowerCase().includes(searchLower) ||
                  it.shortDescription.toLowerCase().includes(searchLower)
              ) ||
                pgCats.some((c) => c.name.toLowerCase().includes(searchLower)));

            const isExpanded = expandedPageIds.includes(pg.id) || autoExpandForSearch;
            const selectedCatForPage = activeCatByPageId[pg.id] || 'ALL';

            const visibleItemsForAccordion = pgItems.filter((it) => {
              if (selectedCatForPage !== 'ALL' && it.categoryId !== selectedCatForPage) {
                return false;
              }
              if (isSearchActive && autoExpandForSearch) {
                const catName = pgCats.find((c) => c.id === it.categoryId)?.name || '';
                const matchesItem =
                  it.title.toLowerCase().includes(searchLower) ||
                  it.shortDescription.toLowerCase().includes(searchLower) ||
                  catName.toLowerCase().includes(searchLower) ||
                  pg.title.toLowerCase().includes(searchLower);
                return matchesItem;
              }
              return true;
            });

            return (
              <div key={`list-${pg.id}`} className="transition-colors">
                {/* Level 1: Collection Accordion Row */}
                <div
                  role="button"
                  tabIndex={0}
                  aria-expanded={isExpanded}
                  onClick={() => toggleExpandPage(pg.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleExpandPage(pg.id);
                    }
                  }}
                  className={`p-4 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 cursor-pointer transition-colors ${
                    isExpanded ? 'bg-[#FFF5E8]' : 'hover:bg-[#FFF8F0]/80'
                  }`}
                >
                  <div className="flex items-start gap-3 sm:gap-3.5 min-w-0 flex-1">
                    <span className="hidden sm:block font-mono text-xs font-bold text-[#A5374F] tabular-nums w-6 shrink-0 pt-2">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <div className="w-20 h-[60px] sm:w-32 sm:h-[78px] rounded-[10px] overflow-hidden shrink-0 bg-[#3A1806] border border-[#E5D4C8]">
                      <ResilientCoverImage
                        src={meta?.coverImage}
                        alt={pg.title}
                        icon={pg.icon}
                        iconSizePx={22}
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[#7D6557]">
                        <span className="truncate max-w-[160px] sm:max-w-none">{pg.categoryLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {catCount} {catCount === 1 ? 'Category' : 'Categories'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-[#411902] tabular-nums">
                          {itemCount} {itemCount === 1 ? 'Service' : 'Services'}
                        </span>
                      </div>
                      <h3 className="font-serif text-base sm:text-lg font-bold text-[#411902] leading-snug line-clamp-2 sm:line-clamp-1">
                        {pg.title}
                      </h3>
                      <p className="text-xs text-[#5E4A3E] line-clamp-1 leading-relaxed">
                        {pg.subtitle}
                      </p>
                    </div>
                  </div>

                  {/* Mobile-stacked / Desktop-inline Price + Actions */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3 shrink-0 pt-2.5 sm:pt-0 border-t sm:border-t-0 border-[#EFE3D9]">
                    <div className="flex items-baseline justify-between sm:block sm:text-right">
                      <span className="text-[10px] uppercase tracking-wider text-[#8C7A72] sm:block">
                        Starting
                      </span>
                      <span className="font-mono text-sm font-bold text-[#411902] tabular-nums whitespace-nowrap">
                        {minPrice !== null
                          ? `₹${minPrice.toLocaleString('en-IN')}`
                          : 'Custom Quote'}
                      </span>
                    </div>

                    <div
                      className="flex items-center gap-2 w-full sm:w-auto"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => toggleExpandPage(pg.id)}
                        className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[10px] text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                          isExpanded
                            ? 'bg-[#A5374F] text-white hover:bg-[#8E2C42]'
                            : 'bg-[#411902] hover:bg-[#5B2606] text-[#FFF8F0]'
                        }`}
                      >
                        <span>{isExpanded ? 'Hide' : 'View Services'}</span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleQuickAdd(pg)}
                        className={`inline-flex items-center justify-center gap-1 px-3 py-2 rounded-[10px] border text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                          justAdded
                            ? 'bg-[#EAF8F0] border-[#1E6B43]/40 text-[#1E6B43]'
                            : 'bg-white border-[#D7C2B9] hover:border-[#A5374F] hover:text-[#A5374F] text-[#411902]'
                        }`}
                      >
                        {justAdded ? (
                          <>
                            <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Added</span>
                          </>
                        ) : (
                          <>
                            <CalendarPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Plan</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Level 2 & 3: Expanded Warm-Ivory Nested Drawer (Categories -> Services) */}
                {isExpanded && (
                  <div className="bg-[#FAF4EC] border-t border-[#E8D8C8] px-3.5 sm:px-6 py-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-[#5E4A3E] leading-relaxed max-w-2xl">
                        <strong className="text-[#411902]">Step 2:</strong> Pick a category below or browse all{' '}
                        <span className="font-mono font-semibold tabular-nums">{pgItems.length}</span>{' '}
                        services in {pg.title}.
                      </p>
                      <button
                        type="button"
                        onClick={() => onOpenMasterPage(pg.slug)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] border border-[#D7C2B9] bg-white hover:border-[#411902] text-xs font-semibold text-[#411902] whitespace-nowrap cursor-pointer"
                      >
                        <span>Full Page View</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    {/* Level 2: Category Pill Tabs */}
                    {pgCats.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCollectionCategory(pg.id, 'ALL')}
                          className={`px-3 py-1.5 rounded-[8px] text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                            selectedCatForPage === 'ALL'
                              ? 'bg-[#411902] text-[#FFF8F0]'
                              : 'bg-white border border-[#DCC8B9] text-[#411902] hover:bg-[#FFF8F0]'
                          }`}
                        >
                          All Categories <span className="font-mono tabular-nums opacity-85">({pgItems.length})</span>
                        </button>
                        {pgCats.map((cat) => {
                          const catCountItems = pgItems.filter((it) => it.categoryId === cat.id).length;
                          const isCatActive = selectedCatForPage === cat.id;
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => setCollectionCategory(pg.id, cat.id)}
                              className={`px-3 py-1.5 rounded-[8px] text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer max-w-full text-left ${
                                isCatActive
                                  ? 'bg-[#A5374F] text-white'
                                  : 'bg-white border border-[#DCC8B9] text-[#411902] hover:bg-[#FFF8F0]'
                              }`}
                            >
                              <span>{cat.name}</span>{' '}
                              <span className={`font-mono tabular-nums text-[11px] ${isCatActive ? 'text-white/90' : 'text-[#8C7A72]'}`}>
                                ({catCountItems})
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Level 3: Clean Service Rows */}
                    {visibleItemsForAccordion.length === 0 ? (
                      <div className="rounded-[12px] border border-dashed border-[#D7C2B9] bg-white/80 p-5 text-center space-y-2">
                        <p className="text-xs text-[#6E5B4F]">
                          No services match this category filter right now.
                        </p>
                        {selectedCatForPage !== 'ALL' && (
                          <button
                            type="button"
                            onClick={() => setCollectionCategory(pg.id, 'ALL')}
                            className="text-xs font-semibold text-[#A5374F] hover:underline cursor-pointer"
                          >
                            Show all services in this collection
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-[12px] border border-[#E5D4C8] bg-[#FFFDF9] overflow-hidden divide-y divide-[#EFE3D9]">
                        {visibleItemsForAccordion.map((item) => {
                          const catLabel = pgCats.find((c) => c.id === item.categoryId)?.name || pg.categoryLabel;
                          const itemAdded = addedItemId === item.id;
                          return (
                            <div
                              key={item.id}
                              className="p-3 sm:px-4 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FFF8F0]/60 transition-colors"
                            >
                              <div className="flex items-start gap-3 min-w-0 flex-1">
                                <button
                                  type="button"
                                  onClick={() => onSelectItem(item, pg)}
                                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-[10px] overflow-hidden shrink-0 bg-[#2B170E] border border-[#E5D4C8] cursor-pointer"
                                  aria-label={`View details for ${item.title}`}
                                >
                                  <ResilientCoverImage
                                    src={item.mainImageUrl}
                                    alt={item.title}
                                    icon={pg.icon}
                                    iconSizePx={20}
                                  />
                                </button>
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <span className="block text-[11px] font-medium text-[#8C7A72] truncate">
                                    {catLabel}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => onSelectItem(item, pg)}
                                    className="text-left block cursor-pointer"
                                  >
                                    <h4 className="font-serif text-sm sm:text-base font-bold text-[#411902] hover:text-[#A5374F] transition-colors leading-snug line-clamp-2 sm:line-clamp-1">
                                      {item.title}
                                    </h4>
                                  </button>
                                  <p className="text-xs text-[#5E4A3E] line-clamp-1">
                                    {item.shortDescription}
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-wrap sm:flex-nowrap items-center justify-between sm:justify-end gap-2.5 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#F3E9E0]">
                                <div className="sm:text-right">
                                  <span className="block font-mono text-sm font-bold text-[#411902] tabular-nums whitespace-nowrap">
                                    {item.pricingType === 'custom_quotation'
                                      ? 'On Quote'
                                      : `₹${Number(item.basePrice || 0).toLocaleString('en-IN')}`}
                                  </span>
                                  {item.pricingType !== 'custom_quotation' && (
                                    <span className="block text-[11px] text-[#7D6557] whitespace-nowrap">
                                      {item.unitLabel || 'per setup'}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => onSelectItem(item, pg)}
                                    className="px-2.5 py-1.5 rounded-[8px] border border-[#D7C2B9] bg-white hover:border-[#411902] text-xs font-semibold text-[#411902] whitespace-nowrap cursor-pointer"
                                  >
                                    Details
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleQuickAddItem(pg, item)}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                                      itemAdded
                                        ? 'bg-[#1E6B43] text-white'
                                        : 'bg-[#411902] hover:bg-[#5B2606] text-[#FFF8F0]'
                                    }`}
                                  >
                                    {itemAdded ? (
                                      <>
                                        <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                        <span>Added</span>
                                      </>
                                    ) : (
                                      <>
                                        <CalendarPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                        <span>Add to Plan</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredPages.map((pg) => {
            const meta = pageMetaMap.get(pg.id);
            const itemCount = meta?.itemCount ?? 0;
            const catCount = meta?.catCount ?? 0;
            const minPrice = meta?.minPrice ?? null;
            const justAdded = addedPageId === pg.id;

            return (
              <article
                key={pg.id}
                className="group bg-[#FFFDF9] rounded-[16px] border border-[#E5D4C8] hover:border-[#411902]/60 shadow-xs hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 overflow-hidden flex flex-col"
              >
                {/* Clean 16:9 Cover Image */}
                <button
                  type="button"
                  onClick={() => onOpenMasterPage(pg.slug)}
                  className="aspect-video w-full overflow-hidden relative bg-[#3A1806] text-left cursor-pointer block"
                  aria-label={`Explore ${pg.title}`}
                >
                  <ResilientCoverImage
                    src={meta?.coverImage}
                    alt={pg.title}
                    icon={pg.icon}
                    fallbackLabel={pg.buttonLabel || pg.title}
                    className="group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#1A0903]/70 via-transparent to-transparent" />
                  <span className="absolute bottom-3 left-3 px-2.5 py-1 rounded-[8px] bg-[#1A0903]/75 backdrop-blur-xs text-[#FFF8F0] text-[11px] font-semibold tabular-nums">
                    {itemCount} {itemCount === 1 ? 'Service' : 'Services'}
                  </span>
                </button>

                {/* Card Content */}
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs text-[#7D6557]">
                      <span className="truncate">{pg.categoryLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="shrink-0 tabular-nums">
                        {catCount} {catCount === 1 ? 'Category' : 'Categories'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenMasterPage(pg.slug)}
                      className="text-left block w-full cursor-pointer"
                    >
                      <h3
                        className="text-lg font-bold text-[#411902] leading-snug group-hover:text-[#A5374F] transition-colors line-clamp-1"
                        style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
                      >
                        {pg.title}
                      </h3>
                    </button>

                    <p className="text-[13px] text-[#5E4A3E] line-clamp-2 leading-relaxed">
                      {pg.subtitle}
                    </p>
                  </div>

                  {/* Price Transparency & Dual CTAs */}
                  <div className="space-y-3 pt-3 border-t border-[#EFE3D9]">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs text-[#7D6557]">Starting price</span>
                      <span className="font-mono text-sm font-bold text-[#411902] tabular-nums">
                        {minPrice !== null
                          ? `Starting ₹${minPrice.toLocaleString('en-IN')}`
                          : 'Custom Quote'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenMasterPage(pg.slug)}
                        className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-[10px] bg-[#411902] hover:bg-[#5B2606] text-[#FFF8F0] text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer"
                      >
                        <span>Explore Services</span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleQuickAdd(pg)}
                        className={`inline-flex items-center justify-center gap-1 py-2.5 px-2.5 rounded-[10px] border text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                          justAdded
                            ? 'bg-[#EAF8F0] border-[#1E6B43]/40 text-[#1E6B43]'
                            : 'bg-white border-[#D7C2B9] hover:border-[#A5374F] hover:text-[#A5374F] text-[#411902]'
                        }`}
                      >
                        {justAdded ? (
                          <>
                            <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Added</span>
                          </>
                        ) : (
                          <>
                            <CalendarPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Add to Plan</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Services Inside Selected Collection (Quick Preview When Filtered to 1 Chip) */}
      {selectedPageObj && focusedCollectionItems.length > 0 && (
        <div className="space-y-4 pt-6 border-t border-[#E7D8CD]">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="text-xs font-semibold text-[#A5374F]">
                Included in {selectedPageObj.title}
              </span>
              <h3
                className="text-2xl font-bold text-[#411902] mt-0.5"
                style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
              >
                {focusedCollectionItems.length}{' '}
                {focusedCollectionItems.length === 1 ? 'Service' : 'Services'} Available
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onOpenMasterPage(selectedPageObj.slug)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#411902] text-[#FFF8F0] text-xs font-semibold hover:bg-[#5B2606] cursor-pointer whitespace-nowrap"
            >
              <span>Open Full Collection Page</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {focusedCollectionItems.map((it) => (
              <article
                key={it.id}
                className="bg-[#FFFDF9] rounded-[16px] border border-[#E5D4C8] overflow-hidden flex flex-col justify-between shadow-xs hover:shadow-md transition-all"
              >
                <button
                  type="button"
                  onClick={() => onSelectItem(it, selectedPageObj)}
                  className="aspect-video w-full overflow-hidden bg-[#2B170E] text-left cursor-pointer block"
                >
                  <ResilientCoverImage
                    src={it.mainImageUrl}
                    alt={it.title}
                    icon={selectedPageObj.icon}
                    fallbackLabel={it.title}
                  />
                </button>
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <h4
                      className="text-base font-bold text-[#411902] line-clamp-1"
                      style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
                    >
                      {it.title}
                    </h4>
                    <p className="text-xs text-[#5E4A3E] line-clamp-2 leading-relaxed">
                      {it.shortDescription}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#EFE3D9]">
                    <span className="font-mono text-sm font-bold text-[#411902] tabular-nums">
                      ₹{Number(it.basePrice || 0).toLocaleString('en-IN')}{' '}
                      <span className="text-[11px] font-sans font-normal text-[#6E5B4F]">
                        / {it.unitLabel}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectItem(it, selectedPageObj)}
                      className="text-xs font-semibold text-[#A5374F] hover:underline cursor-pointer whitespace-nowrap"
                    >
                      View Details
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* 48-Hour Sunset Locked Pages Notice (if any) */}
      {activeRetiredNotices.length > 0 && (
        <div className="space-y-4 pt-6 border-t border-[#E7D8CD]">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#A5374F]" aria-hidden="true" />
            <h3 className="font-headline text-lg font-bold text-[#6E5B4F]">
              Scheduled for Removal (48-Hour Notice)
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {activeRetiredNotices.map((notice) => {
              const cd = formatRemainingCountdown(notice.expiresAtIso, nowMs);
              return (
                <button
                  key={`hub-retired-${notice.pageId}`}
                  type="button"
                  onClick={() => onOpenMasterPage(notice.slug)}
                  className="group text-left bg-[#FAF6F0] rounded-[16px] border border-[#D7C2B9] hover:border-[#A5374F] transition overflow-hidden flex flex-col cursor-pointer opacity-90"
                >
                  {notice.bannerImageUrl && (
                    <div className="aspect-video w-full overflow-hidden relative bg-[#2B170E]">
                      <img
                        src={notice.bannerImageUrl}
                        alt={notice.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover opacity-40 grayscale"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#2B170E]/85 via-[#2B170E]/35 to-transparent" />
                      <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-white">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#F5D8A8]">
                          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                          Locked · Removing Soon
                        </span>
                        <span className="font-mono text-[11px] font-bold tabular-nums text-white">
                          {cd.compactLabel}
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="p-4 flex-1 flex flex-col justify-between gap-2.5">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <Lock className="w-3.5 h-3.5 text-[#A5374F] shrink-0" aria-hidden="true" />
                        <h4 className="font-headline text-base font-bold text-[#6E5B4F] line-through decoration-[#A5374F]/40">
                          {notice.title}
                        </h4>
                      </div>
                      <p className="text-xs text-[#7A685F] leading-relaxed">
                        Scheduled for permanent removal. Click to view full notice.
                      </p>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-[#E7D8CD] text-xs font-semibold text-[#A5374F]">
                      <span className="font-mono tabular-nums">{cd.label}</span>
                      <span className="inline-flex items-center gap-1">
                        Notice <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Most Booked Signature Services Strip */}
      {selectedSlug === 'ALL' && featuredItems.length > 0 && (
        <div className="pt-8 border-t border-[#E7D8CD] space-y-5">
          <div>
            <span className="text-xs font-semibold text-[#A5374F]">
              Most Booked Signatures
            </span>
            <h2
              className="text-2xl font-bold text-[#411902] mt-0.5"
              style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
            >
              Popular Services Ready to Book
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {featuredItems.map((it) => {
              const parentPg = publishedPages.find((p) => p.id === it.pageId);
              if (!parentPg) return null;
              return (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => onSelectItem(it, parentPg)}
                  className="text-left bg-[#FFFDF9] rounded-[14px] border border-[#E7D8CD] hover:border-[#411902] hover:shadow-md p-3.5 flex gap-3.5 cursor-pointer transition-all"
                >
                  <div className="w-20 h-20 rounded-[10px] overflow-hidden shrink-0 border border-[#EFE3D9] bg-[#3A1806]">
                    <ResilientCoverImage
                      src={it.mainImageUrl}
                      alt={it.title}
                      icon={parentPg.icon}
                      iconSizePx={24}
                    />
                  </div>
                  <div className="min-w-0 flex-1 flex flex-col justify-between">
                    <div>
                      <span className="text-[11px] font-medium text-[#A5374F] line-clamp-1">
                        {parentPg.title}
                      </span>
                      <h3 className="font-title text-sm font-bold text-[#411902] line-clamp-1 mt-0.5">
                        {it.title}
                      </h3>
                    </div>
                    <p className="font-mono font-bold text-sm text-[#1D1B17] tabular-nums">
                      ₹{Number(it.basePrice || 0).toLocaleString('en-IN')}{' '}
                      <span className="text-[11px] font-sans font-normal text-[#6E5B4F]">
                        / {it.unitLabel}
                      </span>
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Bottom Back Button */}
      {onBackToHome && (
        <div className="pt-4 flex justify-center">
          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] border border-[#D7C2B9] bg-white hover:bg-[#411902] hover:text-[#FFF8F0] hover:border-[#411902] text-xs font-semibold text-[#411902] transition-all cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to Home</span>
          </button>
        </div>
      )}
    </section>
  );
};
