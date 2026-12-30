import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Database,
  FolderPlus,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { PageIconDisplay } from '../PageIconDisplay';
import {
  CatalogueCategoryDoc,
  CatalogueItemDoc,
  CatalogueSubcategoryDoc,
  MasterCataloguePageDoc,
  MasterPublishStatus,
} from '../../types/oms';

interface HierarchyTreePaneProps {
  pages: MasterCataloguePageDoc[];
  categories: CatalogueCategoryDoc[];
  subcategories: CatalogueSubcategoryDoc[];
  items: CatalogueItemDoc[];
  selectedPageId: string;
  selectedCategoryId: string | 'ALL';
  selectedSubcategoryId: string | 'ALL';
  searchQuery: string;
  statusFilter: 'ALL' | MasterPublishStatus;
  onSearchChange: (val: string) => void;
  onStatusFilterChange: (val: 'ALL' | MasterPublishStatus) => void;
  onSelectPage: (pageId: string) => void;
  onSelectCategory: (categoryId: string | 'ALL') => void;
  onSelectSubcategory: (subcategoryId: string | 'ALL') => void;
  onCreatePage: () => void;
  onCreateCategory: (pageId: string, name: string) => void;
  onCreateSubcategory: (pageId: string, categoryId: string, name: string) => void;
  onCreateItemInSubcategory: (pageId: string, categoryId: string, subcategoryId: string) => void;
  onDeleteCategory: (categoryId: string) => void;
  onDeleteSubcategory: (subcategoryId: string) => void;
  onSeed21Domains: () => Promise<void>;
  onSyncLegacy: () => Promise<void>;
  isSeeding: boolean;
  recycleBinCount?: number;
  showRecycleBin?: boolean;
  onToggleRecycleBin?: () => void;
}

