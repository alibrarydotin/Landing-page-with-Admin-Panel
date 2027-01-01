import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Bookmark,
  Check,
  Droplets,
  Layers,
  Lock,
  Minus,
  Palette,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Scissors,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  UploadCloud,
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
  SIDE_TEXTURE_OPTIONS,
  SURFACE_FINISH_OPTIONS,
  TOP_BORDER_OPTIONS,
  deleteSavedCustomerCakeDesign,
  readSavedCustomerCakeDesigns,
  upsertSavedCustomerCakeDesign,
  type CakeBottomBorderStyle,
  type CakeDripPlacement,
  type CakeDripStyle,
  type CakeSideTexture,
  type CakeSurfaceFinish,
  type CakeTopBorderStyle,
} from '../../utils/customerCakeStorage';
import { Cake3DStage, type Cake3DStageHandle } from './Cake3DStage';
import {
  SIGNATURE_PALETTES_3D,
  TOPPING_CATALOG_3D,
  TOPPING_MAP_3D,
  inferFillingColor,
  inferSpongeColor,
  type Cake3DConfig,
  type CakeInscriptionStyle3D,
  type CakeShape3D,
  type PlacedTopping3D,
  type ToppingKind,
} from './cake3dTypes';
import { CakeShapeIcon } from './CakeBlueprintPreview';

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

type StudioTabId = 'shape' | 'colors' | 'drip' | 'toppings' | 'plaque';

const STUDIO_TABS: Array<{
  id: StudioTabId;
  shortLabel: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'shape', shortLabel: 'Shape', label: 'Shape & Tiers', icon: Layers },
  { id: 'colors', shortLabel: 'Colors', label: '3D Colors', icon: Palette },
  { id: 'drip', shortLabel: 'Drip', label: 'Drip & Cream', icon: Droplets },
  { id: 'toppings', shortLabel: 'Toppings', label: '3D Toppings', icon: Sparkles },
  { id: 'plaque', shortLabel: 'Plaque', label: 'Plaque & Flavor', icon: Type },
];

const WEIGHT_OPTIONS = [0.5, 1, 1.5, 2, 3, 5];
const SHAPES: CakeShape3D[] = ['Round', 'Heart', 'Square', 'Hexagon'];

const OCCASIONS = [
  'Birthday Celebration',
  'Wedding Anniversary',
  'Engagement / Sangeet',
  'Baby Shower & Welcome',
  'Corporate Milestone',
  'Custom Theme Party',
];

const DELIVERY_SLOTS = [
  'Morning · 11:00 AM – 1:00 PM',
  'Afternoon · 2:00 PM – 4:30 PM',
  'Evening · 6:00 PM – 8:00 PM',
  'Night Celebration · 8:30 PM – 10:15 PM',
];

const FROSTING_SWATCHES = [
  { name: 'Ivory Silk', hex: '#FAF0E6' },
  { name: 'Belgian Noir', hex: '#381C13' },
  { name: 'Damask Blush', hex: '#F5CAD3' },
  { name: 'Pistachio', hex: '#DCE5C8' },
  { name: 'Caramel', hex: '#E8C38E' },
  { name: 'Porcelain Blue', hex: '#EDF3FC' },
  { name: 'Berry Lilac', hex: '#DFC7D9' },
  { name: 'Warm Mocha', hex: '#8A5D46' },
];

const ACCENT_SWATCHES = [
  { name: 'Royal Gold', hex: '#C98A1A' },
  { name: 'Dark Cocoa', hex: '#411902' },
  { name: 'Ruby Berry', hex: '#A5374F' },
  { name: 'Sapphire', hex: '#1D4ED8' },
  { name: 'Emerald', hex: '#236B46' },
  { name: 'Champagne', hex: '#F5D8A8' },
];

const INSCRIPTION_STYLES: CakeInscriptionStyle3D[] = [
  'Royal Script',
  'Classic Serif',
  'Modern Clean',
];

const BASE_RATE_PER_KG = 1150;
const EXTRA_TIER_FEE = 320;
const MAX_TOPPINGS = 24;

