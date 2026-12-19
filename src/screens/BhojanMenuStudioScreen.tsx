import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  FolderPlus,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Star,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useOms } from '../context/OmsContext';
import {
  BHOJAN_STANDARD_CATEGORIES,
  MASTER_BHOJAN_FOOD_MENU,
  resolveBhojanCategories,
  resolveBhojanFoodMenu,
} from '../data/bhojanMasterCatalog';
import {
  CateringFoodCategoryMeta,
  CateringFoodMenuCategory,
  CateringFoodMenuItem,
} from '../types/oms';

type DietFilter = 'all' | 'veg' | 'non-veg' | 'jain' | 'signature';
type PriceFilter = 'all' | 'included' | 'paid';

const PAGE_SIZE = 36;

function DietaryMark({ isVeg, size = 'md' }: { isVeg: boolean; size?: 'sm' | 'md' }) {
  const box = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';
  const dot = size === 'sm' ? 'w-1.5 h-1.5' : 'w-2 h-2';
  return (
    <span
      title={isVeg ? 'Pure Vegetarian' : 'Non-Vegetarian'}
      aria-label={isVeg ? 'Pure Vegetarian' : 'Non-Vegetarian'}
      className={`${box} shrink-0 inline-flex items-center justify-center rounded-[3px] border bg-white ${
        isVeg ? 'border-[#1E6B43]' : 'border-[#8E2424]'
      }`}
    >
      <span className={`${dot} rounded-full ${isVeg ? 'bg-[#1E6B43]' : 'bg-[#8E2424]'}`} />
    </span>
  );
}

function slugifyCategoryId(raw: string): string {
  const base = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return base || `custom-cat-${Date.now().toString().slice(-4)}`;
}

