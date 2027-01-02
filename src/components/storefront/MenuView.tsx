import { useEffect, useMemo, useState } from 'react';
import { Cake, Check, PartyPopper, Search, X } from 'lucide-react';
import { EventDecorItem, LandingThemeSettings, MenuItem } from '../../types/oms';
import { parseYouTubeVideo } from '../../utils/youtube';
import {
  getButtonInlineStyle,
  getCardEffectClasses,
  getCardInlineStyle,
} from '../../utils/themeEffects';
import { isCakeStudioEligible } from '../../utils/signatureCakePresets';
import { ProductCard } from './ProductCard';

interface MenuViewProps {
  theme?: LandingThemeSettings;
  menuItems: MenuItem[];
  menuCategories: string[];
  dietaryTags: string[];
  decorItems: EventDecorItem[];
  selectedCategory: string;
  onSelectCategory: (cat: string) => void;
  favorites: string[];
  cartQtyByItemId?: Record<string, number>;
  onToggleFavorite: (id: string) => void;
  onQuickAdd: (item: MenuItem) => void;
  onCustomize: (item: MenuItem) => void;
  onCustomizeIn3D?: (item: MenuItem) => void;
  onQuickAddDecor: (item: EventDecorItem) => void;
  onOpenCakeStudio?: () => void;
  onOpenDecorGifts?: (tab?: 'decor' | 'gifts') => void;
}

