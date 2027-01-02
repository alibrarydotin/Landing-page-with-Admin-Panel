import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CakeDesignStudio } from '../components/cake/CakeDesignStudio';
import { CakePricingAdminCard } from '../components/cake/CakePricingAdminCard';
import { ImageUrlInputBar } from '../components/common/ImageUrlInputBar';
import { useOms } from '../context/OmsContext';
import {
  CakeDesignExample,
  CakeDesignStatus,
  CakeMaterialCategory,
  CakeMaterialItem,
  LockedCakeDesign,
} from '../types/oms';
import {
  DEFAULT_CAKE_TIER_WEIGHT_RULES,
  formatCakeKg,
  normalizeCakeTierWeightRules,
} from '../utils/cakeWeightRules';
import { optimizeImageLightweight } from '../utils/imageUpload';

const CATEGORY_LABELS: Record<CakeMaterialCategory, string> = {
  base: 'Sponge & Cocoa Bases',
  filling: 'Inside Fillings & Crunch',
  frosting: 'Frosting & Whip Finish',
  decor: 'Special Decorations',
  topper: 'Toppers & Name Plaques',
};

const CAKE_STATUSES: CakeDesignStatus[] = [
  'Locked by Guest',
  'Chef Approved',
  'In Baking',
  'Ready',
  'Pushed to Order',
];

const EXAMPLE_PRESET_IMAGES = [
  {
    label: 'Kids Crown Tier',
    url: '/src/assets/images/cake_example_kids_theme_1797497187583.jpg',
  },
  {
    label: '24K Gold Anniversary',
    url: '/src/assets/images/cake_example_anniversary_tier_1797497187559.jpg',
  },
  {
    label: 'Red Velvet Biscoff',
    url: '/src/assets/images/product_redvelvet_biscoff_cake_1797146817034.jpg',
  },
  {
    label: 'Berry Ganache',
    url: '/src/assets/images/product_berry_ganache_cake_1797087066044.jpg',
  },
];

