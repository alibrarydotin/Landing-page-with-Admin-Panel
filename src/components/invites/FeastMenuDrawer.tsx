import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Heart, UtensilsCrossed, X } from 'lucide-react';
import {
  WeddingFeastDietaryTag,
  WeddingFeastMenuCategory,
  WeddingFeastMenuItem,
  WeddingInviteThemePreset,
} from '../../types/weddingInvite';
import { DEFAULT_ROYAL_FEAST_MENU } from '../../data/weddingInviteSeed';
import {
  DEFAULT_APP_ICON_URL,
  DEFAULT_RED_BRAND_LOGO_URL,
} from '../../utils/appBranding';
import { acquireBodyScrollLock } from '../../utils/readerFullscreen';

interface FeastMenuDrawerProps {
  open: boolean;
  onClose: () => void;
  coupleTitle: string;
  inviteSlug?: string;
  categories?: WeddingFeastMenuCategory[];
  theme: WeddingInviteThemePreset;
  brandLogoUrls?: string[];
}

type QuickDietaryFilter = 'all' | 'jain' | 'favorites';

const DIETARY_BADGE_STYLES: Record<
  WeddingFeastDietaryTag,
  { bg: string; text: string; border: string }
> = {
  'Pure Veg': { bg: '#EBF7F1', text: '#0B5D3E', border: '#9BD5BA' },
  Jain: { bg: '#FDF5E1', text: '#87540B', border: '#E8CA82' },
  Eggless: { bg: '#FCEEF4', text: '#8E1A4C', border: '#EBB6CC' },
  Vegan: { bg: '#EDF6EA', text: '#245B2A', border: '#A9CFA0' },
};

function formatShortCategoryTab(title: string): string {
  const lower = title.toLowerCase();
  if (lower.includes('welcome drink')) return 'Welcome Drinks';
  if (lower.includes('chaat') && lower.includes('starter')) return 'Live Chaat & Starters';
  if (lower.includes('royal main')) return 'Royal Main Course';
  if (lower.includes('gelato') && lower.includes('dessert')) return 'Artisanal Gelato & Desserts';
  return title.trim();
}

function getEditorialMicroTag(item: WeddingFeastMenuItem): string | null {
  const haystack = `${item.name} ${item.description || ''}`.toLowerCase();
  if (haystack.includes('gelato') || haystack.includes('one more scoop')) {
    return 'OMS Gelato';
  }
  if (
    haystack.includes('live scoop') ||
    haystack.includes('live chaat') ||
    haystack.includes('served live') ||
    haystack.includes('live station') ||
    haystack.includes('chaat')
  ) {
    return 'Live Counter';
  }
  if (
    haystack.includes('shahi') ||
    haystack.includes('truffle') ||
    haystack.includes('dum pukht') ||
    haystack.includes('24-hr') ||
    haystack.includes('cheesecake') ||
    haystack.includes('signature')
  ) {
    return "Chef's Signature";
  }
  return null;
}

function getFavoritesStorageKey(inviteSlug?: string, coupleTitle?: string): string {
  const raw = (inviteSlug || coupleTitle || 'royal-invite')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-');
  return `oms_feast_must_try_${raw}`;
}