export function MenuView({
  theme,
  menuItems,
  menuCategories,
  dietaryTags,
  decorItems,
  selectedCategory,
  onSelectCategory,
  favorites,
  cartQtyByItemId = {},
  onToggleFavorite,
  onQuickAdd,
  onCustomize,
  onCustomizeIn3D,
  onQuickAddDecor,
  onOpenCakeStudio,
  onOpenDecorGifts,
}: MenuViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDietary, setSelectedDietary] = useState<string>('All');
  const [showDecorSection, setShowDecorSection] = useState(false);
  const [activePromoId, setActivePromoId] = useState<string | null>(null);
  const [promoDismissed, setPromoDismissed] = useState(false);

  const primary = theme?.primaryColor || '#411902';
  const secondary = theme?.secondaryColor || '#A5374F';
  const cardCls = theme ? getCardEffectClasses(theme) : 'rounded-2xl bg-white border border-[#D7C2B9]/75 transition-all hover:-translate-y-0.5 hover:shadow-md';
  const cardStyle = theme ? getCardInlineStyle(theme) : undefined;

  const primaryDietaryPills = useMemo(() => {
    const preferred = ['Pure Veg', 'Eggless', 'Nut-Free', 'Vegan'];
    const extras = dietaryTags.filter((t) => !preferred.includes(t));
    return ['All', ...preferred.filter((t) => dietaryTags.includes(t) || t === 'Vegan'), ...extras];
  }, [dietaryTags]);

  const availableMenu = useMemo(
    () => menuItems.filter((item) => item.available),
    [menuItems]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return availableMenu.filter((item) => {
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (selectedDietary !== 'All' && !item.dietary.includes(selectedDietary)) return false;
      if (q) {
        const matchesText =
          item.name.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q);
        if (!matchesText) return false;
      }
      return true;
    });
  }, [availableMenu, selectedCategory, selectedDietary, searchQuery]);

  const firstMenuPromoId = useMemo(
    () =>
      filteredItems.find((item) => Boolean(parseYouTubeVideo(item.promoYoutubeUrl)))?.id ?? null,
    [filteredItems]
  );

  useEffect(() => {
    if (promoDismissed || activePromoId || !firstMenuPromoId) return;
    const t = window.setTimeout(() => {
      setActivePromoId(firstMenuPromoId);
    }, 5000);
    return () => window.clearTimeout(t);
  }, [promoDismissed, activePromoId, firstMenuPromoId]);

  const availableDecor = useMemo(
    () => decorItems.filter((d) => d.available),
    [decorItems]
  );

  return (
    <div className="min-h-[75vh] py-10 sm:py-12 relative z-[1]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8">
        {/* Heading + Live Search */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p
              className="text-xs font-semibold uppercase tracking-[0.16em]"
              style={{ color: secondary }}
            >
              Freshly Churned &amp; Prepared Daily
            </p>
            <h1
              className="font-display text-3xl sm:text-4xl font-bold text-[#1D1B17] mt-1"
              style={
                theme?.displayFont
                  ? { fontFamily: `"${theme.displayFont}", Georgia, serif` }
                  : undefined
              }
            >
              Artisanal Café &amp; Dessert Menu
            </h1>
            <p className="text-sm text-[#52443D] mt-1">
              Showing <span className="font-mono font-semibold tabular-nums">{filteredItems.length}</span> of{' '}
              <span className="font-mono font-semibold tabular-nums">{availableMenu.length}</span> handcrafted items
            </p>
          </div>

          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-[#85746C] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search gelato, pasta, waffles..."
              aria-label="Search menu items"
              className="w-full pl-11 pr-10 py-2.5 rounded-full bg-white border border-[#D7C2B9] text-sm text-[#1D1B17] placeholder:text-[#85746C] focus:outline-none focus:border-[#411902]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#85746C] hover:text-[#1D1B17] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Category Tabs + Dietary Filter Pills */}
        <div className="rounded-2xl bg-white/95 border border-[#D7C2B9]/70 p-4 sm:p-5 flex flex-col gap-4 shadow-xs">
          <div className="flex flex-wrap items-center gap-2">
            {['All', ...menuCategories].map((cat) => {
              const active = selectedCategory === cat && !showDecorSection;
              const count =
                cat === 'All'
                  ? availableMenu.length
                  : availableMenu.filter((m) => m.category === cat).length;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setShowDecorSection(false);
                    onSelectCategory(cat);
                  }}
                  className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'text-white'
                      : 'bg-[#F3EDE5] text-[#52443D] hover:text-[#1D1B17]'
                  }`}
                  style={active ? { backgroundColor: primary } : undefined}
                >
                  {cat} <span className="font-mono opacity-80">({count})</span>
                </button>
              );
            })}

            {availableDecor.length > 0 && (
              <button
                type="button"
                onClick={() => setShowDecorSection((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  showDecorSection
                    ? 'text-white'
                    : 'bg-[#FFD9DD]/60 text-[#A5374F] hover:bg-[#FFD9DD]'
                }`}
                style={showDecorSection ? { backgroundColor: secondary } : undefined}
              >
                <PartyPopper className="w-3.5 h-3.5" />
                <span>Party Decor Kits ({availableDecor.length})</span>
              </button>
            )}
          </div>

          {!showDecorSection && (
            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#D7C2B9]/45">
              <span className="text-xs font-semibold text-[#85746C] mr-1">Dietary:</span>
              {primaryDietaryPills.map((tag) => {
                const active = selectedDietary === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSelectedDietary(tag)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'text-white'
                        : 'bg-[#F3EDE5] text-[#52443D] hover:text-[#1D1B17]'
                    }`}
                    style={active ? { backgroundColor: secondary } : undefined}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Custom Birthday Cake Design Upload & Brand Studio Strip */}
        {onOpenCakeStudio && (
          <div className="rounded-2xl bg-gradient-to-r from-[#411902] to-[#6B2737] text-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <Cake className="w-5 h-5 text-[#FEB693]" />
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#FEB693]">
                  Pre-Book Bespoke Celebration Cakes
                </p>
                <p className="font-display text-base sm:text-lg font-bold">
                  Want to Upload Your Own Cake Design &amp; Choose Chocolate Brands?
                </p>
                <p className="text-xs text-white/80">
                  Upload any photo, write the exact piped name, select Callebaut / Valrhona / Lotus Biscoff &amp; lock your #OMS-CAKE code.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenCakeStudio}
                className="px-5 py-2.5 rounded-full bg-[#FEB693] hover:bg-white text-[#411902] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Custom Cake Studio →
              </button>
              {onOpenDecorGifts && (
                <button
                  type="button"
                  onClick={() => onOpenDecorGifts('gifts')}
                  className="px-4 py-2.5 rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Decor &amp; Gifts Hub
                </button>
              )}
            </div>
          </div>
        )}

        {/* Party & Event Decor Kits View (when toggled) */}
        {showDecorSection ? (
          <div className="flex flex-col gap-5">
            {onOpenDecorGifts && (
              <div className="rounded-2xl bg-[#FFF8F0] border border-[#D7C2B9]/80 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs sm:text-sm text-[#411902] font-medium">
                  Want full party backdrop zooms, multi-pack variants, or Birthday Age-Group &amp; Student Gifts?
                </p>
                <button
                  type="button"
                  onClick={() => onOpenDecorGifts('decor')}
                  className="px-4 py-2 rounded-full text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                  style={{ backgroundColor: primary }}
                >
                  Open Full Decor Gallery &amp; Gift Finder →
                </button>
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {availableDecor.map((kit) => (
              <article
                key={kit.id}
                className={`overflow-hidden flex flex-col justify-between ${cardCls}`}
                style={cardStyle}
              >
                <div>
                  <div className="aspect-[4/3] w-full bg-[#F9F3EB] overflow-hidden">
                    {kit.image ? (
                      <img
                        src={kit.image}
                        alt={kit.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#FFEFF2] to-[#F9F3EB]">
                        <PartyPopper className="w-10 h-10 mb-2" style={{ color: secondary }} />
                        <span className="font-display text-sm font-bold" style={{ color: primary }}>
                          {kit.occasion} Setup
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="p-5 flex flex-col gap-1.5">
                    <p className="text-xs font-semibold" style={{ color: secondary }}>
                      {kit.occasion} · {kit.unit}
                    </p>
                    <h3
                      className="font-display text-lg font-bold text-[#1D1B17]"
                      style={
                        theme?.displayFont
                          ? { fontFamily: `"${theme.displayFont}", Georgia, serif` }
                          : undefined
                      }
                    >
                      {kit.name}
                    </h3>
                    <p className="text-sm text-[#52443D] line-clamp-2">{kit.description}</p>
                  </div>
                </div>
                <div className="mx-5 pt-3 pb-4 border-t border-[#D7C2B9]/55 flex items-center justify-between gap-3">
                  <span className="font-mono text-base font-bold text-[#1D1B17] tabular-nums">
                    ₹{kit.price}
                  </span>
                  {(() => {
                    const qtyInCart = cartQtyByItemId[kit.id] ?? 0;
                    const primaryBtnStyle = theme ? getButtonInlineStyle(theme, 'primary') : undefined;
                    return (
                      <button
                        type="button"
                        onClick={() => onQuickAddDecor(kit)}
                        className={`inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                          qtyInCart > 0
                            ? 'border border-[#1E6B43] bg-[#1E6B43] hover:bg-[#165234] text-white'
                            : primaryBtnStyle
                              ? 'hover:opacity-95'
                              : 'rounded-full bg-[#411902] text-white hover:opacity-95'
                        }`}
                        style={
                          qtyInCart > 0
                            ? {
                                backgroundColor: '#1E6B43',
                                color: '#FFFFFF',
                                borderColor: '#1E6B43',
                                borderRadius: primaryBtnStyle?.borderRadius || '9999px',
                              }
                            : primaryBtnStyle
                        }
                      >
                        {qtyInCart > 0 ? (
                          <>
                            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                            <span>{qtyInCart > 1 ? `Added (${qtyInCart})` : 'Added'}</span>
                          </>
                        ) : (
                          'Add to Cart'
                        )}
                      </button>
                    );
                  })()}
                </div>
              </article>
            ))}
            </div>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="rounded-3xl bg-white border border-dashed border-[#D7C2B9] p-12 text-center flex flex-col items-center gap-3">
            <p className="font-display text-xl font-bold text-[#1D1B17]">
              No matching menu items found
            </p>
            <p className="text-sm text-[#52443D] max-w-md">
              Try clearing your search or switching category and dietary filters.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedDietary('All');
                onSelectCategory('All');
              }}
              className="px-5 py-2.5 rounded-full text-white text-xs font-semibold cursor-pointer"
              style={{ backgroundColor: primary }}
            >
              Reset All Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredItems.map((item) => (
              <ProductCard
                key={item.id}
                item={item}
                theme={theme}
                isFavorite={favorites.includes(item.id)}
                cartQty={cartQtyByItemId[item.id] ?? 0}
                isPromoPlaying={activePromoId === item.id}
                onToggleFavorite={onToggleFavorite}
                onQuickAdd={onQuickAdd}
                onCustomize={onCustomize}
                onCustomizeIn3D={
                  onCustomizeIn3D && isCakeStudioEligible(item) ? onCustomizeIn3D : undefined
                }
                onWatchPromo={(target) => {
                  setPromoDismissed(false);
                  setActivePromoId(target.id);
                }}
                onClosePromo={() => {
                  setActivePromoId(null);
                  setPromoDismissed(true);
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
