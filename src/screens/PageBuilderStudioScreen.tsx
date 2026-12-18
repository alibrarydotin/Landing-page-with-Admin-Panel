import React, { useEffect, useMemo, useState } from 'react';
import {
  Copy,
  ExternalLink,
  ImagePlus,
  LayoutTemplate,
  Monitor,
  Palette,
  Plus,
  Save,
  Search,
  Sparkles,
  Tablet,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import { useOms } from '../context/OmsContext';
import { CustomPageRenderer } from '../components/CustomPageRenderer';
import { PageIconDisplay } from '../components/PageIconDisplay';
import {
  CustomBuiltPage,
  CustomIconGroup,
  CustomPageBgMode,
  CustomPageButtonStyle,
  CustomPageItem,
  CustomPageTilePattern,
  CustomUploadedIcon,
} from '../types/oms';
import {
  CUSTOM_PAGE_IMAGE_PRESETS,
  CUSTOM_PAGE_TILE_OPTIONS,
  ICON_SIZE_PRESETS,
  clampIconSizePx,
  createBlankCustomPage,
  getCustomPageButtonInlineStyle,
  resolveAllIcons,
  resolveCustomPages,
} from '../utils/customPages';
import {
  validateAndProcessCustomIconFile,
  validateAndProcessHeroImage,
  validateAndProcessProductImage,
} from '../utils/imageUpload';

type StudioTab = 'button' | 'theme' | 'typography' | 'catalog';

const ICON_GROUP_OPTIONS: Array<{ id: 'ALL' | CustomIconGroup; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'Desserts & Café', label: 'Desserts' },
  { id: 'Catering & Events', label: 'Catering' },
  { id: 'Decor & Lighting', label: 'Decor' },
  { id: 'Infra & Utilities', label: 'Infra' },
  { id: 'Gifts & VIP', label: 'Gifts & VIP' },
  { id: 'Custom Uploaded', label: 'My Added' },
];

