import React, { useEffect, useState } from 'react';
import { ImageUrlInputBar } from '../common/ImageUrlInputBar';
import {
  Check,
  ImagePlus,
  Palette,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Type,
  X,
} from 'lucide-react';
import { CatalogueHubHeroConfig } from '../../types/oms';
import {
  CATALOGUE_HERO_EFFECT_OPTIONS,
  CATALOGUE_HERO_HEIGHT_OPTIONS,
  CATALOGUE_HERO_THEME_PRESETS,
  DEFAULT_CATALOGUE_HUB_HERO,
  hexToRgba,
  resolveCatalogueHubHero,
} from '../../utils/catalogueHero';
import { CUSTOM_PAGE_IMAGE_PRESETS } from '../../utils/customPages';
import { uploadCatalogueMediaFile } from '../../services/masterCatalogueService';
import {
  bumpImageCacheVersion,
  resolveVersionedImageUrl,
  stripImageCacheBustParam,
} from '../../utils/smartCloudDedupe';
import { extractCloudAssetDisplayInfo } from '../../utils/semanticCloudNaming';

interface CatalogueHeroStudioModalProps {
  open: boolean;
  initialConfig?: Partial<CatalogueHubHeroConfig> | null;
  onClose: () => void;
  onSave: (config: CatalogueHubHeroConfig) => void;
}

type StudioTab = 'themes' | 'banner' | 'effects' | 'copy';

