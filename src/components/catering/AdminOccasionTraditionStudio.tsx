import React, { useMemo, useRef, useState } from 'react';
import { ImageUrlInputBar } from '../common/ImageUrlInputBar';
import {
  Check,
  Eye,
  ImagePlus,
  Pencil,
  Plus,
  Scale,
  Trash2,
  X,
} from 'lucide-react';
import {
  CateringOccasionInclusion,
  CateringOccasionRate,
  CateringPricingConfig,
  CateringRateBreakdownItem,
  CateringTraditionConfig,
} from '../../types/oms';
import {
  DEFAULT_CATERING_TRADITIONS_CONFIG,
  OCCASION_IMAGE_PRESETS,
} from '../../utils/cateringPricing';
import { validateAndProcessProductImage } from '../../utils/imageUpload';
import { OptimizedImage } from '../OptimizedImage';
import { OccasionDetailModal, TraditionDetailModal } from '../storefront/OccasionDetailModal';

interface AdminOccasionTraditionStudioProps {
  pricingDraft: CateringPricingConfig;
  setPricingDraft: React.Dispatch<React.SetStateAction<CateringPricingConfig>>;
  onNotify?: (msg: string) => void;
}

const INCLUSION_CATEGORIES = [
  'Culinary & Menu',
  'Counters & Setup',
  'Hospitality & Crew',
  'Hygiene & Safety',
];

const BREAKDOWN_SWATCHES = ['#411902', '#8B4513', '#B4652A', '#D4A373', '#6E5A4F'];

