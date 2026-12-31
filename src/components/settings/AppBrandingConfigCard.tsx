import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  CloudUpload,
  Download,
  FolderOpen,
  ImagePlus,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  Smartphone,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { CentralMediaUploadDrawer } from '../media/CentralMediaUploadDrawer';
import { useOms } from '../../context/OmsContext';
import type { AppBrandingConfig, CloudStorageProviderId } from '../../types/oms';
import {
  DEFAULT_APP_BRANDING,
  DEFAULT_APP_ICON_192,
  DEFAULT_APP_ICON_MASKABLE_512,
  DEFAULT_APP_ICON_URL,
  DEFAULT_APPLE_TOUCH_ICON,
  generatePwaIconSizesFromSource,
  type GeneratedPwaIconAsset,
  resolveAppBranding,
  syncDynamicPwaHeadAndManifest,
} from '../../utils/appBranding';
import {
  fetchCloudProviderStatus,
  uploadFileToCloudProvider,
} from '../../utils/cloudMediaRouter';

type IconSlotTarget = 'primary' | 'squircle' | 'circle';

const isPermanentHttpOrRootUrl = (url?: string): boolean => {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed || /^(data|blob):/i.test(trimmed)) return false;
  return trimmed.startsWith('/') || /^https?:\/\//i.test(trimmed);
};

