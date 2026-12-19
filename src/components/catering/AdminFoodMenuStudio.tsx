import React, { useMemo, useState } from 'react';
import { ArrowRight, Plus, Trash2, UtensilsCrossed } from 'lucide-react';
import { useOms } from '../../context/OmsContext';
import {
  resolveBhojanCategories,
  resolveBhojanFoodMenu,
} from '../../data/bhojanMasterCatalog';
import {
  CateringFoodMenuCategory,
  CateringFoodMenuItem,
  CateringPricingConfig,
} from '../../types/oms';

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
  const { setActiveModule } = useOms();
  const [filterCat, setFilterCat] = useState<'all' | CateringFoodMenuCategory>('all');
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<CateringFoodMenuCategory>('north-veg-curries');
  const [newExtra, setNewExtra] = useState('0');
  const [newDesc, setNewDesc] = useState('');
  const [newJain, setNewJain] = useState(true);

  const allCategories = useMemo(
    () => resolveBhojanCategories(pricingDraft.customFoodCategories),
    [pricingDraft.customFoodCategories]
  );

  const foodMenu = useMemo(
    () => resolveBhojanFoodMenu(pricingDraft.foodMenu),
    [pricingDraft.foodMenu]
  );

  const visibleItems = useMemo(() => {
    const filtered =
      filterCat === 'all' ? foodMenu : foodMenu.filter((f) => f.category === filterCat);
    return filtered.slice(0, 24);
  }, [foodMenu, filterCat]);

  const totalInFilter = useMemo(
    () => (filterCat === 'all' ? foodMenu.length : foodMenu.filter((f) => f.category === filterCat).length),
    [foodMenu, filterCat]
  );

  const updateList = (updater: (list: CateringFoodMenuItem[]) => CateringFoodMenuItem[]) => {
    setPricingDraft((prev) => ({
      ...prev,
      foodMenu: updater(resolveBhojanFoodMenu(prev.foodMenu)),
    }));
  };

  const handleAddDish = () => {
    if (!newName.trim()) {
      onNotify?.('Please enter a dish name before adding.');
      return;
    }
    const targetCat = allCategories.find((c) => c.id === newCategory);
    const created: CateringFoodMenuItem = {
      id: `fm-${Date.now()}`,
      category: newCategory,
      name: newName.trim(),
      desc: newDesc.trim() || undefined,
      extraPerGuest: Math.max(0, Math.round(Number(newExtra) || 0)),
      isVeg: targetCat ? targetCat.defaultVeg : true,
      isJainFriendly: targetCat?.defaultVeg !== false ? newJain : false,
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
            Storefront Step 02 · Complete Bhojan / Banquet Food Menu ({allCategories.length} Categories)
          </p>
          <h3 className="font-title text-title-md text-light-on-surface mt-0.5 flex items-center gap-2">
            <UtensilsCrossed className="w-4 h-4 text-[#8B4513]" />
            <span>Master Indian &amp; Global Banquet Menu ({foodMenu.length} Dishes)</span>
          </h3>
          <p className="font-body text-body-sm text-light-on-surface-variant max-w-2xl">
            Quick preview &amp; rapid add inside Catering Settings. For full category management,
            Veg/Non-Veg filters, bulk enable/pause, CSV export &amp; custom category creation, open
            the dedicated <strong>Bhojan Food Menu Studio</strong>.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveModule('bhojan-menu')}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2C1409] text-[#F5D8A8] text-xs font-bold hover:bg-[#411902] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>Open Full Bhojan Menu Studio ({foodMenu.length}+ Dishes)</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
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
            {allCategories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {String(cat.order).padStart(2, '0')}. {cat.shortLabel}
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
        {allCategories.map((cat) => {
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
              {String(cat.order).padStart(2, '0')} · {cat.shortLabel} ({count})
            </button>
          );
        })}
      </div>

      {/* Preview Dish Rows */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[380px] overflow-y-auto pr-1">
        {visibleItems.map((item) => (
          <div
            key={item.id}
            className={`p-3 rounded-xl border flex flex-col gap-2 ${
              item.active ? 'bg-[#FFFDF9] border-[#E3D4C8]' : 'bg-[#F4F0EC] border-[#E0D6CE] opacity-65'
            }`}
          >
            <div className="flex items-center gap-2">
              <span
                className={`w-3.5 h-3.5 shrink-0 inline-flex items-center justify-center rounded-[2px] border bg-white ${
                  item.isVeg !== false ? 'border-[#1E6B43]' : 'border-[#8E2424]'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    item.isVeg !== false ? 'bg-[#1E6B43]' : 'bg-[#8E2424]'
                  }`}
                />
              </span>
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

      {totalInFilter > visibleItems.length && (
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E5D5C8] text-xs text-[#6E5D55]">
          <span>
            Showing first {visibleItems.length} of {totalInFilter} dishes in this preview.
          </span>
          <button
            type="button"
            onClick={() => setActiveModule('bhojan-menu')}
            className="text-[#942A43] font-semibold hover:underline cursor-pointer"
          >
            Manage all {foodMenu.length} dishes in Bhojan Menu Studio →
          </button>
        </div>
      )}
    </div>
  );
}
