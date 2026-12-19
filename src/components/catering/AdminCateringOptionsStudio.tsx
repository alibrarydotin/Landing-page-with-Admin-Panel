import React, { useState } from 'react';
import {
  Building2,
  CreditCard,
  MapPin,
  Plus,
  RotateCcw,
  Trash2,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { CateringPricingConfig } from '../../types/oms';
import {
  DEFAULT_ADVANCE_PAYMENT_MODES,
  DEFAULT_DIETARY_OPTIONS,
  DEFAULT_GUEST_PRESETS,
  DEFAULT_SERVICE_AREAS,
  DEFAULT_VENUE_TYPES,
} from '../../utils/cateringPricing';

interface AdminCateringOptionsStudioProps {
  pricingDraft: CateringPricingConfig;
  setPricingDraft: React.Dispatch<React.SetStateAction<CateringPricingConfig>>;
  onNotify?: (msg: string) => void;
}

interface StringListEditorProps {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  placeholder: string;
  items: string[];
  onChange: (next: string[]) => void;
  onReset: () => void;
  minItems?: number;
}

function StringListEditor({
  icon,
  title,
  subtitle,
  placeholder,
  items,
  onChange,
  onReset,
  minItems = 1,
}: StringListEditorProps) {
  const [draft, setDraft] = useState('');

  const handleAdd = () => {
    const cleaned = draft.trim();
    if (!cleaned) return;
    if (items.some((i) => i.toLowerCase() === cleaned.toLowerCase())) {
      setDraft('');
      return;
    }
    onChange([...items, cleaned]);
    setDraft('');
  };

  const handleRemove = (idx: number) => {
    if (items.length <= minItems) return;
    onChange(items.filter((_, i) => i !== idx));
  };

  return (
    <div className="rounded-xl border border-light-outline-variant/70 bg-light-surface-bright p-4 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#F5ECE0] text-[#411902] flex items-center justify-center shrink-0">
            {icon}
          </div>
          <div className="min-w-0">
            <h4 className="font-title text-sm font-bold text-light-on-surface">{title}</h4>
            <p className="text-[11px] text-light-on-surface-variant leading-snug mt-0.5">
              {subtitle}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onReset}
          title="Reset to default list"
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-light-outline-variant/70 text-[10px] font-semibold text-light-on-surface-variant hover:text-[#411902] hover:border-[#411902]/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5 min-h-[34px]">
        {items.map((item, idx) => (
          <span
            key={`${item}-${idx}`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF4EC] border border-[#D7C2B9]/80 text-xs font-medium text-[#2A160B]"
          >
            <span>{item}</span>
            <button
              type="button"
              onClick={() => handleRemove(idx)}
              disabled={items.length <= minItems}
              aria-label={`Remove ${item}`}
              className="text-[#85746C] hover:text-[#A5374F] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </span>
        ))}
      </div>

      <div className="flex items-center gap-2 pt-1 border-t border-light-outline-variant/40">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAdd();
            }
          }}
          placeholder={placeholder}
          className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-light-outline-variant bg-white text-xs text-light-on-surface focus:outline-none focus:border-[#411902]"
        />
        <button
          type="button"
          onClick={handleAdd}
          className="h-9 px-3 rounded-lg bg-[#411902] text-[#FFFDF9] text-xs font-semibold inline-flex items-center gap-1 hover:bg-[#5B270A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add</span>
        </button>
      </div>
    </div>
  );
}

