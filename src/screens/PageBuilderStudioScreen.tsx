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
} from 'lucide-react';
import { useOms } from '../context/OmsContext';
import { CustomPageRenderer } from '../components/CustomPageRenderer';
import {
  CustomBuiltPage,
  CustomPageBgMode,
  CustomPageButtonStyle,
  CustomPageItem,
  CustomPageTilePattern,
} from '../types/oms';
import {
  CUSTOM_PAGE_ICON_LIBRARY,
  CUSTOM_PAGE_IMAGE_PRESETS,
  CUSTOM_PAGE_TILE_OPTIONS,
  createBlankCustomPage,
  getCustomPageButtonInlineStyle,
  resolveCustomPages,
} from '../utils/customPages';
import {
  validateAndProcessHeroImage,
  validateAndProcessProductImage,
} from '../utils/imageUpload';

type StudioTab = 'button' | 'theme' | 'typography' | 'catalog';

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

  const filteredIcons = useMemo(() => {
    const q = iconSearch.trim().toLowerCase();
    if (!q) return CUSTOM_PAGE_ICON_LIBRARY;
    return CUSTOM_PAGE_ICON_LIBRARY.filter(
      (ic) =>
        ic.label.toLowerCase().includes(q) ||
        ic.id.toLowerCase().includes(q) ||
        ic.group.toLowerCase().includes(q)
    );
  }, [iconSearch]);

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

  return (
    <div className="space-y-6">
      {/* Studio Top Bar */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#8B4A1E]">
            <Sparkles className="w-4 h-4" />
            <span>Zero-Code Page &amp; Sidebar Button Studio</span>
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
              <span className="material-symbols-outlined text-sm">{pg.icon}</span>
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

            <div className="p-5 space-y-5 max-h-[78vh] overflow-y-auto">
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
                          <span className="material-symbols-outlined text-base">
                            {activePage.icon}
                          </span>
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

                  {/* Icon Library */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-bold text-stone-700">
                        Icon Library ({filteredIcons.length})
                      </label>
                      <div className="relative w-44">
                        <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2" />
                        <input
                          type="text"
                          value={iconSearch}
                          onChange={(e) => setIconSearch(e.target.value)}
                          placeholder="Search icon..."
                          className="w-full pl-8 pr-2 py-1 rounded-lg border border-stone-300 text-xs"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 max-h-44 overflow-y-auto p-1 border border-stone-200 rounded-xl bg-stone-50">
                      {filteredIcons.map((ic) => {
                        const active = activePage.icon === ic.id;
                        return (
                          <button
                            key={ic.id}
                            type="button"
                            onClick={() => updateDraftPage({ icon: ic.id })}
                            className={`p-2 rounded-lg flex flex-col items-center gap-1 text-[10px] font-semibold border transition-all ${
                              active
                                ? 'bg-[#411902] text-white border-[#411902]'
                                : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
                            }`}
                          >
                            <span className="material-symbols-outlined text-lg">
                              {ic.id}
                            </span>
                            <span className="truncate w-full text-center">
                              {ic.label}
                            </span>
                          </button>
                        );
                      })}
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
                          min={3}
                          max={24}
                          value={activePage.tileOpacity}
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
          <div className="xl:col-span-7 space-y-3">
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
