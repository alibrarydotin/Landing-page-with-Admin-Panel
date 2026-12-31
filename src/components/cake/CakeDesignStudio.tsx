import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Award,
  Check,
  Gift,
  ImagePlus,
  Lock,
  PartyPopper,
  Send,
  ShoppingBag,
  Sparkles,
  Trash2,
  Unlock,
  UploadCloud,
  Utensils,
  ZoomIn,
  X,
} from 'lucide-react';
import { ImageUrlInputBar } from '../common/ImageUrlInputBar';
import {
  CakeDesignExample,
  CakeMaterialCategory,
  CakeMaterialItem,
  LandingThemeSettings,
  LockedCakeDesign,
} from '../../types/oms';
import { optimizeImageLightweight } from '../../utils/imageUpload';
import {
  ensureSmoothUploadTiming,
  findExistingCloudAsset,
  registerCloudUploadInCache,
} from '../../utils/smartCloudDedupe';
import {
  BOTTOM_BORDER_OPTIONS,
  DRIP_PLACEMENT_OPTIONS,
  DRIP_STYLE_OPTIONS,
  GARNISH_SCATTER_OPTIONS,
  SIDE_TEXTURE_OPTIONS,
  SURFACE_FINISH_OPTIONS,
  TOP_BORDER_OPTIONS,
  deleteSavedCustomerCakeDesign,
  readSavedCustomerCakeDesigns,
  upsertSavedCustomerCakeDesign,
  type CakeBottomBorderStyle,
  type CakeDripPlacement,
  type CakeDripStyle,
  type CakeGarnishScatter,
  type CakeSideTexture,
  type CakeSurfaceFinish,
  type CakeTopBorderStyle,
} from '../../utils/customerCakeStorage';
import { CakeBlueprintPreview, CakeShapeIcon } from './CakeBlueprintPreview';

interface CakeDesignStudioProps {
  mode: 'storefront' | 'admin';
  theme?: LandingThemeSettings;
  materials: CakeMaterialItem[];
  examples?: CakeDesignExample[];
  prefillExample?: CakeDesignExample | null;
  prefillDesign?: LockedCakeDesign | null;
  customerName?: string;
  customerPhone?: string;
  isStoreOpen?: boolean;
  storeClosedReopenLabel?: string;
  onLockDesign: (design: LockedCakeDesign) => void;
  onAddLockedCakeToCart?: (design: LockedCakeDesign) => void;
  onPushToOrder?: (design: LockedCakeDesign) => void;
  onNavigateGiftsDecor?: (tab?: 'decor' | 'gifts') => void;
  onNavigateCatering?: () => void;
  onNotify?: (msg: string) => void;
  onSavedDesignsChange?: (designs: LockedCakeDesign[]) => void;
  defaultMediaProvider?: string;
}

const OCCASIONS = [
  'Birthday Celebration',
  'Wedding Anniversary',
  'Engagement / Sangeet',
  'Baby Shower & Welcome',
  'Corporate Milestone',
  'Custom Theme Party',
];

const WEIGHT_OPTIONS = [
  { kg: 0.5, label: '0.5 kg (4–6 Guests)' },
  { kg: 1, label: '1.0 kg (8–12 Guests)' },
  { kg: 1.5, label: '1.5 kg (14–18 Guests)' },
  { kg: 2, label: '2.0 kg (20–26 Guests)' },
  { kg: 3, label: '3.0 kg (30–40 Guests)' },
  { kg: 5, label: '5.0 kg (Grand 50+)' },
];

const SHAPES: Array<'Round' | 'Heart' | 'Square' | 'Hexagon'> = [
  'Round',
  'Heart',
  'Square',
  'Hexagon',
];

const DELIVERY_SLOTS = [
  'Morning · 11:00 AM – 1:00 PM',
  'Afternoon · 2:00 PM – 4:30 PM',
  'Evening · 6:00 PM – 8:00 PM',
  'Night Celebration · 8:30 PM – 10:15 PM',
];

const FROSTING_SWATCHES = [
  { name: 'Ivory Vanilla Silk', hex: '#FAF0E6' },
  { name: 'Belgian Noir Cocoa', hex: '#3D1E13' },
  { name: 'Damask Rose Blush', hex: '#F3C6CF' },
  { name: 'Pistachio Cream', hex: '#DCE5C8' },
  { name: 'Warm Butterscotch', hex: '#ECCB98' },
  { name: 'Berry Velvet Lilac', hex: '#DFC7D9' },
];

const ACCENT_SWATCHES = [
  { name: 'Champagne Gold', hex: '#C98A1A' },
  { name: 'Dark Chocolate', hex: '#411902' },
  { name: 'Ruby Berry', hex: '#A5374F' },
  { name: 'Lotus Caramel', hex: '#C57B42' },
  { name: 'Emerald Leaf', hex: '#1E6B43' },
  { name: 'Royal Sapphire Blue', hex: '#1D4ED8' },
];

const SIGNATURE_MOOD_PALETTES = [
  { label: 'Ivory & Gold', frost: '#FAF0E6', accent: '#C98A1A' },
  { label: 'Sapphire Royale', frost: '#EFF6FF', accent: '#1D4ED8' },
  { label: 'Damask Rose', frost: '#F3C6CF', accent: '#A5374F' },
  { label: 'Belgian Noir', frost: '#3D1E13', accent: '#D8A133' },
  { label: 'Pistachio Mint', frost: '#DCE5C8', accent: '#1E6B43' },
  { label: 'Lotus Caramel', frost: '#ECCB98', accent: '#411902' },
];

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

const BASE_RATE_PER_KG = 1150;
const EXTRA_TIER_FEE = 320;