export function AdminCateringOptionsStudio({
  pricingDraft,
  setPricingDraft,
  onNotify,
}: AdminCateringOptionsStudioProps) {
  const [guestDraft, setGuestDraft] = useState('');

  const serviceAreas = pricingDraft.serviceAreas?.length
    ? pricingDraft.serviceAreas
    : DEFAULT_SERVICE_AREAS;
  const venueTypes = pricingDraft.venueTypes?.length
    ? pricingDraft.venueTypes
    : DEFAULT_VENUE_TYPES;
  const guestPresets = pricingDraft.guestPresets?.length
    ? pricingDraft.guestPresets
    : DEFAULT_GUEST_PRESETS;
  const dietaryOptions = pricingDraft.dietaryOptions?.length
    ? pricingDraft.dietaryOptions
    : DEFAULT_DIETARY_OPTIONS;
  const advancePaymentModes = pricingDraft.advancePaymentModes?.length
    ? pricingDraft.advancePaymentModes
    : DEFAULT_ADVANCE_PAYMENT_MODES;

  const handleAddGuestPreset = () => {
    const num = Math.round(Number(guestDraft));
    if (!Number.isFinite(num) || num < 10 || num > 10000) {
      onNotify?.('Enter a guest preset between 10 and 10,000');
      return;
    }
    if (guestPresets.includes(num)) {
      setGuestDraft('');
      return;
    }
    const next = [...guestPresets, num].sort((a, b) => a - b);
    setPricingDraft((prev) => ({ ...prev, guestPresets: next }));
    setGuestDraft('');
  };

  const handleRemoveGuestPreset = (preset: number) => {
    if (guestPresets.length <= 1) return;
    setPricingDraft((prev) => ({
      ...prev,
      guestPresets: guestPresets.filter((p) => p !== preset),
    }));
  };

  return (
    <div className="rounded-xl border border-[#C99B63]/45 bg-[#FFFDF9] p-5 flex flex-col gap-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-light-outline-variant/50 pb-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#9A6B2F]">
            Section 7 · Booking Form Dropdowns &amp; Quick Lists
          </p>
          <h3 className="font-title text-lg font-bold text-[#2A160B] mt-0.5">
            Localities, Venue Settings, Guest Presets, Dietary &amp; Token Modes
          </h3>
          <p className="text-xs text-light-on-surface-variant mt-1 max-w-3xl">
            Manage the remaining customer-facing lists on Steps 01, 02 &amp; 04 of the Live
            Catering Booking Portal. Click <span className="font-semibold">Save &amp; Sync Live</span> above to publish changes.
          </p>
        </div>
        <span className="text-[11px] font-mono font-semibold text-[#1E6B43] tabular-nums shrink-0">
          5 Lists Controlled
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. Service Localities / Cities */}
        <StringListEditor
          icon={<MapPin className="w-4 h-4" />}
          title="Service Localities &amp; Cities (Step 01)"
          subtitle="Areas shown in the Locality / City dropdown when customers book catering."
          placeholder="e.g. Mirzapur / Outstation"
          items={serviceAreas}
          onChange={(next) => setPricingDraft((prev) => ({ ...prev, serviceAreas: next }))}
          onReset={() => {
            setPricingDraft((prev) => ({ ...prev, serviceAreas: DEFAULT_SERVICE_AREAS }));
            onNotify?.('Localities reset to defaults — click Save & Sync Live');
          }}
        />

        {/* 2. Venue Settings */}
        <StringListEditor
          icon={<Building2 className="w-4 h-4" />}
          title="Venue Settings (Step 01)"
          subtitle="Types of venues selectable by hosts (Lawn, Banquet Hall, Temple Campus, etc.)."
          placeholder="e.g. Resort / Farmhouse"
          items={venueTypes}
          onChange={(next) => setPricingDraft((prev) => ({ ...prev, venueTypes: next }))}
          onReset={() => {
            setPricingDraft((prev) => ({ ...prev, venueTypes: DEFAULT_VENUE_TYPES }));
            onNotify?.('Venue settings reset to defaults — click Save & Sync Live');
          }}
        />

        {/* 3. Dietary & Kitchen Compliance */}
        <StringListEditor
          icon={<UtensilsCrossed className="w-4 h-4" />}
          title="Dietary &amp; Kitchen Compliance Options (Step 02)"
          subtitle="Compliance badges customers can toggle for pure-veg, Jain, or sugar-free needs."
          placeholder="e.g. Gluten-Free Station"
          items={dietaryOptions}
          onChange={(next) => setPricingDraft((prev) => ({ ...prev, dietaryOptions: next }))}
          onReset={() => {
            setPricingDraft((prev) => ({ ...prev, dietaryOptions: DEFAULT_DIETARY_OPTIONS }));
            onNotify?.('Dietary options reset to defaults — click Save & Sync Live');
          }}
        />

        {/* 4. Advance Token Payment Modes */}
        <StringListEditor
          icon={<CreditCard className="w-4 h-4" />}
          title="Advance Token Lock Payment Modes (Step 04)"
          subtitle="Payment options displayed when locking crew &amp; equipment with the token advance."
          placeholder="e.g. Bank Transfer (NEFT/RTGS)"
          items={advancePaymentModes}
          onChange={(next) => setPricingDraft((prev) => ({ ...prev, advancePaymentModes: next }))}
          onReset={() => {
            setPricingDraft((prev) => ({
              ...prev,
              advancePaymentModes: DEFAULT_ADVANCE_PAYMENT_MODES,
            }));
            onNotify?.('Payment modes reset to defaults — click Save & Sync Live');
          }}
        />
      </div>

      {/* 5. Guest Count Quick Presets (full width compact strip) */}
      <div className="rounded-xl border border-light-outline-variant/70 bg-light-surface-bright p-4 flex flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#F5ECE0] text-[#411902] flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <h4 className="font-title text-sm font-bold text-light-on-surface">
                Guest Count Quick Presets (Step 01)
              </h4>
              <p className="text-[11px] text-light-on-surface-variant mt-0.5">
                One-tap guest count buttons below the slider (auto-sorted ascending).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setPricingDraft((prev) => ({ ...prev, guestPresets: DEFAULT_GUEST_PRESETS }));
              onNotify?.('Guest presets reset to defaults — click Save & Sync Live');
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-light-outline-variant/70 text-[10px] font-semibold text-light-on-surface-variant hover:text-[#411902] hover:border-[#411902]/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {guestPresets.map((preset) => (
            <span
              key={preset}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#FAF4EC] border border-[#D7C2B9]/80 font-mono text-xs font-semibold text-[#2A160B] tabular-nums"
            >
              <span>{preset === 1000 ? '1000+' : `${preset}`}</span>
              <button
                type="button"
                onClick={() => handleRemoveGuestPreset(preset)}
                disabled={guestPresets.length <= 1}
                aria-label={`Remove ${preset} guests preset`}
                className="text-[#85746C] hover:text-[#A5374F] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </span>
          ))}

          <div className="flex items-center gap-1.5 ml-auto">
            <input
              type="number"
              min={10}
              max={10000}
              step={10}
              value={guestDraft}
              onChange={(e) => setGuestDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddGuestPreset();
                }
              }}
              placeholder="e.g. 250"
              className="w-28 h-8 px-2.5 rounded-lg border border-light-outline-variant bg-white font-mono text-xs tabular-nums focus:outline-none focus:border-[#411902]"
            />
            <button
              type="button"
              onClick={handleAddGuestPreset}
              className="h-8 px-3 rounded-lg bg-[#411902] text-[#FFFDF9] text-xs font-semibold inline-flex items-center gap-1 hover:bg-[#5B270A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
