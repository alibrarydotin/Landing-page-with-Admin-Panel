import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import berryGanacheCakeImg from '../../assets/images/product_berry_ganache_cake_1797087066044.jpg';
import redVelvetBiscoffImg from '../../assets/images/product_redvelvet_biscoff_cake_1797146817034.jpg';
import { ImageUrlInputBar } from '../common/ImageUrlInputBar';
import {
  CakeDesignExample,
  CakeMaterialCategory,
  CakeMaterialItem,
  LandingThemeSettings,
  LockedCakeDesign,
} from '../../types/oms';
import { optimizeImageLightweight } from '../../utils/imageUpload';
import { CakeBlueprintPreview, CakeShapeIcon } from './CakeBlueprintPreview';

interface CakeDesignStudioProps {
  mode: 'storefront' | 'admin';
  theme?: LandingThemeSettings;
  materials: CakeMaterialItem[];
  examples?: CakeDesignExample[];
  prefillExample?: CakeDesignExample | null;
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
];

const CURATED_INSPIRATIONS = [
  {
    label: 'Royal Biscoff & Velvet Tier',
    url: redVelvetBiscoffImg,
    fileName: 'royal-biscoff-inspiration.jpg',
  },
  {
    label: 'Belgian Berry Ganache Silk',
    url: berryGanacheCakeImg,
    fileName: 'berry-ganache-inspiration.jpg',
  },
];

const BASE_RATE_PER_KG = 1150;
const EXTRA_TIER_FEE = 320;

