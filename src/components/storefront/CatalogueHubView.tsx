import React, { useMemo, useState } from 'react';
import { ArrowRight, Search, Sparkles } from 'lucide-react';
import { PageIconDisplay } from '../PageIconDisplay';
import {
  CatalogueCategoryDoc,
  CatalogueItemDoc,
  MasterCataloguePageDoc,
} from '../../types/oms';

interface CatalogueHubViewProps {
  pages: MasterCataloguePageDoc[];
  categories: CatalogueCategoryDoc[];
  items: CatalogueItemDoc[];
  onOpenMasterPage: (slug: string) => void;
  onSelectItem: (item: CatalogueItemDoc, page: MasterCataloguePageDoc) => void;
}

export const CatalogueHubView: React.FC<CatalogueHubViewProps> = ({
  pages,
  categories,
  items,
  onOpenMasterPage,
  onSelectItem,
}) => {
  const [search, setSearch] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<string>('ALL');

  const publishedPages = useMemo(
    () =>
      pages
        .filter((p) => p.status === 'published' && p.showInCatalogueHub !== false)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [pages]
  );

  const verticalGroups = useMemo(() => {
    const set = new Set<string>(publishedPages.map((p) => p.categoryLabel));
    return Array.from(set);
  }, [publishedPages]);

  const filteredPages = useMemo(() => {
    const q = search.trim().toLowerCase();
    return publishedPages.filter((pg) => {
      if (selectedGroup !== 'ALL' && pg.categoryLabel !== selectedGroup) return false;
      if (!q) return true;
      const matchesPage =
        pg.title.toLowerCase().includes(q) ||
        pg.subtitle.toLowerCase().includes(q) ||
        pg.categoryLabel.toLowerCase().includes(q);
      if (matchesPage) return true;
      return items.some(
        (it) =>
          it.pageId === pg.id &&
          it.status === 'published' &&
          (it.title.toLowerCase().includes(q) || it.shortDescription.toLowerCase().includes(q))
      );
    });
  }, [publishedPages, selectedGroup, search, items]);

  const featuredItems = useMemo(
    () =>
      items
        .filter((it) => it.status === 'published' && it.featuredPopular)
        .slice(0, 6),
    [items]
  );

  return (
    <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-br from-[#411902] via-[#5C2608] to-[#7D293B] text-white p-6 md:p-10 shadow-lg">
        <div className="max-w-3xl space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-[#F3E5D5] text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            All 21 Event, Wedding &amp; Catering Verticals
          </span>
          <h1 className="font-headline text-3xl md:text-4xl font-bold leading-tight">
            One More Scoop Master Service Directory
          </h1>
          <p className="text-sm md:text-base text-[#F3E5D5]/90">
            Explore turnkey Wedding Planning, Crystal Stages, Shahi Catering, Live Gelato Carts,
            Venues, Photography, DJ &amp; Infra — shortlist multiple services into a single Event Plan.
          </p>

          <div className="pt-2 relative max-w-xl">
            <Search className="w-4 h-4 text-[#411902]/60 absolute left-3.5 top-1/2 -translate-y-1/2 mt-1" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search stages, catering thalis, German hangers, venues, DJ..."
              className="w-full pl-10 pr-4 py-3 rounded-xl bg-white text-[#1D1B17] text-sm shadow-sm focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Group Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSelectedGroup('ALL')}
          className={`px-3.5 py-2 rounded-full text-xs font-semibold cursor-pointer transition ${
            selectedGroup === 'ALL'
              ? 'bg-[#411902] text-white shadow-sm'
              : 'bg-white border border-[#D7C2B9] text-[#411902] hover:bg-[#FFF8F0]'
          }`}
        >
          All Categories ({publishedPages.length})
        </button>
        {verticalGroups.map((grp) => (
          <button
            key={grp}
            type="button"
            onClick={() => setSelectedGroup(grp)}
            className={`px-3.5 py-2 rounded-full text-xs font-semibold cursor-pointer transition ${
              selectedGroup === grp
                ? 'bg-[#411902] text-white shadow-sm'
                : 'bg-white border border-[#D7C2B9] text-[#411902] hover:bg-[#FFF8F0]'
            }`}
          >
            {grp}
          </button>
        ))}
      </div>

      {/* Domain Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredPages.map((pg) => {
          const catCount = categories.filter((c) => c.pageId === pg.id && c.active).length;
          const itemCount = items.filter((i) => i.pageId === pg.id && i.status === 'published').length;
          return (
            <button
              key={pg.id}
              type="button"
              onClick={() => onOpenMasterPage(pg.slug)}
              className="group text-left bg-white rounded-2xl border border-[#E7D8CD] hover:border-[#411902] shadow-sm hover:shadow-md transition overflow-hidden flex flex-col cursor-pointer"
            >
              {pg.bannerImageUrl && (
                <div className="h-36 w-full overflow-hidden relative bg-[#FFF8F0]">
                  <img
                    src={pg.bannerImageUrl}
                    alt={pg.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent" />
                  <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-white">
                    <span className="px-2 py-0.5 rounded bg-white/20 backdrop-blur-sm text-[10px] font-mono font-bold uppercase">
                      {pg.pageCode} • {pg.categoryLabel}
                    </span>
                    <span className="text-[11px] font-semibold">
                      {itemCount} Services
                    </span>
                  </div>
                </div>
              )}

              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2.5 mb-1.5">
                    <span className="w-8 h-8 rounded-lg bg-[#FFF8F0] border border-[#D7A16B]/50 flex items-center justify-center text-[#411902] shrink-0">
                      <PageIconDisplay icon={pg.icon} sizePx={18} />
                    </span>
                    <h2 className="font-headline text-lg font-bold text-[#411902] leading-snug">
                      {pg.title}
                    </h2>
                  </div>
                  <p className="text-xs text-[#5E4A3E] line-clamp-2">{pg.subtitle}</p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#F2E7DF] text-xs font-semibold text-[#A5374F]">
                  <span>{catCount} Categories</span>
                  <span className="inline-flex items-center gap-1 group-hover:translate-x-0.5 transition">
                    Explore <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Popular Highlight Strip */}
      {featuredItems.length > 0 && (
        <div className="pt-4 border-t border-[#E7D8CD] space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-widest text-[#A5374F]">
                Most Booked Event Signatures
              </span>
              <h2 className="font-headline text-2xl font-bold text-[#411902]">
                Featured Wedding &amp; Celebration Services
              </h2>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {featuredItems.map((it) => {
              const parentPg = publishedPages.find((p) => p.id === it.pageId);
              if (!parentPg) return null;
              return (
                <div
                  key={it.id}
                  onClick={() => onSelectItem(it, parentPg)}
                  className="bg-white rounded-xl border border-[#E7D8CD] hover:border-[#411902] p-3 flex gap-3 cursor-pointer transition"
                >
                  <img
                    src={it.mainImageUrl}
                    alt={it.title}
                    className="w-20 h-20 rounded-lg object-cover shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#A5374F]">
                      {parentPg.title}
                    </span>
                    <h3 className="font-title text-sm font-bold text-[#411902] line-clamp-1">
                      {it.title}
                    </h3>
                    <p className="font-mono font-bold text-sm text-[#1D1B17] mt-1 tabular-nums">
                      ₹{it.basePrice.toLocaleString('en-IN')}{' '}
                      <span className="text-[11px] font-normal text-[#6E5B4F]">
                        / {it.unitLabel}
                      </span>
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