export const FeastMenuDrawer: React.FC<FeastMenuDrawerProps> = ({
  open,
  onClose,
  coupleTitle,
  inviteSlug,
  categories,
  theme,
  brandLogoUrls,
}) => {
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  const logoCandidates = useMemo(
    () =>
      brandLogoUrls && brandLogoUrls.length > 0
        ? brandLogoUrls
        : [DEFAULT_RED_BRAND_LOGO_URL, DEFAULT_APP_ICON_URL],
    [brandLogoUrls]
  );
  const logoKey = logoCandidates.join('|');
  const [logoIdx, setLogoIdx] = useState(0);
  useEffect(() => {
    setLogoIdx(0);
  }, [logoKey]);
  const activeLogoUrl = logoCandidates[logoIdx] || '';

  const menuCategories = useMemo(
    () =>
      categories && categories.some((c) => c.items.length > 0)
        ? categories.filter((c) => c.items.length > 0)
        : DEFAULT_ROYAL_FEAST_MENU,
    [categories]
  );

  const [activeCategoryId, setActiveCategoryId] = useState<string>('all');
  const [quickFilter, setQuickFilter] = useState<QuickDietaryFilter>('all');

  const storageKey = useMemo(
    () => getFavoritesStorageKey(inviteSlug, coupleTitle),
    [inviteSlug, coupleTitle]
  );
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const saved = window.localStorage.getItem(storageKey);
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = window.localStorage.getItem(storageKey);
      const parsed = saved ? JSON.parse(saved) : [];
      setFavoriteIds(
        Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : []
      );
    } catch {
      setFavoriteIds([]);
    }
  }, [storageKey]);

  const toggleFavorite = (itemId: string) => {
    setFavoriteIds((prev) => {
      const next = prev.includes(itemId)
        ? prev.filter((id) => id !== itemId)
        : [...prev, itemId];
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          // Ignore storage quota errors gracefully
        }
      }
      return next;
    });
  };

  // Valid item ID set so counter stays accurate even if admin edits menu
  const validItemIdSet = useMemo(() => {
    const set = new Set<string>();
    for (const cat of menuCategories) {
      for (const item of cat.items) set.add(item.id);
    }
    return set;
  }, [menuCategories]);

  const favoriteCount = useMemo(
    () => favoriteIds.filter((id) => validItemIdSet.has(id)).length,
    [favoriteIds, validItemIdSet]
  );

  // Lock background scroll & support Escape key while drawer is open
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const releaseScrollLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      releaseScrollLock();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const visibleCategories = useMemo(() => {
    return menuCategories
      .filter((cat) => activeCategoryId === 'all' || cat.id === activeCategoryId)
      .map((cat) => ({
        ...cat,
        items: cat.items.filter((item) => {
          if (quickFilter === 'jain') return item.dietary === 'Jain';
          if (quickFilter === 'favorites') return favoriteIds.includes(item.id);
          return true;
        }),
      }))
      .filter((cat) => cat.items.length > 0);
  }, [menuCategories, activeCategoryId, quickFilter, favoriteIds]);

  const handleSelectCategory = (catId: string) => {
    setActiveCategoryId(catId);
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleToggleFooterFavorites = () => {
    if (quickFilter === 'favorites') {
      setQuickFilter('all');
    } else {
      setActiveCategoryId('all');
      setQuickFilter('favorites');
    }
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={onClose}
          className="fixed inset-0 z-[90] bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Royal Wedding Feast & Hospitality Menu"
        >
          <motion.div
            initial={{ y: '100%', opacity: 0.92 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0.9 }}
            transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="fixed inset-x-0 bottom-0 h-[92dvh] w-full rounded-t-[28px] sm:static sm:inset-auto sm:max-w-xl sm:h-[85dvh] sm:rounded-3xl overflow-hidden border border-[#D8B26E]/55 shadow-[0_32px_90px_-20px_rgba(0,0,0,0.75)] flex flex-col bg-[#FAF3E8]"
          >
            {/* =====================================================
                ROYAL VELVET HEADER
                ===================================================== */}
            <header
              className="relative px-5 sm:px-6 pt-3 sm:pt-5 pb-4 text-center shrink-0 border-b border-[#D8B26E]/45"
              style={{
                background:
                  'radial-gradient(circle at 50% 0%, #3E0F1D 0%, #220810 72%, #18050B 100%)',
              }}
            >
              {/* Tactile Mobile Drag-Handle Pill */}
              <div
                aria-hidden="true"
                className="mx-auto mb-3 w-12 h-1.5 rounded-full bg-white/30 sm:hidden"
              />

              {/* Subtle gold corner filigree hairlines */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-3 left-3 w-5 h-5 border-t border-l border-[#D8B26E]/45 rounded-tl-md hidden sm:block"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-3 right-14 w-5 h-5 border-t border-r border-[#D8B26E]/30 rounded-tr-md hidden sm:block"
              />

              <button
                type="button"
                onClick={onClose}
                aria-label="Close Feast Menu"
                className="absolute top-3.5 right-3.5 sm:top-4 sm:right-4 w-9 h-9 rounded-full bg-white/10 border border-[#D8B26E]/40 text-[#FFF8EC] flex items-center justify-center hover:bg-white/20 active:scale-95 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex flex-col items-center gap-1.5">
                {/* Circular Red One More Scoop Brand Logo */}
                <div
                  className="w-12 h-12 sm:w-13 sm:h-13 rounded-full bg-[#B50B12] border-2 shadow-[0_6px_22px_rgba(181,11,18,0.55)] flex items-center justify-center overflow-hidden"
                  style={{ borderColor: '#D8B26E' }}
                >
                  {activeLogoUrl ? (
                    <img
                      src={activeLogoUrl}
                      alt="One More Scoop"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover rounded-full"
                      onError={() => setLogoIdx((prev) => prev + 1)}
                    />
                  ) : (
                    <span
                      className="text-xs font-bold tracking-wider text-[#FFF6DC]"
                      style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
                    >
                      OMS
                    </span>
                  )}
                </div>

                <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[#E6C88C] pt-0.5">
                  Royal Hospitality &amp; Catering
                </p>

                <h2
                  className="text-[22px] sm:text-[26px] font-semibold text-[#FFF9F0] leading-tight tracking-wide"
                  style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
                >
                  Royal Wedding Feast Menu
                </h2>

                <div className="flex items-center justify-center gap-2.5 pt-0.5">
                  <span className="h-px w-8 bg-[#D8B26E]/45" aria-hidden="true" />
                  <p
                    className="text-xs italic text-[#F3DFB4]"
                    style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
                  >
                    Curated for {coupleTitle}
                  </p>
                  <span className="h-px w-8 bg-[#D8B26E]/45" aria-hidden="true" />
                </div>
              </div>
            </header>

            {/* =====================================================
                SCROLLABLE BODY WITH STICKY CATEGORY & FILTER BAR
                ===================================================== */}
            <div
              ref={scrollBodyRef}
              className="flex-1 overflow-y-auto overscroll-contain"
              style={{
                background:
                  'radial-gradient(ellipse at 50% 0%, #FFFBF4 0%, #FAF3E8 58%, #F4E9D7 100%)',
              }}
            >
              {/* Sticky Category Tabs + Dietary Filter Chips */}
              <div className="sticky top-0 z-10 bg-[#FAF3E8]/95 backdrop-blur-md border-b border-[#D8B26E]/30 px-4 sm:px-6 pt-3 pb-2.5 space-y-2.5">
                {/* Category Pills (Horizontal Scrollable) */}
                <div
                  className="flex items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
                  role="tablist"
                  aria-label="Menu courses"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeCategoryId === 'all'}
                    onClick={() => handleSelectCategory('all')}
                    className={`shrink-0 whitespace-nowrap px-3.5 py-1.5 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                      activeCategoryId === 'all'
                        ? 'bg-[#220810] text-[#F5DFB0] border-[#220810] shadow-xs'
                        : 'bg-[#FFFBF4] text-[#4E3B31] border-[#D8B26E]/45 hover:border-[#B6893D]'
                    }`}
                  >
                    All Courses
                  </button>
                  {menuCategories.map((cat) => {
                    const active = activeCategoryId === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => handleSelectCategory(cat.id)}
                        className={`shrink-0 whitespace-nowrap px-3.5 py-1.5 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                          active
                            ? 'bg-[#220810] text-[#F5DFB0] border-[#220810] shadow-xs'
                            : 'bg-[#FFFBF4] text-[#4E3B31] border-[#D8B26E]/45 hover:border-[#B6893D]'
                        }`}
                      >
                        {formatShortCategoryTab(cat.title)}
                      </button>
                    );
                  })}
                </div>

                {/* Quick Filter Chips */}
                <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
                  <button
                    type="button"
                    onClick={() => setQuickFilter('all')}
                    className={`shrink-0 whitespace-nowrap px-3 py-1 rounded-full text-[10px] font-semibold border transition cursor-pointer ${
                      quickFilter === 'all'
                        ? 'bg-[#EFE0C3] text-[#220810] border-[#C99B4F]'
                        : 'bg-transparent text-[#6E5648] border-[#D8B26E]/35 hover:bg-[#F4E9D7]'
                    }`}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickFilter(quickFilter === 'jain' ? 'all' : 'jain')}
                    className={`shrink-0 whitespace-nowrap px-3 py-1 rounded-full text-[10px] font-semibold border transition cursor-pointer ${
                      quickFilter === 'jain'
                        ? 'bg-[#FDF5E1] text-[#87540B] border-[#CFA04A] shadow-2xs'
                        : 'bg-transparent text-[#6E5648] border-[#D8B26E]/35 hover:bg-[#FDF5E1]/70'
                    }`}
                  >
                    Jain Friendly
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setQuickFilter(quickFilter === 'favorites' ? 'all' : 'favorites')
                    }
                    className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-semibold border transition cursor-pointer ${
                      quickFilter === 'favorites'
                        ? 'bg-[#FBEAEC] text-[#8F152A] border-[#C96B7B] shadow-2xs'
                        : 'bg-transparent text-[#6E5648] border-[#D8B26E]/35 hover:bg-[#FBEAEC]/60'
                    }`}
                  >
                    <Heart
                      className={`w-3 h-3 shrink-0 ${
                        favoriteCount > 0 || quickFilter === 'favorites'
                          ? 'fill-[#B50B12] text-[#B50B12]'
                          : 'text-[#8F152A]'
                      }`}
                    />
                    <span>My Must-Try ({favoriteCount})</span>
                  </button>
                </div>
              </div>

              {/* Fine-Dining Editorial Menu Canvas */}
              <div className="px-5 sm:px-8 py-6 sm:py-7 space-y-8">
                {visibleCategories.length === 0 ? (
                  <div className="py-12 px-4 text-center space-y-3 border border-dashed border-[#D8B26E]/55 rounded-2xl bg-[#FFFBF4]/60">
                    <div className="mx-auto w-10 h-10 rounded-full border border-[#D8B26E]/60 flex items-center justify-center text-[#8F152A]">
                      <Heart className="w-4 h-4" />
                    </div>
                    <p
                      className="text-lg font-semibold text-[#220810]"
                      style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
                    >
                      {quickFilter === 'favorites'
                        ? 'Your Must-Try List Is Empty'
                        : 'No Dishes Match This Filter'}
                    </p>
                    <p className="text-xs text-[#5C493E] max-w-xs mx-auto leading-relaxed">
                      {quickFilter === 'favorites'
                        ? 'Tap the heart beside any delicacy you are excited to savour during the celebration.'
                        : 'Try selecting another course or clearing the active dietary filter.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCategoryId('all');
                        setQuickFilter('all');
                      }}
                      className="mt-1 inline-flex items-center px-4 py-1.5 rounded-full bg-[#220810] text-[#F5DFB0] text-[11px] font-semibold cursor-pointer hover:opacity-95"
                    >
                      Show All Courses
                    </button>
                  </div>
                ) : (
                  visibleCategories.map((cat) => (
                    <section key={cat.id} className="space-y-3.5">
                      {/* Ornate Editorial Course Header */}
                      <div className="text-center space-y-1.5 pt-1">
                        <div className="flex items-center justify-center gap-3">
                          <span
                            aria-hidden="true"
                            className="h-px flex-1 max-w-[68px]"
                            style={{
                              background:
                                'linear-gradient(to right, transparent, rgba(216,178,110,0.85))',
                            }}
                          />
                          <span
                            aria-hidden="true"
                            className="text-[11px] text-[#B8893A] leading-none"
                          >
                            ✦
                          </span>
                          <span
                            aria-hidden="true"
                            className="h-px flex-1 max-w-[68px]"
                            style={{
                              background:
                                'linear-gradient(to left, transparent, rgba(216,178,110,0.85))',
                            }}
                          />
                        </div>

                        <h3
                          className="text-xl sm:text-[23px] font-semibold tracking-wide text-[#220810] leading-snug"
                          style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
                        >
                          {cat.title}
                        </h3>

                        {cat.subtitle && (
                          <p
                            className="text-xs italic text-[#6E5648] max-w-sm mx-auto leading-relaxed"
                            style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
                          >
                            {cat.subtitle}
                          </p>
                        )}

                        <div
                          aria-hidden="true"
                          className="mx-auto flex items-center justify-center gap-1.5 pt-0.5"
                        >
                          <span className="h-px w-10 bg-[#D8B26E]/45" />
                          <span className="w-1.5 h-1.5 rotate-45 border border-[#C69644]" />
                          <span className="h-px w-10 bg-[#D8B26E]/45" />
                        </div>
                      </div>

                      {/* Editorial Dish Rows (Hairline Gold Dividers, Zero Generic Boxes) */}
                      <ul className="divide-y divide-dotted divide-[#D8B26E]/40 border-b border-dotted border-[#D8B26E]/35">
                        {cat.items.map((item) => {
                          const tag: WeddingFeastDietaryTag = item.dietary || 'Pure Veg';
                          const badge =
                            DIETARY_BADGE_STYLES[tag] || DIETARY_BADGE_STYLES['Pure Veg'];
                          const microTag = getEditorialMicroTag(item);
                          const isSaved = favoriteIds.includes(item.id);

                          return (
                            <li
                              key={item.id}
                              className="py-3.5 sm:py-4 flex items-start justify-between gap-3"
                            >
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                  <p
                                    className="text-[15px] sm:text-base font-semibold text-[#220810] leading-snug"
                                    style={{
                                      fontFamily: '"Playfair Display", Georgia, serif',
                                    }}
                                  >
                                    {item.name}
                                  </p>
                                  {microTag && (
                                    <span className="shrink-0 whitespace-nowrap inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-[0.11em] border border-[#D8B26E]/65 bg-[#F2E3C4]/75 text-[#6A4815]">
                                      {microTag}
                                    </span>
                                  )}
                                </div>
                                {item.description && (
                                  <p className="text-xs text-[#5C493E] leading-relaxed">
                                    {item.description}
                                  </p>
                                )}
                              </div>

                              {/* Right-aligned Dietary Pill + Interactive Heart Toggle */}
                              <div className="shrink-0 flex items-center gap-2 pt-0.5">
                                <span
                                  className="shrink-0 whitespace-nowrap px-2.5 py-0.5 text-[10px] font-semibold rounded-full border"
                                  style={{
                                    backgroundColor: badge.bg,
                                    color: badge.text,
                                    borderColor: badge.border,
                                  }}
                                >
                                  {tag}
                                </span>
                                <motion.button
                                  type="button"
                                  whileTap={{ scale: 0.78 }}
                                  onClick={() => toggleFavorite(item.id)}
                                  aria-label={
                                    isSaved
                                      ? `Remove ${item.name} from Must-Try list`
                                      : `Save ${item.name} to Must-Try list`
                                  }
                                  aria-pressed={isSaved}
                                  className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center border transition cursor-pointer ${
                                    isSaved
                                      ? 'bg-[#FCEBEF] border-[#D77E8D]'
                                      : 'bg-transparent border-[#D8B26E]/35 hover:border-[#C96B7B] hover:bg-[#FCEBEF]/50'
                                  }`}
                                >
                                  <Heart
                                    className={`w-3.5 h-3.5 transition-colors ${
                                      isSaved
                                        ? 'fill-[#B50B12] text-[#B50B12]'
                                        : 'text-[#8C7466]'
                                    }`}
                                  />
                                </motion.button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  ))
                )}

                {/* Subtle closing tasting note ornament */}
                <div className="pt-2 pb-4 text-center space-y-1">
                  <p
                    className="text-[11px] italic text-[#7B6254]"
                    style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
                  >
                    Prepared fresh with pure vegetarian &amp; artisanal hospitality
                  </p>
                  <p
                    className="text-[10px] tracking-[0.26em] uppercase"
                    style={{ color: theme.accent || '#B8893A' }}
                    aria-hidden="true"
                  >
                    ✦ &nbsp; ✦ &nbsp; ✦
                  </p>
                </div>
              </div>
            </div>

            {/* =====================================================
                STICKY ROYAL FOOTER
                ===================================================== */}
            <footer className="shrink-0 bg-[#220810] text-[#FAF3E8] border-t border-[#D8B26E]/45 px-4 sm:px-6 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] flex items-center justify-between gap-2.5">
              <div className="min-w-0 flex items-center gap-2">
                <UtensilsCrossed className="w-3.5 h-3.5 shrink-0 text-[#D8B26E]" />
                <p
                  className="text-[11px] leading-tight text-[#F6E9D2] truncate"
                  style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
                >
                  Curated with Love by One More Scoop Catering
                </p>
              </div>
              <button
                type="button"
                onClick={handleToggleFooterFavorites}
                className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-semibold border transition cursor-pointer ${
                  quickFilter === 'favorites'
                    ? 'bg-[#B50B12] text-[#FFF8EC] border-[#DFB973]'
                    : 'bg-white/10 text-[#F5DFB0] border-[#D8B26E]/50 hover:bg-white/18'
                }`}
              >
                <Heart
                  className={`w-3 h-3 shrink-0 ${
                    favoriteCount > 0 || quickFilter === 'favorites'
                      ? 'fill-[#FF6B7B] text-[#FF6B7B]'
                      : 'text-[#F5DFB0]'
                  }`}
                />
                <span>
                  {favoriteCount} {favoriteCount === 1 ? 'Favorite' : 'Favorites'} Saved
                </span>
              </button>
            </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