export const HierarchyTreePane: React.FC<HierarchyTreePaneProps> = ({
  pages,
  categories,
  subcategories,
  items,
  selectedPageId,
  selectedCategoryId,
  selectedSubcategoryId,
  searchQuery,
  statusFilter,
  onSearchChange,
  onStatusFilterChange,
  onSelectPage,
  onSelectCategory,
  onSelectSubcategory,
  onCreatePage,
  onCreateCategory,
  onCreateSubcategory,
  onCreateItemInSubcategory,
  onDeleteCategory,
  onDeleteSubcategory,
  onSeed21Domains,
  onSyncLegacy,
  isSeeding,
  recycleBinCount = 0,
  showRecycleBin = false,
  onToggleRecycleBin,
}) => {
  const [expandedPages, setExpandedPages] = useState<Record<string, boolean>>({});
  const [expandedCats, setExpandedCats] = useState<Record<string, boolean>>({});
  const [addingCatPageId, setAddingCatPageId] = useState<string | null>(null);
  const [newCatName, setNewCatName] = useState('');
  const [addingSubCatId, setAddingSubCatId] = useState<string | null>(null);
  const [newSubName, setNewSubName] = useState('');
  const [confirmSeed, setConfirmSeed] = useState(false);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchMetaByPageId = useMemo(() => {
    const map = new Map<
      string,
      {
        pageMatches: boolean;
        matchedCatIds: Set<string>;
        matchedSubIds: Set<string>;
        matchedItemCount: number;
        badgeLabel: string | null;
      }
    >();

    if (!normalizedQuery) return map;

    pages.forEach((p) => {
      const pageMatches =
        p.title.toLowerCase().includes(normalizedQuery) ||
        p.pageCode.toLowerCase().includes(normalizedQuery) ||
        (p.subtitle || '').toLowerCase().includes(normalizedQuery) ||
        p.categoryLabel.toLowerCase().includes(normalizedQuery) ||
        (p.buttonLabel || '').toLowerCase().includes(normalizedQuery);

      const matchedCatIds = new Set<string>();
      categories
        .filter((c) => c.pageId === p.id)
        .forEach((c) => {
          if (
            c.name.toLowerCase().includes(normalizedQuery) ||
            (c.description || '').toLowerCase().includes(normalizedQuery)
          ) {
            matchedCatIds.add(c.id);
          }
        });

      const matchedSubIds = new Set<string>();
      subcategories
        .filter((s) => s.pageId === p.id)
        .forEach((s) => {
          if (s.name.toLowerCase().includes(normalizedQuery)) {
            matchedSubIds.add(s.id);
            matchedCatIds.add(s.categoryId);
          }
        });

      const matchedItems = items.filter(
        (i) =>
          i.pageId === p.id &&
          (i.title.toLowerCase().includes(normalizedQuery) ||
            (i.skuCode || '').toLowerCase().includes(normalizedQuery) ||
            (i.shortDescription || '').toLowerCase().includes(normalizedQuery))
      );
      matchedItems.forEach((it) => {
        if (it.categoryId) matchedCatIds.add(it.categoryId);
      });

      if (pageMatches || matchedCatIds.size > 0 || matchedSubIds.size > 0 || matchedItems.length > 0) {
        let badgeLabel: string | null = null;
        if (matchedItems.length > 0) {
          badgeLabel =
            matchedItems.length === 1
              ? '1 Service Match'
              : `${matchedItems.length} Service Matches`;
        } else if (matchedCatIds.size > 0) {
          badgeLabel =
            matchedCatIds.size === 1 ? 'Category Match' : `${matchedCatIds.size} Category Matches`;
        }
        map.set(p.id, {
          pageMatches,
          matchedCatIds,
          matchedSubIds,
          matchedItemCount: matchedItems.length,
          badgeLabel,
        });
      }
    });

    return map;
  }, [pages, categories, subcategories, items, normalizedQuery]);

  const filteredPages = useMemo(() => {
    return pages.filter((p) => {
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (!normalizedQuery) return true;
      return matchMetaByPageId.has(p.id);
    });
  }, [pages, statusFilter, normalizedQuery, matchMetaByPageId]);

  const togglePageExpand = (pageId: string) => {
    setExpandedPages((prev) => ({ ...prev, [pageId]: !(prev[pageId] ?? pageId === selectedPageId) }));
  };

  const toggleCatExpand = (catId: string) => {
    setExpandedCats((prev) => ({ ...prev, [catId]: !(prev[catId] ?? true) }));
  };

  return (
    <aside className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl flex flex-col overflow-hidden h-full lg:min-h-[620px]">
      {/* Header */}
      <div className="p-3.5 border-b border-light-outline-variant bg-[#FFF8F0]">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#A5374F] block">
              Master Catalogue Tree
            </span>
            <h2 className="font-headline text-title-sm text-[#411902]">
              Pages &amp; Hierarchy ({pages.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onCreatePage}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#411902] text-white text-xs font-semibold hover:bg-[#5B2606] transition cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            New Page
          </button>
        </div>

        {/* Live Totals Strip */}
        <div className="grid grid-cols-3 gap-1.5 mb-2.5">
          <div className="rounded-lg bg-white border border-light-outline-variant/80 px-2 py-1 text-center">
            <span className="block font-mono text-xs font-bold text-[#411902] tabular-nums">
              {pages.length}
            </span>
            <span className="block text-[10px] text-light-on-surface-variant">Pages</span>
          </div>
          <div className="rounded-lg bg-white border border-light-outline-variant/80 px-2 py-1 text-center">
            <span className="block font-mono text-xs font-bold text-[#411902] tabular-nums">
              {categories.length}
            </span>
            <span className="block text-[10px] text-light-on-surface-variant">Categories</span>
          </div>
          <div className="rounded-lg bg-white border border-light-outline-variant/80 px-2 py-1 text-center">
            <span className="block font-mono text-xs font-bold text-[#411902] tabular-nums">
              {items.length}
            </span>
            <span className="block text-[10px] text-light-on-surface-variant">Services</span>
          </div>
        </div>

        {/* Deep 3-Level Search (Pages + Categories + Services) */}
        <div className="relative mb-2">
          <Search className="w-3.5 h-3.5 text-light-on-surface-variant absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search page, category, service..."
            aria-label="Search pages, categories, and services"
            className="w-full pl-8 pr-8 py-1.5 rounded-lg border border-light-outline-variant bg-white text-xs text-light-on-surface focus:outline-none focus:ring-2 focus:ring-[#D8B26E]/60 focus:border-[#D8B26E]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full hover:bg-[#F3E5D5] text-[#6E5B4F] hover:text-[#411902] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Status Filter + Recycle Bin */}
        <div className="flex flex-wrap items-center gap-1 mb-2.5">
          {(['ALL', 'published', 'draft', 'archived'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                if (showRecycleBin && onToggleRecycleBin) onToggleRecycleBin();
                onStatusFilterChange(st);
              }}
              className={`px-2 py-0.5 rounded-md text-[11px] font-semibold capitalize transition cursor-pointer ${
                !showRecycleBin && statusFilter === st
                  ? 'bg-[#411902] text-white'
                  : 'bg-white border border-light-outline-variant text-light-on-surface-variant hover:bg-[#F3E5D5]/50'
              }`}
            >
              {st === 'ALL' ? 'All' : st}
            </button>
          ))}
          {onToggleRecycleBin && (
            <button
              type="button"
              onClick={onToggleRecycleBin}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                showRecycleBin
                  ? 'bg-[#A5374F] text-white border border-[#A5374F]'
                  : 'bg-white border border-rose-200 text-rose-700 hover:bg-rose-50'
              }`}
              title="Open Recycle Bin to restore or permanently delete items"
            >
              <Trash2 className="w-3 h-3" />
              <span>Recycle Bin</span>
              {recycleBinCount > 0 && (
                <span
                  className={`font-mono text-[10px] tabular-nums px-1 rounded ${
                    showRecycleBin
                      ? 'bg-white/25 text-white'
                      : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {recycleBinCount}
                </span>
              )}
            </button>
          )}
        </div>

        {/* Seed & Legacy Sync Controls */}
        <div className="flex flex-col gap-1.5 pt-2 border-t border-light-outline-variant/60">
          {!confirmSeed ? (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={isSeeding}
                onClick={() => setConfirmSeed(true)}
                className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-md border border-[#D7A16B] bg-white text-[#411902] text-[11px] font-semibold hover:bg-[#FFF3E3] transition cursor-pointer disabled:opacity-50"
                title="Restore any missing starter A–U pages, categories, or sample services"
              >
                <Sparkles className="w-3 h-3 text-[#A5374F]" />
                Restore A–U Data
              </button>
              <button
                type="button"
                disabled={isSeeding}
                onClick={() => void onSyncLegacy()}
                className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-md border border-light-outline-variant bg-white text-[#411902] text-[11px] font-semibold hover:bg-[#FFF3E3] transition cursor-pointer disabled:opacity-50"
                title="Import old products, decor & gifts into Master Catalogue without creating duplicates"
              >
                <RefreshCw className="w-3 h-3" />
                Sync Legacy Items
              </button>
            </div>
          ) : (
            <div className="p-2 rounded-lg bg-[#FFF3E3] border border-[#D7A16B] text-[11px]">
              <p className="text-[#411902] font-semibold mb-1.5">
                Populate missing A–U Master Pages &amp; starter services?
              </p>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={isSeeding}
                  onClick={async () => {
                    setConfirmSeed(false);
                    await onSeed21Domains();
                  }}
                  className="px-2.5 py-1 rounded bg-[#411902] text-white font-semibold cursor-pointer"
                >
                  Confirm Seed
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmSeed(false)}
                  className="px-2 py-1 rounded border border-light-outline-variant bg-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Tree Body */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1 max-h-[760px]">
        {filteredPages.length === 0 && (
          <div className="p-6 text-center text-xs text-light-on-surface-variant space-y-2">
            <Database className="w-6 h-6 mx-auto opacity-40" />
            {pages.length > 0 && statusFilter !== 'ALL' ? (
              <>
                <p>
                  No <strong className="capitalize">{statusFilter}</strong> pages right now. You
                  have <strong>{pages.length}</strong> total pages.
                </p>
                <button
                  type="button"
                  onClick={() => onStatusFilterChange('ALL')}
                  className="px-3 py-1.5 rounded-lg bg-[#411902] text-white text-[11px] font-semibold cursor-pointer"
                >
                  Show All {pages.length} Pages
                </button>
              </>
            ) : (
              <p>
                No matching pages found. Click <strong>Restore A–U Data</strong> or{' '}
                <strong>New Page</strong> above.
              </p>
            )}
          </div>
        )}

        {filteredPages.map((pg) => {
          const isSelectedPage = pg.id === selectedPageId;
          const matchMeta = normalizedQuery ? matchMetaByPageId.get(pg.id) : undefined;
          const hasChildMatch = Boolean(
            matchMeta && (matchMeta.matchedCatIds.size > 0 || matchMeta.matchedItemCount > 0)
          );
          const isExpanded = hasChildMatch ? true : (expandedPages[pg.id] ?? isSelectedPage);
          const pageCats = categories
            .filter((c) => c.pageId === pg.id)
            .sort((a, b) => a.sortOrder - b.sortOrder);
          const pageItemsCount = items.filter((i) => i.pageId === pg.id).length;

          return (
            <div
              key={pg.id}
              className={`rounded-lg border transition ${
                isSelectedPage
                  ? 'border-[#411902] bg-[#FFF8F0]/70'
                  : hasChildMatch
                    ? 'border-[#D8B26E]/80 bg-[#FFFDF7]'
                    : 'border-transparent hover:border-light-outline-variant bg-white'
              }`}
            >
              {/* Page Row */}
              <div className="flex items-center gap-1.5 px-2 py-1.5">
                <button
                  type="button"
                  onClick={() => togglePageExpand(pg.id)}
                  className="p-0.5 rounded hover:bg-[#411902]/10 text-[#411902] cursor-pointer shrink-0"
                  aria-label="Toggle categories"
                >
                  {isExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onSelectPage(pg.id);
                    onSelectCategory('ALL');
                    onSelectSubcategory('ALL');
                    setExpandedPages((prev) => ({ ...prev, [pg.id]: true }));
                  }}
                  className="flex-1 flex items-center gap-2 text-left min-w-0 cursor-pointer"
                >
                  <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-[#411902]/10 text-[#411902] font-mono text-[10px] font-bold shrink-0">
                    {pg.pageCode}
                  </span>
                  <PageIconDisplay icon={pg.icon} sizePx={15} className="text-[#411902] shrink-0" />
                  <span className="text-xs font-semibold text-[#1D1B17] truncate">
                    {pg.title}
                  </span>
                </button>

                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    pg.status === 'published'
                      ? 'bg-emerald-600'
                      : pg.status === 'draft'
                        ? 'bg-amber-500'
                        : 'bg-slate-400'
                  }`}
                  title={pg.status}
                />
                <span className="text-[10px] font-mono tabular-nums text-light-on-surface-variant shrink-0">
                  {pageItemsCount}
                </span>
              </div>

              {matchMeta?.badgeLabel && (
                <div className="px-2 pb-1.5 -mt-0.5">
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#FDF3DC] border border-[#D8B26E]/70 text-[#6F4C0E] text-[10px] font-semibold">
                    {matchMeta.badgeLabel}
                  </span>
                </div>
              )}

              {/* Nested Categories */}
              {isExpanded && (
                <div className="pl-6 pr-2 pb-2 space-y-1">
                  <div className="flex items-center justify-between py-0.5">
                    <span className="text-[10px] uppercase tracking-wider text-light-on-surface-variant font-semibold">
                      Categories ({pageCats.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAddingCatPageId(addingCatPageId === pg.id ? null : pg.id);
                        setNewCatName('');
                      }}
                      className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#A5374F] hover:underline cursor-pointer"
                    >
                      <FolderPlus className="w-3 h-3" />
                      Add Category
                    </button>
                  </div>

                  {addingCatPageId === pg.id && (
                    <div className="flex gap-1 py-1">
                      <input
                        type="text"
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        placeholder="Category name..."
                        className="flex-1 px-2 py-1 text-xs rounded border border-light-outline-variant bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newCatName.trim()) return;
                          onCreateCategory(pg.id, newCatName.trim());
                          setAddingCatPageId(null);
                          setNewCatName('');
                        }}
                        className="px-2 py-1 rounded bg-[#411902] text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  )}

                  {pageCats.map((cat) => {
                    const isCatSelected = selectedPageId === pg.id && selectedCategoryId === cat.id;
                    const isCatMatched = Boolean(matchMeta?.matchedCatIds.has(cat.id));
                    const isCatExpanded = isCatMatched
                      ? true
                      : (expandedCats[cat.id] ?? isCatSelected);
                    const catSubs = subcategories
                      .filter((s) => s.categoryId === cat.id)
                      .sort((a, b) => a.sortOrder - b.sortOrder);
                    const catItemsCount = items.filter((i) => i.categoryId === cat.id).length;

                    return (
                      <div key={cat.id} className="pl-1 border-l border-[#D7A16B]/50">
                        <div
                          className={`group flex items-center justify-between gap-1 px-1.5 py-1 rounded-md text-xs transition ${
                            isCatSelected
                              ? 'bg-[#FDF3DC] border border-[#D8B26E] text-[#411902] font-semibold shadow-2xs'
                              : isCatMatched
                                ? 'bg-[#FFF9E9] border border-[#D8B26E]/55 text-[#411902]'
                                : 'border border-transparent hover:bg-white text-[#1D1B17]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => toggleCatExpand(cat.id)}
                            className="p-0.5 cursor-pointer shrink-0"
                          >
                            {isCatExpanded ? (
                              <ChevronDown className="w-3 h-3" />
                            ) : (
                              <ChevronRight className="w-3 h-3" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              onSelectPage(pg.id);
                              onSelectCategory(cat.id);
                              onSelectSubcategory('ALL');
                              setExpandedCats((prev) => ({ ...prev, [cat.id]: true }));
                            }}
                            className="flex-1 text-left truncate font-medium cursor-pointer"
                          >
                            {cat.name}
                          </button>

                          <span className="text-[10px] font-mono tabular-nums opacity-75">
                            {catItemsCount}
                          </span>
                          <button
                            type="button"
                            title="Add Subcategory"
                            onClick={() => {
                              setAddingSubCatId(addingSubCatId === cat.id ? null : cat.id);
                              setNewSubName('');
                            }}
                            className="opacity-70 hover:opacity-100 p-0.5 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            title="Delete Category"
                            onClick={() => onDeleteCategory(cat.id)}
                            className="opacity-60 hover:opacity-100 text-rose-500 p-0.5 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>

                        {addingSubCatId === cat.id && (
                          <div className="flex gap-1 pl-4 py-1">
                            <input
                              type="text"
                              value={newSubName}
                              onChange={(e) => setNewSubName(e.target.value)}
                              placeholder="Subcategory name..."
                              className="flex-1 px-2 py-1 text-xs rounded border border-light-outline-variant bg-white text-[#1D1B17]"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (!newSubName.trim()) return;
                                onCreateSubcategory(pg.id, cat.id, newSubName.trim());
                                setAddingSubCatId(null);
                                setNewSubName('');
                              }}
                              className="px-2 py-1 rounded bg-[#A5374F] text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Add
                            </button>
                          </div>
                        )}

                        {isCatExpanded && (
                          <div className="pl-4 mt-0.5 space-y-0.5">
                            {catSubs.map((sub) => {
                              const isSubSelected =
                                selectedPageId === pg.id && selectedSubcategoryId === sub.id;
                              const subCount = items.filter(
                                (i) => i.subcategoryId === sub.id
                              ).length;

                              return (
                                <div
                                  key={sub.id}
                                  className={`flex items-center justify-between gap-1 px-2 py-1 rounded text-[11px] ${
                                    isSubSelected
                                      ? 'bg-[#D7A16B]/30 text-[#411902] font-semibold'
                                      : 'text-light-on-surface-variant hover:bg-white'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onSelectPage(pg.id);
                                      onSelectCategory(cat.id);
                                      onSelectSubcategory(sub.id);
                                    }}
                                    className="flex items-center gap-1.5 flex-1 text-left truncate cursor-pointer"
                                  >
                                    <Layers className="w-3 h-3 shrink-0 opacity-70" />
                                    <span className="truncate">{sub.name}</span>
                                  </button>
                                  <span className="text-[10px] font-mono tabular-nums">
                                    {subCount}
                                  </span>
                                  <button
                                    type="button"
                                    title="Add Service/Item in Subcategory"
                                    onClick={() => onCreateItemInSubcategory(pg.id, cat.id, sub.id)}
                                    className="text-[#411902] hover:bg-[#411902]/10 rounded p-0.5 cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    title="Delete Subcategory"
                                    onClick={() => onDeleteSubcategory(sub.id)}
                                    className="text-rose-500 hover:bg-rose-50 rounded p-0.5 cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
};