export function CakeDesignStudio({
  mode,
  theme,
  materials,
  examples = [],
  prefillExample = null,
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
      const optimized = await optimizeImageLightweight(file, {
        maxWidth: 1080,
        maxHeight: 1080,
        maxTargetBytes: 240 * 1024,
        quality: 0.9,
        skipGoogleBucket: true,
      });

      let hostedUrl = optimized.dataUrl;
      try {
        const res = await fetch('/api/cake-designs/host-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            dataUrl: optimized.dataUrl,
            filename: file.name,
          }),
        });
        if (res.ok) {
          const json = (await res.json()) as { ok?: boolean; imageUrl?: string };
          if (json.ok && json.imageUrl) {
            hostedUrl = json.imageUrl;
          }
        }
      } catch {
        // Offline / local preview seamlessly retains optimized data URL
      }

      setReferenceImageUrl(hostedUrl);
      setReferenceImageName(file.name);
      onNotify?.('Cake reference design uploaded & attached to blueprint.');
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

  const handleLockBlueprint = (sendToDeskAfter = false) => {
    const codeSuffix = String(Math.floor(1000 + Math.random() * 9000));
    const lockCode = `#OMS-CAKE-${codeSuffix}`;
    const trimmedName = guestName.trim();
    const trimmedPhone = guestPhone.trim();

    if (sendToDeskAfter && mode === 'storefront' && (!trimmedName || !trimmedPhone)) {
      onNotify?.('Please enter your Name & WhatsApp Phone before sending to our Bakery Desk.');
      return;
    }

    const baseMat = selectedMaterials.find((m) => m.category === 'base');
    const fillMat = selectedMaterials.find((m) => m.category === 'filling');
    const frostMat = selectedMaterials.find((m) => m.category === 'frosting');
    const topperMat = selectedMaterials.find((m) => m.category === 'topper');

    const saved: LockedCakeDesign = {
      id: `cake-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      lockCode,
      title: title.trim() || `${occasion} Bespoke Cake`,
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
      frostingColorHex,
      accentColorHex,
      inscriptionText: inscriptionText.trim() || 'Celebrate!',
      inscriptionStyle,
      referenceImageUrl: referenceImageUrl || undefined,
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
      customerName: trimmedName || undefined,
      customerPhone: trimmedPhone || undefined,
    };

    onLockDesign(saved);

    setLockedDesign(saved);
    if (sendToDeskAfter) {
      setDeskSentNotice(
        `Locked Design ${saved.lockCode} sent directly to our Pastry Chef Desk! Show this code at our parlour or WhatsApp us anytime.`
      );
      onNotify?.(`Design ${saved.lockCode} locked & sent to Bakery Desk!`);
    } else {
      setDeskSentNotice(null);
      onNotify?.(`Cake Blueprint ${saved.lockCode} locked cleanly.`);
    }
  };

  return (
    <div className="py-8 sm:py-10 relative z-[1]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-7">
        {/* Studio Header */}
        <div
          className="rounded-3xl p-6 sm:p-8 text-white relative overflow-hidden shadow-md"
          style={{
            background: `linear-gradient(135deg, ${primary} 0%, #240914 62%, #140509 100%)`,
          }}
        >
          <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#FEB693]">
                <Award className="w-3.5 h-3.5" />
                <span>Bespoke Patisserie &amp; Pre-Booking Studio</span>
              </p>
              <h1
                className="font-display text-2xl sm:text-4xl font-bold mt-1.5 leading-tight"
                style={{
                  textWrap: 'balance',
                  ...(theme?.displayFont
                    ? { fontFamily: `"${theme.displayFont}", Georgia, serif` }
                    : {}),
                }}
              >
                Pick an Admin-Marked Design or Upload Yours &amp; Lock Blueprint
              </h1>
              <p className="text-xs sm:text-sm text-white/80 mt-2 leading-relaxed">
                Start from our chef-curated signature cakes or upload any birthday &amp; celebration photo, customise tiers, write the exact piped name, choose luxury chocolate brands, and lock your #OMS-CAKE code.
              </p>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/15 px-4 py-3 text-xs shrink-0">
              <p className="text-[#FEB693] font-semibold">100% Pure Veg · Eggless Kitchen</p>
              <p className="font-mono text-white/85 mt-0.5 tabular-nums">
                Estimated Quote: ₹{estimatedTotal.toLocaleString('en-IN')}
              </p>
            </div>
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
              className={`rounded-3xl bg-white border border-[#D7C2B9]/80 p-5 sm:p-6 flex flex-col gap-4 ${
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

              {/* Quick Parlour Style Inspirations */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-[#85746C]">
                  Or pick a studio base look:
                </span>
                {CURATED_INSPIRATIONS.map((sample) => (
                  <button
                    key={sample.label}
                    type="button"
                    onClick={() => {
                      setReferenceImageUrl(sample.url);
                      setReferenceImageName(sample.fileName);
                    }}
                    className={`inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full border text-xs font-semibold transition-colors cursor-pointer ${
                      referenceImageUrl === sample.url
                        ? 'border-[#411902] bg-[#411902] text-white'
                        : 'border-[#D7C2B9] bg-[#FFF8F0] text-[#411902] hover:bg-[#F3EDE5]'
                    }`}
                  >
                    <img
                      src={sample.url}
                      alt={sample.label}
                      className="w-5 h-5 rounded-full object-cover"
                    />
                    <span>{sample.label}</span>
                  </button>
                ))}
              </div>
            </section>

            {/* SECTION 2: Cake Dimensions, Tiers, Colours & Name Plaque */}
            <section
              className={`rounded-3xl bg-white border border-[#D7C2B9]/80 p-5 sm:p-6 flex flex-col gap-4 ${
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
                    className="h-10 px-3 rounded-xl border border-[#D7C2B9] bg-[#FFF8F0]/50 text-sm text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-semibold text-[#52443D]">
                  <span>Celebration Occasion</span>
                  <select
                    value={occasion}
                    onChange={(e) => setOccasion(e.target.value)}
                    className="h-10 px-3 rounded-xl border border-[#D7C2B9] bg-white text-sm text-[#1D1B17] focus:outline-none focus:border-[#411902]"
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

              {/* Color Swatches */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <span className="block text-xs font-semibold text-[#52443D] mb-1.5">
                    Outer Frosting Tone
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {FROSTING_SWATCHES.map((sw) => (
                      <button
                        key={sw.hex}
                        type="button"
                        title={sw.name}
                        onClick={() => setFrostingColorHex(sw.hex)}
                        className={`w-8 h-8 rounded-full border-2 cursor-pointer transition-transform ${
                          frostingColorHex === sw.hex
                            ? 'border-[#411902] scale-110 ring-2 ring-[#411902]/25'
                            : 'border-[#D7C2B9]'
                        }`}
                        style={{ backgroundColor: sw.hex }}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-[#52443D] mb-1.5">
                    Drip &amp; Piping Accent Colour
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {ACCENT_SWATCHES.map((sw) => (
                      <button
                        key={sw.hex}
                        type="button"
                        title={sw.name}
                        onClick={() => setAccentColorHex(sw.hex)}
                        className={`w-8 h-8 rounded-full border-2 cursor-pointer transition-transform ${
                          accentColorHex === sw.hex
                            ? 'border-[#411902] scale-110 ring-2 ring-[#411902]/25'
                            : 'border-[#D7C2B9]'
                        }`}
                        style={{ backgroundColor: sw.hex }}
                      />
                    ))}
                  </div>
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
                    className="h-10 px-3 rounded-xl border border-[#D7C2B9] bg-[#FFF8F0]/50 text-sm font-semibold text-[#1D1B17] focus:outline-none focus:border-[#411902]"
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
                    className="h-10 px-3 rounded-xl border border-[#D7C2B9] bg-white text-xs font-semibold text-[#1D1B17]"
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
                    className="h-10 px-3 rounded-xl border border-[#D7C2B9] bg-white font-mono text-xs text-[#1D1B17]"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-semibold text-[#52443D]">
                  <span>Delivery / Pickup Slot</span>
                  <select
                    value={eventSlot}
                    onChange={(e) => setEventSlot(e.target.value)}
                    className="h-10 px-3 rounded-xl border border-[#D7C2B9] bg-white text-xs text-[#1D1B17]"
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
                    className="h-10 px-3 rounded-xl border border-[#D7C2B9] bg-white text-xs text-[#1D1B17]"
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
                  className="p-3 rounded-xl border border-[#D7C2B9] bg-[#FFF8F0]/50 text-xs text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                />
              </label>
            </section>

            {/* SECTION 3: Verified Luxury Ingredient Brands & Special Materials */}
            <section
              className={`rounded-3xl bg-white border border-[#D7C2B9]/80 p-5 sm:p-6 flex flex-col gap-5 ${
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
            />

            {/* Lock & Action Console */}
            <div className="rounded-3xl bg-white border border-[#D7C2B9]/85 p-5 flex flex-col gap-3.5 shadow-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  disabled={isLocked}
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Your Name *"
                  className="h-10 px-3 rounded-xl border border-[#D7C2B9] bg-[#FFF8F0]/50 text-xs text-[#1D1B17] disabled:opacity-65"
                />
                <input
                  type="tel"
                  disabled={isLocked}
                  value={guestPhone}
                  onChange={(e) => setGuestPhone(e.target.value)}
                  placeholder="WhatsApp Mobile *"
                  className="h-10 px-3 rounded-xl border border-[#D7C2B9] bg-[#FFF8F0]/50 font-mono text-xs text-[#1D1B17] disabled:opacity-65"
                />
              </div>

              {!isLocked ? (
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => handleLockBlueprint(false)}
                    className="w-full py-3.5 px-5 rounded-full text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
                    style={{ backgroundColor: primary }}
                  >
                    <Lock className="w-4 h-4" />
                    <span>Lock Cake Design &amp; Generate #OMS Code</span>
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

      {zoomExample && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Inspect ${zoomExample.title}`}
          onClick={() => setZoomExample(null)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-3xl bg-white overflow-hidden shadow-2xl border border-[#D7C2B9]"
          >
            <div className="relative aspect-[4/3] w-full bg-[#F9F3EB]">
              {zoomExample.imageUrl ? (
                <img
                  src={zoomExample.imageUrl}
                  alt={zoomExample.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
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

            <div className="p-6 flex flex-col gap-3">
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
        </div>
      )}
    </div>
  );
}

