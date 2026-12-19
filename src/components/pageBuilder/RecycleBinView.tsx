import React, { useMemo, useState } from 'react';
import {
  Clock,
  FolderTree,
  Gift,
  Image as ImageIcon,
  Layers,
  Lock,
  Package,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { PageIconDisplay } from '../PageIconDisplay';
import {
  formatRemainingCountdown,
  useNowTick,
} from '../../services/recycleBinService';
import {
  RecycleBinEntityType,
  RecycleBinEntryDoc,
} from '../../types/oms';

type BinFilter = 'ALL' | 'pages' | 'items_packages' | 'images' | 'structure';

interface RecycleBinViewProps {
  entries: RecycleBinEntryDoc[];
  restoringId: string | null;
  onRestore: (entry: RecycleBinEntryDoc) => Promise<void>;
  onPermanentDelete: (entry: RecycleBinEntryDoc) => Promise<void>;
  onEmptyBin: () => Promise<void>;
  onClose: () => void;
}

const ENTITY_LABELS: Record<RecycleBinEntityType, string> = {
  page: 'Master Page',
  category: 'Category',
  subcategory: 'Subcategory',
  item: 'Service / Item',
  image: 'Image / Media',
  package: 'Event Package',
  decor: 'Party Decor',
  gift: 'Gift Item',
};

function matchesFilter(entry: RecycleBinEntryDoc, filter: BinFilter): boolean {
  if (filter === 'ALL') return true;
  if (filter === 'pages') return entry.entityType === 'page';
  if (filter === 'items_packages') {
    return (
      entry.entityType === 'item' ||
      entry.entityType === 'package' ||
      entry.entityType === 'decor' ||
      entry.entityType === 'gift'
    );
  }
  if (filter === 'images') return entry.entityType === 'image';
  if (filter === 'structure') {
    return entry.entityType === 'category' || entry.entityType === 'subcategory';
  }
  return true;
}

function formatDeletedAt(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Recently deleted';
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function renderEntityGlyph(entityType: RecycleBinEntityType) {
  switch (entityType) {
    case 'page':
      return <Layers className="w-4 h-4 text-[#411902]" />;
    case 'category':
    case 'subcategory':
      return <FolderTree className="w-4 h-4 text-[#411902]" />;
    case 'image':
      return <ImageIcon className="w-4 h-4 text-[#A5374F]" />;
    case 'package':
      return <Package className="w-4 h-4 text-[#411902]" />;
    case 'decor':
      return <Sparkles className="w-4 h-4 text-[#A5374F]" />;
    case 'gift':
      return <Gift className="w-4 h-4 text-[#A5374F]" />;
    default:
      return <Package className="w-4 h-4 text-[#411902]" />;
  }
}

export const RecycleBinView: React.FC<RecycleBinViewProps> = ({
  entries,
  restoringId,
  onRestore,
  onPermanentDelete,
  onEmptyBin,
  onClose,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<BinFilter>('ALL');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmEmptyAll, setConfirmEmptyAll] = useState(false);

  const hasActiveTimers = useMemo(
    () => entries.some((e) => e.entityType === 'page' && e.wasPublished && e.expiresAtIso),
    [entries]
  );
  const nowMs = useNowTick(hasActiveTimers, 1000);

  const stats = useMemo(() => {
    const retiringLivePages = entries.filter(
      (e) =>
        e.entityType === 'page' &&
        e.wasPublished &&
        e.expiresAtIso &&
        new Date(e.expiresAtIso).getTime() > nowMs
    ).length;
    const itemsAndPackages = entries.filter((e) => matchesFilter(e, 'items_packages')).length;
    const images = entries.filter((e) => e.entityType === 'image').length;
    const pages = entries.filter((e) => e.entityType === 'page').length;
    const structure = entries.filter((e) => matchesFilter(e, 'structure')).length;
    return {
      total: entries.length,
      retiringLivePages,
      itemsAndPackages,
      images,
      pages,
      structure,
    };
  }, [entries, nowMs]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (!matchesFilter(entry, filter)) return false;
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        (entry.subtitle || '').toLowerCase().includes(q) ||
        (entry.categoryLabel || '').toLowerCase().includes(q) ||
        (entry.parentPageTitle || '').toLowerCase().includes(q) ||
        ENTITY_LABELS[entry.entityType].toLowerCase().includes(q)
      );
    });
  }, [entries, filter, search]);

  return (
    <section className="bg-[#FFFDF9] border border-[#D7C2B9] rounded-xl overflow-hidden flex flex-col min-h-[620px]">
      {/* Executive Header */}
      <div className="px-5 py-4 sm:px-6 sm:py-5 bg-gradient-to-br from-[#FFF8F0] via-[#FFFDF9] to-[#FAF2E8] border-b border-[#D7C2B9]/80 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[#A5374F]">
            <Trash2 className="w-3.5 h-3.5" />
            <span>Recovery &amp; Deletion Archive</span>
          </div>
          <h2 className="font-headline text-2xl font-bold text-[#411902] leading-tight">
            Recycle Bin
          </h2>
          <p className="text-xs text-[#6E5B4F] max-w-2xl leading-relaxed">
            Deleted pages, services, packages, categories, and images are held here safely.
            Restore anything in one click, or delete permanently when you are ready.
            Previously live pages remain locked on the storefront with a 48-hour removal timer.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {entries.length > 0 && !confirmEmptyAll && (
            <button
              type="button"
              onClick={() => setConfirmEmptyAll(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-xs font-semibold text-rose-700 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Empty Bin
            </button>
          )}
          {confirmEmptyAll && (
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200">
              <span className="text-[11px] font-semibold text-rose-800 mr-1">
                Delete all {entries.length} forever?
              </span>
              <button
                type="button"
                onClick={async () => {
                  setConfirmEmptyAll(false);
                  await onEmptyBin();
                }}
                className="px-2.5 py-1 rounded-md bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-semibold cursor-pointer"
              >
                Delete All
              </button>
              <button
                type="button"
                onClick={() => setConfirmEmptyAll(false)}
                className="px-2 py-1 rounded-md border border-[#D7C2B9] bg-white text-[11px] font-semibold text-[#411902] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white hover:bg-[#FFF8F0] text-xs font-semibold text-[#411902] transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            Back to Studio
          </button>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 border-b border-[#E7D8CD] divide-x divide-y md:divide-y-0 divide-[#E7D8CD] bg-white">
        <div className="px-5 py-3.5">
          <p className="text-[11px] font-medium text-[#7A685F]">Total in Recycle Bin</p>
          <p className="font-mono text-2xl font-bold text-[#411902] tabular-nums mt-0.5">
            {stats.total}
          </p>
        </div>
        <div className="px-5 py-3.5">
          <p className="text-[11px] font-medium text-[#7A685F]">Live Pages on 48h Timer</p>
          <p className="font-mono text-2xl font-bold text-[#A5374F] tabular-nums mt-0.5">
            {stats.retiringLivePages}
          </p>
        </div>
        <div className="px-5 py-3.5">
          <p className="text-[11px] font-medium text-[#7A685F]">Items &amp; Packages</p>
          <p className="font-mono text-2xl font-bold text-[#411902] tabular-nums mt-0.5">
            {stats.itemsAndPackages}
          </p>
        </div>
        <div className="px-5 py-3.5">
          <p className="text-[11px] font-medium text-[#7A685F]">Deleted Images &amp; Media</p>
          <p className="font-mono text-2xl font-bold text-[#411902] tabular-nums mt-0.5">
            {stats.images}
          </p>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="px-5 py-3.5 border-b border-[#E7D8CD] bg-[#FAF6F0]/60 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'ALL', label: `All (${stats.total})` },
              { id: 'pages', label: `Pages (${stats.pages})` },
              { id: 'items_packages', label: `Items & Packages (${stats.itemsAndPackages})` },
              { id: 'images', label: `Images (${stats.images})` },
              { id: 'structure', label: `Categories & Subs (${stats.structure})` },
            ] as Array<{ id: BinFilter; label: string }>
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-[#411902] text-white'
                    : 'bg-white border border-[#D7C2B9] text-[#5E4A3E] hover:bg-[#FFF8F0] hover:text-[#411902]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-[#8C7A72] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search deleted items..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#D7C2B9] bg-white text-xs text-[#1D1B17] focus:outline-none focus:border-[#411902]"
          />
        </div>
      </div>

      {/* Content List */}
      <div className="flex-1 p-5 overflow-y-auto">
        {filteredEntries.length === 0 ? (
          <div className="py-16 px-4 text-center flex flex-col items-center justify-center gap-3 max-w-md mx-auto">
            <div className="w-14 h-14 rounded-2xl bg-[#FFF8F0] border border-[#D7C2B9] flex items-center justify-center text-[#8C7A72]">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="font-headline text-lg font-bold text-[#411902]">
              {entries.length === 0 ? 'Recycle Bin is empty' : 'No matching deleted items'}
            </h3>
            <p className="text-xs text-[#6E5B4F] leading-relaxed">
              {entries.length === 0
                ? 'When you delete a page, service, package, category, or image, it will appear here safely so you can restore it anytime or remove it permanently.'
                : 'Try adjusting your search or selecting another filter tab.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredEntries.map((entry) => {
              const isBusy = restoringId === entry.id;
              const isConfirming = confirmDeleteId === entry.id;
              const hasSunset =
                entry.entityType === 'page' && entry.wasPublished && Boolean(entry.expiresAtIso);
              const countdown = hasSunset
                ? formatRemainingCountdown(entry.expiresAtIso, nowMs)
                : null;

              const payloadCounts =
                entry.entityType === 'page'
                  ? {
                      cats: Array.isArray(entry.payload?.categories)
                        ? entry.payload.categories.length
                        : 0,
                      items: Array.isArray(entry.payload?.items)
                        ? entry.payload.items.length
                        : 0,
                    }
                  : null;

              return (
                <div
                  key={entry.id}
                  className="bg-white border border-[#E7D8CD] hover:border-[#C9B3A8] rounded-xl p-4 transition flex flex-col gap-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    {/* Left: Thumbnail / Icon + Metadata */}
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      <div className="w-16 h-16 rounded-xl border border-[#E7D8CD] bg-[#FFF8F0] overflow-hidden flex items-center justify-center shrink-0">
                        {entry.thumbnailUrl ? (
                          <img
                            src={entry.thumbnailUrl}
                            alt={entry.title}
                            className="w-full h-full object-cover"
                          />
                        ) : entry.icon ? (
                          <PageIconDisplay icon={entry.icon} sizePx={24} />
                        ) : (
                          renderEntityGlyph(entry.entityType)
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-[#A5374F]">
                          <span>{ENTITY_LABELS[entry.entityType]}</span>
                          {entry.categoryLabel && (
                            <>
                              <span aria-hidden="true" className="text-[#D7C2B9]">
                                ·
                              </span>
                              <span className="text-[#6E5B4F] font-medium">
                                {entry.categoryLabel}
                              </span>
                            </>
                          )}
                          {entry.parentPageTitle && entry.entityType !== 'page' && (
                            <>
                              <span aria-hidden="true" className="text-[#D7C2B9]">
                                ·
                              </span>
                              <span className="text-[#6E5B4F] font-medium truncate">
                                From {entry.parentPageTitle}
                              </span>
                            </>
                          )}
                        </div>

                        <h3 className="font-title text-sm sm:text-base font-bold text-[#411902] truncate">
                          {entry.title}
                        </h3>

                        <p className="text-xs text-[#6E5B4F] leading-relaxed">
                          {entry.subtitle ? `${entry.subtitle} · ` : ''}
                          Deleted {formatDeletedAt(entry.deletedAtIso)}
                          {entry.deletedByName ? ` by ${entry.deletedByName}` : ''}
                          {payloadCounts
                            ? ` · ${payloadCounts.cats} categories, ${payloadCounts.items} services saved`
                            : ''}
                        </p>
                      </div>
                    </div>

                    {/* Right: Actions */}
                    <div className="flex items-center gap-2 shrink-0 sm:self-center">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void onRestore(entry)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#411902] hover:bg-[#5B2606] text-white text-xs font-semibold transition cursor-pointer disabled:opacity-60"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{isBusy ? 'Restoring...' : 'Restore'}</span>
                      </button>

                      {!isConfirming ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(entry.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-semibold transition cursor-pointer disabled:opacity-60"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Forever</span>
                        </button>
                      ) : (
                        <div className="flex items-center gap-1.5 pl-1">
                          <button
                            type="button"
                            onClick={async () => {
                              setConfirmDeleteId(null);
                              await onPermanentDelete(entry);
                            }}
                            className="px-3 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs font-semibold text-[#411902] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Live 48-Hour Storefront Sunset Strip for Previously Published Pages */}
                  {hasSunset && countdown && (
                    <div className="pt-3 border-t border-[#F2E7DF] space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#411902]">
                          <Lock className="w-3.5 h-3.5 text-[#A5374F]" />
                          {countdown.expired
                            ? '48-hour grace period ended — removed from storefront'
                            : 'Locked on storefront for returning visitors (auto-removes after 48h)'}
                        </span>
                        <span className="inline-flex items-center gap-1.5 font-mono font-bold text-[#A5374F] tabular-nums">
                          <Clock className="w-3.5 h-3.5" />
                          {countdown.expired ? 'Expired' : `${countdown.label} left`}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#F2E7DF] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            countdown.expired ? 'bg-[#9E8D84]' : 'bg-[#A5374F]'
                          }`}
                          style={{ width: `${countdown.expired ? 0 : countdown.remainingPct}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
