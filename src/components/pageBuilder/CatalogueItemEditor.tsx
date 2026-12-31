import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ImagePlus,
  Plus,
  Save,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { ImageUrlInputBar } from '../common/ImageUrlInputBar';
import { CUSTOM_PAGE_IMAGE_PRESETS } from '../../utils/customPages';
import {
  loadCatalogueItemPrivateMeta,
  uploadCatalogueMediaFile,
} from '../../services/masterCatalogueService';
import {
  bumpImageCacheVersion,
  resolveVersionedImageUrl,
  stripImageCacheBustParam,
} from '../../utils/smartCloudDedupe';
import { extractCloudAssetDisplayInfo } from '../../utils/semanticCloudNaming';
import {
  CatalogueCategoryDoc,
  CatalogueItemAddon,
  CatalogueItemDoc,
  CatalogueItemVariant,
  CatalogueSubcategoryDoc,
  MasterAvailabilityStatus,
  MasterInteractionMode,
  MasterPricingType,
  MasterPublishStatus,
} from '../../types/oms';

interface CatalogueItemEditorProps {
  item: CatalogueItemDoc;
  categories: CatalogueCategoryDoc[];
  subcategories: CatalogueSubcategoryDoc[];
  onSave: (
    updated: CatalogueItemDoc,
    privateMeta: { internalAdminNotes: string; costPriceInr: number; preferredVendorId?: string }
  ) => Promise<void>;
  onDuplicate: (item: CatalogueItemDoc) => Promise<void>;
  onDelete: (itemId: string) => Promise<void>;
  onImageDeleted?: (info: { imageUrl: string; wasCover: boolean; item: CatalogueItemDoc }) => void;
  onClose: () => void;
}

const PRICING_TYPES: Array<{ value: MasterPricingType; label: string }> = [
  { value: 'fixed_price', label: 'Fixed Price' },
  { value: 'per_person', label: 'Per Person' },
  { value: 'per_plate', label: 'Per Plate' },
  { value: 'per_hour', label: 'Per Hour' },
  { value: 'per_day', label: 'Per Day' },
  { value: 'per_unit', label: 'Per Unit' },
  { value: 'per_sqft', label: 'Per Square Foot' },
  { value: 'starting_from', label: 'Starting From' },
  { value: 'custom_quotation', label: 'Custom Quotation / On Request' },
];

