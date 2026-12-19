import React, { useEffect, useState } from 'react';
import {
  Clock,
  MessageSquareQuote,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useOms } from '../../context/OmsContext';
import {
  StorefrontCraftPillar,
  StorefrontCraftPillarIcon,
  StorefrontReviewHighlight,
} from '../../types/oms';
import {
  CRAFT_PILLAR_ICON_OPTIONS,
  DEFAULT_CRAFT_PILLARS,
  DEFAULT_PICKUP_SLOTS,
  DEFAULT_REVIEW_HIGHLIGHTS,
  resolveCraftPillars,
  resolvePickupSlots,
  resolveReviewHighlights,
} from '../../utils/storefrontLists';

export function AdminStorefrontListsCard() {
  const { settings, updateSettings, showToast } = useOms();

  const [pickupSlots, setPickupSlots] = useState<string[]>(() => resolvePickupSlots(settings));
  const [highlights, setHighlights] = useState<StorefrontReviewHighlight[]>(() =>
    resolveReviewHighlights(settings)
  );
  const [pillars, setPillars] = useState<StorefrontCraftPillar[]>(() =>
    resolveCraftPillars(settings)
  );

  const [newSlot, setNewSlot] = useState('');
  const [newHighlightLabel, setNewHighlightLabel] = useState('');
  const [newHighlightSnippet, setNewHighlightSnippet] = useState('');

  useEffect(() => {
    setPickupSlots(resolvePickupSlots(settings));
    setHighlights(resolveReviewHighlights(settings));
    setPillars(resolveCraftPillars(settings));
  }, [settings.pickupSlots, settings.reviewHighlights, settings.craftPillars]);

  const handleSave = () => {
    const cleanSlots = pickupSlots.map((s) => s.trim()).filter(Boolean);
    const cleanHighlights = highlights
      .map((h) => ({ label: h.label.trim(), snippet: h.snippet.trim() }))
      .filter((h) => h.label && h.snippet);
    const cleanPillars = pillars
      .map((p) => ({ icon: p.icon, title: p.title.trim(), text: p.text.trim() }))
      .filter((p) => p.title && p.text);

    updateSettings({
      ...settings,
      pickupSlots: cleanSlots.length > 0 ? cleanSlots : DEFAULT_PICKUP_SLOTS,
      reviewHighlights: cleanHighlights.length > 0 ? cleanHighlights : DEFAULT_REVIEW_HIGHLIGHTS,
      craftPillars: cleanPillars.length > 0 ? cleanPillars : DEFAULT_CRAFT_PILLARS,
    });
    showToast('Storefront pickup slots, review highlights & craft pillars synced live!');
  };

  const addSlot = () => {
    const cleaned = newSlot.trim();
    if (!cleaned) return;
    if (!pickupSlots.some((s) => s.toLowerCase() === cleaned.toLowerCase())) {
      setPickupSlots((prev) => [...prev, cleaned]);
    }
    setNewSlot('');
  };

  const addHighlight = () => {
    const label = newHighlightLabel.trim();
    const snippet = newHighlightSnippet.trim();
    if (!label || !snippet) {
      showToast('Enter both highlight label and review sentence');
      return;
    }
    setHighlights((prev) => [...prev, { label, snippet }]);
    setNewHighlightLabel('');
    setNewHighlightSnippet('');
  };

  const addPillar = () => {
    setPillars((prev) => [
      ...prev,
      {
        icon: 'sparkles',
        title: 'New Craft Pillar',
        text: 'Describe the ingredient, craft method, or promise guests experience.',
      },
    ]);
  };

  return (
    <section className="rounded-2xl border border-[#C99B63]/45 bg-[#FFFDF9] p-6 shadow-xs flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-light-outline-variant/50 pb-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#9A6B2F]">
            Live Customer Storefront Lists
          </p>
          <h3 className="font-display text-xl font-bold text-[#2A160B] mt-0.5">
            Pickup Time Slots, Review Quick Highlights &amp; About Craft Pillars
          </h3>
          <p className="text-xs text-light-on-surface-variant mt-1 max-w-2xl">
            Manage the storefront checkout, reviews form, and About page lists that previously used
            static defaults. Changes reflect live across the customer portal after saving.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSave}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#411902] text-[#FFFDF9] text-xs font-semibold hover:bg-[#5B270A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
          <span>Save &amp; Sync Storefront Lists</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 1. Cart Checkout Pickup Slots */}
        <div className="rounded-xl border border-light-outline-variant/70 bg-white p-4 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#F5ECE0] text-[#411902] flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-title text-sm font-bold text-light-on-surface">
                  Cart Checkout Pickup Time Slots
                </h4>
                <p className="text-[11px] text-light-on-surface-variant mt-0.5">
                  Shown in the customer cart drawer when Self Pickup is chosen.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPickupSlots(DEFAULT_PICKUP_SLOTS)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-light-outline-variant/70 text-[10px] font-semibold text-light-on-surface-variant hover:text-[#411902] cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>

          <div className="flex flex-col gap-1.5">
            {pickupSlots.map((slot, idx) => (
              <div key={`${idx}`} className="flex items-center gap-2">
                <input
                  type="text"
                  value={slot}
                  onChange={(e) =>
                    setPickupSlots((prev) =>
                      prev.map((s, i) => (i === idx ? e.target.value : s))
                    )
                  }
                  className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-light-outline-variant/80 bg-[#FFFDF9] text-xs text-light-on-surface focus:outline-none focus:border-[#411902]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (pickupSlots.length <= 1) return;
                    setPickupSlots((prev) => prev.filter((_, i) => i !== idx));
                  }}
                  disabled={pickupSlots.length <= 1}
                  aria-label="Remove pickup slot"
                  className="w-9 h-9 rounded-lg border border-light-outline-variant/60 text-[#85746C] hover:text-[#A5374F] hover:border-[#A5374F]/40 flex items-center justify-center disabled:opacity-30 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-2 pt-2 border-t border-light-outline-variant/40">
            <input
              type="text"
              value={newSlot}
              onChange={(e) => setNewSlot(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addSlot();
                }
              }}
              placeholder="e.g. Tomorrow · 12:30 PM"
              className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-light-outline-variant bg-white text-xs focus:outline-none focus:border-[#411902]"
            />
            <button
              type="button"
              onClick={addSlot}
              className="h-9 px-3 rounded-lg bg-[#411902] text-[#FFFDF9] text-xs font-semibold inline-flex items-center gap-1 hover:bg-[#5B270A] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
        </div>

        {/* 2. Reviews Quick Praise Highlight Chips */}
        <div className="rounded-xl border border-light-outline-variant/70 bg-white p-4 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#F5ECE0] text-[#411902] flex items-center justify-center shrink-0">
                <MessageSquareQuote className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-title text-sm font-bold text-light-on-surface">
                  Reviews Quick Praise Highlights
                </h4>
                <p className="text-[11px] text-light-on-surface-variant mt-0.5">
                  One-tap praise buttons in the Write a Review form that insert a snippet.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setHighlights(DEFAULT_REVIEW_HIGHLIGHTS)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-light-outline-variant/70 text-[10px] font-semibold text-light-on-surface-variant hover:text-[#411902] cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>

          <div className="flex flex-col gap-2 max-h-56 overflow-y-auto pr-1">
            {highlights.map((h, idx) => (
              <div
                key={idx}
                className="rounded-lg border border-light-outline-variant/60 bg-[#FAF6F0] p-2.5 flex flex-col gap-1.5"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={h.label}
                    onChange={(e) =>
                      setHighlights((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, label: e.target.value } : item
                        )
                      )
                    }
                    placeholder="Button label"
                    className="flex-1 min-w-0 h-8 px-2.5 rounded-md border border-light-outline-variant/70 bg-white text-xs font-semibold text-[#2A160B] focus:outline-none focus:border-[#411902]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (highlights.length <= 1) return;
                      setHighlights((prev) => prev.filter((_, i) => i !== idx));
                    }}
                    disabled={highlights.length <= 1}
                    aria-label="Remove highlight"
                    className="w-8 h-8 rounded-md text-[#85746C] hover:text-[#A5374F] flex items-center justify-center disabled:opacity-30 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <input
                  type="text"
                  value={h.snippet}
                  onChange={(e) =>
                    setHighlights((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, snippet: e.target.value } : item
                      )
                    )
                  }
                  placeholder="Text inserted into the review box"
                  className="w-full h-8 px-2.5 rounded-md border border-light-outline-variant/60 bg-white text-[11px] text-[#52443D] focus:outline-none focus:border-[#411902]"
                />
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-1.5 pt-2 border-t border-light-outline-variant/40">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newHighlightLabel}
                onChange={(e) => setNewHighlightLabel(e.target.value)}
                placeholder="Label (e.g. Fast Service)"
                className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border border-light-outline-variant bg-white text-xs focus:outline-none focus:border-[#411902]"
              />
              <button
                type="button"
                onClick={addHighlight}
                className="h-8 px-3 rounded-lg bg-[#411902] text-[#FFFDF9] text-xs font-semibold inline-flex items-center gap-1 hover:bg-[#5B270A] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
            <input
              type="text"
              value={newHighlightSnippet}
              onChange={(e) => setNewHighlightSnippet(e.target.value)}
              placeholder="Snippet inserted when clicked (e.g. Quick, polite counter service.)"
              className="w-full h-8 px-2.5 rounded-lg border border-light-outline-variant bg-white text-[11px] focus:outline-none focus:border-[#411902]"
            />
          </div>
        </div>
      </div>

      {/* 3. About Page Brand Craft Pillars */}
      <div className="rounded-xl border border-light-outline-variant/70 bg-white p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#F5ECE0] text-[#411902] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h4 className="font-title text-sm font-bold text-light-on-surface">
                About Page — Brand Craft Pillars
              </h4>
              <p className="text-[11px] text-light-on-surface-variant mt-0.5">
                Cards shown under &ldquo;What Goes Into Every Batch&rdquo; on the Storefront About
                page.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPillars(DEFAULT_CRAFT_PILLARS)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-light-outline-variant/70 text-[10px] font-semibold text-light-on-surface-variant hover:text-[#411902] cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              onClick={addPillar}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-[#411902] text-[#FFFDF9] text-xs font-semibold hover:bg-[#5B270A] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Pillar</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {pillars.map((pillar, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-light-outline-variant/70 bg-[#FAF6F0] p-3.5 flex flex-col gap-2"
            >
              <div className="flex items-center gap-2">
                <select
                  value={pillar.icon}
                  onChange={(e) =>
                    setPillars((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? { ...item, icon: e.target.value as StorefrontCraftPillarIcon }
                          : item
                      )
                    )
                  }
                  className="flex-1 min-w-0 h-8 px-2 rounded-md border border-light-outline-variant/80 bg-white text-[11px] font-semibold text-[#2A160B] focus:outline-none focus:border-[#411902]"
                >
                  {CRAFT_PILLAR_ICON_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    if (pillars.length <= 1) return;
                    setPillars((prev) => prev.filter((_, i) => i !== idx));
                  }}
                  disabled={pillars.length <= 1}
                  aria-label="Remove craft pillar"
                  className="w-8 h-8 rounded-md text-[#85746C] hover:text-[#A5374F] flex items-center justify-center disabled:opacity-30 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <input
                type="text"
                value={pillar.title}
                onChange={(e) =>
                  setPillars((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, title: e.target.value } : item))
                  )
                }
                placeholder="Pillar title"
                className="w-full h-8 px-2.5 rounded-md border border-light-outline-variant/80 bg-white text-xs font-bold text-[#2A160B] focus:outline-none focus:border-[#411902]"
              />
              <textarea
                rows={3}
                value={pillar.text}
                onChange={(e) =>
                  setPillars((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, text: e.target.value } : item))
                  )
                }
                placeholder="Short story or craft promise..."
                className="w-full px-2.5 py-1.5 rounded-md border border-light-outline-variant/70 bg-white text-[11px] leading-relaxed text-[#52443D] focus:outline-none focus:border-[#411902]"
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
