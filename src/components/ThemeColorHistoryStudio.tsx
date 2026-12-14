import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BookmarkPlus,
  Check,
  History,
  Palette,
  Pencil,
  RotateCcw,
  Shuffle,
  Sliders,
  Sparkles,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import { INITIAL_THEME, THEME_PRESETS } from '../data/extendedSeedData';
import {
  BackdropEffect,
  BodyFontOption,
  ButtonStyleEffect,
  CardElevationEffect,
  CardHoverEffect,
  DisplayFontOption,
  EffectIntensity,
  HeaderStyleEffect,
  HeroMotionEffect,
  LandingThemeSettings,
  SavedThemePreset,
  ScrollRevealEffect,
} from '../types/oms';
import {
  createThemeSnapshotEntry,
  generateHarmoniousPalette,
  getCardRadiusPx,
  getContrastBadge,
  getContrastRatio,
  isSameThemeVisualSignature,
  isValidHexInput,
  normalizeHex,
} from '../utils/themeEffects';

type StudioTab = 'colors' | 'effects' | 'typography';

const DISPLAY_FONTS: DisplayFontOption[] = [
  'Playfair Display',
  'Fraunces',
  'Cormorant Garamond',
  'Bodoni Moda',
  'Outfit',
  'Bricolage Grotesque',
];

const BODY_FONTS: BodyFontOption[] = [
  'Raleway',
  'Plus Jakarta Sans',
  'DM Sans',
  'Manrope',
  'Lora',
  'Source Serif 4',
];

const CARD_ELEVATION_OPTIONS: Array<{ id: CardElevationEffect; label: string; hint: string }> = [
  { id: 'hairline', label: 'Crisp Hairline', hint: 'Clean 1px border, zero shadow' },
  { id: 'soft-shadow', label: 'Soft Shadow', hint: 'Balanced artisanal elevation' },
  { id: 'frosted-glass', label: 'Frosted Glass', hint: 'Translucent blur surface' },
  { id: 'layered-editorial', label: 'Editorial Depth', hint: 'Rich multi-layer shadow' },
];

const CARD_HOVER_OPTIONS: Array<{ id: CardHoverEffect; label: string; hint: string }> = [
  { id: 'gentle-lift', label: 'Gentle Lift', hint: 'Smooth upward glide' },
  { id: 'shine-sweep', label: 'Satin Shine', hint: 'Silk light sheen across card' },
  { id: 'zoom-tilt', label: 'Zoom & Tilt', hint: 'Dynamic photo pop & micro-tilt' },
  { id: 'glow-border', label: 'Accent Glow', hint: 'Soft brand ring illuminate' },
  { id: 'none', label: 'Calm Static', hint: 'No hover transform' },
];

const BUTTON_STYLE_OPTIONS: Array<{ id: ButtonStyleEffect; label: string; hint: string }> = [
  { id: 'solid', label: 'Classic Solid', hint: 'Clean single brand fill' },
  { id: 'gradient-luxe', label: 'Luxe Gradient', hint: 'Primary to accent gradient' },
  { id: 'soft-pill-glow', label: 'Velvet Glow', hint: 'Soft colored ambient glow' },
  { id: 'outline-editorial', label: 'Editorial Outline', hint: 'Framed transparent button' },
];

const HERO_MOTION_OPTIONS: Array<{ id: HeroMotionEffect; label: string }> = [
  { id: 'ken-burns', label: 'Cinema Ken Burns' },
  { id: 'zoom-breathe', label: 'Slow Zoom Breathe' },
  { id: 'parallax-pan', label: 'Smooth Side Pan' },
  { id: 'silk-fade', label: 'Calm Silk Fade' },
];

