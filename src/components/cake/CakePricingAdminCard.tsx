import { useEffect, useMemo, useState } from 'react';
import { Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import type { CakePricingConfig, CakeTierWeightRules } from '../../types/oms';
import {
  CROWN_TOPPER_OPTIONS,
  DRIP_STYLE_PRO_OPTIONS,
  SURFACE_FINISH_PRO_OPTIONS,
  TOPPING_CATALOG_3D,
} from './cake3dTypes';
import {
  DEFAULT_CAKE_PRICING_CONFIG,
  normalizeCakePricingConfig,
} from '../../utils/cakePricing';
import { formatCakeKg } from '../../utils/cakeWeightRules';

type RateCardTab = 'flavors' | 'structure' | 'finishes' | 'toppings';

interface CakePricingAdminCardProps {
  config?: Partial<CakePricingConfig>;
  tierWeightRules: CakeTierWeightRules;
  onSave: (next: CakePricingConfig) => void;
}

export function CakePricingAdminCard({
  config,
  tierWeightRules,
  onSave,
}: CakePricingAdminCardProps) {
  const normalizedIncoming = useMemo(() => normalizeCakePricingConfig(config), [config]);
  const [draft, setDraft] = useState<CakePricingConfig>(normalizedIncoming);
  const [subTab, setSubTab] = useState<RateCardTab>('flavors');
  const [newFlavorName, setNewFlavorName] = useState('');
  const [newFlavorRate, setNewFlavorRate] = useState('1150');

  useEffect(() => {
    setDraft(normalizedIncoming);
  }, [normalizedIncoming]);

  const isDirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(normalizedIncoming),
    [draft, normalizedIncoming]
  );

  const handleFlavorChange = (id: string, field: 'name' | 'ratePerKg' | 'active', value: string | number | boolean) => {
    setDraft((prev) => ({
      ...prev,
      flavors: prev.flavors.map((f) =>
        f.id === id ? { ...f, [field]: value } : f
      ),
    }));
  };

  const handleAddFlavor = () => {
    const cleanName = newFlavorName.trim();
    if (!cleanName) return;
    const rate = Math.max(0, Math.round(Number(newFlavorRate) || 1000));
    const slug = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32);
    const id = `${slug || 'flavor'}-${Date.now().toString(36).slice(-4)}`;
    setDraft((prev) => ({
      ...prev,
      flavors: [...prev.flavors, { id, name: cleanName, ratePerKg: rate, active: true }],
    }));
    setNewFlavorName('');
    setNewFlavorRate('1150');
  };

  const handleRemoveFlavor = (id: string) => {
    setDraft((prev) => {
      if (prev.flavors.length <= 1) return prev;
      return {
        ...prev,
        flavors: prev.flavors.filter((f) => f.id !== id),
      };
    });
  };

  const handleSave = () => {
    const clean = normalizeCakePricingConfig(draft);
    setDraft(clean);
    onSave(clean);
  };

  const handleReset = () => {
    const clean = normalizeCakePricingConfig(DEFAULT_CAKE_PRICING_CONFIG);
    setDraft(clean);
    onSave(clean);
  };

  const activeFlavorCount = draft.flavors.filter((f) => f.active !== false).length;

  return (
    <section
      aria-label="Custom Cake Pricing & Rate Card Control"
      className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/70 p-gutter-lg flex flex-col gap-4 shadow-xs"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-title text-title-md text-light-primary">
              Custom Cake Pricing &amp; Rate Card
            </h2>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-mono text-[11px] font-semibold">
              {activeFlavorCount} Flavors · 2T +₹{draft.tier2Fee} · 3T +₹{draft.tier3Fee} · Shape +₹{draft.customShapeFee}
            </span>
          </div>
          <p className="font-body text-xs text-light-on-surface-variant mt-1">
            Live-synced to the 3D Cake Studio calculator, Cart, POS Orders, and A4 PDF receipts. Zero hardcoded prices.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-light-outline-variant font-label text-xs text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>
          <button
            type="button"
            disabled={!isDirty}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-light-primary text-light-on-primary disabled:opacity-50 font-label text-xs font-semibold hover:bg-light-primary-container cursor-pointer whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Rate Card</span>
          </button>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-light-outline-variant/50 pb-2.5">
        {(
          [
            { id: 'flavors', label: `Base Flavors (${draft.flavors.length})` },
            { id: 'structure', label: 'Tiers & Shapes' },
            { id: 'finishes', label: 'Finishes & Drips' },
            { id: 'toppings', label: 'Toppings & Extras (15)' },
          ] as Array<{ id: RateCardTab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-3 py-1.5 rounded-full font-label text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              subTab === t.id
                ? 'bg-light-primary text-light-on-primary'
                : 'bg-light-surface-container-low text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. BASE FLAVORS (PER KG) */}
      {subTab === 'flavors' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {draft.flavors.map((flavor) => (
              <div
                key={flavor.id}
                className={`flex items-center gap-2 p-2.5 rounded-lg border border-light-outline-variant/60 bg-white ${
                  flavor.active === false ? 'opacity-60' : ''
                }`}
              >
                <input
                  type="checkbox"
                  checked={flavor.active !== false}
                  onChange={(e) => handleFlavorChange(flavor.id, 'active', e.target.checked)}
                  aria-label={`Enable ${flavor.name}`}
                  className="w-4 h-4 accent-[#411902] shrink-0 cursor-pointer"
                />
                <input
                  type="text"
                  value={flavor.name}
                  onChange={(e) => handleFlavorChange(flavor.id, 'name', e.target.value)}
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md border border-light-outline-variant/60 text-xs font-semibold text-light-on-surface"
                />
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-xs font-mono text-light-on-surface-variant">₹</span>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    value={flavor.ratePerKg}
                    onChange={(e) =>
                      handleFlavorChange(
                        flavor.id,
                        'ratePerKg',
                        Math.max(0, Math.round(Number(e.target.value) || 0))
                      )
                    }
                    className="w-20 px-2 py-1.5 rounded-md border border-light-outline-variant/60 font-mono text-xs font-bold text-light-primary tabular-nums"
                  />
                  <span className="text-[11px] text-light-on-surface-variant">/kg</span>
                </div>
                <button
                  type="button"
                  disabled={draft.flavors.length <= 1}
                  onClick={() => handleRemoveFlavor(flavor.id)}
                  title="Remove flavor"
                  aria-label={`Remove ${flavor.name}`}
                  className="p-1.5 rounded-md text-light-error hover:bg-red-50 disabled:opacity-30 shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-light-outline-variant/40">
            <input
              type="text"
              value={newFlavorName}
              onChange={(e) => setNewFlavorName(e.target.value)}
              placeholder="New flavor name (e.g., Mango Passionfruit)"
              className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-xs text-light-on-surface"
            />
            <div className="flex items-center gap-1">
              <span className="text-xs font-mono text-light-on-surface-variant">₹</span>
              <input
                type="number"
                min="0"
                step="50"
                value={newFlavorRate}
                onChange={(e) => setNewFlavorRate(e.target.value)}
                className="w-24 px-2.5 py-2 rounded-lg border border-light-outline-variant bg-white font-mono text-xs font-bold tabular-nums"
              />
              <span className="text-xs text-light-on-surface-variant">/kg</span>
            </div>
            <button
              type="button"
              onClick={handleAddFlavor}
              disabled={!newFlavorName.trim()}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-light-secondary text-light-on-secondary disabled:opacity-45 font-label text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Flavor</span>
            </button>
          </div>
        </div>
      )}

      {/* 2. TIER & SHAPE STRUCTURAL CHARGES */}
      {subTab === 'structure' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3 rounded-lg border border-light-outline-variant/60 bg-light-surface-container-low/60 flex flex-col justify-between gap-2">
            <div>
              <p className="font-label text-xs font-bold text-light-primary">1 Tier Cake</p>
              <p className="text-[11px] text-light-on-surface-variant">0.5 kg+ · Standard base</p>
            </div>
            <p className="font-mono text-sm font-bold text-emerald-700">₹0 (Included)</p>
          </div>

          <label className="p-3 rounded-lg border border-light-outline-variant/60 bg-white flex flex-col justify-between gap-2">
            <div>
              <p className="font-label text-xs font-bold text-light-primary">2 Tiers Structure</p>
              <p className="text-[11px] text-light-on-surface-variant">
                Min {formatCakeKg(tierWeightRules.minWeight2TierKg)} kg · Support dowels
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-mono text-light-on-surface-variant">+₹</span>
              <input
                type="number"
                min="0"
                step="50"
                value={draft.tier2Fee}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    tier2Fee: Math.max(0, Math.round(Number(e.target.value) || 0)),
                  }))
                }
                className="w-full px-2.5 py-1.5 rounded-md border border-light-outline-variant font-mono text-sm font-bold text-light-primary tabular-nums"
              />
            </div>
          </label>

          <label className="p-3 rounded-lg border border-light-outline-variant/60 bg-white flex flex-col justify-between gap-2">
            <div>
              <p className="font-label text-xs font-bold text-light-primary">3 Tiers Structure</p>
              <p className="text-[11px] text-light-on-surface-variant">
                Min {formatCakeKg(tierWeightRules.minWeight3TierKg)} kg · Grand stacking
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-mono text-light-on-surface-variant">+₹</span>
              <input
                type="number"
                min="0"
                step="50"
                value={draft.tier3Fee}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    tier3Fee: Math.max(0, Math.round(Number(e.target.value) || 0)),
                  }))
                }
                className="w-full px-2.5 py-1.5 rounded-md border border-light-outline-variant font-mono text-sm font-bold text-light-primary tabular-nums"
              />
            </div>
          </label>

          <label className="p-3 rounded-lg border border-light-outline-variant/60 bg-white flex flex-col justify-between gap-2">
            <div>
              <p className="font-label text-xs font-bold text-light-primary">Custom Silhouette</p>
              <p className="text-[11px] text-light-on-surface-variant">
                Heart / Hexagon / Square (Round ₹0)
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-mono text-light-on-surface-variant">+₹</span>
              <input
                type="number"
                min="0"
                step="25"
                value={draft.customShapeFee}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    customShapeFee: Math.max(0, Math.round(Number(e.target.value) || 0)),
                  }))
                }
                className="w-full px-2.5 py-1.5 rounded-md border border-light-outline-variant font-mono text-sm font-bold text-light-primary tabular-nums"
              />
            </div>
          </label>
        </div>
      )}

      {/* 3. SURFACE FINISHES & DRIP GLAZES */}
      {subTab === 'finishes' && (
        <div className="space-y-4">
          <div>
            <h3 className="font-label text-xs font-bold text-light-primary mb-2">
              Surface Finishes (Flat ₹ Add-on)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {SURFACE_FINISH_PRO_OPTIONS.map((fin) => (
                <label
                  key={fin.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-light-outline-variant/60 bg-white"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-light-on-surface truncate">
                      {fin.shortLabel}
                    </p>
                    <p className="text-[10.5px] text-light-on-surface-variant truncate">{fin.desc}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-xs font-mono text-light-on-surface-variant">₹</span>
                    <input
                      type="number"
                      min="0"
                      step="25"
                      value={draft.finishFees[fin.id] ?? 0}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          finishFees: {
                            ...prev.finishFees,
                            [fin.id]: Math.max(0, Math.round(Number(e.target.value) || 0)),
                          },
                        }))
                      }
                      className="w-20 px-2 py-1 rounded-md border border-light-outline-variant font-mono text-xs font-bold text-light-primary tabular-nums"
                    />
                  </div>
                </label>
              ))}
            </div>
          </div>

          <div>
            <h3 className="font-label text-xs font-bold text-light-primary mb-2">
              Drip &amp; Glaze Charges (Flat ₹ Add-on)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {DRIP_STYLE_PRO_OPTIONS.map((drip) => (
                <label
                  key={drip.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-light-outline-variant/60 bg-white"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-4 h-4 rounded-full border border-black/15 shrink-0"
                      style={{ background: drip.swatch }}
                    />
                    <span className="text-xs font-semibold text-light-on-surface truncate">
                      {drip.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-xs font-mono text-light-on-surface-variant">₹</span>
                    <input
                      type="number"
                      min="0"
                      step="25"
                      value={draft.dripFees[drip.id] ?? 0}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          dripFees: {
                            ...prev.dripFees,
                            [drip.id]: Math.max(0, Math.round(Number(e.target.value) || 0)),
                          },
                        }))
                      }
                      className="w-16 px-2 py-1 rounded-md border border-light-outline-variant font-mono text-xs font-bold text-light-primary tabular-nums"
                    />
                  </div>
                </label>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 4. 3D GARNISHES, CROWN TOPPERS & EXTRAS */}
      {subTab === 'toppings' && (
        <div className="space-y-4">
          <div>
            <h3 className="font-label text-xs font-bold text-light-primary mb-2">
              15 3D Garnishes &amp; Toppings (Per Piece / Placement in ₹)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {TOPPING_CATALOG_3D.map((item) => (
                <label
                  key={item.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-light-outline-variant/60 bg-white"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                      style={{ backgroundColor: item.swatch }}
                    />
                    <span className="text-xs font-semibold text-light-on-surface truncate">
                      {item.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-xs font-mono text-light-on-surface-variant">₹</span>
                    <input
                      type="number"
                      min="0"
                      step="5"
                      value={draft.toppingUnitRates[item.id] ?? item.price}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          toppingUnitRates: {
                            ...prev.toppingUnitRates,
                            [item.id]: Math.max(0, Math.round(Number(e.target.value) || 0)),
                          },
                        }))
                      }
                      className="w-16 px-2 py-1 rounded-md border border-light-outline-variant font-mono text-xs font-bold text-light-primary tabular-nums"
                    />
                    <span className="text-[10.5px] text-light-on-surface-variant">/pc</span>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-light-outline-variant/40">
            <div>
              <h3 className="font-label text-xs font-bold text-light-primary mb-2">
                Grand Crown Toppers (Flat ₹)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {CROWN_TOPPER_OPTIONS.filter((c) => c.id !== 'none').map((opt) => (
                  <label
                    key={opt.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-light-outline-variant/60 bg-white"
                  >
                    <span className="text-xs font-semibold text-light-on-surface truncate">
                      {opt.label}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-xs font-mono text-light-on-surface-variant">₹</span>
                      <input
                        type="number"
                        min="0"
                        step="10"
                        value={draft.crownTopperFees[opt.id] ?? opt.price}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            crownTopperFees: {
                              ...prev.crownTopperFees,
                              [opt.id]: Math.max(0, Math.round(Number(e.target.value) || 0)),
                            },
                          }))
                        }
                        className="w-16 px-2 py-1 rounded-md border border-light-outline-variant font-mono text-xs font-bold text-light-primary tabular-nums"
                      />
                    </div>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <h3 className="font-label text-xs font-bold text-light-primary mb-2">
                Plaque &amp; Edible Print Extras (Flat ₹)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-light-outline-variant/60 bg-white">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-light-on-surface">Custom Name Plaque</p>
                    <p className="text-[10.5px] text-light-on-surface-variant">₹0 = Included free</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-xs font-mono text-light-on-surface-variant">₹</span>
                    <input
                      type="number"
                      min="0"
                      step="10"
                      value={draft.namePlaqueFee}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          namePlaqueFee: Math.max(0, Math.round(Number(e.target.value) || 0)),
                        }))
                      }
                      className="w-16 px-2 py-1 rounded-md border border-light-outline-variant font-mono text-xs font-bold text-light-primary tabular-nums"
                    />
                  </div>
                </label>

                <label className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-light-outline-variant/60 bg-white">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-light-on-surface">Edible Photo Print</p>
                    <p className="text-[10.5px] text-light-on-surface-variant">Sugar-sheet print</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-xs font-mono text-light-on-surface-variant">₹</span>
                    <input
                      type="number"
                      min="0"
                      step="10"
                      value={draft.ediblePhotoFee}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          ediblePhotoFee: Math.max(0, Math.round(Number(e.target.value) || 0)),
                        }))
                      }
                      className="w-16 px-2 py-1 rounded-md border border-light-outline-variant font-mono text-xs font-bold text-light-primary tabular-nums"
                    />
                  </div>
                </label>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
