import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Crown, Plus, Sparkles, Star } from 'lucide-react';
import { LovedCombo, LovedProductRank, MenuItem } from '../../types/oms';
import { MenuThumbnail } from '../MenuThumbnail';

interface MostLovedViewProps {
  mostLoved: LovedProductRank[];
  lovedCombos: LovedCombo[];
  menuItems: MenuItem[];
  cartQtyByItemId?: Record<string, number>;
  onQuickAdd: (item: MenuItem) => void;
  onCustomize: (item: MenuItem) => void;
  onAddCombo: (items: MenuItem[], comboTitle: string) => void;
}

export function MostLovedView({
  mostLoved,
  lovedCombos,
  menuItems,
  cartQtyByItemId = {},
  onQuickAdd,
  onCustomize,
  onAddCombo,
}: MostLovedViewProps) {
  const [spotlightIndex, setSpotlightIndex] = useState(0);

  const spotlightList = mostLoved.slice(0, 5);
  const currentEntry = spotlightList[spotlightIndex] ?? spotlightList[0];
  const currentDish = currentEntry
    ? menuItems.find((m) => m.id === currentEntry.itemId) ?? menuItems[0]
    : undefined;

  const maxMonthlyOrders = Math.max(
    1,
    ...mostLoved.map((m) => m.ordersThisMonth)
  );

  const activeCombos = lovedCombos.filter((c) => c.active);

  return (
    <div className="flex flex-col">
      {/* DARK CHOCOLATE HALL OF FAME SPOTLIGHT (#1C140F) */}
      <section className="bg-[#1C140F] text-white py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#FEB693]">
                <Crown className="w-4 h-4" />
                <span>Hall of Fame · Top 5 Guest Champions</span>
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold mt-1">
                Most Loved Across Renukoot
              </h1>
            </div>

            {/* #1 - #5 Interactive Spotlight Switcher */}
            <div className="flex flex-wrap items-center gap-2">
              {spotlightList.map((entry, idx) => {
                const active = idx === spotlightIndex;
                return (
                  <button
                    key={entry.itemId}
                    type="button"
                    onClick={() => setSpotlightIndex(idx)}
                    className={`px-4 py-2 rounded-full font-mono text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#FEB693] text-[#411902]'
                        : 'bg-white/10 text-white/80 hover:bg-white/20'
                    }`}
                  >
                    #{entry.rank}
                  </button>
                );
              })}
            </div>
          </div>

          {currentEntry && currentDish && (
            <AnimatePresence mode="wait">
              <motion.div
                key={currentEntry.itemId}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.25 }}
                className="rounded-3xl bg-[#271C15] border border-white/12 overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch"
              >
                <div className="lg:col-span-5 min-h-[260px] lg:min-h-[360px] bg-[#140E0A] overflow-hidden">
                  <MenuThumbnail item={currentDish} className="w-full h-full" />
                </div>

                <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-between gap-6">
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <span className="font-mono font-bold text-[#FEB693] uppercase tracking-wider">
                        #{currentEntry.rank} {currentEntry.crownTitle}
                      </span>
                      <span className="text-white/40" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-white/80">{currentEntry.popularityTag}</span>
                    </div>

                    <h2 className="font-display text-2xl sm:text-4xl font-bold text-white leading-tight">
                      {currentDish.name}
                    </h2>

                    <p className="text-sm sm:text-base text-white/85 leading-relaxed">
                      {currentEntry.whyCustomersLoveIt}
                    </p>

                    <div className="rounded-2xl bg-white/8 border border-white/10 px-4 py-3 text-xs text-[#FEB693] flex items-center gap-2">
                      <Sparkles className="w-4 h-4 shrink-0" />
                      <span>
                        <strong className="text-white">Chef Pairing Tip:</strong>{' '}
                        {currentEntry.bestPairNote}
                      </span>
                    </div>
                  </div>

                  {/* Quantitative Stats Strip + CTAs */}
                  <div className="flex flex-col gap-5">
                    <div className="grid grid-cols-3 gap-3 border-t border-white/12 pt-5">
                      <div>
                        <p className="text-[11px] uppercase tracking-wider text-white/60">
                          Monthly Orders
                        </p>
                        <p className="font-mono text-xl sm:text-2xl font-bold text-[#FEB693] tabular-nums mt-0.5">
                          {currentEntry.ordersThisMonth.toLocaleString('en-IN')}+
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] uppercase tracking-wider text-white/60">
                          Reorder Rate
                        </p>
                        <p className="font-mono text-xl sm:text-2xl font-bold text-white tabular-nums mt-0.5">
                          {currentEntry.reorderRate}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] uppercase tracking-wider text-white/60">
                          Guest Rating
                        </p>
                        <p className="font-mono text-xl sm:text-2xl font-bold text-white tabular-nums mt-0.5 inline-flex items-center gap-1">
                          <span>{currentEntry.rating}</span>
                          <Star className="w-4 h-4 fill-[#FEB693] text-[#FEB693]" />
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      {(() => {
                        const qtyInCart = cartQtyByItemId[currentDish.id] ?? 0;
                        return (
                          <button
                            type="button"
                            onClick={() => onQuickAdd(currentDish)}
                            className={`inline-flex items-center gap-1.5 px-6 py-3 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                              qtyInCart > 0
                                ? 'bg-[#1E6B43] hover:bg-[#165234] text-white'
                                : 'bg-[#FEB693] hover:bg-[#feb086] text-[#411902]'
                            }`}
                          >
                            {qtyInCart > 0 ? (
                              <>
                                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                                <span>
                                  {qtyInCart > 1
                                    ? `Added (${qtyInCart}) · ₹${currentDish.price}`
                                    : `Added · ₹${currentDish.price}`}
                                </span>
                              </>
                            ) : (
                              `Add to Cart · ₹${currentDish.price}`
                            )}
                          </button>
                        );
                      })()}
                      <button
                        type="button"
                        onClick={() => onCustomize(currentDish)}
                        className="px-5 py-3 rounded-full border border-white/25 hover:bg-white/10 text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Customise Scoops &amp; Add-ons
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          )}
        </div>
      </section>

      {/* 6-CARD CATEGORY CHAMPIONS LEADERBOARD (#FFF8F0) */}
      <section className="py-14 sm:py-16 relative z-[1]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#A5374F]">
              Category Champions
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1D1B17] mt-1">
              #1–#6 Monthly Order Leaderboard
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {mostLoved.slice(0, 6).map((entry) => {
              const dish = menuItems.find((m) => m.id === entry.itemId) ?? menuItems[0];
              if (!dish) return null;
              const pct = Math.min(
                100,
                Math.round((entry.ordersThisMonth / maxMonthlyOrders) * 100)
              );

              return (
                <article
                  key={entry.itemId}
                  className="rounded-2xl bg-white border border-[#D7C2B9]/75 p-5 flex flex-col justify-between gap-4 hover:-translate-y-0.5 transition-all"
                >
                  <div className="flex flex-col gap-4">
                    <div className="flex items-start gap-3.5">
                      <div className="w-20 h-20 rounded-xl overflow-hidden bg-[#F9F3EB] shrink-0">
                        <MenuThumbnail item={dish} className="w-full h-full" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-[#A5374F]">
                            Rank #{entry.rank}
                          </span>
                          <span className="font-mono text-xs font-semibold text-[#1E6B43] tabular-nums">
                            {entry.reorderRate} repeat
                          </span>
                        </div>
                        <h3 className="font-display text-lg font-bold text-[#1D1B17] leading-snug mt-0.5">
                          {dish.name}
                        </h3>
                        <p className="text-xs text-[#85746C] mt-0.5">
                          {entry.crownTitle}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#52443D]">Monthly Orders</span>
                        <span className="font-mono font-bold text-[#411902] tabular-nums">
                          {entry.ordersThisMonth.toLocaleString('en-IN')} · ★ {entry.rating}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#F3EDE5] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#A5374F]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    <p className="text-xs text-[#52443D] leading-relaxed">
                      {entry.whyCustomersLoveIt}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[#D7C2B9]/55 flex items-center justify-between gap-3">
                    <span className="font-mono text-base font-bold text-[#1D1B17] tabular-nums">
                      ₹{dish.price}
                    </span>
                    {(() => {
                      const qtyInCart = cartQtyByItemId[dish.id] ?? 0;
                      return (
                        <button
                          type="button"
                          onClick={() => onQuickAdd(dish)}
                          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                            qtyInCart > 0
                              ? 'bg-[#1E6B43] hover:bg-[#165234] text-white'
                              : 'bg-[#411902] hover:bg-[#5C2E14] text-white'
                          }`}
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
              );
            })}
          </div>
        </div>
      </section>

      {/* 3 GUEST-FAVOURITE COMBOS (#F9F3EB) */}
      {activeCombos.length > 0 && (
        <section className="bg-[#F9F3EB] py-14 sm:py-16 border-t border-[#D7C2B9]/45">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#A5374F]">
                1-Click Guest Pairings
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1D1B17] mt-1">
                Guest-Favourite Combos
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {activeCombos.map((combo) => {
                const comboDishes = combo.itemIds
                  .map((id) => menuItems.find((m) => m.id === id))
                  .filter((d): d is MenuItem => Boolean(d));
                const comboTotal = comboDishes.reduce((s, d) => s + d.price, 0);

                return (
                  <article
                    key={combo.id}
                    className="rounded-3xl bg-white border border-[#D7C2B9]/75 p-6 flex flex-col justify-between gap-5"
                  >
                    <div className="flex flex-col gap-3">
                      <span className="text-xs font-semibold text-[#A5374F]">
                        {combo.comboTag}
                      </span>
                      <h3 className="font-display text-xl font-bold text-[#1D1B17]">
                        {combo.title}
                      </h3>
                      <p className="text-sm text-[#52443D]">{combo.subtitle}</p>

                      <div className="grid grid-cols-2 gap-2.5 pt-2">
                        {comboDishes.slice(0, 2).map((d) => (
                          <div
                            key={d.id}
                            className="rounded-xl border border-[#D7C2B9]/55 overflow-hidden bg-[#FFF8F0]"
                          >
                            <div className="aspect-[4/3] overflow-hidden">
                              <MenuThumbnail item={d} className="w-full h-full" />
                            </div>
                            <p className="p-2 text-xs font-semibold text-[#1D1B17] truncate">
                              {d.name}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="pt-4 border-t border-[#D7C2B9]/55 flex items-center justify-between gap-3">
                      <div>
                        <span className="text-xs text-[#85746C] block">Combined Total</span>
                        <span className="font-mono text-lg font-bold text-[#411902] tabular-nums">
                          ₹{comboTotal}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onAddCombo(comboDishes, combo.title)}
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#411902] hover:bg-[#5C2E14] text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Both to Cart</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