const BACKDROP_OPTIONS: Array<{ id: BackdropEffect; label: string; hint: string }> = [
  { id: 'clean', label: 'Clean Canvas', hint: 'Solid page color' },
  { id: 'warm-aurora', label: 'Soft Aurora', hint: 'Dual-tone radial glow' },
  { id: 'linen-grain', label: 'Artisanal Paper', hint: 'Subtle linen grain texture' },
  { id: 'mesh-silk', label: 'Silk Mesh', hint: 'Multi-point ambient wash' },
];

const HEADER_STYLE_OPTIONS: Array<{ id: HeaderStyleEffect; label: string }> = [
  { id: 'frosted', label: 'Frosted Glass' },
  { id: 'solid', label: 'Crisp Solid' },
  { id: 'floating', label: 'Floating Bar' },
  { id: 'brand-tint', label: 'Brand Tinted' },
];

const REVEAL_OPTIONS: Array<{ id: ScrollRevealEffect; label: string }> = [
  { id: 'fade-up', label: 'Smooth Fade Up' },
  { id: 'blur-in', label: 'Soft Focus In' },
  { id: 'instant', label: 'Instant Crisp' },
];

interface ThemeColorHistoryStudioProps {
  theme: LandingThemeSettings;
  onChangeDraft: (updater: (prev: LandingThemeSettings) => LandingThemeSettings) => void;
  onSyncLive: (updater: (prev: LandingThemeSettings) => LandingThemeSettings) => void;
  onToast: (msg: string) => void;
}

