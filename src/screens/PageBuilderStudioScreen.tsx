import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  Grid,
  ImagePlus,
  LayoutTemplate,
  Monitor,
  Palette,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Star,
  Tablet,
  Trash2,
  Type,
  Upload,
  UploadCloud,
  X,
} from 'lucide-react';
import { ImageUrlInputBar } from '../components/common/ImageUrlInputBar';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import { CustomPageRenderer } from '../components/CustomPageRenderer';
import { PageIconDisplay } from '../components/PageIconDisplay';
import { CatalogueItemEditor } from '../components/pageBuilder/CatalogueItemEditor';
import { CatalogueHeroStudioModal } from '../components/pageBuilder/CatalogueHeroStudioModal';
import { PageBannerStudioModal } from '../components/pageBuilder/PageBannerStudioModal';
import { CreatePageFormValues, CreatePageModal } from '../components/pageBuilder/CreatePageModal';
import { HierarchyTreePane } from '../components/pageBuilder/HierarchyTreePane';
import { RecycleBinView } from '../components/pageBuilder/RecycleBinView';
import {
  deleteCatalogueCategory,
  deleteCatalogueItem,
  deleteCataloguePage,
  deleteCatalogueSubcategory,
  duplicateCatalogueItem,
  formatCataloguePriceDisplay,
  formatMasterPricingUnit,
  loadAllCatalogueItems,
  loadMoreCatalogueItems,
  refreshMasterCatalogue,
  restoreCatalogueCategoryBundle,
  restoreCataloguePageBundle,
  restoreCatalogueSubcategoryBundle,
  sanitizeFirestoreId,
  saveCatalogueCategory,
  saveCatalogueItem,
  saveCataloguePage,
  saveCatalogueSubcategory,
  seed21DomainCatalogues,
  subscribeMasterCatalogue,
  syncLegacyCataloguesToMaster,
  toCustomBuiltPageAdapter,
  uploadCatalogueMediaFile,
} from '../services/masterCatalogueService';
import {
  buildRetiredPageNoticesFromBin,
  emptyAllRecycleBinEntries,
  moveToRecycleBin,
  readRecycleBin,
  removeRecycleBinEntry,
  subscribeRecycleBin,
} from '../services/recycleBinService';
import {
  BodyFontOption,
  BulkPackage,
  CatalogueCategoryDoc,
  CatalogueItemDoc,
  CatalogueSubcategoryDoc,
  CustomIconGroup,
  CustomPageBgMode,
  CustomPageButtonStyle,
  CustomPageTilePattern,
  CustomUploadedIcon,
  DisplayFontOption,
  EventDecorItem,
  GiftCatalogItem,
  MasterCataloguePageDoc,
  MasterInteractionMode,
  MasterPageType,
  MasterPublishStatus,
  RecycleBinEntryDoc,
} from '../types/oms';
import {
  CUSTOM_PAGE_IMAGE_PRESETS,
  CUSTOM_PAGE_TILE_OPTIONS,
  ICON_SIZE_PRESETS,
  clampIconSizePx,
  dedupeCustomPages,
  getCustomPageButtonInlineStyle,
  resolveAllIcons,
  resolveCustomPages,
} from '../utils/customPages';
import { validateAndProcessCustomIconFile } from '../utils/imageUpload';
import {
  bumpImageCacheVersion,
  resolveVersionedImageUrl,
  stripImageCacheBustParam,
} from '../utils/smartCloudDedupe';

type InspectorTab = 'general' | 'button' | 'theme' | 'typography';
type CenterMode = 'items' | 'preview';

const ICON_GROUP_OPTIONS: Array<{ id: 'ALL' | CustomIconGroup; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'Desserts & Café', label: 'Desserts' },
  { id: 'Catering & Events', label: 'Catering' },
  { id: 'Decor & Lighting', label: 'Decor' },
  { id: 'Infra & Utilities', label: 'Infra' },
  { id: 'Gifts & VIP', label: 'Gifts & VIP' },
  { id: 'Custom Uploaded', label: 'My Added' },
];

const DISPLAY_FONTS: DisplayFontOption[] = [
  'Playfair Display',
  'Fraunces',
  'Cormorant Garamond',
  'Bodoni Moda',
  'Outfit',
  'Bricolage Grotesque',
];

const BODY_FONTS: BodyFontOption[] = [
  'Plus Jakarta Sans',
  'Raleway',
  'DM Sans',
  'Manrope',
  'Lora',
  'Source Serif 4',
];

