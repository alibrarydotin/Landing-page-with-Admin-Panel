import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ImagePlus,
  LayoutTemplate,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Sliders,
  Trash2,
  Type,
  UploadCloud,
  X,
} from 'lucide-react';
import { ImageUrlInputBar } from '../common/ImageUrlInputBar';
import { PageIconDisplay } from '../PageIconDisplay';
import { uploadCatalogueMediaFile } from '../../services/masterCatalogueService';
import {
  bumpImageCacheVersion,
  forgetImageCacheVersion,
  resolveVersionedImageUrl,
  stripImageCacheBustParam,
} from '../../utils/smartCloudDedupe';
import { extractCloudAssetDisplayInfo } from '../../utils/semanticCloudNaming';
import { useAuth } from '../../context/AuthContext';
import { auth } from '../../firebase';
import { BodyFontOption, DisplayFontOption } from '../../types/oms';

const LOCAL_PREVIEW_ONLY_MESSAGE =
  'Saved locally for preview. Open your live website in a browser tab and sign in with Google (alibrary.in@gmail.com) to publish changes to Cloud Firestore for all customers.';

export interface PageBannerEditableFields {
  title: string;
  subtitle: string;
  categoryLabel: string;
  customHeaderNote: string;
  icon: string;
  iconSizePx?: number;
  showBrandLogo: boolean;
  showBanner: boolean;
  bannerImageUrl?: string;
  additionalBannerUrls?: string[];
  bannerHeight: 'compact' | 'standard' | 'tall';
  bannerOverlayOpacity: number;
  primaryColor: string;
  bgColor: string;
  displayFont: DisplayFontOption;
  bodyFont?: BodyFontOption;
}

interface PageBannerStudioModalProps {
  open: boolean;
  page: PageBannerEditableFields | null;
  saving?: boolean;
  onClose: () => void;
  onSave: (
    patch: Partial<PageBannerEditableFields>
  ) =>
    | Promise<{ syncedToCloud?: boolean; error?: string; requiresGoogleSignIn?: boolean } | void>
    | { syncedToCloud?: boolean; error?: string; requiresGoogleSignIn?: boolean }
    | void;
  onNotify?: (msg: string) => void;
}

type BannerTab = 'photo' | 'style' | 'copy';

const DISPLAY_FONT_OPTIONS: DisplayFontOption[] = [
  'Playfair Display',
  'Fraunces',
  'Cormorant Garamond',
  'Bodoni Moda',
  'Outfit',
  'Bricolage Grotesque',
];

const BANNER_HEIGHT_OPTIONS: Array<{
  id: 'compact' | 'standard' | 'tall';
  label: string;
  desc: string;
  previewClass: string;
}> = [
  { id: 'compact', label: 'Compact', desc: '190px sleek strip', previewClass: 'min-h-[150px] py-6' },
  { id: 'standard', label: 'Standard', desc: '250px balanced hero', previewClass: 'min-h-[195px] py-8' },
  { id: 'tall', label: 'Grand', desc: '340px showcase banner', previewClass: 'min-h-[245px] py-11' },
];