export function CakeStudioAdminScreen() {
  const {
    cakeMaterials,
    cakeExamples,
    lockedCakeDesigns,
    settings,
    addCakeMaterial,
    updateCakeMaterial,
    deleteCakeMaterial,
    toggleCakeMaterialAvailable,
    addCakeExample,
    updateCakeExample,
    deleteCakeExample,
    toggleCakeExampleFeatured,
    toggleCakeExampleActive,
    saveLockedCakeDesign,
    updateLockedCakeDesignStatus,
    deleteLockedCakeDesign,
    pushLockedCakeToOrder,
    refreshSubmittedCakeDesigns,
    updateSettings,
    setActiveModule,
    showToast,
  } = useOms();

  const [tab, setTab] = useState<'blueprints' | 'examples' | 'materials' | 'pricing' | 'studio'>('blueprints');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [catFilter, setCatFilter] = useState<'all' | CakeMaterialCategory>('all');
  const [refreshing, setRefreshing] = useState(false);

  // Multi-Tier Minimum Weight Rules (synced to Firestore workspaceModules/settings)
  const activeWeightRules = useMemo(
    () => normalizeCakeTierWeightRules(settings.cakeTierWeightRules),
    [settings.cakeTierWeightRules]
  );
  const [draftMin2Tier, setDraftMin2Tier] = useState<string>(
    String(activeWeightRules.minWeight2TierKg)
  );
  const [draftMin3Tier, setDraftMin3Tier] = useState<string>(
    String(activeWeightRules.minWeight3TierKg)
  );

  useEffect(() => {
    setDraftMin2Tier(String(activeWeightRules.minWeight2TierKg));
    setDraftMin3Tier(String(activeWeightRules.minWeight3TierKg));
  }, [activeWeightRules.minWeight2TierKg, activeWeightRules.minWeight3TierKg]);

  const parsedDraft2 = Number(draftMin2Tier);
  const parsedDraft3 = Number(draftMin3Tier);
  const hasWeightRuleOrderWarning =
    Number.isFinite(parsedDraft2) &&
    Number.isFinite(parsedDraft3) &&
    parsedDraft3 < parsedDraft2;
  const weightRulesDirty =
    parsedDraft2 !== activeWeightRules.minWeight2TierKg ||
    parsedDraft3 !== activeWeightRules.minWeight3TierKg;

  const handleSaveWeightRules = () => {
    const normalized = normalizeCakeTierWeightRules({
      minWeight2TierKg: Number(draftMin2Tier),
      minWeight3TierKg: Number(draftMin3Tier),
    });
    updateSettings({
      ...settings,
      cakeTierWeightRules: normalized,
    });
    setDraftMin2Tier(String(normalized.minWeight2TierKg));
    setDraftMin3Tier(String(normalized.minWeight3TierKg));
    showToast(
      `Saved tier weight rules: 2-Tier min ${formatCakeKg(normalized.minWeight2TierKg)} kg · 3-Tier min ${formatCakeKg(normalized.minWeight3TierKg)} kg`
    );
  };

  const handleResetWeightRules = () => {
    updateSettings({
      ...settings,
      cakeTierWeightRules: { ...DEFAULT_CAKE_TIER_WEIGHT_RULES },
    });
    setDraftMin2Tier(String(DEFAULT_CAKE_TIER_WEIGHT_RULES.minWeight2TierKg));
    setDraftMin3Tier(String(DEFAULT_CAKE_TIER_WEIGHT_RULES.minWeight3TierKg));
    showToast('Reset multi-tier minimum weights to defaults (1.5 kg / 3.0 kg)');
  };

  const [specSheetDesign, setSpecSheetDesign] = useState<LockedCakeDesign | null>(null);
  const [zoomPhotoUrl, setZoomPhotoUrl] = useState<string | null>(null);

  // Add / Edit Material Brand Modal state
  const [showMatModal, setShowMatModal] = useState(false);
  const [editingMat, setEditingMat] = useState<CakeMaterialItem | null>(null);
  const [matCategory, setMatCategory] = useState<CakeMaterialCategory>('decor');
  const [matName, setMatName] = useState('');
  const [matBrandName, setMatBrandName] = useState('');
  const [matOriginNote, setMatOriginNote] = useState('');
  const [matGradeLabel, setMatGradeLabel] = useState('');
  const [matPurityTag, setMatPurityTag] = useState('100% Eggless · Pure Veg');
  const [matPriceDelta, setMatPriceDelta] = useState('150');
  const [matSwatchColor, setMatSwatchColor] = useState('#C98A1A');
  const [matDescription, setMatDescription] = useState('');
  const [matAvailable, setMatAvailable] = useState(true);

  // Add / Edit Storefront Cake Example Modal state
  const [showExModal, setShowExModal] = useState(false);
  const [editingEx, setEditingEx] = useState<CakeDesignExample | null>(null);
  const [exTitle, setExTitle] = useState('');
  const [exTagline, setExTagline] = useState('');
  const [exOccasion, setExOccasion] = useState('Birthday Celebration');
  const [exImageUrl, setExImageUrl] = useState(EXAMPLE_PRESET_IMAGES[0].url);
  const [exWeightKg, setExWeightKg] = useState('1.5');
  const [exTiers, setExTiers] = useState<1 | 2 | 3>(2);
  const [exShape, setExShape] = useState<CakeDesignExample['shape']>('Round');
  const [exFrostHex, setExFrostHex] = useState('#FAF0E6');
  const [exAccentHex, setExAccentHex] = useState('#C98A1A');
  const [exBaseId, setExBaseId] = useState('');
  const [exFillId, setExFillId] = useState('');
  const [exFrostId, setExFrostId] = useState('');
  const [exInscription, setExInscription] = useState('Happy Birthday!');
  const [exChefBadge, setExChefBadge] = useState('Admin Marked Top Pick');
  const [exEstimate, setExEstimate] = useState('2650');
  const [exFeatured, setExFeatured] = useState(true);
  const [exActive, setExActive] = useState(true);
  const [uploadingExPhoto, setUploadingExPhoto] = useState(false);
  const exFileRef = useRef<HTMLInputElement | null>(null);

  const openAddExample = () => {
    setEditingEx(null);
    setExTitle('');
    setExTagline('Handcrafted 100% eggless couture sponge with verified Belgian chocolate finish');
    setExOccasion('Birthday Celebration');
    setExImageUrl(EXAMPLE_PRESET_IMAGES[0].url);
    setExWeightKg('1.5');
    setExTiers(2);
    setExShape('Round');
    setExFrostHex('#FAF0E6');
    setExAccentHex('#C98A1A');
    setExBaseId(cakeMaterials.find((m) => m.category === 'base')?.id ?? '');
    setExFillId(cakeMaterials.find((m) => m.category === 'filling')?.id ?? '');
    setExFrostId(cakeMaterials.find((m) => m.category === 'frosting')?.id ?? '');
    setExInscription('Happy Birthday!');
    setExChefBadge('Admin Marked Top Pick');
    setExEstimate('2650');
    setExFeatured(true);
    setExActive(true);
    setShowExModal(true);
  };

  const openEditExample = (ex: CakeDesignExample) => {
    setEditingEx(ex);
    setExTitle(ex.title);
    setExTagline(ex.tagline);
    setExOccasion(ex.occasion);
    setExImageUrl(ex.imageUrl);
    setExWeightKg(String(ex.weightKg));
    setExTiers(ex.tiers);
    setExShape(ex.shape);
    setExFrostHex(ex.frostingColorHex);
    setExAccentHex(ex.accentColorHex);
    setExBaseId(ex.recommendedBaseId ?? '');
    setExFillId(ex.recommendedFillingId ?? '');
    setExFrostId(ex.recommendedFrostingId ?? '');
    setExInscription(ex.defaultInscription);
    setExChefBadge(ex.chefBadge ?? '');
    setExEstimate(String(ex.baseEstimateInr));
    setExFeatured(ex.featuredByAdmin);
    setExActive(ex.active);
    setShowExModal(true);
  };

  const handleUploadExamplePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingExPhoto(true);
    try {
      const optimized = await optimizeImageLightweight(file, {
        maxWidth: 960,
        maxHeight: 960,
        maxTargetBytes: 180 * 1024,
        quality: 0.88,
        skipGoogleBucket: true,
      });
      setExImageUrl(optimized.dataUrl);
      showToast('Cake example reference photo ready');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to process image');
    } finally {
      setUploadingExPhoto(false);
    }
  };

  const handleSaveExample = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      title: exTitle.trim(),
      tagline: exTagline.trim() || 'Signature chef-curated celebration cake',
      occasion: exOccasion.trim() || 'Birthday Celebration',
      imageUrl: exImageUrl.trim() || EXAMPLE_PRESET_IMAGES[0].url,
      weightKg: Math.max(0.5, Number(exWeightKg) || 1),
      tiers: exTiers,
      shape: exShape,
      frostingColorHex: exFrostHex || '#FAF0E6',
      accentColorHex: exAccentHex || '#C98A1A',
      recommendedBaseId: exBaseId || undefined,
      recommendedFillingId: exFillId || undefined,
      recommendedFrostingId: exFrostId || undefined,
      recommendedDecorIds: editingEx?.recommendedDecorIds,
      defaultInscription: exInscription.trim() || 'Happy Birthday!',
      chefBadge: exChefBadge.trim() || undefined,
      baseEstimateInr: Math.max(499, Math.round(Number(exEstimate) || 1500)),
      featuredByAdmin: exFeatured,
      active: exActive,
    };
    if (editingEx) {
      updateCakeExample({ ...editingEx, ...payload });
    } else {
      addCakeExample(payload);
    }
    setShowExModal(false);
  };

  const openAddMaterial = () => {
    setEditingMat(null);
    setMatCategory('decor');
    setMatName('');
    setMatBrandName('');
    setMatOriginNote('');
    setMatGradeLabel('Signature');
    setMatPurityTag('100% Eggless · Pure Veg');
    setMatPriceDelta('180');
    setMatSwatchColor('#C98A1A');
    setMatDescription('');
    setMatAvailable(true);
    setShowMatModal(true);
  };

  const openEditMaterial = (m: CakeMaterialItem) => {
    setEditingMat(m);
    setMatCategory(m.category);
    setMatName(m.name);
    setMatBrandName(m.brandName);
    setMatOriginNote(m.originNote);
    setMatGradeLabel(m.gradeLabel);
    setMatPurityTag(m.purityTag);
    setMatPriceDelta(String(m.priceDelta));
    setMatSwatchColor(m.swatchColor);
    setMatDescription(m.description);
    setMatAvailable(m.available);
    setShowMatModal(true);
  };

  const handleSaveMaterial = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      category: matCategory,
      name: matName.trim(),
      brandName: matBrandName.trim(),
      originNote: matOriginNote.trim() || 'Verified Artisan Pantry',
      gradeLabel: matGradeLabel.trim() || 'Artisan Grade',
      purityTag: matPurityTag.trim() || '100% Pure Veg · Eggless',
      priceDelta: Math.max(0, Math.round(Number(matPriceDelta) || 0)),
      swatchColor: matSwatchColor || '#411902',
      description: matDescription.trim(),
      available: matAvailable,
    };
    if (editingMat) {
      updateCakeMaterial({ ...editingMat, ...payload });
    } else {
      addCakeMaterial(payload);
    }
    setShowMatModal(false);
  };

  const filteredDesigns = useMemo(
    () =>
      statusFilter === 'All'
        ? lockedCakeDesigns
        : lockedCakeDesigns.filter((d) => d.status === statusFilter),
    [lockedCakeDesigns, statusFilter]
  );

  const filteredMaterials = useMemo(
    () =>
      catFilter === 'all'
        ? cakeMaterials
        : cakeMaterials.filter((m) => m.category === catFilter),
    [cakeMaterials, catFilter]
  );

  const avgValue =
    lockedCakeDesigns.length > 0
      ? Math.round(
          lockedCakeDesigns.reduce((s, d) => s + d.estimatedTotal, 0) /
            lockedCakeDesigns.length
        )
      : 0;

  const activeBakingCount = lockedCakeDesigns.filter(
    (d) => d.status === 'Chef Approved' || d.status === 'In Baking'
  ).length;

  return (
    <div className="flex flex-col gap-gutter-xl">
      {/* Header Banner */}
      <div className="rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-light-outline-variant/60 flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-md bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              cake
            </span>
          </div>
          <div>
            <h2 className="font-title text-title-lg text-light-on-surface">
              Bespoke Cake Studio, Uploaded Designs &amp; Luxury Ingredient Brands
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Review locked guest cake designs, inspect uploaded reference photos &amp; selected luxury brands, and push directly to Kitchen &amp; POS billing.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={refreshing}
            onClick={async () => {
              setRefreshing(true);
              await refreshSubmittedCakeDesigns();
              setRefreshing(false);
              showToast('Synced latest website cake uploads');
            }}
            className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-sm rounded-full border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low cursor-pointer"
          >
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              sync
            </span>
            <span>{refreshing ? 'Syncing...' : 'Refresh Guest Uploads'}</span>
          </button>

          <button
            type="button"
            onClick={openAddExample}
            className="inline-flex items-center gap-1.5 px-gutter-lg py-gutter-sm rounded-full bg-light-secondary text-light-on-secondary font-label text-label-md hover:opacity-95 cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              star
            </span>
            <span>+ Add Cake Example</span>
          </button>

          <button
            type="button"
            onClick={openAddMaterial}
            className="inline-flex items-center gap-1.5 px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              add
            </span>
            <span>Add Ingredient / Brand</span>
          </button>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        <div className="rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-light-outline-variant/60">
          <p className="font-label text-label-sm text-light-on-surface-variant">
            Locked Cake Designs
          </p>
          <p className="font-mono text-2xl font-bold text-light-primary mt-1 tabular-nums">
            {lockedCakeDesigns.length}
          </p>
        </div>
        <div className="rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-light-outline-variant/60">
          <p className="font-label text-label-sm text-light-on-surface-variant">
            In Baking / Chef Approved
          </p>
          <p className="font-mono text-2xl font-bold text-light-secondary mt-1 tabular-nums">
            {activeBakingCount}
          </p>
        </div>
        <div className="rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-light-outline-variant/60">
          <p className="font-label text-label-sm text-light-on-surface-variant">
            Luxury Brand Materials
          </p>
          <p className="font-mono text-2xl font-bold text-light-on-surface mt-1 tabular-nums">
            {cakeMaterials.filter((m) => m.available).length}/{cakeMaterials.length}
          </p>
        </div>
        <div className="rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-light-outline-variant/60">
          <p className="font-label text-label-sm text-light-on-surface-variant">
            Avg Custom Cake Value
          </p>
          <p className="font-mono text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
            ₹{avgValue.toLocaleString('en-IN')}
          </p>
        </div>
      </div>

      {/* Multi-Tier Minimum Weight Rules (Synced to Firestore workspaceModules/settings) */}
      <section
        aria-label="Multi-Tier Minimum Weight Rules"
        className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-gutter-lg flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 shadow-xs"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-title text-title-md text-light-primary">
              Multi-Tier Minimum Weight Rules
            </h2>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 font-mono text-[11px] font-semibold">
              1 Tier: 0.5 kg+ · 2 Tiers: Min {formatCakeKg(activeWeightRules.minWeight2TierKg)} kg · 3 Tiers: Min {formatCakeKg(activeWeightRules.minWeight3TierKg)} kg
            </span>
          </div>
          <p className="font-body text-xs text-light-on-surface-variant mt-1">
            Automatically adjusts customer cake weight and prevents unstable multi-tier builds in the 3D Cake Studio and Kitchen Order Summary.
          </p>
          {hasWeightRuleOrderWarning && (
            <p className="font-label text-[11px] text-amber-800 mt-1">
              Note: 3-Tier minimum should be greater than or equal to 2-Tier minimum (will auto-align on save).
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-end gap-3 shrink-0">
          <label className="flex flex-col gap-1">
            <span className="font-label text-[11px] font-semibold text-light-on-surface-variant">
              2-Tier Min Weight (kg)
            </span>
            <input
              type="number"
              min="1"
              max="10"
              step="0.5"
              value={draftMin2Tier}
              onChange={(e) => setDraftMin2Tier(e.target.value)}
              className="w-28 px-3 py-2 rounded-lg border border-light-outline-variant bg-white font-mono text-sm font-bold text-light-primary tabular-nums"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-[11px] font-semibold text-light-on-surface-variant">
              3-Tier Min Weight (kg)
            </span>
            <input
              type="number"
              min="1.5"
              max="15"
              step="0.5"
              value={draftMin3Tier}
              onChange={(e) => setDraftMin3Tier(e.target.value)}
              className="w-28 px-3 py-2 rounded-lg border border-light-outline-variant bg-white font-mono text-sm font-bold text-light-primary tabular-nums"
            />
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetWeightRules}
              className="px-3 py-2 rounded-lg border border-light-outline-variant font-label text-xs text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer whitespace-nowrap"
            >
              Defaults
            </button>
            <button
              type="button"
              onClick={handleSaveWeightRules}
              disabled={!weightRulesDirty}
              className="px-4 py-2 rounded-lg bg-light-primary text-light-on-primary disabled:opacity-50 font-label text-xs font-semibold hover:bg-light-primary-container cursor-pointer whitespace-nowrap"
            >
              Save Rules
            </button>
          </div>
        </div>
      </section>

      {/* Mode Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-light-outline-variant/50 pb-3">
        {[
          {
            id: 'blueprints' as const,
            label: `Locked Customer Designs (${lockedCakeDesigns.length})`,
          },
          {
            id: 'examples' as const,
            label: `Admin Cake Examples (${cakeExamples.length})`,
          },
          {
            id: 'materials' as const,
            label: `Brands & Decoration Materials (${cakeMaterials.length})`,
          },
          {
            id: 'pricing' as const,
            label: 'Rate Card & Pricing',
          },
          {
            id: 'studio' as const,
            label: 'Counter Custom Cake Designer',
          },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-full font-label text-label-md transition-colors cursor-pointer ${
              tab === t.id
                ? 'bg-light-primary text-light-on-primary shadow-xs'
                : 'bg-light-surface-container-low text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: LOCKED CUSTOMER CAKE DESIGNS */}
      {tab === 'blueprints' && (
        <div className="flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center gap-2">
            {['All', ...CAKE_STATUSES].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3.5 py-1.5 rounded-full font-label text-label-sm cursor-pointer ${
                  statusFilter === st
                    ? 'bg-light-secondary text-light-on-secondary'
                    : 'bg-light-surface-container-low text-light-on-surface-variant'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {filteredDesigns.length === 0 ? (
            <div className="rounded-lg bg-light-surface-container-lowest p-10 text-center border border-dashed border-light-outline-variant">
              <p className="font-title text-title-md text-light-on-surface">
                No locked cake blueprints match this status yet
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                When guests upload reference designs on your website or you lock one in Counter Designer, it appears here immediately.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-gutter-lg">
              {filteredDesigns.map((design) => (
                <article
                  key={design.id}
                  className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm overflow-hidden flex flex-col justify-between"
                >
                  <div className="p-gutter-lg flex flex-col gap-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        {design.referenceImageUrl ? (
                          <button
                            type="button"
                            onClick={() => setZoomPhotoUrl(design.referenceImageUrl ?? null)}
                            className="relative w-20 h-20 rounded-md overflow-hidden border border-light-outline-variant/60 shrink-0 cursor-zoom-in bg-light-surface-container-low group"
                            title="Click to inspect full uploaded reference photo"
                          >
                            <img
                              src={design.referenceImageUrl}
                              alt={design.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute bottom-0 inset-x-0 bg-black/65 text-[9px] font-semibold text-white text-center py-0.5">
                              View Photo
                            </span>
                          </button>
                        ) : (
                          <div className="w-20 h-20 rounded-md border border-dashed border-amber-400 shrink-0 bg-amber-50 flex flex-col items-center justify-center text-amber-800 px-1 text-center">
                            <span className="material-symbols-outlined text-[18px]">image_not_supported</span>
                            <span className="text-[9px] font-semibold leading-tight mt-0.5">No Photo</span>
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                              {design.lockCode}
                            </span>
                            <span className="font-label text-[11px] text-light-on-surface-variant">
                              {design.source} · {design.occasion}
                            </span>
                          </div>
                          <h3 className="font-headline text-title-lg text-light-on-surface mt-1 truncate">
                            {design.title}
                          </h3>
                          <p className="font-mono text-xs text-light-on-surface-variant mt-0.5 tabular-nums">
                            {design.weightKg} kg · {design.tiers} {design.tiers === 1 ? 'Tier' : 'Tiers'} · {design.shape} · {design.dietaryPreference}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="font-mono text-xl font-bold text-light-primary tabular-nums block">
                          ₹{design.estimatedTotal.toLocaleString('en-IN')}
                        </span>
                        <span className="font-mono text-[11px] text-light-on-surface-variant">
                          Event: {design.eventDate}
                        </span>
                      </div>
                    </div>

                    {/* Exact Colour Formula Bar (with HEX Swatches) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-md border border-light-outline-variant/60 bg-white p-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-7 h-7 rounded-full border-2 border-black/15 shrink-0 shadow-inner"
                            style={{ backgroundColor: design.frostingColorHex || '#FFF4E6' }}
                          />
                          <div className="min-w-0">
                            <span className="font-label text-[10px] uppercase tracking-wider text-light-on-surface-variant block">
                              Outer Frosting Colour
                            </span>
                            <span className="font-mono text-xs font-bold text-light-on-surface uppercase">
                              {design.frostingColorHex || 'Not set'}
                            </span>
                          </div>
                        </div>
                        {design.frostingColorHex && (
                          <button
                            type="button"
                            onClick={() => navigator.clipboard?.writeText(design.frostingColorHex.toUpperCase())}
                            title="Copy Frosting HEX code"
                            className="px-2 py-1 rounded border border-light-outline-variant text-[10px] font-label hover:bg-light-surface-container-low cursor-pointer shrink-0"
                          >
                            Copy
                          </button>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 sm:border-l sm:border-light-outline-variant/50 sm:pl-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-7 h-7 rounded-full border-2 border-black/15 shrink-0 shadow-inner"
                            style={{ backgroundColor: design.accentColorHex || '#C98A1A' }}
                          />
                          <div className="min-w-0">
                            <span className="font-label text-[10px] uppercase tracking-wider text-light-on-surface-variant block">
                              Drip &amp; Piping Accent
                            </span>
                            <span className="font-mono text-xs font-bold text-light-on-surface uppercase">
                              {design.accentColorHex || 'Not set'}
                            </span>
                          </div>
                        </div>
                        {design.accentColorHex && (
                          <button
                            type="button"
                            onClick={() => navigator.clipboard?.writeText(design.accentColorHex.toUpperCase())}
                            title="Copy Accent HEX code"
                            className="px-2 py-1 rounded border border-light-outline-variant text-[10px] font-label hover:bg-light-surface-container-low cursor-pointer shrink-0"
                          >
                            Copy
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Customer & Piped Plaque Box */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-md bg-light-surface-container-low p-3 text-xs">
                      <div>
                        <span className="font-label text-[11px] text-light-on-surface-variant block">
                          Guest &amp; Pre-Booking Slot
                        </span>
                        <span className="font-semibold text-light-on-surface block">
                          {design.customerName || 'Walk-in / Guest'}
                          {design.customerPhone ? ` · ${design.customerPhone}` : ''}
                        </span>
                        <span className="font-mono text-[11px] text-light-on-surface-variant">
                          {design.eventSlot}
                        </span>
                      </div>
                      <div>
                        <span className="font-label text-[11px] text-light-on-surface-variant block">
                          Piped Plaque Inscription ({design.inscriptionStyle})
                        </span>
                        <span className="font-title font-bold text-light-secondary block">
                          &ldquo;{design.inscriptionText}&rdquo;
                        </span>
                      </div>
                    </div>

                    {/* Selected Brands Bill of Materials */}
                    <div>
                      <p className="font-label text-[11px] uppercase tracking-wider text-light-on-surface-variant mb-1.5">
                        Selected Special Materials &amp; Verified Brands ({design.materialsSnapshot.length})
                      </p>
                      <div className="flex flex-col divide-y divide-light-outline-variant/40 rounded-md border border-light-outline-variant/50 px-3 text-xs">
                        {design.materialsSnapshot.map((mat) => (
                          <div key={mat.id} className="py-1.5 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                                style={{ backgroundColor: mat.swatchColor }}
                              />
                              <span className="font-semibold text-light-on-surface truncate">
                                {mat.name}
                              </span>
                              <span className="text-light-secondary font-medium truncate">
                                · {mat.brandName}
                              </span>
                            </div>
                            <span className="font-mono text-[11px] text-light-on-surface-variant shrink-0">
                              {mat.gradeLabel}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {design.chefNotes && (
                      <p className="text-xs text-light-on-surface-variant italic">
                        Chef Notes: &ldquo;{design.chefNotes}&rdquo;
                      </p>
                    )}
                  </div>

                  {/* Card Actions */}
                  <div className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-t border-light-outline-variant/50 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <select
                        value={design.status}
                        onChange={(e) =>
                          updateLockedCakeDesignStatus(
                            design.id,
                            e.target.value as CakeDesignStatus
                          )
                        }
                        aria-label={`Status for ${design.lockCode}`}
                        className="px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-white font-label text-xs text-light-on-surface"
                      >
                        {CAKE_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => setSpecSheetDesign(design)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-light-outline-variant bg-white hover:bg-light-surface-container font-label text-xs text-light-on-surface cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          print
                        </span>
                        <span>Kitchen Spec</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      {design.linkedOrderId ? (
                        <button
                          type="button"
                          onClick={() => setActiveModule('orders')}
                          className="px-3.5 py-1.5 rounded-full bg-emerald-100 text-emerald-800 font-mono text-xs font-bold cursor-pointer"
                        >
                          Order #{design.linkedOrderId} →
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            const created = pushLockedCakeToOrder(design.id);
                            if (created) {
                              setActiveModule('orders');
                            }
                          }}
                          className="px-3.5 py-1.5 rounded-full bg-light-primary text-light-on-primary font-label text-xs hover:bg-light-primary-container cursor-pointer"
                        >
                          Push to Kitchen &amp; POS
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => deleteLockedCakeDesign(design.id)}
                        aria-label={`Delete ${design.lockCode}`}
                        className="p-1.5 text-light-outline hover:text-light-error cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-base" aria-hidden="true">
                          delete
                        </span>
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ADMIN-MARKED STOREFRONT CAKE EXAMPLES */}
      {tab === 'examples' && (
        <div className="flex flex-col gap-gutter-md">
          <div className="rounded-lg bg-light-surface-container-low p-gutter-lg border border-light-outline-variant/60 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-title text-title-md text-light-on-surface">
                Storefront Cake Design Examples &amp; Admin-Marked Signatures
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                Mark top cake photos as &ldquo;Admin Marked&rdquo; so customers visiting the Storefront Homepage or Cake Studio can load your best designs in one tap.
              </p>
            </div>
            <button
              type="button"
              onClick={openAddExample}
              className="px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
            >
              + New Cake Example
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-lg">
            {cakeExamples.map((ex) => (
              <article
                key={ex.id}
                className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="aspect-[4/3] w-full bg-light-surface-container-low relative overflow-hidden">
                    {ex.imageUrl ? (
                      <img
                        src={ex.imageUrl}
                        alt={ex.title}
                        referrerPolicy="no-referrer"
                        className={`w-full h-full object-cover ${ex.active ? '' : 'opacity-45 grayscale'}`}
                      />
                    ) : null}
                  </div>
                  <div className="p-gutter-lg flex flex-col gap-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-label text-[11px] text-light-secondary truncate">
                          {ex.occasion} · {ex.weightKg} kg · {ex.tiers}{' '}
                          {ex.tiers === 1 ? 'Tier' : 'Tiers'} · {ex.shape}
                        </p>
                        <h3 className="font-title text-title-md text-light-on-surface mt-0.5">
                          {ex.title}
                        </h3>
                      </div>
                      <span className="font-mono text-title-md font-bold text-light-primary tabular-nums shrink-0">
                        ₹{ex.baseEstimateInr.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <p className="font-body text-xs text-light-on-surface-variant line-clamp-2">
                      {ex.tagline}
                    </p>
                    <p className="font-label text-[11px] text-light-on-surface mt-1">
                      Default Plaque: &ldquo;{ex.defaultInscription}&rdquo;
                      {ex.chefBadge ? ` · ${ex.chefBadge}` : ''}
                    </p>
                  </div>
                </div>

                <div className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-t border-light-outline-variant/40 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleCakeExampleFeatured(ex.id)}
                      className={`px-3 py-1 rounded-full font-label text-xs cursor-pointer ${
                        ex.featuredByAdmin
                          ? 'bg-warning-container text-on-warning-container font-semibold'
                          : 'bg-white border border-light-outline-variant text-light-on-surface-variant'
                      }`}
                    >
                      {ex.featuredByAdmin ? '★ Admin Marked' : 'Mark Signature'}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleCakeExampleActive(ex.id)}
                      className={`px-3 py-1 rounded-full font-label text-xs cursor-pointer ${
                        ex.active
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-light-error-container text-light-on-error-container'
                      }`}
                    >
                      {ex.active ? 'Live' : 'Hidden'}
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditExample(ex)}
                      className="text-xs font-label font-semibold text-light-primary hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteCakeExample(ex.id)}
                      className="text-xs font-label text-light-error hover:underline cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: MATERIALS & LUXURY BRANDS CATALOG */}
      {tab === 'materials' && (
        <div className="flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCatFilter('all')}
              className={`px-3.5 py-1.5 rounded-full font-label text-label-sm cursor-pointer ${
                catFilter === 'all'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'bg-light-surface-container-low text-light-on-surface-variant'
              }`}
            >
              All Categories ({cakeMaterials.length})
            </button>
            {(Object.keys(CATEGORY_LABELS) as CakeMaterialCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFilter(cat)}
                className={`px-3.5 py-1.5 rounded-full font-label text-label-sm cursor-pointer ${
                  catFilter === cat
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface-container-low text-light-on-surface-variant'
                }`}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
            {filteredMaterials.map((mat) => (
              <article
                key={mat.id}
                className={`rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-light-outline-variant/60 flex flex-col justify-between gap-3 ${
                  mat.available ? '' : 'opacity-65'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-5 h-5 rounded-full border border-black/15 shrink-0"
                        style={{ backgroundColor: mat.swatchColor }}
                      />
                      <span className="font-label text-[11px] uppercase tracking-wider text-light-secondary truncate">
                        {CATEGORY_LABELS[mat.category]}
                      </span>
                    </div>
                    <span className="font-mono text-xs font-bold text-light-primary shrink-0">
                      {mat.priceDelta > 0 ? `+₹${mat.priceDelta}` : 'Included'}
                    </span>
                  </div>

                  <h3 className="font-title text-title-md text-light-on-surface mt-2">
                    {mat.name}
                  </h3>
                  <p className="font-label text-xs text-light-secondary mt-0.5">
                    Brand: {mat.brandName}
                  </p>
                  <p className="font-body text-xs text-light-on-surface-variant mt-1">
                    {mat.originNote} · {mat.purityTag}
                  </p>
                  <p className="font-body text-xs text-light-on-surface-variant mt-2 line-clamp-2">
                    {mat.description}
                  </p>
                </div>

                <div className="pt-3 border-t border-light-outline-variant/40 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => toggleCakeMaterialAvailable(mat.id)}
                    className={`px-3 py-1 rounded-full text-[11px] font-label font-semibold cursor-pointer ${
                      mat.available
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-light-error-container text-light-on-error-container'
                    }`}
                  >
                    {mat.available ? 'Active on Storefront' : 'Hidden'}
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditMaterial(mat)}
                      className="text-xs font-label font-semibold text-light-primary hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteCakeMaterial(mat.id)}
                      className="text-xs font-label text-light-error hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: CUSTOM CAKE PRICING & RATE CARD MANAGER */}
      {tab === 'pricing' && (
        <CakePricingAdminCard
          config={settings.cakePricingConfig}
          tierWeightRules={activeWeightRules}
          onSave={(nextConfig) => {
            updateSettings({
              ...settings,
              cakePricingConfig: nextConfig,
            });
            showToast('Custom Cake Rate Card saved & synced live!');
          }}
        />
      )}

      {/* TAB 5: ADMIN COUNTER BESPOKE CAKE DESIGNER */}
      {tab === 'studio' && (
        <CakeDesignStudio
          mode="admin"
          theme={settings.theme}
          materials={cakeMaterials}
          examples={cakeExamples}
          defaultMediaProvider={settings.defaultMediaProvider}
          tierWeightRules={settings.cakeTierWeightRules}
          pricingConfig={settings.cakePricingConfig}
          isStoreOpen
          onLockDesign={(design) => {
            saveLockedCakeDesign(design);
          }}
          onPushToOrder={(design) => {
            const created = pushLockedCakeToOrder(design.id);
            if (created) {
              setActiveModule('orders');
            }
          }}
          onNotify={showToast}
        />
      )}

      {/* Add / Edit Cake Material Brand Modal */}
      {showMatModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Cake Ingredient & Luxury Brand Editor"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/45 overflow-y-auto"
        >
          <div className="w-full max-w-lg my-auto rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-xl overflow-hidden">
            <div className="px-gutter-xl py-gutter-lg bg-light-surface-container-low border-b border-light-outline-variant/60 flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                {editingMat ? 'Edit Cake Material & Brand' : 'Add Cake Material & Brand'}
              </h2>
              <button type="button" onClick={() => setShowMatModal(false)} className="cursor-pointer">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleSaveMaterial} className="p-gutter-xl flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-[11px] mb-1">Category *</label>
                  <select
                    value={matCategory}
                    onChange={(e) => setMatCategory(e.target.value as CakeMaterialCategory)}
                    className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
                  >
                    {(Object.keys(CATEGORY_LABELS) as CakeMaterialCategory[]).map((c) => (
                      <option key={c} value={c}>
                        {CATEGORY_LABELS[c]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-label text-[11px] mb-1">Price Add-on (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={matPriceDelta}
                    onChange={(e) => setMatPriceDelta(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white font-mono text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-label text-[11px] mb-1">Material Name *</label>
                <input
                  type="text"
                  required
                  value={matName}
                  onChange={(e) => setMatName(e.target.value)}
                  placeholder="e.g. Valrhona Hazelnut Praline Crunch"
                  className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-sm"
                />
              </div>

              <div>
                <label className="block font-label text-[11px] mb-1">Verified Brand Name *</label>
                <input
                  type="text"
                  required
                  value={matBrandName}
                  onChange={(e) => setMatBrandName(e.target.value)}
                  placeholder="e.g. Callebaut 54.5% / Swarna Crafts 24K"
                  className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-[11px] mb-1">Origin / Source Note</label>
                  <input
                    type="text"
                    value={matOriginNote}
                    onChange={(e) => setMatOriginNote(e.target.value)}
                    placeholder="e.g. Belgium · Pure Cocoa Butter"
                    className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block font-label text-[11px] mb-1">Grade Label</label>
                  <input
                    type="text"
                    value={matGradeLabel}
                    onChange={(e) => setMatGradeLabel(e.target.value)}
                    placeholder="e.g. Grand Cru"
                    className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 items-end">
                <div className="col-span-2">
                  <label className="block font-label text-[11px] mb-1">Purity / Dietary Tag</label>
                  <input
                    type="text"
                    value={matPurityTag}
                    onChange={(e) => setMatPurityTag(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block font-label text-[11px] mb-1">Swatch Colour</label>
                  <input
                    type="color"
                    value={matSwatchColor}
                    onChange={(e) => setMatSwatchColor(e.target.value)}
                    className="w-full h-9 rounded-md border border-light-outline-variant bg-white cursor-pointer"
                  />
                </div>
              </div>

              <div>
                <label className="block font-label text-[11px] mb-1">Chef Description</label>
                <textarea
                  rows={2}
                  value={matDescription}
                  onChange={(e) => setMatDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-label cursor-pointer">
                <input
                  type="checkbox"
                  checked={matAvailable}
                  onChange={(e) => setMatAvailable(e.target.checked)}
                  className="w-4 h-4 accent-light-primary"
                />
                <span>Available for customers on Website Cake Studio</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowMatModal(false)}
                  className="px-4 py-2 font-label text-label-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
                >
                  Save Material Brand
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Kitchen Spec Sheet Printable Modal */}
      {specSheetDesign && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Kitchen Spec Sheet ${specSheetDesign.lockCode}`}
          onClick={() => setSpecSheetDesign(null)}
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-xl bg-white p-6 shadow-2xl flex flex-col gap-4"
          >
            <div className="flex items-start justify-between border-b border-gray-200 pb-3">
              <div>
                <p className="font-mono text-xs font-bold text-emerald-700">
                  KITCHEN PRODUCTION SPEC · {specSheetDesign.lockCode}
                </p>
                <h2 className="font-headline text-xl font-bold text-gray-900">
                  {specSheetDesign.title}
                </h2>
                <p className="text-xs text-gray-600">
                  Event: {specSheetDesign.eventDate} ({specSheetDesign.eventSlot}) · {specSheetDesign.weightKg} kg · {specSheetDesign.tiers} Tiers · {specSheetDesign.shape}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSpecSheetDesign(null)}
                className="text-gray-500 hover:text-gray-900 cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {specSheetDesign.referenceImageUrl && (
              <img
                src={specSheetDesign.referenceImageUrl}
                alt={specSheetDesign.title}
                referrerPolicy="no-referrer"
                className="w-full max-h-60 object-contain rounded-lg bg-amber-50/40 border border-gray-200"
              />
            )}

            <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-8 h-8 rounded-full border-2 border-black/15 shrink-0"
                  style={{ backgroundColor: specSheetDesign.frostingColorHex || '#FFF4E6' }}
                />
                <div>
                  <p className="text-[10px] font-bold uppercase text-gray-500">Outer Frosting</p>
                  <p className="font-mono font-bold text-gray-900 uppercase">
                    {specSheetDesign.frostingColorHex || 'Not set'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <span
                  className="w-8 h-8 rounded-full border-2 border-black/15 shrink-0"
                  style={{ backgroundColor: specSheetDesign.accentColorHex || '#C98A1A' }}
                />
                <div>
                  <p className="text-[10px] font-bold uppercase text-gray-500">Drip &amp; Piping</p>
                  <p className="font-mono font-bold text-gray-900 uppercase">
                    {specSheetDesign.accentColorHex || 'Not set'}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-lg bg-amber-50/70 border border-amber-200 p-3">
              <p className="text-[11px] font-bold uppercase text-amber-900">
                Piped Chocolate Plaque ({specSheetDesign.inscriptionStyle})
              </p>
              <p className="text-lg font-bold text-gray-900 mt-0.5">
                &ldquo;{specSheetDesign.inscriptionText}&rdquo;
              </p>
            </div>

            <div className="divide-y divide-gray-200 border border-gray-200 rounded-lg px-3 text-xs">
              {specSheetDesign.materialsSnapshot.map((m) => (
                <div key={m.id} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-gray-900">{m.name}</p>
                    <p className="text-rose-800 font-medium">
                      {m.brandName} · {m.originNote}
                    </p>
                  </div>
                  <span className="font-mono text-gray-600 shrink-0">{m.gradeLabel}</span>
                </div>
              ))}
            </div>

            {specSheetDesign.chefNotes && (
              <p className="text-xs text-gray-700 bg-gray-50 p-2.5 rounded border border-gray-200">
                <strong>Chef Notes:</strong> {specSheetDesign.chefNotes}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSpecSheetDesign(null)}
                className="px-4 py-2 rounded-full border border-gray-300 text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-5 py-2 rounded-full bg-light-primary text-white text-xs font-semibold cursor-pointer"
              >
                Print Kitchen Sheet
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Storefront Cake Design Example Modal */}
      {showExModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Storefront Cake Example Editor"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/45 overflow-y-auto"
        >
          <div className="w-full max-w-xl my-auto max-h-[92vh] flex flex-col rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-xl overflow-hidden">
            <div className="px-gutter-xl py-gutter-lg bg-light-surface-container-low border-b border-light-outline-variant/60 flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                {editingEx ? 'Edit Cake Example' : 'Add Admin-Marked Cake Example'}
              </h2>
              <button type="button" onClick={() => setShowExModal(false)} className="cursor-pointer">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveExample} className="p-gutter-xl flex flex-col gap-3 overflow-y-auto">
              <input
                ref={exFileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleUploadExamplePhoto}
                className="hidden"
              />

              <div className="flex flex-wrap items-center gap-3">
                <div className="w-28 aspect-[4/3] rounded-md overflow-hidden border border-light-outline-variant bg-light-surface-container-low shrink-0">
                  {exImageUrl ? (
                    <img src={exImageUrl} alt="Cake preview" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  ) : null}
                </div>
                <div className="flex-1 min-w-[200px] flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={uploadingExPhoto}
                    onClick={() => exFileRef.current?.click()}
                    className="self-start px-3.5 py-1.5 rounded-full bg-light-primary text-light-on-primary font-label text-xs cursor-pointer"
                  >
                    {uploadingExPhoto ? 'Optimizing...' : 'Upload Cake Photo (PNG/JPEG)'}
                  </button>
                  <ImageUrlInputBar
                    compact
                    placeholder="Or paste cake image URL (Cloudinary / R2 / ImageKit)..."
                    initialValue={exImageUrl && !exImageUrl.startsWith('data:') ? exImageUrl : ''}
                    onApply={(url, provider) => {
                      setExImageUrl(url);
                      showToast(`Cake photo URL applied (${provider})`);
                    }}
                    onError={(msg) => showToast(msg)}
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {EXAMPLE_PRESET_IMAGES.map((preset) => (
                      <button
                        key={preset.url}
                        type="button"
                        onClick={() => setExImageUrl(preset.url)}
                        className={`px-2 py-0.5 rounded text-[10px] font-label border cursor-pointer ${
                          exImageUrl === preset.url
                            ? 'bg-light-secondary text-light-on-secondary border-light-secondary'
                            : 'bg-white border-light-outline-variant text-light-on-surface-variant'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-[11px] mb-1">Example Title *</label>
                  <input
                    type="text"
                    required
                    value={exTitle}
                    onChange={(e) => setExTitle(e.target.value)}
                    placeholder="e.g. Royal Crown Pastel Birthday Tier"
                    className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-sm"
                  />
                </div>
                <div>
                  <label className="block font-label text-[11px] mb-1">Occasion *</label>
                  <select
                    value={exOccasion}
                    onChange={(e) => setExOccasion(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
                  >
                    <option value="Birthday Celebration">Birthday Celebration</option>
                    <option value="Wedding Anniversary">Wedding Anniversary</option>
                    <option value="Engagement / Sangeet">Engagement / Sangeet</option>
                    <option value="Baby Shower & Welcome">Baby Shower &amp; Welcome</option>
                    <option value="Corporate Milestone">Corporate Milestone</option>
                    <option value="Custom Theme Party">Custom Theme Party</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-label text-[11px] mb-1">Chef Description / Tagline</label>
                <input
                  type="text"
                  value={exTagline}
                  onChange={(e) => setExTagline(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
                />
              </div>

              <div className="grid grid-cols-4 gap-2.5">
                <div>
                  <label className="block font-label text-[11px] mb-1">Weight (kg)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    value={exWeightKg}
                    onChange={(e) => setExWeightKg(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-md border border-light-outline-variant bg-white font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block font-label text-[11px] mb-1">Tiers</label>
                  <select
                    value={exTiers}
                    onChange={(e) => setExTiers(Number(e.target.value) as 1 | 2 | 3)}
                    className="w-full px-2.5 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
                  >
                    <option value={1}>1 Tier</option>
                    <option value={2}>2 Tiers</option>
                    <option value={3}>3 Tiers</option>
                  </select>
                </div>
                <div>
                  <label className="block font-label text-[11px] mb-1">Shape</label>
                  <select
                    value={exShape}
                    onChange={(e) => setExShape(e.target.value as CakeDesignExample['shape'])}
                    className="w-full px-2.5 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
                  >
                    <option value="Round">Round</option>
                    <option value="Square">Square</option>
                    <option value="Heart">Heart</option>
                    <option value="Hexagon">Hexagon</option>
                  </select>
                </div>
                <div>
                  <label className="block font-label text-[11px] mb-1">Estimate (₹)</label>
                  <input
                    type="number"
                    min={499}
                    value={exEstimate}
                    onChange={(e) => setExEstimate(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-md border border-light-outline-variant bg-white font-mono text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-label text-[11px] mb-1">Recommended Base</label>
                  <select
                    value={exBaseId}
                    onChange={(e) => setExBaseId(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
                  >
                    {cakeMaterials
                      .filter((m) => m.category === 'base')
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block font-label text-[11px] mb-1">Recommended Filling</label>
                  <select
                    value={exFillId}
                    onChange={(e) => setExFillId(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
                  >
                    {cakeMaterials
                      .filter((m) => m.category === 'filling')
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block font-label text-[11px] mb-1">Recommended Frosting</label>
                  <select
                    value={exFrostId}
                    onChange={(e) => setExFrostId(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
                  >
                    {cakeMaterials
                      .filter((m) => m.category === 'frosting')
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end">
                <div className="sm:col-span-2">
                  <label className="block font-label text-[11px] mb-1">Default Piped Plaque</label>
                  <input
                    type="text"
                    value={exInscription}
                    onChange={(e) => setExInscription(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block font-label text-[11px] mb-1">Frosting Colour</label>
                  <input
                    type="color"
                    value={exFrostHex}
                    onChange={(e) => setExFrostHex(e.target.value)}
                    className="w-full h-9 rounded-md border border-light-outline-variant bg-white cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block font-label text-[11px] mb-1">Accent Colour</label>
                  <input
                    type="color"
                    value={exAccentHex}
                    onChange={(e) => setExAccentHex(e.target.value)}
                    className="w-full h-9 rounded-md border border-light-outline-variant bg-white cursor-pointer"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block font-label text-[11px] mb-1">Chef / Admin Badge Text</label>
                  <input
                    type="text"
                    value={exChefBadge}
                    onChange={(e) => setExChefBadge(e.target.value)}
                    placeholder="e.g. Admin Marked Top Pick"
                    className="w-full px-3 py-2 rounded-md border border-light-outline-variant bg-white text-xs"
                  />
                </div>
                <div className="flex flex-wrap gap-4 pt-4">
                  <label className="inline-flex items-center gap-2 text-xs font-label cursor-pointer">
                    <input
                      type="checkbox"
                      checked={exFeatured}
                      onChange={(e) => setExFeatured(e.target.checked)}
                      className="w-4 h-4 accent-light-primary"
                    />
                    <span>Admin Marked Showcase</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-label cursor-pointer">
                    <input
                      type="checkbox"
                      checked={exActive}
                      onChange={(e) => setExActive(e.target.checked)}
                      className="w-4 h-4 accent-light-primary"
                    />
                    <span>Live on Storefront</span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowExModal(false)}
                  className="px-4 py-2 font-label text-label-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
                >
                  Save Cake Example
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Photo Zoom Lightbox */}
      {zoomPhotoUrl && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setZoomPhotoUrl(null)}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <img
            src={zoomPhotoUrl}
            alt="Zoomed cake reference"
            referrerPolicy="no-referrer"
            className="max-w-2xl max-h-[82vh] rounded-2xl bg-white p-2 object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