export const PageBuilderStudioScreen: React.FC = () => {
  const { userProfile } = useAuth();
  const {
    settings,
    updateSettings,
    menuItems,
    decorItems,
    giftItems,
    addBulkPackage,
    addDecorItem,
    addGiftItem,
    openCustomPage,
    showToast,
  } = useOms();

  const [pages, setPages] = useState<MasterCataloguePageDoc[]>([]);
  const [categories, setCategories] = useState<CatalogueCategoryDoc[]>([]);
  const [subcategories, setSubcategories] = useState<CatalogueSubcategoryDoc[]>([]);
  const [items, setItems] = useState<CatalogueItemDoc[]>([]);
  const [hasMoreItems, setHasMoreItems] = useState(false);
  const [loadingMoreItems, setLoadingMoreItems] = useState(false);
  const [refreshingCatalogue, setRefreshingCatalogue] = useState(false);

  const [selectedPageId, setSelectedPageId] = useState<string>('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | 'ALL'>('ALL');
  const [selectedSubcategoryId, setSelectedSubcategoryId] = useState<string | 'ALL'>('ALL');
  const [treeSearch, setTreeSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | MasterPublishStatus>('ALL');

  const [centerMode, setCenterMode] = useState<CenterMode>('items');
  const [previewWidth, setPreviewWidth] = useState<'desktop' | 'tablet'>('desktop');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('general');
  const [editingItem, setEditingItem] = useState<CatalogueItemDoc | null>(null);
  const [isSeeding, setIsSeeding] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [confirmDeletePage, setConfirmDeletePage] = useState(false);
  const [showCreatePageModal, setShowCreatePageModal] = useState(false);
  const [showHeroStudioModal, setShowHeroStudioModal] = useState(false);
  const [showBannerStudioModal, setShowBannerStudioModal] = useState(false);
  const [isDraggingBanner, setIsDraggingBanner] = useState(false);
  const [showAddMoreBannerPanel, setShowAddMoreBannerPanel] = useState(false);
  const [uploadingExtraBanner, setUploadingExtraBanner] = useState(false);
  const [isDraggingExtraBanner, setIsDraggingExtraBanner] = useState(false);
  const [confirmRemoveMainBanner, setConfirmRemoveMainBanner] = useState(false);
  const [confirmRemoveExtraBannerIdx, setConfirmRemoveExtraBannerIdx] = useState<number | null>(null);
  const [copiedMainBannerUrl, setCopiedMainBannerUrl] = useState(false);
  const [isPageDirty, setIsPageDirty] = useState(false);
  const isPageDirtyRef = useRef(false);
  const selectedPageIdRef = useRef('');
  const [savedRecently, setSavedRecently] = useState(false);
  const savedTimerRef = useRef<number | null>(null);
  const lastAutoJumpedQueryRef = useRef<string>('');
  const consumedFocusRef = useRef(false);

  useEffect(() => {
    isPageDirtyRef.current = isPageDirty;
  }, [isPageDirty]);

  useEffect(() => {
    selectedPageIdRef.current = selectedPageId;
  }, [selectedPageId]);
  const [showRecycleBin, setShowRecycleBin] = useState(false);
  const [recycleBinEntries, setRecycleBinEntries] = useState<RecycleBinEntryDoc[]>([]);
  const [restoringBinId, setRestoringBinId] = useState<string | null>(null);

  // Icon Library controls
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

  useEffect(() => {
    const unsub = subscribeMasterCatalogue({ publishedOnly: false }, (snap) => {
      setPages((prev) => {
        if (!isPageDirtyRef.current || !selectedPageIdRef.current) {
          return snap.pages;
        }
        const localDirty = prev.find((p) => p.id === selectedPageIdRef.current);
        if (!localDirty) return snap.pages;
        const existsInSnap = snap.pages.some((p) => p.id === localDirty.id);
        return existsInSnap
          ? snap.pages.map((p) => (p.id === localDirty.id ? localDirty : p))
          : [...snap.pages, localDirty];
      });
      setCategories(snap.categories);
      setSubcategories(snap.subcategories);
      setItems(snap.items);
      setHasMoreItems(Boolean(snap.hasMoreItems));

      let focusedPageId = '';
      if (!consumedFocusRef.current) {
        try {
          const raw = window.sessionStorage.getItem('oms_page_builder_focus');
          if (raw) {
            const parsed = JSON.parse(raw) as { pageId?: string; tab?: InspectorTab };
            if (parsed.pageId && snap.pages.some((p) => p.id === parsed.pageId)) {
              focusedPageId = parsed.pageId;
              if (
                parsed.tab === 'general' ||
                parsed.tab === 'button' ||
                parsed.tab === 'theme' ||
                parsed.tab === 'typography'
              ) {
                setInspectorTab(parsed.tab);
              }
              consumedFocusRef.current = true;
              window.sessionStorage.removeItem('oms_page_builder_focus');
            }
          }
        } catch {
          // ignore storage errors
        }
      }

      if (focusedPageId) {
        setSelectedPageId(focusedPageId);
      } else {
        setSelectedPageId((prev) =>
          prev && snap.pages.some((p) => p.id === prev) ? prev : snap.pages[0]?.id || ''
        );
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    return subscribeRecycleBin(setRecycleBinEntries);
  }, []);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  const activePage = useMemo(
    () => pages.find((p) => p.id === selectedPageId) ?? pages[0] ?? null,
    [pages, selectedPageId]
  );

  const pageCategories = useMemo(
    () =>
      categories
        .filter((c) => activePage && c.pageId === activePage.id)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [categories, activePage]
  );

  useEffect(() => {
    const q = treeSearch.trim().toLowerCase();
    if (!q) {
      lastAutoJumpedQueryRef.current = '';
      return;
    }
    if (pages.length === 0 || q === lastAutoJumpedQueryRef.current) return;

    const sortedPages = [...pages].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    const matchesForPage = (pg: MasterCataloguePageDoc) => {
      const pageMatches =
        pg.title.toLowerCase().includes(q) ||
        pg.pageCode.toLowerCase().includes(q) ||
        (pg.subtitle || '').toLowerCase().includes(q) ||
        (pg.categoryLabel || '').toLowerCase().includes(q) ||
        (pg.buttonLabel || '').toLowerCase().includes(q);
      const matchedCategories = categories
        .filter(
          (c) =>
            c.pageId === pg.id &&
            (c.name.toLowerCase().includes(q) || (c.description || '').toLowerCase().includes(q))
        )
        .sort((a, b) => a.sortOrder - b.sortOrder);
      const matchedSubIds = new Set(
        subcategories
          .filter((s) => s.pageId === pg.id && s.name.toLowerCase().includes(q))
          .map((s) => s.id)
      );
      const matchedItems = items
        .filter(
          (it) =>
            it.pageId === pg.id &&
            (it.title.toLowerCase().includes(q) ||
              it.skuCode.toLowerCase().includes(q) ||
              it.shortDescription.toLowerCase().includes(q) ||
              matchedSubIds.has(it.subcategoryId))
        )
        .sort((a, b) => a.sortOrder - b.sortOrder);
      const hasMatch = pageMatches || matchedCategories.length > 0 || matchedItems.length > 0;
      return { pg, pageMatches, matchedCategories, matchedItems, hasMatch };
    };

    const currentActive = sortedPages.find((p) => p.id === selectedPageId);
    const activeMatch = currentActive ? matchesForPage(currentActive) : null;
    const allMatches = sortedPages.map(matchesForPage).filter((m) => m.hasMatch);
    const chosen =
      activeMatch && activeMatch.hasMatch
        ? activeMatch
        : allMatches.find((m) => m.matchedItems.length > 0 || m.matchedCategories.length > 0) ||
          allMatches[0];

    if (!chosen) return;
    lastAutoJumpedQueryRef.current = q;

    const nextCategoryId =
      chosen.matchedItems.length > 0
        ? chosen.matchedItems[0].categoryId
        : chosen.matchedCategories.length > 0
          ? chosen.matchedCategories[0].id
          : 'ALL';

    if (chosen.pg.id !== selectedPageId) {
      setSelectedPageId(chosen.pg.id);
      setConfirmDeletePage(false);
      setIsPageDirty(false);
      setSavedRecently(false);
    }
    setSelectedCategoryId(nextCategoryId);
    setSelectedSubcategoryId('ALL');
    setCenterMode('items');
    setShowRecycleBin(false);
  }, [treeSearch, pages, categories, subcategories, items, selectedPageId]);

  const filteredItems = useMemo(() => {
    if (!activePage) return [];
    const q = treeSearch.trim().toLowerCase();
    const activePageMatches =
      !!q &&
      (activePage.title.toLowerCase().includes(q) ||
        activePage.pageCode.toLowerCase().includes(q) ||
        (activePage.subtitle || '').toLowerCase().includes(q) ||
        (activePage.categoryLabel || '').toLowerCase().includes(q) ||
        (activePage.buttonLabel || '').toLowerCase().includes(q));
    return items
      .filter((it) => {
        if (it.pageId !== activePage.id) return false;
        if (selectedCategoryId !== 'ALL' && it.categoryId !== selectedCategoryId) return false;
        if (selectedSubcategoryId !== 'ALL' && it.subcategoryId !== selectedSubcategoryId)
          return false;
        if (!q || activePageMatches) return true;
        const cat = categories.find((c) => c.id === it.categoryId);
        const sub = subcategories.find((s) => s.id === it.subcategoryId);
        return (
          it.title.toLowerCase().includes(q) ||
          it.skuCode.toLowerCase().includes(q) ||
          it.shortDescription.toLowerCase().includes(q) ||
          (cat?.name || '').toLowerCase().includes(q) ||
          (cat?.description || '').toLowerCase().includes(q) ||
          (sub?.name || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [
    activePage,
    categories,
    items,
    selectedCategoryId,
    selectedSubcategoryId,
    subcategories,
    treeSearch,
  ]);

  const adaptedPreviewPage = useMemo(() => {
    if (!activePage) return null;
    return toCustomBuiltPageAdapter(activePage, categories, items);
  }, [activePage, categories, items]);

  const allIcons = useMemo(
    () => resolveAllIcons(settings.customIconLibrary),
    [settings.customIconLibrary]
  );

  const filteredIcons = useMemo(() => {
    const q = iconSearch.trim().toLowerCase();
    return allIcons.filter((ic) => {
      if (iconGroupFilter !== 'ALL' && ic.group !== iconGroupFilter) return false;
      if (!q) return true;
      return (
        ic.label.toLowerCase().includes(q) ||
        ic.id.toLowerCase().includes(q) ||
        ic.group.toLowerCase().includes(q)
      );
    });
  }, [allIcons, iconGroupFilter, iconSearch]);

  const syncSidebarBridge = (
    nextPages: MasterCataloguePageDoc[],
    overrideBinEntries?: RecycleBinEntryDoc[]
  ) => {
    const sidebarPages = dedupeCustomPages(
      nextPages
        .filter((p) => p.status === 'published')
        .map((p) => toCustomBuiltPageAdapter(p, categories, items))
    );

    const retiredPageNotices = buildRetiredPageNoticesFromBin(
      overrideBinEntries ?? readRecycleBin()
    );

    updateSettings({
      ...settings,
      ...(sidebarPages.length > 0 ? { customPages: sidebarPages } : {}),
      retiredPageNotices,
    });
  };

  const syncRetiredNoticesToSettings = (nextBinEntries: RecycleBinEntryDoc[]) => {
    updateSettings({
      ...settings,
      retiredPageNotices: buildRetiredPageNoticesFromBin(nextBinEntries),
    });
  };

  const handleRestoreBinEntry = async (entry: RecycleBinEntryDoc) => {
    setRestoringBinId(entry.id);
    try {
      if (entry.entityType === 'page') {
        const page = entry.payload?.page as MasterCataloguePageDoc | undefined;
        if (page) {
          const cats = (entry.payload?.categories as CatalogueCategoryDoc[]) || [];
          const subs = (entry.payload?.subcategories as CatalogueSubcategoryDoc[]) || [];
          const pageItems = (entry.payload?.items as CatalogueItemDoc[]) || [];
          await restoreCataloguePageBundle({
            page,
            categories: cats,
            subcategories: subs,
            items: pageItems,
          });
          setSelectedPageId(page.id);
          setShowRecycleBin(false);
        }
      } else if (entry.entityType === 'category') {
        const category = entry.payload?.category as CatalogueCategoryDoc | undefined;
        if (category) {
          await restoreCatalogueCategoryBundle({
            category,
            subcategories: (entry.payload?.subcategories as CatalogueSubcategoryDoc[]) || [],
            items: (entry.payload?.items as CatalogueItemDoc[]) || [],
          });
        }
      } else if (entry.entityType === 'subcategory') {
        const subcategory = entry.payload?.subcategory as CatalogueSubcategoryDoc | undefined;
        if (subcategory) {
          await restoreCatalogueSubcategoryBundle({
            subcategory,
            items: (entry.payload?.items as CatalogueItemDoc[]) || [],
          });
        }
      } else if (entry.entityType === 'item') {
        const item = entry.payload?.item as CatalogueItemDoc | undefined;
        if (item) {
          await saveCatalogueItem(item);
        }
      } else if (entry.entityType === 'image') {
        const imageUrl = String(entry.payload?.imageUrl || '');
        if (imageUrl) {
          if (entry.imageParentKind === 'page_banner' && entry.parentPageId) {
            const targetPage = pages.find((p) => p.id === entry.parentPageId);
            if (targetPage) {
              if (entry.payload?.isAdditionalBanner) {
                const nextExtra = Array.from(
                  new Set([...(targetPage.additionalBannerUrls || []), imageUrl])
                ).slice(0, 12);
                await saveCataloguePage({
                  ...targetPage,
                  additionalBannerUrls: nextExtra,
                });
              } else {
                await saveCataloguePage({
                  ...targetPage,
                  bannerImageUrl: imageUrl,
                  showBanner: true,
                });
              }
            }
          } else if (
            (entry.imageParentKind === 'item_gallery' || entry.imageParentKind === 'item_main') &&
            entry.payload?.itemId
          ) {
            const targetItem = items.find((it) => it.id === String(entry.payload.itemId));
            if (targetItem) {
              const nextGallery = Array.from(
                new Set([imageUrl, ...(targetItem.galleryImages || [])])
              ).slice(0, 12);
              await saveCatalogueItem({
                ...targetItem,
                galleryImages: nextGallery,
                mainImageUrl:
                  entry.imageParentKind === 'item_main' || !targetItem.mainImageUrl
                    ? imageUrl
                    : targetItem.mainImageUrl,
              });
            }
          }
        }
      } else if (entry.entityType === 'package') {
        const pkg = entry.payload?.package as BulkPackage | undefined;
        if (pkg) {
          const { id: _ignored, ...rest } = pkg;
          addBulkPackage(rest);
        }
      } else if (entry.entityType === 'decor') {
        const decor = entry.payload?.decor as EventDecorItem | undefined;
        if (decor) {
          const { id: _ignored, ...rest } = decor;
          addDecorItem(rest);
        }
      } else if (entry.entityType === 'gift') {
        const gift = entry.payload?.gift as GiftCatalogItem | undefined;
        if (gift) {
          const { id: _ignored, ...rest } = gift;
          addGiftItem(rest);
        }
      }

      await removeRecycleBinEntry(entry.id);
      syncRetiredNoticesToSettings(readRecycleBin());
      showToast(`Restored "${entry.title}" successfully.`);
    } finally {
      setRestoringBinId(null);
    }
  };

  const handlePermanentDeleteBinEntry = async (entry: RecycleBinEntryDoc) => {
    await removeRecycleBinEntry(entry.id);
    syncRetiredNoticesToSettings(readRecycleBin());
    showToast(`Permanently deleted "${entry.title}".`);
  };

  const handleEmptyRecycleBin = async () => {
    await emptyAllRecycleBinEntries();
    syncRetiredNoticesToSettings([]);
    showToast('Recycle Bin emptied permanently.');
  };

  const activePageDuplicates = useMemo(() => {
    if (!activePage) return [] as string[];
    const norm = (v?: string) => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const others = pages.filter((p) => p.id !== activePage.id);
    const warnings: string[] = [];
    const titleHit = others.find((p) => norm(p.title) && norm(p.title) === norm(activePage.title));
    if (titleHit) {
      warnings.push(`Page name matches "${titleHit.title}" (Code ${titleHit.pageCode})`);
    }
    const labelHit = others.find(
      (p) =>
        norm(p.buttonLabel || p.title) &&
        norm(p.buttonLabel || p.title) === norm(activePage.buttonLabel || activePage.title)
    );
    if (labelHit && labelHit.id !== titleHit?.id) {
      warnings.push(`Sidebar button label matches "${labelHit.title}"`);
    }
    const codeHit = others.find(
      (p) =>
        activePage.pageCode.trim() &&
        p.pageCode.trim().toUpperCase() === activePage.pageCode.trim().toUpperCase()
    );
    if (codeHit) {
      warnings.push(`Short code "${activePage.pageCode}" is already used by "${codeHit.title}"`);
    }
    return warnings;
  }, [activePage, pages]);

  const handleUpdatePageField = (patch: Partial<MasterCataloguePageDoc>) => {
    if (!activePage) return;
    const updated: MasterCataloguePageDoc = {
      ...activePage,
      ...patch,
      updatedAtIso: new Date().toISOString(),
    };
    setPages((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    setIsPageDirty(true);
    setSavedRecently(false);
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current);
      savedTimerRef.current = null;
    }
  };

  const handleSaveActivePage = async (overrideStatus?: MasterPublishStatus) => {
    if (!activePage) return;
    if (activePageDuplicates.length > 0 && overrideStatus !== 'archived') {
      showToast(`Fix duplicate first: ${activePageDuplicates[0]}`);
      setInspectorTab('general');
      return;
    }
    const nowIso = new Date().toISOString();
    const nowMs = Date.parse(nowIso) || Date.now();
    const cleanBannerUrl = stripImageCacheBustParam(activePage.bannerImageUrl || '');
    const cleanExtraUrls = (activePage.additionalBannerUrls || [])
      .map((u) => stripImageCacheBustParam(u))
      .filter(Boolean);
    if (cleanBannerUrl) {
      bumpImageCacheVersion(cleanBannerUrl, nowMs);
    }
    cleanExtraUrls.forEach((u) => bumpImageCacheVersion(u, nowMs));
    const toSave: MasterCataloguePageDoc = {
      ...activePage,
      bannerImageUrl: cleanBannerUrl,
      additionalBannerUrls: cleanExtraUrls,
      status: overrideStatus || activePage.status,
      updatedAtIso: nowIso,
    };
    setPages((prev) => prev.map((p) => (p.id === toSave.id ? toSave : p)));
    isPageDirtyRef.current = false;
    setIsPageDirty(false);
    const res = await saveCataloguePage(toSave);
    const nextPages = pages.map((p) => (p.id === toSave.id ? toSave : p));
    syncSidebarBridge(nextPages);
    setSavedRecently(true);
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current);
    }
    savedTimerRef.current = window.setTimeout(() => {
      setSavedRecently(false);
      savedTimerRef.current = null;
    }, 3500);
    showToast(
      res.syncedToCloud
        ? `Saved to Cloud ✓ — "${toSave.title}" is live across Master Catalogue & Sidebar.`
        : `⚠ Cloud save failed for "${toSave.title}"${res.error ? `: ${res.error}` : ' — check Firestore rules.'}`
    );
  };

  const handleCreatePageFromModal = async (values: CreatePageFormValues) => {
    const uid = userProfile?.uid || 'local_admin';
    const nowIso = new Date().toISOString();
    const id = sanitizeFirestoreId(values.slug || `custom_${Date.now()}`, 'mpg');
    const maxSort = pages.reduce((acc, p) => Math.max(acc, p.sortOrder || 0), 0);
    const freshPage: MasterCataloguePageDoc = {
      id,
      slug: values.slug,
      pageCode: values.pageCode,
      title: values.title,
      subtitle: values.subtitle,
      categoryLabel: values.categoryLabel,
      pageType: values.pageType,
      defaultInteractionMode: values.defaultInteractionMode,
      status: values.publishImmediately ? 'published' : 'draft',
      sortOrder: maxSort + 10,
      showInAdminSidebar: values.showInAdminSidebar,
      showInStorefrontNav: values.showInStorefrontNav,
      showInCatalogueHub: true,
      showBrandLogo: true,
      customHeaderNote: `${values.pageCode} • ${values.categoryLabel.toUpperCase()}`,
      icon: 'celebration',
      iconSizePx: 18,
      buttonLabel: values.buttonLabel,
      buttonStyle: 'outline',
      buttonShape: 'pill',
      buttonBorderPx: 1.5,
      buttonBgColor: '#411902',
      buttonTextColor: '#411902',
      showIconOnButton: true,
      primaryColor: '#411902',
      textColor: '#1D1B17',
      cardBgColor: '#FFFFFF',
      bgMode: 'pattern-tile',
      bgColor: '#FFF8F0',
      bgGradientEnd: '#F3E5D5',
      tilePattern: 'subtle-grid',
      tileOpacity: 6,
      showBanner: true,
      bannerImageUrl: CUSTOM_PAGE_IMAGE_PRESETS[0]?.url,
      bannerHeight: 'compact',
      bannerOverlayOpacity: 50,
      displayFont: 'Playfair Display',
      bodyFont: 'Plus Jakarta Sans',
      fontSizeScale: 'standard',
      createdByUid: uid,
      updatedByUid: uid,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    await saveCataloguePage(freshPage);
    const starterCatSlug =
      values.starterCategoryName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 50) || 'signature-offerings';
    const defaultCatId = sanitizeFirestoreId(`${id}_${starterCatSlug}`, 'mcat');
    await saveCatalogueCategory({
      id: defaultCatId,
      pageId: id,
      name: values.starterCategoryName,
      slug: starterCatSlug,
      sortOrder: 10,
      active: true,
      createdByUid: uid,
      updatedByUid: uid,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    });
    const defaultSubId = sanitizeFirestoreId(`${defaultCatId}_standard`, 'msub');
    await saveCatalogueSubcategory({
      id: defaultSubId,
      pageId: id,
      categoryId: defaultCatId,
      name: 'Standard Tier',
      slug: 'standard-tier',
      sortOrder: 10,
      active: true,
      createdByUid: uid,
      updatedByUid: uid,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    });

    const nextPages = [...pages, freshPage];
    if (values.publishImmediately) {
      syncSidebarBridge(nextPages);
    }
    setStatusFilter('ALL');
    setSelectedPageId(id);
    setSelectedCategoryId(defaultCatId);
    setSelectedSubcategoryId('ALL');
    setIsPageDirty(false);
    showToast(`Created "${freshPage.title}" (${values.publishImmediately ? 'Published' : 'Draft'}).`);
  };

  const handleCreateCategory = async (pageId: string, name: string) => {
    const uid = userProfile?.uid || 'local_admin';
    const nowIso = new Date().toISOString();
    const catId = sanitizeFirestoreId(`${pageId}_${name}_${Date.now().toString(36)}`, 'mcat');
    const cat: CatalogueCategoryDoc = {
      id: catId,
      pageId,
      name,
      slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60) || 'category',
      sortOrder: (categories.filter((c) => c.pageId === pageId).length + 1) * 10,
      active: true,
      createdByUid: uid,
      updatedByUid: uid,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    await saveCatalogueCategory(cat);
    const subId = sanitizeFirestoreId(`${catId}_general`, 'msub');
    await saveCatalogueSubcategory({
      id: subId,
      pageId,
      categoryId: catId,
      name: 'General',
      slug: 'general',
      sortOrder: 10,
      active: true,
      createdByUid: uid,
      updatedByUid: uid,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    });
    setSelectedCategoryId(catId);
    showToast(`Added category "${name}"`);
  };

  const handleCreateSubcategory = async (pageId: string, categoryId: string, name: string) => {
    const uid = userProfile?.uid || 'local_admin';
    const nowIso = new Date().toISOString();
    const subId = sanitizeFirestoreId(`${categoryId}_${name}_${Date.now().toString(36)}`, 'msub');
    await saveCatalogueSubcategory({
      id: subId,
      pageId,
      categoryId,
      name,
      slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60) || 'subcategory',
      sortOrder: (subcategories.filter((s) => s.categoryId === categoryId).length + 1) * 10,
      active: true,
      createdByUid: uid,
      updatedByUid: uid,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    });
    setSelectedSubcategoryId(subId);
    showToast(`Added subcategory "${name}"`);
  };

  const handleCreateNewItem = async (
    targetPageId?: string,
    targetCatId?: string,
    targetSubId?: string
  ) => {
    const pgId = targetPageId || activePage?.id;
    if (!pgId) return;
    const uid = userProfile?.uid || 'local_admin';
    const nowIso = new Date().toISOString();

    let catId =
      targetCatId ||
      (selectedCategoryId !== 'ALL' ? selectedCategoryId : pageCategories[0]?.id);
    if (!catId) {
      catId = sanitizeFirestoreId(`${pgId}_general`, 'mcat');
      await saveCatalogueCategory({
        id: catId,
        pageId: pgId,
        name: 'General Services',
        slug: 'general-services',
        sortOrder: 10,
        active: true,
        createdByUid: uid,
        updatedByUid: uid,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      });
    }

    let subId =
      targetSubId ||
      (selectedSubcategoryId !== 'ALL'
        ? selectedSubcategoryId
        : subcategories.find((s) => s.categoryId === catId)?.id);
    if (!subId) {
      subId = sanitizeFirestoreId(`${catId}_standard`, 'msub');
      await saveCatalogueSubcategory({
        id: subId,
        pageId: pgId,
        categoryId: catId,
        name: 'Standard',
        slug: 'standard',
        sortOrder: 10,
        active: true,
        createdByUid: uid,
        updatedByUid: uid,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      });
    }

    const pg = pages.find((p) => p.id === pgId);
    const freshItem: CatalogueItemDoc = {
      id: sanitizeFirestoreId(`svc_${Date.now().toString(36)}`, 'mitem'),
      skuCode: `OMS-${pg?.pageCode || 'X'}-${items.length + 1}`,
      pageId: pgId,
      categoryId: catId,
      subcategoryId: subId,
      title: 'New Curated Event Service',
      shortDescription: 'Describe inclusions, setup dimensions, or plate count.',
      detailedDescription: 'Full service delivery with dedicated One More Scoop quality crew.',
      mainImageUrl: CUSTOM_PAGE_IMAGE_PRESETS[0]?.url || '',
      galleryImages: CUSTOM_PAGE_IMAGE_PRESETS[0]?.url ? [CUSTOM_PAGE_IMAGE_PRESETS[0].url] : [],
      basePrice: 15000,
      pricingType: 'fixed_price',
      unitLabel: 'per setup',
      qualityGrade: 'A++ Boutique Standard',
      interactionMode: 'inherit_page',
      minQty: 1,
      maxQty: 100,
      gstConfig: { applicable: true, gstRatePercent: 18, taxMode: 'exclusive' },
      variants: [],
      addons: [],
      customerVisibleInfo: '',
      tags: [],
      availabilityStatus: 'available',
      featuredPopular: false,
      sortOrder: (filteredItems.length + 1) * 10,
      status: 'published',
      ctaLabel: 'Add to Event Plan',
      defaultVendorIds: [],
      eligibleOutletIds: ['all'],
      createdByUid: uid,
      updatedByUid: uid,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    setEditingItem(freshItem);
  };

  const handleSeed21Domains = async () => {
    setIsSeeding(true);
    try {
      const res = await seed21DomainCatalogues(false);
      if (res.restoredCategories > 0 || res.restoredItems > 0) {
        showToast(
          `Restored ${res.restoredCategories} categories & ${res.restoredItems} services across ${res.pagesCount} pages.`
        );
      } else {
        showToast(
          `All ${res.pagesCount} Master Pages (${res.categoriesCount} categories, ${res.itemsCount} services) are ready.`
        );
      }
    } finally {
      setIsSeeding(false);
    }
  };

  const handleSyncLegacy = async () => {
    setIsSeeding(true);
    try {
      const res = await syncLegacyCataloguesToMaster({
        customPages: resolveCustomPages(settings),
        products: menuItems,
        decorItems,
        giftItems,
      });
      showToast(
        `Synced ${res.importedPages} custom pages & ${res.importedItems} existing products/decor/gifts into Master Catalogue.`
      );
    } finally {
      setIsSeeding(false);
    }
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activePage) return;
    setUploadingBanner(true);
    try {
      const url = stripImageCacheBustParam(
        await uploadCatalogueMediaFile(file, 'pages', {
          forceFreshUpload: true,
          sectionTitle: 'Custom Studio Pages',
          itemTitle: activePage.title || activePage.categoryLabel || 'Custom Page Banner',
        })
      );
      bumpImageCacheVersion(url, Date.now());
      handleUpdatePageField({ bannerImageUrl: url, showBanner: true });
      showToast('Fresh banner uploaded — click Save Page to publish to Cloud.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Banner cloud upload failed.');
    } finally {
      setUploadingBanner(false);
    }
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
        setNewIconLabel(
          file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 24) || 'Custom Icon'
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Icon upload failed.');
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
      showToast('Please provide an icon image or Material symbol name.');
      return;
    }
    const entry: CustomUploadedIcon = {
      id: `ci-${Date.now()}`,
      label: newIconLabel.trim() || 'Custom Icon',
      group: newIconGroup,
      kind: newIconMode === 'upload' ? 'image' : 'symbol',
      value,
      defaultSizePx: clampIconSizePx(newIconSizePx, 20),
      createdAtIso: new Date().toISOString(),
    };
    const nextLib = [entry, ...(settings.customIconLibrary || [])];
    updateSettings({ ...settings, customIconLibrary: nextLib });
    handleUpdatePageField({ icon: entry.value, iconSizePx: entry.defaultSizePx });
    setShowAddIconPanel(false);
    setNewIconLabel('');
    setNewIconUploadedUrl('');
    showToast(`Added "${entry.label}" to Icon Library.`);
  };

  return (
    <div className="space-y-4">
      {/* Studio Top Bar */}
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#A5374F]">
            Central Master Catalogue Builder
          </span>
          <h1 className="font-headline text-title-lg text-[#411902]">
            Create Page &amp; Sidebar Button Studio
          </h1>
          <p className="text-xs text-light-on-surface-variant">
            Simple flow: <strong>1.</strong> Pick or create a page &rarr;{' '}
            <strong>2.</strong> Add categories &amp; services &rarr;{' '}
            <strong>3.</strong> Click Save &amp; Publish.
          </p>
          {isPageDirty && activePage && (
            <span className="mt-1 inline-flex items-center gap-1 rounded bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
              Unsaved changes on "{activePage.title}" — click Save &amp; Publish
            </span>
          )}
          {!isPageDirty && savedRecently && activePage && (
            <span className="mt-1 inline-flex items-center gap-1 rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Saved &amp; Published ✓
            </span>
          )}
        </div>

        {activePage && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-light-outline-variant bg-[#FFF8F0] p-0.5">
              <button
                type="button"
                onClick={() => setCenterMode('items')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  centerMode === 'items'
                    ? 'bg-[#411902] text-white'
                    : 'text-[#411902]'
                }`}
              >
                <Grid className="w-3.5 h-3.5" />
                Items ({filteredItems.length})
              </button>
              <button
                type="button"
                onClick={() => setCenterMode('preview')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  centerMode === 'preview'
                    ? 'bg-[#411902] text-white'
                    : 'text-[#411902]'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                Live Customer Preview
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowHeroStudioModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D7A16B] bg-[#FFF8F0] text-xs font-semibold text-[#411902] hover:bg-[#F3E5D5] cursor-pointer"
              title="Customize the Catalogue Hero Banner, Color Theme & Luxury Effects"
            >
              <Palette className="w-3.5 h-3.5 text-[#A5374F]" />
              Hero &amp; Theme
            </button>

            <button
              type="button"
              onClick={() => void handleSaveActivePage('published')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-white text-xs font-semibold transition-colors cursor-pointer ${
                savedRecently && !isPageDirty
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-[#411902] hover:bg-[#5B2606]'
              }`}
            >
              {savedRecently && !isPageDirty ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Saved &amp; Published ✓
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  Save &amp; Publish
                </>
              )}
            </button>

            <button
              type="button"
              disabled={refreshingCatalogue}
              onClick={async () => {
                setRefreshingCatalogue(true);
                try {
                  await refreshMasterCatalogue({ publishedOnly: false, force: true });
                  showToast('Catalogue refreshed from cloud.');
                } finally {
                  setRefreshingCatalogue(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-xs font-semibold text-[#411902] hover:bg-[#FFF8F0] cursor-pointer disabled:opacity-50"
              title="Refresh Master Catalogue from Firestore"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshingCatalogue ? 'animate-spin' : ''}`} />
              {refreshingCatalogue ? 'Refreshing...' : 'Refresh'}
            </button>

            <button
              type="button"
              onClick={() => {
                syncSidebarBridge(pages);
                openCustomPage(activePage.id);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-xs font-semibold text-[#411902] hover:bg-[#FFF8F0] cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open Page
            </button>
          </div>
        )}
      </div>

      {/* 3-Pane Master Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* LEFT PANE: Hierarchy Tree */}
        <div className="lg:col-span-3 flex flex-col lg:h-[calc(100vh-175px)] lg:min-h-[680px]">
          <HierarchyTreePane
            pages={pages}
            categories={categories}
            subcategories={subcategories}
            items={items}
            selectedPageId={activePage?.id || ''}
            selectedCategoryId={selectedCategoryId}
            selectedSubcategoryId={selectedSubcategoryId}
            searchQuery={treeSearch}
            statusFilter={statusFilter}
            onSearchChange={setTreeSearch}
            onStatusFilterChange={setStatusFilter}
            onSelectPage={(id) => {
              setSelectedPageId(id);
              setConfirmDeletePage(false);
              setConfirmRemoveMainBanner(false);
              setConfirmRemoveExtraBannerIdx(null);
              setShowAddMoreBannerPanel(false);
              setIsPageDirty(false);
              setSavedRecently(false);
              setShowRecycleBin(false);
            }}
            onSelectCategory={(catId) => {
              setSelectedCategoryId(catId);
              setCenterMode('items');
              setShowRecycleBin(false);
            }}
            onSelectSubcategory={(subId) => {
              setSelectedSubcategoryId(subId);
              setShowRecycleBin(false);
            }}
            onCreatePage={() => {
              setShowRecycleBin(false);
              setShowCreatePageModal(true);
            }}
            onCreateCategory={(pgId, name) => void handleCreateCategory(pgId, name)}
            onCreateSubcategory={(pgId, catId, name) =>
              void handleCreateSubcategory(pgId, catId, name)
            }
            onCreateItemInSubcategory={(pgId, catId, subId) =>
              void handleCreateNewItem(pgId, catId, subId)
            }
            onDeleteCategory={(catId) => {
              const cat = categories.find((c) => c.id === catId);
              if (cat) {
                const parentPg = pages.find((p) => p.id === cat.pageId);
                void moveToRecycleBin({
                  entityType: 'category',
                  entityId: cat.id,
                  title: cat.name,
                  subtitle: cat.description || 'Catalogue category',
                  categoryLabel: parentPg?.categoryLabel,
                  parentPageId: cat.pageId,
                  parentPageTitle: parentPg?.title,
                  deletedByName: userProfile?.displayName || 'Admin',
                  payload: {
                    category: cat,
                    subcategories: subcategories.filter((s) => s.categoryId === catId),
                    items: items.filter((i) => i.categoryId === catId),
                  },
                });
              }
              void deleteCatalogueCategory(catId);
              if (selectedCategoryId === catId) setSelectedCategoryId('ALL');
              showToast('Category moved to Recycle Bin.');
            }}
            onDeleteSubcategory={(subId) => {
              const sub = subcategories.find((s) => s.id === subId);
              if (sub) {
                const parentPg = pages.find((p) => p.id === sub.pageId);
                void moveToRecycleBin({
                  entityType: 'subcategory',
                  entityId: sub.id,
                  title: sub.name,
                  subtitle: 'Catalogue subcategory',
                  categoryLabel: parentPg?.categoryLabel,
                  parentPageId: sub.pageId,
                  parentPageTitle: parentPg?.title,
                  parentCategoryId: sub.categoryId,
                  deletedByName: userProfile?.displayName || 'Admin',
                  payload: {
                    subcategory: sub,
                    items: items.filter((i) => i.subcategoryId === subId),
                  },
                });
              }
              void deleteCatalogueSubcategory(subId);
              if (selectedSubcategoryId === subId) setSelectedSubcategoryId('ALL');
              showToast('Subcategory moved to Recycle Bin.');
            }}
            onSeed21Domains={handleSeed21Domains}
            onSyncLegacy={handleSyncLegacy}
            isSeeding={isSeeding}
            recycleBinCount={recycleBinEntries.length}
            showRecycleBin={showRecycleBin}
            onToggleRecycleBin={() => setShowRecycleBin((v) => !v)}
          />
        </div>

        {/* WHEN RECYCLE BIN IS OPEN: Full-Width Executive Recovery Archive */}
        {showRecycleBin ? (
          <div className="lg:col-span-9 lg:min-h-[680px]">
            <RecycleBinView
              entries={recycleBinEntries}
              restoringId={restoringBinId}
              onRestore={handleRestoreBinEntry}
              onPermanentDelete={handlePermanentDeleteBinEntry}
              onEmptyBin={handleEmptyRecycleBin}
              onClose={() => setShowRecycleBin(false)}
            />
          </div>
        ) : (
        <>
        {/* CENTER PANE: Item Grid OR Live Customer Preview */}
        <div className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-xl overflow-hidden lg:h-[calc(100vh-175px)] lg:min-h-[680px] flex flex-col">
          {!activePage ? (
            <div className="p-10 text-center text-sm text-light-on-surface-variant">
              Select or create a Master Catalogue page on the left to start.
            </div>
          ) : centerMode === 'items' ? (
            <>
              {/* Category / Subcategory Breadcrumb & Add Item Bar */}
              <div className="p-4 border-b border-light-outline-variant bg-[#FFF8F0] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#A5374F]">
                      {activePage.pageCode} • {activePage.categoryLabel}
                    </span>
                    <h2 className="font-headline text-title-md text-[#411902] truncate">
                      {activePage.title}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCreateNewItem()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#A5374F] text-white text-xs font-semibold hover:opacity-95 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Service / Item
                  </button>
                </div>

                {/* Filter chips */}
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategoryId('ALL');
                      setSelectedSubcategoryId('ALL');
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                      selectedCategoryId === 'ALL'
                        ? 'bg-[#411902] text-white'
                        : 'bg-white border border-light-outline-variant text-[#411902]'
                    }`}
                  >
                    All Categories
                  </button>
                  {pageCategories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setSelectedCategoryId(cat.id);
                        setSelectedSubcategoryId('ALL');
                      }}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                        selectedCategoryId === cat.id
                          ? 'bg-[#411902] text-white'
                          : 'bg-white border border-light-outline-variant text-[#411902]'
                      }`}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Items List */}
              <div className="p-4 space-y-3 overflow-y-auto flex-1 min-h-0">
                {filteredItems.length === 0 ? (
                  <div className="py-14 text-center border border-dashed border-light-outline-variant rounded-xl">
                    <Sparkles className="w-7 h-7 mx-auto mb-2 text-[#D7A16B]" />
                    <p className="text-sm font-semibold text-[#411902]">
                      No items in this view yet
                    </p>
                    <p className="text-xs text-light-on-surface-variant mb-3">
                      Click "Add Service / Item" above to add offerings with variants, GST &amp; multi-pricing.
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleCreateNewItem()}
                      className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-[#411902] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Create First Item
                    </button>
                  </div>
                ) : (
                  filteredItems.map((it) => {
                    const catName =
                      categories.find((c) => c.id === it.categoryId)?.name ||
                      pageCategories[0]?.name ||
                      'Uncategorized';
                    const subName =
                      subcategories.find((s) => s.id === it.subcategoryId)?.name || 'General';
                    return (
                      <div
                        key={it.id}
                        className="rounded-xl border border-light-outline-variant bg-white p-3 hover:border-[#D8B26E] hover:shadow-md transition-all cursor-pointer flex gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => setEditingItem(it)}
                          title={`Edit "${it.title}"`}
                          className="w-24 h-24 rounded-lg overflow-hidden bg-[#FFF8F0] shrink-0 border border-light-outline-variant/60 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#D8B26E]"
                        >
                          {it.mainImageUrl ? (
                            <img
                              src={resolveVersionedImageUrl(it.mainImageUrl, it.updatedAtIso)}
                              alt={it.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-xs text-light-on-surface-variant">
                              No Photo
                            </div>
                          )}
                        </button>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                                <span className="text-[10px] font-mono text-light-on-surface-variant">
                                  {catName} › {subName}
                                </span>
                                {it.featuredPopular && (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-semibold">
                                    <Star className="w-2.5 h-2.5" /> Featured
                                  </span>
                                )}
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold capitalize ${
                                    it.status === 'published'
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : it.status === 'draft'
                                        ? 'bg-amber-50 text-amber-700'
                                        : 'bg-slate-100 text-slate-600'
                                  }`}
                                >
                                  {it.status}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setEditingItem(it)}
                                className="block max-w-full text-left font-title text-sm font-bold text-[#1D1B17] hover:text-[#411902] hover:underline truncate cursor-pointer"
                              >
                                {it.title}
                              </button>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="font-mono font-bold text-sm text-[#411902] tabular-nums">
                                {formatCataloguePriceDisplay(it)}
                              </p>
                              <p className="text-[10px] text-light-on-surface-variant">
                                {formatMasterPricingUnit(it.pricingType, it.unitLabel)}
                              </p>
                            </div>
                          </div>

                          <p className="text-xs text-light-on-surface-variant line-clamp-2 mt-1">
                            {it.shortDescription}
                          </p>

                          <div className="flex flex-wrap items-center justify-between gap-2 mt-2.5 pt-2 border-t border-light-outline-variant/50">
                            <span className="text-[11px] font-mono text-light-on-surface-variant">
                              GST {it.gstConfig?.gstRatePercent ?? 18}% •{' '}
                              {it.variants?.length || 0} variants • {it.addons?.length || 0} add-ons
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingItem(it)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#411902] text-white text-xs font-semibold cursor-pointer"
                              >
                                <Edit3 className="w-3 h-3" /> Edit
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await duplicateCatalogueItem(it);
                                  showToast(`Duplicated "${it.title}"`);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-light-outline-variant text-xs font-semibold text-[#411902] cursor-pointer"
                                title="Duplicate Item"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await saveCatalogueItem({
                                    ...it,
                                    status: it.status === 'archived' ? 'published' : 'archived',
                                  });
                                  showToast(
                                    it.status === 'archived' ? 'Restored to Published' : 'Archived item'
                                  );
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-light-outline-variant text-xs font-semibold text-light-on-surface-variant cursor-pointer"
                                title={it.status === 'archived' ? 'Unarchive' : 'Archive'}
                              >
                                <Archive className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                {hasMoreItems && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[#D7A16B] bg-[#FFF8F0] px-4 py-3">
                    <span className="text-xs text-[#411902]">
                      Loaded <strong>{items.length}</strong> catalogue items so far — more items are available.
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={loadingMoreItems}
                        onClick={async () => {
                          setLoadingMoreItems(true);
                          try {
                            const res = await loadMoreCatalogueItems({ publishedOnly: false });
                            showToast(
                              res.added > 0
                                ? `Loaded ${res.added} more catalogue items.`
                                : 'All catalogue items loaded.'
                            );
                          } finally {
                            setLoadingMoreItems(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#411902] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {loadingMoreItems ? 'Loading...' : 'Load Next 150'}
                      </button>
                      <button
                        type="button"
                        disabled={loadingMoreItems}
                        onClick={async () => {
                          setLoadingMoreItems(true);
                          try {
                            const res = await loadAllCatalogueItems({ publishedOnly: false });
                            showToast(
                              res.totalAdded > 0
                                ? `Loaded ${res.totalAdded} remaining catalogue items.`
                                : 'All catalogue items loaded.'
                            );
                          } finally {
                            setLoadingMoreItems(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#411902]/30 bg-white text-[#411902] text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Load All Remaining
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            /* LIVE PREVIEW TAB */
            <div className="flex flex-col flex-1">
              <div className="px-4 py-2.5 border-b border-light-outline-variant bg-[#FFF8F0] flex items-center justify-between">
                <span className="text-xs font-semibold text-[#411902]">
                  Live Storefront Page Preview
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPreviewWidth('desktop')}
                    className={`p-1.5 rounded ${
                      previewWidth === 'desktop' ? 'bg-[#411902] text-white' : 'bg-white'
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewWidth('tablet')}
                    className={`p-1.5 rounded ${
                      previewWidth === 'tablet' ? 'bg-[#411902] text-white' : 'bg-white'
                    }`}
                  >
                    <Tablet className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-auto p-3 bg-slate-100">
                <div
                  className={`mx-auto transition-all ${
                    previewWidth === 'tablet' ? 'max-w-md' : 'w-full'
                  }`}
                >
                  {adaptedPreviewPage && (
                    <CustomPageRenderer
                      page={adaptedPreviewPage}
                      masterPage={activePage}
                      masterCategories={pageCategories}
                      masterSubcategories={subcategories.filter((s) => s.pageId === activePage.id)}
                      masterItems={items.filter((i) => i.pageId === activePage.id)}
                      isAdminPreview
                    />
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT PANE: Contextual Inspector (Page Settings, Button & 50+ Icons, Theme & Banner, Typography) */}
        <div className="lg:col-span-4 bg-light-surface-container-lowest border border-light-outline-variant rounded-xl overflow-hidden flex flex-col lg:h-[calc(100vh-175px)] lg:min-h-[680px]">
          {activePage ? (
            <>
              {/* Inspector Tabs */}
              <div className="grid grid-cols-4 border-b border-light-outline-variant bg-[#FFF8F0]">
                {[
                  { id: 'general', label: 'Page', icon: LayoutTemplate },
                  { id: 'button', label: 'Icons', icon: Sparkles },
                  { id: 'theme', label: 'Theme', icon: Palette },
                  { id: 'typography', label: 'Fonts', icon: Type },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const active = inspectorTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setInspectorTab(tab.id as InspectorTab)}
                      className={`py-2.5 px-2 flex flex-col items-center gap-1 text-[11px] font-semibold border-b-2 transition cursor-pointer ${
                        active
                          ? 'border-[#411902] bg-white text-[#411902]'
                          : 'border-transparent text-light-on-surface-variant hover:text-[#411902]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="p-4 overflow-y-auto space-y-4 flex-1 min-h-0">
                {inspectorTab === 'general' && (
                  <div className="space-y-3">
                    {activePageDuplicates.length > 0 && (
                      <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] space-y-1">
                        <div className="flex items-center gap-1.5 font-bold">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          Duplicate found — please rename before saving
                        </div>
                        {activePageDuplicates.map((msg) => (
                          <p key={msg} className="pl-5">
                            • {msg}
                          </p>
                        ))}
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                        Page Name
                      </label>
                      <input
                        type="text"
                        value={activePage.title}
                        onChange={(e) => handleUpdatePageField({ title: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-light-outline-variant text-sm"
                      />
                      <span className="mt-0.5 block text-[10px] text-light-on-surface-variant">
                        URL slug: <span className="font-mono">/{activePage.slug}</span>
                      </span>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                        Subtitle / Tagline
                      </label>
                      <textarea
                        rows={2}
                        value={activePage.subtitle}
                        onChange={(e) => handleUpdatePageField({ subtitle: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-light-outline-variant text-sm"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                          Short Code (e.g. A, B)
                        </label>
                        <input
                          type="text"
                          value={activePage.pageCode}
                          onChange={(e) =>
                            handleUpdatePageField({
                              pageCode: e.target.value.toUpperCase().slice(0, 6),
                            })
                          }
                          className="w-full px-3 py-1.5 rounded-lg border border-light-outline-variant text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                          Menu Position
                        </label>
                        <input
                          type="number"
                          value={activePage.sortOrder}
                          onChange={(e) =>
                            handleUpdatePageField({ sortOrder: Number(e.target.value) || 0 })
                          }
                          className="w-full px-3 py-1.5 rounded-lg border border-light-outline-variant text-xs font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                          What This Page Does
                        </label>
                        <select
                          value={activePage.pageType}
                          onChange={(e) =>
                            handleUpdatePageField({
                              pageType: e.target.value as MasterPageType,
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-light-outline-variant text-xs bg-white"
                        >
                          <option value="event_service">Event Service</option>
                          <option value="hybrid_showcase">Hybrid Showcase</option>
                          <option value="retail_menu">Retail Menu</option>
                          <option value="venue_directory">Venue Directory</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                          Customer Button Action
                        </label>
                        <select
                          value={activePage.defaultInteractionMode}
                          onChange={(e) =>
                            handleUpdatePageField({
                              defaultInteractionMode: e.target.value as MasterInteractionMode,
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-light-outline-variant text-xs bg-white"
                        >
                          <option value="event_enquiry">Add to Event Plan</option>
                          <option value="direct_purchase">Direct Order Cart</option>
                          <option value="both">Dual (Cart + Event Plan)</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-2.5 pt-2 border-t border-light-outline-variant/60">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant block">
                        Where Should This Page Show?
                      </span>
                      <label className="flex items-start justify-between gap-3 text-xs cursor-pointer p-2 rounded-lg bg-[#FFF8F0]/60 border border-light-outline-variant/60">
                        <div>
                          <span className="font-semibold text-[#411902] block">
                            Show in Admin Sidebar
                          </span>
                          <span className="text-[10.5px] text-light-on-surface-variant block">
                            Adds a quick shortcut in your left admin menu.
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          className="mt-0.5 shrink-0"
                          checked={activePage.showInAdminSidebar}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            handleUpdatePageField({ showInAdminSidebar: checked });
                            showToast(
                              `Show in Admin Sidebar ${checked ? 'enabled' : 'disabled'} — click Save & Publish to apply live.`
                            );
                          }}
                        />
                      </label>
                      <label className="flex items-start justify-between gap-3 text-xs cursor-pointer p-2 rounded-lg bg-[#FFF8F0]/60 border border-light-outline-variant/60">
                        <div>
                          <span className="font-semibold text-[#411902] block">
                            Show in Website Catalogue
                          </span>
                          <span className="text-[10.5px] text-light-on-surface-variant block">
                            Shows this page as a tile inside the &ldquo;Catalogue&rdquo; button after Contact.
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          className="mt-0.5 shrink-0"
                          checked={activePage.showInCatalogueHub}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            handleUpdatePageField({ showInCatalogueHub: checked });
                            showToast(
                              `Show in Website Catalogue ${checked ? 'enabled' : 'disabled'} — click Save & Publish to apply live.`
                            );
                          }}
                        />
                      </label>
                      <label className="flex items-start justify-between gap-3 text-xs cursor-pointer p-2 rounded-lg bg-[#FFF8F0]/60 border border-light-outline-variant/60">
                        <div>
                          <span className="font-semibold text-[#411902] block">
                            Feature at Top of Catalogue
                          </span>
                          <span className="text-[10.5px] text-light-on-surface-variant block">
                            Highlights this page in the top Featured Spotlight inside Catalogue.
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          className="mt-0.5 shrink-0"
                          checked={activePage.showInStorefrontNav}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            handleUpdatePageField({ showInStorefrontNav: checked });
                            showToast(
                              `Feature at Top of Catalogue ${checked ? 'enabled' : 'disabled'} — click Save & Publish to apply live.`
                            );
                          }}
                        />
                      </label>
                    </div>

                    <div className="pt-3 border-t border-light-outline-variant/60 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void handleSaveActivePage(
                            activePage.status === 'archived' ? 'published' : 'archived'
                          )
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-light-outline-variant text-xs font-semibold text-light-on-surface-variant cursor-pointer"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        {activePage.status === 'archived' ? 'Unarchive Page' : 'Archive Page'}
                      </button>

                      {!confirmDeletePage ? (
                        <button
                          type="button"
                          onClick={() => setConfirmDeletePage(true)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 text-xs font-semibold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete Page
                        </button>
                      ) : (
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              const target = activePage;
                              const wasLive = target.status === 'published';
                              await moveToRecycleBin({
                                entityType: 'page',
                                entityId: target.id,
                                title: target.title,
                                subtitle: wasLive
                                  ? 'Previously live page · 48h locked storefront notice active'
                                  : `Draft/Archived page · Code ${target.pageCode}`,
                                categoryLabel: target.categoryLabel,
                                thumbnailUrl: target.bannerImageUrl,
                                icon: target.icon,
                                wasPublished: wasLive,
                                deletedByName: userProfile?.displayName || 'Admin',
                                payload: {
                                  page: target,
                                  categories: categories.filter((c) => c.pageId === target.id),
                                  subcategories: subcategories.filter((s) => s.pageId === target.id),
                                  items: items.filter((i) => i.pageId === target.id),
                                },
                              });
                              await deleteCataloguePage(target.id);
                              syncRetiredNoticesToSettings(readRecycleBin());
                              setConfirmDeletePage(false);
                              showToast(
                                wasLive
                                  ? `"${target.title}" moved to Recycle Bin (48h storefront removal timer started).`
                                  : `"${target.title}" moved to Recycle Bin.`
                              );
                            }}
                            className="px-2.5 py-1 rounded bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePage(false)}
                            className="px-2 py-1 rounded border text-xs cursor-pointer"
                          >
                            No
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {inspectorTab === 'button' && (
                  <div className="space-y-4">
                    {/* Live Button Preview */}
                    <div className="p-3 rounded-xl bg-[#FFF8F0] border border-[#D7A16B]/50 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#411902]">
                        Button Preview
                      </span>
                      <button
                        type="button"
                        style={getCustomPageButtonInlineStyle(
                          toCustomBuiltPageAdapter(activePage, categories, items)
                        )}
                        className="inline-flex items-center gap-2 px-4 py-1.5 text-xs font-semibold"
                      >
                        {activePage.showIconOnButton && (
                          <PageIconDisplay
                            icon={activePage.icon}
                            sizePx={activePage.iconSizePx}
                          />
                        )}
                        {activePage.buttonLabel}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                          Button Label
                        </label>
                        <input
                          type="text"
                          value={activePage.buttonLabel}
                          onChange={(e) => handleUpdatePageField({ buttonLabel: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-light-outline-variant text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                          Style
                        </label>
                        <select
                          value={activePage.buttonStyle}
                          onChange={(e) =>
                            handleUpdatePageField({
                              buttonStyle: e.target.value as CustomPageButtonStyle,
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-light-outline-variant text-xs bg-white"
                        >
                          <option value="outline">Outline</option>
                          <option value="solid">Solid Fill</option>
                          <option value="gradient">Rich Gradient</option>
                          <option value="soft">Soft Pill</option>
                        </select>
                      </div>
                    </div>

                    {/* Icon Size Definition */}
                    <div className="p-3 rounded-xl bg-[#FFF8F0] border border-light-outline-variant space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#411902]">Icon Size Definition</span>
                        <span className="font-mono font-bold text-[#411902]">
                          {activePage.iconSizePx} px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={12}
                        max={36}
                        value={activePage.iconSizePx}
                        onChange={(e) =>
                          handleUpdatePageField({
                            iconSizePx: clampIconSizePx(Number(e.target.value), 18),
                          })
                        }
                        className="w-full accent-[#411902]"
                      />
                      <div className="flex flex-wrap gap-1">
                        {ICON_SIZE_PRESETS.map((p) => (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() => handleUpdatePageField({ iconSizePx: p.px })}
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${
                              activePage.iconSizePx === p.px
                                ? 'bg-[#411902] text-white'
                                : 'bg-white border border-light-outline-variant text-[#411902]'
                            }`}
                          >
                            {p.label} • {p.px}px
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Icon Library Header + Add Custom Icon */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#411902]">
                          Icon Library ({allIcons.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowAddIconPanel(!showAddIconPanel)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#A5374F] hover:underline cursor-pointer"
                        >
                          <Plus className="w-3 h-3" /> Add Custom Icon
                        </button>
                      </div>

                      {showAddIconPanel && (
                        <div className="p-3 rounded-xl border border-[#D7A16B] bg-[#FFF8F0] space-y-2">
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={() => setNewIconMode('upload')}
                              className={`flex-1 py-1 rounded text-xs font-semibold cursor-pointer ${
                                newIconMode === 'upload'
                                  ? 'bg-[#411902] text-white'
                                  : 'bg-white text-[#411902]'
                              }`}
                            >
                              Upload PNG/SVG
                            </button>
                            <button
                              type="button"
                              onClick={() => setNewIconMode('symbol')}
                              className={`flex-1 py-1 rounded text-xs font-semibold cursor-pointer ${
                                newIconMode === 'symbol'
                                  ? 'bg-[#411902] text-white'
                                  : 'bg-white text-[#411902]'
                              }`}
                            >
                              Symbol Code
                            </button>
                          </div>
                          <input
                            type="text"
                            value={newIconLabel}
                            onChange={(e) => setNewIconLabel(e.target.value)}
                            placeholder="Icon Name"
                            className="w-full px-2.5 py-1.5 rounded border border-light-outline-variant bg-white text-xs"
                          />
                          {newIconMode === 'upload' ? (
                            <div className="space-y-1.5">
                              <label className="inline-flex items-center justify-center gap-1.5 w-full py-2 rounded border border-dashed border-[#411902] bg-white text-xs font-semibold text-[#411902] cursor-pointer">
                                <Upload className="w-3.5 h-3.5" />
                                {uploadingCustomIcon ? 'Processing...' : 'Choose Icon File'}
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={handleCustomIconFileSelect}
                                  className="hidden"
                                />
                              </label>
                              <ImageUrlInputBar
                                compact
                                placeholder="Or paste icon URL (Cloudinary / R2 / ImageKit)..."
                                initialValue={
                                  newIconUploadedUrl && !newIconUploadedUrl.startsWith('data:')
                                    ? newIconUploadedUrl
                                    : ''
                                }
                                onApply={(url, provider) => {
                                  setNewIconUploadedUrl(url);
                                  showToast(`Icon URL ready (${provider})`);
                                }}
                                onError={(msg) => showToast(msg)}
                              />
                            </div>
                          ) : (
                            <input
                              type="text"
                              value={newIconSymbolCode}
                              onChange={(e) => setNewIconSymbolCode(e.target.value)}
                              placeholder="Material Symbol code (e.g. diamond)"
                              className="w-full px-2.5 py-1.5 rounded border border-light-outline-variant bg-white text-xs font-mono"
                            />
                          )}
                          <button
                            type="button"
                            onClick={handleAddCustomIconToLibrary}
                            className="w-full py-1.5 rounded bg-[#411902] text-white text-xs font-semibold cursor-pointer"
                          >
                            Save to Library
                          </button>
                        </div>
                      )}

                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-light-on-surface-variant absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={iconSearch}
                          onChange={(e) => setIconSearch(e.target.value)}
                          placeholder="Search 50+ icons..."
                          className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-light-outline-variant text-xs"
                        />
                      </div>

                      <div className="flex flex-wrap gap-1">
                        {ICON_GROUP_OPTIONS.map((grp) => (
                          <button
                            key={grp.id}
                            type="button"
                            onClick={() => setIconGroupFilter(grp.id)}
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                              iconGroupFilter === grp.id
                                ? 'bg-[#411902] text-white'
                                : 'bg-[#FFF8F0] text-[#411902]'
                            }`}
                          >
                            {grp.label}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 max-h-64 overflow-y-auto p-1 border border-light-outline-variant rounded-xl bg-white">
                        {filteredIcons.map((ic) => {
                          const selected = activePage.icon === ic.id;
                          return (
                            <button
                              key={`${ic.group}-${ic.id}`}
                              type="button"
                              onClick={() =>
                                handleUpdatePageField({
                                  icon: ic.id,
                                  ...(ic.defaultSizePx ? { iconSizePx: ic.defaultSizePx } : {}),
                                })
                              }
                              className={`p-2 rounded-lg border text-center flex flex-col items-center gap-1 transition cursor-pointer ${
                                selected
                                  ? 'bg-[#411902] text-white border-[#411902]'
                                  : 'bg-white text-[#411902] border-light-outline-variant hover:bg-[#FFF8F0]'
                              }`}
                            >
                              <PageIconDisplay icon={ic.id} sizePx={18} />
                              <span className="text-[10px] leading-tight line-clamp-1">
                                {ic.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {inspectorTab === 'theme' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                          Primary Brand Ink
                        </label>
                        <input
                          type="color"
                          value={activePage.primaryColor}
                          onChange={(e) => handleUpdatePageField({ primaryColor: e.target.value })}
                          className="w-full h-9 rounded border border-light-outline-variant cursor-pointer"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                          Page Canvas Color
                        </label>
                        <input
                          type="color"
                          value={activePage.bgColor}
                          onChange={(e) => handleUpdatePageField({ bgColor: e.target.value })}
                          className="w-full h-9 rounded border border-light-outline-variant cursor-pointer"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                        Surface Mode
                      </label>
                      <select
                        value={activePage.bgMode}
                        onChange={(e) =>
                          handleUpdatePageField({ bgMode: e.target.value as CustomPageBgMode })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-light-outline-variant text-xs bg-white"
                      >
                        <option value="pattern-tile">Architectural Tile Texture</option>
                        <option value="solid">Clean Solid Fill</option>
                        <option value="gradient">Warm Gradient</option>
                      </select>
                    </div>

                    {activePage.bgMode === 'pattern-tile' && (
                      <div>
                        <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                          Tile Pattern Style
                        </label>
                        <select
                          value={activePage.tilePattern}
                          onChange={(e) =>
                            handleUpdatePageField({
                              tilePattern: e.target.value as CustomPageTilePattern,
                            })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-light-outline-variant text-xs bg-white"
                        >
                          {CUSTOM_PAGE_TILE_OPTIONS.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="pt-2 border-t border-light-outline-variant/60 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-bold text-[#411902]">Hero Banner Studio</label>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setShowBannerStudioModal(true)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#D8B26E] bg-[#FFF8F0] hover:bg-[#FDF3DC] text-[10.5px] font-semibold text-[#411902] cursor-pointer"
                          >
                            <Sparkles className="w-3 h-3 text-[#A5374F]" />
                            Full Banner Studio
                          </button>
                          <input
                            type="checkbox"
                            checked={activePage.showBanner}
                            onChange={(e) => handleUpdatePageField({ showBanner: e.target.checked })}
                            title="Show or hide hero banner"
                          />
                        </div>
                      </div>

                      {/* Mini Live Preview (edge-to-edge uniform banner frame) */}
                      {activePage.showBanner && (
                        <div className="relative rounded-xl overflow-hidden aspect-[16/6] w-full border border-[#D8B26E]/40 border-b-[#D8B26E]/50 shadow-sm group">
                          {activePage.bannerImageUrl && (
                            <img
                              src={resolveVersionedImageUrl(activePage.bannerImageUrl, activePage.updatedAtIso)}
                              alt={activePage.title}
                              className="absolute inset-0 w-full h-full object-cover animate-[kenBurns_18s_ease-in-out_infinite_alternate] motion-reduce:animate-none will-change-transform"
                            />
                          )}
                          {!activePage.bannerImageUrl && (
                            <div
                              className="absolute inset-0"
                              style={{
                                background: `linear-gradient(135deg, ${activePage.primaryColor} 0%, #160A07 100%)`,
                              }}
                            />
                          )}
                          {(() => {
                            const rawPct = Number.isFinite(Number(activePage.bannerOverlayOpacity))
                              ? Number(activePage.bannerOverlayOpacity)
                              : 42;
                            const factor = Math.max(0.1, Math.min(0.9, rawPct / 100));
                            return (
                              <>
                                <div
                                  className="absolute inset-0 pointer-events-none"
                                  style={{
                                    background: `linear-gradient(90deg, rgba(22,10,7,${Math.min(0.9, factor * 1.15).toFixed(2)}) 0%, rgba(22,10,7,${(factor * 0.52).toFixed(2)}) 48%, rgba(22,10,7,${(factor * 0.08).toFixed(2)}) 100%)`,
                                  }}
                                />
                                <div
                                  className="absolute inset-0 pointer-events-none"
                                  style={{
                                    background: `linear-gradient(0deg, rgba(22,10,7,${(factor * 0.62).toFixed(2)}) 0%, rgba(22,10,7,0) 58%, rgba(22,10,7,${(factor * 0.14).toFixed(2)}) 100%)`,
                                  }}
                                />
                              </>
                            );
                          })()}
                          <div className="absolute -left-8 -bottom-6 w-40 h-24 rounded-full bg-[#D8B26E]/15 blur-xl pointer-events-none" />
                          <div className="relative z-10 h-full p-2.5 flex flex-col justify-end text-white">
                            <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#F3D79B] drop-shadow-xs truncate">
                              {activePage.categoryLabel}
                            </span>
                            <span
                              className="text-xs font-bold truncate drop-shadow-[0_2px_10px_rgba(0,0,0,0.6)]"
                              style={{ fontFamily: `"${activePage.displayFont}", serif` }}
                            >
                              {activePage.title}
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Drag & Drop Banner Upload (ImageKit Cloud) */}
                      <label
                        onDragEnter={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setIsDraggingBanner(true);
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (!isDraggingBanner) setIsDraggingBanner(true);
                        }}
                        onDragLeave={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
                          setIsDraggingBanner(false);
                        }}
                        onDrop={async (e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setIsDraggingBanner(false);
                          const file = e.dataTransfer?.files?.[0];
                          if (!file || !activePage) return;
                          setUploadingBanner(true);
                          try {
                            const url = stripImageCacheBustParam(
                              await uploadCatalogueMediaFile(file, 'pages', {
                                forceFreshUpload: true,
                                sectionTitle: 'Custom Studio Pages',
                                itemTitle: activePage.title || activePage.categoryLabel || 'Custom Page Banner',
                              })
                            );
                            bumpImageCacheVersion(url, Date.now());
                            handleUpdatePageField({ bannerImageUrl: url, showBanner: true });
                            showToast('Banner uploaded to ImageKit Cloud — click Save & Publish.');
                          } catch (err) {
                            showToast(
                              err instanceof Error ? err.message : 'Banner cloud upload failed.'
                            );
                          } finally {
                            setUploadingBanner(false);
                          }
                        }}
                        className={`flex flex-col items-center justify-center gap-1 w-full py-3 px-2 rounded-xl border-2 border-dashed text-center cursor-pointer transition-colors ${
                          isDraggingBanner
                            ? 'border-[#A5374F] bg-[#FDF3DC]/60'
                            : 'border-[#411902]/40 bg-[#FFF8F0]/50 hover:bg-[#FFF8F0]'
                        }`}
                      >
                        <UploadCloud className="w-4 h-4 text-[#A5374F]" />
                        <span className="text-xs font-semibold text-[#411902]">
                          {uploadingBanner
                            ? 'Uploading to ImageKit Cloud...'
                            : isDraggingBanner
                              ? 'Drop Banner Photo Here!'
                              : 'Drag & Drop or Upload Hero Banner'}
                        </span>
                        <span className="text-[10px] text-light-on-surface-variant">
                          Direct to ImageKit Cloud (HTTPS URL saved)
                        </span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                          onChange={handleBannerUpload}
                          className="hidden"
                        />
                      </label>

                      {/* Banner Height Selector */}
                      <div>
                        <span className="block text-[11px] font-semibold text-light-on-surface-variant mb-1">
                          Banner Height
                        </span>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(['compact', 'standard', 'tall'] as const).map((h) => {
                            const active = (activePage.bannerHeight || 'standard') === h;
                            return (
                              <button
                                key={h}
                                type="button"
                                onClick={() => handleUpdatePageField({ bannerHeight: h })}
                                className={`py-1.5 rounded-lg border text-[11px] font-semibold capitalize cursor-pointer ${
                                  active
                                    ? 'bg-[#411902] text-white border-[#411902]'
                                    : 'bg-white text-[#411902] border-light-outline-variant hover:bg-[#FFF8F0]'
                                }`}
                              >
                                {h === 'tall' ? 'Grand' : h}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Overlay Darkness Slider */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-light-on-surface-variant">
                          <span>Overlay Darkness (lower = brighter)</span>
                          <span className="font-mono tabular-nums">
                            {Number.isFinite(Number(activePage.bannerOverlayOpacity))
                              ? activePage.bannerOverlayOpacity
                              : 42}
                            %
                          </span>
                        </div>
                        <input
                          type="range"
                          min={10}
                          max={90}
                          value={
                            Number.isFinite(Number(activePage.bannerOverlayOpacity))
                              ? activePage.bannerOverlayOpacity
                              : 42
                          }
                          onChange={(e) =>
                            handleUpdatePageField({ bannerOverlayOpacity: Number(e.target.value) })
                          }
                          className="w-full accent-[#411902] cursor-pointer"
                        />
                      </div>

                      <ImageUrlInputBar
                        compact
                        placeholder="Or paste banner URL (Cloudinary / R2 / ImageKit)..."
                        initialValue={
                          activePage.bannerImageUrl &&
                          !activePage.bannerImageUrl.startsWith('data:')
                            ? activePage.bannerImageUrl
                            : ''
                        }
                        onApply={(url, provider) => {
                          const cleanUrl = stripImageCacheBustParam(url);
                          bumpImageCacheVersion(cleanUrl);
                          handleUpdatePageField({
                            bannerImageUrl: cleanUrl,
                            showBanner: true,
                          });
                          showToast(`Banner URL applied (${provider}) — click Save & Publish`);
                        }}
                        onError={(msg) => showToast(msg)}
                      />

                      {activePage.bannerImageUrl && (
                        <div className="rounded-xl border border-[#D8B26E]/60 bg-[#FFF8F0] overflow-hidden">
                          <div className="relative aspect-[16/6] w-full bg-stone-100">
                            <img
                              src={resolveVersionedImageUrl(activePage.bannerImageUrl, activePage.updatedAtIso)}
                              alt="Active main banner"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover block"
                            />
                            <span
                              className={`absolute top-2 left-2 px-2 py-0.5 rounded-full text-[9.5px] font-bold shadow ${
                                activePage.bannerImageUrl.startsWith('https://')
                                  ? 'bg-emerald-600/90 text-white'
                                  : 'bg-[#411902]/85 text-[#FAF3E8]'
                              }`}
                            >
                              {activePage.bannerImageUrl.includes('ik.imagekit.io')
                                ? 'Main Banner · ImageKit Cloud'
                                : activePage.bannerImageUrl.startsWith('https://')
                                  ? 'Main Banner · Cloud HTTPS'
                                  : 'Main Banner · Local Asset'}
                            </span>
                          </div>
                          <div className="p-2.5 space-y-2">
                            <p
                              className="font-mono text-[10.5px] text-[#411902] truncate"
                              title={activePage.bannerImageUrl}
                            >
                              {activePage.bannerImageUrl}
                            </p>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  const url = activePage.bannerImageUrl || '';
                                  if (!url) return;
                                  try {
                                    await navigator.clipboard.writeText(url);
                                  } catch {
                                    const ta = document.createElement('textarea');
                                    ta.value = url;
                                    ta.style.position = 'fixed';
                                    ta.style.opacity = '0';
                                    document.body.appendChild(ta);
                                    ta.select();
                                    document.execCommand('copy');
                                    document.body.removeChild(ta);
                                  }
                                  setCopiedMainBannerUrl(true);
                                  showToast('Main banner URL copied ✓');
                                  window.setTimeout(() => setCopiedMainBannerUrl(false), 1800);
                                }}
                                className="flex-1 py-1.5 rounded-lg border border-light-outline-variant bg-white hover:bg-[#FDF3DC] text-[#411902] text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                              >
                                {copiedMainBannerUrl ? (
                                  <Check className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                {copiedMainBannerUrl ? 'Copied' : 'Copy URL'}
                              </button>
                              {!confirmRemoveMainBanner ? (
                                <button
                                  type="button"
                                  onClick={() => setConfirmRemoveMainBanner(true)}
                                  className="flex-1 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  Remove Main
                                </button>
                              ) : (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setConfirmRemoveMainBanner(false)}
                                    className="px-2 py-1.5 rounded-lg border border-light-outline-variant bg-white text-[10.5px] font-semibold text-[#411902] cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await moveToRecycleBin({
                                        entityType: 'image',
                                        entityId: `banner_${activePage.id}_${Date.now().toString(36)}`,
                                        title: `${activePage.title} — Main Hero Banner`,
                                        subtitle: 'Removed page hero banner image',
                                        categoryLabel: activePage.categoryLabel,
                                        thumbnailUrl: activePage.bannerImageUrl,
                                        parentPageId: activePage.id,
                                        parentPageTitle: activePage.title,
                                        imageParentKind: 'page_banner',
                                        deletedByName: userProfile?.displayName || 'Admin',
                                        payload: {
                                          imageUrl: activePage.bannerImageUrl,
                                          pageId: activePage.id,
                                          isAdditionalBanner: false,
                                        },
                                      });
                                      handleUpdatePageField({ bannerImageUrl: '', showBanner: true });
                                      setConfirmRemoveMainBanner(false);
                                      showToast('Main banner moved to Recycle Bin.');
                                    }}
                                    className="px-2 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-[10.5px] font-semibold cursor-pointer"
                                  >
                                    Confirm
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Dedicated Additional Banners (+ Add More Banner) Section */}
                      <div className="pt-3 border-t border-light-outline-variant/60 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <span className="text-xs font-bold text-[#411902] block">
                              Additional Banners ({(activePage.additionalBannerUrls || []).length})
                            </span>
                            <span className="text-[10px] text-light-on-surface-variant block">
                              Extra banners for this page only — delete individually anytime.
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowAddMoreBannerPanel((prev) => !prev)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer shrink-0 transition-colors ${
                              showAddMoreBannerPanel
                                ? 'bg-[#411902] text-white'
                                : 'bg-[#FFF8F0] border border-[#D8B26E] text-[#411902] hover:bg-[#FDF3DC]'
                            }`}
                          >
                            {showAddMoreBannerPanel ? (
                              <>
                                <X className="w-3 h-3" /> Close
                              </>
                            ) : (
                              <>
                                <Plus className="w-3 h-3" /> Add More Banner
                              </>
                            )}
                          </button>
                        </div>

                        {/* Add More Banner Composer (Upload / Cloud URL / 7 Starter Presets) */}
                        {showAddMoreBannerPanel && (
                          <div className="p-3 rounded-xl border border-[#D8B26E] bg-[#FFF8F0]/70 space-y-3">
                            <label
                              onDragEnter={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setIsDraggingExtraBanner(true);
                              }}
                              onDragOver={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                if (!isDraggingExtraBanner) setIsDraggingExtraBanner(true);
                              }}
                              onDragLeave={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
                                setIsDraggingExtraBanner(false);
                              }}
                              onDrop={async (e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setIsDraggingExtraBanner(false);
                                const file = e.dataTransfer?.files?.[0];
                                if (!file || !activePage) return;
                                setUploadingExtraBanner(true);
                                try {
                                  const url = stripImageCacheBustParam(
                                    await uploadCatalogueMediaFile(file, 'pages', {
                                      forceFreshUpload: true,
                                      sectionTitle: 'Custom Studio Pages',
                                      itemTitle: `${activePage.title || 'Custom Page'} Slide ${(activePage.additionalBannerUrls || []).length + 2}`,
                                    })
                                  );
                                  bumpImageCacheVersion(url, Date.now());
                                  const nextExtra = Array.from(
                                    new Set([...(activePage.additionalBannerUrls || []), url])
                                  ).slice(0, 12);
                                  handleUpdatePageField({ additionalBannerUrls: nextExtra });
                                  showToast('Extra banner uploaded to ImageKit Cloud — click Save & Publish.');
                                } catch (err) {
                                  showToast(
                                    err instanceof Error
                                      ? err.message
                                      : 'Extra banner upload failed.'
                                  );
                                } finally {
                                  setUploadingExtraBanner(false);
                                }
                              }}
                              className={`flex flex-col items-center justify-center gap-1 w-full py-2.5 px-2 rounded-lg border-2 border-dashed text-center cursor-pointer transition-colors ${
                                isDraggingExtraBanner
                                  ? 'border-[#A5374F] bg-[#FDF3DC]'
                                  : 'border-[#411902]/35 bg-white hover:bg-[#FFF8F0]'
                              }`}
                            >
                              <UploadCloud className="w-4 h-4 text-[#A5374F]" />
                              <span className="text-[11px] font-semibold text-[#411902]">
                                {uploadingExtraBanner
                                  ? 'Uploading Extra Banner...'
                                  : 'Drag & Drop or Upload Extra Banner'}
                              </span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = '';
                                  if (!file || !activePage) return;
                                  setUploadingExtraBanner(true);
                                  try {
                                    const url = stripImageCacheBustParam(
                                      await uploadCatalogueMediaFile(file, 'pages', {
                                        forceFreshUpload: true,
                                        sectionTitle: 'Custom Studio Pages',
                                        itemTitle: `${activePage.title || 'Custom Page'} Slide ${(activePage.additionalBannerUrls || []).length + 2}`,
                                      })
                                    );
                                    bumpImageCacheVersion(url, Date.now());
                                    const nextExtra = Array.from(
                                      new Set([...(activePage.additionalBannerUrls || []), url])
                                    ).slice(0, 12);
                                    handleUpdatePageField({ additionalBannerUrls: nextExtra });
                                    showToast('Extra banner uploaded — click Save & Publish.');
                                  } catch (err) {
                                    showToast(
                                      err instanceof Error
                                        ? err.message
                                        : 'Extra banner upload failed.'
                                    );
                                  } finally {
                                    setUploadingExtraBanner(false);
                                  }
                                }}
                                className="hidden"
                              />
                            </label>

                            <ImageUrlInputBar
                              compact
                              placeholder="Or paste extra banner URL..."
                              initialValue=""
                              onApply={(url, provider) => {
                                const cleanUrl = stripImageCacheBustParam(url);
                                bumpImageCacheVersion(cleanUrl);
                                const nextExtra = Array.from(
                                  new Set([...(activePage.additionalBannerUrls || []), cleanUrl])
                                ).slice(0, 12);
                                handleUpdatePageField({ additionalBannerUrls: nextExtra });
                                showToast(`Added extra banner (${provider}) — click Save & Publish.`);
                              }}
                              onError={(msg) => showToast(msg)}
                            />
                            <p className="text-[10.5px] text-light-on-surface-variant">
                              Every extra banner you add automatically rotates on this page&apos;s Hero Banner slideshow and can be deleted individually.
                            </p>
                          </div>
                        )}

                        {/* Active Page's Own Additional Banners (Uniform Size, Individual Delete) */}
                        {(activePage.additionalBannerUrls || []).length === 0 ? (
                          <div className="rounded-xl border border-dashed border-light-outline-variant bg-white/70 p-3 text-center">
                            <p className="text-[11px] text-light-on-surface-variant">
                              No extra banners added for this page yet. Click <strong>Add More Banner</strong> to upload or pick one.
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {(activePage.additionalBannerUrls || []).map((extraUrl, idx) => (
                              <div
                                key={`${extraUrl}-${idx}`}
                                className="rounded-xl border border-light-outline-variant bg-white overflow-hidden"
                              >
                                <div className="relative aspect-[16/6] w-full bg-stone-100">
                                  <img
                                    src={resolveVersionedImageUrl(extraUrl, activePage.updatedAtIso)}
                                    alt={`Additional banner ${idx + 1}`}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover block"
                                  />
                                  <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-[#411902]/80 text-[#FAF3E8] text-[9.5px] font-bold">
                                    Banner #{idx + 2}
                                  </span>
                                </div>
                                <div className="px-2.5 py-2 flex items-center justify-between gap-2 bg-[#FFF8F0]/50 border-t border-light-outline-variant/50">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const currentMain = (activePage.bannerImageUrl || '').trim();
                                      const remaining = (activePage.additionalBannerUrls || []).filter(
                                        (_, i) => i !== idx
                                      );
                                      const nextExtra =
                                        currentMain && currentMain !== extraUrl
                                          ? Array.from(new Set([currentMain, ...remaining])).slice(0, 12)
                                          : remaining;
                                      handleUpdatePageField({
                                        bannerImageUrl: extraUrl,
                                        additionalBannerUrls: nextExtra,
                                        showBanner: true,
                                      });
                                      setConfirmRemoveExtraBannerIdx(null);
                                      showToast('Promoted to Main Hero Banner — click Save & Publish.');
                                    }}
                                    className="px-2.5 py-1 rounded-md border border-[#D8B26E] bg-white hover:bg-[#FDF3DC] text-[#411902] text-[10.5px] font-semibold cursor-pointer"
                                  >
                                    Set as Main
                                  </button>
                                  {confirmRemoveExtraBannerIdx === idx ? (
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => setConfirmRemoveExtraBannerIdx(null)}
                                        className="px-2 py-1 rounded-md border border-light-outline-variant bg-white text-[10px] font-semibold text-[#411902] cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          await moveToRecycleBin({
                                            entityType: 'image',
                                            entityId: `extra_banner_${activePage.id}_${Date.now().toString(36)}`,
                                            title: `${activePage.title} — Banner #${idx + 2}`,
                                            subtitle: 'Removed additional page banner image',
                                            categoryLabel: activePage.categoryLabel,
                                            thumbnailUrl: extraUrl,
                                            parentPageId: activePage.id,
                                            parentPageTitle: activePage.title,
                                            imageParentKind: 'page_banner',
                                            deletedByName: userProfile?.displayName || 'Admin',
                                            payload: {
                                              imageUrl: extraUrl,
                                              pageId: activePage.id,
                                              isAdditionalBanner: true,
                                            },
                                          });
                                          const nextExtra = (
                                            activePage.additionalBannerUrls || []
                                          ).filter((_, i) => i !== idx);
                                          handleUpdatePageField({ additionalBannerUrls: nextExtra });
                                          setConfirmRemoveExtraBannerIdx(null);
                                          showToast(`Banner #${idx + 2} moved to Recycle Bin.`);
                                        }}
                                        className="px-2 py-1 rounded-md bg-rose-700 hover:bg-rose-800 text-white text-[10px] font-semibold cursor-pointer"
                                      >
                                        Confirm
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmRemoveExtraBannerIdx(idx)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-[10.5px] font-semibold cursor-pointer"
                                      title="Delete only this banner"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      Delete
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {inspectorTab === 'typography' && (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                        Display Headline Font
                      </label>
                      <select
                        value={activePage.displayFont}
                        onChange={(e) =>
                          handleUpdatePageField({
                            displayFont: e.target.value as DisplayFontOption,
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-light-outline-variant text-sm bg-white"
                      >
                        {DISPLAY_FONTS.map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                        Body Copy Font
                      </label>
                      <select
                        value={activePage.bodyFont}
                        onChange={(e) =>
                          handleUpdatePageField({ bodyFont: e.target.value as BodyFontOption })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-light-outline-variant text-sm bg-white"
                      >
                        {BODY_FONTS.map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                        Type Size Scale
                      </label>
                      <select
                        value={activePage.fontSizeScale}
                        onChange={(e) =>
                          handleUpdatePageField({
                            fontSizeScale: e.target.value as 'compact' | 'standard' | 'large',
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-light-outline-variant text-sm bg-white"
                      >
                        <option value="compact">Compact</option>
                        <option value="standard">Standard Editorial</option>
                        <option value="large">Large Showcase</option>
                      </select>
                    </div>

                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-2 text-xs text-emerald-900">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                      <span>
                        Changes saved here automatically style both the Admin showcase preview and
                        live Customer Storefront pages.
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="p-8 text-center text-xs text-light-on-surface-variant">
              Select a Master Page to edit button styling, icons, theme, and typography.
            </div>
          )}
        </div>
        </>
        )}
      </div>

      {/* Item Editor Drawer */}
      {editingItem && (
        <CatalogueItemEditor
          item={editingItem}
          categories={categories}
          subcategories={subcategories}
          onSave={async (updated, privateMeta) => {
            await saveCatalogueItem(updated, privateMeta);
            setEditingItem(null);
            showToast(`Saved "${updated.title}" to Master Catalogue.`);
          }}
          onDuplicate={async (src) => {
            const copy = await duplicateCatalogueItem(src);
            setEditingItem(copy);
            showToast(`Duplicated "${src.title}".`);
          }}
          onDelete={async (id) => {
            const target = items.find((i) => i.id === id) || editingItem;
            if (target) {
              const parentPg = pages.find((p) => p.id === target.pageId);
              await moveToRecycleBin({
                entityType: 'item',
                entityId: target.id,
                title: target.title,
                subtitle: `SKU ${target.skuCode} · ₹${target.basePrice.toLocaleString('en-IN')}`,
                categoryLabel: parentPg?.categoryLabel,
                thumbnailUrl: target.mainImageUrl,
                parentPageId: target.pageId,
                parentPageTitle: parentPg?.title,
                parentCategoryId: target.categoryId,
                parentSubcategoryId: target.subcategoryId,
                deletedByName: userProfile?.displayName || 'Admin',
                payload: { item: target },
              });
            }
            await deleteCatalogueItem(id);
            setEditingItem(null);
            showToast('Item moved to Recycle Bin.');
          }}
          onImageDeleted={({ imageUrl, wasCover, item }) => {
            const parentPg = pages.find((p) => p.id === item.pageId);
            void moveToRecycleBin({
              entityType: 'image',
              entityId: `img_${item.id}_${Date.now().toString(36)}`,
              title: `${item.title} — ${wasCover ? 'Cover Photo' : 'Gallery Photo'}`,
              subtitle: wasCover ? 'Main display image' : 'Item gallery photo',
              categoryLabel: parentPg?.categoryLabel,
              thumbnailUrl: imageUrl,
              parentPageId: item.pageId,
              parentPageTitle: parentPg?.title || item.title,
              imageParentKind: wasCover ? 'item_main' : 'item_gallery',
              deletedByName: userProfile?.displayName || 'Admin',
              payload: { imageUrl, itemId: item.id },
            });
            showToast('Image moved to Recycle Bin.');
          }}
          onClose={() => setEditingItem(null)}
        />
      )}

      <CreatePageModal
        open={showCreatePageModal}
        existingPages={pages}
        onClose={() => setShowCreatePageModal(false)}
        onSubmit={handleCreatePageFromModal}
      />

      <CatalogueHeroStudioModal
        open={showHeroStudioModal}
        initialConfig={settings.catalogueHubHero}
        onClose={() => setShowHeroStudioModal(false)}
        onSave={(nextConfig) => {
          updateSettings({
            ...settings,
            catalogueHubHero: nextConfig,
          });
          showToast('Catalogue Hero Banner & Color Theme updated live!');
        }}
      />

      {activePage && (
        <PageBannerStudioModal
          open={showBannerStudioModal}
          page={{
            title: activePage.title,
            subtitle: activePage.subtitle,
            categoryLabel: activePage.categoryLabel,
            customHeaderNote: activePage.customHeaderNote || '',
            icon: activePage.icon,
            iconSizePx: activePage.iconSizePx,
            showBrandLogo: activePage.showBrandLogo,
            showBanner: activePage.showBanner,
            bannerImageUrl: activePage.bannerImageUrl,
            additionalBannerUrls: activePage.additionalBannerUrls || [],
            bannerHeight: activePage.bannerHeight || 'standard',
            bannerOverlayOpacity: Number.isFinite(Number(activePage.bannerOverlayOpacity))
              ? Number(activePage.bannerOverlayOpacity)
              : 55,
            primaryColor: activePage.primaryColor,
            bgColor: activePage.bgColor,
            displayFont: activePage.displayFont,
            bodyFont: activePage.bodyFont,
          }}
          onClose={() => setShowBannerStudioModal(false)}
          onSave={async (patch) => {
            const nowIso = new Date().toISOString();
            const nowMs = Date.parse(nowIso) || Date.now();
            const cleanBannerUrl =
              patch.bannerImageUrl !== undefined
                ? stripImageCacheBustParam(patch.bannerImageUrl)
                : stripImageCacheBustParam(activePage.bannerImageUrl || '');
            const cleanExtras = (
              patch.additionalBannerUrls ?? activePage.additionalBannerUrls ?? []
            )
              .map((u) => stripImageCacheBustParam(u))
              .filter(Boolean);
            if (cleanBannerUrl) bumpImageCacheVersion(cleanBannerUrl, nowMs);
            cleanExtras.forEach((u) => bumpImageCacheVersion(u, nowMs));
            const toSave = {
              ...activePage,
              ...patch,
              bannerImageUrl: cleanBannerUrl,
              additionalBannerUrls: cleanExtras,
              updatedAtIso: nowIso,
            };
            const nextPages = pages.map((p) => (p.id === toSave.id ? toSave : p));
            setPages(nextPages);
            syncSidebarBridge(nextPages);
            isPageDirtyRef.current = false;
            setIsPageDirty(false);
            const res = await saveCataloguePage(toSave);
            if (res.syncedToCloud) {
              syncSidebarBridge(nextPages);
              void refreshMasterCatalogue({ publishedOnly: false, force: true }).then((fresh) => {
                setPages(fresh.pages);
              });
              setSavedRecently(true);
              setShowBannerStudioModal(false);
              showToast(`Saved to Cloud ✓ — "${toSave.title}" banner published live.`);
            } else if (res.requiresGoogleSignIn) {
              showToast(
                'Saved locally for preview. Open your live website in a browser tab and sign in with Google (alibrary.in@gmail.com) to publish changes to Cloud Firestore for all customers.'
              );
            } else {
              showToast(
                `⚠ Cloud save failed for "${toSave.title}"${res.error ? `: ${res.error}` : ' — check Firestore rules.'}`
              );
            }
            return res;
          }}
          onNotify={(msg) => showToast(msg)}
        />
      )}
    </div>
  );
};