const isAllFourHttpsLive = (b: AppBrandingConfig): boolean => {
  return (
    Boolean(b.icon192Url && /^https:\/\//i.test(b.icon192Url)) &&
    Boolean(b.icon512Url && /^https:\/\//i.test(b.icon512Url)) &&
    Boolean(b.iconMaskable512Url && /^https:\/\//i.test(b.iconMaskable512Url)) &&
    Boolean(b.appleTouchIconUrl && /^https:\/\//i.test(b.appleTouchIconUrl))
  );
};

const buildSourceSignature = (primarySrc: string, circleSrc: string): string =>
  JSON.stringify({ primary: primarySrc.trim(), circle: circleSrc.trim() });

export const AppBrandingConfigCard: React.FC = () => {
  const { settings, updateSettings, showToast } = useOms();
  const current = resolveAppBranding(settings);

  const [appName, setAppName] = useState(current.appName);
  const [appTagline, setAppTagline] = useState(current.appTagline);
  const [appIconUrl, setAppIconUrl] = useState(current.appIconUrl);
  const [icon192Url, setIcon192Url] = useState(current.icon192Url || '');
  const [icon512Url, setIcon512Url] = useState(current.icon512Url || '');
  const [maskable512Url, setMaskable512Url] = useState(current.iconMaskable512Url || '');
  const [appleTouchUrl, setAppleTouchUrl] = useState(current.appleTouchIconUrl || '');
  // Dedicated explicit per-shape URLs persisted in Firestore (workspaceModules/settings.appBranding)
  const [iosSquircleUrl, setIosSquircleUrl] = useState(current.iosSquircleIconUrl || '');
  const [androidCircleUrl, setAndroidCircleUrl] = useState(current.androidCircleIconUrl || '');
  const [showHomeDownloadBanner, setShowHomeDownloadBanner] = useState(
    current.showHomeDownloadBanner
  );

  const [uploadingSlot, setUploadingSlot] = useState<IconSlotTarget | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadStatus, setUploadStatus] = useState('');
  const [generating, setGenerating] = useState(false);
  const [publishingPack, setPublishingPack] = useState(false);
  const [generatedAssets, setGeneratedAssets] = useState<GeneratedPwaIconAsset[]>([]);
  const [generatedSignature, setGeneratedSignature] = useState('');
  const [all4SavedLive, setAll4SavedLive] = useState(() => isAllFourHttpsLive(current));
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [providerHint, setProviderHint] = useState<CloudStorageProviderId>('imagekit');
  const [libraryTarget, setLibraryTarget] = useState<IconSlotTarget | null>(null);

  const primaryFileInputRef = useRef<HTMLInputElement | null>(null);
  const squircleFileInputRef = useRef<HTMLInputElement | null>(null);
  const circleFileInputRef = useRef<HTMLInputElement | null>(null);
  // Holds any locally selected File whose immediate upload failed or was deferred so Save uploads it first
  const pendingFilesRef = useRef<Partial<Record<IconSlotTarget, File>>>({});
  const generatedAssetsRef = useRef<GeneratedPwaIconAsset[]>([]);

  const isUploading = uploadingSlot !== null;

  useEffect(() => {
    generatedAssetsRef.current = generatedAssets;
  }, [generatedAssets]);

  // Clean up generated preview object URLs on unmount
  useEffect(() => {
    return () => {
      generatedAssetsRef.current.forEach((a) => URL.revokeObjectURL(a.previewUrl));
    };
  }, []);

  // Keep form aligned if Firestore updates externally (never wipes explicit custom shape URLs)
  useEffect(() => {
    const resolved = resolveAppBranding(settings);
    setAppName(resolved.appName);
    setAppTagline(resolved.appTagline);
    setAppIconUrl(resolved.appIconUrl);
    setIcon192Url(resolved.icon192Url || '');
    setIcon512Url(resolved.icon512Url || '');
    setMaskable512Url(resolved.iconMaskable512Url || '');
    setAppleTouchUrl(resolved.appleTouchIconUrl || '');
    setIosSquircleUrl(resolved.iosSquircleIconUrl || '');
    setAndroidCircleUrl(resolved.androidCircleIconUrl || '');
    setShowHomeDownloadBanner(resolved.showHomeDownloadBanner);
    setAll4SavedLive(isAllFourHttpsLive(resolved));
  }, [settings.appBranding]);

  // Discover preferred configured media provider (ImageKit / Cloudinary)
  useEffect(() => {
    let active = true;
    fetchCloudProviderStatus()
      .then((res) => {
        if (!active || !res.providers) return;
        const preferred = settings.defaultMediaProvider;
        if (preferred && (preferred === 'imagekit' || preferred === 'cloudinary')) {
          const match = res.providers.find((p) => p.id === preferred && p.configured);
          if (match) {
            setProviderHint(match.id);
            return;
          }
        }
        const firstReady = res.providers.find(
          (p) => (p.id === 'imagekit' || p.id === 'cloudinary') && p.configured
        );
        if (firstReady) setProviderHint(firstReady.id);
      })
      .catch(() => {
        // Keep default fallback silently
      });
    return () => {
      active = false;
    };
  }, [settings.defaultMediaProvider]);

  const replaceGeneratedAssets = (assets: GeneratedPwaIconAsset[], signature: string) => {
    setGeneratedAssets((prev) => {
      prev.forEach((a) => URL.revokeObjectURL(a.previewUrl));
      return assets;
    });
    setGeneratedSignature(signature);
  };

  const clearGenerated = () => {
    replaceGeneratedAssets([], '');
  };

  const regeneratePack = async (
    primarySrc: File | string,
    circleSrc: File | string | undefined,
    signature: string,
    options?: { silent?: boolean }
  ): Promise<GeneratedPwaIconAsset[] | null> => {
    setGenerating(true);
    try {
      const assets = await generatePwaIconSizesFromSource(
        primarySrc,
        undefined,
        circleSrc
      );
      replaceGeneratedAssets(assets, signature);
      return assets;
    } catch (err) {
      if (!options?.silent) {
        setUploadError(
          err instanceof Error ? err.message : 'Could not generate the 4 PWA PNG sizes.'
        );
      }
      return null;
    } finally {
      setGenerating(false);
    }
  };

  const resolveUploadProvider = async (): Promise<CloudStorageProviderId> => {
    try {
      const status = await fetchCloudProviderStatus();
      const configured = status.providers.filter(
        (p) => (p.id === 'imagekit' || p.id === 'cloudinary') && p.configured
      );
      if (settings.defaultMediaProvider) {
        const match = configured.find((p) => p.id === settings.defaultMediaProvider);
        if (match) return match.id;
      }
      if (configured[0]) return configured[0].id;
    } catch {
      // fall through to hint
    }
    return providerHint;
  };

  const buildPersistedBranding = (params: {
    mainUrl: string;
    squircleUrl: string;
    circleUrl: string;
    next192?: string;
    next512?: string;
    nextMaskable?: string;
    nextApple?: string;
  }): AppBrandingConfig => {
    const finalMain = params.mainUrl.trim() || DEFAULT_APP_ICON_URL;
    const isCustomMain = finalMain !== DEFAULT_APP_ICON_URL;
    const cleanSquircle = params.squircleUrl.trim();
    const cleanCircle = params.circleUrl.trim();

    const resolved192 =
      (params.next192 && isPermanentHttpOrRootUrl(params.next192) ? params.next192.trim() : '') ||
      cleanSquircle ||
      (isCustomMain ? finalMain : DEFAULT_APP_ICON_192);
    const resolved512 =
      (params.next512 && isPermanentHttpOrRootUrl(params.next512) ? params.next512.trim() : '') ||
      cleanSquircle ||
      (isCustomMain ? finalMain : DEFAULT_APP_ICON_URL);
    const resolvedMaskable =
      (params.nextMaskable && isPermanentHttpOrRootUrl(params.nextMaskable)
        ? params.nextMaskable.trim()
        : '') ||
      cleanCircle ||
      (isCustomMain ? finalMain : DEFAULT_APP_ICON_MASKABLE_512);
    const resolvedApple =
      (params.nextApple && isPermanentHttpOrRootUrl(params.nextApple)
        ? params.nextApple.trim()
        : '') ||
      cleanSquircle ||
      (isCustomMain ? finalMain : DEFAULT_APPLE_TOUCH_ICON);

    // Explicitly store both iosSquircleIconUrl & androidCircleIconUrl (zero undefined keys for Firestore)
    return {
      appName: appName.trim().slice(0, 48) || DEFAULT_APP_BRANDING.appName,
      appTagline: appTagline.trim().slice(0, 180) || DEFAULT_APP_BRANDING.appTagline,
      appIconUrl: finalMain,
      iosSquircleIconUrl: cleanSquircle,
      androidCircleIconUrl: cleanCircle,
      icon192Url: resolved192,
      icon512Url: resolved512,
      iconMaskable512Url: resolvedMaskable,
      appleTouchIconUrl: resolvedApple,
      showHomeDownloadBanner,
      updatedAtIso: new Date().toISOString(),
    };
  };

  const uploadPendingLocalFiles = async (provider: CloudStorageProviderId) => {
    let nextMain = appIconUrl.trim();
    let nextSquircle = iosSquircleUrl.trim();
    let nextCircle = androidCircleUrl.trim();

    if (pendingFilesRef.current.primary && (!nextMain || /^(blob|data):/i.test(nextMain))) {
      setUploadStatus('Uploading main app icon to cloud...');
      const uploaded = await uploadFileToCloudProvider(pendingFilesRef.current.primary, {
        provider,
        category: 'app-branding',
        sectionTitle: 'App Branding & Icons',
        itemTitle: 'Main App Icon',
        forceFreshUpload: true,
      });
      nextMain = uploaded.publicUrl;
      delete pendingFilesRef.current.primary;
      setAppIconUrl(nextMain);
    }

    if (
      pendingFilesRef.current.squircle &&
      (!nextSquircle || /^(blob|data):/i.test(nextSquircle))
    ) {
      setUploadStatus('Uploading iOS Squircle icon to cloud...');
      const uploaded = await uploadFileToCloudProvider(pendingFilesRef.current.squircle, {
        provider,
        category: 'app-branding',
        sectionTitle: 'App Branding & Icons',
        itemTitle: 'iOS Squircle Icon',
        forceFreshUpload: true,
      });
      nextSquircle = uploaded.publicUrl;
      delete pendingFilesRef.current.squircle;
      setIosSquircleUrl(nextSquircle);
    }

    if (pendingFilesRef.current.circle && (!nextCircle || /^(blob|data):/i.test(nextCircle))) {
      setUploadStatus('Uploading Android Circle icon to cloud...');
      const uploaded = await uploadFileToCloudProvider(pendingFilesRef.current.circle, {
        provider,
        category: 'app-branding',
        sectionTitle: 'App Branding & Icons',
        itemTitle: 'Android Circle Icon',
        forceFreshUpload: true,
      });
      nextCircle = uploaded.publicUrl;
      delete pendingFilesRef.current.circle;
      setAndroidCircleUrl(nextCircle);
    }

    return { nextMain, nextSquircle, nextCircle };
  };

  const handleLibrarySelect = (url: string) => {
    const clean = url.trim();
    if (!clean) {
      setLibraryTarget(null);
      return;
    }
    setUploadError(null);
    setAll4SavedLive(false);

    const target = libraryTarget;
    setLibraryTarget(null);

    if (target === 'squircle') {
      delete pendingFilesRef.current.squircle;
      setIosSquircleUrl(clean);
      setIcon192Url('');
      setIcon512Url('');
      setAppleTouchUrl('');
      showToast('iOS Squircle icon selected — click Save App Branding or Upload All 4 & Activate');
      const sig = buildSourceSignature(clean, androidCircleUrl);
      if (generatedAssetsRef.current.length > 0) {
        void regeneratePack(clean, androidCircleUrl.trim() || undefined, sig, { silent: true });
      }
    } else if (target === 'circle') {
      delete pendingFilesRef.current.circle;
      setAndroidCircleUrl(clean);
      setMaskable512Url('');
      showToast('Android Circle icon selected — click Save App Branding or Upload All 4 & Activate');
      const primarySrc = (iosSquircleUrl || appIconUrl || DEFAULT_APP_ICON_URL).trim();
      const sig = buildSourceSignature(primarySrc, clean);
      // Immediately regenerate the 4-pack so icon-maskable-512.png thumbnail displays the circular icon
      void regeneratePack(primarySrc, clean, sig, { silent: true });
    } else if (target === 'primary') {
      delete pendingFilesRef.current.primary;
      setAppIconUrl(clean);
      setIcon192Url(clean);
      setIcon512Url(clean);
      showToast('Main App Icon selected — click Save App Branding or Upload All 4 & Activate');
      if (generatedAssetsRef.current.length > 0) {
        const primarySrc = (iosSquircleUrl || clean).trim();
        const sig = buildSourceSignature(primarySrc, androidCircleUrl);
        void regeneratePack(primarySrc, androidCircleUrl.trim() || undefined, sig, {
          silent: true,
        });
      }
    }
  };

  const handleDirectShapeUpload = async (
    slot: 'squircle' | 'circle',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) {
      setUploadError('Please upload a square PNG, JPG, or WebP image.');
      return;
    }

    setUploadError(null);
    setAll4SavedLive(false);
    pendingFilesRef.current[slot] = file;
    setUploadingSlot(slot);
    const label = slot === 'squircle' ? 'iOS Squircle' : 'Android Circle';
    setUploadStatus(`Uploading ${label} icon to cloud...`);

    try {
      const provider = await resolveUploadProvider();
      const uploaded = await uploadFileToCloudProvider(file, {
        provider,
        category: 'app-branding',
        sectionTitle: 'App Branding & Icons',
        itemTitle: `${label} Icon`,
        forceFreshUpload: true,
        onProgress: (pct, stage) => {
          setUploadStatus(`${label}: ${stage} (${pct}%)`);
        },
      });

      delete pendingFilesRef.current[slot];
      const nextUrl = uploaded.publicUrl;

      if (slot === 'squircle') {
        setIosSquircleUrl(nextUrl);
        setIcon192Url('');
        setIcon512Url('');
        setAppleTouchUrl('');
        if (generatedAssetsRef.current.length > 0) {
          const sig = buildSourceSignature(nextUrl, androidCircleUrl);
          void regeneratePack(nextUrl, androidCircleUrl.trim() || undefined, sig, {
            silent: true,
          });
        }
      } else {
        setAndroidCircleUrl(nextUrl);
        setMaskable512Url('');
        const primarySrc = (iosSquircleUrl || appIconUrl || DEFAULT_APP_ICON_URL).trim();
        const sig = buildSourceSignature(primarySrc, nextUrl);
        void regeneratePack(primarySrc, nextUrl, sig, { silent: true });
      }
      showToast(`${label} icon uploaded — click Save App Branding or Upload All 4 & Activate`);
    } catch (err) {
      // Keep the local File in pendingFilesRef so Save / Upload All 4 retries cloud upload automatically
      const localPreview = URL.createObjectURL(file);
      if (slot === 'squircle') {
        setIosSquircleUrl(localPreview);
        setIcon192Url('');
        setIcon512Url('');
        setAppleTouchUrl('');
      } else {
        setAndroidCircleUrl(localPreview);
        setMaskable512Url('');
      }
      setUploadError(
        err instanceof Error
          ? `${err.message} (Preview kept locally — clicking Save or Upload All 4 will retry uploading it to cloud.)`
          : `Could not upload ${label} icon yet. Clicking Save or Upload All 4 will retry uploading it to cloud.`
      );
    } finally {
      setUploadingSlot(null);
      setUploadStatus('');
    }
  };

  const handlePrimaryFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) {
      setUploadError('Please upload a square PNG, JPG, or WebP image.');
      return;
    }

    setUploadError(null);
    setAll4SavedLive(false);
    setGenerating(true);
    setUploadingSlot('primary');
    setUploadStatus('Generating 4 crisp PWA PNG sizes...');

    try {
      const circleSource =
        pendingFilesRef.current.circle || androidCircleUrl.trim() || undefined;
      // 1. Immediately generate all 4 spec-compliant sizes in the browser canvas (preserving custom Android Circle!)
      const assets = await generatePwaIconSizesFromSource(file, undefined, circleSource);
      replaceGeneratedAssets(assets, '');
      setGenerating(false);

      // 2. Upload primary 512x512 PNG via existing ImageKit / Cloudinary media router (zero Base64 in Firestore)
      const provider = await resolveUploadProvider();
      const icon512Asset = assets.find((a) => a.key === 'icon512');
      const uploadTarget = icon512Asset ? icon512Asset.file : file;

      const uploaded = await uploadFileToCloudProvider(uploadTarget, {
        provider,
        category: 'app-branding',
        sectionTitle: 'App Branding & Icons',
        itemTitle: 'Main App Icon 512',
        forceFreshUpload: true,
        onProgress: (pct, stage) => {
          setUploadStatus(`${stage} (${pct}%)`);
        },
      });

      delete pendingFilesRef.current.primary;
      setAppIconUrl(uploaded.publicUrl);
      setIcon512Url(uploaded.publicUrl);
      setIcon192Url(uploaded.publicUrl);
      setGeneratedSignature(
        buildSourceSignature(iosSquircleUrl || uploaded.publicUrl, androidCircleUrl)
      );
      showToast('App icon uploaded & 4 PNG sizes generated — click Upload All 4 & Activate or Save');
    } catch (err) {
      pendingFilesRef.current.primary = file;
      setUploadError(
        err instanceof Error ? err.message : 'Could not upload icon. You can also paste an HTTPS URL.'
      );
    } finally {
      setGenerating(false);
      setUploadingSlot(null);
      setUploadStatus('');
    }
  };

  const handleAutoGenerateFromCurrent = async () => {
    const primarySource =
      pendingFilesRef.current.squircle ||
      (iosSquircleUrl.trim() && !/^blob:/i.test(iosSquircleUrl.trim())
        ? iosSquircleUrl.trim()
        : '') ||
      pendingFilesRef.current.primary ||
      (appIconUrl.trim() && !/^blob:/i.test(appIconUrl.trim())
        ? appIconUrl.trim()
        : DEFAULT_APP_ICON_URL);

    const circleSource =
      pendingFilesRef.current.circle ||
      (androidCircleUrl.trim() && !/^blob:/i.test(androidCircleUrl.trim())
        ? androidCircleUrl.trim()
        : undefined);

    if (!primarySource) {
      setUploadError('Upload an image or paste an icon URL first.');
      return;
    }

    setUploadError(null);
    setAll4SavedLive(false);
    const sig = buildSourceSignature(
      typeof primarySource === 'string' ? primarySource : primarySource.name,
      typeof circleSource === 'string' ? circleSource : circleSource?.name || ''
    );
    const assets = await regeneratePack(primarySource, circleSource, sig);
    if (assets) {
      showToast(
        circleSource
          ? 'All 4 PWA PNG sizes generated full-bleed with matching logo backdrop!'
          : 'All 4 PWA PNG sizes generated full-bleed from your current icon!'
      );
    }
  };

  const handlePublishAll4SizesToCloud = async () => {
    setUploadError(null);
    setPublishingPack(true);
    try {
      const provider = await resolveUploadProvider();

      // 1. Upload any pending locally picked shape files first so Firestore gets permanent HTTPS URLs
      const { nextMain, nextSquircle, nextCircle } = await uploadPendingLocalFiles(provider);
      const primarySrc = (nextSquircle || nextMain || DEFAULT_APP_ICON_URL).trim();
      const circleSrc = nextCircle.trim();

      if (/^data:/i.test(primarySrc) || /^data:/i.test(circleSrc)) {
        throw new Error('Base64 data URLs cannot be saved. Please upload via ImageKit/Cloudinary.');
      }

      // 2. Always guarantee the 4 generated PNG blobs reflect the CURRENT squircle & Android Circle icons
      const targetSignature = buildSourceSignature(primarySrc, circleSrc);
      let assetsToUpload = generatedAssetsRef.current;
      if (assetsToUpload.length !== 4 || generatedSignature !== targetSignature) {
        setUploadStatus('Generating fresh 4-size PWA icon pack...');
        const fresh = await regeneratePack(
          primarySrc,
          circleSrc || undefined,
          targetSignature
        );
        if (!fresh || fresh.length !== 4) {
          throw new Error('Could not generate all 4 PWA PNG sizes from the selected icons.');
        }
        assetsToUpload = fresh;
      }

      // 3. Upload all 4 spec-compliant PNG blobs to cloud storage
      const urlByKey: Partial<Record<GeneratedPwaIconAsset['key'], string>> = {};
      for (let i = 0; i < assetsToUpload.length; i += 1) {
        const asset = assetsToUpload[i];
        setUploadStatus(`Uploading ${asset.filename} (${i + 1}/4)...`);
        const res = await uploadFileToCloudProvider(asset.file, {
          provider,
          category: 'app-branding',
          sectionTitle: 'App Branding & Icons',
          itemTitle: asset.filename.replace(/\.[^.]+$/, ''),
        });
        urlByKey[asset.key] = res.publicUrl;
      }

      const finalMain = nextMain || urlByKey.icon512 || DEFAULT_APP_ICON_URL;
      const finalIcon512 = urlByKey.icon512 || finalMain;
      const finalIcon192 = urlByKey.icon192 || finalIcon512;
      const finalMaskable = urlByKey.maskable512 || circleSrc || finalIcon512;
      const finalApple = urlByKey.appleTouch || nextSquircle || finalIcon512;

      setAppIconUrl(finalMain);
      setIcon192Url(finalIcon192);
      setIcon512Url(finalIcon512);
      setMaskable512Url(finalMaskable);
      setAppleTouchUrl(finalApple);
      // Preserve explicit custom iOS Squircle & Android Circle selections
      setIosSquircleUrl(nextSquircle);
      setAndroidCircleUrl(nextCircle);

      const nextBranding = buildPersistedBranding({
        mainUrl: finalMain,
        squircleUrl: nextSquircle,
        circleUrl: nextCircle,
        next192: finalIcon192,
        next512: finalIcon512,
        nextMaskable: finalMaskable,
        nextApple: finalApple,
      });

      updateSettings({ ...settings, appBranding: nextBranding });
      syncDynamicPwaHeadAndManifest(resolveAppBranding({ appBranding: nextBranding }));
      setAll4SavedLive(true);
      showToast('✓ All 4 PWA Icons Saved & Live! Dynamic manifest updated.');
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Failed to upload generated PNG pack to cloud storage.'
      );
    } finally {
      setPublishingPack(false);
      setUploadStatus('');
    }
  };

  const downloadGeneratedAsset = (asset: GeneratedPwaIconAsset) => {
    const a = document.createElement('a');
    a.href = asset.previewUrl;
    a.download = asset.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleSave = async () => {
    const rawMain = appIconUrl.trim();
    const rawSquircle = iosSquircleUrl.trim();
    const rawCircle = androidCircleUrl.trim();

    if (/^data:/i.test(rawMain) || /^data:/i.test(rawSquircle) || /^data:/i.test(rawCircle)) {
      setUploadError(
        'Base64 data URLs are not stored in Firestore. Upload via ImageKit/Cloudinary or pick from Cloud Library.'
      );
      return;
    }

    setUploadError(null);
    setSaving(true);
    try {
      const hasPendingFiles =
        Boolean(pendingFilesRef.current.primary) ||
        Boolean(pendingFilesRef.current.squircle) ||
        Boolean(pendingFilesRef.current.circle);

      let finalMain = rawMain;
      let finalSquircle = rawSquircle;
      let finalCircle = rawCircle;

      if (hasPendingFiles) {
        const provider = await resolveUploadProvider();
        const uploaded = await uploadPendingLocalFiles(provider);
        finalMain = uploaded.nextMain;
        finalSquircle = uploaded.nextSquircle;
        finalCircle = uploaded.nextCircle;
      }

      // Never allow temporary blob: URLs into Firestore
      if (/^blob:/i.test(finalMain)) finalMain = DEFAULT_APP_ICON_URL;
      if (/^blob:/i.test(finalSquircle)) finalSquircle = '';
      if (/^blob:/i.test(finalCircle)) finalCircle = '';

      const nextBranding = buildPersistedBranding({
        mainUrl: finalMain,
        squircleUrl: finalSquircle,
        circleUrl: finalCircle,
        next192: icon192Url,
        next512: icon512Url,
        nextMaskable: maskable512Url,
        nextApple: appleTouchUrl,
      });

      updateSettings({
        ...settings,
        appBranding: nextBranding,
      });
      syncDynamicPwaHeadAndManifest(resolveAppBranding({ appBranding: nextBranding }));
      setAll4SavedLive(isAllFourHttpsLive(nextBranding));
      showToast('Mobile App (PWA) icon & custom shapes saved live!');
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Could not upload local icon before saving. Please try again.'
      );
    } finally {
      setSaving(false);
      setUploadStatus('');
    }
  };

  const handleResetDefault = () => {
    clearGenerated();
    pendingFilesRef.current = {};
    setAppIconUrl(DEFAULT_APP_ICON_URL);
    setIcon192Url('');
    setIcon512Url('');
    setMaskable512Url('');
    setAppleTouchUrl('');
    setIosSquircleUrl('');
    setAndroidCircleUrl('');
    setAppName(DEFAULT_APP_BRANDING.appName);
    setAppTagline(DEFAULT_APP_BRANDING.appTagline);
    setShowHomeDownloadBanner(true);
    setAll4SavedLive(false);
    setUploadError(null);
  };

  const basePreviewIcon =
    appIconUrl.trim() && !/^data:/i.test(appIconUrl.trim())
      ? appIconUrl.trim()
      : DEFAULT_APP_ICON_URL;

  const squirclePreviewIcon =
    iosSquircleUrl.trim() && !/^data:/i.test(iosSquircleUrl.trim())
      ? iosSquircleUrl.trim()
      : basePreviewIcon;

  const circlePreviewIcon =
    androidCircleUrl.trim() && !/^data:/i.test(androidCircleUrl.trim())
      ? androidCircleUrl.trim()
      : basePreviewIcon;

  const currentSourceSignature = buildSourceSignature(
    iosSquircleUrl || appIconUrl || DEFAULT_APP_ICON_URL,
    androidCircleUrl
  );
  const isGeneratedPackStale =
    generatedAssets.length === 4 &&
    Boolean(generatedSignature) &&
    generatedSignature !== currentSourceSignature;

  const drawerTitle =
    libraryTarget === 'squircle'
      ? 'Choose iOS Squircle App Icon from Cloud Library'
      : libraryTarget === 'circle'
        ? 'Choose Android Circle App Icon from Cloud Library'
        : 'Choose Main App Icon from Cloud Library';

  return (
    <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 overflow-hidden">
      {/* Hidden file inputs for primary & individual shape direct cloud uploads */}
      <input
        ref={primaryFileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => void handlePrimaryFileSelected(e)}
        className="hidden"
      />
      <input
        ref={squircleFileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => void handleDirectShapeUpload('squircle', e)}
        className="hidden"
      />
      <input
        ref={circleFileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => void handleDirectShapeUpload('circle', e)}
        className="hidden"
      />

      {/* Header */}
      <div className="px-gutter-lg py-gutter-md bg-gradient-to-r from-[#24262e] via-[#2C1810] to-[#411902] text-[#FFF8F0] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/10 border border-[#C89B41]/40 flex items-center justify-center text-[#FCE6B8] shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-title text-title-md text-[#FFF8F0]">
              Mobile App (PWA) Icon &amp; Download Banner Config
            </h2>
            <p className="text-xs text-[#FCE6B8]/80">
              Syncs live to Home Page, header install pill, favicons &amp; dynamic home-screen manifest (Firestore synced).
            </p>
          </div>
        </div>

        <label className="inline-flex items-center gap-2.5 cursor-pointer bg-white/10 hover:bg-white/15 px-3 py-1.5 rounded-full border border-white/15 transition-colors">
          <span className="text-xs font-medium text-[#FFF8F0]">Show Home Banner</span>
          <input
            type="checkbox"
            checked={showHomeDownloadBanner}
            onChange={(e) => setShowHomeDownloadBanner(e.target.checked)}
            className="w-4 h-4 accent-[#C89B41] cursor-pointer"
          />
        </label>
      </div>

      {/* Body */}
      <div className="p-gutter-lg grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
        {/* Left: Controls & Uploader */}
        <div className="lg:col-span-7 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface">App Name</span>
              <input
                type="text"
                maxLength={48}
                value={appName}
                onChange={(e) => setAppName(e.target.value)}
                placeholder="One More Scoop"
                className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-body-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary/30"
              />
            </label>

            <div className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface">
                Custom App Icon URL (HTTPS)
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="url"
                  value={appIconUrl}
                  onChange={(e) => {
                    setAppIconUrl(e.target.value);
                    setIcon192Url('');
                    setIcon512Url('');
                    setUploadError(null);
                  }}
                  placeholder="https://ik.imagekit.io/... or /icons/icon-512.png"
                  className="min-w-0 flex-1 rounded-md border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-body-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary/30"
                />
                <button
                  type="button"
                  onClick={() => setLibraryTarget('primary')}
                  title="Choose from Cloud Media Library"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-md border border-light-outline-variant bg-white text-[#411902] hover:bg-[#FAF1E4] transition-colors shrink-0 cursor-pointer"
                >
                  <FolderOpen className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-md text-light-on-surface">
              Home Download Banner Tagline
            </span>
            <input
              type="text"
              maxLength={180}
              value={appTagline}
              onChange={(e) => setAppTagline(e.target.value)}
              placeholder="Install our official app for instant catalog access, recipes & offline reading"
              className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-body-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary/30"
            />
          </label>

          {/* Upload, Cloud Library & Auto-Generate Action Row */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={isUploading || generating || publishingPack}
              onClick={() => primaryFileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-light-primary text-light-on-primary text-xs font-semibold hover:opacity-92 transition-opacity disabled:opacity-50 cursor-pointer"
            >
              {uploadingSlot === 'primary' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ImagePlus className="w-4 h-4" />
              )}
              <span>
                {uploadingSlot === 'primary'
                  ? 'Uploading Icon...'
                  : 'Upload Square Logo (PNG/JPG/WebP)'}
              </span>
            </button>

            <button
              type="button"
              disabled={isUploading || generating || publishingPack}
              onClick={() => setLibraryTarget('primary')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-light-outline-variant bg-white text-[#411902] text-xs font-semibold hover:bg-[#FAF1E4] transition-colors disabled:opacity-50 cursor-pointer"
            >
              <FolderOpen className="w-4 h-4 text-[#B58220]" />
              <span>Cloud Library</span>
            </button>

            <button
              type="button"
              disabled={isUploading || generating || publishingPack}
              onClick={() => void handleAutoGenerateFromCurrent()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-[#C89B41]/60 bg-[#FAF1E4] text-[#411902] text-xs font-semibold hover:bg-[#F3E4CE] transition-colors disabled:opacity-50 cursor-pointer"
            >
              {generating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4 text-[#B58220]" />
              )}
              <span>Auto-Generate All 4 PWA PNG Sizes</span>
            </button>

            <button
              type="button"
              onClick={handleResetDefault}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-light-outline-variant bg-white text-xs font-medium text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Default</span>
            </button>
          </div>

          {uploadStatus && (
            <p className="text-xs font-medium text-[#8F6518] flex items-center gap-2">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>{uploadStatus}</span>
            </p>
          )}

          {uploadError && (
            <div className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
              {uploadError}
            </div>
          )}

          {/* Save Action */}
          <div className="pt-2 border-t border-light-outline-variant/50 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {all4SavedLive ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-300 px-3 py-1 text-[11px] font-semibold text-emerald-800">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>All 4 PWA Icons Saved &amp; Live</span>
                </span>
              ) : (
                <p className="text-[11px] text-light-on-surface-variant">
                  Pick separate Cloud Library images for <strong>iOS Squircle</strong> &amp;{' '}
                  <strong>Android Circle</strong> in the preview card →
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={isUploading || publishingPack || saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#411902] hover:bg-[#5A2405] text-[#FCE6B8] text-xs font-semibold tracking-wide transition-colors disabled:opacity-50 cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{saving ? 'Saving...' : 'Save App Branding'}</span>
            </button>
          </div>
        </div>

        {/* Right: Live Phone Home-Screen Circular & Squircle Previews with Individual Cloud Library & Upload Controls */}
        <div className="lg:col-span-5 rounded-2xl bg-gradient-to-br from-[#1C1E26] via-[#24262e] to-[#2F211B] p-5 text-[#FFF8F0] border border-white/10 shadow-inner">
          <div className="flex items-center justify-between gap-2 mb-4">
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#FCE6B8]/80 font-semibold">
              Live Home-Screen Preview
            </p>
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-300">
              <CheckCircle2 className="w-3 h-3" />
              {showHomeDownloadBanner ? 'Banner ON' : 'Banner Hidden'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4 items-start justify-items-center py-2">
            {/* iOS / Squircle Preview + Library / Upload */}
            <div className="flex flex-col items-center gap-2 w-full">
              <div className="relative">
                <div className="relative w-20 h-20 rounded-[22px] overflow-hidden shadow-[0_14px_26px_rgba(0,0,0,0.5)] ring-1 ring-white/15 bg-[#b50b12]">
                  <img
                    src={squirclePreviewIcon}
                    alt="iOS Squircle preview"
                    className="w-full h-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.28)_0%,rgba(255,255,255,0.03)_36%,transparent_58%)]"
                  />
                </div>
                {iosSquircleUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      delete pendingFilesRef.current.squircle;
                      setIosSquircleUrl('');
                      setIcon192Url('');
                      setIcon512Url('');
                      setAppleTouchUrl('');
                      setAll4SavedLive(false);
                      if (generatedAssetsRef.current.length > 0) {
                        const sig = buildSourceSignature(appIconUrl, androidCircleUrl);
                        void regeneratePack(
                          appIconUrl || DEFAULT_APP_ICON_URL,
                          androidCircleUrl.trim() || undefined,
                          sig,
                          { silent: true }
                        );
                      }
                    }}
                    title="Reset iOS Squircle to main icon"
                    aria-label="Reset iOS Squircle icon"
                    className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#24262e] border border-white/25 text-white/85 hover:text-white hover:bg-red-600/90 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              <div className="text-center leading-tight">
                <p className="text-[11px] font-medium text-white truncate max-w-[130px]">
                  {appName || 'One More Scoop'}
                </p>
                <p className="text-[10px] text-white/55 mt-0.5 flex items-center justify-center gap-1">
                  <span>iOS Squircle</span>
                  {iosSquircleUrl && (
                    <span className="text-emerald-300 font-semibold">· Custom</span>
                  )}
                </p>
              </div>

              <div className="flex items-center justify-center gap-1.5 w-full">
                <button
                  type="button"
                  disabled={isUploading || publishingPack}
                  onClick={() => setLibraryTarget('squircle')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 border border-[#C89B41]/45 text-[10px] font-semibold text-[#FCE6B8] transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <FolderOpen className="w-3 h-3" />
                  <span>Library</span>
                </button>
                <button
                  type="button"
                  disabled={isUploading || publishingPack}
                  onClick={() => squircleFileInputRef.current?.click()}
                  title="Upload custom iOS Squircle image directly to Cloud"
                  aria-label="Upload iOS Squircle image"
                  className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white/85 hover:text-white transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {uploadingSlot === 'squircle' ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Upload className="w-3 h-3" />
                  )}
                </button>
              </div>
            </div>

            {/* Android / Circular Preview + Library / Upload */}
            <div className="flex flex-col items-center gap-2 w-full">
              <div className="relative">
                <div className="relative w-20 h-20 rounded-full overflow-hidden shadow-[0_14px_26px_rgba(0,0,0,0.5)] ring-1 ring-white/15 bg-[#b50b12] flex items-center justify-center">
                  <img
                    src={circlePreviewIcon}
                    alt="Android Circle preview"
                    className="w-full h-full object-cover"
                  />
                </div>
                {androidCircleUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      delete pendingFilesRef.current.circle;
                      setAndroidCircleUrl('');
                      setMaskable512Url('');
                      setAll4SavedLive(false);
                      if (generatedAssetsRef.current.length > 0) {
                        const primarySrc = iosSquircleUrl || appIconUrl || DEFAULT_APP_ICON_URL;
                        const sig = buildSourceSignature(primarySrc, '');
                        void regeneratePack(primarySrc, undefined, sig, { silent: true });
                      }
                    }}
                    title="Reset Android Circle to main icon"
                    aria-label="Reset Android Circle icon"
                    className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#24262e] border border-white/25 text-white/85 hover:text-white hover:bg-red-600/90 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              <div className="text-center leading-tight">
                <p className="text-[11px] font-medium text-white truncate max-w-[130px]">
                  {appName || 'One More Scoop'}
                </p>
                <p className="text-[10px] text-white/55 mt-0.5 flex items-center justify-center gap-1">
                  <span>Android Circle</span>
                  {androidCircleUrl && (
                    <span className="text-emerald-300 font-semibold">· Custom</span>
                  )}
                </p>
              </div>

              <div className="flex items-center justify-center gap-1.5 w-full">
                <button
                  type="button"
                  disabled={isUploading || publishingPack}
                  onClick={() => setLibraryTarget('circle')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 border border-[#C89B41]/45 text-[10px] font-semibold text-[#FCE6B8] transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <FolderOpen className="w-3 h-3" />
                  <span>Library</span>
                </button>
                <button
                  type="button"
                  disabled={isUploading || publishingPack}
                  onClick={() => circleFileInputRef.current?.click()}
                  title="Upload custom Android Circle image directly to Cloud"
                  aria-label="Upload Android Circle image"
                  className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white/85 hover:text-white transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {uploadingSlot === 'circle' ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Upload className="w-3 h-3" />
                  )}
                </button>
              </div>
            </div>
          </div>

          <p className="mt-3 pt-3 border-t border-white/10 text-[11px] text-white/65 leading-relaxed">
            Use <strong className="text-[#FCE6B8]">Library</strong> or <strong className="text-[#FCE6B8]">↑</strong> under each shape to set separate Cloud images for iOS Squircle &amp; Android Circle.
          </p>
        </div>
      </div>

      {/* Generated 4-Size PNG Pack Drawer */}
      {generatedAssets.length > 0 && (
        <div className="px-gutter-lg pb-gutter-lg pt-0">
          <div className="rounded-xl border border-[#D7C2B9] bg-[#FAF5EE] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-[#2B1508] uppercase tracking-[0.12em]">
                  Ready: All 4 Spec-Compliant PWA PNG Sizes
                </h3>
                <p className="text-[11px] text-[#6E5C53] mt-0.5">
                  Download individually or upload all 4 exact sizes directly to cloud storage and activate live.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {all4SavedLive && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-300 px-3 py-1 text-[11px] font-semibold text-emerald-800">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>All 4 PWA Icons Saved &amp; Live</span>
                  </span>
                )}
                <button
                  type="button"
                  disabled={publishingPack || isUploading || saving}
                  onClick={() => void handlePublishAll4SizesToCloud()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#411902] text-[#FCE6B8] text-xs font-semibold hover:bg-[#5A2405] disabled:opacity-50 cursor-pointer"
                >
                  {publishingPack ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CloudUpload className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {publishingPack
                      ? 'Uploading 4 Icons...'
                      : isGeneratedPackStale
                        ? 'Regenerate, Upload All 4 & Activate'
                        : 'Upload All 4 & Activate'}
                  </span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {generatedAssets.map((asset) => (
                <div
                  key={asset.key}
                  className="rounded-lg bg-white border border-[#E5D6C5] p-3 flex items-center gap-3"
                >
                  <div
                    className={`w-12 h-12 shrink-0 overflow-hidden bg-[#b50b12] border border-[#D7C2B9] flex items-center justify-center ${
                      asset.purpose === 'maskable' ? 'rounded-full' : 'rounded-[10px]'
                    }`}
                  >
                    <img
                      src={asset.previewUrl}
                      alt={asset.filename}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold text-[#1D1B17] truncate">
                      {asset.filename}
                    </p>
                    <p className="text-[10px] text-[#7A6961]">
                      {asset.size}×{asset.size} px · {(asset.blob.size / 1024).toFixed(1)} KB
                    </p>
                    <button
                      type="button"
                      onClick={() => downloadGeneratedAsset(asset)}
                      className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-[#411902] hover:underline cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>Download PNG</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Existing Central Cloud Media Library Picker Drawer */}
      <CentralMediaUploadDrawer
        open={libraryTarget !== null}
        onClose={() => setLibraryTarget(null)}
        onSelectUrl={(url) => handleLibrarySelect(url)}
        kindFilter="image"
        defaultCategory="app-branding"
        title={drawerTitle}
      />
    </section>
  );
};