export function CakeDesignStudio({
  mode,
  theme,
  materials,
  examples = [],
  prefillExample = null,
  prefillDesign = null,
  customerName: defaultCustomerName = '',
  customerPhone: defaultCustomerPhone = '',
  isStoreOpen = true,
  storeClosedReopenLabel,
  onLockDesign,
  onAddLockedCakeToCart,
  onPushToOrder,
  onNavigateGiftsDecor,
  onNavigateCatering,
  onNotify,
  onSavedDesignsChange,
  defaultMediaProvider,
}: CakeDesignStudioProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const studioWorkbenchRef = useRef<HTMLDivElement | null>(null);
  const availableMaterials = useMemo(
    () => materials.filter((m) => m.available),
    [materials]
  );

  const byCategory = useMemo(() => {
    const map: Record<CakeMaterialCategory, CakeMaterialItem[]> = {
      base: [],
      filling: [],
      frosting: [],
      decor: [],
      topper: [],
    };
    availableMaterials.forEach((m) => {
      map[m.category].push(m);
    });
    return map;
  }, [availableMaterials]);

  const activeExamples = useMemo(
    () =>
      examples
        .filter((ex) => ex.active)
        .slice()
        .sort((a, b) => Number(b.featuredByAdmin) - Number(a.featuredByAdmin)),
    [examples]
  );

  const exampleOccasions = useMemo(() => {
    const set = new Set<string>();
    activeExamples.forEach((ex) => {
      if (ex.occasion) set.add(ex.occasion);
    });
    return ['All', ...Array.from(set)];
  }, [activeExamples]);

  const [exampleOccFilter, setExampleOccFilter] = useState<string>('All');
  const [selectedExampleId, setSelectedExampleId] = useState<string | null>(null);
  const [zoomExample, setZoomExample] = useState<CakeDesignExample | null>(null);

  const filteredExamples = useMemo(() => {
    if (exampleOccFilter === 'All') return activeExamples;
    return activeExamples.filter((ex) => ex.occasion === exampleOccFilter);
  }, [activeExamples, exampleOccFilter]);

  const [title, setTitle] = useState('Signature Birthday Celebration Cake');
  const [occasion, setOccasion] = useState(OCCASIONS[0]);
  const [weightKg, setWeightKg] = useState<number>(1.5);
  const [shape, setShape] = useState<'Round' | 'Heart' | 'Square' | 'Hexagon'>('Round');
  const [tiers, setTiers] = useState<1 | 2 | 3>(2);

  const [baseId, setBaseId] = useState<string>(
    () => byCategory.base[0]?.id ?? 'mat-base-valrhona'
  );
  const [fillingId, setFillingId] = useState<string>(
    () => byCategory.filling[0]?.id ?? 'mat-fill-callebaut'
  );
  const [frostingId, setFrostingId] = useState<string>(
    () => byCategory.frosting[0]?.id ?? 'mat-frost-philadelphia'
  );
  const [decorIds, setDecorIds] = useState<string[]>(() =>
    byCategory.decor[0] ? [byCategory.decor[0].id] : []
  );
  const [topperId, setTopperId] = useState<string>(
    () => byCategory.topper[0]?.id ?? 'mat-top-plaque'
  );

  const [frostingColorHex, setFrostingColorHex] = useState(FROSTING_SWATCHES[0].hex);
  const [accentColorHex, setAccentColorHex] = useState(ACCENT_SWATCHES[0].hex);
  const [topAccentColorHex, setTopAccentColorHex] = useState(ACCENT_SWATCHES[0].hex);
  const [bottomAccentColorHex, setBottomAccentColorHex] = useState(ACCENT_SWATCHES[0].hex);
  const [dripPlacement, setDripPlacement] = useState<CakeDripPlacement>('All Tiers');
  const [dripStyle, setDripStyle] = useState<CakeDripStyle>('Classic Glossy');
  const [topBorderStyle, setTopBorderStyle] = useState<CakeTopBorderStyle>('Pearls');
  const [bottomBorderStyle, setBottomBorderStyle] = useState<CakeBottomBorderStyle>('Pearl Beading');
  const [sideTexture, setSideTexture] = useState<CakeSideTexture>('Smooth Velvet');
  const [surfaceFinish, setSurfaceFinish] = useState<CakeSurfaceFinish>('Matte Satin');
  const [garnishScatter, setGarnishScatter] = useState<CakeGarnishScatter>('None');
  const [inscriptionText, setInscriptionText] = useState('Happy Birthday!');
  const [inscriptionStyle, setInscriptionStyle] = useState<
    'Royal Script' | 'Classic Serif' | 'Modern Clean'
  >('Royal Script');

  const [referenceImageUrl, setReferenceImageUrl] = useState<string>('');
  const [referenceImageName, setReferenceImageName] = useState<string>('');
  const [uploadingImage, setUploadingImage] = useState(false);

  const [dietaryPreference, setDietaryPreference] = useState('100% Pure Veg · Eggless');
  const [eventDate, setEventDate] = useState<string>(() => {
    const d = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 10);
  });
  const [eventSlot, setEventSlot] = useState(DELIVERY_SLOTS[2]);
  const [chefNotes, setChefNotes] = useState('');

  const [guestName, setGuestName] = useState(defaultCustomerName);
  const [guestPhone, setGuestPhone] = useState(defaultCustomerPhone);

  const [lockedDesign, setLockedDesign] = useState<LockedCakeDesign | null>(null);
  const [deskSentNotice, setDeskSentNotice] = useState<string | null>(null);
  const [mySubmittedDesigns, setMySubmittedDesigns] = useState<LockedCakeDesign[]>(() =>
    mode === 'storefront' ? readSavedCustomerCakeDesigns() : []
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [zoomSubmitted, setZoomSubmitted] = useState<LockedCakeDesign | null>(null);

  const applyExampleToStudio = (ex: CakeDesignExample, scrollIntoView = true) => {
    setLockedDesign(null);
    setDeskSentNotice(null);
    setSelectedExampleId(ex.id);
    setTitle(ex.title);
    if (OCCASIONS.includes(ex.occasion)) {
      setOccasion(ex.occasion);
    } else {
      setOccasion(OCCASIONS[0]);
    }
    setWeightKg(ex.weightKg);
    setTiers(ex.tiers);
    setShape(ex.shape);
    setFrostingColorHex(ex.frostingColorHex);
    setAccentColorHex(ex.accentColorHex);
    if (ex.recommendedBaseId && availableMaterials.some((m) => m.id === ex.recommendedBaseId)) {
      setBaseId(ex.recommendedBaseId);
    }
    if (ex.recommendedFillingId && availableMaterials.some((m) => m.id === ex.recommendedFillingId)) {
      setFillingId(ex.recommendedFillingId);
    }
    if (ex.recommendedFrostingId && availableMaterials.some((m) => m.id === ex.recommendedFrostingId)) {
      setFrostingId(ex.recommendedFrostingId);
    }
    if (ex.recommendedDecorIds && ex.recommendedDecorIds.length > 0) {
      const validDecors = ex.recommendedDecorIds.filter((id) =>
        availableMaterials.some((m) => m.id === id)
      );
      if (validDecors.length > 0) setDecorIds(validDecors);
    }
    setInscriptionText(ex.defaultInscription || 'Happy Birthday!');
    setReferenceImageUrl(ex.imageUrl);
    setReferenceImageName(`${ex.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.jpg`);
    onNotify?.(`Loaded "${ex.title}" into your custom cake studio`);
    if (scrollIntoView) {
      window.setTimeout(() => {
        studioWorkbenchRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  useEffect(() => {
    if (prefillExample) {
      applyExampleToStudio(prefillExample, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefillExample?.id]);

  useEffect(() => {
    if (prefillDesign) {
      loadSubmittedIntoStudio(prefillDesign);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefillDesign?.id]);

  useEffect(() => {
    if (mode !== 'storefront') return;
    setMySubmittedDesigns(readSavedCustomerCakeDesigns());
  }, [mode, prefillDesign?.id]);

  const primary = theme?.primaryColor || '#411902';
  const secondary = theme?.secondaryColor || '#A5374F';

  const selectedMaterials = useMemo(() => {
    const pickOne = (list: CakeMaterialItem[], id: string) =>
      list.find((m) => m.id === id) ?? list[0];
    const items: CakeMaterialItem[] = [];
    const b = pickOne(byCategory.base, baseId);
    const f = pickOne(byCategory.filling, fillingId);
    const fr = pickOne(byCategory.frosting, frostingId);
    const tp = topperId ? pickOne(byCategory.topper, topperId) : undefined;
    if (b) items.push(b);
    if (f) items.push(f);
    if (fr) items.push(fr);
    byCategory.decor.forEach((d) => {
      if (decorIds.includes(d.id)) items.push(d);
    });
    if (tp) items.push(tp);
    return items;
  }, [byCategory, baseId, fillingId, frostingId, decorIds, topperId]);

  const estimatedTotal = useMemo(() => {
    const baseWeightCharge = Math.round(weightKg * BASE_RATE_PER_KG);
    const tierCharge = tiers > 1 ? (tiers - 1) * EXTRA_TIER_FEE : 0;
    const ingredientsAddon = selectedMaterials.reduce((sum, m) => {
      const scaled =
        m.category === 'decor' || m.category === 'topper'
          ? m.priceDelta
          : Math.round(m.priceDelta * Math.max(1, weightKg * 0.85));
      return sum + scaled;
    }, 0);
    return baseWeightCharge + tierCharge + ingredientsAddon;
  }, [weightKg, tiers, selectedMaterials]);

  const isLocked = Boolean(lockedDesign);
  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);

  const processReferenceFile = async (file: File) => {
    if (isLocked) return;
    if (!file.type.startsWith('image/')) {
      onNotify?.('Please drop a valid PNG, JPG, or WEBP cake image.');
      return;
    }
    setUploadingImage(true);
    try {
      const startMs = Date.now();
      const existingCake = await findExistingCloudAsset(file, {
        preferredProvider: 'cloudinary',
      });
      if (existingCake) {
        await ensureSmoothUploadTiming(startMs, 300);
        setReferenceImageUrl(existingCake.url);
        setReferenceImageName(file.name);
        onNotify?.('Cake photo uploaded to Cake Design Order folder.');
        return;
      }

      const optimized = await optimizeImageLightweight(file, {
        maxWidth: 1080,
        maxHeight: 1080,
        maxTargetBytes: 240 * 1024,
        quality: 0.9,
        skipGoogleBucket: true,
        skipDedupe: true,
      });

      let hostedUrl = optimized.dataUrl;
      let savedInFolder = false;
      try {
        const res = await fetch('/api/cake-designs/host-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            dataUrl: optimized.dataUrl,
            filename: file.name,
            preferredProvider: 'cloudinary',
          }),
        });
        if (res.ok) {
          const json = (await res.json()) as {
            ok?: boolean;
            imageUrl?: string;
            provider?: string;
            folder?: string;
          };
          if (json.ok && json.imageUrl) {
            hostedUrl = json.imageUrl;
            if (json.imageUrl.startsWith('https://')) {
              const providerId =
                json.provider === 'imagekit' || json.provider === 'cloudflare-r2'
                  ? json.provider
                  : 'cloudinary';
              registerCloudUploadInCache({
                fileName: file.name,
                url: json.imageUrl,
                provider: providerId,
                providerFileId: json.imageUrl,
                resourceType: 'image',
                mimeType: file.type || 'image/jpeg',
                fileKind: 'image',
                sizeBytes: file.size,
                width: optimized.width,
                height: optimized.height,
              });
            }
            if (json.folder) {
              savedInFolder = true;
            }
          }
        }
      } catch {
        // Offline / local preview seamlessly retains optimized data URL
      }

      setReferenceImageUrl(hostedUrl);
      setReferenceImageName(file.name);
      onNotify?.(
        savedInFolder
          ? 'Cake photo uploaded to Cake Design Order folder.'
          : 'Cake reference design uploaded & attached to blueprint.'
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Please select a valid PNG, JPG, or WEBP cake image.';
      onNotify?.(msg);
    } finally {
      setUploadingImage(false);
    }
  };

  const handleUploadReferenceFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processReferenceFile(file);
  };

  const handleDragEnterPhoto = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isLocked) setIsDraggingPhoto(true);
  };

  const handleDragOverPhoto = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isLocked && !isDraggingPhoto) setIsDraggingPhoto(true);
  };

  const handleDragLeavePhoto = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIsDraggingPhoto(false);
  };

  const handleDropPhoto = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingPhoto(false);
    if (isLocked) return;
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      await processReferenceFile(file);
    }
  };

  const toggleDecorMaterial = (id: string) => {
    if (isLocked) return;
    setDecorIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const scrollToStep = (elementId: string) => {
    const el = document.getElementById(elementId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const todayIso = new Date().toISOString().slice(0, 10);
  const phoneDigits = guestPhone.replace(/\D/g, '');
  const hasCoreBrands = Boolean(
    selectedMaterials.some((m) => m.category === 'base') &&
      selectedMaterials.some((m) => m.category === 'filling') &&
      selectedMaterials.some((m) => m.category === 'frosting')
  );
  const validationChecks = useMemo(
    () => [
      {
        key: 'photo',
        label: 'Reference Photo',
        stepId: 'cake-step-01',
        ok: Boolean(referenceImageUrl.trim()),
        error: 'Step 01: Please upload a reference cake photo, paste a URL, or pick an example.',
      },
      {
        key: 'title',
        label: 'Cake Title',
        stepId: 'cake-step-02',
        ok: title.trim().length >= 3,
        error: 'Step 02: Please enter a Cake Title (minimum 3 characters).',
      },
      {
        key: 'colors',
        label: 'Frosting & Accent HEX',
        stepId: 'cake-step-02',
        ok: HEX_COLOR_RE.test(frostingColorHex) && HEX_COLOR_RE.test(accentColorHex),
        error: 'Step 02: Please pick valid 6-digit HEX colours for Frosting and Drip & Piping Accent.',
      },
      {
        key: 'plaque',
        label: 'Plaque Name',
        stepId: 'cake-step-02',
        ok: inscriptionText.trim().length >= 2,
        error: 'Step 02: Please write the Name / Message for the Cake Plaque.',
      },
      {
        key: 'date',
        label: 'Event Date',
        stepId: 'cake-step-02',
        ok: Boolean(eventDate) && eventDate >= todayIso,
        error: 'Step 02: Please choose today or a future Celebration Date.',
      },
      {
        key: 'brands',
        label: 'Ingredient Brands',
        stepId: 'cake-step-03',
        ok: hasCoreBrands,
        error: 'Step 03: Please select Sponge Base, Filling, and Outer Frosting brands.',
      },
      {
        key: 'guest',
        label: mode === 'storefront' ? 'Name & 10-Digit Mobile' : 'Guest Name & Mobile',
        stepId: 'cake-step-04',
        ok:
          mode === 'storefront'
            ? guestName.trim().length >= 2 && phoneDigits.length >= 10
            : guestName.trim().length >= 2 && phoneDigits.length >= 10,
        error: 'Please enter Guest Name and a valid 10-digit WhatsApp mobile number before locking.',
      },
    ],
    [
      referenceImageUrl,
      title,
      frostingColorHex,
      accentColorHex,
      inscriptionText,
      eventDate,
      todayIso,
      hasCoreBrands,
      guestName,
      phoneDigits,
      mode,
    ]
  );

  const missingChecks = validationChecks.filter((c) => !c.ok);
  const completedChecksCount = validationChecks.length - missingChecks.length;
  const isDesignComplete = missingChecks.length === 0;
  const readinessPercent = Math.round((completedChecksCount / validationChecks.length) * 100);
  const minServings = Math.max(4, Math.round(weightKg * 8));
  const maxServings = Math.max(6, Math.round(weightKg * 10));

  const stepStatuses = {
    s1: Boolean(referenceImageUrl.trim()),
    s2:
      title.trim().length >= 3 &&
      HEX_COLOR_RE.test(frostingColorHex) &&
      HEX_COLOR_RE.test(accentColorHex) &&
      inscriptionText.trim().length >= 2 &&
      Boolean(eventDate) &&
      eventDate >= todayIso,
    s3: hasCoreBrands,
    s4: isLocked,
  };

  const handleLockBlueprint = (sendToDeskAfter = false) => {
    if (missingChecks.length > 0) {
      const firstMissing = missingChecks[0];
      onNotify?.(firstMissing.error);
      scrollToStep(firstMissing.stepId);
      return;
    }

    const codeSuffix = String(Math.floor(1000 + Math.random() * 9000));
    const lockCode = `#OMS-CAKE-${codeSuffix}`;
    const trimmedName = guestName.trim();
    const trimmedPhone = guestPhone.trim();

    const baseMat = selectedMaterials.find((m) => m.category === 'base');
    const fillMat = selectedMaterials.find((m) => m.category === 'filling');
    const frostMat = selectedMaterials.find((m) => m.category === 'frosting');
    const topperMat = selectedMaterials.find((m) => m.category === 'topper');

    const saved: LockedCakeDesign = {
      id: `cake-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      lockCode,
      title: title.trim(),
      occasion,
      weightKg,
      shape,
      tiers,
      baseMaterialId: baseMat?.id ?? baseId,
      fillingMaterialId: fillMat?.id ?? fillingId,
      frostingMaterialId: frostMat?.id ?? frostingId,
      decorMaterialIds: decorIds,
      topperMaterialId: topperMat?.id,
      materialsSnapshot: selectedMaterials,
      frostingColorHex: frostingColorHex.toUpperCase(),
      accentColorHex: accentColorHex.toUpperCase(),
      topAccentColorHex: topAccentColorHex.toUpperCase(),
      bottomAccentColorHex: bottomAccentColorHex.toUpperCase(),
      dripPlacement,
      dripStyle,
      topBorderStyle,
      bottomBorderStyle,
      sideTexture,
      surfaceFinish,
      garnishScatter,
      inscriptionText: inscriptionText.trim(),
      inscriptionStyle,
      referenceImageUrl: referenceImageUrl.trim(),
      referenceImageName: referenceImageName || undefined,
      dietaryPreference,
      eventDate,
      eventSlot,
      chefNotes: chefNotes.trim(),
      estimatedTotal,
      locked: true,
      lockedAtIso: new Date().toISOString(),
      status: mode === 'admin' ? 'Chef Approved' : 'Locked by Guest',
      source: mode === 'admin' ? 'Admin Studio' : 'Website',
      customerName: trimmedName,
      customerPhone: trimmedPhone,
    };

    onLockDesign(saved);

    if (mode === 'storefront') {
      const next = upsertSavedCustomerCakeDesign(saved);
      setMySubmittedDesigns(next);
      onSavedDesignsChange?.(next);
    }

    setLockedDesign(saved);
    if (sendToDeskAfter) {
      setDeskSentNotice(
        `Locked Design ${saved.lockCode} sent directly to our Pastry Chef Desk! Exact colour codes (${saved.frostingColorHex} / ${saved.accentColorHex}) & reference photo are attached.`
      );
      onNotify?.(`Design ${saved.lockCode} locked & sent to Bakery Desk!`);
    } else {
      setDeskSentNotice(null);
      onNotify?.(`Cake Blueprint ${saved.lockCode} locked cleanly.`);
    }
  };

  const loadSubmittedIntoStudio = (saved: LockedCakeDesign) => {
    setLockedDesign(null);
    setDeskSentNotice(null);
    setSelectedExampleId(null);
    setTitle(saved.title);
    if (OCCASIONS.includes(saved.occasion)) setOccasion(saved.occasion);
    setWeightKg(saved.weightKg);
    setShape(saved.shape);
    setTiers(saved.tiers);
    setFrostingColorHex(saved.frostingColorHex);
    setAccentColorHex(saved.accentColorHex);
    setTopAccentColorHex(saved.topAccentColorHex || saved.accentColorHex);
    setBottomAccentColorHex(saved.bottomAccentColorHex || saved.accentColorHex);
    setDripPlacement(saved.dripPlacement || 'All Tiers');
    setDripStyle(saved.dripStyle || 'Classic Glossy');
    setTopBorderStyle(saved.topBorderStyle || 'Pearls');
    setBottomBorderStyle(saved.bottomBorderStyle || 'Pearl Beading');
    setSideTexture(saved.sideTexture || 'Smooth Velvet');
    setSurfaceFinish(saved.surfaceFinish || 'Matte Satin');
    setGarnishScatter(saved.garnishScatter || 'None');
    setInscriptionText(saved.inscriptionText);
    setInscriptionStyle(saved.inscriptionStyle);
    setReferenceImageUrl(saved.referenceImageUrl || '');
    setReferenceImageName(saved.referenceImageName || '');
    if (saved.dietaryPreference) setDietaryPreference(saved.dietaryPreference);
    setChefNotes(saved.chefNotes || '');
    if (saved.eventDate && saved.eventDate >= todayIso) setEventDate(saved.eventDate);
    if (DELIVERY_SLOTS.includes(saved.eventSlot)) setEventSlot(saved.eventSlot);
    if (availableMaterials.some((m) => m.id === saved.baseMaterialId)) {
      setBaseId(saved.baseMaterialId);
    }
    if (availableMaterials.some((m) => m.id === saved.fillingMaterialId)) {
      setFillingId(saved.fillingMaterialId);
    }
    if (availableMaterials.some((m) => m.id === saved.frostingMaterialId)) {
      setFrostingId(saved.frostingMaterialId);
    }
    const validDecors = (saved.decorMaterialIds || []).filter((id) =>
      availableMaterials.some((m) => m.id === id)
    );
    if (validDecors.length > 0) setDecorIds(validDecors);
    if (saved.topperMaterialId && availableMaterials.some((m) => m.id === saved.topperMaterialId)) {
      setTopperId(saved.topperMaterialId);
    }
    onNotify?.(`Loaded ${saved.lockCode} back into studio for editing.`);
    window.setTimeout(() => {
      studioWorkbenchRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const removeMySubmittedDesign = (id: string) => {
    const next = deleteSavedCustomerCakeDesign(id);
    setMySubmittedDesigns(next);
    setConfirmDeleteId(null);
    onSavedDesignsChange?.(next);
    onNotify?.('Removed saved custom cake design.');
  };

  return (
    <div className="py-8 sm:py-10 relative z-[1]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-7">
        {/* Luxury Bespoke Studio Hero Header */}
        <div
          className="rounded-3xl p-6 sm:p-9 text-white relative overflow-hidden shadow-[0_24px_60px_-28px_rgba(36,9,20,0.65)] border border-white/10"
          style={{
            background: `linear-gradient(135deg, ${primary} 0%, #240914 58%, #140509 100%)`,
          }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#F2C978]/85 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#F2C978]/14 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 left-1/3 w-64 h-64 rounded-full bg-[#A5374F]/22 blur-3xl"
          />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#FEB693]">
                <Award className="w-3.5 h-3.5" />
                <span>Bespoke Patisserie &amp; Pre-Booking Studio</span>
              </p>
              <h1
                className="font-display text-2xl sm:text-4xl lg:text-[42px] font-bold mt-1.5 leading-[1.12]"
                style={{
                  textWrap: 'balance',
                  ...(theme?.displayFont
                    ? { fontFamily: `"${theme.displayFont}", Georgia, serif` }
                    : {}),
                }}
              >
                Design Your Dream Cake &amp; Lock Every Colour Detail
              </h1>
              <p className="text-xs sm:text-sm text-white/80 mt-2.5 leading-relaxed max-w-xl">
                Upload any inspiration photo or tap a chef-approved signature cake, fine-tune exact frosting &amp; drip HEX colours, preview your piped plaque live, and lock your complete #OMS-CAKE blueprint for zero confusion.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5 shrink-0 w-full sm:w-auto">
              <div className="rounded-2xl bg-white/10 backdrop-blur-xs border border-white/15 px-3.5 py-3 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#FEB693]">
                  Serves
                </p>
                <p className="font-mono text-sm sm:text-base font-bold text-white mt-0.5 tabular-nums">
                  {minServings}–{maxServings}
                </p>
              </div>
              <div className="rounded-2xl bg-white/10 backdrop-blur-xs border border-white/15 px-3.5 py-3 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#FEB693]">
                  Ready
                </p>
                <p
                  className={`font-mono text-sm sm:text-base font-bold mt-0.5 tabular-nums ${
                    readinessPercent === 100 ? 'text-emerald-300' : 'text-white'
                  }`}
                >
                  {readinessPercent}%
                </p>
              </div>
              <div className="rounded-2xl bg-white/10 backdrop-blur-xs border border-white/15 px-3.5 py-3 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#FEB693]">
                  Estimate
                </p>
                <p className="font-mono text-sm sm:text-base font-bold text-white mt-0.5 tabular-nums">
                  ₹{estimatedTotal.toLocaleString('en-IN')}
                </p>
              </div>
            </div>
          </div>

          {/* Interactive Step Journey Strip */}
          <div className="relative z-10 mt-6 pt-4 border-t border-white/12 grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { id: 'cake-step-01', num: '01', label: 'Reference Photo', done: stepStatuses.s1 },
              { id: 'cake-step-02', num: '02', label: 'Size, Colours & Plaque', done: stepStatuses.s2 },
              { id: 'cake-step-03', num: '03', label: 'Luxury Brands', done: stepStatuses.s3 },
              { id: 'cake-step-04', num: '04', label: 'Lock & Book', done: stepStatuses.s4 },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => scrollToStep(st.id)}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                  st.done
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-100'
                    : 'bg-white/8 border-white/15 text-white/85 hover:bg-white/15'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full text-[10px] font-mono font-bold flex items-center justify-center shrink-0 ${
                    st.done ? 'bg-emerald-400 text-[#052E16]' : 'bg-white/20 text-white'
                  }`}
                >
                  {st.done ? <Check className="w-3 h-3" /> : st.num}
                </span>
                <span className="text-[11px] font-semibold truncate">{st.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* ADMIN-MARKED SIGNATURE CAKE EXAMPLES SHOWCASE */}
        {activeExamples.length > 0 && (
          <section className="flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <p
                  className="text-[11px] font-semibold uppercase tracking-[0.16em]"
                  style={{ color: secondary }}
                >
                  Curated by Head Pastry Chef &amp; Admin
                </p>
                <h2
                  className="font-display text-2xl font-bold text-[#1D1B17] mt-0.5"
                  style={
                    theme?.displayFont
                      ? { fontFamily: `"${theme.displayFont}", Georgia, serif` }
                      : undefined
                  }
                >
                  Admin-Marked Signature Cake Examples
                </h2>
                <p className="text-xs sm:text-sm text-[#52443D] mt-0.5">
                  Tap any chef-approved example below to pre-load its weight, frosting colour, luxury brands &amp; design into your studio in one click.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {exampleOccasions.map((occ) => (
                  <button
                    key={occ}
                    type="button"
                    onClick={() => setExampleOccFilter(occ)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      exampleOccFilter === occ
                        ? 'text-white'
                        : 'bg-[#F3EDE5] text-[#52443D] hover:text-[#1D1B17]'
                    }`}
                    style={exampleOccFilter === occ ? { backgroundColor: primary } : undefined}
                  >
                    {occ}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {filteredExamples.map((ex) => {
                const isSelected = selectedExampleId === ex.id;
                return (
                  <article
                    key={ex.id}
                    className={`rounded-2xl bg-white border overflow-hidden flex flex-col justify-between transition-all ${
                      isSelected
                        ? 'border-[#411902] ring-2 ring-[#411902]/20 shadow-md'
                        : 'border-[#D7C2B9]/80 hover:border-[#411902]/60 hover:shadow-sm'
                    }`}
                  >
                    <div>
                      <div className="relative aspect-[4/3] w-full bg-[#F9F3EB] overflow-hidden group">
                        {ex.imageUrl ? (
                          <img
                            src={ex.imageUrl}
                            alt={ex.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-[#FFF1EE] to-[#F6E8D8] text-[#411902]">
                            <Sparkles className="w-8 h-8 mb-1.5" />
                            <span className="text-xs font-semibold">{ex.occasion}</span>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => setZoomExample(ex)}
                          aria-label={`Inspect ${ex.title}`}
                          className="absolute bottom-2.5 right-2.5 w-8 h-8 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <ZoomIn className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="p-4 flex flex-col gap-1.5">
                        <p className="text-[11px] font-medium text-[#6E5C53] flex items-center gap-1.5 flex-wrap">
                          <span>
                            {ex.weightKg} kg · {ex.tiers} {ex.tiers === 1 ? 'Tier' : 'Tiers'} ·
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <CakeShapeIcon
                              shape={ex.shape}
                              className="w-3 h-3 shrink-0"
                            />
                            <span>{ex.shape}</span>
                          </span>
                          {ex.featuredByAdmin ? <span>· Admin Marked</span> : null}
                        </p>
                        <h3 className="font-display text-base font-bold text-[#1D1B17] leading-snug line-clamp-2">
                          {ex.title}
                        </h3>
                        <p className="text-xs text-[#52443D] line-clamp-2 leading-relaxed">
                          {ex.tagline}
                        </p>
                      </div>
                    </div>

                    <div className="mx-4 pt-3 pb-4 border-t border-[#D7C2B9]/45 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="block font-mono text-sm font-bold text-[#411902] tabular-nums">
                          ₹{ex.baseEstimateInr.toLocaleString('en-IN')}
                        </span>
                        {ex.chefBadge && (
                          <span className="block text-[10px] font-semibold text-[#A5374F] truncate">
                            {ex.chefBadge}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => applyExampleToStudio(ex, true)}
                        className="px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                        style={{
                          backgroundColor: isSelected ? '#1E6B43' : primary,
                          color: '#FFFFFF',
                        }}
                      >
                        {isSelected ? 'Loaded ✓' : 'Load Design'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* Main 2-Column Interactive Studio + Live Locked Blueprint */}
        <div ref={studioWorkbenchRef} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start scroll-mt-20">
          {/* LEFT 7 COLS: Interactive Designer */}
          <div className="lg:col-span-7 flex flex-col gap-5">
            {isLocked && lockedDesign && (
              <div className="rounded-2xl bg-[#ECFDF5] border border-[#1E6B43]/35 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <Lock className="w-5 h-5 text-[#1E6B43] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-bold text-[#1D1B17]">
                      Blueprint Locked: <span className="font-mono text-[#1E6B43]">{lockedDesign.lockCode}</span>
                    </p>
                    <p className="text-xs text-[#52443D]">
                      Every layer, inscription, reference photo, and brand ingredient is sealed. Unlock only if you want to edit before booking.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setLockedDesign(null);
                    setDeskSentNotice(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-[#1E6B43]/40 text-xs font-semibold text-[#1E6B43] hover:bg-[#1E6B43] hover:text-white transition-colors cursor-pointer"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Unlock to Edit</span>
                </button>
              </div>
            )}

            {/* SECTION 1: Upload Customer Reference Design Photo */}
            <section
              id="cake-step-01"
              className={`scroll-mt-24 rounded-3xl bg-white border border-[#D7C2B9]/80 p-5 sm:p-6 flex flex-col gap-4 shadow-xs ${
                isLocked ? 'opacity-75 pointer-events-none select-none' : ''
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span
                    className="text-[11px] font-bold uppercase tracking-wider"
                    style={{ color: secondary }}
                  >
                    Step 01 · Inspiration &amp; Design Photo
                  </span>
                  <h2 className="font-display text-xl font-bold text-[#1D1B17]">
                    Upload Your Custom Cake Reference Photo
                  </h2>
                </div>
                {referenceImageUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setReferenceImageUrl('');
                      setReferenceImageName('');
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C1C] hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove Photo</span>
                  </button>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleUploadReferenceFile}
                className="sr-only"
              />

              <div
                role="button"
                tabIndex={0}
                aria-label="Upload or drag and drop your custom cake reference photo"
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragEnter={handleDragEnterPhoto}
                onDragOver={handleDragOverPhoto}
                onDragLeave={handleDragLeavePhoto}
                onDrop={handleDropPhoto}
                className={`w-full rounded-2xl border-2 border-dashed p-6 flex flex-col items-center justify-center text-center gap-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#411902] ${
                  isDraggingPhoto
                    ? 'border-[#411902] bg-[#FFEFE3] ring-4 ring-[#411902]/15 scale-[1.01]'
                    : 'border-[#D7C2B9] hover:border-[#411902] bg-[#FFF8F0]/70'
                }`}
              >
                <div
                  className={`w-12 h-12 rounded-full border flex items-center justify-center shadow-xs transition-colors ${
                    isDraggingPhoto
                      ? 'bg-[#411902] border-[#411902] text-white'
                      : 'bg-white border-[#D7C2B9] text-[#411902]'
                  }`}
                >
                  {uploadingImage ? (
                    <Sparkles className="w-5 h-5" />
                  ) : (
                    <UploadCloud className="w-5 h-5" />
                  )}
                </div>
                <p className="text-sm font-bold text-[#1D1B17]">
                  {uploadingImage
                    ? 'Optimizing & saving your cake photo...'
                    : isDraggingPhoto
                      ? 'Drop Your Cake Photo Right Here!'
                      : referenceImageUrl
                        ? 'Drag & Drop or Click to Replace Cake Design Photo'
                        : 'Drag & Drop or Click to Upload Cake Design Photo (PNG / JPG / WEBP)'}
                </p>
                <p className="text-xs text-[#6E5C53] max-w-md">
                  Drag any Pinterest photo, birthday screenshot, or hand sketch straight from your computer or tap to browse — our cake artists use it directly alongside your selected brands.
                </p>
              </div>
              <ImageUrlInputBar
                compact
                className="mt-1"
                showLibraryButton={mode === 'admin'}
                label="Or Paste Reference Photo URL"
                placeholder="https://... (Cloudinary, R2, ImageKit, ImgBB or /images/...)"
                initialValue={
                  referenceImageUrl && !referenceImageUrl.startsWith('data:')
                    ? referenceImageUrl
                    : ''
                }
                onApply={(url, provider) => {
                  setReferenceImageUrl(url);
                  setReferenceImageName(`External URL (${provider})`);
                  onNotify?.(`Cake reference photo URL attached (${provider}).`);
                }}
                onError={(msg) => onNotify?.(msg)}
              />

              {/* Quick Parlour Style Inspirations (synced live from Admin Cake Examples) */}
              {activeExamples.some((ex) => Boolean(ex.imageUrl?.trim())) && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-[#85746C]">
                    Or pick a studio base look:
                  </span>
                  {activeExamples
                    .filter((ex) => Boolean(ex.imageUrl?.trim()))
                    .map((ex) => (
                      <button
                        key={ex.id}
                        type="button"
                        onClick={() => {
                          setReferenceImageUrl(ex.imageUrl);
                          setReferenceImageName(ex.title);
                        }}
                        className={`inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full border text-xs font-semibold transition-colors cursor-pointer ${
                          referenceImageUrl === ex.imageUrl
                            ? 'border-[#411902] bg-[#411902] text-white'
                            : 'border-[#D7C2B9] bg-[#FFF8F0] text-[#411902] hover:bg-[#F3EDE5]'
                        }`}
                      >
                        <img
                          src={ex.imageUrl}
                          alt={ex.title}
                          referrerPolicy="no-referrer"
                          className="w-5 h-5 rounded-full object-cover"
                        />
                        <span>{ex.title}</span>
                      </button>
                    ))}
                </div>
              )}
            </section>

            {/* SECTION 2: Cake Dimensions, Tiers, Colours & Name Plaque */}
            <section
              id="cake-step-02"
              className={`scroll-mt-24 rounded-3xl bg-white border border-[#D7C2B9]/80 p-5 sm:p-6 flex flex-col gap-4 shadow-xs ${
                isLocked ? 'opacity-75 pointer-events-none select-none' : ''
              }`}
            >
              <div>
                <span
                  className="text-[11px] font-bold uppercase tracking-wider"
                  style={{ color: secondary }}
                >
                  Step 02 · Architecture &amp; Name Plaque
                </span>
                <h2 className="font-display text-xl font-bold text-[#1D1B17]">
                  Size, Tiers, Shape &amp; Custom Inscription
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1 text-xs font-semibold text-[#52443D]">
                  <span>Cake Title / Theme Label</span>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Royal Rose Biscoff Birthday Cake"
                    className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFF8F0]/50 text-[14px] sm:text-sm font-medium text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-semibold text-[#52443D]">
                  <span>Celebration Occasion</span>
                  <select
                    value={occasion}
                    onChange={(e) => setOccasion(e.target.value)}
                    className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-white text-[14px] sm:text-sm font-medium text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                  >
                    {OCCASIONS.map((occ) => (
                      <option key={occ} value={occ}>
                        {occ}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Weight & Tiers */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#52443D]">Weight</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {WEIGHT_OPTIONS.map((w) => (
                      <button
                        key={w.kg}
                        type="button"
                        onClick={() => setWeightKg(w.kg)}
                        className={`px-2.5 py-2 rounded-xl border text-left text-[11px] font-semibold cursor-pointer transition-colors ${
                          weightKg === w.kg
                            ? 'bg-[#411902] text-white border-[#411902]'
                            : 'bg-[#FFF8F0]/60 text-[#411902] border-[#D7C2B9]'
                        }`}
                      >
                        {w.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-3">
                  <div>
                    <span className="block text-xs font-semibold text-[#52443D] mb-1.5">
                      Tier Structure
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {([1, 2, 3] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setTiers(t)}
                          className={`py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                            tiers === t
                              ? 'bg-[#411902] text-white border-[#411902]'
                              : 'bg-[#FFF8F0]/60 text-[#411902] border-[#D7C2B9]'
                          }`}
                        >
                          {t} {t === 1 ? 'Tier' : 'Tiers'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-[#52443D] mb-1.5">
                      Cake Silhouette Shape
                    </span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {SHAPES.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setShape(s)}
                          className={`py-2 rounded-xl border text-[11px] font-semibold cursor-pointer ${
                            shape === s
                              ? 'bg-[#A5374F] text-white border-[#A5374F]'
                              : 'bg-[#FFF8F0]/60 text-[#411902] border-[#D7C2B9]'
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* 1-Tap Signature Mood Palettes */}
              <div className="rounded-2xl bg-[#FAF3EA] border border-[#E6D5C3] p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#411902] inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#C98A1A]" />
                    <span>1-Tap Signature Colour Palettes</span>
                  </span>
                  <span className="text-[10.5px] text-[#6E5C53]">Or customise any colour below</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {SIGNATURE_MOOD_PALETTES.map((pal) => {
                    const active =
                      frostingColorHex.toUpperCase() === pal.frost.toUpperCase() &&
                      accentColorHex.toUpperCase() === pal.accent.toUpperCase();
                    return (
                      <button
                        key={pal.label}
                        type="button"
                        onClick={() => {
                          setFrostingColorHex(pal.frost.toUpperCase());
                          setAccentColorHex(pal.accent.toUpperCase());
                          setTopAccentColorHex(pal.accent.toUpperCase());
                          setBottomAccentColorHex(pal.accent.toUpperCase());
                        }}
                        className={`inline-flex items-center gap-1.5 pl-1.5 pr-3 py-1 rounded-full border text-[11px] font-semibold transition-all cursor-pointer ${
                          active
                            ? 'bg-[#411902] text-white border-[#411902] shadow-xs'
                            : 'bg-white text-[#411902] border-[#D7C2B9] hover:border-[#411902]'
                        }`}
                      >
                        <span className="inline-flex items-center -space-x-1.5">
                          <span
                            className="w-4 h-4 rounded-full border border-black/15"
                            style={{ backgroundColor: pal.frost }}
                          />
                          <span
                            className="w-4 h-4 rounded-full border border-black/15"
                            style={{ backgroundColor: pal.accent }}
                          />
                        </span>
                        <span>{pal.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Color Swatches + Theme-Style Custom Color Pickers */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#52443D]">
                      Outer Frosting Tone
                    </span>
                    <span className="font-mono text-[10.5px] font-semibold text-[#6E5C53] uppercase">
                      {frostingColorHex}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {FROSTING_SWATCHES.map((sw) => {
                      const isSelected =
                        frostingColorHex.toLowerCase() === sw.hex.toLowerCase();
                      return (
                        <button
                          key={sw.hex}
                          type="button"
                          title={sw.name}
                          onClick={() => setFrostingColorHex(sw.hex.toUpperCase())}
                          className={`w-8 h-8 rounded-full border-2 cursor-pointer transition-transform ${
                            isSelected
                              ? 'border-[#411902] scale-110 ring-2 ring-[#411902]/25'
                              : 'border-[#D7C2B9]'
                          }`}
                          style={{ backgroundColor: sw.hex }}
                        />
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-2 p-1.5 rounded-xl border border-[#D7C2B9]/80 bg-[#FFF8F0]/50">
                    <label
                      title="Click to pick any Outer Frosting colour"
                      className="relative w-7 h-7 rounded-full border-2 border-[#D7C2B9] hover:border-[#411902] shadow-inner shrink-0 cursor-pointer overflow-hidden transition-colors"
                      style={{
                        backgroundColor: /^#[0-9A-Fa-f]{6}$/.test(frostingColorHex)
                          ? frostingColorHex
                          : '#FFF4E6',
                      }}
                    >
                      <input
                        type="color"
                        value={/^#[0-9A-Fa-f]{6}$/.test(frostingColorHex) ? frostingColorHex : '#FFF4E6'}
                        onChange={(e) => setFrostingColorHex(e.target.value.toUpperCase())}
                        aria-label="Outer Frosting Tone color picker"
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                    </label>
                    <input
                      type="text"
                      maxLength={7}
                      value={frostingColorHex}
                      onChange={(e) => {
                        const val = e.target.value.trim();
                        if (/^#?[0-9A-Fa-f]{0,6}$/.test(val)) {
                          setFrostingColorHex(val.startsWith('#') ? val.toUpperCase() : `#${val.toUpperCase()}`);
                        }
                      }}
                      placeholder="#FFF4E6"
                      aria-label="Outer Frosting Tone hex code"
                      className="w-full bg-transparent font-mono text-xs font-semibold text-[#1D1B17] focus:outline-none uppercase"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#52443D]">
                      Drip &amp; Piping Accent Colour
                    </span>
                    <span className="font-mono text-[10.5px] font-semibold text-[#6E5C53] uppercase">
                      {accentColorHex}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {ACCENT_SWATCHES.map((sw) => {
                      const isSelected =
                        accentColorHex.toLowerCase() === sw.hex.toLowerCase();
                      return (
                        <button
                          key={sw.hex}
                          type="button"
                          title={sw.name}
                          onClick={() => setAccentColorHex(sw.hex.toUpperCase())}
                          className={`w-8 h-8 rounded-full border-2 cursor-pointer transition-transform ${
                            isSelected
                              ? 'border-[#411902] scale-110 ring-2 ring-[#411902]/25'
                              : 'border-[#D7C2B9]'
                          }`}
                          style={{ backgroundColor: sw.hex }}
                        />
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-2 p-1.5 rounded-xl border border-[#D7C2B9]/80 bg-[#FFF8F0]/50">
                    <label
                      title="Click to pick any Drip & Piping Accent colour"
                      className="relative w-7 h-7 rounded-full border-2 border-[#D7C2B9] hover:border-[#411902] shadow-inner shrink-0 cursor-pointer overflow-hidden transition-colors"
                      style={{
                        backgroundColor: /^#[0-9A-Fa-f]{6}$/.test(accentColorHex)
                          ? accentColorHex
                          : '#C98A1A',
                      }}
                    >
                      <input
                        type="color"
                        value={/^#[0-9A-Fa-f]{6}$/.test(accentColorHex) ? accentColorHex : '#C98A1A'}
                        onChange={(e) => {
                          const v = e.target.value.toUpperCase();
                          setAccentColorHex(v);
                          setTopAccentColorHex(v);
                          setBottomAccentColorHex(v);
                        }}
                        aria-label="Drip & Piping Accent Colour color picker"
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                    </label>
                    <input
                      type="text"
                      maxLength={7}
                      value={accentColorHex}
                      onChange={(e) => {
                        const val = e.target.value.trim();
                        if (/^#?[0-9A-Fa-f]{0,6}$/.test(val)) {
                          const normalized = val.startsWith('#') ? val.toUpperCase() : `#${val.toUpperCase()}`;
                          setAccentColorHex(normalized);
                          setTopAccentColorHex(normalized);
                          setBottomAccentColorHex(normalized);
                        }
                      }}
                      placeholder="#C98A1A"
                      aria-label="Drip & Piping Accent Colour hex code"
                      className="w-full bg-transparent font-mono text-xs font-semibold text-[#1D1B17] focus:outline-none uppercase"
                    />
                  </div>
                </div>
              </div>

              {/* Independent Bespoke Decoration & Piping Studio */}
              <div className="rounded-2xl border border-[#D7C2B9]/85 bg-[#FFFBF5] p-4 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#A5374F]">
                      Individual Decoration &amp; Piping Designer
                    </p>
                    <p className="text-[11.5px] text-[#6E5C53]">
                      Customise drip placement, top crown, bottom piping &amp; colours independently for this cake.
                    </p>
                  </div>
                </div>

                {/* Drip Placement + Style */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-semibold text-[#52443D]">Drip Placement</span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {DRIP_PLACEMENT_OPTIONS.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setDripPlacement(opt)}
                          className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold cursor-pointer transition-colors ${
                            dripPlacement === opt
                              ? 'bg-[#411902] text-white border-[#411902]'
                              : 'bg-white text-[#411902] border-[#D7C2B9] hover:border-[#411902]'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-semibold text-[#52443D]">Drip Style</span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {DRIP_STYLE_OPTIONS.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setDripStyle(opt)}
                          className={`px-2 py-1.5 rounded-xl border text-[10.5px] font-semibold cursor-pointer transition-colors ${
                            dripStyle === opt
                              ? 'bg-[#A5374F] text-white border-[#A5374F]'
                              : 'bg-white text-[#411902] border-[#D7C2B9] hover:border-[#A5374F]'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Independent Top Accent & Bottom Piping Colours */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-[#E6D5C3]/75">
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#52443D]">Top Drip &amp; Crown Colour</span>
                      <span className="font-mono text-[10.5px] font-semibold text-[#6E5C53]">
                        {topAccentColorHex}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {ACCENT_SWATCHES.map((sw) => (
                        <button
                          key={`top-${sw.hex}`}
                          type="button"
                          title={`Top: ${sw.name}`}
                          onClick={() => setTopAccentColorHex(sw.hex.toUpperCase())}
                          className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform ${
                            topAccentColorHex.toLowerCase() === sw.hex.toLowerCase()
                              ? 'border-[#411902] scale-110 ring-2 ring-[#411902]/20'
                              : 'border-[#D7C2B9]'
                          }`}
                          style={{ backgroundColor: sw.hex }}
                        />
                      ))}
                      <label
                        title="Custom Top Accent colour"
                        className="relative w-6 h-6 rounded-full border-2 border-[#411902]/45 shadow-inner shrink-0 cursor-pointer overflow-hidden"
                        style={{
                          backgroundColor: HEX_COLOR_RE.test(topAccentColorHex)
                            ? topAccentColorHex
                            : '#C98A1A',
                        }}
                      >
                        <input
                          type="color"
                          value={HEX_COLOR_RE.test(topAccentColorHex) ? topAccentColorHex : '#C98A1A'}
                          onChange={(e) => setTopAccentColorHex(e.target.value.toUpperCase())}
                          aria-label="Top Drip & Crown Colour picker"
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#52443D]">Bottom Piping Colour</span>
                      <button
                        type="button"
                        onClick={() => setBottomAccentColorHex(topAccentColorHex)}
                        className="text-[10.5px] font-semibold text-[#A5374F] hover:underline cursor-pointer"
                      >
                        Match Top
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {ACCENT_SWATCHES.map((sw) => (
                        <button
                          key={`bot-${sw.hex}`}
                          type="button"
                          title={`Bottom: ${sw.name}`}
                          onClick={() => setBottomAccentColorHex(sw.hex.toUpperCase())}
                          className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform ${
                            bottomAccentColorHex.toLowerCase() === sw.hex.toLowerCase()
                              ? 'border-[#411902] scale-110 ring-2 ring-[#411902]/20'
                              : 'border-[#D7C2B9]'
                          }`}
                          style={{ backgroundColor: sw.hex }}
                        />
                      ))}
                      <label
                        title="Custom Bottom Piping colour"
                        className="relative w-6 h-6 rounded-full border-2 border-[#411902]/45 shadow-inner shrink-0 cursor-pointer overflow-hidden"
                        style={{
                          backgroundColor: HEX_COLOR_RE.test(bottomAccentColorHex)
                            ? bottomAccentColorHex
                            : '#C98A1A',
                        }}
                      >
                        <input
                          type="color"
                          value={HEX_COLOR_RE.test(bottomAccentColorHex) ? bottomAccentColorHex : '#C98A1A'}
                          onChange={(e) => setBottomAccentColorHex(e.target.value.toUpperCase())}
                          aria-label="Bottom Piping Colour picker"
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        />
                      </label>
                    </div>
                  </div>
                </div>

                {/* Top Crown & Bottom Border Styles */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-[#E6D5C3]/75">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-semibold text-[#52443D]">Top Crown Design</span>
                    <div className="flex flex-wrap gap-1.5">
                      {TOP_BORDER_OPTIONS.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setTopBorderStyle(opt)}
                          className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold cursor-pointer transition-colors ${
                            topBorderStyle === opt
                              ? 'bg-[#411902] text-white border-[#411902]'
                              : 'bg-white text-[#411902] border-[#D7C2B9] hover:border-[#411902]'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-semibold text-[#52443D]">Bottom Border Piping</span>
                    <div className="flex flex-wrap gap-1.5">
                      {BOTTOM_BORDER_OPTIONS.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setBottomBorderStyle(opt)}
                          className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold cursor-pointer transition-colors ${
                            bottomBorderStyle === opt
                              ? 'bg-[#411902] text-white border-[#411902]'
                              : 'bg-white text-[#411902] border-[#D7C2B9] hover:border-[#411902]'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Side Texture, Finish & Garnish Scatter */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#E6D5C3]/75">
                  <label className="flex flex-col gap-1 text-xs font-semibold text-[#52443D]">
                    <span>Side Wall Texture</span>
                    <select
                      value={sideTexture}
                      onChange={(e) => setSideTexture(e.target.value as CakeSideTexture)}
                      className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-white text-[14px] sm:text-sm font-medium text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                    >
                      {SIDE_TEXTURE_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1 text-xs font-semibold text-[#52443D]">
                    <span>Surface Finish</span>
                    <select
                      value={surfaceFinish}
                      onChange={(e) => setSurfaceFinish(e.target.value as CakeSurfaceFinish)}
                      className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-white text-[14px] sm:text-sm font-medium text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                    >
                      {SURFACE_FINISH_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1 text-xs font-semibold text-[#52443D]">
                    <span>Garnish Scatter</span>
                    <select
                      value={garnishScatter}
                      onChange={(e) => setGarnishScatter(e.target.value as CakeGarnishScatter)}
                      className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-white text-[14px] sm:text-sm font-medium text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                    >
                      {GARNISH_SCATTER_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              {/* Piped Name / Birthday Wish Plaque */}
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 pt-1">
                <label className="sm:col-span-3 flex flex-col gap-1 text-xs font-semibold text-[#52443D]">
                  <span>Name / Message Written on Cake Plaque *</span>
                  <input
                    type="text"
                    maxLength={45}
                    value={inscriptionText}
                    onChange={(e) => setInscriptionText(e.target.value)}
                    placeholder="e.g. Happy Birthday Ananya!"
                    className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFF8F0]/50 text-[14px] sm:text-sm font-medium text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                  />
                </label>

                <label className="sm:col-span-2 flex flex-col gap-1 text-xs font-semibold text-[#52443D]">
                  <span>Calligraphy Font Style</span>
                  <select
                    value={inscriptionStyle}
                    onChange={(e) =>
                      setInscriptionStyle(
                        e.target.value as 'Royal Script' | 'Classic Serif' | 'Modern Clean'
                      )
                    }
                    className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-white text-[14px] sm:text-sm font-medium text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                  >
                    <option value="Royal Script">Royal Script</option>
                    <option value="Classic Serif">Classic Serif</option>
                    <option value="Modern Clean">Modern Clean</option>
                  </select>
                </label>
              </div>

              {/* Pre-Booking Date, Slot, Dietary & Chef Notes */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="flex flex-col gap-1 text-xs font-semibold text-[#52443D]">
                  <span>Celebration Date *</span>
                  <input
                    type="date"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-white font-mono text-[14px] sm:text-sm font-medium text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-semibold text-[#52443D]">
                  <span>Delivery / Pickup Slot</span>
                  <select
                    value={eventSlot}
                    onChange={(e) => setEventSlot(e.target.value)}
                    className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-white text-[14px] sm:text-sm font-medium text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                  >
                    {DELIVERY_SLOTS.map((sl) => (
                      <option key={sl} value={sl}>
                        {sl}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-xs font-semibold text-[#52443D]">
                  <span>Dietary Assurance</span>
                  <select
                    value={dietaryPreference}
                    onChange={(e) => setDietaryPreference(e.target.value)}
                    className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-white text-[14px] sm:text-sm font-medium text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                  >
                    <option value="100% Pure Veg · Eggless">100% Pure Veg · Eggless</option>
                    <option value="Sugar-Conscious Eggless">Sugar-Conscious Eggless</option>
                    <option value="Nut-Free Eggless">Nut-Free Eggless</option>
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-1 text-xs font-semibold text-[#52443D]">
                <span>Special Chef Instructions (Optional)</span>
                <textarea
                  rows={2}
                  value={chefNotes}
                  onChange={(e) => setChefNotes(e.target.value)}
                  placeholder="Describe floral placement, sweetness preference, candle count, or packaging notes..."
                  className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFF8F0]/50 text-[14px] sm:text-sm font-medium text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                />
              </label>
            </section>

            {/* SECTION 3: Verified Luxury Ingredient Brands & Special Materials */}
            <section
              id="cake-step-03"
              className={`scroll-mt-24 rounded-3xl bg-white border border-[#D7C2B9]/80 p-5 sm:p-6 flex flex-col gap-5 shadow-xs ${
                isLocked ? 'opacity-75 pointer-events-none select-none' : ''
              }`}
            >
              <div>
                <span
                  className="text-[11px] font-bold uppercase tracking-wider"
                  style={{ color: secondary }}
                >
                  Step 03 · Verified Luxury Brands &amp; Special Decorations
                </span>
                <h2 className="font-display text-xl font-bold text-[#1D1B17]">
                  Inspect Exact Ingredient Brands, Origins &amp; Pure Veg Purity
                </h2>
              </div>

              {(
                [
                  { cat: 'base', label: '1. Artisan Sponge Base', multi: false },
                  { cat: 'filling', label: '2. Inside Signature Filling', multi: false },
                  { cat: 'frosting', label: '3. Outer Frosting & Coating', multi: false },
                  {
                    cat: 'decor',
                    label: '4. Special Decoration Materials (Select Any Combination)',
                    multi: true,
                  },
                  { cat: 'topper', label: '5. Name Plaque & Keepsake Topper', multi: false },
                ] as const
              ).map(({ cat, label, multi }) => {
                const list = byCategory[cat];
                if (list.length === 0) return null;
                return (
                  <div key={cat} className="flex flex-col gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#411902]">
                      {label}
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {list.map((mat) => {
                        const selected =
                          cat === 'base'
                            ? baseId === mat.id
                            : cat === 'filling'
                              ? fillingId === mat.id
                              : cat === 'frosting'
                                ? frostingId === mat.id
                                : cat === 'topper'
                                  ? topperId === mat.id
                                  : decorIds.includes(mat.id);

                        return (
                          <button
                            key={mat.id}
                            type="button"
                            onClick={() => {
                              if (multi) {
                                toggleDecorMaterial(mat.id);
                              } else if (cat === 'base') {
                                setBaseId(mat.id);
                              } else if (cat === 'filling') {
                                setFillingId(mat.id);
                              } else if (cat === 'frosting') {
                                setFrostingId(mat.id);
                              } else if (cat === 'topper') {
                                setTopperId(mat.id);
                              }
                            }}
                            className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                              selected
                                ? 'bg-[#FFF8F0] border-[#411902] ring-1 ring-[#411902]/25'
                                : 'bg-white border-[#D7C2B9]/75 hover:border-[#411902]/50'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-2.5 min-w-0">
                                <span
                                  className="w-4 h-4 rounded-full border border-black/15 shrink-0 mt-0.5"
                                  style={{ backgroundColor: mat.swatchColor }}
                                />
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-[#1D1B17] leading-snug">
                                    {mat.name}
                                  </p>
                                  <p className="text-[11px] font-semibold text-[#A5374F] mt-0.5">
                                    {mat.brandName}
                                  </p>
                                </div>
                              </div>
                              <span
                                className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border ${
                                  selected
                                    ? 'bg-[#411902] border-[#411902] text-white'
                                    : 'border-[#D7C2B9] bg-white'
                                }`}
                              >
                                {selected && <Check className="w-3 h-3" />}
                              </span>
                            </div>

                            <p className="text-[11px] text-[#52443D] leading-relaxed line-clamp-2">
                              {mat.description}
                            </p>

                            <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#D7C2B9]/40 text-[10px]">
                              <span className="font-medium text-[#6E5C53] truncate">
                                {mat.gradeLabel} · {mat.purityTag}
                              </span>
                              <span className="font-mono font-bold text-[#411902] tabular-nums shrink-0">
                                {mat.priceDelta > 0 ? `+₹${mat.priceDelta}` : 'Included'}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </section>
          </div>

          {/* RIGHT 5 COLS: Sticky Live Blueprint + Lock & Book Bar */}
          <div className="lg:col-span-5 lg:sticky lg:top-20 flex flex-col gap-4">
            <CakeBlueprintPreview
              title={title}
              occasion={occasion}
              weightKg={weightKg}
              shape={shape}
              tiers={tiers}
              frostingColorHex={frostingColorHex}
              accentColorHex={accentColorHex}
              topAccentColorHex={topAccentColorHex}
              bottomAccentColorHex={bottomAccentColorHex}
              dripPlacement={dripPlacement}
              dripStyle={dripStyle}
              topBorderStyle={topBorderStyle}
              bottomBorderStyle={bottomBorderStyle}
              sideTexture={sideTexture}
              surfaceFinish={surfaceFinish}
              garnishScatter={garnishScatter}
              inscriptionText={inscriptionText}
              inscriptionStyle={inscriptionStyle}
              referenceImageUrl={referenceImageUrl || undefined}
              referenceImageName={referenceImageName || undefined}
              dietaryPreference={dietaryPreference}
              eventDate={eventDate}
              eventSlot={eventSlot}
              selectedMaterials={selectedMaterials}
              estimatedTotal={estimatedTotal}
              locked={isLocked}
              lockCode={lockedDesign?.lockCode}
              primaryColor={primary}
              secondaryColor={secondary}
              readinessDone={completedChecksCount}
              readinessTotal={validationChecks.length}
            />

            {/* Lock & Action Console */}
            <div
              id="cake-step-04"
              className="scroll-mt-24 rounded-3xl bg-white border border-[#D7C2B9]/85 p-5 flex flex-col gap-3.5 shadow-sm"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  disabled={isLocked}
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Your Name *"
                  className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFF8F0]/50 text-[14px] sm:text-sm font-medium text-[#1D1B17] disabled:opacity-65 focus:outline-none focus:border-[#411902]"
                />
                <input
                  type="tel"
                  disabled={isLocked}
                  value={guestPhone}
                  onChange={(e) => setGuestPhone(e.target.value)}
                  placeholder="WhatsApp Mobile (10 digits) *"
                  className="px-3.5 py-2.5 rounded-xl border border-[#D7C2B9] bg-[#FFF8F0]/50 font-mono text-[14px] sm:text-sm font-medium text-[#1D1B17] disabled:opacity-65 focus:outline-none focus:border-[#411902]"
                />
              </div>

              {/* Strict Completeness Checklist */}
              {!isLocked && (
                <div
                  className={`rounded-2xl border p-3 flex flex-col gap-2 text-xs ${
                    isDesignComplete
                      ? 'bg-[#ECFDF5] border-[#1E6B43]/30 text-[#1E6B43]'
                      : 'bg-[#FFF7ED] border-[#C98A1A]/35 text-[#7C2D12]'
                  }`}
                >
                  <p className="font-semibold flex items-center justify-between gap-2">
                    <span>
                      {isDesignComplete
                        ? 'All required cake details complete — ready to lock!'
                        : `Complete ${missingChecks.length} required detail${missingChecks.length === 1 ? '' : 's'} before locking:`}
                    </span>
                    <span className="font-mono text-[11px] font-bold">
                      {completedChecksCount}/{validationChecks.length}
                    </span>
                  </p>
                  {!isDesignComplete && (
                    <div className="flex flex-wrap gap-1.5">
                      {missingChecks.map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => scrollToStep(item.stepId)}
                          className="px-2.5 py-1 rounded-full bg-white border border-[#C98A1A]/45 text-[#9A3412] text-[10.5px] font-semibold hover:bg-[#FFEDD5] transition-colors cursor-pointer"
                        >
                          + {item.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {!isLocked ? (
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => handleLockBlueprint(false)}
                    className={`w-full py-3.5 px-5 rounded-full text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer ${
                      isDesignComplete ? 'hover:opacity-95' : 'opacity-75 hover:opacity-90'
                    }`}
                    style={{ backgroundColor: isDesignComplete ? primary : '#85746C' }}
                  >
                    <Lock className="w-4 h-4" />
                    <span>
                      {isDesignComplete
                        ? 'Lock Cake Design & Generate #OMS Code'
                        : 'Complete Details to Lock Cake Design'}
                    </span>
                  </button>
                  {mode === 'storefront' && (
                    <button
                      type="button"
                      onClick={() => handleLockBlueprint(true)}
                      className="w-full py-2.5 px-5 rounded-full border border-[#411902] text-[#411902] hover:bg-[#FFF8F0] text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Lock &amp; Send Design Directly to Bakery Desk</span>
                    </button>
                  )}
                </div>
              ) : (
                lockedDesign && (
                  <div className="flex flex-col gap-2.5">
                    {mode === 'storefront' && (
                      <>
                        {isStoreOpen ? (
                          <button
                            type="button"
                            onClick={() => onAddLockedCakeToCart?.(lockedDesign)}
                            className="w-full py-3.5 px-5 rounded-full bg-[#1E6B43] hover:bg-[#165333] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                          >
                            <ShoppingBag className="w-4 h-4" />
                            <span className="font-mono tabular-nums">
                              Add Locked Cake ({lockedDesign.lockCode}) to Cart · ₹
                              {lockedDesign.estimatedTotal.toLocaleString('en-IN')}
                            </span>
                          </button>
                        ) : (
                          <div className="rounded-xl bg-[#FFF1F2] border border-[#A5374F]/30 px-3.5 py-2.5 text-xs text-[#881337] font-medium">
                            Online checkout is currently closed ({storeClosedReopenLabel || 'check hours'}). You can still lock &amp; send your birthday cake pre-booking to our Bakery Desk below!
                          </div>
                        )}

                        {!deskSentNotice && (
                          <button
                            type="button"
                            onClick={() => {
                              setDeskSentNotice(
                                `Locked Design ${lockedDesign.lockCode} is queued with our Pastry Chef Desk.`
                              );
                              onNotify?.(
                                `Blueprint ${lockedDesign.lockCode} confirmed for Bakery Chef Review!`
                              );
                            }}
                            className="w-full py-2.5 px-5 rounded-full border border-[#411902] text-[#411902] hover:bg-[#FFF8F0] text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Confirm Quote with Bakery Desk</span>
                          </button>
                        )}
                      </>
                    )}

                    {mode === 'admin' && onPushToOrder && (
                      <button
                        type="button"
                        onClick={() => onPushToOrder(lockedDesign)}
                        className="w-full py-3.5 px-5 rounded-full bg-[#1E6B43] hover:bg-[#165333] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <ImagePlus className="w-4 h-4" />
                        <span>Push {lockedDesign.lockCode} to Kitchen &amp; POS</span>
                      </button>
                    )}

                    {deskSentNotice && (
                      <p className="rounded-xl bg-[#ECFDF5] border border-[#1E6B43]/30 px-3.5 py-2.5 text-xs font-semibold text-[#1E6B43]">
                        {deskSentNotice}
                      </p>
                    )}
                  </div>
                )
              )}
            </div>
          </div>
        </div>

        {mode === 'storefront' && mySubmittedDesigns.length > 0 && (
          <section className="rounded-3xl bg-white border border-[#D7C2B9]/80 p-5 sm:p-7 flex flex-col gap-5 shadow-xs">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p
                  className="text-[11px] font-semibold uppercase tracking-[0.18em]"
                  style={{ color: secondary }}
                >
                  Saved on This Device
                </p>
                <h2
                  className="font-display text-xl sm:text-2xl font-bold text-[#1D1B17] mt-0.5"
                  style={
                    theme?.displayFont
                      ? { fontFamily: `"${theme.displayFont}", Georgia, serif` }
                      : undefined
                  }
                >
                  Your Submitted Cake Designs ({mySubmittedDesigns.length})
                </h2>
                <p className="text-xs sm:text-sm text-[#52443D] mt-0.5">
                  Revisit the exact photo, lock code, and frosting colours you sent to our bakery desk.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {mySubmittedDesigns.map((d) => (
                <article
                  key={d.id}
                  className="rounded-2xl border border-[#D7C2B9]/80 bg-[#FFFBF6] overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="relative aspect-[16/10] w-full bg-[#F5EDE3] overflow-hidden">
                      {d.referenceImageUrl ? (
                        <img
                          src={d.referenceImageUrl}
                          alt={d.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#85746C]">
                          <Sparkles className="w-8 h-8" />
                        </div>
                      )}
                      <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-black/70 text-white font-mono text-[10px] font-bold">
                        {d.lockCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => setZoomSubmitted(d)}
                        aria-label={`View submitted cake ${d.lockCode}`}
                        className="absolute bottom-2.5 right-2.5 w-8 h-8 rounded-full bg-black/60 hover:bg-black/85 text-white flex items-center justify-center cursor-pointer"
                      >
                        <ZoomIn className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="p-4 flex flex-col gap-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display text-base font-bold text-[#1D1B17] leading-snug line-clamp-1">
                          {d.title}
                        </h3>
                        <span className="font-mono text-xs font-bold text-[#411902] shrink-0 tabular-nums">
                          ₹{d.estimatedTotal.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#6E5C53]">
                        {d.weightKg} kg · {d.tiers} {d.tiers === 1 ? 'Tier' : 'Tiers'} · {d.shape} · {d.eventDate}
                      </p>
                      <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                        <span className="inline-flex items-center gap-1.5 text-[10.5px] font-mono font-semibold text-[#411902]">
                          <span
                            className="w-4 h-4 rounded-full border border-black/15 shrink-0"
                            style={{ backgroundColor: d.frostingColorHex }}
                          />
                          {d.frostingColorHex}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-[10.5px] font-mono font-semibold text-[#411902]">
                          <span
                            className="w-4 h-4 rounded-full border border-black/15 shrink-0"
                            style={{ backgroundColor: d.accentColorHex }}
                          />
                          {d.accentColorHex}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#52443D] line-clamp-1">
                        Plaque: <strong>&ldquo;{d.inscriptionText}&rdquo;</strong>
                      </p>
                    </div>
                  </div>

                  <div className="mx-4 pb-3.5 pt-2.5 border-t border-[#E6D5C3]/70 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => loadSubmittedIntoStudio(d)}
                      className="px-3.5 py-1.5 rounded-full text-white text-[11px] font-semibold cursor-pointer hover:opacity-95"
                      style={{ backgroundColor: primary }}
                    >
                      Load Again
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setZoomSubmitted(d)}
                        className="px-3 py-1.5 rounded-full border border-[#D7C2B9] bg-white text-[11px] font-semibold text-[#411902] hover:bg-[#FFF8F0] cursor-pointer"
                      >
                        View
                      </button>
                      {confirmDeleteId === d.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => removeMySubmittedDesign(d.id)}
                            className="px-2.5 py-1 rounded-full bg-[#B91C1C] text-white text-[10px] font-bold cursor-pointer"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded-full border border-[#D7C2B9] bg-white text-[#52443D] text-[10px] font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(d.id)}
                          aria-label={`Remove ${d.lockCode} from saved list`}
                          className="w-7 h-7 rounded-full border border-[#D7C2B9] bg-white text-[#85746C] hover:text-[#B91C1C] hover:border-[#B91C1C]/40 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {mode === 'storefront' && (onNavigateGiftsDecor || onNavigateCatering) && (
          <section className="rounded-3xl bg-white border border-[#D7C2B9]/80 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5 shadow-sm">
            <div className="max-w-xl">
              <p
                className="text-[11px] font-semibold uppercase tracking-[0.18em]"
                style={{ color: secondary }}
              >
                Complete One-Stop Celebration
              </p>
              <h2
                className="font-display text-xl sm:text-2xl font-bold text-[#1D1B17] mt-1"
                style={
                  theme?.displayFont
                    ? { fontFamily: `"${theme.displayFont}", Georgia, serif` }
                    : undefined
                }
              >
                Pair Your Bespoke Cake with Matching Party Decor &amp; Age-Group Gifts
              </h2>
              <p className="text-xs sm:text-sm text-[#52443D] mt-1.5 leading-relaxed">
                Add balloon arches, LED backdrops, cake toppers, educational birthday gifts for kids &amp; students, or book a live gelato counter in the same cart.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {onNavigateGiftsDecor && (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigateGiftsDecor('decor')}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-full text-xs sm:text-sm font-semibold text-white shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
                    style={{ backgroundColor: primary }}
                  >
                    <PartyPopper className="w-4 h-4" />
                    <span>Explore Party Decor Gallery</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateGiftsDecor('gifts')}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-full border border-[#411902]/35 bg-[#FFF8F0] text-[#411902] hover:bg-[#F5E9D9] text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                  >
                    <Gift className="w-4 h-4" />
                    <span>Birthday &amp; Student Gifts</span>
                  </button>
                </>
              )}
              {onNavigateCatering && (
                <button
                  type="button"
                  onClick={onNavigateCatering}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-full border border-[#D7C2B9] bg-white text-[#1D1B17] hover:bg-[#FFF8F0] text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                >
                  <Utensils className="w-4 h-4" />
                  <span>Book Live Catering</span>
                </button>
              )}
            </div>
          </section>
        )}
      </div>

      {zoomExample &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Inspect ${zoomExample.title}`}
            onClick={() => setZoomExample(null)}
            className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-3xl bg-white overflow-hidden shadow-2xl border border-[#D7C2B9]"
            >
              <div className="relative h-[42vh] sm:h-[48vh] max-h-[420px] w-full bg-[#F9F3EB] shrink-0">
                {zoomExample.imageUrl ? (
                  <img
                    src={zoomExample.imageUrl}
                    alt={zoomExample.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain bg-[#F9F3EB]"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[#411902]">
                    <Sparkles className="w-12 h-12" />
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setZoomExample(null)}
                  aria-label="Close cake example preview"
                  className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 sm:p-6 flex flex-col gap-3 overflow-y-auto">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-[#6E5C53] flex items-center gap-1.5 flex-wrap">
                      <span>
                        {zoomExample.occasion} · {zoomExample.weightKg} kg · {zoomExample.tiers}{' '}
                        {zoomExample.tiers === 1 ? 'Tier' : 'Tiers'} ·
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <CakeShapeIcon
                          shape={zoomExample.shape}
                          className="w-3.5 h-3.5 shrink-0"
                        />
                        <span>{zoomExample.shape}</span>
                      </span>
                      {zoomExample.featuredByAdmin ? <span>· Admin Marked Signature</span> : null}
                    </p>
                    <h3 className="font-display text-2xl font-bold text-[#1D1B17] mt-0.5">
                      {zoomExample.title}
                    </h3>
                  </div>
                  <span className="font-mono text-xl font-bold text-[#411902] tabular-nums">
                    ₹{zoomExample.baseEstimateInr.toLocaleString('en-IN')}
                  </span>
                </div>

                <p className="text-sm text-[#52443D] leading-relaxed">{zoomExample.tagline}</p>

                <div className="rounded-xl bg-[#FFF8F0] border border-[#D7C2B9]/70 px-4 py-3 text-xs text-[#411902] flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Sample Piped Plaque: <strong>&ldquo;{zoomExample.defaultInscription}&rdquo;</strong>
                  </span>
                  {zoomExample.chefBadge && (
                    <span className="font-semibold text-[#A5374F]">{zoomExample.chefBadge}</span>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setZoomExample(null)}
                    className="px-4 py-2.5 rounded-full border border-[#D7C2B9] text-xs font-semibold text-[#52443D] cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = zoomExample;
                      setZoomExample(null);
                      applyExampleToStudio(target, true);
                    }}
                    className="px-5 py-2.5 rounded-full text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    style={{ backgroundColor: primary }}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Load This Design into Studio</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
      {zoomSubmitted &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Submitted design ${zoomSubmitted.lockCode}`}
            onClick={() => setZoomSubmitted(null)}
            className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-3xl bg-white overflow-hidden shadow-2xl border border-[#D7C2B9]"
            >
              <div className="relative h-[42vh] sm:h-[48vh] max-h-[420px] w-full bg-[#F9F3EB] shrink-0">
                {zoomSubmitted.referenceImageUrl ? (
                  <img
                    src={zoomSubmitted.referenceImageUrl}
                    alt={zoomSubmitted.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain bg-[#F9F3EB]"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[#411902]">
                    <Sparkles className="w-12 h-12" />
                  </div>
                )}
                <span className="absolute top-3 left-3 px-3 py-1 rounded-full bg-black/75 text-white font-mono text-xs font-bold">
                  {zoomSubmitted.lockCode}
                </span>
                <button
                  type="button"
                  onClick={() => setZoomSubmitted(null)}
                  aria-label="Close submitted cake preview"
                  className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 sm:p-6 flex flex-col gap-3 overflow-y-auto">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-xl sm:text-2xl font-bold text-[#1D1B17]">
                      {zoomSubmitted.title}
                    </h3>
                    <p className="text-xs text-[#6E5C53] mt-0.5">
                      {zoomSubmitted.occasion} · {zoomSubmitted.weightKg} kg · {zoomSubmitted.tiers}{' '}
                      {zoomSubmitted.tiers === 1 ? 'Tier' : 'Tiers'} · {zoomSubmitted.shape} · {zoomSubmitted.dietaryPreference}
                    </p>
                  </div>
                  <span className="font-mono text-lg font-bold text-[#411902] tabular-nums">
                    ₹{zoomSubmitted.estimatedTotal.toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  {[
                    { label: 'Outer Frosting', hex: zoomSubmitted.frostingColorHex },
                    {
                      label: 'Top Drip & Crown',
                      hex: zoomSubmitted.topAccentColorHex || zoomSubmitted.accentColorHex,
                    },
                    {
                      label: 'Bottom Piping',
                      hex: zoomSubmitted.bottomAccentColorHex || zoomSubmitted.accentColorHex,
                    },
                  ].map((sw) => (
                    <div
                      key={sw.label}
                      className="rounded-xl bg-[#FFF8F0] border border-[#E6D5C3] p-2.5 flex items-center gap-2.5"
                    >
                      <span
                        className="w-7 h-7 rounded-full border border-black/15 shrink-0"
                        style={{ backgroundColor: sw.hex }}
                      />
                      <div className="min-w-0">
                        <p className="text-[10px] uppercase tracking-wider text-[#6E5C53] font-semibold truncate">
                          {sw.label}
                        </p>
                        <p className="font-mono font-bold text-[#1D1B17]">
                          {sw.hex.toUpperCase()}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl bg-[#FAF3EA] border border-[#E6D5C3] px-4 py-3 text-xs text-[#411902] space-y-1">
                  <p>
                    <strong>Plaque:</strong> &ldquo;{zoomSubmitted.inscriptionText}&rdquo; ({zoomSubmitted.inscriptionStyle})
                  </p>
                  <p>
                    <strong>Decoration:</strong> Drip: {zoomSubmitted.dripPlacement || 'Top Tier Only'} ({zoomSubmitted.dripStyle || 'Classic Glossy'}) · Top Crown: {zoomSubmitted.topBorderStyle || 'Pearls'} · Bottom: {zoomSubmitted.bottomBorderStyle || 'Pearl Beading'} · Wall: {zoomSubmitted.sideTexture || 'Smooth Velvet'} · Finish: {zoomSubmitted.surfaceFinish || 'Matte Satin'}
                    {zoomSubmitted.garnishScatter && zoomSubmitted.garnishScatter !== 'None'
                      ? ` · ${zoomSubmitted.garnishScatter}`
                      : ''}
                  </p>
                  <p>
                    <strong>Event Slot:</strong> {zoomSubmitted.eventDate} · {zoomSubmitted.eventSlot}
                  </p>
                  {zoomSubmitted.chefNotes && (
                    <p>
                      <strong>Chef Notes:</strong> {zoomSubmitted.chefNotes}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setZoomSubmitted(null)}
                    className="px-4 py-2 rounded-full border border-[#D7C2B9] text-xs font-semibold text-[#52443D] cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = zoomSubmitted;
                      setZoomSubmitted(null);
                      loadSubmittedIntoStudio(target);
                    }}
                    className="px-5 py-2 rounded-full text-white text-xs font-bold cursor-pointer"
                    style={{ backgroundColor: primary }}
                  >
                    Load Into Studio
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

