import React, { useMemo, useState } from 'react';
import { Plus, Trash2, UtensilsCrossed } from 'lucide-react';
import {
  CateringFoodMenuCategory,
  CateringFoodMenuItem,
  CateringPricingConfig,
} from '../../types/oms';
import {
  CATERING_FOOD_MENU_CATEGORY_META,
  DEFAULT_CATERING_FOOD_MENU,
} from '../../utils/cateringPricing';

interface AdminFoodMenuStudioProps {
  pricingDraft: CateringPricingConfig;
  setPricingDraft: React.Dispatch<React.SetStateAction<CateringPricingConfig>>;
  onNotify?: (msg: string) => void;
}

export function AdminFoodMenuStudio({
  pricingDraft,
  setPricingDraft,
  onNotify,
}: AdminFoodMenuStudioProps) {
  const [filterCat, setFilterCat] = useState<'all' | CateringFoodMenuCategory>('all');
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<CateringFoodMenuCategory>('main-course');
  const [newExtra, setNewExtra] = useState('0');
  const [newDesc, setNewDesc] = useState('');
  const [newJain, setNewJain] = useState(true);

  const foodMenu = useMemo(
    () =>
      Array.isArray(pricingDraft.foodMenu) && pricingDraft.foodMenu.length > 0
        ? pricingDraft.foodMenu
        : DEFAULT_CATERING_FOOD_MENU,
    [pricingDraft.foodMenu]
  );

  const visibleItems = useMemo(
    () => (filterCat === 'all' ? foodMenu : foodMenu.filter((f) => f.category === filterCat)),
    [foodMenu, filterCat]
  );

  const updateList = (updater: (list: CateringFoodMenuItem[]) => CateringFoodMenuItem[]) => {
    setPricingDraft((prev) => {
      const current =
        Array.isArray(prev.foodMenu) && prev.foodMenu.length > 0
          ? prev.foodMenu
          : DEFAULT_CATERING_FOOD_MENU;
      return {
        ...prev,
        foodMenu: updater(current),
      };
    });
  };

  const handleAddDish = () => {
    if (!newName.trim()) {
      onNotify?.('Please enter a dish name before adding.');
      return;
    }
    const created: CateringFoodMenuItem = {
      id: `fm-${Date.now()}`,
      category: newCategory,
      name: newName.trim(),
      desc: newDesc.trim() || undefined,
      extraPerGuest: Math.max(0, Math.round(Number(newExtra) || 0)),
      isJainFriendly: newJain,
      isSignature: false,
      active: true,
    };
    updateList((list) => [created, ...list]);
    setNewName('');
    setNewDesc('');
    setNewExtra('0');
    onNotify?.(`Added "${created.name}" to Bhojan food menu draft. Click Save & Sync Live.`);
  };

  return (
    <div className="rounded-xl bg-light-surface-container-lowest p-4 sm:p-6 border border-light-outline-variant/60 flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A5374F]">
            Storefront Step 02 · Complete Bhojan / Banquet Food Menu
          </p>
          <h3 className="font-title text-title-md text-light-on-surface mt-0.5 flex items-center gap-2">
            <UtensilsCrossed className="w-4 h-4 text-[#8B4513]" />
            <span>Indian Food, Starters, Main Course, Breads, Rice &amp; Mithai ({foodMenu.length})</span>
          </h3>
          <p className="font-body text-body-sm text-light-on-surface-variant max-w-2xl">
            Manage all catering food items guests can pick for their party. Set Extra ₹/Guest to{' '}
            <strong>0</strong> for dishes included in the base rate, or add a per-guest upgrade fee for
            premium dishes. Every selected dish auto-appears in the Booking Estimate PDF &amp; Admin Material Prep List PDF.
          </p>
        </div>
      </div>

      {/* Quick Add Dish Bar */}
      <div className="p-3.5 rounded-xl bg-[#FAF4EC] border border-[#E5D5C8] grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
        <div className="sm:col-span-3">
          <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#6E5D55] mb-1">
            Course Category
          </label>
          <select
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value as CateringFoodMenuCategory)}
            className="w-full px-2.5 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs"
          >
            {CATERING_FOOD_MENU_CATEGORY_META.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.shortLabel}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-3">
          <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#6E5D55] mb-1">
            Dish Name *
          </label>
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="e.g. Paneer Lababdar"
            className="w-full px-2.5 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs font-medium"
          />
        </div>
        <div className="sm:col-span-3">
          <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#6E5D55] mb-1">
            Short Description
          </label>
          <input
            type="text"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Creamy rich tomato gravy"
            className="w-full px-2.5 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs"
          />
        </div>
        <div className="sm:col-span-1">
          <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#6E5D55] mb-1">
            +₹/g
          </label>
          <input
            type="number"
            min={0}
            max={2000}
            value={newExtra}
            onChange={(e) => setNewExtra(e.target.value)}
            className="w-full px-2 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs font-mono tabular-nums text-right"
          />
        </div>
        <div className="sm:col-span-2 flex items-center gap-2">
          <label className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E6B43] cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={newJain}
              onChange={(e) => setNewJain(e.target.checked)}
              className="accent-[#1E6B43]"
            />
            <span>Jain</span>
          </label>
          <button
            type="button"
            onClick={handleAddDish}
            className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-[#411902] text-white text-xs font-semibold hover:bg-[#5B2505] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
        </div>
      </div>

      {/* Category Filter Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setFilterCat('all')}
          className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
            filterCat === 'all'
              ? 'bg-[#411902] text-white'
              : 'bg-[#F5EFE9] text-[#5A4B43] hover:bg-[#EAE0D7]'
          }`}
        >
          All ({foodMenu.length})
        </button>
        {CATERING_FOOD_MENU_CATEGORY_META.map((cat) => {
          const count = foodMenu.filter((f) => f.category === cat.id).length;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setFilterCat(cat.id)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                filterCat === cat.id
                  ? 'bg-[#411902] text-white'
                  : 'bg-[#F5EFE9] text-[#5A4B43] hover:bg-[#EAE0D7]'
              }`}
            >
              {cat.shortLabel} ({count})
            </button>
          );
        })}
      </div>

      {/* Dish Rows */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[420px] overflow-y-auto pr-1">
        {visibleItems.map((item) => (
          <div
            key={item.id}
            className={`p-3 rounded-xl border flex flex-col gap-2 ${
              item.active ? 'bg-[#FFFDF9] border-[#E3D4C8]' : 'bg-[#F4F0EC] border-[#E0D6CE] opacity-65'
            }`}
          >
            <div className="flex items-center gap-2">
              <select
                value={item.category}
                onChange={(e) =>
                  updateList((list) =>
                    list.map((x) =>
                      x.id === item.id
                        ? { ...x, category: e.target.value as CateringFoodMenuCategory }
                        : x
                    )
                  )
                }
                className="px-2 py-1 rounded border border-[#D7C2B9] bg-white text-[10px] font-semibold text-[#5A4B43] shrink-0"
              >
                {CATERING_FOOD_MENU_CATEGORY_META.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.shortLabel}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={item.name}
                onChange={(e) =>
                  updateList((list) =>
                    list.map((x) => (x.id === item.id ? { ...x, name: e.target.value } : x))
                  )
                }
                className="flex-1 min-w-0 px-2 py-1 rounded border border-[#D7C2B9] bg-white text-xs font-semibold"
              />
              <div className="flex items-center gap-0.5 shrink-0">
                <span className="text-[10px] font-mono text-[#6E5D55]">+₹</span>
                <input
                  type="number"
                  min={0}
                  max={2000}
                  value={item.extraPerGuest}
                  onChange={(e) =>
                    updateList((list) =>
                      list.map((x) =>
                        x.id === item.id
                          ? { ...x, extraPerGuest: Math.max(0, Number(e.target.value) || 0) }
                          : x
                      )
                    )
                  }
                  className="w-12 px-1.5 py-1 rounded border border-[#D7C2B9] bg-white text-[11px] font-mono font-bold tabular-nums text-right"
                  title="Extra ₹ per guest (0 = Included)"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <input
                type="text"
                value={item.desc || ''}
                onChange={(e) =>
                  updateList((list) =>
                    list.map((x) => (x.id === item.id ? { ...x, desc: e.target.value } : x))
                  )
                }
                placeholder="Short dish description..."
                className="flex-1 min-w-0 px-2 py-1 rounded border border-[#E6DCD4] bg-white text-[11px]"
              />
              <div className="flex items-center gap-2 shrink-0 text-[10px]">
                <label className="inline-flex items-center gap-1 cursor-pointer text-[#1E6B43]">
                  <input
                    type="checkbox"
                    checked={Boolean(item.isJainFriendly)}
                    onChange={(e) =>
                      updateList((list) =>
                        list.map((x) =>
                          x.id === item.id ? { ...x, isJainFriendly: e.target.checked } : x
                        )
                      )
                    }
                    className="accent-[#1E6B43]"
                  />
                  <span>Jain</span>
                </label>
                <label className="inline-flex items-center gap-1 cursor-pointer text-[#52443D]">
                  <input
                    type="checkbox"
                    checked={item.active}
                    onChange={(e) =>
                      updateList((list) =>
                        list.map((x) => (x.id === item.id ? { ...x, active: e.target.checked } : x))
                      )
                    }
                    className="accent-[#411902]"
                  />
                  <span>Live</span>
                </label>
                <button
                  type="button"
                  onClick={() => updateList((list) => list.filter((x) => x.id !== item.id))}
                  className="p-1 text-red-700 hover:bg-red-50 rounded cursor-pointer"
                  aria-label="Remove dish"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