export function CakeDesignStudio({
  mode,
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
  onNotify,
  onSavedDesignsChange,
}: CakeDesignStudioProps) {
  const stageRef = useRef<Cake3DStageHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  const [activeTab, setActiveTab] = useState<StudioTabId>('shape');
  const [autoRotate, setAutoRotate] = useState(true);
  const [sliceOpen, setSliceOpen] = useState(false);
  const [targetToppingTier, setTargetToppingTier] = useState<number>(1);
  const [showGalleryDrawer, setShowGalleryDrawer] = useState(false);
  const [showSavedDrawer, setShowSavedDrawer] = useState(false);
  const [showDragHint, setShowDragHint] = useState(true);

  // Core Cake State
  const [title, setTitle] = useState('Signature Royal Cake');
  const [occasion, setOccasion] = useState(OCCASIONS[0]);
  const [weightKg, setWeightKg] = useState<number>(1.5);
  const [shape, setShape] = useState<CakeShape3D>('Round');
  const [tiers, setTiers] = useState<1 | 2 | 3>(2);
  const [activePaletteLabel, setActivePaletteLabel] = useState('Ivory & Gold');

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

  const [frostingColorHex, setFrostingColorHex] = useState(SIGNATURE_PALETTES_3D[0].frost);
  const [accentColorHex, setAccentColorHex] = useState(SIGNATURE_PALETTES_3D[0].accent);
  const [topAccentColorHex, setTopAccentColorHex] = useState(SIGNATURE_PALETTES_3D[0].piping);
  const [bottomAccentColorHex, setBottomAccentColorHex] = useState(SIGNATURE_PALETTES_3D[0].piping);

  const [dripPlacement, setDripPlacement] = useState<CakeDripPlacement>('All Tiers');
  const [dripStyle, setDripStyle] = useState<CakeDripStyle>('Classic Glossy');
  const [topBorderStyle, setTopBorderStyle] = useState<CakeTopBorderStyle>('Pearls');
  const [bottomBorderStyle, setBottomBorderStyle] = useState<CakeBottomBorderStyle>('Pearl Beading');
  const [sideTexture, setSideTexture] = useState<CakeSideTexture>('Smooth Velvet');
  const [surfaceFinish, setSurfaceFinish] = useState<CakeSurfaceFinish>('Matte Satin');

  // Interactive Game-Drop 3D Toppings
  const [placedToppings, setPlacedToppings] = useState<PlacedTopping3D[]>(() => [
    {
      instanceId: 'init-rose-1',
      kind: 'roses',
      label: 'Kannauj Roses',
      tierIndex: 1,
      angle: 0.4,
      radiusFrac: 0.42,
      yaw: 0.5,
      scale: 1,
      addedAtMs: Date.now() - 1000,
    },
    {
      instanceId: 'init-gold-1',
      kind: 'gold-leaf',
      label: '24K Gold Leaf',
      tierIndex: 1,
      angle: 2.35,
      radiusFrac: 0.36,
      yaw: 1.2,
      scale: 1,
      addedAtMs: Date.now() - 900,
    },
  ]);

  // Plaque & Order Details
  const [inscriptionText, setInscriptionText] = useState('Happy Birthday!');
  const [inscriptionStyle, setInscriptionStyle] = useState<CakeInscriptionStyle3D>('Royal Script');
  const [referenceImageUrl, setReferenceImageUrl] = useState('');
  const [referenceImageName, setReferenceImageName] = useState('');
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

  const [mySubmittedDesigns, setMySubmittedDesigns] = useState<LockedCakeDesign[]>(() =>
    mode === 'storefront' ? readSavedCustomerCakeDesigns() : []
  );

  // Sync topping target tier when tier count changes
  useEffect(() => {
    setTargetToppingTier((prev) => Math.min(prev, tiers - 1));
  }, [tiers]);

  const applyExampleToStudio = (ex: CakeDesignExample) => {
    setTitle(ex.title);
    if (OCCASIONS.includes(ex.occasion)) setOccasion(ex.occasion);
    setWeightKg(ex.weightKg);
    setTiers(ex.tiers);
    setShape(ex.shape);
    setFrostingColorHex(ex.frostingColorHex);
    setAccentColorHex(ex.accentColorHex);
    setTopAccentColorHex(ex.accentColorHex);
    setBottomAccentColorHex(ex.accentColorHex);
    setActivePaletteLabel('Custom Preset');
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
    setShowGalleryDrawer(false);
    onNotify?.(`Loaded "${ex.title}" onto the 3D turntable`);
  };

  const loadSubmittedIntoStudio = (saved: LockedCakeDesign) => {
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
    setInscriptionText(saved.inscriptionText);
    setInscriptionStyle(saved.inscriptionStyle);
    setReferenceImageUrl(saved.referenceImageUrl || '');
    setReferenceImageName(saved.referenceImageName || '');
    if (saved.dietaryPreference) setDietaryPreference(saved.dietaryPreference);
    setChefNotes(saved.chefNotes || '');
    if (saved.eventDate) setEventDate(saved.eventDate);
    if (DELIVERY_SLOTS.includes(saved.eventSlot)) setEventSlot(saved.eventSlot);
    if (availableMaterials.some((m) => m.id === saved.baseMaterialId)) setBaseId(saved.baseMaterialId);
    if (availableMaterials.some((m) => m.id === saved.fillingMaterialId)) setFillingId(saved.fillingMaterialId);
    if (availableMaterials.some((m) => m.id === saved.frostingMaterialId)) setFrostingId(saved.frostingMaterialId);
    if (saved.toppings3D && saved.toppings3D.length > 0) {
      setPlacedToppings(
        saved.toppings3D.map((t, i) => ({
          instanceId: `reloaded-${Date.now()}-${i}`,
          kind: (t.id as ToppingKind) in TOPPING_MAP_3D ? (t.id as ToppingKind) : 'roses',
          label: t.label,
          tierIndex: Math.min(t.tierIndex, saved.tiers - 1),
          angle: (i * 1.15) % (Math.PI * 2),
          radiusFrac: 0.3 + (i % 3) * 0.16,
          yaw: i * 0.7,
          scale: 1,
          addedAtMs: Date.now() + i,
        }))
      );
    }
    setShowSavedDrawer(false);
    onNotify?.(`Reloaded ${saved.lockCode} onto 3D turntable`);
  };

  useEffect(() => {
    if (prefillExample) applyExampleToStudio(prefillExample);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefillExample?.id]);

  useEffect(() => {
    if (prefillDesign) loadSubmittedIntoStudio(prefillDesign);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefillDesign?.id]);

  useEffect(() => {
    if (mode !== 'storefront') return;
    setMySubmittedDesigns(readSavedCustomerCakeDesigns());
  }, [mode, prefillDesign?.id]);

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

  const selectedBaseMat = selectedMaterials.find((m) => m.category === 'base');
  const selectedFillingMat = selectedMaterials.find((m) => m.category === 'filling');

  const toppingsAddonPrice = useMemo(() => {
    // Charge once per topping type added so dropping 3 berries feels generous & game-like
    const seenKinds = new Set<ToppingKind>();
    let total = 0;
    placedToppings.forEach((t) => {
      if (!seenKinds.has(t.kind)) {
        seenKinds.add(t.kind);
        total += TOPPING_MAP_3D[t.kind]?.price ?? 0;
      }
    });
    return total;
  }, [placedToppings]);

  const estimatedTotal = useMemo(() => {
    const baseWeightCharge = Math.round(weightKg * BASE_RATE_PER_KG);
    const tierCharge = tiers > 1 ? (tiers - 1) * EXTRA_TIER_FEE : 0;
    const ingredientsAddon = selectedMaterials.reduce((sum, m) => {
      if (m.category === 'decor' || m.category === 'topper') return sum + m.priceDelta;
      return sum + Math.round(m.priceDelta * Math.max(1, weightKg * 0.8));
    }, 0);
    return baseWeightCharge + tierCharge + ingredientsAddon + toppingsAddonPrice;
  }, [weightKg, tiers, selectedMaterials, toppingsAddonPrice]);

  // Memoized 3D stage config
  const cake3DConfig: Cake3DConfig = useMemo(
    () => ({
      shape,
      tiers,
      weightKg,
      frostingColorHex,
      accentColorHex,
      topAccentColorHex,
      bottomAccentColorHex,
      dripPlacement,
      dripStyle,
      topBorderStyle,
      bottomBorderStyle,
      sideTexture,
      surfaceFinish,
      inscriptionText,
      inscriptionStyle,
      spongeColorHex: inferSpongeColor(selectedBaseMat?.name),
      fillingColorHex: inferFillingColor(selectedFillingMat?.name),
      spongeLabel: selectedBaseMat?.name || 'Vanilla Sponge',
      fillingLabel: selectedFillingMat?.name || 'Velvet Cream',
      toppings: placedToppings,
      sliceOpen,
    }),
    [
      shape,
      tiers,
      weightKg,
      frostingColorHex,
      accentColorHex,
      topAccentColorHex,
      bottomAccentColorHex,
      dripPlacement,
      dripStyle,
      topBorderStyle,
      bottomBorderStyle,
      sideTexture,
      surfaceFinish,
      inscriptionText,
      inscriptionStyle,
      selectedBaseMat?.name,
      selectedFillingMat?.name,
      placedToppings,
      sliceOpen,
    ]
  );

  // Interactive Game Drop Action
  const handleDropTopping = (kind: ToppingKind) => {
    if (placedToppings.length >= MAX_TOPPINGS) {
      onNotify?.(`Maximum ${MAX_TOPPINGS} toppings on one cake — tap Undo to adjust.`);
      return;
    }
    const meta = TOPPING_MAP_3D[kind];
    const safeTier = Math.min(targetToppingTier, tiers - 1);
    const sameTierCount = placedToppings.filter((t) => t.tierIndex === safeTier).length;
    // Golden-angle spiral scatter keeps dropped garnishes balanced & never overlapping awkwardly
    const angle = (sameTierCount * 2.39996 + placedToppings.length * 0.45) % (Math.PI * 2);
    const isTop = safeTier === tiers - 1;
    const radiusFrac = isTop
      ? 0.24 + ((sameTierCount % 3) * 0.22)
      : 0.78;
    const newItem: PlacedTopping3D = {
      instanceId: `top-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind,
      label: meta.label,
      tierIndex: safeTier,
      angle,
      radiusFrac,
      yaw: Math.random() * Math.PI * 2,
      scale: 0.92 + Math.random() * 0.22,
      addedAtMs: Date.now(),
    };
    setPlacedToppings((prev) => [...prev, newItem]);
  };

  const handleUndoTopping = () => {
    setPlacedToppings((prev) => prev.slice(0, -1));
  };

  const handleClearToppings = () => {
    setPlacedToppings([]);
  };

  const handleApplyPalette = (pal: (typeof SIGNATURE_PALETTES_3D)[number]) => {
    setFrostingColorHex(pal.frost);
    setAccentColorHex(pal.accent);
    setTopAccentColorHex(pal.piping);
    setBottomAccentColorHex(pal.piping);
    setActivePaletteLabel(pal.label);
  };

  // Existing smart cloud image upload flow (untouched backend route + dedupe cache)
  const processReferenceFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      onNotify?.('Please select a valid PNG, JPG, or WEBP cake image.');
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
        onNotify?.('Reference image uploaded to Cake Design Order folder.');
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
          }
        }
      } catch {
        // Offline / local fallback keeps optimized data URL
      }
      setReferenceImageUrl(hostedUrl);
      setReferenceImageName(file.name);
      onNotify?.('Reference cake photo attached to your 3D design.');
    } catch {
      onNotify?.('Could not upload image. Please try another PNG or JPG.');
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

  // Capture crisp 3D snapshot & lock / push to Cart or Admin Desk
  const handleAddToCartOrLock = () => {
    if (mode === 'admin') {
      const digits = guestPhone.replace(/\D/g, '');
      if (guestName.trim().length < 2 || digits.length < 10) {
        setActiveTab('plaque');
        onNotify?.('Please enter Customer Name & 10-digit Mobile under Plaque & Flavor.');
        return;
      }
    }

    const snapshot = stageRef.current?.captureSnapshot() || undefined;
    const codeSuffix = String(Math.floor(1000 + Math.random() * 9000));
    const lockCode = `#OMS-CAKE-${codeSuffix}`;
    const baseMat = selectedMaterials.find((m) => m.category === 'base');
    const fillMat = selectedMaterials.find((m) => m.category === 'filling');
    const frostMat = selectedMaterials.find((m) => m.category === 'frosting');
    const topperMat = selectedMaterials.find((m) => m.category === 'topper');

    const saved: LockedCakeDesign = {
      id: `cake-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      lockCode,
      title: title.trim() || `${activePaletteLabel} Custom Cake`,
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
      garnishScatter: placedToppings.length > 0 ? 'Edible Petals' : 'None',
      inscriptionText: inscriptionText.trim() || 'Happy Birthday!',
      inscriptionStyle,
      referenceImageUrl: referenceImageUrl.trim() || snapshot || '',
      referenceImageName: referenceImageName || (snapshot ? `3d-cake-${codeSuffix}.jpg` : undefined),
      snapshotDataUrl: snapshot,
      toppings3D: placedToppings.map((t) => ({
        id: t.kind,
        label: t.label,
        tierIndex: t.tierIndex,
      })),
      dietaryPreference,
      eventDate,
      eventSlot,
      chefNotes: chefNotes.trim(),
      estimatedTotal,
      locked: true,
      lockedAtIso: new Date().toISOString(),
      status: mode === 'admin' ? 'Chef Approved' : 'Locked by Guest',
      source: mode === 'admin' ? 'Admin Studio' : 'Website',
      customerName: guestName.trim() || 'Guest',
      customerPhone: guestPhone.trim() || '',
    };

    onLockDesign(saved);

    if (mode === 'storefront') {
      const next = upsertSavedCustomerCakeDesign(saved);
      setMySubmittedDesigns(next);
      onSavedDesignsChange?.(next);
      if (onAddLockedCakeToCart) {
        onAddLockedCakeToCart(saved);
      } else {
        onNotify?.(`3D Cake ${saved.lockCode} saved!`);
      }
    } else if (onPushToOrder) {
      onPushToOrder(saved);
      onNotify?.(`Locked 3D Cake ${saved.lockCode} & pushed to Orders!`);
    } else {
      onNotify?.(`Locked 3D Cake ${saved.lockCode} cleanly.`);
    }
  };

  const toppingCounts = useMemo(() => {
    const map: Partial<Record<ToppingKind, number>> = {};
    placedToppings.forEach((t) => {
      map[t.kind] = (map[t.kind] || 0) + 1;
    });
    return map;
  }, [placedToppings]);

  const summaryLine = `${weightKg} kg · ${tiers} ${tiers === 1 ? 'Tier' : 'Tiers'} · ${activePaletteLabel}`;

  return (
    <div
      className={`w-full bg-[#FAF5EE] text-[#2C150D] flex flex-col overflow-hidden ${
        mode === 'storefront'
          ? 'h-[calc(100dvh-56px)] md:h-[calc(100dvh-72px)]'
          : 'h-[calc(100dvh-140px)] min-h-[640px] rounded-xl border border-[#DECBB8] shadow-sm'
      }`}
    >
      {/* Hidden upload input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
        onChange={(e) => void handleUploadReferenceFile(e)}
        className="hidden"
      />

      {/* SPLIT-SCREEN STUDIO WORKSPACE:
          Mobile (<768px): Top 42% sticky 3D stage + Bottom 58% game dock
          Desktop (>=768px): Left expansive 3D stage + Right 5-tab tool console */}
      <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-[minmax(0,1.28fr)_minmax(390px,460px)] overflow-hidden">
        {/* === 360° LIVE 3D CAKE STAGE === */}
        <section
          aria-label="360 degree live 3D cake stage"
          className="relative h-[42%] md:h-full w-full shrink-0 bg-[#f6ede1] border-b md:border-b-0 md:border-r border-[#DECBB8] overflow-hidden"
        >
          <Cake3DStage
            ref={stageRef}
            config={cake3DConfig}
            autoRotate={autoRotate}
            onSpinChange={setAutoRotate}
            onInteract={() => setShowDragHint(false)}
          />

          {/* Top-Left Floating Price & Weight Readout (no backdrop-blur over WebGL) */}
          <div className="absolute top-3 left-3 z-10 pointer-events-none flex flex-col gap-1">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/95 border border-[#DECBB8] shadow-sm">
              <span className="text-sm md:text-base font-bold font-mono tabular-nums text-[#2C150D]">
                ₹{estimatedTotal.toLocaleString('en-IN')}
              </span>
              <span className="text-[#C7B099]" aria-hidden="true">·</span>
              <span className="text-xs font-semibold text-[#6E5447] tabular-nums">
                {weightKg} kg
              </span>
            </div>
            {!isStoreOpen && (
              <span className="self-start px-2.5 py-0.5 rounded-full bg-[#2C150D] text-[#F5D8A8] text-[10px] font-medium">
                Pre-order · Opens {storeClosedReopenLabel || 'tomorrow'}
              </span>
            )}
          </div>

          {/* Top-Right Compact Stage Controls (+ / - zoom, Spin, Reset) */}
          <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => stageRef.current?.zoomBy(-0.75)}
              title="Zoom in"
              aria-label="Zoom in"
              className="w-9 h-9 rounded-full bg-white/95 border border-[#DECBB8] text-[#2C150D] flex items-center justify-center shadow-sm active:scale-95 transition-transform cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => stageRef.current?.zoomBy(0.75)}
              title="Zoom out"
              aria-label="Zoom out"
              className="w-9 h-9 rounded-full bg-white/95 border border-[#DECBB8] text-[#2C150D] flex items-center justify-center shadow-sm active:scale-95 transition-transform cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setAutoRotate((prev) => !prev)}
              title={autoRotate ? 'Pause turntable' : 'Spin turntable'}
              aria-label={autoRotate ? 'Pause turntable' : 'Spin turntable'}
              className="w-9 h-9 rounded-full bg-white/95 border border-[#DECBB8] text-[#2C150D] flex items-center justify-center shadow-sm active:scale-95 transition-transform cursor-pointer"
            >
              {autoRotate ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => stageRef.current?.resetCamera()}
              title="Reset view"
              aria-label="Reset view"
              className="w-9 h-9 rounded-full bg-white/95 border border-[#DECBB8] text-[#2C150D] flex items-center justify-center shadow-sm active:scale-95 transition-transform cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Bottom-Left 360° Drag Hint */}
          {showDragHint && (
            <div className="absolute bottom-3 left-3 z-10 pointer-events-none">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#2C150D]/85 text-[#F5D8A8] text-[11px] font-medium">
                <RotateCcw className="w-3 h-3" />
                360° Drag to Rotate
              </span>
            </div>
          )}

          {/* Bottom-Right Slice View Toggle (reveals inner sponge & truffle layers!) */}
          <div className="absolute bottom-3 right-3 z-10">
            <button
              type="button"
              onClick={() => {
                setSliceOpen((prev) => {
                  const next = !prev;
                  onNotify?.(
                    next
                      ? `Slice opened — showing ${selectedBaseMat?.name || 'Sponge'} & ${selectedFillingMat?.name || 'Cream'} layers`
                      : 'Slice sealed cleanly'
                  );
                  return next;
                });
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold border shadow-md active:scale-95 transition-all cursor-pointer whitespace-nowrap ${
                sliceOpen
                  ? 'bg-[#C98A1A] text-[#2C150D] border-[#A36D10]'
                  : 'bg-[#2C150D] text-[#FBE6B4] border-[#C98A1A]/70 hover:bg-[#3F2014]'
              }`}
            >
              <Scissors className="w-3.5 h-3.5 shrink-0" />
              <span>{sliceOpen ? 'Close Slice' : 'Slice View'}</span>
              <span className="hidden sm:inline opacity-80">
                {sliceOpen ? '· Full 360°' : '(Inside Layers)'}
              </span>
            </button>
          </div>
        </section>

        {/* === GAME-STYLE 5-TAB TOOL DOCK === */}
        <section
          aria-label="Cake customization studio tools"
          className="flex-1 min-h-0 flex flex-col bg-[#FFFDF9] overflow-hidden"
        >
          {/* Compact Dock Header (Title + Inspiration Gallery / Saved) */}
          <div className="hidden md:flex items-center justify-between px-4 py-2.5 border-b border-[#EADDCB] bg-[#FAF5EE]">
            <div className="min-w-0">
              <h1 className="font-serif text-base font-bold text-[#2C150D] truncate">
                3D Live Cake Studio
              </h1>
              <p className="text-[11px] text-[#7A6154] truncate">
                100% eggless artisanal kitchen · Spin, slice &amp; drop toppings
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {activeExamples.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowGalleryDrawer(true)}
                  className="px-2.5 py-1.5 rounded-lg border border-[#DECBB8] bg-white text-[11px] font-semibold text-[#2C150D] hover:border-[#C98A1A] cursor-pointer whitespace-nowrap"
                >
                  Presets
                </button>
              )}
              {mode === 'storefront' && mySubmittedDesigns.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowSavedDrawer(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DECBB8] bg-white text-[11px] font-semibold text-[#2C150D] hover:border-[#C98A1A] cursor-pointer whitespace-nowrap"
                >
                  <Bookmark className="w-3 h-3" />
                  Saved ({mySubmittedDesigns.length})
                </button>
              )}
            </div>
          </div>

          {/* 5 Clean Icon Tabs (One-Thumb Reachable) */}
          <nav
            role="tablist"
            aria-label="Cake studio customization tabs"
            className="grid grid-cols-5 border-b border-[#EADDCB] bg-[#FAF5EE] shrink-0"
          >
            {STUDIO_TABS.map((t) => {
              const Icon = t.icon;
              const isActive = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(t.id)}
                  className={`relative min-h-[52px] px-1 py-1.5 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                    isActive
                      ? 'text-[#2C150D] bg-[#FFFDF9]'
                      : 'text-[#846C5F] hover:text-[#2C150D]'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-[#C98A1A]' : 'text-[#8C7365]'
                    }`}
                  />
                  <span className="text-[10.5px] font-semibold whitespace-nowrap leading-none">
                    {t.shortLabel}
                  </span>
                  {isActive && (
                    <span
                      className="absolute bottom-0 inset-x-2 h-0.5 rounded-full bg-[#C98A1A]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Scrollable Active Tab Content */}
          <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5 space-y-4 overscroll-contain">
            {/* Quick Mobile Preset / Saved Bar */}
            {(activeExamples.length > 0 || (mode === 'storefront' && mySubmittedDesigns.length > 0)) && (
              <div className="flex md:hidden items-center gap-2">
                {activeExamples.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowGalleryDrawer(true)}
                    className="flex-1 py-1.5 px-3 rounded-lg border border-[#DECBB8] bg-[#FAF5EE] text-xs font-semibold text-[#2C150D] cursor-pointer whitespace-nowrap"
                  >
                    Browse Presets ({activeExamples.length})
                  </button>
                )}
                {mode === 'storefront' && mySubmittedDesigns.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowSavedDrawer(true)}
                    className="flex-1 py-1.5 px-3 rounded-lg border border-[#DECBB8] bg-[#FAF5EE] text-xs font-semibold text-[#2C150D] cursor-pointer whitespace-nowrap"
                  >
                    Saved ({mySubmittedDesigns.length})
                  </button>
                )}
              </div>
            )}

            {/* TAB 1: SHAPE & TIERS */}
            {activeTab === 'shape' && (
              <div className="space-y-4">
                <div>
                  <div className="flex items-baseline justify-between mb-2">
                    <h2 className="text-xs font-bold text-[#2C150D]">Tiers (Watch Stack Live)</h2>
                    <span className="text-[11px] text-[#7A6154]">
                      {tiers === 1 ? 'Single Deck' : tiers === 2 ? 'Classic Celebration' : 'Grand Wedding'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {([1, 2, 3] as const).map((tierVal) => {
                      const active = tiers === tierVal;
                      return (
                        <button
                          key={tierVal}
                          type="button"
                          onClick={() => setTiers(tierVal)}
                          className={`min-h-[48px] px-3 py-2 rounded-xl border text-center transition-all cursor-pointer active:scale-[0.97] ${
                            active
                              ? 'bg-[#2C150D] text-[#FBE6B4] border-[#2C150D] shadow-sm'
                              : 'bg-[#FAF5EE] text-[#2C150D] border-[#DECBB8] hover:border-[#C98A1A]'
                          }`}
                        >
                          <span className="block text-sm font-bold leading-tight">
                            {tierVal} {tierVal === 1 ? 'Tier' : 'Tiers'}
                          </span>
                          <span
                            className={`block text-[10px] mt-0.5 ${
                              active ? 'text-[#F5D8A8]/80' : 'text-[#7A6154]'
                            }`}
                          >
                            {tierVal === 1 ? 'Included' : `+₹${(tierVal - 1) * EXTRA_TIER_FEE}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="flex items-baseline justify-between mb-2">
                    <h2 className="text-xs font-bold text-[#2C150D]">Silhouette Shape</h2>
                    <span className="text-[11px] text-[#7A6154]">{shape}</span>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {SHAPES.map((s) => {
                      const active = shape === s;
                      return (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setShape(s)}
                          className={`min-h-[60px] px-2 py-2 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer active:scale-[0.97] ${
                            active
                              ? 'bg-[#2C150D] text-[#FBE6B4] border-[#2C150D] shadow-sm'
                              : 'bg-[#FAF5EE] text-[#2C150D] border-[#DECBB8] hover:border-[#C98A1A]'
                          }`}
                        >
                          <CakeShapeIcon
                            shape={s}
                            className={`w-5 h-5 ${active ? 'text-[#F5D8A8]' : 'text-[#6E5447]'}`}
                          />
                          <span className="text-[11px] font-semibold leading-none">{s}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="flex items-baseline justify-between mb-2">
                    <h2 className="text-xs font-bold text-[#2C150D]">Cake Weight</h2>
                    <span className="text-[11px] text-[#7A6154] tabular-nums">
                      Serves ~{Math.max(4, Math.round(weightKg * 8))}–{Math.max(6, Math.round(weightKg * 10))} guests
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {WEIGHT_OPTIONS.map((kg) => {
                      const active = weightKg === kg;
                      return (
                        <button
                          key={kg}
                          type="button"
                          onClick={() => setWeightKg(kg)}
                          className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold tabular-nums transition-all cursor-pointer active:scale-[0.97] ${
                            active
                              ? 'bg-[#C98A1A] text-[#2C150D] border-[#A36D10] shadow-sm'
                              : 'bg-[#FAF5EE] text-[#2C150D] border-[#DECBB8] hover:border-[#C98A1A]'
                          }`}
                        >
                          {kg} kg
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: 3D COLORS */}
            {activeTab === 'colors' && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-xs font-bold text-[#2C150D] mb-2">
                    1-Tap Signature Palettes
                  </h2>
                  <div className="grid grid-cols-2 gap-2">
                    {SIGNATURE_PALETTES_3D.map((pal) => {
                      const active = activePaletteLabel === pal.label;
                      return (
                        <button
                          key={pal.id}
                          type="button"
                          onClick={() => handleApplyPalette(pal)}
                          className={`min-h-[54px] px-3 py-2 rounded-xl border flex items-center gap-2.5 text-left transition-all cursor-pointer active:scale-[0.97] ${
                            active
                              ? 'bg-[#2C150D] text-[#FBE6B4] border-[#2C150D] shadow-sm'
                              : 'bg-[#FAF5EE] text-[#2C150D] border-[#DECBB8] hover:border-[#C98A1A]'
                          }`}
                        >
                          <span className="flex -space-x-1.5 shrink-0">
                            <span
                              className="w-5 h-5 rounded-full border border-black/15"
                              style={{ backgroundColor: pal.frost }}
                            />
                            <span
                              className="w-5 h-5 rounded-full border border-black/15"
                              style={{ backgroundColor: pal.accent }}
                            />
                          </span>
                          <span className="min-w-0 flex-1 text-xs font-semibold truncate">
                            {pal.label}
                          </span>
                          {active && <Check className="w-3.5 h-3.5 text-[#F5D8A8] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h2 className="text-xs font-bold text-[#2C150D]">Outer Frosting Color</h2>
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#6E5447] cursor-pointer">
                      <span>{frostingColorHex.toUpperCase()}</span>
                      <input
                        type="color"
                        value={frostingColorHex}
                        onChange={(e) => {
                          setFrostingColorHex(e.target.value);
                          setActivePaletteLabel('Custom Palette');
                        }}
                        className="w-6 h-6 rounded border border-[#DECBB8] cursor-pointer bg-transparent p-0"
                        aria-label="Pick custom frosting color"
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {FROSTING_SWATCHES.map((sw) => {
                      const active = frostingColorHex.toLowerCase() === sw.hex.toLowerCase();
                      return (
                        <button
                          key={sw.hex}
                          type="button"
                          title={sw.name}
                          onClick={() => {
                            setFrostingColorHex(sw.hex);
                            setActivePaletteLabel('Custom Palette');
                          }}
                          className={`w-10 h-10 rounded-full border-2 transition-transform cursor-pointer active:scale-95 ${
                            active
                              ? 'border-[#C98A1A] ring-2 ring-[#2C150D] scale-105'
                              : 'border-[#DECBB8]'
                          }`}
                          style={{ backgroundColor: sw.hex }}
                          aria-label={sw.name}
                        />
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h2 className="text-xs font-bold text-[#2C150D]">Drip &amp; Piping Color</h2>
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#6E5447] cursor-pointer">
                      <span>{accentColorHex.toUpperCase()}</span>
                      <input
                        type="color"
                        value={accentColorHex}
                        onChange={(e) => {
                          setAccentColorHex(e.target.value);
                          setTopAccentColorHex(e.target.value);
                          setBottomAccentColorHex(e.target.value);
                          setActivePaletteLabel('Custom Palette');
                        }}
                        className="w-6 h-6 rounded border border-[#DECBB8] cursor-pointer bg-transparent p-0"
                        aria-label="Pick custom drip and piping color"
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {ACCENT_SWATCHES.map((sw) => {
                      const active = accentColorHex.toLowerCase() === sw.hex.toLowerCase();
                      return (
                        <button
                          key={sw.hex}
                          type="button"
                          title={sw.name}
                          onClick={() => {
                            setAccentColorHex(sw.hex);
                            setTopAccentColorHex(sw.hex);
                            setBottomAccentColorHex(sw.hex);
                            setActivePaletteLabel('Custom Palette');
                          }}
                          className={`w-10 h-10 rounded-full border-2 transition-transform cursor-pointer active:scale-95 ${
                            active
                              ? 'border-[#C98A1A] ring-2 ring-[#2C150D] scale-105'
                              : 'border-[#DECBB8]'
                          }`}
                          style={{ backgroundColor: sw.hex }}
                          aria-label={sw.name}
                        />
                      );
                    })}
                  </div>
                </div>

                <div>
                  <h2 className="text-xs font-bold text-[#2C150D] mb-2">Frosting Surface Finish</h2>
                  <div className="grid grid-cols-3 gap-1.5">
                    {SURFACE_FINISH_OPTIONS.map((fin) => (
                      <button
                        key={fin}
                        type="button"
                        onClick={() => setSurfaceFinish(fin)}
                        className={`min-h-[40px] px-2 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                          surfaceFinish === fin
                            ? 'bg-[#2C150D] text-[#FBE6B4] border-[#2C150D]'
                            : 'bg-[#FAF5EE] text-[#2C150D] border-[#DECBB8]'
                        }`}
                      >
                        {fin}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: DRIP & CREAM */}
            {activeTab === 'drip' && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-xs font-bold text-[#2C150D] mb-2">Drip Placement</h2>
                  <div className="grid grid-cols-2 gap-2">
                    {DRIP_PLACEMENT_OPTIONS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setDripPlacement(opt)}
                        className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-all active:scale-[0.97] ${
                          dripPlacement === opt
                            ? 'bg-[#2C150D] text-[#FBE6B4] border-[#2C150D]'
                            : 'bg-[#FAF5EE] text-[#2C150D] border-[#DECBB8] hover:border-[#C98A1A]'
                        }`}
                      >
                        {opt === 'Top Tier Only' ? 'Top Tier' : opt}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <h2 className="text-xs font-bold text-[#2C150D] mb-2">Drip Texture &amp; Style</h2>
                  <div className="grid grid-cols-3 gap-2">
                    {DRIP_STYLE_OPTIONS.map((st) => {
                      const label = st === 'Metallic Ribbon' ? 'Gold Ribbon' : st;
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setDripStyle(st)}
                          className={`min-h-[44px] px-2 py-2 rounded-xl border text-[11px] font-semibold cursor-pointer transition-all active:scale-[0.97] ${
                            dripStyle === st
                              ? 'bg-[#C98A1A] text-[#2C150D] border-[#A36D10]'
                              : 'bg-[#FAF5EE] text-[#2C150D] border-[#DECBB8] hover:border-[#C98A1A]'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <h2 className="text-xs font-bold text-[#2C150D] mb-2">Top Piping Border</h2>
                  <div className="flex flex-wrap gap-1.5">
                    {TOP_BORDER_OPTIONS.map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setTopBorderStyle(b)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                          topBorderStyle === b
                            ? 'bg-[#2C150D] text-[#FBE6B4] border-[#2C150D]'
                            : 'bg-[#FAF5EE] text-[#2C150D] border-[#DECBB8]'
                        }`}
                      >
                        {b}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <h2 className="text-xs font-bold text-[#2C150D] mb-2">Bottom Piping Border</h2>
                  <div className="flex flex-wrap gap-1.5">
                    {BOTTOM_BORDER_OPTIONS.map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setBottomBorderStyle(b)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                          bottomBorderStyle === b
                            ? 'bg-[#2C150D] text-[#FBE6B4] border-[#2C150D]'
                            : 'bg-[#FAF5EE] text-[#2C150D] border-[#DECBB8]'
                        }`}
                      >
                        {b}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <h2 className="text-xs font-bold text-[#2C150D] mb-2">Buttercream Wall Texture</h2>
                  <div className="flex flex-wrap gap-1.5">
                    {SIDE_TEXTURE_OPTIONS.map((tex) => (
                      <button
                        key={tex}
                        type="button"
                        onClick={() => setSideTexture(tex)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                          sideTexture === tex
                            ? 'bg-[#2C150D] text-[#FBE6B4] border-[#2C150D]'
                            : 'bg-[#FAF5EE] text-[#2C150D] border-[#DECBB8]'
                        }`}
                      >
                        {tex}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: 3D TOPPINGS (INTERACTIVE GAME DROP TOOLS) */}
            {activeTab === 'toppings' && (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-xs font-bold text-[#2C150D]">
                      Tap to Drop Garnish ({placedToppings.length}/{MAX_TOPPINGS})
                    </h2>
                    <p className="text-[11px] text-[#7A6154]">
                      Each topping bounces onto the live 3D cake
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={placedToppings.length === 0}
                      onClick={handleUndoTopping}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DECBB8] bg-[#FAF5EE] text-[11px] font-semibold text-[#2C150D] disabled:opacity-40 cursor-pointer"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      Undo
                    </button>
                    <button
                      type="button"
                      disabled={placedToppings.length === 0}
                      onClick={handleClearToppings}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DECBB8] bg-[#FAF5EE] text-[11px] font-semibold text-[#A5374F] disabled:opacity-40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Clear
                    </button>
                  </div>
                </div>

                {tiers > 1 && (
                  <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#FAF5EE] border border-[#EADDCB]">
                    <span className="text-[10.5px] font-semibold text-[#7A6154] px-2">
                      Drop on:
                    </span>
                    {Array.from({ length: tiers }).map((_, idx) => {
                      const tierLabel =
                        idx === tiers - 1 ? 'Top Tier' : idx === 0 ? 'Bottom' : 'Middle';
                      const active = targetToppingTier === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setTargetToppingTier(idx)}
                          className={`flex-1 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#2C150D] text-[#FBE6B4]'
                              : 'text-[#6E5447] hover:text-[#2C150D]'
                          }`}
                        >
                          {tierLabel}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-2 gap-2">
                  {TOPPING_CATALOG_3D.map((item) => {
                    const count = toppingCounts[item.id] || 0;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleDropTopping(item.id)}
                        className="relative min-h-[64px] px-3 py-2.5 rounded-xl border border-[#DECBB8] bg-[#FAF5EE] hover:border-[#C98A1A] hover:bg-[#FFF9F0] flex items-center gap-2.5 text-left active:scale-[0.96] transition-all cursor-pointer"
                      >
                        <span
                          className="w-8 h-8 rounded-full border border-black/10 shrink-0 flex items-center justify-center shadow-inner"
                          style={{
                            background: `radial-gradient(circle at 35% 35%, ${item.accent}, ${item.swatch})`,
                          }}
                        >
                          <Plus className="w-3.5 h-3.5 text-white drop-shadow" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <span className="block text-xs font-bold text-[#2C150D] truncate">
                            {item.shortLabel}
                          </span>
                          <span className="block text-[10px] text-[#7A6154] tabular-nums">
                            {count > 0 ? `${count} on cake · Added` : `+₹${item.price}`}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 5: PLAQUE & FLAVOR */}
            {activeTab === 'plaque' && (
              <div className="space-y-4">
                <div>
                  <div className="flex items-baseline justify-between mb-1.5">
                    <label htmlFor="plaque-msg" className="text-xs font-bold text-[#2C150D]">
                      Live 3D Royal Name Plaque
                    </label>
                    <span className="text-[10px] text-[#7A6154] tabular-nums">
                      {inscriptionText.length}/32
                    </span>
                  </div>
                  <input
                    id="plaque-msg"
                    type="text"
                    maxLength={32}
                    value={inscriptionText}
                    onChange={(e) => setInscriptionText(e.target.value)}
                    placeholder="Happy Birthday Aarav!"
                    className="w-full px-3 py-2.5 rounded-xl border border-[#DECBB8] bg-white text-sm font-medium text-[#2C150D] focus:outline-none focus:ring-2 focus:ring-[#C98A1A]/40"
                  />
                  <div className="grid grid-cols-3 gap-1.5 mt-2">
                    {INSCRIPTION_STYLES.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setInscriptionStyle(st)}
                        className={`py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                          inscriptionStyle === st
                            ? 'bg-[#2C150D] text-[#FBE6B4] border-[#2C150D]'
                            : 'bg-[#FAF5EE] text-[#2C150D] border-[#DECBB8]'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Sponge & Filling (Live updates Slice View!) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="cake-sponge-sel" className="block text-xs font-bold text-[#2C150D] mb-1">
                      Sponge Base (Slice Layer)
                    </label>
                    <select
                      id="cake-sponge-sel"
                      value={baseId}
                      onChange={(e) => setBaseId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#DECBB8] bg-white text-xs text-[#2C150D]"
                    >
                      {byCategory.base.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} {m.priceDelta > 0 ? `(+₹${m.priceDelta})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="cake-fill-sel" className="block text-xs font-bold text-[#2C150D] mb-1">
                      Inner Cream / Filling
                    </label>
                    <select
                      id="cake-fill-sel"
                      value={fillingId}
                      onChange={(e) => setFillingId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#DECBB8] bg-white text-xs text-[#2C150D]"
                    >
                      {byCategory.filling.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} {m.priceDelta > 0 ? `(+₹${m.priceDelta})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="cake-date" className="block text-xs font-bold text-[#2C150D] mb-1">
                      Celebration Date
                    </label>
                    <input
                      id="cake-date"
                      type="date"
                      value={eventDate}
                      min={new Date().toISOString().slice(0, 10)}
                      onChange={(e) => setEventDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#DECBB8] bg-white text-xs text-[#2C150D]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cake-slot" className="block text-xs font-bold text-[#2C150D] mb-1">
                      Delivery / Pickup Slot
                    </label>
                    <select
                      id="cake-slot"
                      value={eventSlot}
                      onChange={(e) => setEventSlot(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#DECBB8] bg-white text-xs text-[#2C150D]"
                    >
                      {DELIVERY_SLOTS.map((slot) => (
                        <option key={slot} value={slot}>
                          {slot}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="cake-title-input" className="block text-xs font-bold text-[#2C150D] mb-1">
                    Cake Name / Occasion
                  </label>
                  <input
                    id="cake-title-input"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Signature Birthday Celebration Cake"
                    className="w-full px-3 py-2 rounded-xl border border-[#DECBB8] bg-white text-xs text-[#2C150D]"
                  />
                </div>

                {/* Reference Photo Upload (optional — 3D snapshot auto-captured too!) */}
                <div className="rounded-xl border border-dashed border-[#D1B89E] bg-[#FAF5EE] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#2C150D]">
                      Reference Photo (Optional)
                    </span>
                    <button
                      type="button"
                      disabled={uploadingImage}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2C150D] text-[#FBE6B4] text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      {uploadingImage ? 'Uploading...' : referenceImageUrl ? 'Change' : 'Upload'}
                    </button>
                  </div>
                  {referenceImageUrl && (
                    <div className="flex items-center gap-2.5 bg-white rounded-lg p-1.5 border border-[#EADDCB]">
                      <img
                        src={referenceImageUrl}
                        alt="Reference cake"
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded object-cover shrink-0"
                      />
                      <span className="text-[11px] text-[#5B4236] truncate flex-1">
                        {referenceImageName || 'Attached reference image'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setReferenceImageUrl('');
                          setReferenceImageName('');
                        }}
                        className="p-1 text-[#A5374F] cursor-pointer"
                        aria-label="Remove reference image"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                  <ImageUrlInputBar
                    compact
                    showLibraryButton={false}
                    placeholder="Or paste reference image URL..."
                    onApply={(url) => {
                      setReferenceImageUrl(url);
                      setReferenceImageName('Reference URL');
                    }}
                    onError={(msg) => onNotify?.(msg)}
                  />
                </div>

                {/* Admin / Guest Contact Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="cake-guest-name" className="block text-xs font-bold text-[#2C150D] mb-1">
                      {mode === 'admin' ? 'Customer Name *' : 'Your Name'}
                    </label>
                    <input
                      id="cake-guest-name"
                      type="text"
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="Full Name"
                      className="w-full px-3 py-2 rounded-xl border border-[#DECBB8] bg-white text-xs text-[#2C150D]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cake-guest-phone" className="block text-xs font-bold text-[#2C150D] mb-1">
                      {mode === 'admin' ? 'Customer Mobile *' : 'WhatsApp Mobile'}
                    </label>
                    <input
                      id="cake-guest-phone"
                      type="tel"
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(e.target.value)}
                      placeholder="10-digit mobile"
                      className="w-full px-3 py-2 rounded-xl border border-[#DECBB8] bg-white text-xs text-[#2C150D]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="cake-chef-notes" className="block text-xs font-bold text-[#2C150D] mb-1">
                    Chef Instructions / Dietary Notes
                  </label>
                  <textarea
                    id="cake-chef-notes"
                    rows={2}
                    value={chefNotes}
                    onChange={(e) => setChefNotes(e.target.value)}
                    placeholder="Less sweet cream, nut allergy note, candle request..."
                    className="w-full px-3 py-2 rounded-xl border border-[#DECBB8] bg-white text-xs text-[#2C150D] resize-none"
                  />
                </div>
              </div>
            )}
          </div>

          {/* STICKY BOTTOM ACTION BAR (Always Visible) */}
          <div className="shrink-0 px-4 py-3 border-t border-[#DECBB8] bg-[#2C150D] text-[#FAF5EE] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-baseline gap-2">
                <span className="text-lg font-bold font-mono tabular-nums text-[#FBE6B4]">
                  ₹{estimatedTotal.toLocaleString('en-IN')}
                </span>
                <span className="text-[11px] text-[#E6D4C0] truncate">
                  {placedToppings.length > 0 ? `${placedToppings.length} toppings` : '100% eggless'}
                </span>
              </div>
              <p className="text-[11px] text-[#D8C2AE] truncate">{summaryLine}</p>
            </div>
            <button
              type="button"
              onClick={handleAddToCartOrLock}
              className="shrink-0 min-h-[46px] px-4 md:px-5 rounded-xl bg-gradient-to-r from-[#D8A133] to-[#C98A1A] text-[#2C150D] text-xs md:text-sm font-bold flex items-center gap-1.5 shadow-lg active:scale-[0.97] transition-transform cursor-pointer whitespace-nowrap"
            >
              {mode === 'admin' ? (
                <>
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>Lock &amp; Send</span>
                </>
              ) : (
                <>
                  <span>Add to Cart</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </>
              )}
            </button>
          </div>
        </section>
      </div>

      {/* INSPIRATION PRESETS MODAL */}
      {showGalleryDrawer &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Cake inspiration presets"
            onClick={() => setShowGalleryDrawer(false)}
            className="fixed inset-0 z-[120] bg-black/55 flex items-end md:items-center justify-center p-0 md:p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[82vh] bg-[#FFFDF9] rounded-t-2xl md:rounded-2xl border border-[#DECBB8] flex flex-col overflow-hidden shadow-2xl"
            >
              <div className="px-4 py-3 border-b border-[#EADDCB] flex items-center justify-between bg-[#FAF5EE]">
                <h2 className="font-serif text-base font-bold text-[#2C150D]">
                  Load a Signature Preset onto 3D Stage
                </h2>
                <button
                  type="button"
                  onClick={() => setShowGalleryDrawer(false)}
                  className="p-1.5 rounded-full hover:bg-black/5 cursor-pointer"
                  aria-label="Close presets"
                >
                  <X className="w-4 h-4 text-[#2C150D]" />
                </button>
              </div>
              <div className="p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3">
                {activeExamples.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => applyExampleToStudio(ex)}
                    className="rounded-xl border border-[#DECBB8] bg-white overflow-hidden text-left hover:border-[#C98A1A] transition-colors cursor-pointer flex flex-col"
                  >
                    <div className="h-32 bg-[#F6EDE1] overflow-hidden">
                      <img
                        src={ex.imageUrl}
                        alt={ex.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-3">
                      <p className="text-xs font-bold text-[#2C150D] truncate">{ex.title}</p>
                      <p className="text-[11px] text-[#7A6154] mt-0.5">
                        {ex.weightKg} kg · {ex.tiers} {ex.tiers === 1 ? 'Tier' : 'Tiers'} · {ex.shape}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* SAVED DESIGNS MODAL */}
      {showSavedDrawer &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Saved custom cakes"
            onClick={() => setShowSavedDrawer(false)}
            className="fixed inset-0 z-[120] bg-black/55 flex items-end md:items-center justify-center p-0 md:p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg max-h-[78vh] bg-[#FFFDF9] rounded-t-2xl md:rounded-2xl border border-[#DECBB8] flex flex-col overflow-hidden shadow-2xl"
            >
              <div className="px-4 py-3 border-b border-[#EADDCB] flex items-center justify-between bg-[#FAF5EE]">
                <h2 className="font-serif text-base font-bold text-[#2C150D]">
                  Your Saved 3D Cakes
                </h2>
                <button
                  type="button"
                  onClick={() => setShowSavedDrawer(false)}
                  className="p-1.5 rounded-full hover:bg-black/5 cursor-pointer"
                  aria-label="Close saved designs"
                >
                  <X className="w-4 h-4 text-[#2C150D]" />
                </button>
              </div>
              <div className="p-4 overflow-y-auto space-y-2.5">
                {mySubmittedDesigns.map((saved) => (
                  <div
                    key={saved.id}
                    className="rounded-xl border border-[#DECBB8] bg-white p-2.5 flex items-center gap-3"
                  >
                    {(saved.snapshotDataUrl || saved.referenceImageUrl) && (
                      <img
                        src={saved.snapshotDataUrl || saved.referenceImageUrl}
                        alt={saved.title}
                        referrerPolicy="no-referrer"
                        className="w-14 h-14 rounded-lg object-cover bg-[#F6EDE1] shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-[#2C150D] truncate">{saved.title}</p>
                      <p className="text-[11px] text-[#7A6154]">
                        {saved.weightKg} kg · {saved.tiers} Tiers · ₹{saved.estimatedTotal.toLocaleString('en-IN')}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => loadSubmittedIntoStudio(saved)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#2C150D] text-[#FBE6B4] text-[11px] font-semibold cursor-pointer"
                      >
                        Load
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = deleteSavedCustomerCakeDesign(saved.id);
                          setMySubmittedDesigns(next);
                          onSavedDesignsChange?.(next);
                        }}
                        className="p-1.5 rounded-lg text-[#A5374F] hover:bg-[#FAF5EE] cursor-pointer"
                        aria-label="Delete saved design"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
