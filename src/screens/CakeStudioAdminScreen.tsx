import React, { useMemo, useState } from 'react';
import { CakeDesignStudio } from '../components/cake/CakeDesignStudio';
import { useOms } from '../context/OmsContext';
import {
  CakeDesignStatus,
  CakeMaterialCategory,
  CakeMaterialItem,
  LockedCakeDesign,
} from '../types/oms';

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

export function CakeStudioAdminScreen() {
  const {
    cakeMaterials,
    lockedCakeDesigns,
    settings,
    addCakeMaterial,
    updateCakeMaterial,
    deleteCakeMaterial,
    toggleCakeMaterialAvailable,
    saveLockedCakeDesign,
    updateLockedCakeDesignStatus,
    deleteLockedCakeDesign,
    pushLockedCakeToOrder,
    refreshSubmittedCakeDesigns,
    setActiveModule,
    showToast,
  } = useOms();

  const [tab, setTab] = useState<'blueprints' | 'materials' | 'studio'>('blueprints');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [catFilter, setCatFilter] = useState<'all' | CakeMaterialCategory>('all');
  const [refreshing, setRefreshing] = useState(false);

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

      {/* Mode Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-light-outline-variant/50 pb-3">
        {[
          {
            id: 'blueprints' as const,
            label: `Locked Customer Designs (${lockedCakeDesigns.length})`,
          },
          {
            id: 'materials' as const,
            label: `Brands & Decoration Materials (${cakeMaterials.length})`,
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
                            className="w-20 h-20 rounded-md overflow-hidden border border-light-outline-variant/60 shrink-0 cursor-zoom-in bg-light-surface-container-low"
                            title="Click to inspect full uploaded reference photo"
                          >
                            <img
                              src={design.referenceImageUrl}
                              alt={design.title}
                              className="w-full h-full object-cover"
                            />
                          </button>
                        ) : (
                          <div className="w-20 h-20 rounded-md border border-light-outline-variant/60 shrink-0 bg-light-surface-container-low flex flex-col items-center justify-center text-light-primary">
                            <span className="material-symbols-outlined">cake</span>
                            <span className="text-[10px] font-mono mt-0.5">{design.tiers}T</span>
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

      {/* TAB 2: MATERIALS & LUXURY BRANDS CATALOG */}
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

      {/* TAB 3: ADMIN COUNTER BESPOKE CAKE DESIGNER */}
      {tab === 'studio' && (
        <CakeDesignStudio
          mode="admin"
          theme={settings.theme}
          materials={cakeMaterials}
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
                className="w-full max-h-60 object-contain rounded-lg bg-amber-50/40 border border-gray-200"
              />
            )}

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
            className="max-w-2xl max-h-[82vh] rounded-2xl bg-white p-2 object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