export function AdminOccasionTraditionStudio({
  pricingDraft,
  setPricingDraft,
  onNotify,
}: AdminOccasionTraditionStudioProps) {
  const [editingOccIdx, setEditingOccIdx] = useState<number | null>(null);
  const [occEditorTab, setOccEditorTab] = useState<'basics' | 'inclusions' | 'breakdown'>('basics');
  const [previewOcc, setPreviewOcc] = useState<CateringOccasionRate | null>(null);

  const [editingTradIdx, setEditingTradIdx] = useState<number | null>(null);
  const [previewTrad, setPreviewTrad] = useState<CateringTraditionConfig | null>(null);

  const [uploadingImage, setUploadingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const resolvedTraditions = useMemo(
    () =>
      Array.isArray(pricingDraft.traditions) && pricingDraft.traditions.length > 0
        ? pricingDraft.traditions
        : DEFAULT_CATERING_TRADITIONS_CONFIG,
    [pricingDraft.traditions]
  );

  const updateOccasionAt = (
    idx: number,
    updater: (occ: CateringOccasionRate) => CateringOccasionRate
  ) => {
    setPricingDraft((prev) => ({
      ...prev,
      occasions: prev.occasions.map((x, i) => (i === idx ? updater(x) : x)),
    }));
  };

  const updateTraditionAt = (
    idx: number,
    updater: (trad: CateringTraditionConfig) => CateringTraditionConfig
  ) => {
    setPricingDraft((prev) => {
      const current =
        Array.isArray(prev.traditions) && prev.traditions.length > 0
          ? prev.traditions
          : DEFAULT_CATERING_TRADITIONS_CONFIG;
      return {
        ...prev,
        traditions: current.map((t, i) => (i === idx ? updater(t) : t)),
      };
    });
  };

  const handleAddOccasion = () => {
    const newOcc: CateringOccasionRate = {
      id: `occ-${Date.now()}`,
      label: 'New Custom Celebration',
      basePerPlate: 200,
      desc: 'Curated live dessert & food service',
      active: true,
      badge: 'New Package',
      imageUrl: OCCASION_IMAGE_PRESETS[0].url,
      idealGuests: '50 – 500 Guests',
      minGuests: 50,
      serviceDuration: '4 hrs live service',
      setupLeadTime: 'Setup 2 hrs prior',
      overview:
        'A bespoke celebration tier crafted by One More Scoop featuring fresh artisanal desserts, warm hospitality, and clean hygienic counters.',
      dietaryNote: '100% Pure Veg & Eggless kitchen',
      rateBreakdown: [
        { label: 'Culinary Menu & Ingredients', amount: 110, note: '4 included signature menu items' },
        { label: 'Live Station Equipment & Setup', amount: 36, note: 'Insulated carts, warmers & display' },
        { label: 'Uniformed Crew & Serveware', amount: 32, note: 'Servers, bowls, cones & napkins' },
        { label: 'Hygiene & Cold-Chain Backup', amount: 22, note: 'Temperature-safe transport & buffer' },
      ],
      inclusions: [
        {
          id: `inc-${Date.now()}-1`,
          category: 'Culinary & Menu',
          title: '4 Signature Menu Selections per Guest',
          detail: 'Customizable gelato, waffle, beverage or dessert options',
        },
        {
          id: `inc-${Date.now()}-2`,
          category: 'Hospitality & Crew',
          title: 'Uniformed Service Crew & Setup',
          detail: 'Complete clean installation, service & teardown',
        },
      ],
      sampleMenu: ['Kesar Pista Artisanal Gelato', 'Belgian Chocolate Waffle Bites'],
      exclusions: ['Stage/mandap flowers & tent infrastructure', 'Applicable GST & outstation travel'],
      recommendedAddons: ['Live Artisanal Gelato Cart'],
    };
    const nextIdx = pricingDraft.occasions.length;
    setPricingDraft((prev) => ({
      ...prev,
      occasions: [...prev.occasions, newOcc],
    }));
    setEditingOccIdx(nextIdx);
    setOccEditorTab('basics');
  };

  const handleUploadOccasionImage = async (file: File, idx: number) => {
    setUploadingImage(true);
    try {
      const processed = await validateAndProcessProductImage(file);
      updateOccasionAt(idx, (o) => ({ ...o, imageUrl: processed.dataUrl }));
      onNotify?.('Package cover photo updated. Remember to Save & Sync Live.');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Unable to upload image.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleAutoBalanceBreakdown = (idx: number) => {
    const occ = pricingDraft.occasions[idx];
    if (!occ) return;
    const rows = occ.rateBreakdown || [];
    if (rows.length === 0) {
      const target = occ.basePerPlate;
      const a = Math.round(target * 0.55);
      const b = Math.round(target * 0.18);
      const c = Math.round(target * 0.15);
      const d = Math.max(0, target - a - b - c);
      updateOccasionAt(idx, (o) => ({
        ...o,
        rateBreakdown: [
          { label: 'Culinary Menu & Ingredients', amount: a },
          { label: 'Live Station Equipment & Fuel', amount: b },
          { label: 'Uniformed Crew & Serveware', amount: c },
          { label: 'Hygiene & Cold-Chain Backup', amount: d },
        ],
      }));
      return;
    }
    const sum = rows.reduce((s, r) => s + Math.max(0, Number(r.amount) || 0), 0);
    const diff = occ.basePerPlate - sum;
    if (diff === 0) return;
    const nextRows = [...rows];
    nextRows[0] = {
      ...nextRows[0],
      amount: Math.max(0, (Number(nextRows[0].amount) || 0) + diff),
    };
    updateOccasionAt(idx, (o) => ({ ...o, rateBreakdown: nextRows }));
    onNotify?.(`Breakdown balanced to ₹${occ.basePerPlate}/guest.`);
  };

  const editingOcc = editingOccIdx !== null ? pricingDraft.occasions[editingOccIdx] || null : null;
  const editingTrad = editingTradIdx !== null ? resolvedTraditions[editingTradIdx] || null : null;

  return (
    <div className="flex flex-col gap-6">
      {/* SECTION A: Occasion Packages & Per-Guest Inclusions */}
      <div className="rounded-xl bg-light-surface-container-lowest p-4 sm:p-6 border border-light-outline-variant/60 flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A5374F]">
              Storefront Step 01 · Occasion Packages
            </p>
            <h3 className="font-title text-title-md text-light-on-surface mt-0.5">
              Occasion Types, Per-Guest Rates &amp; Package Inclusions
            </h3>
            <p className="font-body text-body-sm text-light-on-surface-variant max-w-2xl">
              Define exact photos, what is included in ₹260/guest, sample menu items, exclusions,
              and transparent cost breakdowns shown when customers tap &ldquo;Included&rdquo;.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddOccasion}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm hover:opacity-95 cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Occasion</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {pricingDraft.occasions.map((occ, idx) => {
            const breakdownSum = (occ.rateBreakdown || []).reduce(
              (s, b) => s + Math.max(0, Number(b.amount) || 0),
              0
            );
            const hasBreakdown = (occ.rateBreakdown || []).length > 0;
            const isBalanced = !hasBreakdown || breakdownSum === occ.basePerPlate;

            return (
              <div
                key={occ.id}
                className={`rounded-xl border overflow-hidden flex flex-col transition-all ${
                  occ.active
                    ? 'bg-[#FFFDF9] border-[#DECFC4]'
                    : 'bg-[#F5F1ED] border-[#E0D6CE] opacity-75'
                }`}
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#2C1407]">
                  {occ.imageUrl ? (
                    <OptimizedImage
                      src={occ.imageUrl}
                      alt={occ.label}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-[#411902] to-[#231005]" />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
                  <div className="absolute bottom-2 left-3 right-3 flex items-end justify-between gap-2">
                    <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#FCE7CE] truncate">
                      {occ.badge || 'Curated Tier'}
                    </span>
                    <span className="font-mono text-sm font-bold text-white tabular-nums shrink-0">
                      ₹{occ.basePerPlate}/g
                    </span>
                  </div>
                </div>

                <div className="p-3.5 flex flex-col flex-1 gap-2.5">
                  <div className="flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-semibold text-sm text-[#1D1B17] leading-snug">
                        {occ.label}
                      </h4>
                      <label className="inline-flex items-center gap-1 text-[11px] text-[#52443D] cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          checked={occ.active}
                          onChange={(e) =>
                            updateOccasionAt(idx, (o) => ({ ...o, active: e.target.checked }))
                          }
                          className="accent-light-primary"
                        />
                        <span>Live</span>
                      </label>
                    </div>
                    <p className="text-[11px] text-[#6E5D55] line-clamp-1">{occ.desc}</p>
                    <p className="text-[10px] font-mono text-[#7D6C63] pt-0.5 tabular-nums">
                      {(occ.inclusions || []).length} inclusions · {(occ.sampleMenu || []).length}{' '}
                      dishes ·{' '}
                      <span className={isBalanced ? 'text-[#1E6B43]' : 'text-[#B45309] font-semibold'}>
                        {hasBreakdown
                          ? isBalanced
                            ? 'Split Balanced'
                            : `Split ₹${breakdownSum}`
                          : 'No split'}
                      </span>
                    </p>
                  </div>

                  <div className="pt-2 border-t border-[#ECE2DA] flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingOccIdx(idx);
                        setOccEditorTab('basics');
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#411902] text-white text-[11px] font-semibold hover:bg-[#5B2505] cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Edit Details</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewOcc(occ)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#D7C2B9] bg-white text-[#411902] hover:bg-[#FAF4EC] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      title="Preview as Customer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Preview</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* SECTION B: Ceremony Traditions & Gate-to-Stage Theme Guides */}
      <div className="rounded-xl bg-light-surface-container-lowest p-4 sm:p-6 border border-light-outline-variant/60 flex flex-col gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A5374F]">
            Storefront Step 01 · Ceremony Styling Guides
          </p>
          <h3 className="font-title text-title-md text-light-on-surface mt-0.5">
            Ceremony Traditions &amp; Gate-to-Stage Theme Alignment
          </h3>
          <p className="font-body text-body-sm text-light-on-surface-variant max-w-2xl">
            Customize each tradition&apos;s palette swatches, gate decor, stage/mandap checklist,
            seating flow, and dietary protocol shown in the customer &ldquo;Styling Guide&rdquo; modal.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {resolvedTraditions.map((trad, idx) => {
            const palette =
              trad.colorPalette && trad.colorPalette.length > 0
                ? trad.colorPalette
                : ['#411902', '#B45309', '#FAF4EC', '#1D1B17'];
            return (
              <div
                key={trad.id}
                className={`rounded-xl border overflow-hidden flex flex-col ${
                  trad.active !== false
                    ? 'bg-[#FFFDF9] border-[#DECFC4]'
                    : 'bg-[#F5F1ED] border-[#E0D6CE] opacity-70'
                }`}
              >
                <div className="h-1.5 w-full flex">
                  {palette.map((hex, i) => (
                    <div key={`${hex}-${i}`} className="flex-1" style={{ backgroundColor: hex }} />
                  ))}
                </div>
                <div className="p-3.5 flex flex-col flex-1 gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-semibold text-sm text-[#1D1B17] leading-snug">
                      {trad.label}
                    </h4>
                    <label className="inline-flex items-center gap-1 text-[11px] text-[#52443D] cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={trad.active !== false}
                        onChange={(e) =>
                          updateTraditionAt(idx, (t) => ({ ...t, active: e.target.checked }))
                        }
                        className="accent-light-primary"
                      />
                      <span>Live</span>
                    </label>
                  </div>
                  <p className="text-[11px] text-[#6E5D55] line-clamp-2 flex-1">{trad.setupNote}</p>
                  <p className="text-[10px] font-mono text-[#7D6C63]">
                    {(trad.gateDecor || []).length} gate · {(trad.stageMandap || []).length} stage ·{' '}
                    {(trad.seatingAndFlow || []).length} flow notes
                  </p>
                  <div className="pt-2 border-t border-[#ECE2DA] flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingTradIdx(idx)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#411902] text-white text-[11px] font-semibold hover:bg-[#5B2505] cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Edit Theme Guide</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewTrad(trad)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#D7C2B9] bg-white text-[#411902] hover:bg-[#FAF4EC] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      title="Preview Theme Guide"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* OCCASION EDITOR MODAL */}
      {editingOcc && editingOccIdx !== null && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingOccIdx(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[92vh] bg-[#FFFDF9] rounded-2xl border border-[#D7C2B9] shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-5 py-4 bg-[#FAF4EC] border-b border-[#E5D5C8] flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#A5374F]">
                  Edit Occasion Package
                </p>
                <h3 className="font-display text-xl font-bold text-[#1D1B17] truncate">
                  {editingOcc.label} · ₹{editingOcc.basePerPlate}/guest
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewOcc(editingOcc)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#411902]/25 bg-white text-[#411902] text-xs font-semibold hover:bg-[#411902] hover:text-white transition-colors cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Preview Customer View</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditingOccIdx(null)}
                  className="h-9 w-9 rounded-full border border-[#D7C2B9] bg-white flex items-center justify-center hover:bg-[#FAF4EC] cursor-pointer"
                  aria-label="Close editor"
                >
                  <X className="w-4 h-4 text-[#411902]" />
                </button>
              </div>
            </div>

            {/* Editor Tabs */}
            <div className="px-5 py-2.5 bg-white border-b border-[#EAE0D7] flex items-center gap-2 overflow-x-auto shrink-0">
              {(
                [
                  { id: 'basics', label: 'Basics & Cover Photo' },
                  { id: 'inclusions', label: "What's Included & Menu" },
                  { id: 'breakdown', label: `₹${editingOcc.basePerPlate}/guest Cost Breakdown` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setOccEditorTab(tab.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    occEditorTab === tab.id
                      ? 'bg-[#411902] text-white'
                      : 'text-[#5A4B43] hover:bg-[#FAF4EC]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {occEditorTab === 'basics' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-[#52443D] mb-1">
                        Occasion Title *
                      </label>
                      <input
                        type="text"
                        value={editingOcc.label}
                        onChange={(e) =>
                          updateOccasionAt(editingOccIdx, (o) => ({ ...o, label: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#411902]/30"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#52443D] mb-1">
                        Base Rate (₹ / guest) *
                      </label>
                      <input
                        type="number"
                        min={25}
                        max={10000}
                        value={editingOcc.basePerPlate}
                        onChange={(e) =>
                          updateOccasionAt(editingOccIdx, (o) => ({
                            ...o,
                            basePerPlate: Math.max(25, Number(e.target.value) || 25),
                          }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-sm font-mono font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#411902]/30"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#52443D] mb-1">
                        Short Subtitle (shown on tile)
                      </label>
                      <input
                        type="text"
                        value={editingOcc.desc}
                        onChange={(e) =>
                          updateOccasionAt(editingOccIdx, (o) => ({ ...o, desc: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#52443D] mb-1">
                        Kicker Label (e.g. Signature Royal, Most Popular)
                      </label>
                      <input
                        type="text"
                        value={editingOcc.badge || ''}
                        onChange={(e) =>
                          updateOccasionAt(editingOccIdx, (o) => ({ ...o, badge: e.target.value }))
                        }
                        placeholder="Signature Royal"
                        className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#52443D] mb-1">
                        Ideal Guest Range
                      </label>
                      <input
                        type="text"
                        value={editingOcc.idealGuests || ''}
                        onChange={(e) =>
                          updateOccasionAt(editingOccIdx, (o) => ({
                            ...o,
                            idealGuests: e.target.value,
                          }))
                        }
                        placeholder="100 – 1,500 Guests"
                        className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#52443D] mb-1">
                        Min Guests
                      </label>
                      <input
                        type="number"
                        min={10}
                        max={5000}
                        value={editingOcc.minGuests ?? 25}
                        onChange={(e) =>
                          updateOccasionAt(editingOccIdx, (o) => ({
                            ...o,
                            minGuests: Math.max(10, Number(e.target.value) || 25),
                          }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#52443D] mb-1">
                        Service Duration
                      </label>
                      <input
                        type="text"
                        value={editingOcc.serviceDuration || ''}
                        onChange={(e) =>
                          updateOccasionAt(editingOccIdx, (o) => ({
                            ...o,
                            serviceDuration: e.target.value,
                          }))
                        }
                        placeholder="6 hrs live service"
                        className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#52443D] mb-1">
                        Setup Lead Time
                      </label>
                      <input
                        type="text"
                        value={editingOcc.setupLeadTime || ''}
                        onChange={(e) =>
                          updateOccasionAt(editingOccIdx, (o) => ({
                            ...o,
                            setupLeadTime: e.target.value,
                          }))
                        }
                        placeholder="Setup 3 hrs prior"
                        className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#52443D] mb-1">
                      Detailed Package Overview (shown in Detail Modal)
                    </label>
                    <textarea
                      rows={3}
                      value={editingOcc.overview || ''}
                      onChange={(e) =>
                        updateOccasionAt(editingOccIdx, (o) => ({ ...o, overview: e.target.value }))
                      }
                      placeholder="Explain why this tier is special and what hosts can expect..."
                      className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs leading-relaxed"
                    />
                  </div>

                  {/* Cover Image Studio */}
                  <div className="p-4 rounded-xl bg-[#FAF4EC] border border-[#E5D5C8] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-[#411902]">Package Cover Photo</p>
                        <p className="text-[11px] text-[#6E5D55]">
                          Upload a real event photo, paste a URL, or pick from the curated gallery.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={uploadingImage}
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#411902] text-white text-xs font-semibold hover:bg-[#5B2505] cursor-pointer disabled:opacity-60"
                      >
                        <ImagePlus className="w-3.5 h-3.5" />
                        <span>{uploadingImage ? 'Processing...' : 'Upload Photo'}</span>
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            void handleUploadOccasionImage(file, editingOccIdx);
                          }
                          e.target.value = '';
                        }}
                      />
                    </div>

                    <ImageUrlInputBar
                      compact
                      placeholder="https://... (Cloudinary, R2, ImageKit or select preset below)"
                      initialValue={
                        editingOcc.imageUrl && !editingOcc.imageUrl.startsWith('data:')
                          ? editingOcc.imageUrl
                          : ''
                      }
                      onApply={(url, provider) => {
                        updateOccasionAt(editingOccIdx, (o) => ({ ...o, imageUrl: url }));
                        onNotify?.(`Occasion photo URL applied (${provider}). Save & Sync Live to publish.`);
                      }}
                      onError={(msg) => onNotify?.(msg)}
                    />

                    <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2">
                      {OCCASION_IMAGE_PRESETS.map((preset) => {
                        const selected = editingOcc.imageUrl === preset.url;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() =>
                              updateOccasionAt(editingOccIdx, (o) => ({
                                ...o,
                                imageUrl: preset.url,
                              }))
                            }
                            title={preset.label}
                            className={`relative aspect-[4/3] rounded-lg overflow-hidden border-2 cursor-pointer transition-all ${
                              selected ? 'border-[#411902] scale-[1.03]' : 'border-transparent opacity-80 hover:opacity-100'
                            }`}
                          >
                            <img
                              src={preset.url}
                              alt={preset.label}
                              className="w-full h-full object-cover"
                            />
                            {selected && (
                              <span className="absolute top-1 right-1 h-4 w-4 rounded-full bg-[#411902] text-white flex items-center justify-center">
                                <Check className="w-2.5 h-2.5 stroke-[3]" />
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {occEditorTab === 'inclusions' && (
                <div className="space-y-6">
                  {/* Grouped Inclusions */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold text-[#1D1B17]">
                          What&apos;s Included in ₹{editingOcc.basePerPlate}/guest
                        </h4>
                        <p className="text-[11px] text-[#6E5D55]">
                          Customers read these exact commitments before booking.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          updateOccasionAt(editingOccIdx, (o) => ({
                            ...o,
                            inclusions: [
                              ...(o.inclusions || []),
                              {
                                id: `inc-${Date.now()}`,
                                category: 'Culinary & Menu',
                                title: '',
                                detail: '',
                              },
                            ],
                          }))
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#411902] text-white text-xs font-semibold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Inclusion</span>
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      {(editingOcc.inclusions || []).map((inc: CateringOccasionInclusion, iIdx) => (
                        <div
                          key={inc.id}
                          className="p-3 rounded-xl bg-[#FAF4EC] border border-[#E5D5C8] grid grid-cols-1 sm:grid-cols-12 gap-2 items-start"
                        >
                          <select
                            value={inc.category}
                            onChange={(e) =>
                              updateOccasionAt(editingOccIdx, (o) => ({
                                ...o,
                                inclusions: (o.inclusions || []).map((x, j) =>
                                  j === iIdx ? { ...x, category: e.target.value } : x
                                ),
                              }))
                            }
                            className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-[#D7C2B9] bg-white text-xs"
                          >
                            {INCLUSION_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={inc.title}
                            placeholder="Inclusion heading (e.g. 4 Signature Menu Selections)"
                            onChange={(e) =>
                              updateOccasionAt(editingOccIdx, (o) => ({
                                ...o,
                                inclusions: (o.inclusions || []).map((x, j) =>
                                  j === iIdx ? { ...x, title: e.target.value } : x
                                ),
                              }))
                            }
                            className="sm:col-span-4 px-2.5 py-1.5 rounded-lg border border-[#D7C2B9] bg-white text-xs font-medium"
                          />
                          <input
                            type="text"
                            value={inc.detail || ''}
                            placeholder="Short helpful detail..."
                            onChange={(e) =>
                              updateOccasionAt(editingOccIdx, (o) => ({
                                ...o,
                                inclusions: (o.inclusions || []).map((x, j) =>
                                  j === iIdx ? { ...x, detail: e.target.value } : x
                                ),
                              }))
                            }
                            className="sm:col-span-4 px-2.5 py-1.5 rounded-lg border border-[#D7C2B9] bg-white text-xs"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateOccasionAt(editingOccIdx, (o) => ({
                                ...o,
                                inclusions: (o.inclusions || []).filter((_, j) => j !== iIdx),
                              }))
                            }
                            className="sm:col-span-1 h-8 w-8 rounded-lg hover:bg-red-50 text-red-700 flex items-center justify-center justify-self-end cursor-pointer"
                            aria-label="Remove inclusion"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Dietary Note */}
                  <div>
                    <label className="block text-[11px] font-semibold text-[#52443D] mb-1">
                      Dietary &amp; Kitchen Guarantee Line
                    </label>
                    <input
                      type="text"
                      value={editingOcc.dietaryNote || ''}
                      onChange={(e) =>
                        updateOccasionAt(editingOccIdx, (o) => ({
                          ...o,
                          dietaryNote: e.target.value,
                        }))
                      }
                      placeholder="100% Pure Veg & Eggless kitchen · Dedicated Jain station available"
                      className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs"
                    />
                  </div>

                  {/* Sample Menu Highlights & Exclusions (one item per line) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#52443D] mb-1">
                        Sample Menu &amp; Counter Highlights (one per line)
                      </label>
                      <textarea
                        rows={5}
                        value={(editingOcc.sampleMenu || []).join('\n')}
                        onChange={(e) =>
                          updateOccasionAt(editingOccIdx, (o) => ({
                            ...o,
                            sampleMenu: e.target.value.split('\n'),
                          }))
                        }
                        placeholder="Kesar Pista Artisanal Gelato&#10;Hot Cast-Iron Belgian Waffles"
                        className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs leading-relaxed"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#52443D] mb-1">
                        Not Included / Separate Upgrades (one per line)
                      </label>
                      <textarea
                        rows={5}
                        value={(editingOcc.exclusions || []).join('\n')}
                        onChange={(e) =>
                          updateOccasionAt(editingOccIdx, (o) => ({
                            ...o,
                            exclusions: e.target.value.split('\n'),
                          }))
                        }
                        placeholder="Stage & mandap flowers (selectable in Step 03)&#10;Applicable GST & outstation travel"
                        className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs leading-relaxed"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#52443D] mb-1">
                      Recommended Add-Ons (comma separated)
                    </label>
                    <input
                      type="text"
                      value={(editingOcc.recommendedAddons || []).join(', ')}
                      onChange={(e) =>
                        updateOccasionAt(editingOccIdx, (o) => ({
                          ...o,
                          recommendedAddons: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        }))
                      }
                      placeholder="Live Artisanal Gelato Cart, Cold Pyro Sparkler Guns"
                      className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs"
                    />
                  </div>
                </div>
              )}

              {occEditorTab === 'breakdown' && (() => {
                const rows: CateringRateBreakdownItem[] = editingOcc.rateBreakdown || [];
                const total = rows.reduce((s, r) => s + Math.max(0, Number(r.amount) || 0), 0);
                const diff = editingOcc.basePerPlate - total;
                return (
                  <div className="space-y-4">
                    <div className="p-4 rounded-xl bg-[#FAF4EC] border border-[#E5D5C8] flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold text-[#411902]">
                          Target Base Rate: ₹{editingOcc.basePerPlate}/guest
                        </p>
                        <p className="text-[11px] text-[#6E5D55] tabular-nums">
                          Currently allocated: <strong>₹{total}/guest</strong>{' '}
                          {diff === 0 ? (
                            <span className="text-[#1E6B43] font-semibold">· Perfectly Balanced</span>
                          ) : (
                            <span className="text-[#B45309] font-semibold">
                              · {diff > 0 ? `₹${diff} unallocated` : `₹${Math.abs(diff)} over target`}
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {diff !== 0 && (
                          <button
                            type="button"
                            onClick={() => handleAutoBalanceBreakdown(editingOccIdx)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#D7C2B9] text-xs font-semibold text-[#411902] hover:bg-[#411902] hover:text-white cursor-pointer"
                          >
                            <Scale className="w-3.5 h-3.5" />
                            <span>Auto-Balance to ₹{editingOcc.basePerPlate}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            updateOccasionAt(editingOccIdx, (o) => ({
                              ...o,
                              rateBreakdown: [
                                ...(o.rateBreakdown || []),
                                { label: '', amount: 0, note: '' },
                              ],
                            }))
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#411902] text-white text-xs font-semibold cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Line</span>
                        </button>
                      </div>
                    </div>

                    {/* Visual Split Preview */}
                    {rows.length > 0 && (
                      <div className="h-3 w-full rounded-full overflow-hidden flex bg-[#EDE2D8]">
                        {rows.map((r, i) => (
                          <div
                            key={i}
                            style={{
                              width: `${Math.max(4, (Math.max(0, r.amount) / Math.max(1, total)) * 100)}%`,
                              backgroundColor: BREAKDOWN_SWATCHES[i % BREAKDOWN_SWATCHES.length],
                            }}
                          />
                        ))}
                      </div>
                    )}

                    <div className="space-y-2.5">
                      {rows.map((row, rIdx) => (
                        <div
                          key={rIdx}
                          className="p-3 rounded-xl bg-white border border-[#E5D5C8] grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                        >
                          <div className="sm:col-span-4 flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-sm shrink-0"
                              style={{
                                backgroundColor: BREAKDOWN_SWATCHES[rIdx % BREAKDOWN_SWATCHES.length],
                              }}
                            />
                            <input
                              type="text"
                              value={row.label}
                              placeholder="Component label"
                              onChange={(e) =>
                                updateOccasionAt(editingOccIdx, (o) => ({
                                  ...o,
                                  rateBreakdown: (o.rateBreakdown || []).map((x, j) =>
                                    j === rIdx ? { ...x, label: e.target.value } : x
                                  ),
                                }))
                              }
                              className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#D7C2B9] text-xs font-medium"
                            />
                          </div>
                          <div className="sm:col-span-2 flex items-center gap-1">
                            <span className="text-xs font-mono text-[#6E5D55]">₹</span>
                            <input
                              type="number"
                              min={0}
                              max={10000}
                              value={row.amount}
                              onChange={(e) =>
                                updateOccasionAt(editingOccIdx, (o) => ({
                                  ...o,
                                  rateBreakdown: (o.rateBreakdown || []).map((x, j) =>
                                    j === rIdx
                                      ? { ...x, amount: Math.max(0, Number(e.target.value) || 0) }
                                      : x
                                  ),
                                }))
                              }
                              className="w-full px-2 py-1.5 rounded-lg border border-[#D7C2B9] text-xs font-mono font-bold tabular-nums text-right"
                            />
                          </div>
                          <input
                            type="text"
                            value={row.note || ''}
                            placeholder="Brief explanation for customer..."
                            onChange={(e) =>
                              updateOccasionAt(editingOccIdx, (o) => ({
                                ...o,
                                rateBreakdown: (o.rateBreakdown || []).map((x, j) =>
                                  j === rIdx ? { ...x, note: e.target.value } : x
                                ),
                              }))
                            }
                            className="sm:col-span-5 px-2.5 py-1.5 rounded-lg border border-[#D7C2B9] text-xs"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateOccasionAt(editingOccIdx, (o) => ({
                                ...o,
                                rateBreakdown: (o.rateBreakdown || []).filter((_, j) => j !== rIdx),
                              }))
                            }
                            className="sm:col-span-1 h-8 w-8 rounded-lg hover:bg-red-50 text-red-700 flex items-center justify-center justify-self-end cursor-pointer"
                            aria-label="Remove breakdown line"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 bg-white border-t border-[#E5D5C8] flex flex-wrap items-center justify-between gap-2 shrink-0">
              {pricingDraft.occasions.length > 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    setPricingDraft((prev) => ({
                      ...prev,
                      occasions: prev.occasions.filter((_, i) => i !== editingOccIdx),
                    }));
                    setEditingOccIdx(null);
                    onNotify?.('Occasion removed from draft. Save & Sync Live to apply.');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Occasion</span>
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => setEditingOccIdx(null)}
                className="px-5 py-2 rounded-full bg-[#411902] text-white text-xs font-semibold hover:bg-[#5B2505] cursor-pointer"
              >
                Done Editing (Click Save &amp; Sync Live Next)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TRADITION EDITOR MODAL */}
      {editingTrad && editingTradIdx !== null && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingTradIdx(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] bg-[#FFFDF9] rounded-2xl border border-[#D7C2B9] shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-[#FAF4EC] border-b border-[#E5D5C8] flex items-center justify-between gap-3 shrink-0">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#A5374F]">
                  Edit Ceremony Theme Guide
                </p>
                <h3 className="font-display text-xl font-bold text-[#1D1B17]">
                  {editingTrad.label}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewTrad(editingTrad)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#D7C2B9] bg-white text-xs font-semibold text-[#411902] cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Preview</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditingTradIdx(null)}
                  className="h-9 w-9 rounded-full border border-[#D7C2B9] bg-white flex items-center justify-center cursor-pointer"
                  aria-label="Close tradition editor"
                >
                  <X className="w-4 h-4 text-[#411902]" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#52443D] mb-1">
                    Tradition Title
                  </label>
                  <input
                    type="text"
                    value={editingTrad.label}
                    onChange={(e) =>
                      updateTraditionAt(editingTradIdx, (t) => ({ ...t, label: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#52443D] mb-1">
                    Short Tagline (italic subtitle)
                  </label>
                  <input
                    type="text"
                    value={editingTrad.tagline || ''}
                    onChange={(e) =>
                      updateTraditionAt(editingTradIdx, (t) => ({ ...t, tagline: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#52443D] mb-1">
                  Card Summary Line
                </label>
                <input
                  type="text"
                  value={editingTrad.setupNote}
                  onChange={(e) =>
                    updateTraditionAt(editingTradIdx, (t) => ({ ...t, setupNote: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#52443D] mb-1.5">
                  Theme Colour Palette (4 swatches)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[0, 1, 2, 3].map((slot) => {
                    const hex = (editingTrad.colorPalette || ['#411902', '#B45309', '#FAF4EC', '#1D1B17'])[slot] || '#411902';
                    return (
                      <div
                        key={slot}
                        className="flex items-center gap-2 p-2 rounded-lg border border-[#D7C2B9] bg-white"
                      >
                        <input
                          type="color"
                          value={hex}
                          onChange={(e) =>
                            updateTraditionAt(editingTradIdx, (t) => {
                              const next = [...(t.colorPalette || ['#411902', '#B45309', '#FAF4EC', '#1D1B17'])];
                              next[slot] = e.target.value;
                              return { ...t, colorPalette: next };
                            })
                          }
                          className="w-7 h-7 rounded border-0 cursor-pointer bg-transparent"
                        />
                        <span className="font-mono text-[11px] text-[#52443D]">{hex}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-semibold text-[#52443D] mb-1">
                    Entry Gate &amp; Welcome (one per line)
                  </label>
                  <textarea
                    rows={4}
                    value={(editingTrad.gateDecor || []).join('\n')}
                    onChange={(e) =>
                      updateTraditionAt(editingTradIdx, (t) => ({
                        ...t,
                        gateDecor: e.target.value.split('\n'),
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs leading-relaxed"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#52443D] mb-1">
                    Stage, Mandap &amp; Altar (one per line)
                  </label>
                  <textarea
                    rows={4}
                    value={(editingTrad.stageMandap || []).join('\n')}
                    onChange={(e) =>
                      updateTraditionAt(editingTradIdx, (t) => ({
                        ...t,
                        stageMandap: e.target.value.split('\n'),
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs leading-relaxed"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#52443D] mb-1">
                  Seating &amp; Service Flow (one per line)
                </label>
                <textarea
                  rows={3}
                  value={(editingTrad.seatingAndFlow || []).join('\n')}
                  onChange={(e) =>
                    updateTraditionAt(editingTradIdx, (t) => ({
                      ...t,
                      seatingAndFlow: e.target.value.split('\n'),
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs leading-relaxed"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#52443D] mb-1">
                  Dietary &amp; Kitchen Protocol
                </label>
                <input
                  type="text"
                  value={editingTrad.dietaryProtocol || ''}
                  onChange={(e) =>
                    updateTraditionAt(editingTradIdx, (t) => ({
                      ...t,
                      dietaryProtocol: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-white border-t border-[#E5D5C8] flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setEditingTradIdx(null)}
                className="px-5 py-2 rounded-full bg-[#411902] text-white text-xs font-semibold hover:bg-[#5B2505] cursor-pointer"
              >
                Done Editing
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LIVE CUSTOMER PREVIEWS */}
      <OccasionDetailModal
        occasion={previewOcc}
        guestCount={250}
        discountPct={15}
        previewMode
        onClose={() => setPreviewOcc(null)}
      />
      <TraditionDetailModal
        tradition={previewTrad}
        previewMode
        onClose={() => setPreviewTrad(null)}
      />
    </div>
  );
}