export const PageBannerStudioModal: React.FC<PageBannerStudioModalProps> = ({
  open,
  page,
  saving = false,
  onClose,
  onSave,
  onNotify,
}) => {
  const { firebaseUser, isEmailVerified, signInWithGoogle, authActionLoading } = useAuth();
  const needsGoogleCloudAuth = !firebaseUser || !isEmailVerified;
  const [draft, setDraft] = useState<PageBannerEditableFields | null>(page);
  const [activeTab, setActiveTab] = useState<BannerTab>('photo');
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [confirmRemovePhoto, setConfirmRemovePhoto] = useState(false);
  const [showAddMorePanel, setShowAddMorePanel] = useState(false);
  const [uploadingExtra, setUploadingExtra] = useState(false);
  const [isDraggingExtra, setIsDraggingExtra] = useState(false);
  const [confirmRemoveExtraIdx, setConfirmRemoveExtraIdx] = useState<number | null>(null);
  const [previewSlideIdx, setPreviewSlideIdx] = useState(0);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [previewInfoNote, setPreviewInfoNote] = useState<string | null>(null);
  const [savedToCloudBadge, setSavedToCloudBadge] = useState(false);
  const originalBannerUrlRef = useRef('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const extraFileInputRef = useRef<HTMLInputElement | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current && page) {
      const initialBannerUrl = (page.bannerImageUrl || '').trim();
      originalBannerUrlRef.current = initialBannerUrl;
      setDraft({
        ...page,
        additionalBannerUrls: Array.isArray(page.additionalBannerUrls)
          ? page.additionalBannerUrls.filter(Boolean)
          : [],
        bannerHeight: page.bannerHeight || 'standard',
        bannerOverlayOpacity: Number.isFinite(Number(page.bannerOverlayOpacity))
          ? Math.max(10, Math.min(90, Number(page.bannerOverlayOpacity)))
          : 42,
      });
      setActiveTab('photo');
      setUploadError(null);
      setIsDragging(false);
      setCopiedUrl(false);
      setConfirmRemovePhoto(false);
      setShowAddMorePanel(false);
      setConfirmRemoveExtraIdx(null);
      setPreviewSlideIdx(0);
      setSaveError(null);
      setPreviewInfoNote(null);
      setSavedToCloudBadge(false);
    }
    wasOpenRef.current = open;
  }, [open, page]);

  const previewSlides = useMemo(() => {
    if (!draft) return [];
    const list = [
      (draft.bannerImageUrl || '').trim(),
      ...(draft.additionalBannerUrls || []).map((u) => (u || '').trim()),
    ].filter(Boolean);
    return Array.from(new Set(list));
  }, [draft?.bannerImageUrl, draft?.additionalBannerUrls]);

  useEffect(() => {
    if (!open || previewSlides.length <= 1) return;
    const t = window.setInterval(() => {
      setPreviewSlideIdx((prev) => (prev + 1) % previewSlides.length);
    }, 4500);
    return () => window.clearInterval(t);
  }, [open, previewSlides.length]);

  if (!open || !draft) return null;

  const update = (patch: Partial<PageBannerEditableFields>) => {
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const processBannerFile = async (file: File) => {
    setUploading(true);
    setUploadError(null);
    setSaveError(null);
    setPreviewInfoNote(null);
    setSavedToCloudBadge(false);
    try {
      const prevUrl = (draft.bannerImageUrl || '').trim();
      const cloudUrl = stripImageCacheBustParam(
        await uploadCatalogueMediaFile(file, 'pages', {
          forceFreshUpload: true,
          sectionTitle: 'Page Banner & Header Studio',
          itemTitle: draft.title || draft.categoryLabel || 'Page Banner',
        })
      );
      if (prevUrl && prevUrl !== cloudUrl) {
        forgetImageCacheVersion(prevUrl);
      }
      bumpImageCacheVersion(cloudUrl, Date.now());
      update({ bannerImageUrl: cloudUrl, showBanner: true });
      setConfirmRemovePhoto(false);
      const displayInfo = extractCloudAssetDisplayInfo(cloudUrl, {
        sectionTitle: 'Page Banner & Header Studio',
        itemTitle: draft.title || draft.categoryLabel || 'Page Banner',
      });
      onNotify?.(`Uploaded as ${displayInfo.fileName} in ${displayInfo.folderPath} ✓ — click Save & Publish`);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Banner upload failed — verify ImageKit settings.';
      setUploadError(msg);
      onNotify?.(msg);
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processBannerFile(file);
  };

  const heightMeta =
    BANNER_HEIGHT_OPTIONS.find((h) => h.id === draft.bannerHeight) || BANNER_HEIGHT_OPTIONS[1];

  const overlayFactor = Math.max(0.1, Math.min(0.9, draft.bannerOverlayOpacity / 100));
  const horizontalScrim = `linear-gradient(90deg, rgba(22,10,7,${Math.min(0.9, overlayFactor * 1.15).toFixed(2)}) 0%, rgba(22,10,7,${(overlayFactor * 0.52).toFixed(2)}) 48%, rgba(22,10,7,${(overlayFactor * 0.08).toFixed(2)}) 100%)`;
  const verticalScrim = `linear-gradient(0deg, rgba(22,10,7,${(overlayFactor * 0.62).toFixed(2)}) 0%, rgba(22,10,7,0) 58%, rgba(22,10,7,${(overlayFactor * 0.14).toFixed(2)}) 100%)`;

  const bannerUrlValue = (draft.bannerImageUrl || '').trim();
  const isCloudUrl = bannerUrlValue.startsWith('https://');
  const extraBanners = draft.additionalBannerUrls || [];
  const originalBannerUrl = originalBannerUrlRef.current;
  const hasPhotoChange = bannerUrlValue !== originalBannerUrl;
  const processExtraBannerFile = async (file: File) => {
    if (extraBanners.length >= 12) {
      setUploadError('Maximum 12 additional banners allowed per page.');
      return;
    }
    setUploadingExtra(true);
    setUploadError(null);
    setSaveError(null);
    setPreviewInfoNote(null);
    setSavedToCloudBadge(false);
    try {
      const cloudUrl = stripImageCacheBustParam(
        await uploadCatalogueMediaFile(file, 'pages', {
          forceFreshUpload: true,
          sectionTitle: 'Page Banner & Header Studio',
          itemTitle: `${draft.title || draft.categoryLabel || 'Page Banner'} Slide ${extraBanners.length + 2}`,
        })
      );
      bumpImageCacheVersion(cloudUrl, Date.now());
      const next = Array.from(new Set([...extraBanners, cloudUrl])).slice(0, 12);
      update({ additionalBannerUrls: next, showBanner: true });
      const extraInfo = extractCloudAssetDisplayInfo(cloudUrl, {
        sectionTitle: 'Page Banner & Header Studio',
        itemTitle: `${draft.title || 'Page Banner'} Slide ${extraBanners.length + 2}`,
      });
      onNotify?.(`Added ${extraInfo.fileName} to ${extraInfo.folderPath} ✓`);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Extra banner upload failed — verify ImageKit settings.';
      setUploadError(msg);
      onNotify?.(msg);
    } finally {
      setUploadingExtra(false);
    }
  };
  const cloudProviderLabel = bannerUrlValue.includes('ik.imagekit.io')
    ? 'ImageKit Cloud (HTTPS)'
    : bannerUrlValue.includes('cloudinary.com')
      ? 'Cloudinary Cloud (HTTPS)'
      : bannerUrlValue.includes('r2.dev') || bannerUrlValue.includes('cloudflare')
        ? 'Cloudflare R2 (HTTPS)'
        : isCloudUrl
          ? 'Cloud HTTPS URL'
          : 'Built-in Preset / Local Asset';

  const handleCopyUrl = async () => {
    if (!bannerUrlValue) return;
    try {
      await navigator.clipboard.writeText(bannerUrlValue);
      setCopiedUrl(true);
      onNotify?.('Banner URL copied ✓');
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = bannerUrlValue;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setPreviewInfoNote(null);
    setSavedToCloudBadge(false);
    const signedInBeforeSave = Boolean(auth.currentUser);
    try {
      const result = await onSave({
        title: draft.title.trim() || page?.title || 'Catalogue Page',
        subtitle: draft.subtitle.trim(),
        categoryLabel: draft.categoryLabel.trim() || 'MASTER CATALOGUE',
        customHeaderNote: draft.customHeaderNote.trim(),
        showBrandLogo: draft.showBrandLogo,
        showBanner: draft.showBanner,
        bannerImageUrl: stripImageCacheBustParam(draft.bannerImageUrl || ''),
        additionalBannerUrls: (draft.additionalBannerUrls || [])
          .map((u) => stripImageCacheBustParam(u))
          .filter(Boolean),
        bannerHeight: draft.bannerHeight,
        bannerOverlayOpacity: draft.bannerOverlayOpacity,
        primaryColor: draft.primaryColor,
        bgColor: draft.bgColor,
        displayFont: draft.displayFont,
      });
      if (
        !signedInBeforeSave ||
        (result && typeof result === 'object' && result.requiresGoogleSignIn === true)
      ) {
        setPreviewInfoNote(LOCAL_PREVIEW_ONLY_MESSAGE);
        return;
      }
      if (result && typeof result === 'object' && result.syncedToCloud === false) {
        setSaveError(
          result.error
            ? `Failed to save to Cloud Firestore: ${result.error}`
            : 'Saved locally only — Cloud Firestore sync failed. Please check permissions and retry.'
        );
        return;
      }
      setSavedToCloudBadge(true);
    } catch (err) {
      if (!signedInBeforeSave) {
        setPreviewInfoNote(LOCAL_PREVIEW_ONLY_MESSAGE);
        return;
      }
      setSaveError(
        err instanceof Error
          ? `Failed to save to Cloud Firestore: ${err.message}`
          : 'Failed to save banner to Cloud Firestore. Please try again.'
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-5 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="page-banner-studio-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-4xl rounded-3xl bg-[#FFFDF9] border border-[#D7C2B9] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-[#FFF8F0] border-b border-[#D7C2B9] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#A5374F] block">
              Page Banner &amp; Header Studio
            </span>
            <h2
              id="page-banner-studio-title"
              className="font-headline text-lg sm:text-xl font-bold text-[#411902] truncate"
            >
              Edit Banner — {draft.title || 'Collection Page'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full border border-[#D7C2B9] bg-white hover:bg-[#F3E5D5] flex items-center justify-center text-[#411902] cursor-pointer shrink-0"
            aria-label="Close banner editor"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5">
          {/* Live Interactive Banner Preview */}
          <div className="rounded-none overflow-hidden border border-[#D8B26E]/40 border-b-[#D8B26E]/50 shadow-lg">
            {draft.showBanner ? (
              <div
                className={`relative px-6 sm:px-8 flex items-end overflow-hidden transition-all group ${heightMeta.previewClass}`}
              >
                {previewSlides.length > 0 &&
                  previewSlides.map((slideUrl, sIdx) => {
                    const isCurrent = sIdx === previewSlideIdx % previewSlides.length;
                    const versionedSlideUrl = resolveVersionedImageUrl(slideUrl);
                    return (
                      <img
                        key={`${versionedSlideUrl}-${sIdx}`}
                        src={versionedSlideUrl}
                        alt={draft.title}
                        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ease-in-out animate-[kenBurns_18s_ease-in-out_infinite_alternate] motion-reduce:animate-none will-change-transform ${
                          isCurrent ? 'opacity-100' : 'opacity-0 pointer-events-none'
                        }`}
                      />
                    );
                  })}
                {previewSlides.length === 0 && (
                  <div
                    className="absolute inset-0"
                    style={{
                      background: `linear-gradient(135deg, ${draft.primaryColor} 0%, #160A07 100%)`,
                    }}
                  />
                )}
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{ background: horizontalScrim }}
                />
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{ background: verticalScrim }}
                />
                <div className="absolute -left-16 -bottom-12 w-72 h-52 rounded-full bg-[#D8B26E]/15 blur-2xl pointer-events-none" />
                <span className="absolute top-3 right-3 px-2.5 py-1 rounded-xl bg-black/45 backdrop-blur-md border border-[#D8B26E]/50 text-[#FAF3E8] text-[10px] font-semibold shadow-md">
                  Live Preview · {heightMeta.label} · {draft.bannerOverlayOpacity}% Overlay
                  {previewSlides.length > 1 ? ` · ${previewSlides.length} Slides` : ''}
                </span>
                {previewSlides.length > 1 && (
                  <div className="absolute bottom-3 right-4 z-20 flex items-center gap-1.5">
                    {previewSlides.map((_, dotIdx) => {
                      const active = dotIdx === previewSlideIdx % previewSlides.length;
                      return (
                        <button
                          key={dotIdx}
                          type="button"
                          onClick={() => setPreviewSlideIdx(dotIdx)}
                          aria-label={`Preview slide ${dotIdx + 1}`}
                          className={`h-1.5 rounded-full transition-all cursor-pointer ${
                            active ? 'w-5 bg-[#F3D79B]' : 'w-1.5 bg-white/50 hover:bg-white/80'
                          }`}
                        />
                      );
                    })}
                  </div>
                )}
                <div className="relative z-10 max-w-2xl text-white">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-black/35 backdrop-blur-xs border border-[#D8B26E]/35 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#F3D79B] drop-shadow-xs mb-2">
                    <PageIconDisplay icon={draft.icon} sizePx={Math.min(16, draft.iconSizePx || 14)} />
                    <span>{draft.categoryLabel || 'MASTER CATALOGUE'}</span>
                  </div>
                  <h3
                    className="text-2xl sm:text-3xl font-bold leading-tight text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.6)]"
                    style={{ fontFamily: `"${draft.displayFont}", serif` }}
                  >
                    {draft.title || 'Page Title'}
                  </h3>
                  {draft.subtitle && (
                    <p className="text-xs sm:text-sm text-[#FAF3E8]/90 mt-1.5 line-clamp-2 drop-shadow-[0_1px_4px_rgba(0,0,0,0.55)]">
                      {draft.subtitle}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div
                className="px-6 py-6 border-b"
                style={{ backgroundColor: draft.bgColor || '#FFF8F0' }}
              >
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 bg-amber-100 px-2 py-0.5 rounded">
                  Banner Photo Hidden — Clean Header Mode
                </span>
                <h3
                  className="text-2xl font-bold mt-2"
                  style={{
                    fontFamily: `"${draft.displayFont}", serif`,
                    color: draft.primaryColor,
                  }}
                >
                  {draft.title || 'Page Title'}
                </h3>
                {draft.subtitle && (
                  <p className="text-xs text-[#6E5B4F] mt-1">{draft.subtitle}</p>
                )}
              </div>
            )}
          </div>

          {/* Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-[#E8D8CC] pb-3">
            {[
              { id: 'photo' as const, label: 'Banner Photo', icon: ImagePlus },
              { id: 'style' as const, label: 'Size & Overlay', icon: Sliders },
              { id: 'copy' as const, label: 'Headline & Copy', icon: Type },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#411902] text-[#FFF8F0]'
                      : 'bg-white border border-[#D7C2B9] text-[#411902] hover:bg-[#FFF8F0]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* TAB 1: BANNER PHOTO */}
          {activeTab === 'photo' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#FFF8F0] border border-[#E8D8CC]">
                <div>
                  <span className="text-xs font-bold text-[#411902] block">Show Hero Banner</span>
                  <span className="text-[11px] text-[#6E5B4F]">
                    Turn off to show a clean minimal typography header instead.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={draft.showBanner}
                  onChange={(e) => update({ showBanner: e.target.checked })}
                  className="w-4 h-4 accent-[#411902] cursor-pointer"
                />
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                onChange={handleFileChange}
                className="hidden"
              />

              <div
                onDragEnter={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDragging(true);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!isDragging) setIsDragging(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
                  setIsDragging(false);
                }}
                onDrop={async (e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDragging(false);
                  const file = e.dataTransfer?.files?.[0];
                  if (file) await processBannerFile(file);
                }}
                onClick={() => !uploading && fileInputRef.current?.click()}
                className={`rounded-2xl border-2 border-dashed p-5 text-center transition-all cursor-pointer ${
                  isDragging
                    ? 'border-[#A5374F] bg-[#FDF3DC]/60 ring-2 ring-[#D8B26E]/40'
                    : 'border-[#D7C2B9] bg-[#FFF8F0]/60 hover:border-[#411902]'
                }`}
              >
                <UploadCloud className="w-7 h-7 mx-auto mb-1.5 text-[#A5374F]" />
                <p className="text-sm font-bold text-[#411902]">
                  {uploading
                    ? 'Uploading Banner to ImageKit Cloud...'
                    : isDragging
                      ? 'Drop Banner Photo Here!'
                      : 'Drag & Drop Banner Photo from PC (or Click to Browse)'}
                </p>
                <p className="text-[11px] text-[#6E5B4F] mt-1">
                  Recommended: 1600×520 px wide · Uploads directly to ImageKit Cloud (HTTPS URL saved — never Base64)
                </p>
              </div>

              {uploadError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-800">
                  {uploadError}
                </div>
              )}

              {bannerUrlValue ? (
                <div className="rounded-xl border border-[#D8B26E]/60 bg-[#FFF8F0] p-3 space-y-2.5">
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-3">
                    <div className="w-24 h-14 rounded-lg overflow-hidden border border-[#D7C2B9] shrink-0 bg-stone-100">
                      <img
                        src={resolveVersionedImageUrl(bannerUrlValue)}
                        alt="Active banner"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      {(() => {
                        const assetInfo = extractCloudAssetDisplayInfo(bannerUrlValue, {
                          sectionTitle: 'Page Banner & Header Studio',
                          itemTitle: draft.title || draft.categoryLabel || 'Page Banner',
                        });
                        return (
                          <>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  isCloudUrl
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {isCloudUrl ? <Check className="w-3 h-3" /> : null}
                                {cloudProviderLabel}
                              </span>
                              <span className="text-[10px] text-[#6E5B4F]">
                                Active Banner Image
                              </span>
                            </div>
                            <p
                              className="font-mono text-[11px] font-semibold text-[#411902] truncate"
                              title={assetInfo.fileName}
                            >
                              {assetInfo.fileName}
                            </p>
                            <p
                              className="font-mono text-[10px] text-[#6E5B4F] truncate"
                              title={assetInfo.fullPath}
                            >
                              Folder: {assetInfo.folderPath}
                            </p>
                          </>
                        );
                      })()}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={handleCopyUrl}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D7C2B9] bg-white hover:bg-[#FDF3DC] text-[11px] font-semibold text-[#411902] cursor-pointer"
                      >
                        {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedUrl ? 'Copied' : 'Copy URL'}
                      </button>
                      {hasPhotoChange && originalBannerUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            update({ bannerImageUrl: originalBannerUrl, showBanner: true });
                            setConfirmRemovePhoto(false);
                            onNotify?.('Reverted to previous banner photo');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D7C2B9] bg-white hover:bg-[#F3E5D5] text-[11px] font-semibold text-[#411902] cursor-pointer"
                          title="Undo unsaved photo change"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Undo
                        </button>
                      )}
                      {!confirmRemovePhoto && (
                        <button
                          type="button"
                          onClick={() => setConfirmRemovePhoto(true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 text-[11px] font-semibold cursor-pointer"
                          title="Remove only this active banner photo"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                  {confirmRemovePhoto && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-rose-50 border border-rose-200 px-3 py-2">
                      <span className="text-[11px] font-medium text-rose-900">
                        Remove only this main banner photo? Your additional slides stay untouched and the hero banner stays enabled.
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmRemovePhoto(false)}
                          className="px-2.5 py-1 rounded-md border border-[#D7C2B9] bg-white hover:bg-[#F3E5D5] text-[11px] font-semibold text-[#411902] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            update({ bannerImageUrl: '', showBanner: true });
                            setConfirmRemovePhoto(false);
                            onNotify?.('Main banner photo cleared — click Save & Publish to apply.');
                          }}
                          className="px-2.5 py-1 rounded-md bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Confirm Remove
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
              {hasPhotoChange && originalBannerUrl && !bannerUrlValue && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-amber-900 font-medium">
                    Active banner photo removed (not saved yet). Upload a new image above or restore the previous one.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      update({ bannerImageUrl: originalBannerUrl, showBanner: true });
                      onNotify?.('Previous banner photo restored');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-300 bg-white hover:bg-amber-100 text-[11px] font-semibold text-amber-900 cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Undo Photo Change
                  </button>
                </div>
              )}

              <ImageUrlInputBar
                compact
                label="Or Paste Cloud Banner URL (ImageKit / Cloudinary / Cloudflare R2)"
                placeholder="https://ik.imagekit.io/..."
                initialValue={
                  draft.bannerImageUrl && !draft.bannerImageUrl.startsWith('data:')
                    ? draft.bannerImageUrl
                    : ''
                }
                onApply={(url, provider) => {
                  const cleanUrl = stripImageCacheBustParam(url);
                  bumpImageCacheVersion(cleanUrl);
                  update({ bannerImageUrl: cleanUrl, showBanner: true });
                  setUploadError(null);
                  setConfirmRemovePhoto(false);
                  onNotify?.(`Banner URL applied (${provider})`);
                }}
                onError={(msg) => setUploadError(msg)}
              />

              {/* Additional Banners (+ Add More Banner) — Runs as Hero Banner Slideshow */}
              <div className="rounded-xl border border-[#E8D8CC] bg-[#FFF8F0]/60 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-[#411902] block">
                      Additional Hero Banners ({extraBanners.length})
                    </span>
                    <span className="text-[10.5px] text-[#6E5B4F] block">
                      Every banner you add here runs automatically on this page&apos;s Hero Banner slideshow and can be deleted individually.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddMorePanel((prev) => !prev)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer shrink-0 transition-colors ${
                      showAddMorePanel
                        ? 'bg-[#411902] text-white'
                        : 'bg-white border border-[#D8B26E] text-[#411902] hover:bg-[#FDF3DC]'
                    }`}
                  >
                    {showAddMorePanel ? (
                      <>
                        <X className="w-3.5 h-3.5" /> Close
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" /> Add More Banner
                      </>
                    )}
                  </button>
                </div>

                {showAddMorePanel && (
                  <div className="p-3 rounded-xl border border-[#D8B26E] bg-white space-y-2.5">
                    <input
                      ref={extraFileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        await processExtraBannerFile(file);
                      }}
                      className="hidden"
                    />
                    <div
                      onDragEnter={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setIsDraggingExtra(true);
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (!isDraggingExtra) setIsDraggingExtra(true);
                      }}
                      onDragLeave={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
                        setIsDraggingExtra(false);
                      }}
                      onDrop={async (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setIsDraggingExtra(false);
                        const file = e.dataTransfer?.files?.[0];
                        if (file) await processExtraBannerFile(file);
                      }}
                      onClick={() => !uploadingExtra && extraFileInputRef.current?.click()}
                      className={`rounded-xl border-2 border-dashed p-3.5 text-center cursor-pointer transition-colors ${
                        isDraggingExtra
                          ? 'border-[#A5374F] bg-[#FDF3DC]'
                          : 'border-[#D7C2B9] bg-[#FFF8F0]/60 hover:border-[#411902]'
                      }`}
                    >
                      <UploadCloud className="w-5 h-5 mx-auto mb-1 text-[#A5374F]" />
                      <p className="text-xs font-bold text-[#411902]">
                        {uploadingExtra
                          ? 'Uploading Extra Banner to ImageKit Cloud...'
                          : 'Drag & Drop Extra Banner (or Click to Browse)'}
                      </p>
                      <p className="text-[10.5px] text-[#6E5B4F]">
                        Uploads directly to ImageKit Cloud and joins the Hero Banner slideshow.
                      </p>
                    </div>
                    <ImageUrlInputBar
                      compact
                      placeholder="Or paste extra banner Cloud URL..."
                      initialValue=""
                      onApply={(url, provider) => {
                        if (extraBanners.length >= 12) {
                          setUploadError('Maximum 12 additional banners allowed per page.');
                          return;
                        }
                        const cleanUrl = stripImageCacheBustParam(url);
                        bumpImageCacheVersion(cleanUrl);
                        const next = Array.from(new Set([...extraBanners, cleanUrl])).slice(0, 12);
                        update({ additionalBannerUrls: next, showBanner: true });
                        setUploadError(null);
                        onNotify?.(`Extra banner added (${provider})`);
                      }}
                      onError={(msg) => setUploadError(msg)}
                    />
                  </div>
                )}

                {extraBanners.length === 0 ? (
                  <p className="text-[11px] text-[#6E5B4F] text-center py-2 border border-dashed border-[#D7C2B9] rounded-xl bg-white/60">
                    No extra banners added yet. Click <strong>Add More Banner</strong> to run multiple slides on your Hero Banner.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {extraBanners.map((extraUrl, idx) => (
                      <div
                        key={`${extraUrl}-${idx}`}
                        className="rounded-xl border border-[#D7C2B9] bg-white overflow-hidden"
                      >
                        <div className="relative aspect-[16/6] w-full bg-stone-100">
                          <img
                            src={resolveVersionedImageUrl(extraUrl)}
                            alt={`Extra banner ${idx + 2}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover block"
                          />
                          <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-[#411902]/80 text-[#FAF3E8] text-[9.5px] font-bold">
                            Slide #{idx + 2}
                          </span>
                        </div>
                        <div className="px-2.5 py-2 flex items-center justify-between gap-2 bg-[#FFF8F0]/60 border-t border-[#E8D8CC]">
                          <button
                            type="button"
                            onClick={() => {
                              const currentMain = (draft.bannerImageUrl || '').trim();
                              const remaining = extraBanners.filter((_, i) => i !== idx);
                              const nextExtra =
                                currentMain && currentMain !== extraUrl
                                  ? Array.from(new Set([currentMain, ...remaining])).slice(0, 12)
                                  : remaining;
                              update({
                                bannerImageUrl: extraUrl,
                                additionalBannerUrls: nextExtra,
                                showBanner: true,
                              });
                              setConfirmRemoveExtraIdx(null);
                              setPreviewSlideIdx(0);
                              onNotify?.('Promoted to Main Hero Banner');
                            }}
                            className="px-2.5 py-1 rounded-md border border-[#D8B26E] bg-white hover:bg-[#FDF3DC] text-[#411902] text-[10.5px] font-semibold cursor-pointer"
                          >
                            Set as Main
                          </button>
                          {confirmRemoveExtraIdx === idx ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setConfirmRemoveExtraIdx(null)}
                                className="px-2 py-1 rounded-md border border-[#D7C2B9] bg-white text-[10px] font-semibold text-[#411902] cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  update({
                                    additionalBannerUrls: extraBanners.filter((_, i) => i !== idx),
                                  });
                                  setConfirmRemoveExtraIdx(null);
                                  onNotify?.(`Slide #${idx + 2} deleted — click Save & Publish.`);
                                }}
                                className="px-2 py-1 rounded-md bg-rose-700 hover:bg-rose-800 text-white text-[10px] font-semibold cursor-pointer"
                              >
                                Confirm
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveExtraIdx(idx)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-[10.5px] font-semibold cursor-pointer"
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
          )}

          {/* TAB 2: SIZE & OVERLAY */}
          {activeTab === 'style' && (
            <div className="space-y-4">
              <div>
                <span className="block text-xs font-bold text-[#411902] mb-2">
                  Banner Height
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {BANNER_HEIGHT_OPTIONS.map((h) => {
                    const active = draft.bannerHeight === h.id;
                    return (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => update({ bannerHeight: h.id })}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'border-[#411902] bg-[#FFF8F0] ring-1 ring-[#411902]'
                            : 'border-[#D7C2B9] bg-white hover:border-[#D8B26E]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold text-[#411902]">{h.label}</span>
                          {active && <Check className="w-4 h-4 text-[#411902]" />}
                        </div>
                        <span className="text-[11px] text-[#6E5B4F] block mt-0.5">{h.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#FFF8F0] border border-[#E8D8CC] space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-[#411902]">
                  <span>Dark Overlay Opacity (lower = brighter photo)</span>
                  <span className="font-mono tabular-nums">{draft.bannerOverlayOpacity}%</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={90}
                  step={1}
                  value={draft.bannerOverlayOpacity}
                  onChange={(e) => update({ bannerOverlayOpacity: Number(e.target.value) })}
                  className="w-full accent-[#411902] cursor-pointer"
                />
                <p className="text-[11px] text-[#6E5B4F]">
                  Slide left (20%–40%) for a brighter, clearer photo; slide right (60%–85%) for deeper espresso contrast.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-white border border-[#D7C2B9] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Palette className="w-4 h-4 text-[#411902]" />
                    <div>
                      <span className="text-xs font-bold text-[#411902] block">Primary Brand Ink</span>
                      <span className="text-[10px] font-mono text-[#6E5B4F]">{draft.primaryColor}</span>
                    </div>
                  </div>
                  <input
                    type="color"
                    value={draft.primaryColor}
                    onChange={(e) => update({ primaryColor: e.target.value })}
                    className="w-10 h-8 rounded border border-[#D7C2B9] cursor-pointer"
                  />
                </div>
                <div className="p-3 rounded-xl bg-white border border-[#D7C2B9] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <LayoutTemplate className="w-4 h-4 text-[#411902]" />
                    <div>
                      <span className="text-xs font-bold text-[#411902] block">Page Canvas Color</span>
                      <span className="text-[10px] font-mono text-[#6E5B4F]">{draft.bgColor}</span>
                    </div>
                  </div>
                  <input
                    type="color"
                    value={draft.bgColor}
                    onChange={(e) => update({ bgColor: e.target.value })}
                    className="w-10 h-8 rounded border border-[#D7C2B9] cursor-pointer"
                  />
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#FFF8F0] border border-[#E8D8CC] cursor-pointer">
                <div>
                  <span className="text-xs font-bold text-[#411902] block">
                    Show Brand Logo Top Bar
                  </span>
                  <span className="text-[11px] text-[#6E5B4F]">
                    Shows One More Scoop logo &amp; header note above the banner.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={draft.showBrandLogo}
                  onChange={(e) => update({ showBrandLogo: e.target.checked })}
                  className="w-4 h-4 accent-[#411902]"
                />
              </label>
            </div>
          )}

          {/* TAB 3: HEADLINE & COPY */}
          {activeTab === 'copy' && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#411902] mb-1">
                    Eyebrow / Category Tag
                  </label>
                  <input
                    type="text"
                    value={draft.categoryLabel}
                    onChange={(e) => update({ categoryLabel: e.target.value })}
                    placeholder="e.g. INFRASTRUCTURE & LOGISTICS"
                    className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#411902] mb-1">
                    Top Header Note
                  </label>
                  <input
                    type="text"
                    value={draft.customHeaderNote}
                    onChange={(e) => update({ customHeaderNote: e.target.value })}
                    placeholder="e.g. F • MASTER CATALOGUE"
                    className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#411902] mb-1">
                  Banner Headline Title *
                </label>
                <input
                  type="text"
                  required
                  value={draft.title}
                  onChange={(e) => update({ title: e.target.value })}
                  placeholder="Tent, Pandal & Event Infrastructure"
                  className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-sm font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#411902] mb-1">
                  Banner Subtitle / Description
                </label>
                <textarea
                  rows={3}
                  value={draft.subtitle}
                  onChange={(e) => update({ subtitle: e.target.value })}
                  placeholder="Describe what customers can book from this collection..."
                  className="w-full min-h-[84px] resize-y px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-sm leading-relaxed"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#411902] mb-1">
                  Display Headline Font
                </label>
                <select
                  value={draft.displayFont}
                  onChange={(e) => update({ displayFont: e.target.value as DisplayFontOption })}
                  className="w-full px-3 py-2 rounded-lg border border-[#D7C2B9] bg-white text-sm"
                >
                  {DISPLAY_FONT_OPTIONS.map((font) => (
                    <option key={font} value={font}>
                      {font}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-[#FFF8F0] border-t border-[#D7C2B9] space-y-2.5 shrink-0">
          {needsGoogleCloudAuth && (
            <div
              role="alert"
              className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2"
            >
              <div className="min-w-0 flex-1 leading-relaxed">
                <strong className="font-bold">Local session detected:</strong>{' '}
                Cloud Firestore requires a verified Google Sign-In (
                <span className="font-mono text-[11px]">alibrary.in@gmail.com</span> or{' '}
                <span className="font-mono text-[11px]">hashcracker444@gmail.com</span>
                ) to publish banners. If AI Studio&apos;s preview iframe blocks the Google popup, open this app in a full browser tab to sign in.
              </div>
              <button
                type="button"
                disabled={authActionLoading}
                onClick={() => {
                  void signInWithGoogle();
                }}
                className="shrink-0 px-3 py-1.5 rounded-lg bg-[#411902] hover:bg-[#5B2606] text-white text-[11px] font-semibold cursor-pointer disabled:opacity-60"
              >
                {authActionLoading ? 'Opening...' : 'Sign in with Google'}
              </button>
            </div>
          )}
          {previewInfoNote && (
            <div
              role="status"
              className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-950 leading-relaxed"
            >
              {previewInfoNote}
            </div>
          )}
          {saveError && (
            <div
              role="alert"
              className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800"
            >
              {saveError}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {savedToCloudBadge ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-300 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                  <Check className="w-3 h-3" />
                  Saved to Cloud ✓
                </span>
              ) : (
                <span className="text-[11px] text-[#6E5B4F]">
                  Changes sync to both Admin preview &amp; Live Storefront.
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-[#D7C2B9] bg-white text-xs font-semibold text-[#411902] hover:bg-[#F3E5D5] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || uploading}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#411902] hover:bg-[#5B2606] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Save & Publish Banner'}
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};
