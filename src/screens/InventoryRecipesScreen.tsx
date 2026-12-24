import React, { useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import { Ingredient, MaterialSellerQuote } from '../types/oms';
import {
  getLowStockOutletsForIngredient,
  isIngredientLowForScope,
  resolveOutletStocks,
} from '../utils/branchInventory';
import { ImageUrlInputBar } from '../components/common/ImageUrlInputBar';
import { processMaterialPhotoFile } from '../utils/mediaTools';
import {
  downloadInventoryA4ReportPdf,
  downloadPurchaseShortlistReceiptPdf,
} from '../utils/pdfReportEngine';

function getDaysUntilExpiry(expiryDate: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(expiryDate);
  if (Number.isNaN(exp.getTime())) return 999;
  exp.setHours(0, 0, 0, 0);
  return Math.round((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getMaterialIcon(category: string, storageTemp?: Ingredient['storageTemp']): string {
  const cat = category.toLowerCase();
  if (cat.includes('chocolate') || cat.includes('cocoa')) return 'cookie';
  if (cat.includes('dairy') || cat.includes('cream')) return 'water_drop';
  if (cat.includes('fruit') || cat.includes('berry')) return 'nutrition';
  if (cat.includes('coffee') || cat.includes('beverage')) return 'local_cafe';
  if (cat.includes('pasta') || cat.includes('kitchen')) return 'ramen_dining';
  if (cat.includes('nut') || cat.includes('praline')) return 'spa';
  if (cat.includes('dry') || cat.includes('mix') || cat.includes('waffle')) return 'bakery_dining';
  if (storageTemp === 'Frozen (-18°C)') return 'ac_unit';
  if (storageTemp === 'Chilled (4°C)') return 'kitchen';
  return 'inventory_2';
}

function getQuotesForIngredient(ing: Ingredient): MaterialSellerQuote[] {
  if (ing.vendorQuotes && ing.vendorQuotes.length > 0) {
    return ing.vendorQuotes;
  }
  return [
    {
      id: `vq-default-${ing.id}`,
      sellerName: ing.supplier || 'Direct Local Vendor',
      pricePerUnit: ing.unitPriceInr ?? 0,
      rating: ing.sellerRating ?? 4.5,
      lastUpdated: getTodayIso(),
      isPreferred: true,
    },
  ];
}

function getPreferredQuote(ing: Ingredient): MaterialSellerQuote {
  const quotes = getQuotesForIngredient(ing);
  return (
    quotes.find((q) => q.isPreferred) ??
    [...quotes].sort((a, b) => b.rating - a.rating || a.pricePerUnit - b.pricePerUnit)[0]
  );
}

function getRatingLabel(rating: number): string {
  if (rating >= 4.7) return 'Top Rated';
  if (rating >= 4.2) return 'Reliable';
  if (rating >= 3.5) return 'Average';
  return 'Caution';
}

function StarRatingDisplay({ rating, size = 'sm' }: { rating: number; size?: 'sm' | 'md' }) {
  const rounded = Math.round(rating * 2) / 2;
  const iconSize = size === 'md' ? 'text-[16px]' : 'text-[14px]';
  return (
    <span className="inline-flex items-center gap-0.5 text-[#D97706]" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => {
        const icon =
          rounded >= star ? 'star' : rounded >= star - 0.5 ? 'star_half' : 'star_outline';
        return (
          <span
            key={star}
            className={`material-symbols-outlined material-symbols-filled ${iconSize} leading-none`}
            aria-hidden="true"
          >
            {icon}
          </span>
        );
      })}
      <span className="ml-1 font-mono text-xs font-semibold text-light-on-surface tabular-nums">
        {rating.toFixed(1)}
      </span>
    </span>
  );
}

export function InventoryRecipesScreen() {
  const { userProfile } = useAuth();
  const {
    ingredients,
    outlets,
    selectedOutletId,
    isOutletLocked,
    settings,
    restockIngredient,
    addIngredient,
    updateIngredient,
    deleteIngredient,
    showToast,
  } = useOms();

  const [filterMode, setFilterMode] = useState<'all' | 'low' | 'expiring' | 'shortlist'>('all');
  const [search, setSearch] = useState('');
  const [editingIng, setEditingIng] = useState<Ingredient | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [exportingShortlistPdf, setExportingShortlistPdf] = useState(false);
  const [exportingA4Pdf, setExportingA4Pdf] = useState(false);
  const [restockBranchId, setRestockBranchId] = useState<string>(
    () => outlets[0]?.id ?? 'outlet-01'
  );

  const isAllOutletsView = selectedOutletId === 'all';
  const effectiveRestockBranchId = isAllOutletsView
    ? outlets.some((o) => o.id === restockBranchId)
      ? restockBranchId
      : (outlets[0]?.id ?? 'outlet-01')
    : selectedOutletId;

  const activeOutlet = useMemo(
    () =>
      selectedOutletId === 'all'
        ? outlets.find((o) => o.id === effectiveRestockBranchId) ?? outlets[0]
        : outlets.find((o) => o.id === selectedOutletId) ?? outlets[0],
    [outlets, selectedOutletId, effectiveRestockBranchId]
  );

  // Quick photo replacement directly from a card
  const quickPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [quickPhotoTargetId, setQuickPhotoTargetId] = useState<string | null>(null);

  // Add / Edit Material Modal fields
  const modalPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [name, setName] = useState('');
  const [brandName, setBrandName] = useState('');
  const [imageUrl, setImageUrl] = useState<string | undefined>(undefined);
  const [category, setCategory] = useState('Dairy & Base');
  const [stockQty, setStockQty] = useState('5');
  const [modalOutletStocks, setModalOutletStocks] = useState<Record<string, string>>({});
  const [unit, setUnit] = useState('kg');
  const [reorderLevel, setReorderLevel] = useState('3');
  const [supplier, setSupplier] = useState('');
  const [sellerPhone, setSellerPhone] = useState('');
  const [unitPriceInr, setUnitPriceInr] = useState('');
  const [sellerRating, setSellerRating] = useState('4.5');
  const [sellerNotes, setSellerNotes] = useState('');
  const [expiryDate, setExpiryDate] = useState('2027-01-31');
  const [batchCode, setBatchCode] = useState('');
  const [storageTemp, setStorageTemp] = useState<Ingredient['storageTemp']>('Dry Pantry');
  const [usedInText, setUsedInText] = useState('');
  const [uploadingModalPhoto, setUploadingModalPhoto] = useState(false);

  // Compare & Manage Sellers Modal state
  const [sellerModalIngId, setSellerModalIngId] = useState<string | null>(null);
  const [sellerSort, setSellerSort] = useState<'recommended' | 'rating' | 'price'>('recommended');
  const [editingQuoteId, setEditingQuoteId] = useState<string | null>(null);
  const [editQuotePrice, setEditQuotePrice] = useState('');
  const [editQuoteRating, setEditQuoteRating] = useState('4.5');
  const [editQuoteNotes, setEditQuoteNotes] = useState('');

  // New Seller Quote form inside Compare Sellers modal
  const [newSellerName, setNewSellerName] = useState('');
  const [newSellerPhone, setNewSellerPhone] = useState('');
  const [newSellerPrice, setNewSellerPrice] = useState('');
  const [newSellerRating, setNewSellerRating] = useState('4.5');
  const [newSellerNotes, setNewSellerNotes] = useState('');
  const [newSellerPreferred, setNewSellerPreferred] = useState(false);

  const enriched = useMemo(
    () =>
      ingredients.map((ing) => {
        const daysLeft = getDaysUntilExpiry(ing.expiryDate);
        const branchStocks = resolveOutletStocks(ing, outlets);
        const isLow = isIngredientLowForScope(ing, selectedOutletId, outlets);
        const lowOutlets = getLowStockOutletsForIngredient(ing, outlets);
        const isExpired = daysLeft < 0;
        const isExpiringSoon = daysLeft >= 0 && daysLeft <= 14;
        const needsShortlist = isLow || isExpired || isExpiringSoon;
        const quotes = getQuotesForIngredient(ing);
        const preferredQuote = getPreferredQuote(ing);
        const activeRate = ing.unitPriceInr ?? preferredQuote.pricePerUnit ?? 0;
        const activeRating = ing.sellerRating ?? preferredQuote.rating ?? 4.5;
        const pricedQuotes = quotes.filter((q) => q.pricePerUnit > 0);
        const lowestPrice =
          pricedQuotes.length > 0 ? Math.min(...pricedQuotes.map((q) => q.pricePerUnit)) : activeRate;
        return {
          ...ing,
          branchStocks,
          lowOutlets,
          daysLeft,
          isLow,
          isExpired,
          isExpiringSoon,
          needsShortlist,
          quotes,
          preferredQuote,
          activeRate,
          activeRating,
          lowestPrice,
        };
      }),
    [ingredients, outlets, selectedOutletId]
  );

  const lowCount = enriched.filter((i) => i.isLow).length;
  const expiringCount = enriched.filter((i) => i.isExpired || i.isExpiringSoon).length;
  const shortlistItems = enriched.filter((i) => i.needsShortlist);
  const totalStockValue = useMemo(
    () => enriched.reduce((sum, item) => sum + item.stockQty * item.activeRate, 0),
    [enriched]
  );
  const totalRatedQuotes = useMemo(
    () => enriched.reduce((sum, item) => sum + item.quotes.length, 0),
    [enriched]
  );

  const displayed = useMemo(() => {
    return enriched.filter((item) => {
      if (filterMode === 'low' && !item.isLow) return false;
      if (filterMode === 'expiring' && !(item.isExpired || item.isExpiringSoon)) return false;
      if (filterMode === 'shortlist' && !item.needsShortlist) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          (item.brandName ?? '').toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.supplier.toLowerCase().includes(q) ||
          item.quotes.some((vq) => vq.sellerName.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [enriched, filterMode, search]);

  const activeSellerModalItem = useMemo(
    () => enriched.find((i) => i.id === sellerModalIngId) ?? null,
    [enriched, sellerModalIngId]
  );

  const sortedModalQuotes = useMemo(() => {
    if (!activeSellerModalItem) return [];
    const list = [...activeSellerModalItem.quotes];
    const minPrice = Math.min(...list.map((q) => q.pricePerUnit || Infinity));
    const maxPrice = Math.max(...list.map((q) => q.pricePerUnit || 0));

    if (sellerSort === 'price') {
      return list.sort((a, b) => a.pricePerUnit - b.pricePerUnit || b.rating - a.rating);
    }
    if (sellerSort === 'rating') {
      return list.sort((a, b) => b.rating - a.rating || a.pricePerUnit - b.pricePerUnit);
    }
    // Recommended: Preferred first, then combined rating (70%) + price value (30%) score
    const score = (q: MaterialSellerQuote) => {
      const ratingNorm = q.rating / 5;
      const priceNorm =
        maxPrice > minPrice && q.pricePerUnit > 0
          ? 1 - (q.pricePerUnit - minPrice) / (maxPrice - minPrice)
          : 1;
      return (q.isPreferred ? 2 : 0) + ratingNorm * 0.7 + priceNorm * 0.3;
    };
    return list.sort((a, b) => score(b) - score(a));
  }, [activeSellerModalItem, sellerSort]);

  const openAdd = () => {
    setEditingIng(null);
    setName('');
    setBrandName('');
    setImageUrl(undefined);
    setCategory('Dairy & Base');
    setStockQty('5');
    const initBranchMap: Record<string, string> = {};
    outlets.forEach((o) => {
      initBranchMap[o.id] = o.id === effectiveRestockBranchId ? '5' : '0';
    });
    setModalOutletStocks(initBranchMap);
    setUnit('kg');
    setReorderLevel('3');
    setSupplier('');
    setSellerPhone('');
    setUnitPriceInr('');
    setSellerRating('4.5');
    setSellerNotes('');
    setExpiryDate('2027-02-15');
    setBatchCode(`OMS-${Math.floor(100 + Math.random() * 899)}`);
    setStorageTemp('Chilled (4°C)');
    setUsedInText('');
    setIsAdding(true);
  };

  const openEdit = (ing: Ingredient) => {
    const pref = getPreferredQuote(ing);
    const resolvedMap = resolveOutletStocks(ing, outlets);
    const nextBranchStrings: Record<string, string> = {};
    outlets.forEach((o) => {
      nextBranchStrings[o.id] = String(resolvedMap[o.id] ?? 0);
    });
    setEditingIng(ing);
    setName(ing.name);
    setBrandName(ing.brandName ?? '');
    setImageUrl(ing.imageUrl);
    setCategory(ing.category);
    setStockQty(String(resolvedMap[effectiveRestockBranchId] ?? ing.stockQty));
    setModalOutletStocks(nextBranchStrings);
    setUnit(ing.unit);
    setReorderLevel(String(ing.reorderLevel));
    setSupplier(ing.supplier || pref.sellerName);
    setSellerPhone(pref.sellerPhone ?? '');
    setUnitPriceInr(
      ing.unitPriceInr !== undefined
        ? String(ing.unitPriceInr)
        : pref.pricePerUnit > 0
          ? String(pref.pricePerUnit)
          : ''
    );
    setSellerRating(String(ing.sellerRating ?? pref.rating ?? 4.5));
    setSellerNotes(pref.notes ?? '');
    setExpiryDate(ing.expiryDate);
    setBatchCode(ing.batchCode ?? '');
    setStorageTemp(ing.storageTemp ?? 'Dry Pantry');
    setUsedInText(ing.usedIn.join(', '));
    setIsAdding(false);
  };

  const handleModalPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingModalPhoto(true);
    try {
      const compressed = await processMaterialPhotoFile(file);
      setImageUrl(compressed);
      showToast('Material photo ready — save to apply');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not process material photo');
    } finally {
      setUploadingModalPhoto(false);
    }
  };

  const handleQuickCardPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !quickPhotoTargetId) return;
    const target = ingredients.find((i) => i.id === quickPhotoTargetId);
    if (!target) return;
    try {
      const compressed = await processMaterialPhotoFile(file);
      updateIngredient({ ...target, imageUrl: compressed });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not upload material photo');
    } finally {
      setQuickPhotoTargetId(null);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedUsedIn = usedInText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const cleanSupplier = supplier.trim() || 'Direct Local Vendor';
    const cleanPrice = Math.max(0, Number(unitPriceInr) || 0);
    const cleanRating = Math.min(5, Math.max(1, Number(sellerRating) || 4.5));
    const today = getTodayIso();

    let nextQuotes: MaterialSellerQuote[] = [];
    if (editingIng) {
      const existingQuotes = getQuotesForIngredient(editingIng);
      const matchIdx = existingQuotes.findIndex(
        (q) => q.isPreferred || q.sellerName.toLowerCase() === cleanSupplier.toLowerCase()
      );
      if (matchIdx >= 0) {
        nextQuotes = existingQuotes.map((q, idx) =>
          idx === matchIdx
            ? {
                ...q,
                sellerName: cleanSupplier,
                sellerPhone: sellerPhone.trim() || q.sellerPhone,
                pricePerUnit: cleanPrice,
                rating: cleanRating,
                notes: sellerNotes.trim() || q.notes,
                lastUpdated: today,
                isPreferred: true,
              }
            : { ...q, isPreferred: false }
        );
      } else {
        nextQuotes = [
          {
            id: `vq-${Date.now()}`,
            sellerName: cleanSupplier,
            sellerPhone: sellerPhone.trim() || undefined,
            pricePerUnit: cleanPrice,
            rating: cleanRating,
            notes: sellerNotes.trim() || undefined,
            lastUpdated: today,
            isPreferred: true,
          },
          ...existingQuotes.map((q) => ({ ...q, isPreferred: false })),
        ];
      }
    } else {
      nextQuotes = [
        {
          id: `vq-${Date.now()}`,
          sellerName: cleanSupplier,
          sellerPhone: sellerPhone.trim() || undefined,
          pricePerUnit: cleanPrice,
          rating: cleanRating,
          notes: sellerNotes.trim() || undefined,
          lastUpdated: today,
          isPreferred: true,
        },
      ];
    }

    const nextOutletStocks: Record<string, number> = {};
    if (isAllOutletsView) {
      outlets.forEach((o) => {
        nextOutletStocks[o.id] = Math.max(0, Number(modalOutletStocks[o.id]) || 0);
      });
    } else {
      const baseMap = editingIng ? resolveOutletStocks(editingIng, outlets) : {};
      outlets.forEach((o) => {
        nextOutletStocks[o.id] =
          o.id === selectedOutletId
            ? Math.max(0, Number(stockQty) || 0)
            : Math.max(0, Number(baseMap[o.id]) || 0);
      });
    }
    const computedTotalStock = Number(
      Object.values(nextOutletStocks)
        .reduce((acc, v) => acc + v, 0)
        .toFixed(1)
    );

    const payload: Omit<Ingredient, 'id'> = {
      name: name.trim(),
      brandName: brandName.trim() || undefined,
      imageUrl,
      category: category.trim() || 'General Pantry',
      stockQty: computedTotalStock,
      outletStocks: nextOutletStocks,
      unit: unit.trim() || 'kg',
      reorderLevel: Math.max(0.5, Number(reorderLevel) || 2),
      supplier: cleanSupplier,
      unitPriceInr: cleanPrice,
      sellerRating: cleanRating,
      vendorQuotes: nextQuotes,
      lastRestocked: editingIng ? editingIng.lastRestocked : 'Today',
      expiryDate,
      batchCode: batchCode.trim() || undefined,
      storageTemp: storageTemp ?? 'Dry Pantry',
      usedIn: parsedUsedIn.length > 0 ? parsedUsedIn : ['House Recipes'],
    };

    if (isAdding) {
      addIngredient(payload);
      setIsAdding(false);
    } else if (editingIng) {
      updateIngredient({ ...payload, id: editingIng.id });
      setEditingIng(null);
    }
  };

  // Seller Comparison Actions
  const commitVendorQuotes = (
    ing: Ingredient,
    nextQuotes: MaterialSellerQuote[],
    toastMsg: string
  ) => {
    const preferred =
      nextQuotes.find((q) => q.isPreferred) ??
      [...nextQuotes].sort((a, b) => b.rating - a.rating || a.pricePerUnit - b.pricePerUnit)[0];

    const normalizedQuotes = nextQuotes.map((q) => ({
      ...q,
      isPreferred: preferred ? q.id === preferred.id : false,
    }));

    updateIngredient({
      ...ing,
      supplier: preferred ? preferred.sellerName : ing.supplier,
      unitPriceInr: preferred ? preferred.pricePerUnit : ing.unitPriceInr,
      sellerRating: preferred ? preferred.rating : ing.sellerRating,
      vendorQuotes: normalizedQuotes,
    });
    showToast(toastMsg);
  };

  const handleSetPreferredSeller = (ing: Ingredient, quoteId: string) => {
    const quotes = getQuotesForIngredient(ing);
    const chosen = quotes.find((q) => q.id === quoteId);
    if (!chosen) return;
    const next = quotes.map((q) => ({ ...q, isPreferred: q.id === quoteId }));
    commitVendorQuotes(
      ing,
      next,
      `Set ${chosen.sellerName} (₹${chosen.pricePerUnit}/${ing.unit} · ${chosen.rating.toFixed(1)}★) as preferred seller`
    );
  };

  const handleSaveInlineQuoteEdit = (ing: Ingredient, quoteId: string) => {
    const quotes = getQuotesForIngredient(ing);
    const cleanPrice = Math.max(0, Number(editQuotePrice) || 0);
    const cleanRating = Math.min(5, Math.max(1, Number(editQuoteRating) || 4.5));
    const next = quotes.map((q) =>
      q.id === quoteId
        ? {
            ...q,
            pricePerUnit: cleanPrice,
            rating: cleanRating,
            notes: editQuoteNotes.trim() || undefined,
            lastUpdated: getTodayIso(),
          }
        : q
    );
    commitVendorQuotes(ing, next, 'Updated seller price & rating');
    setEditingQuoteId(null);
  };

  const handleRemoveSellerQuote = (ing: Ingredient, quoteId: string) => {
    const quotes = getQuotesForIngredient(ing);
    if (quotes.length <= 1) {
      showToast('At least one seller record must remain');
      return;
    }
    const next = quotes.filter((q) => q.id !== quoteId);
    commitVendorQuotes(ing, next, 'Removed seller quote');
  };

  const handleAddSellerQuote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSellerModalItem || !newSellerName.trim() || !newSellerPrice.trim()) return;
    const existing = getQuotesForIngredient(activeSellerModalItem);
    const cleanPrice = Math.max(0, Number(newSellerPrice) || 0);
    const cleanRating = Math.min(5, Math.max(1, Number(newSellerRating) || 4.5));
    const created: MaterialSellerQuote = {
      id: `vq-${Date.now()}`,
      sellerName: newSellerName.trim(),
      sellerPhone: newSellerPhone.trim() || undefined,
      pricePerUnit: cleanPrice,
      rating: cleanRating,
      notes: newSellerNotes.trim() || undefined,
      lastUpdated: getTodayIso(),
      isPreferred: newSellerPreferred,
    };
    const next = newSellerPreferred
      ? [created, ...existing.map((q) => ({ ...q, isPreferred: false }))]
      : [...existing, created];

    commitVendorQuotes(
      activeSellerModalItem,
      next,
      `Added ${created.sellerName} (₹${cleanPrice}/${activeSellerModalItem.unit})`
    );
    setNewSellerName('');
    setNewSellerPhone('');
    setNewSellerPrice('');
    setNewSellerRating('4.5');
    setNewSellerNotes('');
    setNewSellerPreferred(false);
  };

  const handleDownloadShortlistPdf = async () => {
    if (shortlistItems.length === 0) {
      showToast('No urgent items on the shortlist right now');
      return;
    }
    setExportingShortlistPdf(true);
    try {
      const result = await downloadPurchaseShortlistReceiptPdf({
        ingredients: shortlistItems,
        settings,
        outlet: activeOutlet,
        preparedBy: userProfile?.displayName || 'Store Admin',
      });
      showToast(`Saved Shortlist Receipt PDF: ${result.filename}`);
    } catch {
      showToast('Unable to generate shortlist PDF right now');
    } finally {
      setExportingShortlistPdf(false);
    }
  };

  const handleDownloadInventoryA4Pdf = async () => {
    setExportingA4Pdf(true);
    try {
      const result = await downloadInventoryA4ReportPdf({
        ingredients,
        settings,
        outlet: activeOutlet,
        preparedBy: userProfile?.displayName || 'Store Admin',
      });
      showToast(`Saved A4 Stock & Graph PDF: ${result.filename}`);
    } catch {
      showToast('Unable to generate A4 stock report PDF right now');
    } finally {
      setExportingA4Pdf(false);
    }
  };

  const handleCopyShortlist = () => {
    if (shortlistItems.length === 0) {
      showToast('No urgent items on the shortlist right now');
      return;
    }
    const lines = [
      'One More Scoop — Verified Raw Material Purchase Shortlist:',
      ...shortlistItems.map((item) => {
        const reason = item.isExpired
          ? 'EXPIRED'
          : item.isExpiringSoon
            ? `Expires in ${item.daysLeft}d (${item.expiryDate})`
            : `Low stock (${item.stockQty}/${item.reorderLevel} ${item.unit})`;
        const brandPart = item.brandName ? ` [Brand: ${item.brandName}]` : '';
        const ratePart =
          item.activeRate > 0 ? ` · Rate: ₹${item.activeRate}/${item.unit}` : '';
        const ratingPart = ` (${item.activeRating.toFixed(1)}★)`;
        const phonePart = item.preferredQuote.sellerPhone
          ? ` · Ph: ${item.preferredQuote.sellerPhone}`
          : '';
        return `- ${item.name}${brandPart} — ${reason} | Preferred Seller: ${item.supplier}${ratingPart}${ratePart}${phonePart}`;
      }),
    ].join('\n');

    navigator.clipboard?.writeText(lines).catch(() => {});
    showToast(`Copied ${shortlistItems.length} shortlist items with brand, seller & rates`);
  };

  return (
    <div className="flex flex-col gap-gutter-xl">
      {/* Shared Hidden File Input for Quick Material Photo Update */}
      <input
        ref={quickPhotoInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleQuickCardPhotoChange}
        className="hidden"
      />

      {/* Branch-Wise Stock Scope Bar */}
      <section className="rounded-lg bg-light-surface-container-lowest px-gutter-xl py-gutter-md border border-light-outline-variant/60 shadow-sm flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-md bg-light-primary/10 text-light-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              {isOutletLocked ? 'lock' : isAllOutletsView ? 'hub' : 'storefront'}
            </span>
          </div>
          <div className="min-w-0">
            <p className="font-title text-title-sm text-light-on-surface truncate">
              {isAllOutletsView
                ? `All Outlets Combined Inventory (${outlets.length} Branches Tracked Separately)`
                : `${activeOutlet.code}: ${activeOutlet.name} — Branch Stock Ledger`}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              {isAllOutletsView
                ? 'Totals combine every branch; shortages flag immediately if any single branch drops below min reorder.'
                : 'POS & online orders punched at this branch auto-deduct strictly from this branch’s raw stock.'}
            </p>
          </div>
        </div>

        {isAllOutletsView && (
          <div className="flex items-center gap-2 shrink-0">
            <label
              htmlFor="restock-target-branch"
              className="font-label text-label-sm text-light-on-surface-variant whitespace-nowrap"
            >
              Quick Restock Target:
            </label>
            <select
              id="restock-target-branch"
              value={effectiveRestockBranchId}
              onChange={(e) => setRestockBranchId(e.target.value)}
              className="px-3 py-1.5 rounded-[12px] border border-light-outline-variant bg-light-surface-bright font-label text-label-sm text-light-on-surface cursor-pointer"
            >
              {outlets.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.code}: {o.name.split('(')[0].trim()}
                </option>
              ))}
            </select>
          </div>
        )}
      </section>

      {/* Top KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-lg items-stretch">
        <article className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-start justify-between gap-gutter-sm">
            <p className="font-label text-label-md text-light-on-surface-variant">
              Tracked Raw Materials
            </p>
            <div className="w-10 h-10 rounded-md bg-light-surface-container-low text-light-primary border border-light-outline-variant/40 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                inventory_2
              </span>
            </div>
          </div>
          <div>
            <p className="font-display text-headline-lg text-light-on-surface tabular-nums">
              {ingredients.length} Items
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
              Visual pack ID, brand &amp; batch tracking
            </p>
          </div>
        </article>

        <article className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-start justify-between gap-gutter-sm">
            <p className="font-label text-label-md text-light-on-surface-variant">
              Low Stock Shortlist
            </p>
            <div className="w-10 h-10 rounded-md bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                warning
              </span>
            </div>
          </div>
          <div>
            <p className="font-display text-headline-lg text-warning tabular-nums">
              {lowCount} Below Min
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
              Requires restock before evening rush
            </p>
          </div>
        </article>

        <article className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-start justify-between gap-gutter-sm">
            <p className="font-label text-label-md text-light-on-surface-variant">
              Expiry Alerts (≤ 14 Days)
            </p>
            <div className="w-10 h-10 rounded-md bg-light-error-container text-light-on-error-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                event_busy
              </span>
            </div>
          </div>
          <div>
            <p className="font-display text-headline-lg text-light-error tabular-nums">
              {expiringCount} Batches
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
              Prioritize FIFO usage or replace stock
            </p>
          </div>
        </article>

        <article className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-start justify-between gap-gutter-sm">
            <p className="font-label text-label-md text-light-on-surface-variant">
              Est. Inventory Value
            </p>
            <div className="w-10 h-10 rounded-md bg-success-container text-on-success-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                currency_rupee
              </span>
            </div>
          </div>
          <div>
            <p className="font-display text-headline-lg text-light-on-surface tabular-nums">
              ₹{Math.round(totalStockValue).toLocaleString('en-IN')}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
              {totalRatedQuotes} rated seller quotes tracked
            </p>
          </div>
        </article>
      </section>

      {/* Recent Urgent Shortlist Banner */}
      {shortlistItems.length > 0 && (
        <section className="rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-warning/40 shadow-sm flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="flex items-start gap-gutter-md">
              <div className="w-10 h-10 rounded-md bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  playlist_add_check
                </span>
              </div>
              <div>
                <h2 className="font-title text-title-md text-light-on-surface">
                  Recent Shortlist &amp; Purchase Action Queue ({shortlistItems.length})
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Includes verified Brand, Preferred Seller, Rate &amp; Rating for confusion-free purchasing
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <button
                type="button"
                disabled={exportingShortlistPdf}
                onClick={handleDownloadShortlistPdf}
                className="inline-flex items-center gap-1.5 px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container disabled:opacity-60 whitespace-nowrap cursor-pointer shadow-sm"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  receipt_long
                </span>
                <span>
                  {exportingShortlistPdf ? 'Generating Receipt PDF...' : 'Purchase Shortlist Receipt PDF'}
                </span>
              </button>
              <button
                type="button"
                onClick={handleCopyShortlist}
                className="inline-flex items-center gap-1 px-gutter-md py-gutter-sm rounded-full border border-light-outline-variant bg-light-surface-bright text-light-on-surface font-label text-label-sm hover:bg-light-surface-container-low whitespace-nowrap cursor-pointer"
                title="Copy shortlist text for WhatsApp"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  content_copy
                </span>
                <span>Copy Text</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-sm">
            {shortlistItems.map((item) => (
              <div
                key={`short-${item.id}`}
                className="rounded-md bg-light-surface-container-low p-gutter-md flex items-center justify-between gap-2.5 border border-light-outline-variant/40"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      className="w-11 h-11 rounded-md object-cover border border-light-outline-variant/60 shrink-0"
                    />
                  ) : (
                    <div
                      className={`w-11 h-11 rounded-md flex items-center justify-center shrink-0 ${
                        item.isExpired || item.daysLeft <= 3
                          ? 'bg-light-error-container text-light-on-error-container'
                          : 'bg-warning-container text-on-warning-container'
                      }`}
                    >
                      <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                        {getMaterialIcon(item.category, item.storageTemp)}
                      </span>
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="font-label text-label-md text-light-on-surface truncate">
                      {item.name}
                    </p>
                    <p className="font-body text-[11px] text-light-primary font-medium truncate">
                      {item.brandName ? `${item.brandName} · ` : ''}
                      {item.supplier} ({item.activeRating.toFixed(1)}★)
                    </p>
                    <p className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                      {item.activeRate > 0 ? `₹${item.activeRate}/${item.unit} · ` : ''}
                      <span
                        className={
                          item.isExpired || item.daysLeft <= 3
                            ? 'text-light-error font-semibold'
                            : 'text-warning font-semibold'
                        }
                      >
                        {item.isExpired
                          ? 'Expired'
                          : item.isExpiringSoon
                            ? `Exp in ${item.daysLeft}d`
                            : `Stock ${item.stockQty}/${item.reorderLevel} ${item.unit}`}
                      </span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => restockIngredient(item.id, 5, effectiveRestockBranchId)}
                  className="px-2.5 py-1 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm shrink-0 cursor-pointer"
                  title={`Add +5 ${item.unit} to ${activeOutlet.code}`}
                >
                  +5 {item.unit}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Filter & Add Toolbar */}
      <div className="rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-light-outline-variant/60 flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-md bg-light-surface-container-low">
          {(
            [
              { id: 'all', label: `All Raw Stock (${ingredients.length})` },
              { id: 'shortlist', label: `Recent Shortlist (${shortlistItems.length})` },
              { id: 'low', label: `Low Stock (${lowCount})` },
              { id: 'expiring', label: `Expiring Soon (${expiringCount})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilterMode(t.id)}
              className={`px-gutter-md py-gutter-xs rounded-sm font-label text-label-md transition-colors whitespace-nowrap cursor-pointer ${
                filterMode === t.id
                  ? 'bg-light-primary text-light-on-primary shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search material, brand, or seller..."
            className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md w-60"
          />
          <button
            type="button"
            disabled={exportingA4Pdf}
            onClick={handleDownloadInventoryA4Pdf}
            className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-sm rounded-full border border-light-primary/40 bg-light-surface-container-low text-light-primary font-label text-label-md hover:bg-light-primary hover:text-light-on-primary transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              picture_as_pdf
            </span>
            <span>{exportingA4Pdf ? 'Exporting A4...' : 'Export A4 Stock & Graph PDF'}</span>
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1 px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container whitespace-nowrap cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              add
            </span>
            <span>Add Raw Material</span>
          </button>
        </div>
      </div>

      {/* Inventory Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-lg items-stretch">
        {displayed.map((ing) => {
          const fillPct = Math.min(100, Math.round((ing.stockQty / (ing.reorderLevel * 2)) * 100));
          const hasCheaperAlt =
            ing.quotes.length > 1 && ing.lowestPrice > 0 && ing.lowestPrice < ing.activeRate;

          return (
            <article
              key={ing.id}
              className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm flex flex-col justify-between gap-gutter-md"
            >
              <div>
                {/* Header: Material Photo + Brand + Name + Status */}
                <div className="flex items-start justify-between gap-2.5 mb-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => {
                        setQuickPhotoTargetId(ing.id);
                        quickPhotoInputRef.current?.click();
                      }}
                      title="Click to upload or change material photo"
                      className="relative group w-16 h-16 rounded-lg overflow-hidden shrink-0 border border-light-outline-variant/60 bg-light-surface-container-low cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
                    >
                      {ing.imageUrl ? (
                        <img
                          src={ing.imageUrl}
                          alt={ing.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-light-primary">
                          <span className="material-symbols-outlined text-2xl" aria-hidden="true">
                            {getMaterialIcon(ing.category, ing.storageTemp)}
                          </span>
                        </div>
                      )}
                      <span className="absolute inset-0 bg-black/45 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <span className="material-symbols-outlined text-lg" aria-hidden="true">
                          photo_camera
                        </span>
                      </span>
                    </button>

                    <div className="min-w-0">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-light-surface-container-low border border-light-outline-variant/50 font-label text-[11px] text-light-primary mb-1 max-w-full truncate">
                        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                          verified
                        </span>
                        <span className="truncate">{ing.brandName || 'Standard Brand'}</span>
                      </span>
                      <h3 className="font-title text-title-md text-light-on-surface leading-snug">
                        {ing.name}
                      </h3>
                      <span className="font-label text-[11px] text-light-on-surface-variant block truncate mt-0.5">
                        {ing.category} · {ing.storageTemp ?? 'Dry Pantry'}
                      </span>
                    </div>
                  </div>

                  <span
                    className={`px-2.5 py-0.5 rounded-full font-label text-label-sm shrink-0 ${
                      ing.isExpired
                        ? 'bg-light-error-container text-light-on-error-container'
                        : ing.isLow || ing.isExpiringSoon
                          ? 'bg-warning-container text-on-warning-container'
                          : 'bg-success-container text-on-success-container'
                    }`}
                  >
                    {ing.isExpired
                      ? 'Expired'
                      : ing.isExpiringSoon
                        ? `Exp in ${ing.daysLeft}d`
                        : ing.isLow
                          ? 'Low Stock'
                          : 'Optimal'}
                  </span>
                </div>

                {/* Stock Quantity & Bar */}
                <div className="flex items-baseline justify-between mt-2 mb-1">
                  <span className="font-display text-headline-md text-light-on-surface tabular-nums">
                    {ing.stockQty} {ing.unit}
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                    {isAllOutletsView
                      ? `Min: ${ing.reorderLevel} ${ing.unit}/branch`
                      : `Min: ${ing.reorderLevel} ${ing.unit}`}
                  </span>
                </div>

                <div className="w-full h-2 rounded-full bg-light-surface-container overflow-hidden mb-3">
                  <div
                    className={`h-2 rounded-full transition-all ${
                      ing.isLow ? 'bg-warning' : 'bg-success'
                    }`}
                    style={{ width: `${fillPct}%` }}
                  />
                </div>

                {/* Per-Outlet Breakdown Strip when Store Owner views All Outlets */}
                {isAllOutletsView && (
                  <div className="mb-3 rounded-md bg-light-surface-container-low/70 border border-light-outline-variant/45 px-2.5 py-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                    {outlets.map((o) => {
                      const bQty = ing.branchStocks[o.id] ?? 0;
                      const bLow = bQty < ing.reorderLevel;
                      return (
                        <span
                          key={`${ing.id}-${o.id}`}
                          className={`font-mono text-[11px] tabular-nums inline-flex items-center gap-1 ${
                            bLow ? 'text-warning font-semibold' : 'text-light-on-surface-variant'
                          }`}
                          title={`${o.code}: ${o.name} — ${bQty} ${ing.unit}`}
                        >
                          <span className="text-light-on-surface/75">{(o.code || '').replace('Outlet ', '')}:</span>
                          <span>
                            {bQty} {ing.unit}
                          </span>
                        </span>
                      );
                    })}
                  </div>
                )}

                {/* Preferred Seller, Rate & Rating Box */}
                <div className="rounded-md bg-light-surface-container-low/80 border border-light-outline-variant/50 p-3 mb-3 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-[11px] uppercase tracking-wider text-light-on-surface-variant">
                      Preferred Seller
                    </span>
                    <StarRatingDisplay rating={ing.activeRating} />
                  </div>

                  <div className="flex items-baseline justify-between gap-2">
                    <p className="font-title text-title-sm text-light-on-surface truncate">
                      {ing.supplier}
                    </p>
                    <p className="font-mono text-title-sm font-bold text-light-primary tabular-nums shrink-0">
                      {ing.activeRate > 0
                        ? `₹${ing.activeRate.toLocaleString('en-IN')}/${ing.unit}`
                        : 'Set Rate'}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-light-outline-variant/40">
                    <span className="font-body text-[11px] text-light-on-surface-variant truncate">
                      {ing.quotes.length} {ing.quotes.length === 1 ? 'Seller' : 'Sellers'}
                      {hasCheaperAlt ? ` · Low: ₹${ing.lowestPrice}` : ` · ${getRatingLabel(ing.activeRating)}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSellerModalIngId(ing.id);
                        setSellerSort('recommended');
                        setEditingQuoteId(null);
                      }}
                      className="inline-flex items-center gap-1 font-label text-[11px] text-light-secondary hover:underline shrink-0 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        compare_arrows
                      </span>
                      <span>
                        {ing.quotes.length > 1
                          ? `Compare Sellers (${ing.quotes.length})`
                          : 'Manage Sellers'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Expiry & Recipe Details */}
                <div className="text-body-sm text-light-on-surface-variant flex flex-col gap-1">
                  <p className="font-mono tabular-nums">
                    <strong className="font-sans font-semibold text-light-on-surface">
                      Expiry:
                    </strong>{' '}
                    <span
                      className={
                        ing.isExpired
                          ? 'text-light-error font-semibold'
                          : ing.isExpiringSoon
                            ? 'text-warning font-semibold'
                            : 'text-light-on-surface'
                      }
                    >
                      {ing.expiryDate}
                    </span>
                    {ing.batchCode ? ` · Batch ${ing.batchCode}` : ''}
                  </p>
                  <p className="truncate" title={ing.usedIn.join(', ')}>
                    <strong className="font-semibold text-light-on-surface">Used in:</strong>{' '}
                    {ing.usedIn.join(', ')}
                  </p>
                </div>
              </div>

              <div className="pt-gutter-md border-t border-light-outline-variant/40 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => restockIngredient(ing.id, -1, effectiveRestockBranchId)}
                    title={`Deduct 1 ${ing.unit} from ${activeOutlet.code}`}
                    className="py-gutter-xs px-3 rounded-full border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low cursor-pointer"
                  >
                    -1
                  </button>
                  <button
                    type="button"
                    onClick={() => restockIngredient(ing.id, 5, effectiveRestockBranchId)}
                    title={`Restock +5 ${ing.unit} at ${activeOutlet.code}`}
                    className="py-gutter-xs px-3 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container transition-colors cursor-pointer"
                  >
                    +5 {ing.unit}
                  </button>
                  <button
                    type="button"
                    onClick={() => restockIngredient(ing.id, 10, effectiveRestockBranchId)}
                    title={`Restock +10 ${ing.unit} at ${activeOutlet.code}`}
                    className="py-gutter-xs px-3 rounded-full border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low cursor-pointer"
                  >
                    +10
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => openEdit(ing)}
                  className="inline-flex items-center gap-1 font-label text-label-sm text-light-primary hover:underline cursor-pointer"
                >
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    edit
                  </span>
                  <span>Edit</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* COMPARE & MANAGE SELLER RATES MODAL */}
      {activeSellerModalItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/45"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-xl overflow-hidden">
            {/* Modal Header */}
            <div className="px-gutter-xl py-gutter-lg bg-light-surface-container-low border-b border-light-outline-variant/60 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {activeSellerModalItem.imageUrl ? (
                  <img
                    src={activeSellerModalItem.imageUrl}
                    alt={activeSellerModalItem.name}
                    className="w-12 h-12 rounded-lg object-cover border border-light-outline-variant/60 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-lg bg-light-surface-container text-light-primary flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-2xl">
                      {getMaterialIcon(activeSellerModalItem.category, activeSellerModalItem.storageTemp)}
                    </span>
                  </div>
                )}
                <div className="min-w-0">
                  <p className="font-label text-label-sm text-light-secondary truncate">
                    Brand: {activeSellerModalItem.brandName || 'Standard Brand'} · Rates per{' '}
                    {activeSellerModalItem.unit}
                  </p>
                  <h2 className="font-headline text-headline-sm text-light-on-surface truncate">
                    {activeSellerModalItem.name}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSellerModalIngId(null)}
                aria-label="Close seller comparison"
                className="p-1.5 rounded-md hover:bg-light-surface-container cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="p-gutter-xl overflow-y-auto flex flex-col gap-gutter-lg">
              {/* Sort Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-label text-label-md text-light-on-surface">
                  Seller Price &amp; Quality Rating Board ({sortedModalQuotes.length})
                </p>
                <div className="inline-flex rounded-md border border-light-outline-variant/70 bg-light-surface-container-low p-0.5">
                  {(
                    [
                      { id: 'recommended', label: 'Best Value' },
                      { id: 'rating', label: 'Highest Rating' },
                      { id: 'price', label: 'Lowest Price' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSellerSort(opt.id)}
                      className={`px-2.5 py-1 rounded font-label text-label-sm transition-colors cursor-pointer ${
                        sellerSort === opt.id
                          ? 'bg-light-primary text-light-on-primary'
                          : 'text-light-on-surface-variant hover:text-light-on-surface'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Seller Quote Cards */}
              <div className="flex flex-col gap-2.5">
                {sortedModalQuotes.map((q) => {
                  const isLowestPrice =
                    q.pricePerUnit > 0 && q.pricePerUnit === activeSellerModalItem.lowestPrice;
                  const maxRating = Math.max(...sortedModalQuotes.map((x) => x.rating));
                  const isTopRated = q.rating === maxRating;
                  const isEditingThis = editingQuoteId === q.id;

                  return (
                    <div
                      key={q.id}
                      className={`rounded-lg p-gutter-md border transition-colors ${
                        q.isPreferred
                          ? 'bg-success-container/25 border-success/50'
                          : 'bg-light-surface-bright border-light-outline-variant/60'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-title text-title-md text-light-on-surface">
                              {q.sellerName}
                            </p>
                            {q.isPreferred && (
                              <span className="px-2 py-0.5 rounded-full bg-success text-on-success font-label text-[10px] uppercase tracking-wider">
                                Preferred for Next Buy
                              </span>
                            )}
                            {isLowestPrice && sortedModalQuotes.length > 1 && (
                              <span className="px-2 py-0.5 rounded-full bg-info-container text-on-info-container font-label text-[10px]">
                                Lowest Rate
                              </span>
                            )}
                            {isTopRated && sortedModalQuotes.length > 1 && (
                              <span className="px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-[10px]">
                                Top Rated
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
                            <StarRatingDisplay rating={q.rating} size="md" />
                            {q.sellerPhone && (
                              <span className="font-mono text-xs text-light-on-surface-variant">
                                {q.sellerPhone}
                              </span>
                            )}
                            <span className="font-mono text-[11px] text-light-on-surface-variant">
                              Updated: {q.lastUpdated}
                            </span>
                          </div>

                          {q.notes && !isEditingThis && (
                            <p className="font-body text-body-sm text-light-on-surface-variant mt-1.5">
                              {q.notes}
                            </p>
                          )}
                        </div>

                        <div className="text-right shrink-0">
                          <p className="font-display text-headline-sm text-light-primary tabular-nums">
                            ₹{q.pricePerUnit.toLocaleString('en-IN')}
                          </p>
                          <p className="font-label text-[11px] text-light-on-surface-variant">
                            per {activeSellerModalItem.unit}
                          </p>
                        </div>
                      </div>

                      {isEditingThis ? (
                        <div className="mt-3 pt-3 border-t border-light-outline-variant/40 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                          <div className="sm:col-span-3">
                            <label className="block font-label text-[11px] mb-1">
                              New Rate (₹/{activeSellerModalItem.unit})
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="1"
                              value={editQuotePrice}
                              onChange={(e) => setEditQuotePrice(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-white font-mono text-sm"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block font-label text-[11px] mb-1">
                              Seller Rating (1–5 ★)
                            </label>
                            <select
                              value={editQuoteRating}
                              onChange={(e) => setEditQuoteRating(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-white font-mono text-sm"
                            >
                              {['5.0', '4.8', '4.5', '4.2', '4.0', '3.5', '3.0', '2.5', '2.0'].map(
                                (r) => (
                                  <option key={r} value={r}>
                                    {r} ★
                                  </option>
                                )
                              )}
                            </select>
                          </div>
                          <div className="sm:col-span-4">
                            <label className="block font-label text-[11px] mb-1">Note</label>
                            <input
                              type="text"
                              value={editQuoteNotes}
                              onChange={(e) => setEditQuoteNotes(e.target.value)}
                              placeholder="Quality / delivery note"
                              className="w-full px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-white font-body text-body-sm"
                            />
                          </div>
                          <div className="sm:col-span-2 flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                handleSaveInlineQuoteEdit(activeSellerModalItem, q.id)
                              }
                              className="flex-1 py-1.5 rounded-md bg-light-primary text-light-on-primary font-label text-label-sm cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingQuoteId(null)}
                              className="px-2 py-1.5 rounded-md border border-light-outline-variant font-label text-label-sm cursor-pointer"
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-2.5 pt-2 border-t border-light-outline-variant/35 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {!q.isPreferred && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleSetPreferredSeller(activeSellerModalItem, q.id)
                                }
                                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-light-primary text-light-on-primary font-label text-[11px] hover:bg-light-primary-container cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-[13px]">
                                  check_circle
                                </span>
                                <span>Select as Preferred</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingQuoteId(q.id);
                                setEditQuotePrice(String(q.pricePerUnit));
                                setEditQuoteRating(q.rating.toFixed(1));
                                setEditQuoteNotes(q.notes ?? '');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-light-outline-variant bg-light-surface-container-lowest font-label text-[11px] text-light-on-surface hover:bg-light-surface-container cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[13px]">edit</span>
                              <span>Update Price / Rating</span>
                            </button>
                          </div>
                          {sortedModalQuotes.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                handleRemoveSellerQuote(activeSellerModalItem, q.id)
                              }
                              className="font-label text-[11px] text-light-error hover:underline cursor-pointer"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Add Another Seller Quote Form */}
              <form
                onSubmit={handleAddSellerQuote}
                className="rounded-lg bg-light-surface-container-low p-gutter-lg border border-light-outline-variant/60 flex flex-col gap-3"
              >
                <p className="font-title text-title-sm text-light-on-surface flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-base text-light-primary">
                    add_business
                  </span>
                  <span>Add Another Seller Quote for Comparison</span>
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <input
                    type="text"
                    required
                    value={newSellerName}
                    onChange={(e) => setNewSellerName(e.target.value)}
                    placeholder="Seller / Wholesaler Name"
                    className="sm:col-span-5 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                  />
                  <input
                    type="text"
                    value={newSellerPhone}
                    onChange={(e) => setNewSellerPhone(e.target.value)}
                    placeholder="Phone (optional)"
                    className="sm:col-span-3 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-mono text-xs"
                  />
                  <input
                    type="number"
                    required
                    min={0}
                    step="1"
                    value={newSellerPrice}
                    onChange={(e) => setNewSellerPrice(e.target.value)}
                    placeholder={`₹ / ${activeSellerModalItem.unit}`}
                    className="sm:col-span-2 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-mono text-sm"
                  />
                  <select
                    aria-label="Seller quality rating"
                    value={newSellerRating}
                    onChange={(e) => setNewSellerRating(e.target.value)}
                    className="sm:col-span-2 px-2 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-mono text-sm"
                  >
                    {['5.0', '4.8', '4.5', '4.2', '4.0', '3.5', '3.0', '2.5', '2.0'].map((r) => (
                      <option key={r} value={r}>
                        {r} ★
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <input
                    type="text"
                    value={newSellerNotes}
                    onChange={(e) => setNewSellerNotes(e.target.value)}
                    placeholder="Purchase note (e.g. GST invoice, delivery time, pack size...)"
                    className="flex-1 min-w-[200px] px-3 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                  />
                  <label className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-on-surface cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={newSellerPreferred}
                      onChange={(e) => setNewSellerPreferred(e.target.checked)}
                      className="w-3.5 h-3.5 accent-light-primary"
                    />
                    <span>Set Preferred</span>
                  </label>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container cursor-pointer whitespace-nowrap"
                  >
                    + Add Seller
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT RAW MATERIAL MODAL */}
      {(isAdding || editingIng) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/40"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl max-h-[92vh] flex flex-col rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-xl overflow-hidden">
            <div className="px-gutter-xl py-gutter-lg bg-light-surface-container-low border-b border-light-outline-variant/60 flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                {isAdding ? 'Add Raw Material & Procurement Info' : 'Edit Raw Material & Pricing'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setIsAdding(false);
                  setEditingIng(null);
                }}
                aria-label="Close modal"
                className="p-1.5 rounded-md hover:bg-light-surface-container cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form
              onSubmit={handleSave}
              className="p-gutter-xl flex flex-col gap-gutter-md overflow-y-auto"
            >
              {/* Material Photo Upload Strip */}
              <div className="rounded-lg bg-light-surface-container-low/70 border border-light-outline-variant/60 p-3 flex items-center gap-3.5">
                <input
                  ref={modalPhotoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleModalPhotoChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingModalPhoto}
                  onClick={() => modalPhotoInputRef.current?.click()}
                  className="relative group w-20 h-20 rounded-lg overflow-hidden border border-dashed border-light-outline-variant bg-light-surface-container-lowest flex items-center justify-center shrink-0 cursor-pointer"
                >
                  {imageUrl ? (
                    <img
                      src={imageUrl}
                      alt="Material preview"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="material-symbols-outlined text-2xl text-light-outline">
                      add_a_photo
                    </span>
                  )}
                  <span className="absolute inset-0 bg-black/45 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <span className="material-symbols-outlined text-lg">photo_camera</span>
                  </span>
                </button>
                <div className="min-w-0 flex-1">
                  <p className="font-label text-label-md text-light-on-surface">
                    Raw Material Pack / Product Image
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Upload packet photo or paste a direct image URL.
                  </p>
                  <div className="flex items-center gap-2 mt-1.5">
                    <button
                      type="button"
                      disabled={uploadingModalPhoto}
                      onClick={() => modalPhotoInputRef.current?.click()}
                      className="px-3 py-1 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm cursor-pointer"
                    >
                      {uploadingModalPhoto
                        ? 'Processing...'
                        : imageUrl
                          ? 'Change Image'
                          : 'Upload Image'}
                    </button>
                    {imageUrl && (
                      <button
                        type="button"
                        onClick={() => setImageUrl(undefined)}
                        className="font-label text-label-sm text-light-error hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <ImageUrlInputBar
                    compact
                    className="mt-2"
                    placeholder="Or paste pack image URL (Cloudinary / R2 / ImageKit)..."
                    initialValue={imageUrl && !imageUrl.startsWith('data:') ? imageUrl : ''}
                    onApply={(url, provider) => {
                      setImageUrl(url);
                      showToast(`Material photo URL ready (${provider})`);
                    }}
                    onError={(msg) => showToast(msg)}
                  />
                </div>
              </div>

              {/* Name & Company Brand */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <div>
                  <label className="block font-label text-label-md mb-1">Raw Material Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Dark Cocoa Couverture 70%"
                    className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-md mb-1">
                    Company / Brand Name
                  </label>
                  <input
                    type="text"
                    required
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    placeholder="e.g. Callebaut, Amul, Barilla, Mapro"
                    className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-gutter-md">
                <div>
                  <label className="block font-label text-label-md mb-1">Category</label>
                  <input
                    type="text"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-md mb-1">Storage Temp</label>
                  <select
                    value={storageTemp}
                    onChange={(e) => setStorageTemp(e.target.value as Ingredient['storageTemp'])}
                    className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                  >
                    <option value="Frozen (-18°C)">Frozen (-18°C)</option>
                    <option value="Chilled (4°C)">Chilled (4°C)</option>
                    <option value="Dry Pantry">Dry Pantry</option>
                  </select>
                </div>
              </div>

              {isAllOutletsView ? (
                <div className="flex flex-col gap-3">
                  <div className="rounded-lg bg-light-surface-container-low/60 border border-light-outline-variant/60 p-gutter-md flex flex-col gap-2.5">
                    <p className="font-label text-label-sm text-light-primary">
                      Per-Branch Stock Quantities ({unit || 'units'})
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {outlets.map((o) => (
                        <div key={`modal-stock-${o.id}`}>
                          <label className="block font-label text-[11px] text-light-on-surface-variant mb-1 truncate">
                            {o.code}: {o.name.split('(')[0].trim()}
                          </label>
                          <input
                            type="number"
                            step="0.1"
                            min={0}
                            required
                            value={modalOutletStocks[o.id] ?? '0'}
                            onChange={(e) =>
                              setModalOutletStocks((prev) => ({
                                ...prev,
                                [o.id]: e.target.value,
                              }))
                            }
                            className="w-full px-3 py-2 rounded-[12px] border border-light-outline-variant bg-light-surface-bright font-mono text-mono-md tabular-nums"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-gutter-md">
                    <div>
                      <label className="block font-label text-label-md mb-1">
                        Min Reorder (Per Branch)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min={0.5}
                        required
                        value={reorderLevel}
                        onChange={(e) => setReorderLevel(e.target.value)}
                        className="w-full px-gutter-md py-gutter-sm rounded-[12px] border border-light-outline-variant bg-light-surface-bright font-mono text-mono-md"
                      />
                    </div>
                    <div>
                      <label className="block font-label text-label-md mb-1">Unit</label>
                      <input
                        type="text"
                        required
                        value={unit}
                        onChange={(e) => setUnit(e.target.value)}
                        placeholder="kg / L / pcs"
                        className="w-full px-gutter-md py-gutter-sm rounded-[12px] border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-gutter-md">
                  <div>
                    <label className="block font-label text-label-md mb-1">
                      {activeOutlet.code} Stock
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      required
                      value={stockQty}
                      onChange={(e) => setStockQty(e.target.value)}
                      className="w-full px-gutter-md py-gutter-sm rounded-[12px] border border-light-outline-variant bg-light-surface-bright font-mono text-mono-md"
                    />
                  </div>
                  <div>
                    <label className="block font-label text-label-md mb-1">Min Reorder</label>
                    <input
                      type="number"
                      step="0.1"
                      min={0.5}
                      required
                      value={reorderLevel}
                      onChange={(e) => setReorderLevel(e.target.value)}
                      className="w-full px-gutter-md py-gutter-sm rounded-[12px] border border-light-outline-variant bg-light-surface-bright font-mono text-mono-md"
                    />
                  </div>
                  <div>
                    <label className="block font-label text-label-md mb-1">Unit</label>
                    <input
                      type="text"
                      required
                      value={unit}
                      onChange={(e) => setUnit(e.target.value)}
                      placeholder="kg / L / pcs"
                      className="w-full px-gutter-md py-gutter-sm rounded-[12px] border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-gutter-md">
                <div>
                  <label className="block font-label text-label-md mb-1">Expiry Date</label>
                  <input
                    type="date"
                    required
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-mono-md"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-md mb-1">Batch Code</label>
                  <input
                    type="text"
                    value={batchCode}
                    onChange={(e) => setBatchCode(e.target.value)}
                    placeholder="e.g. BATCH-2026A"
                    className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-mono-md"
                  />
                </div>
              </div>

              {/* Preferred Seller, Rate & Quality Rating */}
              <div className="rounded-lg bg-light-surface-container-low/60 border border-light-outline-variant/60 p-gutter-md flex flex-col gap-3">
                <p className="font-label text-label-md text-light-primary">
                  Preferred Seller, Rate &amp; Quality Rating
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-label text-label-sm mb-1">
                      Preferred Seller / Supplier
                    </label>
                    <input
                      type="text"
                      required
                      value={supplier}
                      onChange={(e) => setSupplier(e.target.value)}
                      placeholder="Distributor or wholesaler name"
                      className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-label text-label-sm mb-1">
                      Seller Phone (Optional)
                    </label>
                    <input
                      type="text"
                      value={sellerPhone}
                      onChange={(e) => setSellerPhone(e.target.value)}
                      placeholder="+91 98XXX XXXXX"
                      className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-mono text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-label text-label-sm mb-1">
                      Purchase Rate (₹ per {unit || 'unit'})
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      required
                      value={unitPriceInr}
                      onChange={(e) => setUnitPriceInr(e.target.value)}
                      placeholder="e.g. 1480"
                      className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-label text-label-sm mb-1">
                      Seller Rating (1.0 – 5.0 ★)
                    </label>
                    <select
                      value={sellerRating}
                      onChange={(e) => setSellerRating(e.target.value)}
                      className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-mono text-sm"
                    >
                      <option value="5.0">5.0 ★ — Best Quality &amp; Price</option>
                      <option value="4.8">4.8 ★ — Highly Reliable</option>
                      <option value="4.5">4.5 ★ — Very Good</option>
                      <option value="4.2">4.2 ★ — Good</option>
                      <option value="4.0">4.0 ★ — Standard</option>
                      <option value="3.5">3.5 ★ — Average / Backup</option>
                      <option value="3.0">3.0 ★ — Check Quality Before Pay</option>
                      <option value="2.0">2.0 ★ — Avoid Unless Emergency</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-label text-label-sm mb-1">
                    Purchase Note (Pack size, GST bill, delivery speed)
                  </label>
                  <input
                    type="text"
                    value={sellerNotes}
                    onChange={(e) => setSellerNotes(e.target.value)}
                    placeholder="e.g. Original 2.5kg sealed pack, same-day delivery"
                    className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block font-label text-label-md mb-1">
                  Used In Recipes (comma separated)
                </label>
                <input
                  type="text"
                  value={usedInText}
                  onChange={(e) => setUsedInText(e.target.value)}
                  placeholder="Belgian Dark Truffle, Berry Ganache Cake"
                  className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-light-outline-variant/40">
                <div>
                  {editingIng && (
                    <button
                      type="button"
                      onClick={() => {
                        deleteIngredient(editingIng.id);
                        setEditingIng(null);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-light-error hover:bg-light-error-container/50 font-label text-label-sm cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                        delete
                      </span>
                      <span>Delete</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAdding(false);
                      setEditingIng(null);
                    }}
                    className="px-4 py-2 font-label text-label-md text-light-on-surface-variant cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container cursor-pointer"
                  >
                    Save Raw Material
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