export const CatalogueItemEditor: React.FC<CatalogueItemEditorProps> = ({
  item,
  categories,
  subcategories,
  onSave,
  onDuplicate,
  onDelete,
  onImageDeleted,
  onClose,
}) => {
  const [draft, setDraft] = useState<CatalogueItemDoc>(item);
  const [internalNotes, setInternalNotes] = useState('');
  const [costPriceInr, setCostPriceInr] = useState<number>(0);
  const [preferredVendorId, setPreferredVendorId] = useState('');
  const [newTag, setNewTag] = useState('');
  const [newSpecLabel, setNewSpecLabel] = useState('');
  const [newSpecValue, setNewSpecValue] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setDraft(item);
    void loadCatalogueItemPrivateMeta(item.id).then((meta) => {
      if (meta) {
        setInternalNotes(meta.internalAdminNotes || '');
        setCostPriceInr(Number(meta.costPriceInr || 0));
        setPreferredVendorId(meta.preferredVendorId || '');
      } else {
        setInternalNotes('');
        setCostPriceInr(0);
        setPreferredVendorId('');
      }
    });
  }, [item]);

  const pageCategories = categories.filter((c) => c.pageId === draft.pageId);
  const availableSubs = subcategories.filter((s) => s.categoryId === draft.categoryId);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploadingPhoto(true);
    try {
      const uploadedUrls: string[] = [];
      for (const file of files.slice(0, 6)) {
        const url = stripImageCacheBustParam(
          await uploadCatalogueMediaFile(file, 'items', {
            forceFreshUpload: true,
            sectionTitle: 'Service Catalogue',
            itemTitle: draft.title || draft.skuCode || 'Catalogue Item',
          })
        );
        bumpImageCacheVersion(url, Date.now());
        uploadedUrls.push(url);
      }
      const nextGallery = Array.from(
        new Set([...(draft.galleryImages || []), ...uploadedUrls])
      ).slice(0, 12);
      setDraft((prev) => ({
        ...prev,
        mainImageUrl: prev.mainImageUrl || nextGallery[0] || '',
        galleryImages: nextGallery,
      }));
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleAddVariant = () => {
    const v: CatalogueItemVariant = {
      id: `var_${Date.now().toString(36)}`,
      label: 'Standard Option',
      priceDelta: 0,
      pricingMode: 'delta',
      isDefault: (draft.variants || []).length === 0,
      active: true,
    };
    setDraft((prev) => ({ ...prev, variants: [...(prev.variants || []), v] }));
  };

  const handleAddAddon = () => {
    const a: CatalogueItemAddon = {
      id: `add_${Date.now().toString(36)}`,
      title: 'Optional Add-On',
      price: 2500,
      pricingType: 'fixed_price',
      maxQty: 10,
      active: true,
    };
    setDraft((prev) => ({ ...prev, addons: [...(prev.addons || []), a] }));
  };

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const cleanMain = stripImageCacheBustParam(draft.mainImageUrl || '');
      const cleanGallery = (draft.galleryImages || [])
        .map((u) => stripImageCacheBustParam(u))
        .filter(Boolean);
      await onSave(
        {
          ...draft,
          mainImageUrl: cleanMain,
          galleryImages: cleanGallery,
        },
        {
          internalAdminNotes: internalNotes,
          costPriceInr,
          preferredVendorId: preferredVendorId.trim() || undefined,
        }
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-end">
      <div className="w-full max-w-3xl h-full bg-[#FFFDF9] shadow-2xl border-l border-light-outline-variant flex flex-col">
        {/* Top Bar */}
        <div className="px-5 py-4 border-b border-light-outline-variant bg-[#FFF8F0] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#411902]/10 text-[#411902]">
                {draft.skuCode}
              </span>
              <span className="text-xs text-[#A5374F] font-semibold">
                Master Catalogue Service / Item Editor
              </span>
            </div>
            <h3 className="font-headline text-title-lg text-[#411902] truncate">
              {draft.title || 'Untitled Service'}
            </h3>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void onDuplicate(draft)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-light-outline-variant bg-white text-xs font-semibold text-[#411902] hover:bg-[#FFF8F0] cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              Duplicate
            </button>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            ) : (
              <div className="flex items-center gap-1 bg-rose-50 border border-rose-300 px-2 py-1 rounded-lg">
                <button
                  type="button"
                  onClick={() => void onDelete(draft.id)}
                  className="px-2 py-0.5 rounded bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-2 py-0.5 rounded bg-white text-xs cursor-pointer"
                >
                  No
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg border border-light-outline-variant bg-white text-[#411902] cursor-pointer"
              aria-label="Close item editor"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSaveSubmit} className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Core Identity & Hierarchy */}
          <section className="bg-white rounded-xl border border-light-outline-variant p-4 space-y-4">
            <h4 className="font-title text-sm text-[#411902] font-bold">
              1. Identity, Category &amp; Status
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                  Item / Service Name *
                </label>
                <input
                  type="text"
                  required
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                  Category
                </label>
                <select
                  value={draft.categoryId}
                  onChange={(e) => {
                    const nextCatId = e.target.value;
                    const firstSub = subcategories.find((s) => s.categoryId === nextCatId);
                    setDraft({
                      ...draft,
                      categoryId: nextCatId,
                      subcategoryId: firstSub?.id || draft.subcategoryId,
                    });
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant text-sm bg-white"
                >
                  {pageCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                  Subcategory
                </label>
                <select
                  value={draft.subcategoryId}
                  onChange={(e) => setDraft({ ...draft, subcategoryId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant text-sm bg-white"
                >
                  {availableSubs.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                  SKU / Reference Code
                </label>
                <input
                  type="text"
                  value={draft.skuCode}
                  onChange={(e) => setDraft({ ...draft, skuCode: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                  Quality Grade / Badge
                </label>
                <input
                  type="text"
                  value={draft.qualityGrade}
                  onChange={(e) => setDraft({ ...draft, qualityGrade: e.target.value })}
                  placeholder="e.g. A++ Boutique Standard"
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant text-sm"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                  Short Summary (Shown on Tile Cards)
                </label>
                <input
                  type="text"
                  value={draft.shortDescription}
                  onChange={(e) => setDraft({ ...draft, shortDescription: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant text-sm"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                  Detailed Customer-Visible Information &amp; Inclusions
                </label>
                <textarea
                  rows={3}
                  value={draft.detailedDescription}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      detailedDescription: e.target.value,
                      customerVisibleInfo: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-light-outline-variant/60">
              <div>
                <label className="block text-[11px] font-semibold text-light-on-surface-variant mb-1">
                  Publish Status
                </label>
                <select
                  value={draft.status}
                  onChange={(e) =>
                    setDraft({ ...draft, status: e.target.value as MasterPublishStatus })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-light-outline-variant text-xs bg-white"
                >
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                  <option value="archived">Archived</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-light-on-surface-variant mb-1">
                  Availability
                </label>
                <select
                  value={draft.availabilityStatus}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      availabilityStatus: e.target.value as MasterAvailabilityStatus,
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-light-outline-variant text-xs bg-white"
                >
                  <option value="available">Available</option>
                  <option value="seasonal">Seasonal</option>
                  <option value="on_request">On Request</option>
                  <option value="booked_out">Booked Out</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-light-on-surface-variant mb-1">
                  Sort Order
                </label>
                <input
                  type="number"
                  value={draft.sortOrder}
                  onChange={(e) => setDraft({ ...draft, sortOrder: Number(e.target.value) || 0 })}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-light-outline-variant text-xs font-mono"
                />
              </div>

              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-[#411902]">
                  <input
                    type="checkbox"
                    checked={draft.featuredPopular}
                    onChange={(e) => setDraft({ ...draft, featuredPopular: e.target.checked })}
                  />
                  <Star className="w-3.5 h-3.5 text-amber-500" />
                  Featured / Popular
                </label>
              </div>
            </div>
          </section>

          {/* Photos & Media */}
          <section className="bg-white rounded-xl border border-light-outline-variant p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-title text-sm text-[#411902] font-bold">
                2. Photographs &amp; Gallery ({draft.galleryImages?.length || 0}/12)
              </h4>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#411902] text-white text-xs font-semibold cursor-pointer">
                <ImagePlus className="w-3.5 h-3.5" />
                {uploadingPhoto ? 'Uploading...' : 'Upload Photos'}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
            </div>

            <ImageUrlInputBar
              compact
              clearOnApply
              buttonLabel="Add URL"
              label="Or Add Image URL to Gallery"
              placeholder="https://... (Cloudinary, R2, ImageKit, ImgBB or /images/...)"
              onApply={(url) => {
                const cleanUrl = stripImageCacheBustParam(url);
                bumpImageCacheVersion(cleanUrl);
                setDraft((prev) => {
                  const nextGallery = Array.from(
                    new Set([...(prev.galleryImages || []), cleanUrl])
                  ).slice(0, 12);
                  return {
                    ...prev,
                    mainImageUrl: prev.mainImageUrl || cleanUrl,
                    galleryImages: nextGallery,
                  };
                });
              }}
            />

            <div className="flex flex-wrap gap-2">
              {CUSTOM_PAGE_IMAGE_PRESETS.map((preset) => (
                <button
                  key={preset.url}
                  type="button"
                  onClick={() => {
                    const nextGallery = Array.from(
                      new Set([...(draft.galleryImages || []), preset.url])
                    ).slice(0, 12);
                    setDraft({
                      ...draft,
                      mainImageUrl: preset.url,
                      galleryImages: nextGallery,
                    });
                  }}
                  className="px-2.5 py-1 rounded-md border border-light-outline-variant bg-[#FFF8F0] text-[11px] font-medium text-[#411902] hover:bg-[#F3E5D5] cursor-pointer"
                >
                  + {preset.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
              {(draft.galleryImages || []).map((imgUrl, idx) => {
                const isMain = draft.mainImageUrl === imgUrl;
                return (
                  <div
                    key={`${imgUrl}-${idx}`}
                    className={`relative rounded-lg overflow-hidden border-2 ${
                      isMain ? 'border-[#411902]' : 'border-light-outline-variant'
                    }`}
                  >
                    <img
                      src={resolveVersionedImageUrl(imgUrl, draft.updatedAtIso)}
                      alt={`Gallery ${idx + 1}`}
                      className="w-full h-20 object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-black/65 px-1.5 py-1 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => setDraft({ ...draft, mainImageUrl: imgUrl })}
                        className="text-[10px] text-white font-semibold cursor-pointer flex items-center gap-0.5"
                      >
                        {isMain && <Check className="w-3 h-3 text-emerald-400" />}
                        {isMain ? 'Cover' : 'Set Cover'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onImageDeleted?.({
                            imageUrl: imgUrl,
                            wasCover: draft.mainImageUrl === imgUrl,
                            item: draft,
                          });
                          const next = draft.galleryImages.filter((_, i) => i !== idx);
                          setDraft({
                            ...draft,
                            galleryImages: next,
                            mainImageUrl:
                              draft.mainImageUrl === imgUrl ? next[0] || '' : draft.mainImageUrl,
                          });
                        }}
                        className="text-rose-300 hover:text-rose-100 cursor-pointer"
                        title="Remove image (moves to Recycle Bin)"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            {draft.mainImageUrl && (() => {
              const coverInfo = extractCloudAssetDisplayInfo(draft.mainImageUrl, {
                sectionTitle: 'Service Catalogue',
                itemTitle: draft.title || draft.skuCode || 'Catalogue Item',
              });
              return (
                <div className="mt-2 rounded-lg bg-[#FFF8F0] border border-[#E5D4C8] px-3 py-1.5 text-[10px] font-mono text-[#6E5B4F] flex flex-wrap items-center justify-between gap-2">
                  <span className="truncate font-semibold text-[#411902]" title={coverInfo.fileName}>
                    Cover: {coverInfo.fileName}
                  </span>
                  <span className="truncate" title={coverInfo.fullPath}>
                    {coverInfo.providerLabel} · {coverInfo.folderPath}
                  </span>
                </div>
              );
            })()}
          </section>

          {/* Pricing, GST & Quantities */}
          <section className="bg-white rounded-xl border border-light-outline-variant p-4 space-y-4">
            <h4 className="font-title text-sm text-[#411902] font-bold">
              3. Pricing Structure, Quantities &amp; GST Configuration
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                  Pricing Type
                </label>
                <select
                  value={draft.pricingType}
                  onChange={(e) =>
                    setDraft({ ...draft, pricingType: e.target.value as MasterPricingType })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant text-sm bg-white"
                >
                  {PRICING_TYPES.map((pt) => (
                    <option key={pt.value} value={pt.value}>
                      {pt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                  Base Price (INR)
                </label>
                <input
                  type="number"
                  min={0}
                  value={draft.basePrice}
                  onChange={(e) => setDraft({ ...draft, basePrice: Number(e.target.value) || 0 })}
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                  Unit Display Label
                </label>
                <input
                  type="text"
                  value={draft.unitLabel}
                  onChange={(e) => setDraft({ ...draft, unitLabel: e.target.value })}
                  placeholder="per plate / per day / per sq.ft"
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                  Min Quantity
                </label>
                <input
                  type="number"
                  min={1}
                  value={draft.minQty}
                  onChange={(e) =>
                    setDraft({ ...draft, minQty: Math.max(1, Number(e.target.value) || 1) })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                  Max Quantity
                </label>
                <input
                  type="number"
                  min={1}
                  value={draft.maxQty}
                  onChange={(e) =>
                    setDraft({ ...draft, maxQty: Math.max(1, Number(e.target.value) || 100) })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                  Storefront Action Mode
                </label>
                <select
                  value={draft.interactionMode}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      interactionMode: e.target.value as 'inherit_page' | MasterInteractionMode,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant text-sm bg-white"
                >
                  <option value="inherit_page">Inherit Page Default</option>
                  <option value="direct_purchase">Direct Order Cart</option>
                  <option value="event_enquiry">Event Plan Enquiry</option>
                  <option value="both">Dual (Cart + Event Plan)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                  GST Rate (%)
                </label>
                <select
                  value={draft.gstConfig.gstRatePercent}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      gstConfig: {
                        ...draft.gstConfig,
                        gstRatePercent: Number(e.target.value) as 0 | 5 | 12 | 18 | 28,
                      },
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant text-sm bg-white font-mono"
                >
                  {[0, 5, 12, 18, 28].map((r) => (
                    <option key={r} value={r}>
                      {r}% GST
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                  GST Mode
                </label>
                <select
                  value={draft.gstConfig.taxMode}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      gstConfig: {
                        ...draft.gstConfig,
                        taxMode: e.target.value as 'exclusive' | 'inclusive',
                      },
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant text-sm bg-white"
                >
                  <option value="exclusive">Exclusive (Added on Quote)</option>
                  <option value="inclusive">Inclusive in Price</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-light-on-surface-variant mb-1">
                  Button CTA Label
                </label>
                <input
                  type="text"
                  value={draft.ctaLabel}
                  onChange={(e) => setDraft({ ...draft, ctaLabel: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-light-outline-variant text-sm"
                />
              </div>
            </div>
          </section>

          {/* Variants & Add-ons */}
          <section className="bg-white rounded-xl border border-light-outline-variant p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="font-title text-sm text-[#411902] font-bold">
                4. Options / Variants &amp; Optional Add-Ons
              </h4>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleAddVariant}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#411902] text-[#411902] text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Variant
                </button>
                <button
                  type="button"
                  onClick={handleAddAddon}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#A5374F] text-[#A5374F] text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add-On
                </button>
              </div>
            </div>

            {(draft.variants || []).length > 0 && (
              <div className="space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant">
                  Variants / Tiers
                </span>
                {draft.variants.map((v, idx) => (
                  <div key={v.id} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      value={v.label}
                      onChange={(e) => {
                        const next = [...draft.variants];
                        next[idx] = { ...v, label: e.target.value };
                        setDraft({ ...draft, variants: next });
                      }}
                      placeholder="Variant title"
                      className="col-span-6 px-2.5 py-1.5 rounded border border-light-outline-variant text-xs"
                    />
                    <input
                      type="number"
                      value={v.priceDelta}
                      onChange={(e) => {
                        const next = [...draft.variants];
                        next[idx] = { ...v, priceDelta: Number(e.target.value) || 0 };
                        setDraft({ ...draft, variants: next });
                      }}
                      placeholder="Price Δ"
                      className="col-span-4 px-2.5 py-1.5 rounded border border-light-outline-variant text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          variants: draft.variants.filter((x) => x.id !== v.id),
                        })
                      }
                      className="col-span-2 text-rose-600 text-xs font-semibold cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}

            {(draft.addons || []).length > 0 && (
              <div className="space-y-2 pt-2 border-t border-light-outline-variant/60">
                <span className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant">
                  Optional Add-On Services
                </span>
                {draft.addons.map((a, idx) => (
                  <div key={a.id} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      value={a.title}
                      onChange={(e) => {
                        const next = [...draft.addons];
                        next[idx] = { ...a, title: e.target.value };
                        setDraft({ ...draft, addons: next });
                      }}
                      className="col-span-6 px-2.5 py-1.5 rounded border border-light-outline-variant text-xs"
                    />
                    <input
                      type="number"
                      value={a.price}
                      onChange={(e) => {
                        const next = [...draft.addons];
                        next[idx] = { ...a, price: Number(e.target.value) || 0 };
                        setDraft({ ...draft, addons: next });
                      }}
                      className="col-span-4 px-2.5 py-1.5 rounded border border-light-outline-variant text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          addons: draft.addons.filter((x) => x.id !== a.id),
                        })
                      }
                      className="col-span-2 text-rose-600 text-xs font-semibold cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Specs & Tags */}
          <section className="bg-white rounded-xl border border-light-outline-variant p-4 space-y-3">
            <h4 className="font-title text-sm text-[#411902] font-bold">
              5. Tags &amp; Key Specifications
            </h4>
            <div className="flex gap-2">
              <input
                type="text"
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                placeholder="Add search tag (e.g. Royal, Pure Veg, Drone)..."
                className="flex-1 px-3 py-1.5 rounded-lg border border-light-outline-variant text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newTag.trim()) return;
                  setDraft({
                    ...draft,
                    tags: Array.from(new Set([...(draft.tags || []), newTag.trim()])).slice(0, 20),
                  });
                  setNewTag('');
                }}
                className="px-3 py-1.5 rounded-lg bg-[#411902] text-white text-xs font-semibold cursor-pointer"
              >
                Add Tag
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(draft.tags || []).map((t) => (
                <span
                  key={t}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#FFF8F0] border border-[#D7A16B]/60 text-xs text-[#411902]"
                >
                  {t}
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({ ...draft, tags: draft.tags.filter((x) => x !== t) })
                    }
                    className="cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>

            <div className="grid grid-cols-12 gap-2 pt-2">
              <input
                type="text"
                value={newSpecLabel}
                onChange={(e) => setNewSpecLabel(e.target.value)}
                placeholder="Spec Label (e.g. Setup Area)"
                className="col-span-5 px-2.5 py-1.5 rounded border border-light-outline-variant text-xs"
              />
              <input
                type="text"
                value={newSpecValue}
                onChange={(e) => setNewSpecValue(e.target.value)}
                placeholder="Spec Value (e.g. 36ft x 18ft)"
                className="col-span-5 px-2.5 py-1.5 rounded border border-light-outline-variant text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newSpecLabel.trim() || !newSpecValue.trim()) return;
                  setDraft({
                    ...draft,
                    specifications: [
                      ...(draft.specifications || []),
                      { label: newSpecLabel.trim(), value: newSpecValue.trim() },
                    ],
                  });
                  setNewSpecLabel('');
                  setNewSpecValue('');
                }}
                className="col-span-2 rounded bg-[#411902] text-white text-xs font-semibold cursor-pointer"
              >
                Add Spec
              </button>
            </div>
            {(draft.specifications || []).map((sp, i) => (
              <div key={`${sp.label}-${i}`} className="flex items-center justify-between text-xs bg-[#FFF8F0] px-3 py-1.5 rounded">
                <span>
                  <strong>{sp.label}:</strong> {sp.value}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      specifications: (draft.specifications || []).filter((_, idx) => idx !== i),
                    })
                  }
                  className="text-rose-600 cursor-pointer"
                >
                  Remove
                </button>
              </div>
            ))}
          </section>

          {/* Staff-Only Private Metadata */}
          <section className="bg-[#FFF5EB] rounded-xl border border-[#D7A16B] p-4 space-y-3">
            <h4 className="font-title text-sm text-[#411902] font-bold">
              6. Internal Admin-Only Notes &amp; Cost Price (Never Shown to Customers)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#411902] mb-1">
                  Internal Base Cost (INR)
                </label>
                <input
                  type="number"
                  min={0}
                  value={costPriceInr}
                  onChange={(e) => setCostPriceInr(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-lg border border-[#D7A16B] bg-white text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#411902] mb-1">
                  Preferred Vendor ID / Reference
                </label>
                <input
                  type="text"
                  value={preferredVendorId}
                  onChange={(e) => setPreferredVendorId(e.target.value)}
                  placeholder="Optional vendor ID"
                  className="w-full px-3 py-2 rounded-lg border border-[#D7A16B] bg-white text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#411902] mb-1">
                  Private Operations / Vendor Instructions
                </label>
                <textarea
                  rows={2}
                  value={internalNotes}
                  onChange={(e) => setInternalNotes(e.target.value)}
                  placeholder="Margin buffer, labour crew instructions, or vendor lead-time notes..."
                  className="w-full px-3 py-2 rounded-lg border border-[#D7A16B] bg-white text-sm"
                />
              </div>
            </div>
          </section>

          <div className="sticky bottom-0 bg-[#FFFDF9] pt-3 pb-1 border-t border-light-outline-variant flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-light-outline-variant bg-white text-sm font-semibold text-[#411902] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#411902] text-white text-sm font-semibold hover:bg-[#5B2606] transition cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Service & Sync'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
