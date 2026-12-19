import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  FolderOpen,
  Layers,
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
  MasterInteractionMode,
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
}

function formatInteractionLabel(mode: MasterInteractionMode): string {
  if (mode === 'direct_purchase') return 'Order Online';
  if (mode === 'both') return 'Quote & Order';
  return 'Event Quote';
}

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
  const [selectedGroup, setSelectedGroup] = useState<string>('ALL');

  const publishedPages = useMemo(
    () =>
      pages
        .filter((p) => p.status === 'published' && p.showInCatalogueHub !== false)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [pages]
  );

  // Pages marked "Feature at Top of Catalogue" (showInStorefrontNav === true)
  const featuredSpotlightPages = useMemo(
    () => publishedPages.filter((p) => p.showInStorefrontNav),
    [publishedPages]
  );

  const verticalGroups = useMemo(() => {
    const counts = new Map<string, number>();
    publishedPages.forEach((p) => {
      counts.set(p.categoryLabel, (counts.get(p.categoryLabel) || 0) + 1);
    });
    return Array.from(counts.entries()).map(([label, count]) => ({ label, count }));
  }, [publishedPages]);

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

  const filteredPages = useMemo(() => {
    const q = search.trim().toLowerCase();
    return publishedPages.filter((pg) => {
      if (selectedGroup !== 'ALL' && pg.categoryLabel !== selectedGroup) return false;
      if (!q) return true;
      const matchesPage =
        pg.title.toLowerCase().includes(q) ||
        pg.subtitle.toLowerCase().includes(q) ||
        pg.categoryLabel.toLowerCase().includes(q) ||
        pg.pageCode.toLowerCase().includes(q);
      if (matchesPage) return true;
      const matchesCat = categories.some(
        (c) => c.pageId === pg.id && c.active !== false && c.name.toLowerCase().includes(q)
      );
      if (matchesCat) return true;
      return items.some(
        (it) =>
          it.pageId === pg.id &&
          it.status === 'published' &&
          (it.title.toLowerCase().includes(q) || it.shortDescription.toLowerCase().includes(q))
      );
    });
  }, [publishedPages, selectedGroup, search, categories, items]);

  const activeRetiredNotices = useMemo(
    () =>
      retiredPageNotices.filter(
        (n) =>
          n.showInCatalogueHub !== false &&
          !publishedPages.some((pg) => pg.slug === n.slug) &&
          new Date(n.expiresAtIso).getTime() > nowMs &&
          (selectedGroup === 'ALL' || n.categoryLabel === selectedGroup) &&
          (!search.trim() ||
            n.title.toLowerCase().includes(search.trim().toLowerCase()) ||
            n.categoryLabel.toLowerCase().includes(search.trim().toLowerCase()))
      ),
    [retiredPageNotices, publishedPages, nowMs, selectedGroup, search]
  );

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

  const getTileMeta = (pg: MasterCataloguePageDoc) => {
    const pgCats = categories
      .filter((c) => c.pageId === pg.id && c.active !== false)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const pgItems = items.filter((i) => i.pageId === pg.id && i.status === 'published');
    const priced = pgItems.map((i) => Number(i.basePrice || 0)).filter((n) => n > 0);
    const minPrice = priced.length > 0 ? Math.min(...priced) : null;
    const coverImage =
      pg.bannerImageUrl || pgItems.find((i) => Boolean(i.mainImageUrl))?.mainImageUrl || '';
    return {
      pgCats,
      pgItems,
      catCount: pgCats.length,
      itemCount: pgItems.length,
      minPrice,
      coverImage,
    };
  };

  const showSpotlight =
    selectedGroup === 'ALL' && !search.trim() && featuredSpotlightPages.length > 0;

  return (
    <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-10">
      {/* Top Breadcrumb / Back Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {onBackToHome ? (
          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#D7C2B9] bg-white hover:bg-[#411902] hover:text-[#FFF8F0] hover:border-[#411902] text-xs font-semibold text-[#411902] transition-all cursor-pointer shadow-2xs"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </button>
        ) : (
          <div />
        )}

        <div className="flex items-center gap-4 text-[11px] font-medium text-[#6E5B4F]">
          <span>
            <strong className="font-mono text-[#411902] tabular-nums">{publishedPages.length}</strong>{' '}
            Collections
          </span>
          <span className="h-3 w-px bg-[#D7C2B9]" aria-hidden="true" />
          <span>
            <strong className="font-mono text-[#411902] tabular-nums">{totalCategories}</strong>{' '}
            Categories
          </span>
          <span className="h-3 w-px bg-[#D7C2B9]" aria-hidden="true" />
          <span>
            <strong className="font-mono text-[#411902] tabular-nums">{totalServices}</strong>{' '}
            Services
          </span>
        </div>
      </div>

      {/* Luxury Editorial Hero (Customizable from Page & Master Catalogue Studio) */}
      <div
        className={`group relative overflow-hidden rounded-3xl border shadow-2xl ${heroPaddingClass}`}
        style={{
          borderColor: hexToRgba(hero.accentColor, 0.35),
          backgroundColor: hero.gradientStart,
          color: hero.textColor,
        }}
      >
        {/* Background Banner Photo with Gentle Cinematic Hover Depth */}
        {hero.showBannerImage && hero.bannerImageUrl && (
          <img
            src={hero.bannerImageUrl}
            alt={hero.headline}
            className="absolute inset-0 w-full h-full object-cover scale-[1.03] group-hover:scale-[1.07] transition-transform duration-[1800ms] ease-out"
          />
        )}

        {/* Tunable Multi-Stop Luxury Gradient Overlay */}
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{ background: heroOverlayBg }}
        />

        {/* Selected Luxury Visual Effect Layer */}
        {hero.effectStyle === 'gold_shimmer' && (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-3 sm:inset-4 rounded-2xl border"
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
              className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em]"
              style={{ color: hero.accentColor }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              {hero.eyebrow}
            </span>
            <span
              aria-hidden="true"
              className="hidden sm:block h-px w-12"
              style={{ backgroundColor: hexToRgba(hero.accentColor, 0.5) }}
            />
          </div>

          <h1
            className="text-3xl sm:text-4xl lg:text-5xl font-bold leading-[1.12] tracking-tight"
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

          {/* Frosted Glass Luxury Search Input */}
          <div className="pt-2 relative max-w-xl">
            <Search className="w-4 h-4 text-[#5E4A3E] absolute left-4 top-1/2 -translate-y-1/2 mt-1" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={hero.searchPlaceholder}
              className="w-full pl-11 pr-10 py-3.5 rounded-2xl bg-[#FFFDF9]/95 backdrop-blur-md text-[#1D1B17] placeholder:text-[#8C7A72] text-sm shadow-lg border border-white/60 focus:outline-none focus:ring-2"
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

      {/* Featured Spotlight Strip (Pages toggled "Feature at Top of Catalogue") */}
      {showSpotlight && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2 border-b border-[#E7D8CD] pb-3">
            <div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#A5374F]">
                <Star className="w-3.5 h-3.5 fill-[#A5374F]" />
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
              Handpicked highlights from our master planners
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {featuredSpotlightPages.slice(0, 6).map((pg) => {
              const meta = getTileMeta(pg);
              return (
                <button
                  key={`spot-${pg.id}`}
                  type="button"
                  onClick={() => onOpenMasterPage(pg.slug)}
                  className="group relative h-64 rounded-2xl overflow-hidden text-left border border-[#D7A16B]/50 shadow-sm hover:shadow-xl transition-all duration-300 cursor-pointer bg-[#2B170E]"
                >
                  {meta.coverImage && (
                    <img
                      src={meta.coverImage}
                      alt={pg.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#1F0C03]/92 via-[#1F0C03]/45 to-transparent" />

                  <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between">
                    <span className="px-2.5 py-1 rounded-md bg-[#FFF8F0]/95 text-[#411902] text-[10px] font-bold uppercase tracking-wider shadow-xs">
                      Featured · {pg.pageCode}
                    </span>
                    <span className="w-8 h-8 rounded-full bg-white/15 backdrop-blur-sm border border-white/25 flex items-center justify-center text-white">
                      <PageIconDisplay icon={pg.icon} sizePx={16} />
                    </span>
                  </div>

                  <div className="absolute bottom-0 inset-x-0 p-5 text-white space-y-1.5">
                    <span className="text-[10px] uppercase tracking-[0.16em] text-[#F5D8A8] font-semibold block">
                      {pg.categoryLabel}
                    </span>
                    <h3
                      className="text-xl font-bold leading-snug line-clamp-1"
                      style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
                    >
                      {pg.title}
                    </h3>
                    <div className="flex items-center justify-between pt-1.5 border-t border-white/20 text-xs text-[#F5EAE0]">
                      <span className="font-mono tabular-nums">
                        {meta.itemCount} {meta.itemCount === 1 ? 'Service' : 'Services'}
                        {meta.minPrice !== null ? ` · From ₹${meta.minPrice.toLocaleString('en-IN')}` : ''}
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-[#F5D8A8] group-hover:translate-x-1 transition-transform">
                        Open <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Domain Filter Bar */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2 border-b border-[#E7D8CD] pb-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#A5374F]">
              Complete Directory
            </span>
            <h2
              className="text-2xl sm:text-3xl font-bold text-[#411902] mt-0.5"
              style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
            >
              Browse All Collections
            </h2>
          </div>
          {(selectedGroup !== 'ALL' || search.trim()) && (
            <button
              type="button"
              onClick={() => {
                setSelectedGroup('ALL');
                setSearch('');
              }}
              className="text-xs font-semibold text-[#A5374F] hover:underline cursor-pointer"
            >
              Reset filters
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedGroup('ALL')}
            className={`px-3.5 py-2 rounded-full text-xs font-semibold transition cursor-pointer ${
              selectedGroup === 'ALL'
                ? 'bg-[#411902] text-[#FFF8F0] shadow-xs'
                : 'bg-white border border-[#D7C2B9] text-[#411902] hover:bg-[#FFF8F0]'
            }`}
          >
            All ({publishedPages.length})
          </button>
          {verticalGroups.map((grp) => (
            <button
              key={grp.label}
              type="button"
              onClick={() => setSelectedGroup(grp.label)}
              className={`px-3.5 py-2 rounded-full text-xs font-semibold transition cursor-pointer ${
                selectedGroup === grp.label
                  ? 'bg-[#411902] text-[#FFF8F0] shadow-xs'
                  : 'bg-white border border-[#D7C2B9] text-[#411902] hover:bg-[#FFF8F0]'
              }`}
            >
              {grp.label} <span className="opacity-70 font-mono">({grp.count})</span>
            </button>
          ))}
        </div>
      </div>

      {/* Luxury Full-Detail Tiles Grid */}
      {filteredPages.length === 0 && activeRetiredNotices.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D7C2B9] bg-[#FFFDF9] p-12 text-center space-y-3">
          <FolderOpen className="w-8 h-8 mx-auto text-[#A5374F]/60" />
          <h3
            className="text-lg font-bold text-[#411902]"
            style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
          >
            No matching collections found
          </h3>
          <p className="text-xs text-[#6E5B4F] max-w-md mx-auto">
            Try clearing your search or selecting "All" to explore every available event &amp;
            catering collection.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedGroup('ALL');
              setSearch('');
            }}
            className="px-4 py-2 rounded-full bg-[#411902] text-white text-xs font-semibold cursor-pointer"
          >
            Show All Collections
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredPages.map((pg) => {
            const meta = getTileMeta(pg);
            const visibleCats = meta.pgCats.slice(0, 3);
            const extraCatCount = Math.max(0, meta.pgCats.length - visibleCats.length);
            return (
              <button
                key={pg.id}
                type="button"
                onClick={() => onOpenMasterPage(pg.slug)}
                className="group text-left bg-[#FFFDF9] rounded-2xl border border-[#E5D4C8] hover:border-[#411902] shadow-xs hover:shadow-xl transition-all duration-300 overflow-hidden flex flex-col cursor-pointer"
              >
                {/* Cover Media */}
                <div className="h-48 w-full overflow-hidden relative bg-[#3A1806]">
                  {meta.coverImage ? (
                    <img
                      src={meta.coverImage}
                      alt={pg.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#411902] to-[#7C2238] text-[#F5D8A8]/70">
                      <PageIconDisplay icon={pg.icon} sizePx={42} />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#1F0C03]/80 via-[#1F0C03]/15 to-transparent" />

                  {/* Top Badges */}
                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                    <span className="px-2.5 py-1 rounded-md bg-black/50 backdrop-blur-sm text-[#FFF8F0] text-[10px] font-mono font-bold uppercase tracking-wider border border-white/15">
                      {pg.pageCode} · {pg.categoryLabel}
                    </span>
                    {pg.showInStorefrontNav && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#D7A16B] text-[#2B1002] text-[10px] font-bold">
                        <Star className="w-2.5 h-2.5 fill-[#2B1002]" />
                        Featured
                      </span>
                    )}
                  </div>

                  {/* Bottom Service Count Overlay */}
                  <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-white">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#F5EAE0]">
                      <Layers className="w-3.5 h-3.5 text-[#F5D8A8]" />
                      {formatInteractionLabel(pg.defaultInteractionMode)}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white/15 backdrop-blur-sm text-[11px] font-semibold tabular-nums border border-white/20">
                      {meta.itemCount} {meta.itemCount === 1 ? 'Service' : 'Services'}
                    </span>
                  </div>
                </div>

                {/* Tile Body */}
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex items-start gap-3">
                      <span className="w-10 h-10 rounded-xl bg-[#FFF8F0] border border-[#D7A16B]/60 flex items-center justify-center text-[#411902] shrink-0 shadow-2xs">
                        <PageIconDisplay icon={pg.icon} sizePx={20} />
                      </span>
                      <div className="min-w-0">
                        <h3
                          className="text-lg font-bold text-[#411902] leading-snug group-hover:text-[#A5374F] transition-colors"
                          style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
                        >
                          {pg.title}
                        </h3>
                        <p className="text-xs text-[#5E4A3E] line-clamp-2 mt-0.5 leading-relaxed">
                          {pg.subtitle}
                        </p>
                      </div>
                    </div>

                    {/* Real Categories Preview */}
                    {visibleCats.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {visibleCats.map((cat) => (
                          <span
                            key={cat.id}
                            className="px-2 py-0.5 rounded-md bg-[#FBF4EC] border border-[#E7D8CD] text-[10.5px] font-medium text-[#5E4A3E]"
                          >
                            {cat.name}
                          </span>
                        ))}
                        {extraCatCount > 0 && (
                          <span className="text-[10.5px] font-semibold text-[#A5374F]">
                            +{extraCatCount} more
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Structured Metrics + CTA */}
                  <div className="space-y-3 pt-3 border-t border-[#EFE3D9]">
                    <div className="grid grid-cols-3 gap-2 text-left">
                      <div>
                        <span className="block text-[10px] uppercase tracking-wider text-[#8C7A72]">
                          Categories
                        </span>
                        <span className="font-mono text-xs font-bold text-[#411902] tabular-nums">
                          {meta.catCount}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase tracking-wider text-[#8C7A72]">
                          Services
                        </span>
                        <span className="font-mono text-xs font-bold text-[#411902] tabular-nums">
                          {meta.itemCount}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="block text-[10px] uppercase tracking-wider text-[#8C7A72]">
                          Starting
                        </span>
                        <span className="font-mono text-xs font-bold text-[#411902] tabular-nums">
                          {meta.minPrice !== null
                            ? `₹${meta.minPrice.toLocaleString('en-IN')}`
                            : 'On Quote'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2.5 border-t border-[#F3E9E0] text-xs font-semibold text-[#A5374F]">
                      <span>View full details</span>
                      <span className="inline-flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                        Explore Collection <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* 48-Hour Sunset Locked Pages Notice (if any) */}
      {activeRetiredNotices.length > 0 && (
        <div className="space-y-4 pt-6 border-t border-[#E7D8CD]">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#A5374F]" />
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
                  className="group text-left bg-[#FAF6F0] rounded-2xl border border-[#D7C2B9] hover:border-[#A5374F] transition overflow-hidden flex flex-col cursor-pointer opacity-90"
                >
                  {notice.bannerImageUrl && (
                    <div className="h-32 w-full overflow-hidden relative bg-[#2B170E]">
                      <img
                        src={notice.bannerImageUrl}
                        alt={notice.title}
                        className="w-full h-full object-cover opacity-40 grayscale"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#2B170E]/85 via-[#2B170E]/35 to-transparent" />
                      <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-white">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#F5D8A8]">
                          <Lock className="w-3.5 h-3.5" />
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
                        <Lock className="w-3.5 h-3.5 text-[#A5374F] shrink-0" />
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
                        Notice <ArrowRight className="w-3.5 h-3.5" />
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
      {featuredItems.length > 0 && (
        <div className="pt-8 border-t border-[#E7D8CD] space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#A5374F]">
                Most Booked Event Signatures
              </span>
              <h2
                className="text-2xl font-bold text-[#411902] mt-0.5"
                style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
              >
                Popular Services Ready to Book
              </h2>
            </div>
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
                  className="text-left bg-[#FFFDF9] rounded-2xl border border-[#E7D8CD] hover:border-[#411902] hover:shadow-md p-3.5 flex gap-3.5 cursor-pointer transition-all"
                >
                  <img
                    src={it.mainImageUrl}
                    alt={it.title}
                    className="w-20 h-20 rounded-xl object-cover shrink-0 border border-[#EFE3D9]"
                  />
                  <div className="min-w-0 flex-1 flex flex-col justify-between">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#A5374F] line-clamp-1">
                        {parentPg.title}
                      </span>
                      <h3 className="font-title text-sm font-bold text-[#411902] line-clamp-1 mt-0.5">
                        {it.title}
                      </h3>
                    </div>
                    <p className="font-mono font-bold text-sm text-[#1D1B17] tabular-nums">
                      ₹{it.basePrice.toLocaleString('en-IN')}{' '}
                      <span className="text-[11px] font-normal text-[#6E5B4F]">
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
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#D7C2B9] bg-white hover:bg-[#411902] hover:text-[#FFF8F0] hover:border-[#411902] text-xs font-semibold text-[#411902] transition-all cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </button>
        </div>
      )}
    </section>
  );
};
