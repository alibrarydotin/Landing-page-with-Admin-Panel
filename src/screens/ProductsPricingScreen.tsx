import React, { useMemo, useRef, useState } from 'react';
import { MenuThumbnail } from '../components/MenuThumbnail';
import { CentralMediaUploadDrawer } from '../components/media/CentralMediaUploadDrawer';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import { IMG_CAKE, IMG_COFFEE, IMG_PASTA, IMG_TRUFFLE, IMG_WAFFLE } from '../data/seedData';
import { DietaryTag, MenuCategory, MenuItem } from '../types/oms';
import { validateAndProcessProductImage } from '../utils/imageUpload';
import { validateExternalMediaUrl } from '../utils/mediaUrlValidator';
import {
  ensureMenuImageOnCloud,
  isPublicCloudHttpsUrl,
  uploadMenuImageFileToCloud,
} from '../utils/menuCloudImageHelper';
import { downloadMenuCatalogA4ReportPdf } from '../utils/pdfReportEngine';
import { parseYouTubeVideo } from '../utils/youtube';

const DEFAULT_IMAGE_BY_CATEGORY: Record<string, string> = {
  'Ice Cream': IMG_TRUFFLE,
  'Cold Coffee': IMG_COFFEE,
  Pasta: IMG_PASTA,
  'Cakes & Pastries': IMG_CAKE,
  'Waffles & Brownies': IMG_WAFFLE,
};

const ACCEPTED_IMAGE_TYPES = 'image/png,image/jpeg,.png,.jpg,.jpeg';

function getCategoryIcon(cat: string): string {
  const lower = cat.toLowerCase();
  if (lower.includes('ice') || lower.includes('gelato') || lower.includes('scoop') || lower.includes('sundae')) {
    return 'icecream';
  }
  if (lower.includes('coffee') || lower.includes('shake') || lower.includes('mocktail') || lower.includes('drink') || lower.includes('beverage')) {
    return 'local_cafe';
  }
  if (lower.includes('pasta') || lower.includes('noodle') || lower.includes('bowl') || lower.includes('cafe') || lower.includes('savory')) {
    return 'ramen_dining';
  }
  if (lower.includes('cake') || lower.includes('pastry') || lower.includes('pastries')) {
    return 'cake';
  }
  if (lower.includes('waffle') || lower.includes('brownie') || lower.includes('bakery') || lower.includes('cookie')) {
    return 'bakery_dining';
  }
  return 'restaurant_menu';
}