export function ThemeColorHistoryStudio({
  theme,
  onChangeDraft,
  onSyncLive,
  onToast,
}: ThemeColorHistoryStudioProps) {
  const [studioTab, setStudioTab] = useState<StudioTab>('colors');
  const [newSetName, setNewSetName] = useState('');
  const [hexDrafts, setHexDrafts] = useState<Record<string, string>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const historyList: SavedThemePreset[] = theme.savedThemeHistory ?? [];
  const ctaColor = theme.ctaColor || '#FEB693';

  const contrastVsBg = useMemo(
    () => getContrastRatio(theme.primaryColor, theme.backgroundColor),
    [theme.primaryColor, theme.backgroundColor]
  );
  const contrastBadge = getContrastBadge(contrastVsBg);

  const handleHexTextChange = (
    key: 'primaryColor' | 'secondaryColor' | 'backgroundColor' | 'surfaceColor' | 'ctaColor',
    raw: string
  ) => {
    setHexDrafts((prev) => ({ ...prev, [key]: raw }));
    if (isValidHexInput(raw)) {
      const normalized = normalizeHex(raw);
      onChangeDraft((prev) => ({
        ...prev,
        presetName: 'Custom Studio Theme',
        [key]: normalized,
      }));
    }
  };

  const handleHexBlur = (
    key: 'primaryColor' | 'secondaryColor' | 'backgroundColor' | 'surfaceColor' | 'ctaColor',
    fallback: string
  ) => {
    const raw = hexDrafts[key];
    if (raw !== undefined) {
      const normalized = normalizeHex(raw, fallback);
      onChangeDraft((prev) => ({
        ...prev,
        presetName: 'Custom Studio Theme',
        [key]: normalized,
      }));
      setHexDrafts((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleShufflePalette = () => {
    const pal = generateHarmoniousPalette();
    setHexDrafts({});
    onChangeDraft((prev) => ({
      ...prev,
      presetName: 'Custom Studio Theme',
      ...pal,
    }));
    onToast('Generated new harmonious color set — preview & save anytime');
  };

  const handleSwapPrimaryAccent = () => {
    setHexDrafts({});
    onChangeDraft((prev) => ({
      ...prev,
      presetName: 'Custom Studio Theme',
      primaryColor: prev.secondaryColor,
      secondaryColor: prev.primaryColor,
    }));
  };

  const handleResetDefault = () => {
    setHexDrafts({});
    onChangeDraft((prev) => ({
      ...prev,
      presetName: INITIAL_THEME.presetName,
      primaryColor: INITIAL_THEME.primaryColor,
      secondaryColor: INITIAL_THEME.secondaryColor,
      backgroundColor: INITIAL_THEME.backgroundColor,
      surfaceColor: INITIAL_THEME.surfaceColor,
      ctaColor: INITIAL_THEME.ctaColor,
      displayFont: INITIAL_THEME.displayFont,
      bodyFont: INITIAL_THEME.bodyFont,
      iconStyle: INITIAL_THEME.iconStyle,
      cornerStyle: INITIAL_THEME.cornerStyle,
      customRadiusPx: undefined,
      cardElevation: INITIAL_THEME.cardElevation,
      cardHoverEffect: INITIAL_THEME.cardHoverEffect,
      buttonStyle: INITIAL_THEME.buttonStyle,
      backdropEffect: INITIAL_THEME.backdropEffect,
      heroMotionEffect: INITIAL_THEME.heroMotionEffect,
      headerStyle: INITIAL_THEME.headerStyle,
      scrollRevealEffect: INITIAL_THEME.scrollRevealEffect,
      effectIntensity: INITIAL_THEME.effectIntensity,
    }));
    onToast('Reset draft to original Artisanal Chocolate & Cream theme');
  };

  const handleSaveToHistory = () => {
    const label =
      newSetName.trim() ||
      `Color Set ${historyList.filter((h) => !h.isAutoSnapshot).length + 1}`;
    const entry = createThemeSnapshotEntry(theme, label, { isAutoSnapshot: false });
    onSyncLive((prev) => ({
      ...prev,
      presetName: label,
      savedThemeHistory: [entry, ...(prev.savedThemeHistory ?? [])].slice(0, 28),
    }));
    setNewSetName('');
    onToast(`Saved "${label}" to Color Set History`);
  };

  const handleApplyHistoryItem = (item: SavedThemePreset) => {
    setHexDrafts({});
    onSyncLive((prev) => ({
      ...prev,
      presetName: item.name,
      primaryColor: item.primaryColor,
      secondaryColor: item.secondaryColor,
      backgroundColor: item.backgroundColor,
      surfaceColor: item.surfaceColor,
      ctaColor: item.ctaColor || prev.ctaColor || '#FEB693',
      displayFont: item.displayFont,
      bodyFont: item.bodyFont,
      iconStyle: item.iconStyle,
      cornerStyle: item.cornerStyle,
      customRadiusPx: item.customRadiusPx,
      cardElevation: item.cardElevation ?? 'soft-shadow',
      cardHoverEffect: item.cardHoverEffect ?? 'gentle-lift',
      buttonStyle: item.buttonStyle ?? 'solid',
      backdropEffect: item.backdropEffect ?? 'clean',
      heroMotionEffect: item.heroMotionEffect ?? 'ken-burns',
      headerStyle: item.headerStyle ?? 'frosted',
      scrollRevealEffect: item.scrollRevealEffect ?? 'fade-up',
      effectIntensity: item.effectIntensity ?? 'balanced',
      heroOverlayPreset: item.heroOverlayPreset ?? prev.heroOverlayPreset,
      heroOverlayOpacity: item.heroOverlayOpacity ?? prev.heroOverlayOpacity,
    }));
    onToast(`Applied "${item.name}" & synced live to Storefront`);
  };

  const handleStartRename = (item: SavedThemePreset) => {
    setEditingId(item.id);
    setEditingName(item.name);
  };

  const handleConfirmRename = (id: string) => {
    const trimmed = editingName.trim();
    if (!trimmed) {
      setEditingId(null);
      return;
    }
    onSyncLive((prev) => ({
      ...prev,
      savedThemeHistory: (prev.savedThemeHistory ?? []).map((entry) =>
        entry.id === id
          ? {
              ...entry,
              name: trimmed,
              isAutoSnapshot: false,
              updatedAt: new Date().toISOString(),
            }
          : entry
      ),
    }));
    setEditingId(null);
    onToast(`Renamed saved color set to "${trimmed}"`);
  };

  const handleDeleteHistoryItem = (id: string, name: string) => {
    onSyncLive((prev) => ({
      ...prev,
      savedThemeHistory: (prev.savedThemeHistory ?? []).filter((entry) => entry.id !== id),
    }));
    onToast(`Removed "${name}" from history`);
  };

  const colorFields: Array<{
    key: 'primaryColor' | 'secondaryColor' | 'ctaColor' | 'backgroundColor' | 'surfaceColor';
    label: string;
    value: string;
  }> = [
    { key: 'primaryColor', label: 'Primary', value: theme.primaryColor },
    { key: 'secondaryColor', label: 'Accent', value: theme.secondaryColor },
    { key: 'ctaColor', label: 'CTA Glow', value: ctaColor },
    { key: 'backgroundColor', label: 'Page BG', value: theme.backgroundColor },
    { key: 'surfaceColor', label: 'Card BG', value: theme.surfaceColor },
  ];

  const activeRadiusPx = getCardRadiusPx(theme);

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Studio Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-light-outline-variant/40">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-md bg-light-surface-container-low border border-light-outline-variant/50">
          {(
            [
              { id: 'colors', label: 'Colors & History', icon: Palette },
              { id: 'effects', label: 'Pro Effects Studio', icon: Sparkles },
              { id: 'typography', label: 'Fonts & Radius', icon: Type },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = studioTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setStudioTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm font-label text-label-sm transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-light-primary text-light-on-primary shadow-xs'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
                {t.id === 'colors' && historyList.length > 0 && (
                  <span
                    className={`font-mono text-[10px] px-1.5 py-0.2 rounded-full ${
                      active ? 'bg-white/20 text-white' : 'bg-light-outline-variant/35'
                    }`}
                  >
                    {historyList.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Live Contrast & Quick Actions */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-mono tabular-nums ${contrastBadge.colorClass}`}
            title="WCAG text contrast ratio between Primary Color and Page Background"
          >
            Contrast {contrastVsBg.toFixed(1)}:1 · {contrastBadge.grade}
          </span>
          <button
            type="button"
            onClick={handleShufflePalette}
            title="Generate harmonious random color palette"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface-bright hover:bg-light-surface-container-low text-xs font-medium text-light-on-surface cursor-pointer"
          >
            <Shuffle className="w-3 h-3" />
            <span>Shuffle</span>
          </button>
          <button
            type="button"
            onClick={handleSwapPrimaryAccent}
            title="Swap Primary and Accent colors"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface-bright hover:bg-light-surface-container-low text-xs font-medium text-light-on-surface cursor-pointer"
          >
            <ArrowLeftRight className="w-3 h-3" />
            <span>Swap</span>
          </button>
          <button
            type="button"
            onClick={handleResetDefault}
            title="Reset to default theme"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface-bright hover:text-light-error text-xs font-medium text-light-on-surface-variant cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* TAB 1: FLEXIBLE COLORS + NAMED COLOR SET HISTORY */}
      {studioTab === 'colors' && (
        <div className="flex flex-col gap-gutter-lg">
          {/* 5 Flexible Color Pickers + Editable Hex */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <label className="font-label text-label-md text-light-on-surface">
                Custom Color Workshop (Pick or Type Any Hex)
              </label>
              <span className="text-[11px] text-light-on-surface-variant">
                Active: <strong className="text-light-on-surface">{theme.presetName}</strong>
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-gutter-sm">
              {colorFields.map((c) => {
                const displayVal = hexDrafts[c.key] ?? c.value;
                return (
                  <div
                    key={c.key}
                    className="p-2 rounded-md border border-light-outline-variant bg-light-surface-bright flex flex-col gap-1.5"
                  >
                    <label className="font-label text-[11px] text-light-on-surface-variant">
                      {c.label}
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={normalizeHex(c.value)}
                        onChange={(e) => {
                          setHexDrafts((prev) => {
                            const next = { ...prev };
                            delete next[c.key];
                            return next;
                          });
                          onChangeDraft((prev) => ({
                            ...prev,
                            presetName: 'Custom Studio Theme',
                            [c.key]: e.target.value.toUpperCase(),
                          }));
                        }}
                        aria-label={`${c.label} color picker`}
                        className="w-7 h-7 rounded cursor-pointer border border-black/10 bg-transparent shrink-0"
                      />
                      <input
                        type="text"
                        value={displayVal}
                        onChange={(e) => handleHexTextChange(c.key, e.target.value)}
                        onBlur={() => handleHexBlur(c.key, c.value)}
                        maxLength={7}
                        spellCheck={false}
                        aria-label={`${c.label} hex code`}
                        className="w-full min-w-0 font-mono text-xs uppercase bg-transparent text-light-on-surface focus:outline-none border-b border-transparent focus:border-light-primary"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Save Current Color Set with Custom Name */}
          <div className="p-gutter-md rounded-md border border-light-outline-variant/70 bg-light-surface-container-low/70 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-light-primary" />
                <span className="font-title text-title-sm text-light-on-surface">
                  Color Set History &amp; Custom Named Themes
                </span>
              </div>
              <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                {historyList.length} saved
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newSetName}
                onChange={(e) => setNewSetName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSaveToHistory();
                  }
                }}
                maxLength={48}
                placeholder="Apne color set ka naam likhen (e.g. Diwali Gold, Summer Mango)..."
                className="flex-1 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-sm focus:outline-none focus:border-light-primary"
              />
              <button
                type="button"
                onClick={handleSaveToHistory}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-label-sm hover:opacity-95 whitespace-nowrap cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>Save Color Set</span>
              </button>
            </div>

            {historyList.length === 0 ? (
              <p className="text-xs text-light-on-surface-variant py-2">
                No custom color sets saved yet. Pick any colors or effects above, give it a custom name, and click Save Color Set — your saved presets stay synced across sessions.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
                {historyList.map((item) => {
                  const isActive = isSameThemeVisualSignature(theme, item);
                  const isEditing = editingId === item.id;
                  const formattedDate = (() => {
                    try {
                      return new Date(item.createdAt).toLocaleString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      });
                    } catch {
                      return '';
                    }
                  })();

                  return (
                    <div
                      key={item.id}
                      className={`p-2.5 rounded-md border bg-light-surface-bright flex flex-col gap-2 transition-colors ${
                        isActive
                          ? 'border-light-primary ring-1 ring-light-primary/35'
                          : 'border-light-outline-variant/70'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          {isEditing ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                value={editingName}
                                onChange={(e) => setEditingName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleConfirmRename(item.id);
                                  } else if (e.key === 'Escape') {
                                    setEditingId(null);
                                  }
                                }}
                                autoFocus
                                maxLength={48}
                                className="w-full px-2 py-0.5 text-xs rounded border border-light-primary bg-white focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => handleConfirmRename(item.id)}
                                title="Save name"
                                className="p-1 rounded text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                title="Cancel rename"
                                className="p-1 rounded text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 min-w-0">
                              <p className="font-title text-xs font-semibold text-light-on-surface truncate">
                                {item.name}
                              </p>
                              <button
                                type="button"
                                onClick={() => handleStartRename(item)}
                                title="Rename this color set"
                                className="p-0.5 rounded text-light-on-surface-variant hover:text-light-primary cursor-pointer shrink-0"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                          <p className="text-[10px] text-light-on-surface-variant truncate mt-0.5">
                            {item.displayFont} · {item.cardHoverEffect ?? 'gentle-lift'}
                            {formattedDate ? ` · ${formattedDate}` : ''}
                          </p>
                        </div>

                        {/* Palette Swatch Bar */}
                        <div className="flex items-center gap-0.5 shrink-0 pt-0.5">
                          {[
                            item.primaryColor,
                            item.secondaryColor,
                            item.ctaColor || '#FEB693',
                            item.backgroundColor,
                          ].map((hex, i) => (
                            <span
                              key={i}
                              className="w-3.5 h-3.5 rounded-full border border-black/15"
                              style={{ backgroundColor: hex }}
                              title={hex}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-light-outline-variant/30">
                        <span className="text-[10px] font-mono text-light-on-surface-variant uppercase">
                          {item.isAutoSnapshot ? 'Published Snapshot' : 'Saved Preset'}
                          {isActive ? ' · Active' : ''}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleApplyHistoryItem(item)}
                            className="px-2.5 py-1 rounded bg-light-primary/10 hover:bg-light-primary hover:text-white text-light-primary text-[11px] font-semibold transition-colors cursor-pointer"
                          >
                            Apply
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteHistoryItem(item.id, item.name)}
                            title="Delete color set"
                            className="p-1 rounded text-light-on-surface-variant hover:text-light-error hover:bg-light-error-container/30 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Curated Quick Starter Presets (Collapsible-feel compact grid) */}
          <div>
            <label className="block font-label text-label-sm text-light-on-surface-variant mb-2">
              Quick Starter Themes (Click to Load &amp; Customize Freely)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {THEME_PRESETS.map((preset) => {
                const selected = theme.presetName === preset.presetName;
                return (
                  <button
                    key={preset.presetName}
                    type="button"
                    onClick={() => {
                      setHexDrafts({});
                      onChangeDraft((prev) => ({
                        ...prev,
                        ...preset,
                      }));
                    }}
                    className={`text-left px-3 py-2.5 rounded-md border transition-all flex items-center justify-between gap-2 cursor-pointer ${
                      selected
                        ? 'border-light-primary bg-light-surface-container-low ring-1 ring-light-primary'
                        : 'border-light-outline-variant/60 bg-light-surface-bright hover:border-light-primary/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-title text-xs font-semibold text-light-on-surface truncate">
                        {preset.presetName}
                      </p>
                      <p className="font-body text-[10px] text-light-on-surface-variant truncate">
                        {preset.displayFont} + {preset.cardHoverEffect}
                      </p>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      {[preset.primaryColor, preset.secondaryColor, preset.backgroundColor].map(
                        (hex, idx) => (
                          <span
                            key={idx}
                            className="w-4 h-4 rounded-full border border-black/15"
                            style={{ backgroundColor: hex }}
                          />
                        )
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PROFESSIONAL VISUAL EFFECTS STUDIO */}
      {studioTab === 'effects' && (
        <div className="flex flex-col gap-gutter-md">
          {/* Card Surface & Depth */}
          <div>
            <label className="block font-label text-label-sm mb-1.5">
              1. Card Surface &amp; Depth Style
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {CARD_ELEVATION_OPTIONS.map((opt) => {
                const active = (theme.cardElevation ?? 'soft-shadow') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onChangeDraft((prev) => ({ ...prev, cardElevation: opt.id }))
                    }
                    className={`p-2.5 rounded-md border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-light-primary text-light-on-primary border-light-primary'
                        : 'bg-light-surface-bright text-light-on-surface border-light-outline-variant hover:border-light-primary/50'
                    }`}
                  >
                    <p className="font-label text-xs font-semibold">{opt.label}</p>
                    <p
                      className={`text-[10px] mt-0.5 ${
                        active ? 'text-white/80' : 'text-light-on-surface-variant'
                      }`}
                    >
                      {opt.hint}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Card Hover Motion */}
          <div>
            <label className="block font-label text-label-sm mb-1.5">
              2. Card Hover &amp; Interactive Sheen Effect
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {CARD_HOVER_OPTIONS.map((opt) => {
                const active = (theme.cardHoverEffect ?? 'gentle-lift') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onChangeDraft((prev) => ({ ...prev, cardHoverEffect: opt.id }))
                    }
                    className={`p-2 rounded-md border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-light-primary text-light-on-primary border-light-primary'
                        : 'bg-light-surface-bright text-light-on-surface border-light-outline-variant hover:border-light-primary/50'
                    }`}
                  >
                    <p className="font-label text-xs font-semibold">{opt.label}</p>
                    <p
                      className={`text-[10px] mt-0.5 leading-tight ${
                        active ? 'text-white/80' : 'text-light-on-surface-variant'
                      }`}
                    >
                      {opt.hint}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Button Finish */}
          <div>
            <label className="block font-label text-label-sm mb-1.5">
              3. CTA &amp; Button Finish
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {BUTTON_STYLE_OPTIONS.map((opt) => {
                const active = (theme.buttonStyle ?? 'solid') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onChangeDraft((prev) => ({ ...prev, buttonStyle: opt.id }))
                    }
                    className={`p-2.5 rounded-md border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-light-primary text-light-on-primary border-light-primary'
                        : 'bg-light-surface-bright text-light-on-surface border-light-outline-variant hover:border-light-primary/50'
                    }`}
                  >
                    <p className="font-label text-xs font-semibold">{opt.label}</p>
                    <p
                      className={`text-[10px] mt-0.5 ${
                        active ? 'text-white/80' : 'text-light-on-surface-variant'
                      }`}
                    >
                      {opt.hint}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Backdrop Texture + Hero Motion */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <div>
              <label className="block font-label text-label-sm mb-1.5">
                4. Page Backdrop &amp; Texture
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {BACKDROP_OPTIONS.map((opt) => {
                  const active = (theme.backdropEffect ?? 'clean') === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        onChangeDraft((prev) => ({ ...prev, backdropEffect: opt.id }))
                      }
                      className={`p-2 rounded-md border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-light-primary text-light-on-primary border-light-primary'
                          : 'bg-light-surface-bright text-light-on-surface border-light-outline-variant'
                      }`}
                    >
                      <p className="font-label text-xs font-semibold">{opt.label}</p>
                      <p
                        className={`text-[10px] ${
                          active ? 'text-white/80' : 'text-light-on-surface-variant'
                        }`}
                      >
                        {opt.hint}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block font-label text-label-sm mb-1.5">
                5. Hero Banner Motion
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {HERO_MOTION_OPTIONS.map((opt) => {
                  const active = (theme.heroMotionEffect ?? 'ken-burns') === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        onChangeDraft((prev) => ({ ...prev, heroMotionEffect: opt.id }))
                      }
                      className={`px-2.5 py-2 rounded-md border text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-light-primary text-light-on-primary border-light-primary'
                          : 'bg-light-surface-bright text-light-on-surface border-light-outline-variant'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Header Bar + Scroll Reveal + Intensity */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md pt-2 border-t border-light-outline-variant/40">
            <div>
              <label className="block font-label text-label-sm mb-1.5">6. Header Bar Style</label>
              <div className="grid grid-cols-2 gap-1">
                {HEADER_STYLE_OPTIONS.map((opt) => {
                  const active = (theme.headerStyle ?? 'frosted') === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        onChangeDraft((prev) => ({ ...prev, headerStyle: opt.id }))
                      }
                      className={`py-1.5 px-2 rounded-sm text-[11px] font-label border cursor-pointer ${
                        active
                          ? 'bg-light-primary text-light-on-primary border-light-primary'
                          : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block font-label text-label-sm mb-1.5">7. Section Reveal</label>
              <div className="grid grid-cols-3 gap-1">
                {REVEAL_OPTIONS.map((opt) => {
                  const active = (theme.scrollRevealEffect ?? 'fade-up') === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        onChangeDraft((prev) => ({ ...prev, scrollRevealEffect: opt.id }))
                      }
                      className={`py-1.5 px-1.5 rounded-sm text-[11px] font-label border cursor-pointer truncate ${
                        active
                          ? 'bg-light-primary text-light-on-primary border-light-primary'
                          : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant'
                      }`}
                    >
                      {opt.label.split(' ')[0]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block font-label text-label-sm mb-1.5">Motion Intensity</label>
              <div className="grid grid-cols-3 gap-1">
                {(['subtle', 'balanced', 'rich'] as EffectIntensity[]).map((lvl) => {
                  const active = (theme.effectIntensity ?? 'balanced') === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() =>
                        onChangeDraft((prev) => ({ ...prev, effectIntensity: lvl }))
                      }
                      className={`py-1.5 rounded-sm text-[11px] font-label border capitalize cursor-pointer ${
                        active
                          ? 'bg-light-primary text-light-on-primary border-light-primary'
                          : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant'
                      }`}
                    >
                      {lvl}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: FONTS, ICONS & CUSTOM CORNER RADIUS */}
      {studioTab === 'typography' && (
        <div className="flex flex-col gap-gutter-md">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <div>
              <label className="block font-label text-label-md mb-1">Display / Heading Font</label>
              <select
                value={theme.displayFont}
                onChange={(e) =>
                  onChangeDraft((prev) => ({
                    ...prev,
                    displayFont: e.target.value as DisplayFontOption,
                  }))
                }
                className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
              >
                {DISPLAY_FONTS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-label text-label-md mb-1">Body &amp; UI Font</label>
              <select
                value={theme.bodyFont}
                onChange={(e) =>
                  onChangeDraft((prev) => ({
                    ...prev,
                    bodyFont: e.target.value as BodyFontOption,
                  }))
                }
                className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
              >
                {BODY_FONTS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <div>
              <label className="block font-label text-label-md mb-1">Icon Style</label>
              <div className="grid grid-cols-3 gap-1">
                {(['outlined', 'rounded', 'filled'] as const).map((style) => (
                  <button
                    key={style}
                    type="button"
                    onClick={() => onChangeDraft((prev) => ({ ...prev, iconStyle: style }))}
                    className={`py-gutter-xs rounded-sm font-label text-label-sm border capitalize cursor-pointer ${
                      theme.iconStyle === style
                        ? 'bg-light-primary text-light-on-primary border-light-primary'
                        : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant'
                    }`}
                  >
                    {style}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block font-label text-label-md mb-1">Corner Radius Preset</label>
              <div className="grid grid-cols-3 gap-1">
                {(['sharp', 'balanced', 'pill'] as const).map((corner) => (
                  <button
                    key={corner}
                    type="button"
                    onClick={() =>
                      onChangeDraft((prev) => ({
                        ...prev,
                        cornerStyle: corner,
                        customRadiusPx: undefined,
                      }))
                    }
                    className={`py-gutter-xs rounded-sm font-label text-label-sm border capitalize cursor-pointer ${
                      theme.cornerStyle === corner && theme.customRadiusPx === undefined
                        ? 'bg-light-primary text-light-on-primary border-light-primary'
                        : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant'
                    }`}
                  >
                    {corner}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Custom Exact Corner Radius Slider */}
          <div className="p-gutter-md rounded-md border border-light-outline-variant/60 bg-light-surface-container-low/60 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-on-surface">
                <Sliders className="w-3.5 h-3.5 text-light-primary" />
                Fine Corner Radius Control
              </span>
              <span className="font-mono text-xs text-light-primary font-semibold tabular-nums">
                {activeRadiusPx}px
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={32}
              step={2}
              value={activeRadiusPx}
              onChange={(e) => {
                const px = Number(e.target.value);
                onChangeDraft((prev) => ({
                  ...prev,
                  customRadiusPx: px,
                  cornerStyle: px <= 8 ? 'sharp' : px >= 22 ? 'pill' : 'balanced',
                }));
              }}
              className="w-full accent-light-primary cursor-pointer"
            />
          </div>
        </div>
      )}
    </div>
  );
}
