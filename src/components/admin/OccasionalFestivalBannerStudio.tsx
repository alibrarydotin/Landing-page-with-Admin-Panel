import { useEffect, useState } from 'react';
import { Calendar, Check, Eye, Sparkles, X } from 'lucide-react';
import { useOms } from '../../context/OmsContext';
import {
  OccasionalFestivalBannerConfig,
  OccasionalFestivalTargetRoute,
} from '../../types/oms';
import {
  FESTIVAL_PRESETS,
  FestivalPresetDefinition,
  buildBannerFromPreset,
  getFestivalPreset,
  isOccasionalBannerLive,
} from '../../utils/festivalPresets';
import { OccasionalFestivalBanner } from '../storefront/OccasionalFestivalBanner';

const TARGET_ROUTE_OPTIONS: Array<{ value: OccasionalFestivalTargetRoute; label: string }> = [
  { value: 'menu', label: 'Menu & Gelato (#menu)' },
  { value: 'cake-studio', label: 'Custom Cake Studio (#cake-studio)' },
  { value: 'catering', label: 'Catering & Events (#catering)' },
  { value: 'food-exhibition', label: 'Food Exhibition (#food-exhibition)' },
];

export function OccasionalFestivalBannerStudio() {
  const { settings, updateSettings, showToast } = useOms();
  const [libraryOpen, setLibraryOpen] = useState(false);

  const [draft, setDraft] = useState<OccasionalFestivalBannerConfig>(() => {
    if (settings.occasionalBanner) return { ...settings.occasionalBanner };
    return buildBannerFromPreset(FESTIVAL_PRESETS[0], false);
  });

  useEffect(() => {
    if (settings.occasionalBanner) {
      setDraft({ ...settings.occasionalBanner });
    }
  }, [settings.occasionalBanner]);

  const activePreset = getFestivalPreset(draft.themeId);
  const liveNow = isOccasionalBannerLive(draft);

  const persistBanner = (next: OccasionalFestivalBannerConfig, toastMessage: string) => {
    const stamped: OccasionalFestivalBannerConfig = {
      ...next,
      updatedAtIso: new Date().toISOString(),
    };
    setDraft(stamped);
    updateSettings({
      ...settings,
      occasionalBanner: stamped,
    });
    showToast(toastMessage);
  };

  const handleTogglePublished = () => {
    const nextEnabled = !draft.enabled;
    persistBanner(
      { ...draft, enabled: nextEnabled },
      nextEnabled
        ? `Published "${draft.title}" banner live on storefront & drawer`
        : 'Occasional festival banner unpublished'
    );
  };

  const handleApplyPreset = (preset: FestivalPresetDefinition) => {
    const filled = buildBannerFromPreset(preset, draft.enabled);
    setDraft(filled);
    setLibraryOpen(false);
    showToast(`Applied ${preset.label} preset — tap Save & Publish to go live`);
  };

  const handleSave = () => {
    persistBanner(
      draft,
      draft.enabled
        ? `Saved & published "${draft.title}" across storefront`
        : `Saved "${draft.title}" draft (currently unpublished)`
    );
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Studio Toolbar Header */}
      <div className="rounded-2xl bg-[#FFFDF9] border border-[#E5D7CA] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-xl font-bold text-[#411902]">
              Occasional &amp; Festival Banner Studio
            </h2>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wide ${
                liveNow
                  ? 'bg-[#ECFDF5] text-[#1E6B43] border border-[#1E6B43]/30'
                  : 'bg-[#F5ECE2] text-[#6E5C53]'
              }`}
            >
              {liveNow ? 'Live on Storefront' : 'Unpublished Draft'}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#5C463B]">
            Publish animated festival banners inside the Mobile Drawer and as a dismissible ribbon on the Home storefront.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setLibraryOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#D8B26E] bg-gradient-to-r from-[#FDF6EC] to-[#F7E8D4] hover:from-[#FBF0E0] hover:to-[#F2DCB8] text-[#3B1D14] text-xs font-bold shadow-xs cursor-pointer transition-colors"
          >
            <Sparkles className="w-4 h-4 text-[#B8893E]" />
            <span>Open Festival Presets Library</span>
          </button>

          <button
            type="button"
            onClick={handleTogglePublished}
            role="switch"
            aria-checked={draft.enabled}
            className={`inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              draft.enabled
                ? 'bg-[#1E6B43] hover:bg-[#175535] text-white'
                : 'bg-[#2C1005] hover:bg-[#411902] text-[#FCE6B8]'
            }`}
          >
            <span>{draft.enabled ? 'Published Live' : 'Publish Occasional Banner'}</span>
            <span
              className={`w-8 h-4 rounded-full p-0.5 flex items-center transition-colors ${
                draft.enabled ? 'bg-white/30 justify-end' : 'bg-white/20 justify-start'
              }`}
            >
              <span className="w-3 h-3 rounded-full bg-white shadow-xs" />
            </span>
          </button>
        </div>
      </div>

      {/* Main Split: Editor Form + Live Mobile Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-7 rounded-2xl bg-[#FFFDF9] border border-[#E5D7CA] p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EFE3D7]">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#8A7265]">
                Selected Animated Theme
              </p>
              <p className="text-sm font-bold text-[#2C1005]">{activePreset.label}</p>
            </div>
            <button
              type="button"
              onClick={() => setLibraryOpen(true)}
              className="text-xs font-semibold text-[#A5374F] hover:underline cursor-pointer"
            >
              Switch Theme
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="flex flex-col gap-1 text-xs font-semibold text-[#52443D]">
              <span>Festival Headline *</span>
              <input
                type="text"
                value={draft.title}
                onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="e.g. Happy Diwali"
                className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-white text-[14px] sm:text-sm font-medium text-[#1D1B17] focus:outline-none focus:border-[#411902]"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-[#52443D]">
              <span>1-Tap Promo Code (Optional)</span>
              <input
                type="text"
                value={draft.promoCode || ''}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, promoCode: e.target.value.toUpperCase() }))
                }
                placeholder="e.g. NEWYEAR15"
                className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-white font-mono text-[14px] sm:text-sm font-medium text-[#1D1B17] uppercase focus:outline-none focus:border-[#411902]"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1 text-xs font-semibold text-[#52443D]">
            <span>Offer Subtitle</span>
            <textarea
              rows={2}
              value={draft.subtitle}
              onChange={(e) => setDraft((prev) => ({ ...prev, subtitle: e.target.value }))}
              placeholder="e.g. Flat 15% Off on Royal Cakes & Gelato Tubs"
              className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-white text-[14px] sm:text-sm font-medium text-[#1D1B17] focus:outline-none focus:border-[#411902]"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <label className="flex flex-col gap-1 text-xs font-semibold text-[#52443D]">
              <span>Button Label</span>
              <input
                type="text"
                value={draft.ctaLabel || ''}
                onChange={(e) => setDraft((prev) => ({ ...prev, ctaLabel: e.target.value }))}
                placeholder="Order Festive Specials"
                className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-white text-[14px] sm:text-sm font-medium text-[#1D1B17] focus:outline-none focus:border-[#411902]"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-[#52443D]">
              <span>Target Section</span>
              <select
                value={draft.targetRoute}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    targetRoute: e.target.value as OccasionalFestivalTargetRoute,
                  }))
                }
                className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-white text-[14px] sm:text-sm font-medium text-[#1D1B17] focus:outline-none focus:border-[#411902]"
              >
                {TARGET_ROUTE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-[#52443D]">
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                <span>Auto-Expiry Date</span>
              </span>
              <input
                type="date"
                value={draft.expiryDate || ''}
                onChange={(e) => setDraft((prev) => ({ ...prev, expiryDate: e.target.value }))}
                className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-white font-mono text-[14px] sm:text-sm font-medium text-[#1D1B17] focus:outline-none focus:border-[#411902]"
              />
            </label>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-end gap-2.5 border-t border-[#EFE3D7]">
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#411902] hover:bg-[#5C2E14] text-[#FFF8F0] text-xs font-bold shadow-xs cursor-pointer transition-colors"
            >
              <Check className="w-4 h-4" />
              <span>Save Banner Settings</span>
            </button>
          </div>
        </div>

        {/* Live Mobile Preview */}
        <div className="xl:col-span-5 rounded-2xl bg-[#230B10] border border-[#D8B26E]/40 p-5 text-[#FAF3E8] shadow-md space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#E5C687]">
            <Eye className="w-4 h-4" />
            <span>Live Mobile Drawer Preview</span>
          </div>
          <div className="rounded-2xl bg-gradient-to-br from-[#2B0E14] via-[#3D151D] to-[#230B10] p-3.5 border border-white/10">
            <OccasionalFestivalBanner
              banner={draft}
              variant="preview"
              onNavigate={() => {}}
              onCopied={(c) => showToast(`Copied ${c}`)}
            />
          </div>
          <p className="text-[11px] text-[#FAF3E8]/65 leading-relaxed">
            Changes sync immediately to Firestore storefront settings with zero extra database rules required.
          </p>
        </div>
      </div>

      {/* Festival Library Modal */}
      {libraryOpen && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Festival Presets Library"
          onClick={() => setLibraryOpen(false)}
        >
          <div
            className="w-full max-w-4xl max-h-[88vh] rounded-3xl bg-[#FDF9F3] border border-[#D8B26E]/60 shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-gradient-to-r from-[#2B0E14] to-[#3D151D] text-[#FFF9F0] flex items-center justify-between gap-3 shrink-0">
              <div>
                <h3 className="font-serif text-lg font-bold">Festival Presets Library</h3>
                <p className="text-xs text-[#E5C687]">
                  Select any animated theme to auto-fill greeting, colors, promo code &amp; offer copy in one click.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLibraryOpen(false)}
                aria-label="Close festival library"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {FESTIVAL_PRESETS.map((preset) => {
                const selected = draft.themeId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleApplyPreset(preset)}
                    className={`rounded-2xl p-4 text-left relative overflow-hidden border transition-all hover:scale-[1.01] cursor-pointer ${
                      selected ? 'ring-2 ring-[#D8B26E] ring-offset-2' : ''
                    }`}
                    style={{ background: preset.bgGradient, borderColor: preset.borderColor }}
                  >
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider mb-2"
                      style={{ backgroundColor: preset.badgeBg, color: preset.badgeText }}
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>{preset.eyebrow}</span>
                    </span>
                    <p className="font-serif text-base font-bold text-[#FFF9F0] leading-tight">
                      {preset.defaultTitle}
                    </p>
                    <p className="text-xs text-[#FAF3E8]/80 mt-1 leading-snug">
                      {preset.defaultSubtitle}
                    </p>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-full bg-white/15 text-[#FFF3CC]">
                        {preset.defaultPromoCode}
                      </span>
                      <span className="text-[11px] font-bold text-[#F3D79B]">
                        {selected ? 'Selected' : 'Use Theme →'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