export function ProductsPricingScreen() {
  const { userProfile } = useAuth();
  const {
    outlets,
    selectedOutletId,
    settings,
    menuItems,
    menuCategories,
    dietaryTags,
    addMenuCategory,
    deleteMenuCategory,
    addDietaryTag,
    deleteDietaryTag,
    toggleMenuItemAvailability,
    toggleMenuItemBestSeller,
    updateMenuItemImage,
    deleteMenuItem,
    replaceAllMenuItems,
    syncMenuToCloudNow,
    showToast,
  } = useOms();

  const [category, setCategory] = useState<'All' | MenuCategory>('All');
  const [dietaryFilter, setDietaryFilter] = useState<'All' | DietaryTag>('All');
  const [search, setSearch] = useState('');
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [showTaxonomyManager, setShowTaxonomyManager] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [syncingAllImages, setSyncingAllImages] = useState(false);
  const [syncStatusMessage, setSyncStatusMessage] = useState<{
    tone: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);
  const [isSavingItem, setIsSavingItem] = useState(false);

  const unsyncedImageCount = useMemo(
    () => menuItems.filter((m) => !isPublicCloudHttpsUrl(m.image)).length,
    [menuItems]
  );

  const activeOutlet = useMemo(
    () =>
      selectedOutletId === 'all'
        ? outlets[0]
        : outlets.find((o) => o.id === selectedOutletId) ?? outlets[0],
    [outlets, selectedOutletId]
  );

  const handleExportMenuPdf = async () => {
    setExportingPdf(true);
    try {
      const res = await downloadMenuCatalogA4ReportPdf({
        menuItems: filtered.length > 0 ? filtered : menuItems,
        categories: menuCategories,
        settings,
        outlet: activeOutlet,
        preparedBy: userProfile?.displayName || 'Store Admin',
      });
      showToast(`Saved Menu Catalog A4 PDF: ${res.filename}`);
    } catch {
      showToast('Unable to generate Menu Catalog A4 PDF right now');
    } finally {
      setExportingPdf(false);
    }
  };

  // Taxonomy creation inputs
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newDietaryTagName, setNewDietaryTagName] = useState('');

  // Item modal form states
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState<MenuCategory>(menuCategories[0] ?? 'Ice Cream');
  const [formPrice, setFormPrice] = useState('250');
  const [formUnit, setFormUnit] = useState('Single / Double / 500ml');
  const [formDesc, setFormDesc] = useState('');
  const [formDietary, setFormDietary] = useState<DietaryTag[]>(['Pure Veg', 'Eggless']);
  const [formPrepMins, setFormPrepMins] = useState('5');
  const [formImage, setFormImage] = useState<string | undefined>(undefined);
  const [formImageMeta, setFormImageMeta] = useState<string | null>(null);
  const [formImageUrlDraft, setFormImageUrlDraft] = useState('');
  const [formPromoYoutubeUrl, setFormPromoYoutubeUrl] = useState('');
  const [youtubeError, setYoutubeError] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [isProcessingModalImage, setIsProcessingModalImage] = useState(false);
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [mediaLibraryOpen, setMediaLibraryOpen] = useState(false);

  const [quickUploadItemId, setQuickUploadItemId] = useState<string | null>(null);
  const [processingCardId, setProcessingCardId] = useState<string | null>(null);
  const quickFileInputRef = useRef<HTMLInputElement | null>(null);
  const modalFileInputRef = useRef<HTMLInputElement | null>(null);

  const allCategories = useMemo(() => ['All', ...menuCategories], [menuCategories]);
  const allDietaryFilters = useMemo(() => ['All', ...dietaryTags], [dietaryTags]);

  const filtered = useMemo(() => {
    return menuItems.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (dietaryFilter !== 'All' && !item.dietary.includes(dietaryFilter)) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.dietary.some((t) => t.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [menuItems, category, dietaryFilter, search]);

  const closeModal = () => {
    setEditingItem(null);
    setIsAdding(false);
    setImageError(null);
    setYoutubeError(null);
    setFormImageUrlDraft('');
    setFormPromoYoutubeUrl('');
    setFormImageMeta(null);
    setIsDraggingImage(false);
    setIsProcessingModalImage(false);
  };

  const openEdit = (item: MenuItem) => {
    setEditingItem(item);
    setFormName(item.name);
    setFormCategory(item.category);
    setFormPrice(String(item.price));
    setFormUnit(item.unitLabel);
    setFormDesc(item.description);
    setFormDietary(item.dietary.length > 0 ? [...item.dietary] : []);
    setFormPrepMins(String(item.prepMins));
    setFormImage(item.image);
    setFormImageMeta(item.image ? 'Current product image' : null);
    setFormImageUrlDraft(item.image && !item.image.startsWith('data:') ? item.image : '');
    setFormPromoYoutubeUrl(item.promoYoutubeUrl ?? '');
    setYoutubeError(null);
    setImageError(null);
    setIsDraggingImage(false);
    setIsAdding(false);
  };

  const openAdd = () => {
    setEditingItem(null);
    setFormName('');
    setFormCategory(category !== 'All' ? category : (menuCategories[0] ?? 'Ice Cream'));
    setFormPrice('260');
    setFormUnit('Single / Double / 500ml');
    setFormDesc('');
    setFormDietary(['Pure Veg', 'Eggless']);
    setFormPrepMins('5');
    setFormImage(undefined);
    setFormImageMeta(null);
    setFormImageUrlDraft('');
    setFormPromoYoutubeUrl('');
    setYoutubeError(null);
    setImageError(null);
    setIsDraggingImage(false);
    setIsAdding(true);
  };

  const toggleFormDietaryTag = (tag: DietaryTag) => {
    setFormDietary((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const triggerQuickImageUpload = (itemId: string) => {
    setQuickUploadItemId(itemId);
    if (quickFileInputRef.current) {
      quickFileInputRef.current.value = '';
      quickFileInputRef.current.click();
    }
  };

  const handleQuickFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetId = quickUploadItemId;
    e.target.value = '';

    if (!file || !targetId) return;

    const targetItem = menuItems.find((m) => m.id === targetId);
    setProcessingCardId(targetId);
    try {
      const processed = await validateAndProcessProductImage(file);
      void processed;
      const uploaded = await uploadMenuImageFileToCloud({
        file,
        itemTitle: targetItem?.name || file.name,
        forceFreshUpload: true,
        sectionTitle: 'Menu & Product Catalogue',
      });
      updateMenuItemImage(targetId, uploaded.url);
      setSyncStatusMessage({
        tone: 'success',
        text: `Uploaded "${targetItem?.name || 'product'}" image to ${uploaded.provider} and synced to Cloud Firestore.`,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not upload image to Cloud Storage. Please sign in as Admin and try again.';
      setSyncStatusMessage({ tone: 'error', text: msg });
      showToast(msg);
    } finally {
      setProcessingCardId(null);
      setQuickUploadItemId(null);
    }
  };

  const processModalFile = async (file: File | undefined) => {
    if (!file) return;
    setImageError(null);
    setIsProcessingModalImage(true);
    try {
      const processed = await validateAndProcessProductImage(file);
      const uploaded = await uploadMenuImageFileToCloud({
        file,
        itemTitle: formName.trim() || editingItem?.name || file.name,
        forceFreshUpload: Boolean(editingItem),
        sectionTitle: 'Menu & Product Catalogue',
      });
      setFormImage(uploaded.url);
      setFormImageUrlDraft(uploaded.url);
      setFormImageMeta(
        `${uploaded.provider} · ${processed.width}×${processed.height}px · Cloud HTTPS`
      );
      showToast(`Uploaded image to ${uploaded.provider}`);
    } catch (err) {
      setImageError(
        err instanceof Error
          ? err.message
          : 'Cloud upload failed. Please make sure you are signed in as Google Admin.'
      );
    } finally {
      setIsProcessingModalImage(false);
    }
  };

  const handleModalFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    await processModalFile(file);
  };

  const handleModalDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingImage(false);
    const file = e.dataTransfer.files?.[0];
    await processModalFile(file);
  };

  const handleApplyFormImageUrl = () => {
    const check = validateExternalMediaUrl(formImageUrlDraft, 'image');
    if (!check.ok) {
      setImageError(check.error);
      return;
    }
    setImageError(null);
    setFormImage(check.url);
    setFormImageMeta(`${check.providerLabel} · External URL`);
    showToast(`Product image updated via ${check.providerLabel} URL`);
  };

  const handleSyncAllImagesToCloud = async () => {
    if (syncingAllImages) return;
    setSyncingAllImages(true);
    setSyncStatusMessage(null);
    try {
      let uploadedCount = 0;
      const failedNames: string[] = [];
      const repairedItems: MenuItem[] = [];

      for (const item of menuItems) {
        if (isPublicCloudHttpsUrl(item.image)) {
          repairedItems.push(item);
          continue;
        }
        const sourceCandidate =
          item.image?.trim() || DEFAULT_IMAGE_BY_CATEGORY[item.category] || IMG_TRUFFLE;
        try {
          const resolved = await ensureMenuImageOnCloud({
            imageUrl: sourceCandidate,
            itemTitle: item.name,
            forceFreshUpload: false,
            sectionTitle: 'Menu & Product Catalogue',
          });
          if (resolved.uploaded) uploadedCount += 1;
          repairedItems.push({ ...item, image: resolved.url });
        } catch (err) {
          failedNames.push(item.name);
          repairedItems.push(item);
          console.error(`Failed syncing image for "${item.name}":`, err);
        }
      }

      replaceAllMenuItems(repairedItems);
      const syncRes = await syncMenuToCloudNow(repairedItems);
      if (!syncRes.ok) {
        setSyncStatusMessage({
          tone: syncRes.requiresGoogleSignIn ? 'warning' : 'error',
          text:
            syncRes.error ||
            'Failed to publish repaired menu to Cloud Firestore. Please check your Google Admin login.',
        });
        showToast(syncRes.error || 'Firestore sync failed');
        return;
      }

      if (failedNames.length > 0) {
        const preview = failedNames.slice(0, 3).join(', ');
        setSyncStatusMessage({
          tone: 'warning',
          text: `Synced ${uploadedCount} image(s) to cloud and saved menu to Firestore. ${failedNames.length} item(s) could not be uploaded automatically: ${preview}${failedNames.length > 3 ? '...' : ''}.`,
        });
        showToast(`Synced ${uploadedCount} image(s); ${failedNames.length} need manual re-upload.`);
      } else {
        setSyncStatusMessage({
          tone: 'success',
          text:
            uploadedCount > 0
              ? `All done! Uploaded ${uploadedCount} menu image(s) to Cloud Storage and synced workspaceModules/menu to Firestore for all customers.`
              : 'All menu product images are already public https:// cloud URLs and synced to Firestore.',
        });
        showToast(
          uploadedCount > 0
            ? `Uploaded & synced ${uploadedCount} menu image(s) to Cloud Firestore!`
            : 'All menu images are synced to Cloud Firestore.'
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to sync menu images right now.';
      setSyncStatusMessage({ tone: 'error', text: msg });
      showToast(msg);
    } finally {
      setSyncingAllImages(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isProcessingModalImage || isSavingItem) return;
    const trimmedYt = formPromoYoutubeUrl.trim();
    if (trimmedYt && !parseYouTubeVideo(trimmedYt)) {
      setYoutubeError('Valid YouTube link daalein (watch?v=, youtu.be/ ya shorts/).');
      return;
    }
    setYoutubeError(null);
    setImageError(null);
    setIsSavingItem(true);

    try {
      const itemTitle = formName.trim() || 'menu-item';
      const numericPrice = Math.max(20, Number(formPrice) || 200);
      const numericPrep = Math.max(1, Number(formPrepMins) || 5);
      const selectedDietary = formDietary.length > 0 ? formDietary : ['Pure Veg'];

      // Guarantee every saved menu image is a permanent public https:// URL
      let finalImageUrl: string | undefined = formImage?.trim() || undefined;
      if (!finalImageUrl && isAdding) {
        finalImageUrl = DEFAULT_IMAGE_BY_CATEGORY[formCategory];
      }
      if (finalImageUrl && !isPublicCloudHttpsUrl(finalImageUrl)) {
        try {
          const uploaded = await ensureMenuImageOnCloud({
            imageUrl: finalImageUrl,
            itemTitle,
            forceFreshUpload: false,
            sectionTitle: 'Menu & Product Catalogue',
          });
          finalImageUrl = uploaded.url;
        } catch (err) {
          setImageError(
            err instanceof Error
              ? `Cloud image upload required before saving: ${err.message}`
              : 'Could not upload product image to Cloud Storage. Please sign in as Admin and retry.'
          );
          return;
        }
      }

      if (isAdding) {
        const added: MenuItem = {
          id: `menu-${Date.now()}`,
          name: itemTitle,
          category: formCategory,
          price: numericPrice,
          unitLabel: formUnit.trim() || 'Serving',
          description: formDesc.trim() || 'Handcrafted artisanal dish prepared fresh to order.',
          image: finalImageUrl,
          dietary: selectedDietary,
          available: true,
          prepMins: numericPrep,
          popular: false,
          promoYoutubeUrl: trimmedYt || undefined,
        };
        const nextList = [added, ...menuItems.filter((m) => m.id !== added.id)];
        replaceAllMenuItems(nextList);
        const res = await syncMenuToCloudNow(nextList);
        if (!res.ok) {
          setSyncStatusMessage({
            tone: res.requiresGoogleSignIn ? 'warning' : 'error',
            text: res.error || 'Item saved locally, but failed to publish to Cloud Firestore.',
          });
          showToast(res.error || 'Saved locally — Firestore sync failed');
        } else {
          setSyncStatusMessage({
            tone: 'success',
            text: `Published "${added.name}" with cloud image URL to Firestore for all customers.`,
          });
          showToast(`Added & published "${added.name}" to Cloud Firestore`);
        }
        closeModal();
      } else if (editingItem) {
        const updated: MenuItem = {
          ...editingItem,
          name: itemTitle,
          category: formCategory,
          price: numericPrice,
          unitLabel: formUnit.trim(),
          description: formDesc.trim(),
          dietary: selectedDietary,
          prepMins: numericPrep,
          image: finalImageUrl,
          promoYoutubeUrl: trimmedYt || undefined,
        };
        const nextList = menuItems.map((m) => (m.id === updated.id ? updated : m));
        replaceAllMenuItems(nextList);
        const res = await syncMenuToCloudNow(nextList);
        if (!res.ok) {
          setSyncStatusMessage({
            tone: res.requiresGoogleSignIn ? 'warning' : 'error',
            text: res.error || 'Changes saved locally, but failed to publish to Cloud Firestore.',
          });
          showToast(res.error || 'Saved locally — Firestore sync failed');
        } else {
          setSyncStatusMessage({
            tone: 'success',
            text: `Updated "${updated.name}" and synced to Cloud Firestore for all customers.`,
          });
          showToast(`Saved & synced "${updated.name}" to Cloud Firestore`);
        }
        closeModal();
      }
    } finally {
      setIsSavingItem(false);
    }
  };

  const modalPreviewItem: MenuItem | null =
    editingItem || isAdding
      ? {
          id: editingItem?.id ?? 'preview',
          name: formName.trim() || 'New Menu Item',
          category: formCategory,
          price: Number(formPrice) || 0,
          unitLabel: formUnit,
          description: formDesc,
          image: isAdding ? (formImage ?? DEFAULT_IMAGE_BY_CATEGORY[formCategory]) : formImage,
          artworkColor: editingItem?.artworkColor,
          dietary: formDietary,
          available: true,
          prepMins: Number(formPrepMins) || 5,
          popular: editingItem?.popular ?? false,
        }
      : null;

  return (
    <div className="flex flex-col gap-gutter-xl">
      {/* Shared hidden PNG/JPEG picker for quick per-card image updates */}
      <input
        ref={quickFileInputRef}
        type="file"
        accept={ACCEPTED_IMAGE_TYPES}
        onChange={handleQuickFileChange}
        className="hidden"
        aria-label="Upload product PNG or JPEG image"
      />

      {/* Dynamic Category Summary Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-gutter-md">
        {menuCategories.map((cat) => {
          const count = menuItems.filter((m) => m.category === cat).length;
          const active = category === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(active ? 'All' : cat)}
              className={`text-left rounded-lg p-gutter-md border transition-colors flex items-start justify-between gap-2 cursor-pointer ${
                active
                  ? 'bg-light-primary text-light-on-primary border-light-primary shadow-sm'
                  : 'bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant/60 hover:bg-light-surface-container-low'
              }`}
            >
              <div className="min-w-0">
                <p
                  className={`font-label text-label-sm truncate ${
                    active ? 'text-light-on-primary-container' : 'text-light-on-surface-variant'
                  }`}
                >
                  {cat}
                </p>
                <p className="font-display text-headline-md tabular-nums mt-0.5">{count} Items</p>
              </div>
              <div
                className={`w-9 h-9 rounded-md flex items-center justify-center shrink-0 ${
                  active
                    ? 'bg-light-on-primary/15 text-light-on-primary'
                    : 'bg-light-surface-container-low text-light-primary'
                }`}
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  {getCategoryIcon(cat)}
                </span>
              </div>
            </button>
          );
        })}
      </section>

      {/* Filter & Action Toolbar */}
      <div className="rounded-lg bg-light-surface-container-lowest p-gutter-lg border border-light-outline-variant/60 flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-wrap items-center gap-gutter-md">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-md bg-light-surface-container-low">
            {allCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-gutter-md py-gutter-xs rounded-sm font-label text-label-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  category === cat
                    ? 'bg-light-primary text-light-on-primary shadow-sm'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <select
            value={dietaryFilter}
            onChange={(e) => setDietaryFilter(e.target.value)}
            aria-label="Filter by dietary tag"
            className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-label text-label-md text-light-on-surface"
          >
            {allDietaryFilters.map((tag) => (
              <option key={tag} value={tag}>
                {tag === 'All' ? 'All Dietary Tags' : tag}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <div className="relative">
            <span
              className="material-symbols-outlined text-title-md text-light-outline absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${menuItems.length} dishes...`}
              className="pl-9 pr-3 py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md text-light-on-surface w-52 focus:outline-none focus:ring-2 focus:ring-light-primary"
            />
          </div>

          <button
            type="button"
            disabled={syncingAllImages}
            onClick={() => void handleSyncAllImagesToCloud()}
            title="Scan menu items for local/missing/Base64 images, upload them to ImageKit/Cloudinary, and sync workspaceModules/menu to Firestore"
            className={`inline-flex items-center gap-1.5 px-gutter-md py-gutter-sm rounded-full border font-label text-label-md transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer ${
              unsyncedImageCount > 0
                ? 'border-amber-500/70 bg-amber-50 text-amber-900 hover:bg-amber-100'
                : 'border-emerald-500/50 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
            }`}
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              {syncingAllImages ? 'sync' : 'cloud_upload'}
            </span>
            <span>
              {syncingAllImages
                ? 'Syncing Images...'
                : unsyncedImageCount > 0
                  ? `Sync All Images to Cloud (${unsyncedImageCount})`
                  : 'Sync All Images to Cloud'}
            </span>
          </button>

          <button
            type="button"
            disabled={exportingPdf}
            onClick={handleExportMenuPdf}
            className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-sm rounded-full border border-light-primary/40 bg-light-surface-container-low text-light-primary font-label text-label-md hover:bg-light-primary hover:text-light-on-primary transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              picture_as_pdf
            </span>
            <span>{exportingPdf ? 'Exporting A4...' : 'Export Menu A4 PDF'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowTaxonomyManager((v) => !v)}
            className="inline-flex items-center gap-1 px-gutter-md py-gutter-sm rounded-full border border-light-outline-variant bg-light-surface-bright text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              tune
            </span>
            <span>Manage Categories &amp; Tags</span>
          </button>

          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              add
            </span>
            <span>Add Menu Item</span>
          </button>
        </div>
      </div>

      {syncStatusMessage && (
        <div
          role={syncStatusMessage.tone === 'error' ? 'alert' : 'status'}
          className={`rounded-lg px-4 py-3 border flex items-start justify-between gap-3 text-xs font-medium ${
            syncStatusMessage.tone === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : syncStatusMessage.tone === 'warning'
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span className="flex items-start gap-2 min-w-0">
            <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5" aria-hidden="true">
              {syncStatusMessage.tone === 'success'
                ? 'verified'
                : syncStatusMessage.tone === 'warning'
                  ? 'warning'
                  : 'error'}
            </span>
            <span>{syncStatusMessage.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setSyncStatusMessage(null)}
            className="text-current opacity-70 hover:opacity-100 shrink-0 cursor-pointer"
            aria-label="Dismiss sync status"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>
      )}

      {/* Admin Categories & Dietary Tags Control Panel */}
      {showTaxonomyManager && (
        <section className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 shadow-sm grid grid-cols-1 lg:grid-cols-2 gap-gutter-xl">
          <div className="flex flex-col gap-gutter-md">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-md bg-light-surface-container-low text-light-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  category
                </span>
              </div>
              <div>
                <h3 className="font-title text-title-md text-light-on-surface">
                  Menu Categories ({menuCategories.length})
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Add new categories or remove unused ones without editing code
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="e.g. Milkshakes, Mocktails, Sundaes..."
                className="flex-1 px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newCategoryName.trim()) return;
                  addMenuCategory(newCategoryName);
                  setNewCategoryName('');
                }}
                className="px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container whitespace-nowrap cursor-pointer"
              >
                Add Category
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {menuCategories.map((cat) => (
                <span
                  key={cat}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-light-surface-container-low border border-light-outline-variant/50 font-label text-label-sm text-light-on-surface"
                >
                  <span>{cat}</span>
                  <button
                    type="button"
                    onClick={() => {
                      deleteMenuCategory(cat);
                      if (category === cat) setCategory('All');
                    }}
                    aria-label={`Remove category ${cat}`}
                    className="text-light-on-surface-variant hover:text-light-error cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      close
                    </span>
                  </button>
                </span>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-gutter-md">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-md bg-success-container text-on-success-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  eco
                </span>
              </div>
              <div>
                <h3 className="font-title text-title-md text-light-on-surface">
                  Dietary Tags ({dietaryTags.length})
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Manage selectable tags (Pure Veg, Eggless, Vegan, Jain, Sugar-Free, etc.)
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newDietaryTagName}
                onChange={(e) => setNewDietaryTagName(e.target.value)}
                placeholder="e.g. Jain Friendly, Keto, Dairy-Free..."
                className="flex-1 px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newDietaryTagName.trim()) return;
                  addDietaryTag(newDietaryTagName);
                  setNewDietaryTagName('');
                }}
                className="px-gutter-lg py-gutter-sm rounded-full bg-light-secondary text-light-on-secondary font-label text-label-md hover:opacity-90 whitespace-nowrap cursor-pointer"
              >
                Add Tag
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {dietaryTags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-light-surface-container-low border border-light-outline-variant/50 font-label text-label-sm text-light-on-surface"
                >
                  <span>{tag}</span>
                  <button
                    type="button"
                    onClick={() => {
                      deleteDietaryTag(tag);
                      if (dietaryFilter === tag) setDietaryFilter('All');
                    }}
                    aria-label={`Remove dietary tag ${tag}`}
                    className="text-light-on-surface-variant hover:text-light-error cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      close
                    </span>
                  </button>
                </span>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Product Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-gutter-lg items-stretch">
        {filtered.map((item) => {
          const isUpdatingPhoto = processingCardId === item.id;
          return (
            <article
              key={item.id}
              className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm overflow-hidden flex flex-col justify-between"
            >
              <div>
                <div className="aspect-[4/3] w-full bg-light-surface-container-low relative overflow-hidden group">
                  <MenuThumbnail item={item} />
                  {!item.available ? (
                    <span className="absolute top-3 left-3 px-gutter-md py-gutter-xs rounded-full bg-light-error text-light-on-error font-label text-label-sm">
                      Sold Out
                    </span>
                  ) : parseYouTubeVideo(item.promoYoutubeUrl) ? (
                    <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#1E0D05]/85 backdrop-blur-xs border border-[#D9AE73]/40 text-[#FCE6B8] font-label text-[10.5px] shadow-sm">
                      <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                        play_circle
                      </span>
                      Ad Video
                    </span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => toggleMenuItemBestSeller(item.id)}
                    title="Toggle Home Page Best Seller spotlight"
                    className={`absolute top-3 right-3 px-gutter-md py-gutter-xs rounded-full font-label text-label-sm shadow-sm transition-colors cursor-pointer ${
                      item.popular
                        ? 'bg-light-secondary text-light-on-secondary'
                        : 'bg-light-surface-container-lowest/90 text-light-on-surface-variant hover:text-light-primary'
                    }`}
                  >
                    {item.popular ? '★ Best Seller' : '☆ Feature'}
                  </button>

                  <button
                    type="button"
                    disabled={isUpdatingPhoto}
                    onClick={() => triggerQuickImageUpload(item.id)}
                    title={
                      item.image
                        ? 'Replace existing image with a PNG or JPEG file'
                        : 'Upload a PNG or JPEG image for this product'
                    }
                    className={`absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full font-label text-label-sm shadow-sm border transition-colors cursor-pointer disabled:opacity-60 ${
                      item.image
                        ? 'bg-light-surface-container-lowest/95 text-light-on-surface border-light-outline-variant/70 hover:bg-light-primary hover:text-light-on-primary hover:border-light-primary'
                        : 'bg-light-primary/95 text-light-on-primary border-light-primary hover:bg-light-primary-container'
                    }`}
                  >
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      {item.image ? 'photo_camera' : 'add_photo_alternate'}
                    </span>
                    <span>
                      {isUpdatingPhoto
                        ? 'Updating...'
                        : item.image
                          ? 'Change Image'
                          : 'Add Image'}
                    </span>
                  </button>
                </div>

                <div className="p-gutter-lg flex flex-col gap-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-title text-title-md text-light-on-surface leading-snug">
                      {item.name}
                    </h3>
                    <span className="font-mono text-title-md text-light-primary tabular-nums shrink-0">
                      ₹{item.price}
                    </span>
                  </div>
                  <p className="font-label text-label-sm text-light-secondary">
                    {item.category} · {item.unitLabel}
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant line-clamp-2">
                    {item.description}
                  </p>
                  <p className="font-label text-label-sm text-success mt-0.5">
                    {item.dietary.length > 0 ? item.dietary.join(' · ') : 'No dietary tags'}
                  </p>
                </div>
              </div>

              <div className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-t border-light-outline-variant/40 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => toggleMenuItemAvailability(item.id)}
                  className={`px-gutter-md py-gutter-xs rounded-full font-label text-label-sm transition-colors cursor-pointer ${
                    item.available
                      ? 'bg-success-container text-on-success-container hover:opacity-90'
                      : 'bg-light-error-container text-light-on-error-container hover:opacity-90'
                  }`}
                >
                  {item.available ? 'In Stock' : 'Mark Available'}
                </button>

                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  className="inline-flex items-center gap-1 font-label text-label-md text-light-primary hover:underline cursor-pointer"
                >
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    edit
                  </span>
                  <span>Edit Item</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="rounded-lg bg-light-surface-container-lowest p-gutter-xl border border-light-outline-variant/60 text-center">
          <p className="font-title text-title-md text-light-on-surface">
            No menu items match this filter
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
            Try clearing your search or add a new item directly to this category.
          </p>
        </div>
      )}

      {/* Add / Edit Menu Modal */}
      {(editingItem || isAdding) && modalPreviewItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/40"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-xl overflow-hidden">
            <div className="px-gutter-xl py-gutter-lg bg-light-surface-container-low border-b border-light-outline-variant/60 flex items-center justify-between shrink-0">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                {isAdding ? 'Add Menu Item' : 'Edit Menu Item'}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                className="p-1.5 rounded-md text-light-on-surface-variant hover:bg-light-surface-container cursor-pointer"
                aria-label="Close modal"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <form
              onSubmit={handleSave}
              className="p-gutter-xl flex flex-col gap-gutter-md overflow-y-auto"
            >
              {/* Product Image Upload & Replace Section */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block font-label text-label-md text-light-on-surface">
                    Product Image (PNG / JPEG)
                  </label>
                  {formImageMeta && (
                    <span className="font-mono text-label-sm text-light-on-surface-variant">
                      {formImageMeta}
                    </span>
                  )}
                </div>

                <input
                  ref={modalFileInputRef}
                  type="file"
                  accept={ACCEPTED_IMAGE_TYPES}
                  onChange={handleModalFileChange}
                  className="hidden"
                  aria-label="Select PNG or JPEG product image"
                />

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingImage(true);
                  }}
                  onDragLeave={() => setIsDraggingImage(false)}
                  onDrop={handleModalDrop}
                  className={`rounded-md border border-dashed p-3 transition-colors flex flex-col sm:flex-row items-center gap-gutter-md ${
                    isDraggingImage
                      ? 'border-light-primary bg-light-surface-variant/50'
                      : 'border-light-outline-variant bg-light-surface-container-low/70'
                  }`}
                >
                  <div className="w-36 sm:w-32 aspect-[4/3] rounded-md overflow-hidden border border-light-outline-variant/60 bg-light-surface-container-lowest shrink-0">
                    <MenuThumbnail item={modalPreviewItem} />
                  </div>

                  <div className="flex-1 flex flex-col items-center sm:items-start gap-2 text-center sm:text-left">
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {formImage
                        ? 'Replace the current photo or drag & drop a new PNG / JPEG image here.'
                        : isAdding
                          ? 'Upload a custom PNG or JPEG photo, or leave blank to use the category default.'
                          : 'Currently showing bespoke gourmet artwork. Upload a PNG or JPEG photo anytime.'}
                    </p>

                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                      <button
                        type="button"
                        disabled={isProcessingModalImage}
                        onClick={() => modalFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary-container transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <span
                          className="material-symbols-outlined text-body-md"
                          aria-hidden="true"
                        >
                          {formImage ? 'photo_camera' : 'upload'}
                        </span>
                        <span>
                          {isProcessingModalImage
                            ? 'Processing...'
                            : formImage
                              ? 'Change Image'
                              : 'Upload PNG / JPEG'}
                        </span>
                      </button>

                      {editingItem && formImage !== editingItem.image && (
                        <button
                          type="button"
                          onClick={() => {
                            setFormImage(editingItem.image);
                            setFormImageMeta(
                              editingItem.image ? 'Current product image' : null
                            );
                            setImageError(null);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-light-outline-variant bg-light-surface-bright text-light-on-surface font-label text-label-sm hover:bg-light-surface-container transition-colors cursor-pointer"
                        >
                          <span
                            className="material-symbols-outlined text-body-md"
                            aria-hidden="true"
                          >
                            undo
                          </span>
                          <span>Revert</span>
                        </button>
                      )}

                      {formImage && (
                        <button
                          type="button"
                          onClick={() => {
                            setFormImage(undefined);
                            setFormImageMeta(null);
                            setImageError(null);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-light-error/30 bg-light-error-container/50 text-light-on-error-container font-label text-label-sm hover:bg-light-error-container transition-colors cursor-pointer"
                        >
                          <span
                            className="material-symbols-outlined text-body-md"
                            aria-hidden="true"
                          >
                            delete
                          </span>
                          <span>{isAdding ? 'Use Default' : 'Remove'}</span>
                        </button>
                      )}
                    </div>

                    <p className="font-label text-label-sm text-light-outline">
                      Accepted formats: PNG (.png) &amp; JPEG (.jpg, .jpeg) · Max 10 MB
                    </p>
                  </div>
                </div>

                {/* External CDN Image URL Option (Cloudinary, Cloudflare R2, ImageKit, etc.) */}
                <div className="mt-2.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    type="url"
                    value={formImageUrlDraft}
                    onChange={(e) => setFormImageUrlDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleApplyFormImageUrl();
                      }
                    }}
                    placeholder="Or paste Image URL (Cloudinary / R2 / ImageKit — no Google Drive)"
                    className="flex-1 min-w-0 h-9 px-3 rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-[11px] focus:outline-none focus:border-light-primary"
                  />
                  <button
                    type="button"
                    onClick={handleApplyFormImageUrl}
                    className="h-9 px-3.5 rounded-md border border-light-primary text-light-primary bg-light-surface-container-lowest font-label text-label-sm font-semibold hover:bg-light-primary hover:text-light-on-primary transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Use URL
                  </button>
                  <button
                    type="button"
                    onClick={() => setMediaLibraryOpen(true)}
                    title="Pick from Central Cloud Media Library"
                    className="h-9 px-3 rounded-md border border-light-outline-variant bg-[#fffaf4] text-light-on-surface font-label text-label-sm font-semibold inline-flex items-center justify-center gap-1 hover:border-light-primary hover:text-light-primary transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      perm_media
                    </span>
                    <span>Library</span>
                  </button>
                </div>

                {imageError && (
                  <div
                    role="alert"
                    className="mt-2 px-3 py-2 rounded-md bg-light-error-container text-light-on-error-container font-body text-body-sm flex items-center gap-2"
                  >
                    <span
                      className="material-symbols-outlined text-title-md shrink-0"
                      aria-hidden="true"
                    >
                      error
                    </span>
                    <span>{imageError}</span>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-label text-label-md mb-1">Item Name</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                />
              </div>

              <div className="grid grid-cols-3 gap-gutter-md">
                <div className="col-span-1">
                  <label className="block font-label text-label-md mb-1">Category</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full px-gutter-sm py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                  >
                    {menuCategories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-label text-label-md mb-1">Price (₹)</label>
                  <input
                    type="number"
                    required
                    min={20}
                    value={formPrice}
                    onChange={(e) => setFormPrice(e.target.value)}
                    className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-mono-md tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-md mb-1">Prep (mins)</label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={formPrepMins}
                    onChange={(e) => setFormPrepMins(e.target.value)}
                    className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-mono-md tabular-nums"
                  />
                </div>
              </div>

              {/* Dietary Tags Multi-Select */}
              <div>
                <label className="block font-label text-label-md mb-1.5">
                  Dietary Tags (Select all that apply)
                </label>
                <div className="flex flex-wrap gap-2">
                  {dietaryTags.map((tag) => {
                    const selected = formDietary.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleFormDietaryTag(tag)}
                        aria-pressed={selected}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border font-label text-label-sm transition-colors cursor-pointer ${
                          selected
                            ? 'bg-success-container text-on-success-container border-success/40'
                            : 'bg-light-surface-bright text-light-on-surface-variant border-light-outline-variant hover:text-light-on-surface'
                        }`}
                      >
                        <span
                          className="material-symbols-outlined text-body-md"
                          aria-hidden="true"
                        >
                          {selected ? 'check_box' : 'check_box_outline_blank'}
                        </span>
                        <span>{tag}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block font-label text-label-md mb-1">Portion / Variants</label>
                <input
                  type="text"
                  value={formUnit}
                  onChange={(e) => setFormUnit(e.target.value)}
                  className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                />
              </div>
              <div>
                <label className="block font-label text-label-md mb-1">Description</label>
                <textarea
                  rows={2}
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-bright font-body text-body-md"
                />
              </div>

              {/* Optional YouTube Dish Ad / Promo Video */}
              {(() => {
                const parsedYt = parseYouTubeVideo(formPromoYoutubeUrl);
                return (
                  <div className="rounded-md border border-light-outline-variant/70 bg-light-surface-container-low/70 p-3 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="font-label text-label-md text-light-on-surface flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[18px] text-[#A5374F]" aria-hidden="true">
                          smart_display
                        </span>
                        YouTube Dish Ad Video (Optional)
                      </label>
                      {formPromoYoutubeUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setFormPromoYoutubeUrl('');
                            setYoutubeError(null);
                          }}
                          className="text-[11px] font-label text-light-error hover:underline cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <input
                      type="url"
                      value={formPromoYoutubeUrl}
                      onChange={(e) => {
                        setFormPromoYoutubeUrl(e.target.value);
                        setYoutubeError(null);
                      }}
                      placeholder="https://youtube.com/watch?v=... or https://youtu.be/... or Shorts"
                      className="w-full h-9 px-3 rounded-md border border-light-outline-variant bg-light-surface-bright font-mono text-[11px] focus:outline-none focus:border-light-primary"
                    />
                    <p className="text-[10.5px] text-light-on-surface-variant">
                      Storefront par yeh video 5 sec me mute mode me chhote clean frame (bina YouTube controls) me chalega — Unmute, Close aur Order button ke saath.
                    </p>
                    {youtubeError && (
                      <p role="alert" className="text-[11px] text-light-error font-medium">
                        {youtubeError}
                      </p>
                    )}
                    {parsedYt && (
                      <div className="flex items-center gap-3 p-2 rounded-md bg-white border border-light-outline-variant/60">
                        <img
                          src={parsedYt.thumbnailUrl}
                          alt="YouTube promo preview"
                          referrerPolicy="no-referrer"
                          className="w-20 h-12 rounded object-cover shrink-0 bg-black"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-semibold text-success flex items-center gap-1">
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                              verified
                            </span>
                            YouTube Ad Ready (Clean No-Nav Frame)
                          </p>
                          <p className="text-[10px] font-mono text-light-on-surface-variant truncate">
                            ID: {parsedYt.videoId}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="flex items-center justify-between gap-gutter-md pt-2 border-t border-light-outline-variant/40">
                <div>
                  {editingItem && (
                    <button
                      type="button"
                      onClick={() => {
                        deleteMenuItem(editingItem.id);
                        closeModal();
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-light-error hover:bg-light-error-container/50 font-label text-label-sm cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                        delete
                      </span>
                      <span>Delete Item</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-gutter-md">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="px-gutter-lg py-gutter-sm rounded-full font-label text-label-md text-light-on-surface-variant cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isProcessingModalImage || isSavingItem}
                    className="px-gutter-xl py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {isSavingItem
                      ? 'Syncing...'
                      : isProcessingModalImage
                        ? 'Uploading...'
                        : 'Save Item'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <CentralMediaUploadDrawer
        open={mediaLibraryOpen}
        onClose={() => setMediaLibraryOpen(false)}
        kindFilter="image"
        onSelectUrl={(url, rec) => {
          void (async () => {
            if (isPublicCloudHttpsUrl(url)) {
              setFormImage(url.trim());
              setFormImageUrlDraft(url.trim());
              setFormImageMeta(`Media Library (${rec.provider}) · Cloud HTTPS`);
              setImageError(null);
              showToast(`Product image picked from Media Library (${rec.provider})`);
              return;
            }
            setIsProcessingModalImage(true);
            setImageError(null);
            try {
              const uploaded = await ensureMenuImageOnCloud({
                imageUrl: url,
                itemTitle: formName.trim() || editingItem?.name || rec.fileName || 'menu-item',
                forceFreshUpload: false,
                sectionTitle: 'Menu & Product Catalogue',
              });
              setFormImage(uploaded.url);
              setFormImageUrlDraft(uploaded.url);
              setFormImageMeta(
                `Media Library → ${uploaded.provider || rec.provider} · Cloud HTTPS`
              );
              showToast('Library image uploaded to Cloud Storage as public https:// URL');
            } catch (err) {
              setImageError(
                err instanceof Error
                  ? `Could not promote local library image to cloud URL: ${err.message}`
                  : 'Could not upload local library image to cloud storage.'
              );
            } finally {
              setIsProcessingModalImage(false);
            }
          })();
        }}
      />
    </div>
  );
}