export const CatalogueHeroStudioModal: React.FC<CatalogueHeroStudioModalProps> = ({
  open,
  initialConfig,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<CatalogueHubHeroConfig>(() =>
    resolveCatalogueHubHero(initialConfig)
  );
  const [activeTab, setActiveTab] = useState<StudioTab>('themes');
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (open) {
      setDraft(resolveCatalogueHubHero(initialConfig));
      setActiveTab('themes');
    }
  }, [open, initialConfig]);

  if (!open) return null;

  const update = (patch: Partial<CatalogueHubHeroConfig>) =>
    setDraft((prev) => ({ ...prev, ...patch }));

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const url = stripImageCacheBustParam(
        await uploadCatalogueMediaFile(file, 'pages', {
          forceFreshUpload: true,
          sectionTitle: 'Catalogue Hero & Theme Studio',
          itemTitle: draft.headline || 'Catalogue Hero Banner',
        })
      );
      bumpImageCacheVersion(url, Date.now());
      update({ bannerImageUrl: url, showBannerImage: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Banner upload failed — verify cloud settings.';
      window.console.error('Catalogue hero upload failed:', msg);
    } finally {
      setUploading(false);
    }
  };

  const alphaStart = Math.min(0.97, Math.max(0.55, draft.overlayOpacity / 100 + 0.18));
  const alphaMid = Math.min(0.92, Math.max(0.35, draft.overlayOpacity / 100));
  const alphaEnd = Math.min(0.88, Math.max(0.22, draft.overlayOpacity / 100 - 0.14));

  const previewOverlayBg = draft.showBannerImage && draft.bannerImageUrl
    ? `linear-gradient(115deg, ${hexToRgba(draft.gradientStart, alphaStart)} 0%, ${hexToRgba(draft.gradientMid, alphaMid)} 52%, ${hexToRgba(draft.gradientEnd, alphaEnd)} 100%)`
    : `linear-gradient(125deg, ${draft.gradientStart} 0%, ${draft.gradientMid} 52%, ${draft.gradientEnd} 100%)`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-5 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hero-studio-modal-title"
    >
      <div className="w-full max-w-4xl rounded-3xl bg-[#FFFDF9] border border-[#D7C2B9] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 bg-[#FFF8F0] border-b border-[#D7C2B9] flex items-center justify-between gap-3">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#A5374F] block">
              Catalogue Hero &amp; Theme Studio
            </span>
            <h2
              id="hero-studio-modal-title"
              className="font-headline text-lg sm:text-xl font-bold text-[#411902]"
            >
              Design Your Luxury Catalogue Banner
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-[#411902]/10 text-[#411902] cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Preview Canvas */}
        <div className="px-5 pt-4 pb-3 bg-[#F6EFE6] border-b border-[#E7D8CD]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#6E5B4F]">
              Live Customer Preview
            </span>
            <span className="text-[10px] font-mono text-[#8C7A72] capitalize">
              {draft.bannerHeight} · {draft.effectStyle.replace('_', ' ')}
            </span>
          </div>

          <div
            className={`relative overflow-hidden rounded-2xl border shadow-lg transition-all duration-300 ${
              draft.bannerHeight === 'compact'
                ? 'p-5'
                : draft.bannerHeight === 'grand'
                  ? 'p-8 sm:p-10'
                  : 'p-6 sm:p-8'
            }`}
            style={{
              borderColor: hexToRgba(draft.accentColor, 0.35),
              backgroundColor: draft.gradientStart,
              color: draft.textColor,
            }}
          >
            {draft.showBannerImage && draft.bannerImageUrl && (
              <img
                src={resolveVersionedImageUrl(draft.bannerImageUrl)}
                alt="Hero Preview"
                className="absolute inset-0 w-full h-full object-cover scale-105"
              />
            )}
            <div
              aria-hidden="true"
              className="absolute inset-0"
              style={{ background: previewOverlayBg }}
            />

            {/* Effect Overlays */}
            {draft.effectStyle === 'gold_shimmer' && (
              <>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-2.5 rounded-xl border"
                  style={{ borderColor: hexToRgba(draft.accentColor, 0.28) }}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background: `linear-gradient(120deg, transparent 20%, ${hexToRgba(draft.accentColor, 0.14)} 48%, transparent 72%)`,
                  }}
                />
              </>
            )}
            {draft.effectStyle === 'silk_glow' && (
              <>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-20 -right-16 w-72 h-72 rounded-full blur-3xl"
                  style={{ backgroundColor: hexToRgba(draft.accentColor, 0.26) }}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-24 -left-16 w-64 h-64 rounded-full blur-3xl"
                  style={{ backgroundColor: hexToRgba(draft.gradientEnd, 0.45) }}
                />
              </>
            )}
            {draft.effectStyle === 'editorial_vignette' && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  boxShadow: 'inset 0 0 90px rgba(0,0,0,0.65)',
                }}
              />
            )}

            <div className="relative max-w-xl space-y-2">
              <span
                className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.22em]"
                style={{ color: draft.accentColor }}
              >
                <Sparkles className="w-3 h-3" />
                {draft.eyebrow}
              </span>
              <h3
                className="text-xl sm:text-2xl font-bold leading-tight"
                style={{
                  fontFamily: '"Playfair Display", Georgia, serif',
                  color: draft.textColor,
                }}
              >
                {draft.headline}
              </h3>
              <p
                className="text-xs line-clamp-2 leading-relaxed opacity-90"
                style={{ color: draft.textColor }}
              >
                {draft.subtitle}
              </p>
              <div className="pt-1.5 max-w-xs">
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/95 text-[#5E4A3E] text-[11px] shadow-sm">
                  <Search className="w-3.5 h-3.5 shrink-0 opacity-65" />
                  <span className="truncate">{draft.searchPlaceholder}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Control Tabs */}
        <div className="grid grid-cols-4 border-b border-[#E7D8CD] bg-white">
          {(
            [
              { id: 'themes', label: 'Color Themes', icon: Palette },
              { id: 'banner', label: 'Banner Photo', icon: ImagePlus },
              { id: 'effects', label: 'Effects & Size', icon: Sparkles },
              { id: 'copy', label: 'Text & Titles', icon: Type },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-2.5 px-2 flex items-center justify-center gap-1.5 text-xs font-semibold border-b-2 transition cursor-pointer ${
                  active
                    ? 'border-[#411902] bg-[#FFF8F0]/70 text-[#411902]'
                    : 'border-transparent text-[#6E5B4F] hover:text-[#411902]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{tab.label}</span>
                <span className="sm:hidden">{tab.label.split(' ')[0]}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {activeTab === 'themes' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {CATALOGUE_HERO_THEME_PRESETS.map((preset) => {
                  const selected = draft.themePresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        update({
                          themePresetId: preset.id,
                          gradientStart: preset.gradientStart,
                          gradientMid: preset.gradientMid,
                          gradientEnd: preset.gradientEnd,
                          accentColor: preset.accentColor,
                          textColor: preset.textColor,
                          effectStyle: preset.effectStyle,
                          ...(preset.recommendedBanner && !draft.bannerImageUrl
                            ? { bannerImageUrl: preset.recommendedBanner, showBannerImage: true }
                            : {}),
                        })
                      }
                      className={`text-left rounded-2xl border p-2.5 transition cursor-pointer bg-white ${
                        selected
                          ? 'border-[#411902] ring-2 ring-[#411902]/15'
                          : 'border-[#E7D8CD] hover:border-[#411902]/50'
                      }`}
                    >
                      <div
                        className="h-12 rounded-xl mb-2 relative flex items-center justify-end px-2.5"
                        style={{
                          background: `linear-gradient(115deg, ${preset.gradientStart} 0%, ${preset.gradientMid} 52%, ${preset.gradientEnd} 100%)`,
                        }}
                      >
                        <span
                          className="w-4 h-4 rounded-full border border-white/60 shadow-xs"
                          style={{ backgroundColor: preset.accentColor }}
                        />
                        {selected && (
                          <span className="absolute top-1.5 left-1.5 w-5 h-5 rounded-full bg-white text-[#411902] flex items-center justify-center shadow-xs">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                      <span className="block text-xs font-bold text-[#411902]">{preset.name}</span>
                      <span className="block text-[10.5px] text-[#6E5B4F]">{preset.tagline}</span>
                    </button>
                  );
                })}
              </div>

              {/* Fine-tune Custom Colors */}
              <div className="rounded-2xl bg-[#FFF8F0] border border-[#E7D8CD] p-3.5 space-y-2.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#411902] block">
                  Custom Color Fine-Tuning
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {(
                    [
                      { key: 'gradientStart', label: 'Start' },
                      { key: 'gradientMid', label: 'Middle' },
                      { key: 'gradientEnd', label: 'End' },
                      { key: 'accentColor', label: 'Gold Accent' },
                      { key: 'textColor', label: 'Text' },
                    ] as const
                  ).map((item) => (
                    <label key={item.key} className="block space-y-1">
                      <span className="text-[10.5px] font-medium text-[#5E4A3E] block">
                        {item.label}
                      </span>
                      <div className="flex items-center gap-1.5 rounded-lg border border-[#D7C2B9] bg-white px-2 py-1">
                        <input
                          type="color"
                          value={draft[item.key]}
                          onChange={(e) =>
                            update({ [item.key]: e.target.value, themePresetId: 'custom' })
                          }
                          className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                        />
                        <span className="font-mono text-[10px] text-[#411902]">
                          {draft[item.key].toUpperCase()}
                        </span>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'banner' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[#FFF8F0] border border-[#E7D8CD]">
                <label className="flex items-center gap-2 text-xs font-semibold text-[#411902] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.showBannerImage}
                    onChange={(e) => update({ showBannerImage: e.target.checked })}
                  />
                  Show background banner photo behind the headline
                </label>

                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#411902] text-white text-xs font-semibold hover:bg-[#5B2606] cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5" />
                  {uploading ? 'Uploading...' : 'Upload Own Photo'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleUpload}
                    className="hidden"
                  />
                </label>
              </div>

              {/* Overlay Darkness Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#411902]">
                    Color Overlay Darkness (keeps text easy to read)
                  </span>
                  <span className="font-mono font-bold text-[#411902]">
                    {draft.overlayOpacity}%
                  </span>
                </div>
                <input
                  type="range"
                  min={25}
                  max={95}
                  value={draft.overlayOpacity}
                  onChange={(e) => update({ overlayOpacity: Number(e.target.value) })}
                  className="w-full accent-[#411902]"
                />
              </div>

              {/* Curated Luxury Photo Presets */}
              <div className="space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#411902] block">
                  Ready Luxury Banner Photos
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {CUSTOM_PAGE_IMAGE_PRESETS.map((img) => {
                    const active = draft.showBannerImage && draft.bannerImageUrl === img.url;
                    return (
                      <button
                        key={img.url}
                        type="button"
                        onClick={() => update({ bannerImageUrl: img.url, showBannerImage: true })}
                        className={`group relative rounded-xl overflow-hidden border h-20 cursor-pointer ${
                          active
                            ? 'border-[#411902] ring-2 ring-[#411902]/25'
                            : 'border-[#E7D8CD] hover:border-[#411902]/60'
                        }`}
                      >
                        <img
                          src={img.url}
                          alt={img.label}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                        <span className="absolute bottom-1 left-2 right-2 text-[10px] font-semibold text-white truncate text-left">
                          {img.label}
                        </span>
                        {active && (
                          <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-white text-[#411902] flex items-center justify-center shadow-xs">
                            <Check className="w-2.5 h-2.5" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Direct Image URL */}
              <ImageUrlInputBar
                compact
                label="Or paste a Banner Image URL"
                placeholder="https://... (Cloudinary, R2, ImageKit, ImgBB or /images/...)"
                initialValue={
                  draft.bannerImageUrl && !draft.bannerImageUrl.startsWith('data:')
                    ? draft.bannerImageUrl
                    : ''
                }
                onApply={(url) => {
                  const clean = stripImageCacheBustParam(url);
                  bumpImageCacheVersion(clean);
                  update({ bannerImageUrl: clean, showBannerImage: true });
                }}
              />
              {draft.bannerImageUrl && (() => {
                const info = extractCloudAssetDisplayInfo(draft.bannerImageUrl, {
                  sectionTitle: 'Catalogue Hero & Theme Studio',
                  itemTitle: draft.headline || 'Catalogue Hero Banner',
                });
                return (
                  <div className="rounded-lg bg-[#FFF8F0] border border-[#E5D4C8] px-3 py-2 text-[11px]">
                    <div className="font-semibold text-[#411902] font-mono truncate" title={info.fileName}>
                      {info.fileName}
                    </div>
                    <div className="text-[10px] text-[#6E5B4F] font-mono truncate" title={info.fullPath}>
                      {info.providerLabel} · Folder: {info.folderPath}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {activeTab === 'effects' && (
            <div className="space-y-5">
              <div className="space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#411902] block">
                  Luxury Finish Effect
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {CATALOGUE_HERO_EFFECT_OPTIONS.map((opt) => {
                    const active = draft.effectStyle === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => update({ effectStyle: opt.id })}
                        className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                          active
                            ? 'border-[#411902] bg-[#FFF8F0] text-[#411902] ring-1 ring-[#411902]/15'
                            : 'border-[#E7D8CD] bg-white text-[#5E4A3E] hover:bg-[#FFF8F0]/50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold">{opt.label}</span>
                          {active && <Check className="w-3.5 h-3.5 text-[#A5374F]" />}
                        </div>
                        <span className="text-[11px] opacity-80 block mt-0.5">{opt.hint}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#411902] block">
                  Banner Height
                </span>
                <div className="grid grid-cols-3 gap-2.5">
                  {CATALOGUE_HERO_HEIGHT_OPTIONS.map((h) => {
                    const active = draft.bannerHeight === h.id;
                    return (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => update({ bannerHeight: h.id })}
                        className={`py-2.5 px-3 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                          active
                            ? 'border-[#411902] bg-[#411902] text-white'
                            : 'border-[#E7D8CD] bg-white text-[#411902] hover:bg-[#FFF8F0]'
                        }`}
                      >
                        {h.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'copy' && (
            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#411902] mb-1">
                  Top Small Label (Eyebrow)
                </label>
                <input
                  type="text"
                  value={draft.eyebrow}
                  onChange={(e) => update({ eyebrow: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] text-xs bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#411902] mb-1">
                  Main Headline
                </label>
                <input
                  type="text"
                  value={draft.headline}
                  onChange={(e) => update({ headline: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] text-sm font-semibold bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#411902] mb-1">
                  Subtitle Description
                </label>
                <textarea
                  rows={3}
                  value={draft.subtitle}
                  onChange={(e) => update({ subtitle: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] text-xs bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#411902] mb-1">
                  Search Box Placeholder
                </label>
                <input
                  type="text"
                  value={draft.searchPlaceholder}
                  onChange={(e) => update({ searchPlaceholder: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] text-xs bg-white"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-[#FFF8F0] border-t border-[#D7C2B9] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setDraft({ ...DEFAULT_CATALOGUE_HUB_HERO })}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs font-semibold text-[#6E5B4F] hover:text-[#411902] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to Royal Default
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs font-semibold text-[#411902] hover:bg-[#FFF8F0] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onSave({
                  ...draft,
                  bannerImageUrl: stripImageCacheBustParam(draft.bannerImageUrl || ''),
                });
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#411902] text-white text-xs font-semibold hover:bg-[#5B2606] cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Save &amp; Apply Theme
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