export function BhojanMenuStudioScreen() {
  const { cateringPricing, updateCateringPricing, showToast, setActiveModule } = useOms();

  const [foodDraft, setFoodDraft] = useState<CateringFoodMenuItem[]>(() =>
    resolveBhojanFoodMenu(cateringPricing.foodMenu)
  );
  const [customCatsDraft, setCustomCatsDraft] = useState<CateringFoodCategoryMeta[]>(() =>
    cateringPricing.customFoodCategories ? [...cateringPricing.customFoodCategories] : []
  );
  const [isDirty, setIsDirty] = useState(false);

  // Keep draft aligned when remote updates arrive and there are no local edits
  useEffect(() => {
    if (!isDirty) {
      setFoodDraft(resolveBhojanFoodMenu(cateringPricing.foodMenu));
      setCustomCatsDraft(
        cateringPricing.customFoodCategories ? [...cateringPricing.customFoodCategories] : []
      );
    }
  }, [cateringPricing.foodMenu, cateringPricing.customFoodCategories, isDirty]);

  const allCategories = useMemo(
    () => resolveBhojanCategories(customCatsDraft),
    [customCatsDraft]
  );

  const categoryMap = useMemo(
    () => new Map(allCategories.map((c) => [c.id, c])),
    [allCategories]
  );

  // Filter & navigation state
  const [activeCat, setActiveCat] = useState<'all' | CateringFoodMenuCategory>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [dietFilter, setDietFilter] = useState<DietFilter>('all');
  const [priceFilter, setPriceFilter] = useState<PriceFilter>('all');
  const [page, setPage] = useState(1);

  // Inline confirmation state (replaces window.confirm)
  const [confirmDeleteDishId, setConfirmDeleteDishId] = useState<string | null>(null);
  const [confirmDeleteCatId, setConfirmDeleteCatId] = useState<string | null>(null);

  // Dish Editor Modal State
  const [dishModalOpen, setDishModalOpen] = useState(false);
  const [editingDishId, setEditingDishId] = useState<string | null>(null);
  const [dishFormName, setDishFormName] = useState('');
  const [dishFormCategory, setDishFormCategory] =
    useState<CateringFoodMenuCategory>('welcome-drinks');
  const [dishFormDesc, setDishFormDesc] = useState('');
  const [dishFormExtra, setDishFormExtra] = useState('0');
  const [dishFormIsVeg, setDishFormIsVeg] = useState(true);
  const [dishFormJain, setDishFormJain] = useState(true);
  const [dishFormSignature, setDishFormSignature] = useState(false);
  const [dishFormActive, setDishFormActive] = useState(true);
  const [dishFormError, setDishFormError] = useState<string | null>(null);

  // New Category Modal State
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catFormLabel, setCatFormLabel] = useState('');
  const [catFormShort, setCatFormShort] = useState('');
  const [catFormDesc, setCatFormDesc] = useState('');
  const [catFormDefaultVeg, setCatFormDefaultVeg] = useState(true);
  const [catFormError, setCatFormError] = useState<string | null>(null);

  // Reset pagination whenever filters change
  useEffect(() => {
    setPage(1);
  }, [activeCat, searchTerm, dietFilter, priceFilter]);

  // Metrics
  const stats = useMemo(() => {
    const total = foodDraft.length;
    const live = foodDraft.filter((d) => d.active).length;
    const veg = foodDraft.filter((d) => d.isVeg !== false).length;
    const nonVeg = total - veg;
    const included = foodDraft.filter((d) => (d.extraPerGuest || 0) === 0).length;
    const paid = total - included;
    const jain = foodDraft.filter((d) => d.isJainFriendly).length;
    const customCatCount = allCategories.filter((c) => c.isCustom).length;
    return { total, live, veg, nonVeg, included, paid, jain, customCatCount };
  }, [foodDraft, allCategories]);

  // Counts per category
  const catCounts = useMemo(() => {
    const map = new Map<string, { total: number; live: number }>();
    for (const d of foodDraft) {
      const prev = map.get(d.category) || { total: 0, live: 0 };
      prev.total += 1;
      if (d.active) prev.live += 1;
      map.set(d.category, prev);
    }
    return map;
  }, [foodDraft]);

  // Filtered dishes
  const filteredDishes = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return foodDraft.filter((d) => {
      if (activeCat !== 'all' && d.category !== activeCat) return false;
      const isVegDish = d.isVeg !== false;
      if (dietFilter === 'veg' && !isVegDish) return false;
      if (dietFilter === 'non-veg' && isVegDish) return false;
      if (dietFilter === 'jain' && !d.isJainFriendly) return false;
      if (dietFilter === 'signature' && !d.isSignature) return false;
      if (priceFilter === 'included' && (d.extraPerGuest || 0) > 0) return false;
      if (priceFilter === 'paid' && (d.extraPerGuest || 0) === 0) return false;
      if (q) {
        const catMeta = categoryMap.get(d.category);
        return (
          d.name.toLowerCase().includes(q) ||
          (d.desc || '').toLowerCase().includes(q) ||
          (catMeta?.label || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [foodDraft, activeCat, dietFilter, priceFilter, searchTerm, categoryMap]);

  const totalPages = Math.max(1, Math.ceil(filteredDishes.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredDishes.slice(start, start + PAGE_SIZE);
  }, [filteredDishes, safePage]);

  const activeCategoryMeta = activeCat === 'all' ? null : categoryMap.get(activeCat) || null;

  // Actions
  const markDirty = () => setIsDirty(true);

  const handleSaveAndSync = () => {
    updateCateringPricing({
      ...cateringPricing,
      foodMenu: foodDraft,
      customFoodCategories: customCatsDraft,
    });
    setIsDirty(false);
    showToast(
      `Saved ${foodDraft.length} Bhojan dishes across ${allCategories.length} categories — synced live with Booking & PDFs.`
    );
  };

  const handleRevert = () => {
    setFoodDraft(resolveBhojanFoodMenu(cateringPricing.foodMenu));
    setCustomCatsDraft(
      cateringPricing.customFoodCategories ? [...cateringPricing.customFoodCategories] : []
    );
    setIsDirty(false);
    showToast('Reverted unsaved Bhojan menu changes.');
  };

  const handleMergeMasterCatalog = () => {
    const existingNames = new Set(foodDraft.map((d) => d.name.trim().toLowerCase()));
    const additions = MASTER_BHOJAN_FOOD_MENU.filter(
      (m) => !existingNames.has(m.name.trim().toLowerCase())
    );
    if (additions.length === 0) {
      showToast(`All ${MASTER_BHOJAN_FOOD_MENU.length} master wedding dishes are already present.`);
      return;
    }
    setFoodDraft((prev) => [...prev, ...additions]);
    markDirty();
    showToast(`Added ${additions.length} missing master dishes. Click Save & Sync Live.`);
  };

  const openAddDishModal = (presetCategory?: CateringFoodMenuCategory) => {
    const targetCat =
      presetCategory || (activeCat !== 'all' ? activeCat : BHOJAN_STANDARD_CATEGORIES[0].id);
    const meta = categoryMap.get(targetCat);
    setEditingDishId(null);
    setDishFormName('');
    setDishFormCategory(targetCat);
    setDishFormDesc('');
    setDishFormExtra('0');
    setDishFormIsVeg(meta ? meta.defaultVeg : true);
    setDishFormJain(meta ? meta.defaultVeg : true);
    setDishFormSignature(false);
    setDishFormActive(true);
    setDishFormError(null);
    setDishModalOpen(true);
  };

  const openEditDishModal = (dish: CateringFoodMenuItem) => {
    setEditingDishId(dish.id);
    setDishFormName(dish.name);
    setDishFormCategory(dish.category);
    setDishFormDesc(dish.desc || '');
    setDishFormExtra(String(dish.extraPerGuest || 0));
    setDishFormIsVeg(dish.isVeg !== false);
    setDishFormJain(Boolean(dish.isJainFriendly));
    setDishFormSignature(Boolean(dish.isSignature));
    setDishFormActive(dish.active !== false);
    setDishFormError(null);
    setDishModalOpen(true);
  };

  const handleSaveDishModal = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = dishFormName.trim();
    if (!cleanName) {
      setDishFormError('Please enter a dish name.');
      return;
    }
    const extraNum = Math.max(0, Math.min(2000, Math.round(Number(dishFormExtra) || 0)));
    if (editingDishId) {
      setFoodDraft((prev) =>
        prev.map((d) =>
          d.id === editingDishId
            ? {
                ...d,
                category: dishFormCategory,
                name: cleanName,
                desc: dishFormDesc.trim() || undefined,
                extraPerGuest: extraNum,
                isVeg: dishFormIsVeg,
                isJainFriendly: dishFormIsVeg ? dishFormJain : false,
                isSignature: dishFormSignature,
                active: dishFormActive,
              }
            : d
        )
      );
      showToast(`Updated "${cleanName}". Click Save & Sync Live to publish.`);
    } else {
      const created: CateringFoodMenuItem = {
        id: `bhj-custom-${Date.now()}`,
        category: dishFormCategory,
        name: cleanName,
        desc: dishFormDesc.trim() || undefined,
        extraPerGuest: extraNum,
        isVeg: dishFormIsVeg,
        isJainFriendly: dishFormIsVeg ? dishFormJain : false,
        isSignature: dishFormSignature,
        active: dishFormActive,
      };
      setFoodDraft((prev) => [created, ...prev]);
      showToast(`Added "${cleanName}" to ${categoryMap.get(dishFormCategory)?.shortLabel || 'menu'}.`);
    }
    markDirty();
    setDishModalOpen(false);
  };

  const handleDuplicateDish = (dish: CateringFoodMenuItem) => {
    const copy: CateringFoodMenuItem = {
      ...dish,
      id: `bhj-copy-${Date.now()}-${Math.floor(Math.random() * 100)}`,
      name: `${dish.name} (Special)`,
    };
    setFoodDraft((prev) => {
      const idx = prev.findIndex((x) => x.id === dish.id);
      if (idx === -1) return [copy, ...prev];
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
    markDirty();
    showToast(`Duplicated "${dish.name}". Edit as needed and Save.`);
  };

  const handleToggleDishLive = (dishId: string) => {
    setFoodDraft((prev) =>
      prev.map((d) => (d.id === dishId ? { ...d, active: !d.active } : d))
    );
    markDirty();
  };

  const handleDeleteDish = (dishId: string) => {
    const target = foodDraft.find((d) => d.id === dishId);
    setFoodDraft((prev) => prev.filter((d) => d.id !== dishId));
    setConfirmDeleteDishId(null);
    markDirty();
    if (target) showToast(`Removed "${target.name}" from draft.`);
  };

  const handleBulkCategoryStatus = (catId: string, active: boolean) => {
    setFoodDraft((prev) =>
      prev.map((d) => (d.category === catId ? { ...d, active } : d))
    );
    markDirty();
    showToast(
      `${active ? 'Enabled' : 'Paused'} all dishes in ${categoryMap.get(catId)?.shortLabel || 'category'}.`
    );
  };

  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const label = catFormLabel.trim();
    if (!label) {
      setCatFormError('Please enter a category name.');
      return;
    }
    const idBase = slugifyCategoryId(label);
    let finalId = idBase;
    let counter = 2;
    const existingIds = new Set(allCategories.map((c) => c.id));
    while (existingIds.has(finalId)) {
      finalId = `${idBase}-${counter}`;
      counter += 1;
    }
    const nextCat: CateringFoodCategoryMeta = {
      id: finalId,
      order: allCategories.length + 1,
      label,
      shortLabel: catFormShort.trim() || label.slice(0, 22),
      description: catFormDesc.trim() || undefined,
      defaultVeg: catFormDefaultVeg,
      isCustom: true,
    };
    setCustomCatsDraft((prev) => [...prev, nextCat]);
    setActiveCat(nextCat.id);
    markDirty();
    setCatModalOpen(false);
    setCatFormLabel('');
    setCatFormShort('');
    setCatFormDesc('');
    setCatFormDefaultVeg(true);
    setCatFormError(null);
    showToast(`Created category "${nextCat.label}". Click "+ Add Dish" to populate it.`);
  };

  const handleDeleteCustomCategory = (catId: string) => {
    const target = customCatsDraft.find((c) => c.id === catId);
    setCustomCatsDraft((prev) => prev.filter((c) => c.id !== catId));
    setFoodDraft((prev) => prev.filter((d) => d.category !== catId));
    if (activeCat === catId) setActiveCat('all');
    setConfirmDeleteCatId(null);
    markDirty();
    if (target) showToast(`Deleted custom category "${target.label}".`);
  };

  const handleExportCsv = () => {
    const escape = (val: string | number | boolean | undefined) =>
      `"${String(val ?? '').replace(/"/g, '""')}"`;
    const headers = [
      'Order',
      'Category',
      'Dish Name',
      'Description',
      'Dietary',
      'Jain Option',
      'Signature',
      'Extra Per Guest (INR)',
      'Status',
    ];
    const rows = filteredDishes.map((d) => {
      const cat = categoryMap.get(d.category);
      return [
        cat?.order ?? '',
        cat?.label ?? d.category,
        d.name,
        d.desc ?? '',
        d.isVeg !== false ? 'Pure Veg' : 'Non-Veg',
        d.isJainFriendly ? 'Yes' : 'No',
        d.isSignature ? 'Yes' : 'No',
        d.extraPerGuest ?? 0,
        d.active ? 'Live' : 'Paused',
      ]
        .map(escape)
        .join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `OMS_Bhojan_Menu_${allCategories.length}cats_${filteredDishes.length}items.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filteredDishes.length} dishes to CSV.`);
  };

  return (
    <div className="flex flex-col gap-5 pb-10">
      {/* ROYAL HEADER BANNER */}
      <section className="relative overflow-hidden rounded-2xl bg-[#2C1409] text-white px-5 py-6 sm:px-8 sm:py-7 border border-[#C69852]/40">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-1 bg-[#CC9966]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-1 h-0.5 bg-[#993333]"
        />
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-5">
          <div className="min-w-0">
            <p className="font-label text-[11px] uppercase tracking-[0.18em] text-[#E6C78E]">
              Royal Catering Culinary Studio · Live Storefront &amp; PDF Sync
            </p>
            <h2 className="font-headline text-2xl sm:text-3xl font-bold text-white mt-1.5 tracking-tight">
              Complete Bhojan &amp; Banquet Food Menu
            </h2>
            <p className="text-sm text-[#E5D4C5] mt-1.5 max-w-2xl leading-relaxed">
              Manage all {stats.total} signature Indian wedding &amp; event dishes across{' '}
              {allCategories.length} categories. Add custom categories, toggle Veg/Non-Veg &amp;
              Jain tags, or adjust per-guest upgrade fees with instant sync to Booking Step 02 &amp; PDFs.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleMergeMasterCatalog}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#C69852]/45 bg-[#3D1D0E] text-[#F5D8A8] text-xs font-semibold hover:bg-[#4E2612] transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Sync 520+ Master List</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCatFormError(null);
                setCatModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/25 bg-white/10 text-white text-xs font-semibold hover:bg-white/20 transition-colors cursor-pointer whitespace-nowrap"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>New Category</span>
            </button>
            <button
              type="button"
              onClick={() => openAddDishModal()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#C69852] text-[#2C1409] text-xs font-bold hover:bg-[#D4AA68] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Dish</span>
            </button>
          </div>
        </div>
      </section>

      {/* UNSAVED CHANGES BAR */}
      {isDirty && (
        <div className="sticky top-[68px] z-20 rounded-xl bg-[#FFF6EA] border border-[#C69852] px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <p className="text-xs sm:text-sm font-semibold text-[#411902]">
            You have unsaved changes to your Bhojan menu ({stats.total} dishes,{' '}
            {allCategories.length} categories). Save to update Customer Booking &amp; PDFs live.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRevert}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D7C2B9] bg-white text-[#52443D] text-xs font-semibold hover:bg-[#FAF4EC] cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Revert</span>
            </button>
            <button
              type="button"
              onClick={handleSaveAndSync}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#411902] text-[#F5D8A8] text-xs font-bold hover:bg-[#5A2406] cursor-pointer whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save &amp; Sync Live</span>
            </button>
          </div>
        </div>
      )}

      {/* 4-KPI EXECUTIVE STRIP */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#FFFDF9] to-[#F8F0E4] border border-[#DFCCA9] px-4 py-4 shadow-[0_2px_10px_rgba(44,20,9,0.04)]">
          <span aria-hidden="true" className="absolute inset-x-4 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#C69852] to-transparent" />
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8A6D46]">
            Total Dishes
          </p>
          <p className="font-headline text-2xl sm:text-[28px] font-bold text-[#2C1409] mt-1 tabular-nums leading-tight">
            {stats.total}
          </p>
          <p className="text-xs text-[#6E5D55] mt-1 tabular-nums">
            {stats.live} live · {stats.total - stats.live} paused
          </p>
        </div>

        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#FFFDF9] to-[#F8F0E4] border border-[#DFCCA9] px-4 py-4 shadow-[0_2px_10px_rgba(44,20,9,0.04)]">
          <span aria-hidden="true" className="absolute inset-x-4 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#C69852] to-transparent" />
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8A6D46]">
            Categories
          </p>
          <p className="font-headline text-2xl sm:text-[28px] font-bold text-[#2C1409] mt-1 tabular-nums leading-tight">
            {allCategories.length}
          </p>
          <p className="text-xs text-[#6E5D55] mt-1 tabular-nums">
            22 standard · {stats.customCatCount} custom
          </p>
        </div>

        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#FFFDF9] to-[#F8F0E4] border border-[#DFCCA9] px-4 py-4 shadow-[0_2px_10px_rgba(44,20,9,0.04)]">
          <span aria-hidden="true" className="absolute inset-x-4 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#C69852] to-transparent" />
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8A6D46]">
            Dietary Mix
          </p>
          <p className="font-headline text-2xl sm:text-[28px] font-bold text-[#1E6B43] mt-1 tabular-nums leading-tight">
            {stats.veg} <span className="text-sm font-semibold text-[#5A4B43]">Veg</span>{' '}
            <span className="text-base font-medium text-[#8E2424]">/ {stats.nonVeg} NV</span>
          </p>
          <p className="text-xs text-[#6E5D55] mt-1 tabular-nums">
            {stats.jain} Jain-friendly options
          </p>
        </div>

        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#2C1409] to-[#3E1D0E] border border-[#C69852]/60 px-4 py-4 shadow-[0_4px_14px_rgba(44,20,9,0.12)]">
          <span aria-hidden="true" className="absolute inset-x-4 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#E6C78E] to-transparent" />
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E6C78E]">
            Rate Structure
          </p>
          <p className="font-headline text-2xl sm:text-[28px] font-bold text-white mt-1 tabular-nums leading-tight">
            {stats.included} <span className="text-sm font-medium text-[#E5D4C5]">Base</span>
          </p>
          <p className="text-xs text-[#E5D4C5]/90 mt-1 tabular-nums">
            {stats.paid} paid upgrade dishes
          </p>
        </div>
      </div>

      {/* MAIN TWO-COLUMN STUDIO WORKSPACE */}
      <div className="grid grid-cols-1 lg:grid-cols-[290px_1fr] gap-5 items-start">
        {/* LEFT CATEGORY RAIL */}
        <aside className="rounded-2xl bg-[#FFFDF9] border border-[#E5D5C8] overflow-hidden lg:sticky lg:top-[84px]">
          <div className="px-4 py-3.5 border-b border-[#EDE0D4] flex items-center justify-between gap-2 bg-[#FAF4EC]">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#942A43]">
                Courses ({allCategories.length})
              </p>
              <p className="text-xs font-semibold text-[#2C1409]">Category Directory</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setCatFormError(null);
                setCatModalOpen(true);
              }}
              className="p-1.5 rounded-lg border border-[#D7C2B9] bg-white text-[#411902] hover:bg-[#411902] hover:text-white transition-colors cursor-pointer"
              title="Create new category"
              aria-label="Create new category"
            >
              <FolderPlus className="w-4 h-4" />
            </button>
          </div>

          <div className="flex lg:flex-col overflow-x-auto lg:overflow-x-visible lg:max-h-[calc(100vh-220px)] lg:overflow-y-auto p-2 gap-1">
            <button
              type="button"
              onClick={() => setActiveCat('all')}
              className={`shrink-0 lg:w-full text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                activeCat === 'all'
                  ? 'bg-[#2C1409] text-white'
                  : 'text-[#3D2E27] hover:bg-[#F5EDE4]'
              }`}
            >
              <span className="text-xs font-semibold whitespace-nowrap truncate">
                All Categories
              </span>
              <span
                className={`font-mono text-[11px] font-bold tabular-nums shrink-0 ${
                  activeCat === 'all' ? 'text-[#F5D8A8]' : 'text-[#85746C]'
                }`}
              >
                {stats.total}
              </span>
            </button>

            {allCategories.map((cat) => {
              const countInfo = catCounts.get(cat.id) || { total: 0, live: 0 };
              const selected = activeCat === cat.id;
              return (
                <div
                  key={cat.id}
                  className={`shrink-0 lg:w-full group flex items-center gap-1 rounded-xl transition-colors ${
                    selected ? 'bg-[#2C1409] text-white' : 'hover:bg-[#F5EDE4]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveCat(cat.id)}
                    className={`flex-1 min-w-0 text-left px-3 py-2 flex items-center justify-between gap-2 cursor-pointer ${
                      selected ? 'text-white' : 'text-[#3D2E27]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={`font-mono text-[10px] font-bold tabular-nums shrink-0 ${
                          selected ? 'text-[#D4AA68]' : 'text-[#9E8D84]'
                        }`}
                      >
                        {String(cat.order).padStart(2, '0')}
                      </span>
                      <DietaryMark isVeg={cat.defaultVeg} size="sm" />
                      <span className="text-xs font-medium whitespace-nowrap lg:whitespace-normal lg:line-clamp-1">
                        {cat.label}
                      </span>
                    </span>
                    <span
                      className={`font-mono text-[11px] font-bold tabular-nums shrink-0 ${
                        selected ? 'text-[#F5D8A8]' : 'text-[#85746C]'
                      }`}
                    >
                      {countInfo.total}
                    </span>
                  </button>

                  {cat.isCustom && (
                    <div className="pr-1.5 hidden lg:flex items-center shrink-0">
                      {confirmDeleteCatId === cat.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomCategory(cat.id)}
                            className="p-1 rounded bg-red-600 text-white hover:bg-red-700 cursor-pointer"
                            title="Confirm delete category"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCatId(null)}
                            className="p-1 rounded bg-white/80 text-[#3D2E27] cursor-pointer"
                            title="Cancel"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCatId(cat.id)}
                          className={`p-1 rounded opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer ${
                            selected ? 'text-[#F5D8A8] hover:bg-white/10' : 'text-red-700 hover:bg-red-50'
                          }`}
                          title="Delete custom category"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </aside>

        {/* RIGHT DISH WORKSPACE */}
        <div className="flex flex-col gap-4 min-w-0">
          {/* Active Category Context Header */}
          <div className="rounded-2xl bg-[#FFFDF9] border border-[#E5D5C8] p-4 sm:p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-[#85746C]">
                  <UtensilsCrossed className="w-3.5 h-3.5 text-[#C69852]" />
                  <span>
                    {activeCategoryMeta
                      ? `Category ${String(activeCategoryMeta.order).padStart(2, '0')} of ${allCategories.length}${activeCategoryMeta.isCustom ? ' · Custom Category' : ''}`
                      : `Complete Banquet Catalog · All ${allCategories.length} Categories`}
                  </span>
                </div>
                <h3 className="font-headline text-xl font-bold text-[#2C1409] mt-0.5">
                  {activeCategoryMeta ? activeCategoryMeta.label : 'All Bhojan & Event Dishes'}
                </h3>
                {activeCategoryMeta?.description && (
                  <p className="text-xs text-[#6E5D55] mt-0.5 max-w-2xl">
                    {activeCategoryMeta.description}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeCategoryMeta && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleBulkCategoryStatus(activeCategoryMeta.id, true)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#1E6B43]/30 bg-[#ECF7F0] text-[#1E6B43] text-[11px] font-semibold hover:bg-[#DCF0E3] cursor-pointer whitespace-nowrap"
                    >
                      Enable All
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBulkCategoryStatus(activeCategoryMeta.id, false)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#D7C2B9] bg-[#F6EFE8] text-[#6E5D55] text-[11px] font-semibold hover:bg-[#EDE2D8] cursor-pointer whitespace-nowrap"
                    >
                      Pause Category
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D7C2B9] bg-white text-[#411902] text-[11px] font-semibold hover:bg-[#FAF4EC] cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => openAddDishModal(activeCategoryMeta?.id)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#411902] text-[#F5D8A8] text-[11px] font-bold hover:bg-[#5A2406] cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Dish Here</span>
                </button>
              </div>
            </div>

            {/* Search & Segmented Filters */}
            <div className="flex flex-col md:flex-row md:items-center gap-2.5">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-[#85746C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search dish name, ingredient, or category..."
                  className="w-full pl-9 pr-8 py-2 rounded-xl border border-[#D7C2B9] bg-white text-xs sm:text-sm text-[#1D1B17] placeholder:text-[#9E8D84] focus:outline-none focus:ring-2 focus:ring-[#C69852]/40"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#85746C] hover:text-[#2C1409] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1 p-1 bg-[#F3EBE2] rounded-xl overflow-x-auto shrink-0">
                {(
                  [
                    ['all', 'All'],
                    ['veg', 'Veg'],
                    ['non-veg', 'Non-Veg'],
                    ['jain', 'Jain'],
                    ['signature', 'Signature'],
                  ] as [DietFilter, string][]
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setDietFilter(key)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      dietFilter === key
                        ? 'bg-[#2C1409] text-white'
                        : 'text-[#52443D] hover:text-[#2C1409]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <select
                value={priceFilter}
                onChange={(e) => setPriceFilter(e.target.value as PriceFilter)}
                aria-label="Filter by rate"
                className="px-3 py-2 rounded-xl border border-[#D7C2B9] bg-white text-xs font-medium text-[#3D2E27] shrink-0"
              >
                <option value="all">All Rates</option>
                <option value="included">Included (₹0)</option>
                <option value="paid">Paid Upgrade (+₹/g)</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E5D55] pt-1 border-t border-[#F0E5DA]">
              <span className="tabular-nums">
                Showing{' '}
                <strong className="text-[#2C1409]">
                  {filteredDishes.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}–
                  {Math.min(safePage * PAGE_SIZE, filteredDishes.length)}
                </strong>{' '}
                of <strong className="text-[#2C1409]">{filteredDishes.length}</strong> dishes
              </span>
              <button
                type="button"
                onClick={() => setActiveModule('bulk-events')}
                className="text-[#942A43] font-semibold hover:underline cursor-pointer"
              >
                Go to Catering Enquiries &amp; Packages →
              </button>
            </div>
          </div>

          {/* DISHES GRID — ROYAL MENU CARD DESIGN */}
          {pageItems.length > 0 ? (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {pageItems.map((dish) => {
                const cat = categoryMap.get(dish.category);
                const isVegDish = dish.isVeg !== false;
                const isPaid = dish.extraPerGuest > 0;
                const confirmingDelete = confirmDeleteDishId === dish.id;
                return (
                  <article
                    key={dish.id}
                    className={`group relative overflow-hidden rounded-2xl border transition-all duration-200 flex flex-col justify-between ${
                      dish.active
                        ? dish.isSignature
                          ? 'bg-gradient-to-br from-[#FFFDF8] via-[#FAF1E2] to-[#F3E6CF] border-[#CFA562] shadow-[0_6px_20px_rgba(44,20,9,0.08)] hover:shadow-[0_10px_26px_rgba(44,20,9,0.13)] hover:-translate-y-0.5'
                          : 'bg-gradient-to-br from-[#FFFDF9] via-[#FCF8F2] to-[#F6EFE4] border-[#E0CEB3] shadow-[0_3px_14px_rgba(44,20,9,0.04)] hover:border-[#C69852] hover:shadow-[0_8px_22px_rgba(44,20,9,0.09)] hover:-translate-y-0.5'
                        : 'bg-[#F3EEE9] border-[#D9CFC5] opacity-75'
                    }`}
                  >
                    {/* Delicate Top Gold Shimmer Rule */}
                    <span
                      aria-hidden="true"
                      className={`h-[2px] w-full ${
                        dish.active
                          ? dish.isSignature
                            ? 'bg-gradient-to-r from-[#2C1409] via-[#C69852] to-[#942A43]'
                            : 'bg-gradient-to-r from-transparent via-[#C69852]/55 to-transparent'
                          : 'bg-[#CFC3B7]'
                      }`}
                    />

                    {/* Card Body */}
                    <div className="p-4 sm:p-5 flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1 flex flex-col gap-2">
                        {/* Clean Editorial Category Line + Dietary Mark */}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#7B6558]">
                          <DietaryMark isVeg={isVegDish} size="sm" />
                          <span className="font-medium tracking-wide">
                            {cat
                              ? `${String(cat.order).padStart(2, '0')} · ${cat.shortLabel}`
                              : dish.category}
                          </span>
                          {isVegDish && dish.isJainFriendly && (
                            <>
                              <span aria-hidden="true" className="text-[#C69852]">·</span>
                              <span className="text-[#1E6B43] font-semibold">Jain Opt</span>
                            </>
                          )}
                          {!isVegDish && (
                            <>
                              <span aria-hidden="true" className="text-[#C69852]">·</span>
                              <span className="text-[#8E2424] font-semibold">Non-Veg</span>
                            </>
                          )}
                          {dish.isSignature && (
                            <>
                              <span aria-hidden="true" className="text-[#C69852]">·</span>
                              <span className="inline-flex items-center gap-1 text-[#8A5A1A] font-semibold">
                                <Star className="w-3 h-3 text-[#C69852] fill-[#C69852]" aria-hidden="true" />
                                Signature
                              </span>
                            </>
                          )}
                        </div>

                        {/* Serif Dish Name */}
                        <h4 className="font-headline text-[17px] sm:text-lg font-bold text-[#2C1409] leading-snug tracking-tight">
                          {dish.name}
                        </h4>

                        {/* Description */}
                        {dish.desc && (
                          <p className="text-[12.5px] text-[#5B493F] leading-relaxed line-clamp-2">
                            {dish.desc}
                          </p>
                        )}
                      </div>

                      {/* Framed Royal Rate Plaque */}
                      <div
                        className={`shrink-0 min-w-[82px] rounded-xl px-3 py-2 text-center border flex flex-col items-center justify-center ${
                          isPaid
                            ? 'bg-[#2C1409] border-[#C69852]/70 text-[#F5D8A8] shadow-[0_3px_10px_rgba(44,20,9,0.16)]'
                            : 'bg-[#EEF6F1] border-[#BBD9C6] text-[#175B38]'
                        }`}
                      >
                        <p className="font-mono text-[13px] font-bold tabular-nums leading-none whitespace-nowrap">
                          {isPaid ? `+₹${dish.extraPerGuest}` : '₹0'}
                        </p>
                        <p
                          className={`text-[9.5px] font-semibold uppercase tracking-[0.12em] mt-1 whitespace-nowrap ${
                            isPaid ? 'text-[#E5C997]' : 'text-[#247349]'
                          }`}
                        >
                          {isPaid ? 'per guest' : 'Included'}
                        </p>
                      </div>
                    </div>

                    {/* Refined Footer Action Strip */}
                    <div className="px-4 sm:px-5 py-2.5 bg-[#F4EADD]/55 border-t border-[#E6D6C0] flex items-center justify-between gap-3">
                      {/* Bug-Free Flex Toggle Switch */}
                      <button
                        type="button"
                        role="switch"
                        aria-checked={dish.active}
                        onClick={() => handleToggleDishLive(dish.id)}
                        className={`inline-flex items-center gap-2.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C69852] rounded-full pr-1 ${
                          dish.active ? 'text-[#1E6B43]' : 'text-[#6F5E55]'
                        }`}
                      >
                        <span
                          className={`w-9 h-5 rounded-full p-0.5 flex items-center transition-colors duration-200 shrink-0 ${
                            dish.active
                              ? 'bg-[#1E6B43] justify-end shadow-inner'
                              : 'bg-[#C6B9AE] justify-start'
                          }`}
                        >
                          <span className="w-4 h-4 rounded-full bg-white shadow-sm block shrink-0" />
                        </span>
                        <span className="whitespace-nowrap">
                          {dish.active ? 'Live' : 'Paused'}
                        </span>
                      </button>

                      {/* Action Buttons */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditDishModal(dish)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8C4AA] bg-[#FFFDF9] text-[11px] font-semibold text-[#2C1409] hover:bg-[#2C1409] hover:text-[#F5D8A8] hover:border-[#2C1409] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateDish(dish)}
                          className="p-1.5 rounded-lg border border-transparent text-[#6E5D55] hover:border-[#D8C4AA] hover:bg-[#FFFDF9] hover:text-[#2C1409] transition-colors cursor-pointer"
                          title="Duplicate dish"
                          aria-label="Duplicate dish"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {confirmingDelete ? (
                          <div className="flex items-center gap-1 pl-0.5">
                            <button
                              type="button"
                              onClick={() => handleDeleteDish(dish.id)}
                              className="px-2.5 py-1 rounded-lg bg-red-700 text-white text-[10px] font-bold hover:bg-red-800 cursor-pointer whitespace-nowrap"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteDishId(null)}
                              className="px-2 py-1 rounded-lg bg-[#E4D8CC] text-[#3D2E27] text-[10px] font-semibold cursor-pointer whitespace-nowrap"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteDishId(dish.id)}
                            className="p-1.5 rounded-lg border border-transparent text-[#9B2C2C] hover:border-red-200 hover:bg-red-50 transition-colors cursor-pointer"
                            title="Delete dish"
                            aria-label="Delete dish"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl bg-[#FFFDF9] border border-dashed border-[#D7C2B9] p-10 text-center flex flex-col items-center gap-3">
              <UtensilsCrossed className="w-8 h-8 text-[#C69852]" />
              <p className="text-sm font-bold text-[#2C1409]">No dishes match your current filter</p>
              <p className="text-xs text-[#6E5D55] max-w-sm">
                Clear the search filter or add a brand new dish directly into this category.
              </p>
              <div className="flex items-center gap-2 mt-1">
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm('');
                    setDietFilter('all');
                    setPriceFilter('all');
                  }}
                  className="px-3.5 py-2 rounded-lg border border-[#D7C2B9] text-xs font-semibold text-[#411902] hover:bg-[#FAF4EC] cursor-pointer"
                >
                  Reset Filters
                </button>
                <button
                  type="button"
                  onClick={() => openAddDishModal(activeCategoryMeta?.id)}
                  className="px-3.5 py-2 rounded-lg bg-[#2C1409] text-[#F5D8A8] text-xs font-bold hover:bg-[#411902] cursor-pointer"
                >
                  + Add New Dish
                </button>
              </div>
            </div>
          )}

          {/* PAGINATION */}
          {totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#FFFDF9] border border-[#E5D5C8] px-4 py-3">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#D7C2B9] text-xs font-semibold text-[#411902] hover:bg-[#FAF4EC] disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous</span>
              </button>
              <span className="font-mono text-xs font-semibold text-[#52443D] tabular-nums">
                Page {safePage} of {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#D7C2B9] text-xs font-semibold text-[#411902] hover:bg-[#FAF4EC] disabled:opacity-40 cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ADD / EDIT DISH MODAL */}
      {dishModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={() => setDishModalOpen(false)}
          />
          <form
            onSubmit={handleSaveDishModal}
            className="relative z-10 w-full max-w-lg rounded-2xl bg-[#FFFDF9] border border-[#C69852] shadow-2xl overflow-hidden"
          >
            <div className="bg-[#2C1409] text-white px-5 py-4 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#E6C78E]">
                  {editingDishId ? 'Edit Bhojan Dish' : 'New Banquet Dish'}
                </p>
                <h3 className="font-headline text-lg font-bold">
                  {editingDishId ? 'Update Dish Details' : 'Add Dish to Menu Catalog'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDishModalOpen(false)}
                className="p-1.5 rounded-lg text-[#E5D4C5] hover:bg-white/10 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 flex flex-col gap-3.5 max-h-[75vh] overflow-y-auto">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E5D55] mb-1">
                  Course Category *
                </label>
                <select
                  value={dishFormCategory}
                  onChange={(e) => setDishFormCategory(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#D7C2B9] bg-white text-sm text-[#1D1B17]"
                >
                  {allCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {String(c.order).padStart(2, '0')}. {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E5D55] mb-1">
                  Dish Name *
                </label>
                <input
                  type="text"
                  value={dishFormName}
                  onChange={(e) => {
                    setDishFormName(e.target.value);
                    setDishFormError(null);
                  }}
                  placeholder="e.g. Royal Shahi Paneer Lababdar"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#D7C2B9] bg-white text-sm font-semibold text-[#1D1B17]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E5D55] mb-1">
                  Description (Shown in Booking &amp; Menu)
                </label>
                <textarea
                  rows={2}
                  value={dishFormDesc}
                  onChange={(e) => setDishFormDesc(e.target.value)}
                  placeholder="Rich cashew-tomato gravy with roasted whole spices & cream..."
                  className="w-full px-3 py-2 rounded-xl border border-[#D7C2B9] bg-white text-sm text-[#1D1B17]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E5D55] mb-1">
                    Extra ₹ / Guest (0 = Included)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={2000}
                    value={dishFormExtra}
                    onChange={(e) => setDishFormExtra(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#D7C2B9] bg-white text-sm font-mono font-bold tabular-nums text-[#1D1B17]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E5D55] mb-1">
                    Veg / Non-Veg Type
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setDishFormIsVeg(true)}
                      className={`py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                        dishFormIsVeg
                          ? 'bg-[#ECF7F0] border-[#1E6B43] text-[#1E6B43]'
                          : 'bg-white border-[#D7C2B9] text-[#6E5D55]'
                      }`}
                    >
                      <DietaryMark isVeg={true} size="sm" />
                      <span>Pure Veg</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDishFormIsVeg(false);
                        setDishFormJain(false);
                      }}
                      className={`py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                        !dishFormIsVeg
                          ? 'bg-[#FBEAEA] border-[#8E2424] text-[#8E2424]'
                          : 'bg-white border-[#D7C2B9] text-[#6E5D55]'
                      }`}
                    >
                      <DietaryMark isVeg={false} size="sm" />
                      <span>Non-Veg</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                {dishFormIsVeg && (
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1E6B43] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={dishFormJain}
                      onChange={(e) => setDishFormJain(e.target.checked)}
                      className="accent-[#1E6B43] w-4 h-4"
                    />
                    <span>Jain Friendly Option</span>
                  </label>
                )}
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#8A5A1A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={dishFormSignature}
                    onChange={(e) => setDishFormSignature(e.target.checked)}
                    className="accent-[#C69852] w-4 h-4"
                  />
                  <span>Signature Wedding Special</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#411902] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={dishFormActive}
                    onChange={(e) => setDishFormActive(e.target.checked)}
                    className="accent-[#411902] w-4 h-4"
                  />
                  <span>Live on Storefront</span>
                </label>
              </div>

              {dishFormError && (
                <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {dishFormError}
                </p>
              )}
            </div>

            <div className="px-5 py-3.5 bg-[#FAF4EC] border-t border-[#E5D5C8] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDishModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs font-semibold text-[#52443D] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[#2C1409] text-[#F5D8A8] text-xs font-bold hover:bg-[#411902] cursor-pointer"
              >
                {editingDishId ? 'Update Dish' : 'Add Dish'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ADD CUSTOM CATEGORY MODAL */}
      {catModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={() => setCatModalOpen(false)}
          />
          <form
            onSubmit={handleCreateCategory}
            className="relative z-10 w-full max-w-md rounded-2xl bg-[#FFFDF9] border border-[#C69852] shadow-2xl overflow-hidden"
          >
            <div className="bg-[#2C1409] text-white px-5 py-4 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#E6C78E]">
                  Expand Menu Structure
                </p>
                <h3 className="font-headline text-lg font-bold">Add New Food Category</h3>
              </div>
              <button
                type="button"
                onClick={() => setCatModalOpen(false)}
                className="p-1.5 rounded-lg text-[#E5D4C5] hover:bg-white/10 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 flex flex-col gap-3.5">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E5D55] mb-1">
                  Full Category Name *
                </label>
                <input
                  type="text"
                  value={catFormLabel}
                  onChange={(e) => {
                    setCatFormLabel(e.target.value);
                    setCatFormError(null);
                  }}
                  placeholder="e.g. Kids Party Special Counters"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#D7C2B9] bg-white text-sm font-semibold text-[#1D1B17]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E5D55] mb-1">
                  Short Tab Label
                </label>
                <input
                  type="text"
                  value={catFormShort}
                  onChange={(e) => setCatFormShort(e.target.value)}
                  placeholder="e.g. Kids Special"
                  className="w-full px-3 py-2 rounded-xl border border-[#D7C2B9] bg-white text-sm text-[#1D1B17]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E5D55] mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={catFormDesc}
                  onChange={(e) => setCatFormDesc(e.target.value)}
                  placeholder="Short note describing the dishes in this category..."
                  className="w-full px-3 py-2 rounded-xl border border-[#D7C2B9] bg-white text-sm text-[#1D1B17]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E5D55] mb-1">
                  Default Type for New Dishes
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setCatFormDefaultVeg(true)}
                    className={`py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                      catFormDefaultVeg
                        ? 'bg-[#ECF7F0] border-[#1E6B43] text-[#1E6B43]'
                        : 'bg-white border-[#D7C2B9] text-[#6E5D55]'
                    }`}
                  >
                    <DietaryMark isVeg={true} size="sm" />
                    <span>Pure Veg</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCatFormDefaultVeg(false)}
                    className={`py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                      !catFormDefaultVeg
                        ? 'bg-[#FBEAEA] border-[#8E2424] text-[#8E2424]'
                        : 'bg-white border-[#D7C2B9] text-[#6E5D55]'
                    }`}
                  >
                    <DietaryMark isVeg={false} size="sm" />
                    <span>Non-Veg</span>
                  </button>
                </div>
              </div>

              {catFormError && (
                <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {catFormError}
                </p>
              )}
            </div>

            <div className="px-5 py-3.5 bg-[#FAF4EC] border-t border-[#E5D5C8] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCatModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs font-semibold text-[#52443D] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[#2C1409] text-[#F5D8A8] text-xs font-bold hover:bg-[#411902] cursor-pointer"
              >
                Create Category
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