export const PageBuilderStudioScreen: React.FC = () => {
  const { settings, updateSettings, openCustomPage, showToast } = useOms();
  const savedPages = useMemo(
    () => resolveCustomPages(settings),
    [settings]
  );

  const [pages, setPages] = useState<CustomBuiltPage[]>(savedPages);
  const [selectedId, setSelectedId] = useState<string>(savedPages[0]?.id || '');
  const [studioTab, setStudioTab] = useState<StudioTab>('button');
  const [iconSearch, setIconSearch] = useState('');
  const [iconGroupFilter, setIconGroupFilter] = useState<'ALL' | CustomIconGroup>('ALL');
  const [showAddIconPanel, setShowAddIconPanel] = useState(false);
  const [newIconMode, setNewIconMode] = useState<'upload' | 'symbol'>('upload');
  const [newIconLabel, setNewIconLabel] = useState('');
  const [newIconGroup, setNewIconGroup] = useState<CustomIconGroup>('Custom Uploaded');
  const [newIconSymbolCode, setNewIconSymbolCode] = useState('local_shipping');
  const [newIconUploadedUrl, setNewIconUploadedUrl] = useState('');
  const [newIconSizePx, setNewIconSizePx] = useState<number>(20);
  const [uploadingCustomIcon, setUploadingCustomIcon] = useState(false);

  const [previewWidth, setPreviewWidth] = useState<'desktop' | 'tablet'>('desktop');
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [uploadingItemId, setUploadingItemId] = useState<string | null>(null);
  const [hasUnsavedEdits, setHasUnsavedEdits] = useState(false);

  useEffect(() => {
    setPages(savedPages);
    if (!savedPages.some((p) => p.id === selectedId) && savedPages[0]) {
      setSelectedId(savedPages[0].id);
    }
  }, [savedPages]);

  const activePage = useMemo(
    () => pages.find((p) => p.id === selectedId) ?? pages[0] ?? null,
    [pages, selectedId]
  );

  const allIcons = useMemo(
    () => resolveAllIcons(settings.customIconLibrary),
    [settings.customIconLibrary]
  );

  const filteredIcons = useMemo(() => {
    const q = iconSearch.trim().toLowerCase();
    return allIcons.filter((ic) => {
      if (iconGroupFilter !== 'ALL' && ic.group !== iconGroupFilter) {
        return false;
      }
      if (!q) return true;
      return (
        ic.label.toLowerCase().includes(q) ||
        ic.id.toLowerCase().includes(q) ||
        ic.group.toLowerCase().includes(q)
      );
    });
  }, [allIcons, iconGroupFilter, iconSearch]);

  const updateDraftPage = (patch: Partial<CustomBuiltPage>) => {
    if (!activePage) return;
    const updatedAtIso = new Date().toISOString();
    setPages((prev) =>
      prev.map((p) =>
        p.id === activePage.id ? { ...p, ...patch, updatedAtIso } : p
      )
    );
    setHasUnsavedEdits(true);
  };

  const commitPagesToSettings = (nextPages: CustomBuiltPage[], message: string) => {
    setPages(nextPages);
    updateSettings({
      ...settings,
      customPages: nextPages,
    });
    setHasUnsavedEdits(false);
    showToast(message);
  };

  const handleSaveCurrent = () => {
    commitPagesToSettings(
      pages,
      `Saved "${activePage?.title || 'Custom Page'}" to Admin Sidebar & Storefront`
    );
  };

  const handleCreateNewPage = () => {
    const fresh = createBlankCustomPage(pages.length);
    const nextPages = [...pages, fresh];
    setSelectedId(fresh.id);
    commitPagesToSettings(nextPages, `Created new studio page "${fresh.title}"`);
  };

  const handleDuplicatePage = () => {
    if (!activePage) return;
    const ts = Date.now();
    const clone: CustomBuiltPage = {
      ...activePage,
      id: `cp-${ts}`,
      slug: `${activePage.slug}-copy-${String(ts).slice(-3)}`,
      title: `${activePage.title} (Copy)`,
      buttonLabel: `${activePage.buttonLabel} Copy`,
      items: activePage.items.map((it, idx) => ({ ...it, id: `cpi-${ts}-${idx}` })),
      updatedAtIso: new Date().toISOString(),
    };
    const nextPages = [...pages, clone];
    setSelectedId(clone.id);
    commitPagesToSettings(nextPages, `Duplicated "${activePage.title}"`);
  };

  const handleDeletePage = () => {
    if (!activePage) return;
    const remaining = pages.filter((p) => p.id !== activePage.id);
    setSelectedId(remaining[0]?.id || '');
    commitPagesToSettings(remaining, `Deleted "${activePage.title}"`);
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activePage) return;
    setUploadingBanner(true);
    try {
      const processed = await validateAndProcessHeroImage(file);
      updateDraftPage({ bannerImageUrl: processed.dataUrl, showBanner: true });
      showToast('Banner image ready — click Save Page Changes to sync');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Banner upload failed.');
    } finally {
      setUploadingBanner(false);
    }
  };

  const handleItemImageUpload = async (
    itemId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activePage) return;
    setUploadingItemId(itemId);
    try {
      const processed = await validateAndProcessProductImage(file);
      updateDraftPage({
        items: activePage.items.map((it) =>
          it.id === itemId ? { ...it, imageUrl: processed.dataUrl } : it
        ),
      });
      showToast('Item image updated.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploadingItemId(null);
    }
  };

  const handleAddCategory = () => {
    if (!activePage) return;
    const clean = newCategoryInput.trim();
    if (!clean) return;
    if (activePage.categories.includes(clean)) {
      setNewCategoryInput('');
      return;
    }
    updateDraftPage({ categories: [...activePage.categories, clean] });
    setNewCategoryInput('');
  };

  const handleAddItem = () => {
    if (!activePage) return;
    const newItem: CustomPageItem = {
      id: `cpi-${Date.now()}`,
      title: 'New Custom Showcase Item',
      category: activePage.categories[0] || 'Featured',
      imageUrl: CUSTOM_PAGE_IMAGE_PRESETS[0]?.url,
      price: 2500,
      unitLabel: 'per setup',
      qualityGrade: 'A++ Premium Grade',
      description: 'Add your material specification, seating/lighting details & quality guarantee.',
      ctaLabel: 'Book Setup',
      active: true,
    };
    updateDraftPage({ items: [...activePage.items, newItem] });
  };

  const handleUpdateItem = (itemId: string, patch: Partial<CustomPageItem>) => {
    if (!activePage) return;
    updateDraftPage({
      items: activePage.items.map((it) =>
        it.id === itemId ? { ...it, ...patch } : it
      ),
    });
  };

  const handleDeleteItem = (itemId: string) => {
    if (!activePage) return;
    updateDraftPage({
      items: activePage.items.filter((it) => it.id !== itemId),
    });
  };

  const handleCustomIconFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingCustomIcon(true);
    try {
      const res = await validateAndProcessCustomIconFile(file);
      setNewIconUploadedUrl(res.dataUrl);
      if (!newIconLabel.trim()) {
        const cleanBase = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
        setNewIconLabel(cleanBase.slice(0, 24) || 'Custom Icon');
      }
      showToast('Icon ready — review size & click Save Icon to Library.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load icon file.');
    } finally {
      setUploadingCustomIcon(false);
    }
  };

  const handleAddCustomIconToLibrary = () => {
    const value =
      newIconMode === 'upload'
        ? newIconUploadedUrl.trim()
        : newIconSymbolCode.trim().toLowerCase().replace(/\s+/g, '_');

    if (!value) {
      showToast(
        newIconMode === 'upload'
          ? 'Please upload an icon file (PNG, WebP, JPEG, or SVG).'
          : 'Please enter a valid Material icon name.'
      );
      return;
    }

    const label =
      newIconLabel.trim() ||
      (newIconMode === 'symbol' ? value.replace(/_/g, ' ') : 'Brand Icon');
    const safeSize = clampIconSizePx(newIconSizePx, 20);

    const entry: CustomUploadedIcon = {
      id: `ci-${Date.now()}`,
      label,
      group: newIconGroup,
      kind: newIconMode === 'upload' ? 'image' : 'symbol',
      value,
      defaultSizePx: safeSize,
      createdAtIso: new Date().toISOString(),
    };

    const nextLibrary = [entry, ...(settings.customIconLibrary || [])];
    const nextPages = activePage
      ? pages.map((p) =>
          p.id === activePage.id
            ? {
                ...p,
                icon: entry.value,
                iconSizePx: safeSize,
                showIconOnButton: true,
                updatedAtIso: new Date().toISOString(),
              }
            : p
        )
      : pages;

    setPages(nextPages);
    updateSettings({
      ...settings,
      customIconLibrary: nextLibrary,
      customPages: nextPages,
    });
    setHasUnsavedEdits(false);
    setShowAddIconPanel(false);
    setNewIconLabel('');
    setNewIconUploadedUrl('');
    showToast(`Added "${label}" (${safeSize}px) to Icon Library & applied!`);
  };

  const handleDeleteCustomIcon = (recordId: string, valueToClear: string) => {
    const nextLibrary = (settings.customIconLibrary || []).filter(
      (c) => c.id !== recordId
    );
    const nextPages = pages.map((p) =>
      p.icon === valueToClear ? { ...p, icon: 'auto_awesome' } : p
    );
    setPages(nextPages);
    updateSettings({
      ...settings,
      customIconLibrary: nextLibrary,
      customPages: nextPages,
    });
    showToast('Removed custom icon from library.');
  };

  return (
    <div className="space-y-6">
      {/* Studio Top Bar */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#8B4A1E]">
            <Sparkles className="w-4 h-4" />
            <span>Create Page &amp; Sidebar Button Studio</span>
          </div>
          <h2 className="text-xl font-bold text-[#1D1B17] mt-1 font-serif">
            Design Custom Pages, Left Sidebar Buttons, Themes, Tiles &amp; Catalogs
          </h2>
          <p className="text-xs text-stone-600 mt-0.5">
            Build standalone showcases without coding — configure button shape, icons, tile patterns, banners, brand logo visibility, fonts, quality grades &amp; live pricing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleCreateNewPage}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-300 bg-stone-50 hover:bg-stone-100 text-xs font-bold text-stone-800"
          >
            <Plus className="w-4 h-4" />
            New Blank Page
          </button>

          {activePage && (
            <>
              <button
                type="button"
                onClick={handleDuplicatePage}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-700"
              >
                <Copy className="w-3.5 h-3.5" />
                Duplicate
              </button>
              <button
                type="button"
                onClick={() => {
                  if (hasUnsavedEdits) handleSaveCurrent();
                  openCustomPage(activePage.id);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#411902]/30 bg-amber-50 hover:bg-amber-100 text-xs font-bold text-[#411902]"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open Page View
              </button>
              <button
                type="button"
                onClick={handleSaveCurrent}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#411902] hover:bg-[#5B2606] text-xs font-bold text-white shadow-xs"
              >
                <Save className="w-3.5 h-3.5" />
                {hasUnsavedEdits ? 'Save & Sync Changes*' : 'Saved & Synced'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Page Selector Strip */}
      <div className="bg-white rounded-2xl border border-stone-200 p-3 flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-stone-500 px-2">
          Your Pages ({pages.length}):
        </span>
        {pages.map((pg) => {
          const selected = activePage?.id === pg.id;
          return (
            <button
              key={pg.id}
              type="button"
              onClick={() => setSelectedId(pg.id)}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                selected
                  ? 'bg-[#411902] text-white border-[#411902]'
                  : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
              }`}
            >
              <PageIconDisplay icon={pg.icon} sizePx={15} />
              <span>{pg.buttonLabel || pg.title}</span>
              {!pg.published && (
                <span className="text-[10px] opacity-75">(Draft)</span>
              )}
            </button>
          );
        })}
        {pages.length === 0 && (
          <span className="text-xs text-stone-500 px-2">
            No custom pages yet — click &ldquo;New Blank Page&rdquo; to design your first page.
          </span>
        )}
      </div>

      {activePage && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left Studio Controls */}
          <div className="xl:col-span-5 bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
            {/* Control Tabs */}
            <div className="grid grid-cols-4 border-b border-stone-200 bg-stone-50">
              {(
                [
                  { id: 'button', label: 'Button', icon: LayoutTemplate },
                  { id: 'theme', label: 'Tile & Banner', icon: Palette },
                  { id: 'typography', label: 'Fonts & Logo', icon: Type },
                  { id: 'catalog', label: 'Prices', icon: Plus },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                const active = studioTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setStudioTab(t.id)}
                    className={`py-3 px-2 flex flex-col items-center gap-1 text-[11px] font-bold border-b-2 transition-colors ${
                      active
                        ? 'border-[#411902] text-[#411902] bg-white'
                        : 'border-transparent text-stone-500 hover:text-stone-800'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="p-5 pb-6 space-y-5">
              {/* TAB 1: BUTTON & SIDEBAR DESIGNER */}
              {studioTab === 'button' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-stone-700 mb-1">
                        Left-Sidebar Button Label
                      </label>
                      <input
                        type="text"
                        value={activePage.buttonLabel}
                        onChange={(e) => updateDraftPage({ buttonLabel: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-stone-700 mb-1">
                        URL Slug
                      </label>
                      <input
                        type="text"
                        value={activePage.slug}
                        onChange={(e) =>
                          updateDraftPage({
                            slug: e.target.value
                              .toLowerCase()
                              .replace(/[^a-z0-9-]/g, '-'),
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Page Hero Title
                    </label>
                    <input
                      type="text"
                      value={activePage.title}
                      onChange={(e) => updateDraftPage({ title: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Subtitle / Description
                    </label>
                    <textarea
                      rows={2}
                      value={activePage.subtitle}
                      onChange={(e) => updateDraftPage({ subtitle: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Category Eyebrow Tag
                    </label>
                    <input
                      type="text"
                      value={activePage.categoryLabel}
                      onChange={(e) => updateDraftPage({ categoryLabel: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                    />
                  </div>

                  {/* Placement & Status Checkboxes */}
                  <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-2.5 text-xs">
                    <label className="flex items-center justify-between gap-2 cursor-pointer font-semibold text-stone-800">
                      <span>Show Button in Admin Left Sidebar</span>
                      <input
                        type="checkbox"
                        checked={activePage.showInAdminSidebar}
                        onChange={(e) =>
                          updateDraftPage({ showInAdminSidebar: e.target.checked })
                        }
                        className="w-4 h-4 accent-[#411902]"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 cursor-pointer font-semibold text-stone-800">
                      <span>Show Link in Customer Storefront Nav</span>
                      <input
                        type="checkbox"
                        checked={activePage.showInStorefrontNav}
                        onChange={(e) =>
                          updateDraftPage({ showInStorefrontNav: e.target.checked })
                        }
                        className="w-4 h-4 accent-[#411902]"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 cursor-pointer font-semibold text-stone-800">
                      <span>Page Published (Live)</span>
                      <input
                        type="checkbox"
                        checked={activePage.published}
                        onChange={(e) =>
                          updateDraftPage({ published: e.target.checked })
                        }
                        className="w-4 h-4 accent-[#411902]"
                      />
                    </label>
                  </div>

                  {/* Button Style Controls */}
                  <div className="p-3.5 rounded-xl border border-stone-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-stone-600">
                        Button Design &amp; Preview
                      </span>
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={activePage.showIconOnButton}
                          onChange={(e) =>
                            updateDraftPage({ showIconOnButton: e.target.checked })
                          }
                          className="accent-[#411902]"
                        />
                        Show Icon
                      </label>
                    </div>

                    {/* Page CTA Button Preview Box */}
                    <div className="p-3 rounded-xl bg-[#FAF4EC] border border-stone-200 flex items-center justify-center">
                      <button
                        type="button"
                        style={getCustomPageButtonInlineStyle(activePage)}
                        className="px-4 py-2 text-xs font-bold inline-flex items-center gap-2"
                      >
                        {activePage.showIconOnButton && (
                          <PageIconDisplay
                            icon={activePage.icon}
                            sizePx={activePage.iconSizePx}
                          />
                        )}
                        <span>{activePage.buttonLabel || 'Custom Button'}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[11px] font-bold text-stone-600 mb-1">
                          Style
                        </label>
                        <select
                          value={activePage.buttonStyle}
                          onChange={(e) =>
                            updateDraftPage({
                              buttonStyle: e.target.value as CustomPageButtonStyle,
                            })
                          }
                          className="w-full px-2 py-1.5 rounded-lg border border-stone-300 text-xs"
                        >
                          <option value="solid">Solid Fill</option>
                          <option value="gradient">Gradient</option>
                          <option value="outline">Outline</option>
                          <option value="soft">Soft Tint</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-stone-600 mb-1">
                          Shape
                        </label>
                        <select
                          value={activePage.buttonShape}
                          onChange={(e) =>
                            updateDraftPage({
                              buttonShape: e.target.value as 'pill' | 'rounded' | 'sharp',
                            })
                          }
                          className="w-full px-2 py-1.5 rounded-lg border border-stone-300 text-xs"
                        >
                          <option value="rounded">Rounded</option>
                          <option value="pill">Pill</option>
                          <option value="sharp">Sharp Box</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-stone-600 mb-1">
                          Outline px
                        </label>
                        <select
                          value={activePage.buttonBorderPx}
                          onChange={(e) =>
                            updateDraftPage({
                              buttonBorderPx: Number(e.target.value) as 1 | 1.5 | 2,
                            })
                          }
                          className="w-full px-2 py-1.5 rounded-lg border border-stone-300 text-xs"
                        >
                          <option value={1}>1px Fine</option>
                          <option value={1.5}>1.5px Medium</option>
                          <option value={2}>2px Bold</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-stone-600 mb-1">
                          Button Fill / Border Color
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={activePage.buttonBgColor}
                            onChange={(e) =>
                              updateDraftPage({ buttonBgColor: e.target.value })
                            }
                            className="h-8 w-10 rounded border border-stone-300 cursor-pointer"
                          />
                          <input
                            type="text"
                            value={activePage.buttonBgColor}
                            onChange={(e) =>
                              updateDraftPage({ buttonBgColor: e.target.value })
                            }
                            className="w-full px-2 py-1 rounded border border-stone-300 text-xs font-mono"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-stone-600 mb-1">
                          Button Text Color
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={activePage.buttonTextColor}
                            onChange={(e) =>
                              updateDraftPage({ buttonTextColor: e.target.value })
                            }
                            className="h-8 w-10 rounded border border-stone-300 cursor-pointer"
                          />
                          <input
                            type="text"
                            value={activePage.buttonTextColor}
                            onChange={(e) =>
                              updateDraftPage({ buttonTextColor: e.target.value })
                            }
                            className="w-full px-2 py-1 rounded border border-stone-300 text-xs font-mono"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Advanced Business Icon Library (50 Built-in + Custom Upload + Size Definition) */}
                  <div className="p-3.5 rounded-xl border border-stone-200 bg-white space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <label className="text-xs font-bold text-stone-800 block">
                          Business Icon Library ({allIcons.length})
                        </label>
                        <span className="text-[11px] text-stone-500">
                          50+ curated hospitality icons · custom upload · px sizing
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowAddIconPanel((v) => !v)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                          showAddIconPanel
                            ? 'bg-stone-200 text-stone-800'
                            : 'bg-[#411902] text-white hover:bg-[#5B2606]'
                        }`}
                      >
                        {showAddIconPanel ? (
                          <>
                            <X className="w-3.5 h-3.5" />
                            Close
                          </>
                        ) : (
                          <>
                            <Plus className="w-3.5 h-3.5" />
                            Add Icon
                          </>
                        )}
                      </button>
                    </div>

                    {/* Icon Size Definition Panel */}
                    <div className="p-3 rounded-xl bg-[#FAF4EC] border border-stone-200 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div className="w-9 h-9 rounded-lg bg-white border border-stone-200 flex items-center justify-center shrink-0">
                            <PageIconDisplay
                              icon={activePage.icon}
                              sizePx={activePage.iconSizePx}
                              className="text-[#411902]"
                            />
                          </div>
                          <div>
                            <div className="text-[11px] font-bold text-stone-800">
                              Icon Size Definition
                            </div>
                            <div className="text-[10px] text-stone-500">
                              Live size on sidebar, nav &amp; CTA button
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={12}
                            max={36}
                            value={clampIconSizePx(activePage.iconSizePx, 18)}
                            onChange={(e) =>
                              updateDraftPage({
                                iconSizePx: clampIconSizePx(Number(e.target.value), 18),
                              })
                            }
                            aria-label="Icon size in pixels"
                            className="w-14 px-2 py-1 rounded-lg border border-stone-300 bg-white text-xs font-bold text-center tabular-nums"
                          />
                          <span className="text-[11px] font-bold text-stone-600">px</span>
                        </div>
                      </div>

                      <input
                        type="range"
                        min={12}
                        max={36}
                        value={clampIconSizePx(activePage.iconSizePx, 18)}
                        onChange={(e) =>
                          updateDraftPage({
                            iconSizePx: clampIconSizePx(Number(e.target.value), 18),
                          })
                        }
                        aria-label="Adjust icon pixel size"
                        className="w-full accent-[#411902]"
                      />

                      <div className="flex flex-wrap gap-1.5">
                        {ICON_SIZE_PRESETS.map((preset) => {
                          const selected =
                            clampIconSizePx(activePage.iconSizePx, 18) === preset.px;
                          return (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => updateDraftPage({ iconSizePx: preset.px })}
                              className={`px-2 py-1 rounded-md text-[10px] font-bold border tabular-nums transition-colors ${
                                selected
                                  ? 'bg-[#411902] text-white border-[#411902]'
                                  : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
                              }`}
                            >
                              {preset.label} · {preset.px}px
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Add New Custom Icon Composer */}
                    {showAddIconPanel && (
                      <div className="p-3.5 rounded-xl bg-amber-50/60 border border-[#411902]/25 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#411902]">
                            Add New Icon to Library
                          </span>
                          <div className="inline-flex rounded-lg border border-stone-300 bg-white p-0.5">
                            <button
                              type="button"
                              onClick={() => setNewIconMode('upload')}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-bold ${
                                newIconMode === 'upload'
                                  ? 'bg-[#411902] text-white'
                                  : 'text-stone-600'
                              }`}
                            >
                              Upload PNG / SVG
                            </button>
                            <button
                              type="button"
                              onClick={() => setNewIconMode('symbol')}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-bold ${
                                newIconMode === 'symbol'
                                  ? 'bg-[#411902] text-white'
                                  : 'text-stone-600'
                              }`}
                            >
                              Icon Code
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-bold text-stone-700 mb-1">
                              Icon Label *
                            </label>
                            <input
                              type="text"
                              value={newIconLabel}
                              onChange={(e) => setNewIconLabel(e.target.value)}
                              placeholder="e.g., Royal Mandap / Cone"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-stone-700 mb-1">
                              Category Group
                            </label>
                            <select
                              value={newIconGroup}
                              onChange={(e) =>
                                setNewIconGroup(e.target.value as CustomIconGroup)
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs"
                            >
                              <option value="Custom Uploaded">Custom Uploaded</option>
                              <option value="Desserts & Café">Desserts &amp; Café</option>
                              <option value="Catering & Events">Catering &amp; Events</option>
                              <option value="Decor & Lighting">Decor &amp; Lighting</option>
                              <option value="Infra & Utilities">Infra &amp; Utilities</option>
                              <option value="Gifts & VIP">Gifts &amp; VIP</option>
                            </select>
                          </div>
                        </div>

                        {newIconMode === 'upload' ? (
                          <div className="flex flex-wrap items-center gap-3">
                            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#411902] text-white text-xs font-bold cursor-pointer hover:bg-[#5A2405]">
                              <Upload className="w-3.5 h-3.5" />
                              <span>
                                {uploadingCustomIcon
                                  ? 'Processing...'
                                  : 'Choose PNG / WebP / SVG'}
                              </span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                className="hidden"
                                onChange={handleCustomIconFileSelect}
                              />
                            </label>
                            {newIconUploadedUrl && (
                              <div className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-stone-200">
                                <PageIconDisplay
                                  icon={newIconUploadedUrl}
                                  sizePx={newIconSizePx}
                                />
                                <span className="text-[11px] font-semibold text-emerald-700">
                                  Ready ({newIconSizePx}px)
                                </span>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-end gap-2.5">
                            <div className="flex-1">
                              <label className="block text-[11px] font-bold text-stone-700 mb-1">
                                Material Symbol ID (e.g. bakery_dining, local_shipping)
                              </label>
                              <input
                                type="text"
                                value={newIconSymbolCode}
                                onChange={(e) => setNewIconSymbolCode(e.target.value)}
                                placeholder="local_shipping"
                                className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-mono"
                              />
                            </div>
                            <div className="w-10 h-10 rounded-lg bg-white border border-stone-200 flex items-center justify-center shrink-0">
                              <PageIconDisplay
                                icon={newIconSymbolCode.trim() || 'auto_awesome'}
                                sizePx={newIconSizePx}
                                className="text-[#411902]"
                              />
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-bold text-stone-700">
                              Default Size:
                            </span>
                            <input
                              type="number"
                              min={12}
                              max={36}
                              value={newIconSizePx}
                              onChange={(e) =>
                                setNewIconSizePx(clampIconSizePx(Number(e.target.value), 20))
                              }
                              className="w-14 px-2 py-1 rounded-lg border border-stone-300 bg-white text-xs font-bold text-center tabular-nums"
                            />
                            <span className="text-[11px] text-stone-600">px</span>
                          </div>
                          <button
                            type="button"
                            onClick={handleAddCustomIconToLibrary}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#411902] hover:bg-[#5B2606] text-white text-xs font-bold"
                          >
                            <Save className="w-3.5 h-3.5" />
                            Save Icon &amp; Apply
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Search & Business Category Filter */}
                    <div className="space-y-2">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2.5" />
                        <input
                          type="text"
                          value={iconSearch}
                          onChange={(e) => setIconSearch(e.target.value)}
                          placeholder="Search 50+ icons (cake, sofa, flower, AC, water, gift)..."
                          className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-stone-300 text-xs bg-stone-50 focus:bg-white"
                        />
                      </div>

                      <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-0.5">
                        {ICON_GROUP_OPTIONS.map((grp) => {
                          if (
                            grp.id === 'Custom Uploaded' &&
                            !(settings.customIconLibrary && settings.customIconLibrary.length > 0)
                          ) {
                            return null;
                          }
                          const active = iconGroupFilter === grp.id;
                          return (
                            <button
                              key={grp.id}
                              type="button"
                              onClick={() => setIconGroupFilter(grp.id)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 border transition-colors ${
                                active
                                  ? 'bg-[#411902] text-white border-[#411902]'
                                  : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                              }`}
                            >
                              {grp.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Icon Picker Grid */}
                    <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 min-h-[340px] max-h-[660px] overflow-y-auto p-2.5 border border-stone-200 rounded-xl bg-stone-50">
                      {filteredIcons.map((ic, idx) => {
                        const active = activePage.icon === ic.id;
                        return (
                          <div key={ic.customRecordId || `${ic.id}-${idx}`} className="relative group">
                            <button
                              type="button"
                              onClick={() =>
                                updateDraftPage({
                                  icon: ic.id,
                                  ...(ic.defaultSizePx
                                    ? { iconSizePx: ic.defaultSizePx }
                                    : {}),
                                })
                              }
                              title={`${ic.label} · ${ic.group}`}
                              className={`w-full p-2 rounded-lg flex flex-col items-center gap-1 text-[10px] font-semibold border transition-all ${
                                active
                                  ? 'bg-[#411902] text-white border-[#411902] shadow-xs'
                                  : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
                              }`}
                            >
                              <PageIconDisplay icon={ic.id} sizePx={22} filled={active} />
                              <span className="truncate w-full text-center">
                                {ic.label}
                              </span>
                            </button>
                            {ic.isUserCustom && ic.customRecordId && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteCustomIcon(ic.customRecordId!, ic.id);
                                }}
                                title="Remove custom icon"
                                className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] opacity-0 group-hover:opacity-100 flex items-center justify-center shadow-xs transition-opacity"
                              >
                                ×
                              </button>
                            )}
                          </div>
                        );
                      })}
                      {filteredIcons.length === 0 && (
                        <div className="col-span-full py-10 text-center text-xs text-stone-500">
                          No icons match &ldquo;{iconSearch}&rdquo;. Try another keyword or click <strong>Add Icon</strong> above.
                        </div>
                      )}
                    </div>
                  </div>

                  {pages.length > 0 && (
                    <div className="pt-2 border-t border-stone-200 flex justify-end">
                      <button
                        type="button"
                        onClick={handleDeletePage}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete This Page
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: THEME, BACKGROUND, TILE PATTERN & BANNER */}
              {studioTab === 'theme' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-stone-700 mb-1">
                        Primary Accent Color
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={activePage.primaryColor}
                          onChange={(e) =>
                            updateDraftPage({ primaryColor: e.target.value })
                          }
                          className="h-9 w-11 rounded border border-stone-300 cursor-pointer"
                        />
                        <input
                          type="text"
                          value={activePage.primaryColor}
                          onChange={(e) =>
                            updateDraftPage({ primaryColor: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-mono"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-stone-700 mb-1">
                        Text Ink Color
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={activePage.textColor}
                          onChange={(e) =>
                            updateDraftPage({ textColor: e.target.value })
                          }
                          className="h-9 w-11 rounded border border-stone-300 cursor-pointer"
                        />
                        <input
                          type="text"
                          value={activePage.textColor}
                          onChange={(e) =>
                            updateDraftPage({ textColor: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Background Mode
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'solid', label: 'Solid Color' },
                          { id: 'gradient', label: 'Soft Gradient' },
                          { id: 'pattern-tile', label: 'Tile Pattern' },
                        ] as { id: CustomPageBgMode; label: string }[]
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => updateDraftPage({ bgMode: m.id })}
                          className={`py-2 px-2 rounded-lg text-xs font-bold border ${
                            activePage.bgMode === m.id
                              ? 'bg-[#411902] text-white border-[#411902]'
                              : 'bg-stone-50 text-stone-700 border-stone-200'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-stone-700 mb-1">
                        Page Background Color
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={activePage.bgColor}
                          onChange={(e) =>
                            updateDraftPage({ bgColor: e.target.value })
                          }
                          className="h-9 w-11 rounded border border-stone-300 cursor-pointer"
                        />
                        <input
                          type="text"
                          value={activePage.bgColor}
                          onChange={(e) =>
                            updateDraftPage({ bgColor: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-mono"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-stone-700 mb-1">
                        Card Surface Color
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={activePage.cardBgColor}
                          onChange={(e) =>
                            updateDraftPage({ cardBgColor: e.target.value })
                          }
                          className="h-9 w-11 rounded border border-stone-300 cursor-pointer"
                        />
                        <input
                          type="text"
                          value={activePage.cardBgColor}
                          onChange={(e) =>
                            updateDraftPage({ cardBgColor: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  {activePage.bgMode === 'gradient' && (
                    <div>
                      <label className="block text-xs font-bold text-stone-700 mb-1">
                        Gradient End Color
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={activePage.bgGradientEnd}
                          onChange={(e) =>
                            updateDraftPage({ bgGradientEnd: e.target.value })
                          }
                          className="h-9 w-11 rounded border border-stone-300 cursor-pointer"
                        />
                        <input
                          type="text"
                          value={activePage.bgGradientEnd}
                          onChange={(e) =>
                            updateDraftPage({ bgGradientEnd: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-mono"
                        />
                      </div>
                    </div>
                  )}

                  {activePage.bgMode === 'pattern-tile' && (
                    <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-3">
                      <div>
                        <label className="block text-xs font-bold text-stone-700 mb-1">
                          Background Tile Texture
                        </label>
                        <select
                          value={activePage.tilePattern}
                          onChange={(e) =>
                            updateDraftPage({
                              tilePattern: e.target.value as CustomPageTilePattern,
                            })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs bg-white"
                        >
                          {CUSTOM_PAGE_TILE_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <div className="flex justify-between text-xs font-semibold text-stone-600 mb-1">
                          <span>Tile Pattern Intensity</span>
                          <span className="tabular-nums">{activePage.tileOpacity}%</span>
                        </div>
                        <input
                          type="range"
                          min={2}
                          max={15}
                          value={Math.min(15, activePage.tileOpacity)}
                          onChange={(e) =>
                            updateDraftPage({ tileOpacity: Number(e.target.value) })
                          }
                          className="w-full accent-[#411902]"
                        />
                      </div>
                    </div>
                  )}

                  {/* Top Banner Section */}
                  <div className="p-3.5 rounded-xl border border-stone-200 space-y-3">
                    <label className="flex items-center justify-between text-xs font-bold text-stone-800 cursor-pointer">
                      <span>Show Top Hero Banner Above Page</span>
                      <input
                        type="checkbox"
                        checked={activePage.showBanner}
                        onChange={(e) =>
                          updateDraftPage({ showBanner: e.target.checked })
                        }
                        className="w-4 h-4 accent-[#411902]"
                      />
                    </label>

                    {activePage.showBanner && (
                      <>
                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-bold text-stone-600 mb-1">
                              Banner Height
                            </label>
                            <select
                              value={activePage.bannerHeight}
                              onChange={(e) =>
                                updateDraftPage({
                                  bannerHeight: e.target.value as
                                    | 'compact'
                                    | 'standard'
                                    | 'tall',
                                })
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs"
                            >
                              <option value="compact">Compact</option>
                              <option value="standard">Standard</option>
                              <option value="tall">Grand Showcase</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-stone-600 mb-1">
                              Banner Overlay ({activePage.bannerOverlayOpacity}%)
                            </label>
                            <input
                              type="range"
                              min={25}
                              max={85}
                              value={activePage.bannerOverlayOpacity}
                              onChange={(e) =>
                                updateDraftPage({
                                  bannerOverlayOpacity: Number(e.target.value),
                                })
                              }
                              className="w-full mt-2 accent-[#411902]"
                            />
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#411902] text-white text-xs font-bold cursor-pointer hover:bg-[#5A2405]">
                            <ImagePlus className="w-3.5 h-3.5" />
                            <span>
                              {uploadingBanner ? 'Optimizing...' : 'Upload Banner Photo'}
                            </span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              onChange={handleBannerUpload}
                            />
                          </label>
                          <input
                            type="text"
                            value={activePage.bannerImageUrl || ''}
                            onChange={(e) =>
                              updateDraftPage({ bannerImageUrl: e.target.value })
                            }
                            placeholder="Or paste banner image URL"
                            className="flex-1 px-2.5 py-2 rounded-lg border border-stone-300 text-xs"
                          />
                        </div>

                        <div>
                          <span className="block text-[11px] font-bold text-stone-600 mb-1.5">
                            Quick Studio Banner Presets
                          </span>
                          <div className="grid grid-cols-4 gap-1.5">
                            {CUSTOM_PAGE_IMAGE_PRESETS.slice(0, 4).map((preset) => (
                              <button
                                key={preset.url}
                                type="button"
                                onClick={() =>
                                  updateDraftPage({ bannerImageUrl: preset.url })
                                }
                                className="rounded-lg overflow-hidden border border-stone-200 hover:border-[#411902] aspect-video relative group"
                                title={preset.label}
                              >
                                <img
                                  src={preset.url}
                                  alt={preset.label}
                                  className="w-full h-full object-cover"
                                />
                              </button>
                            ))}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: FONTS, TEXT SCALE & LOGO BRANDING */}
              {studioTab === 'typography' && (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-3">
                    <label className="flex items-center justify-between text-xs font-bold text-stone-800 cursor-pointer">
                      <span>Show Store Brand Logo &amp; Name Header</span>
                      <input
                        type="checkbox"
                        checked={activePage.showBrandLogo}
                        onChange={(e) =>
                          updateDraftPage({ showBrandLogo: e.target.checked })
                        }
                        className="w-4 h-4 accent-[#411902]"
                      />
                    </label>
                    <p className="text-[11px] text-stone-600">
                      Turn OFF for a pure white-label look or vendor catalog without One More Scoop branding at the top.
                    </p>
                    <div>
                      <label className="block text-xs font-bold text-stone-700 mb-1">
                        Custom Header Note
                      </label>
                      <input
                        type="text"
                        value={activePage.customHeaderNote || ''}
                        onChange={(e) =>
                          updateDraftPage({ customHeaderNote: e.target.value })
                        }
                        placeholder="e.g., Certified Royal Wedding Infrastructure"
                        className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs bg-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-stone-700 mb-1">
                        Heading Display Font
                      </label>
                      <select
                        value={activePage.displayFont}
                        onChange={(e) =>
                          updateDraftPage({
                            displayFont: e.target
                              .value as CustomBuiltPage['displayFont'],
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs"
                      >
                        <option value="Playfair Display">Playfair Display (Royal Serif)</option>
                        <option value="Cormorant Garamond">Cormorant Garamond (Editorial)</option>
                        <option value="Lora">Lora (Classic Warm)</option>
                        <option value="Plus Jakarta Sans">Plus Jakarta Sans (Modern)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-stone-700 mb-1">
                        Body Copy Font
                      </label>
                      <select
                        value={activePage.bodyFont}
                        onChange={(e) =>
                          updateDraftPage({
                            bodyFont: e.target.value as CustomBuiltPage['bodyFont'],
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs"
                      >
                        <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                        <option value="Raleway">Raleway</option>
                        <option value="Inter">Inter</option>
                        <option value="DM Sans">DM Sans</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Typography Size Scale
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'compact', label: 'Compact' },
                          { id: 'standard', label: 'Standard' },
                          { id: 'large', label: 'Large Display' },
                        ] as const
                      ).map((sc) => (
                        <button
                          key={sc.id}
                          type="button"
                          onClick={() => updateDraftPage({ fontSizeScale: sc.id })}
                          className={`py-2 px-3 rounded-lg text-xs font-bold border ${
                            activePage.fontSizeScale === sc.id
                              ? 'bg-[#411902] text-white border-[#411902]'
                              : 'bg-stone-50 text-stone-700 border-stone-200'
                          }`}
                        >
                          {sc.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: CATEGORIES, QUALITY GRADES & PRICES */}
              {studioTab === 'catalog' && (
                <div className="space-y-4">
                  {/* Category Tags Manager */}
                  <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-2.5">
                    <span className="block text-xs font-bold text-stone-700">
                      Page Categories
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {activePage.categories.map((cat) => (
                        <span
                          key={cat}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-stone-200 text-xs font-semibold text-stone-800"
                        >
                          {cat}
                          <button
                            type="button"
                            onClick={() =>
                              updateDraftPage({
                                categories: activePage.categories.filter(
                                  (c) => c !== cat
                                ),
                              })
                            }
                            className="text-stone-400 hover:text-rose-600 ml-0.5"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newCategoryInput}
                        onChange={(e) => setNewCategoryInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddCategory();
                          }
                        }}
                        placeholder="Add category (e.g., Lighting, Flowers)"
                        className="flex-1 px-3 py-1.5 rounded-lg border border-stone-300 text-xs bg-white"
                      />
                      <button
                        type="button"
                        onClick={handleAddCategory}
                        className="px-3 py-1.5 rounded-lg bg-stone-800 text-white text-xs font-bold"
                      >
                        Add
                      </button>
                    </div>
                  </div>

                  {/* Items List */}
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-stone-600">
                      Items &amp; Price List ({activePage.items.length})
                    </span>
                    <button
                      type="button"
                      onClick={handleAddItem}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#411902] text-white text-xs font-bold"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Item
                    </button>
                  </div>

                  <div className="space-y-3">
                    {activePage.items.map((item) => (
                      <div
                        key={item.id}
                        className="p-3.5 rounded-xl border border-stone-200 bg-white space-y-2.5"
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-16 h-16 rounded-lg overflow-hidden bg-stone-100 border border-stone-200 shrink-0 relative">
                            {item.imageUrl ? (
                              <img
                                src={item.imageUrl}
                                alt={item.title}
                                className="w-full h-full object-cover"
                              />
                            ) : null}
                            <label className="absolute inset-0 bg-black/45 opacity-0 hover:opacity-100 flex items-center justify-center text-white text-[10px] font-bold cursor-pointer transition-opacity">
                              {uploadingItemId === item.id ? '...' : 'Upload'}
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                onChange={(e) => handleItemImageUpload(item.id, e)}
                              />
                            </label>
                          </div>

                          <div className="flex-1 min-w-0 space-y-2">
                            <input
                              type="text"
                              value={item.title}
                              onChange={(e) =>
                                handleUpdateItem(item.id, { title: e.target.value })
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-bold"
                              placeholder="Item Title"
                            />
                            <div className="grid grid-cols-2 gap-2">
                              <select
                                value={item.category}
                                onChange={(e) =>
                                  handleUpdateItem(item.id, {
                                    category: e.target.value,
                                  })
                                }
                                className="px-2 py-1 rounded-lg border border-stone-300 text-xs"
                              >
                                {(activePage.categories.length > 0
                                  ? activePage.categories
                                  : ['Featured']
                                ).map((cat) => (
                                  <option key={cat} value={cat}>
                                    {cat}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="text"
                                value={item.qualityGrade}
                                onChange={(e) =>
                                  handleUpdateItem(item.id, {
                                    qualityGrade: e.target.value,
                                  })
                                }
                                className="px-2 py-1 rounded-lg border border-stone-300 text-xs"
                                placeholder="Quality Grade (e.g. A++ Fresh)"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[10px] font-bold text-stone-500">
                              Price (₹)
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={item.price}
                              onChange={(e) =>
                                handleUpdateItem(item.id, {
                                  price: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-full px-2 py-1 rounded-lg border border-stone-300 text-xs font-bold tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-stone-500">
                              Unit Label
                            </label>
                            <input
                              type="text"
                              value={item.unitLabel}
                              onChange={(e) =>
                                handleUpdateItem(item.id, { unitLabel: e.target.value })
                              }
                              className="w-full px-2 py-1 rounded-lg border border-stone-300 text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-stone-500">
                              Button CTA
                            </label>
                            <input
                              type="text"
                              value={item.ctaLabel}
                              onChange={(e) =>
                                handleUpdateItem(item.id, { ctaLabel: e.target.value })
                              }
                              className="w-full px-2 py-1 rounded-lg border border-stone-300 text-xs"
                            />
                          </div>
                        </div>

                        <textarea
                          rows={2}
                          value={item.description}
                          onChange={(e) =>
                            handleUpdateItem(item.id, { description: e.target.value })
                          }
                          placeholder="Material specs, flower freshness, coverage or dimensions..."
                          className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs"
                        />

                        <div className="flex items-center justify-between pt-1">
                          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={item.active}
                              onChange={(e) =>
                                handleUpdateItem(item.id, { active: e.target.checked })
                              }
                              className="accent-[#411902]"
                            />
                            Visible on Page
                          </label>
                          <button
                            type="button"
                            onClick={() => handleDeleteItem(item.id)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Live Interactive Page Preview */}
          <div className="xl:col-span-7 xl:sticky xl:top-4 space-y-3">
            <div className="bg-white rounded-2xl border border-stone-200 px-4 py-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-stone-700">
                <span>Live Interactive Canvas Preview</span>
                <span className="text-stone-400">·</span>
                <span className="font-mono text-stone-500">/{activePage.slug}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPreviewWidth('desktop')}
                  className={`p-1.5 rounded-lg ${
                    previewWidth === 'desktop'
                      ? 'bg-[#411902] text-white'
                      : 'text-stone-500 hover:bg-stone-100'
                  }`}
                  title="Desktop preview"
                >
                  <Monitor className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewWidth('tablet')}
                  className={`p-1.5 rounded-lg ${
                    previewWidth === 'tablet'
                      ? 'bg-[#411902] text-white'
                      : 'text-stone-500 hover:bg-stone-100'
                  }`}
                  title="Tablet preview"
                >
                  <Tablet className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div
              className={`mx-auto transition-all duration-200 ${
                previewWidth === 'tablet' ? 'max-w-[680px]' : 'w-full'
              }`}
            >
              <CustomPageRenderer page={activePage} isPreviewMode />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
