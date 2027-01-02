import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Cake,
  Check,
  Gift,
  GraduationCap,
  Heart,
  PartyPopper,
  Search,
  ShoppingBag,
  Sparkles,
  Utensils,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  CakeDesignExample,
  DecorCategory,
  EventDecorItem,
  GiftAgeGroup,
  GiftCatalogItem,
  GiftCategory,
  GiftOccasion,
  LandingThemeSettings,
} from '../../types/oms';
import { CartItem, StorefrontRoute } from '../../types/storefront';
import {
  getButtonInlineStyle,
  getCardEffectClasses,
  getCardInlineStyle,
} from '../../utils/themeEffects';

interface DecorGiftsHubViewProps {
  theme?: LandingThemeSettings;
  decorItems: EventDecorItem[];
  giftItems: GiftCatalogItem[];
  cakeExamples?: CakeDesignExample[];
  initialSection?: 'decor' | 'gifts';
  isStoreOpen: boolean;
  storeClosedReopenLabel?: string;
  onAddCartItem: (item: CartItem) => void;
  onSelectCakeExample?: (example: CakeDesignExample) => void;
  onNavigate: (route: StorefrontRoute) => void;
  onNotify?: (msg: string) => void;
}

const DECOR_CATEGORIES: Array<'All' | DecorCategory> = [
  'All',
  'Balloon & Arch Setups',
  'Backdrops & Neon',
  'Cake Toppers & Candles',
  'Table Styling & Props',
  'Complete Theme Kits',
];

const GIFT_OCCASIONS: Array<'All' | GiftOccasion> = [
  'All',
  'Birthday',
  'Student & Academic',
  'Anniversary',
  'Wedding & Engagement',
  'Baby Shower',
  'Housewarming',
  'Corporate & Return Gift',
];

const GIFT_AGE_GROUPS: Array<'All' | GiftAgeGroup> = [
  'All',
  'Kids (1-5 yrs)',
  'Junior (6-10 yrs)',
  'Tweens & Teens (11-17 yrs)',
  'Young Adults (18-25 yrs)',
  'Adults & Parents (26-50 yrs)',
  'Seniors (50+ yrs)',
  'All Ages',
];

const GIFT_CATEGORIES: Array<'All' | GiftCategory> = [
  'All',
  'Educational & STEM Kits',
  'Student Study & Stationery',
  'Art & Creative Kits',
  'Gourmet Choco & Gelato Hampers',
  'Personalized Keepsakes',
  'Return Gift Packs',
];

export function DecorGiftsHubView({
  theme,
  decorItems,
  giftItems,
  cakeExamples = [],
  initialSection,
  isStoreOpen,
  storeClosedReopenLabel,
  onAddCartItem,
  onSelectCakeExample,
  onNavigate,
  onNotify,
}: DecorGiftsHubViewProps) {
  const decorSectionRef = useRef<HTMLElement | null>(null);
  const giftSectionRef = useRef<HTMLElement | null>(null);

  const primary = theme?.primaryColor || '#411902';
  const secondary = theme?.secondaryColor || '#A5374F';
  const cardCls = theme
    ? getCardEffectClasses(theme)
    : 'rounded-2xl bg-white border border-[#D7C2B9]/75 transition-all hover:-translate-y-0.5 hover:shadow-md';
  const cardStyle = theme ? getCardInlineStyle(theme) : undefined;
  const headingStyle = theme?.displayFont
    ? { fontFamily: `"${theme.displayFont}", Georgia, serif` }
    : undefined;

  // Decor Gallery Filters & Per-Item Selection
  const [decorCategory, setDecorCategory] = useState<'All' | DecorCategory>('All');
  const [decorOccasion, setDecorOccasion] = useState<string>('All');
  const [decorSearch, setDecorSearch] = useState('');
  const [decorVariantIdx, setDecorVariantIdx] = useState<Record<string, number>>({});
  const [decorNotes, setDecorNotes] = useState<Record<string, string>>({});
  const [lightboxDecor, setLightboxDecor] = useState<EventDecorItem | null>(null);
  const [lightboxImageIdx, setLightboxImageIdx] = useState(0);

  // Gift Finder 3-Axis Filters & Per-Item Selection
  const [giftOccasion, setGiftOccasion] = useState<'All' | GiftOccasion>('All');
  const [giftAgeGroup, setGiftAgeGroup] = useState<'All' | GiftAgeGroup>('All');
  const [giftCategory, setGiftCategory] = useState<'All' | GiftCategory>('All');
  const [studentEduOnly, setStudentEduOnly] = useState(false);
  const [giftSearch, setGiftSearch] = useState('');
  const [giftVariantIdx, setGiftVariantIdx] = useState<Record<string, number>>({});
  const [giftWishNotes, setGiftWishNotes] = useState<Record<string, string>>({});
  const [selectedGiftModal, setSelectedGiftModal] = useState<GiftCatalogItem | null>(null);

  useEffect(() => {
    if (!initialSection) return;
    const target = initialSection === 'gifts' ? giftSectionRef.current : decorSectionRef.current;
    if (target) {
      window.setTimeout(() => {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    }
  }, [initialSection]);

  const liveDecor = useMemo(
    () =>
      decorItems
        .filter((d) => d.available)
        .slice()
        .sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured))),
    [decorItems]
  );

  const decorOccasions = useMemo(() => {
    const set = new Set<string>();
    liveDecor.forEach((d) => {
      if (d.occasion) set.add(d.occasion);
    });
    return ['All', ...Array.from(set)];
  }, [liveDecor]);

  const resolveDecorCat = (d: EventDecorItem): DecorCategory => {
    if (d.category) return d.category;
    const text = `${d.name} ${d.description}`.toLowerCase();
    if (text.includes('arch') || text.includes('balloon')) return 'Balloon & Arch Setups';
    if (text.includes('neon') || text.includes('backdrop') || text.includes('curtain')) {
      return 'Backdrops & Neon';
    }
    if (text.includes('topper') || text.includes('candle') || text.includes('sparkler')) {
      return 'Cake Toppers & Candles';
    }
    if (text.includes('table') || text.includes('plate') || text.includes('hat')) {
      return 'Table Styling & Props';
    }
    return 'Complete Theme Kits';
  };

  const decorCategoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: liveDecor.length };
    DECOR_CATEGORIES.forEach((c) => {
      if (c !== 'All') counts[c] = 0;
    });
    liveDecor.forEach((d) => {
      const cat = resolveDecorCat(d);
      counts[cat] = (counts[cat] ?? 0) + 1;
    });
    return counts;
  }, [liveDecor]);

  const filteredDecor = useMemo(() => {
    const q = decorSearch.trim().toLowerCase();
    return liveDecor.filter((d) => {
      const resolvedCat = resolveDecorCat(d);
      if (decorCategory !== 'All' && resolvedCat !== decorCategory) return false;
      if (decorOccasion !== 'All' && d.occasion !== decorOccasion) return false;
      if (q) {
        const hit =
          d.name.toLowerCase().includes(q) ||
          d.description.toLowerCase().includes(q) ||
          d.occasion.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [liveDecor, decorCategory, decorOccasion, decorSearch]);

  const liveGifts = useMemo(
    () =>
      giftItems
        .filter((g) => g.available)
        .slice()
        .sort((a, b) => Number(b.featured) - Number(a.featured)),
    [giftItems]
  );

  const filteredGifts = useMemo(() => {
    const q = giftSearch.trim().toLowerCase();
    return liveGifts.filter((g) => {
      if (giftOccasion !== 'All' && !g.occasions.includes(giftOccasion)) return false;
      if (giftAgeGroup !== 'All' && !g.ageGroups.includes(giftAgeGroup)) return false;
      if (giftCategory !== 'All' && g.category !== giftCategory) return false;
      if (studentEduOnly && !g.isEducationalSpecial && !g.isStudentRecommended) return false;
      if (q) {
        const hit =
          g.name.toLowerCase().includes(q) ||
          g.description.toLowerCase().includes(q) ||
          g.category.toLowerCase().includes(q) ||
          g.occasions.some((o) => o.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [liveGifts, giftOccasion, giftAgeGroup, giftCategory, studentEduOnly, giftSearch]);

  const featuredCakes = useMemo(
    () =>
      cakeExamples
        .filter((ex) => ex.active)
        .slice()
        .sort((a, b) => Number(b.featuredByAdmin) - Number(a.featuredByAdmin))
        .slice(0, 3),
    [cakeExamples]
  );

  const handleAddDecorKit = (item: EventDecorItem) => {
    if (!isStoreOpen) {
      onNotify?.(
        `Sorry for the inconvenience — online orders are closed right now (${storeClosedReopenLabel || 'check store hours'}).`
      );
      return;
    }
    if (item.stockQty <= 0) {
      onNotify?.(`"${item.name}" is currently out of stock.`);
      return;
    }
    const variants = item.variants && item.variants.length > 0 ? item.variants : [{ label: item.unit, priceDelta: 0 }];
    const idx = decorVariantIdx[item.id] ?? 0;
    const chosen = variants[idx] ?? variants[0];
    const note = (decorNotes[item.id] || '').trim();
    const finalPrice = item.price + chosen.priceDelta;

    onAddCartItem({
      cartItemId: `${item.id}::${chosen.label}::::${note}`,
      menuItemId: item.id,
      name: item.name,
      category: item.category || 'Party Decor',
      image: item.image,
      basePrice: item.price,
      selectedVariant: { label: chosen.label, priceDelta: chosen.priceDelta },
      selectedAddons: [],
      giftNote: note || undefined,
      qty: 1,
      unitPrice: finalPrice,
      kind: 'decor',
    });
  };

  const handleAddGiftBox = (gift: GiftCatalogItem) => {
    if (!isStoreOpen) {
      onNotify?.(
        `Sorry for the inconvenience — online orders are closed right now (${storeClosedReopenLabel || 'check store hours'}).`
      );
      return;
    }
    if (gift.stockQty <= 0) {
      onNotify?.(`"${gift.name}" is currently out of stock.`);
      return;
    }
    const variants = gift.variants && gift.variants.length > 0 ? gift.variants : [{ label: gift.unit, priceDelta: 0 }];
    const idx = giftVariantIdx[gift.id] ?? 0;
    const chosen = variants[idx] ?? variants[0];
    const wishNote = (giftWishNotes[gift.id] || '').trim();
    const finalPrice = gift.price + chosen.priceDelta;

    onAddCartItem({
      cartItemId: `${gift.id}::${chosen.label}::::${wishNote}`,
      menuItemId: gift.id,
      name: gift.name,
      category: gift.category,
      image: gift.image,
      basePrice: gift.price,
      selectedVariant: { label: chosen.label, priceDelta: chosen.priceDelta },
      selectedAddons: [],
      giftNote: wishNote || undefined,
      qty: 1,
      unitPrice: finalPrice,
      kind: 'gift',
    });
  };

  const hasActiveGiftFilters =
    giftOccasion !== 'All' ||
    giftAgeGroup !== 'All' ||
    giftCategory !== 'All' ||
    studentEduOnly ||
    Boolean(giftSearch.trim());

  return (
    <div className="py-8 sm:py-10 relative z-[1]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-12">
        {/* HERO BANNER & 4-POINT CELEBRATION JOURNEY NAVIGATOR */}
        <section
          className="rounded-3xl p-6 sm:p-9 text-white relative overflow-hidden shadow-md"
          style={{
            background: `linear-gradient(135deg, ${primary} 0%, #240914 60%, #140509 100%)`,
          }}
        >
          <div className="relative z-10 flex flex-col gap-6">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
              <div className="max-w-2xl">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#FEB693]">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>One-Stop Party Decor Gallery &amp; Smart Gift Studio</span>
                </p>
                <h1
                  className="font-display text-3xl sm:text-4xl lg:text-[42px] font-bold mt-2 leading-tight"
                  style={{ textWrap: 'balance', ...headingStyle }}
                >
                  Complete Your Celebration: Decor Gallery, Educational Gifts &amp; Hampers
                </h1>
                <p className="text-xs sm:text-sm text-white/85 mt-2.5 leading-relaxed">
                  Order pastel balloon arches, neon backdrops, birthday sparklers, and age-matched Educational STEM or Student Birthday gift boxes together with your eggless cake and gelato in a single delivery.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => decorSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
                  className="px-5 py-2.5 rounded-full bg-[#FEB693] text-[#411902] text-xs font-bold whitespace-nowrap cursor-pointer hover:bg-white transition-colors"
                >
                  Browse Decor Gallery ({liveDecor.length})
                </button>
                <button
                  type="button"
                  onClick={() => giftSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
                  className="px-5 py-2.5 rounded-full bg-white/12 hover:bg-white/20 border border-white/25 text-white text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors"
                >
                  Open Smart Gift Finder ({liveGifts.length})
                </button>
              </div>
            </div>

            {/* 4 Connected Celebration Journey Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-white/12">
              <button
                type="button"
                onClick={() => onNavigate('cake-studio')}
                className="rounded-2xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 p-3.5 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-[#FEB693]">01 · Bespoke Cakes</p>
                  <p className="text-xs font-bold text-white truncate">
                    Admin Cake Examples &amp; Upload
                  </p>
                </div>
                <Cake className="w-4 h-4 text-[#FEB693] shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => decorSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
                className="rounded-2xl bg-white/[0.12] hover:bg-white/[0.2] border border-[#FEB693]/40 p-3.5 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-[#FEB693]">02 · Venue &amp; Table</p>
                  <p className="text-xs font-bold text-white truncate">
                    Party Decorations Gallery
                  </p>
                </div>
                <PartyPopper className="w-4 h-4 text-[#FEB693] shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setGiftOccasion('Student & Academic');
                  setStudentEduOnly(true);
                  giftSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="rounded-2xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 p-3.5 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-[#FEB693]">03 · Age &amp; Occasion</p>
                  <p className="text-xs font-bold text-white truncate">
                    Student &amp; Birthday Gift Finder
                  </p>
                </div>
                <GraduationCap className="w-4 h-4 text-[#FEB693] shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('catering')}
                className="rounded-2xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 p-3.5 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-[#FEB693]">04 · 25–1000+ Guests</p>
                  <p className="text-xs font-bold text-white truncate">
                    Book Live Gelato Catering
                  </p>
                </div>
                <Utensils className="w-4 h-4 text-[#FEB693] shrink-0" />
              </button>
            </div>
          </div>
        </section>

        {/* SECTION 1: PARTY DECORATIONS & STYLING GALLERY */}
        <section ref={decorSectionRef} className="flex flex-col gap-6 scroll-mt-20">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p
                className="text-xs font-semibold uppercase tracking-[0.16em]"
                style={{ color: secondary }}
              >
                Purchase Individually or Add Alongside Your Cake
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1D1B17] mt-1" style={headingStyle}>
                Party Decorations &amp; Venue Styling Gallery
              </h2>
              <p className="text-sm text-[#52443D] mt-1">
                Tap any decoration kit photo to inspect close-up styling, select your size/edition, add a custom banner note, and add directly to your cart.
              </p>
            </div>

            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-[#85746C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={decorSearch}
                onChange={(e) => setDecorSearch(e.target.value)}
                placeholder="Search arches, neon, candles..."
                className="w-full h-10 pl-10 pr-4 rounded-full bg-white border border-[#D7C2B9] text-xs text-[#1D1B17] focus:outline-none focus:border-[#411902]"
              />
            </div>
          </div>

          {/* Decor Category & Occasion Filter Bar */}
          <div className="rounded-2xl bg-white border border-[#D7C2B9]/75 p-4 flex flex-col gap-3 shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              {DECOR_CATEGORIES.map((cat) => {
                const count = decorCategoryCounts[cat] ?? 0;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setDecorCategory(cat)}
                    className={`px-3.5 py-2 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      decorCategory === cat
                        ? 'text-white'
                        : 'bg-[#F3EDE5] text-[#52443D] hover:text-[#1D1B17]'
                    }`}
                    style={decorCategory === cat ? { backgroundColor: primary } : undefined}
                  >
                    {cat === 'All' ? `All Decor (${count})` : `${cat} (${count})`}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-[#D7C2B9]/40">
              <span className="text-[11px] font-semibold text-[#85746C] mr-1">Occasion:</span>
              {decorOccasions.map((occ) => (
                <button
                  key={occ}
                  type="button"
                  onClick={() => setDecorOccasion(occ)}
                  className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    decorOccasion === occ
                      ? 'text-white'
                      : 'bg-[#FFF8F0] border border-[#D7C2B9]/70 text-[#52443D] hover:border-[#411902]'
                  }`}
                  style={decorOccasion === occ ? { backgroundColor: secondary } : undefined}
                >
                  {occ}
                </button>
              ))}
            </div>
          </div>

          {filteredDecor.length === 0 ? (
            <div className="rounded-3xl bg-white border border-dashed border-[#D7C2B9] p-10 text-center">
              <p className="font-display text-lg font-bold text-[#1D1B17]">
                No decoration kits match these filters
              </p>
              <button
                type="button"
                onClick={() => {
                  setDecorCategory('All');
                  setDecorOccasion('All');
                  setDecorSearch('');
                }}
                className="mt-3 px-5 py-2 rounded-full text-xs font-semibold text-white cursor-pointer"
                style={{ backgroundColor: primary }}
              >
                Show All Decoration Kits
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
              {filteredDecor.map((item) => {
                const variants =
                  item.variants && item.variants.length > 0
                    ? item.variants
                    : [{ label: item.unit, priceDelta: 0 }];
                const selectedIdx = decorVariantIdx[item.id] ?? 0;
                const chosenVariant = variants[selectedIdx] ?? variants[0];
                const finalPrice = item.price + chosenVariant.priceDelta;
                const finalMrp =
                  item.mrp && item.mrp > item.price
                    ? item.mrp + chosenVariant.priceDelta
                    : undefined;
                const savingsInr =
                  finalMrp && finalMrp > finalPrice ? finalMrp - finalPrice : 0;
                const discountPct =
                  finalMrp && savingsInr > 0
                    ? Math.round((savingsInr / finalMrp) * 100)
                    : 0;

                return (
                  <article
                    key={item.id}
                    className={`overflow-hidden flex flex-col justify-between ${cardCls}`}
                    style={cardStyle}
                  >
                    <div>
                      <div className="relative aspect-[4/3] w-full bg-[#F9F3EB] overflow-hidden group">
                        {item.image ? (
                          <img
                            src={item.image}
                            alt={item.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center p-5 text-center bg-gradient-to-br from-[#FFEFF2] to-[#F9F3EB]">
                            <PartyPopper className="w-9 h-9 mb-2" style={{ color: secondary }} />
                            <span className="font-display text-sm font-bold" style={{ color: primary }}>
                              {item.occasion} Decor
                            </span>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setLightboxDecor(item);
                            setLightboxImageIdx(0);
                          }}
                          aria-label={`Zoom gallery view for ${item.name}`}
                          className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/60 hover:bg-black/85 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                        >
                          <ZoomIn className="w-3.5 h-3.5" />
                          <span>Inspect Kit</span>
                        </button>
                      </div>

                      <div className="p-5 flex flex-col gap-2.5">
                        <p className="text-[11px] font-medium text-[#6E5C53] truncate">
                          {item.category || 'Complete Theme Kits'} · {item.occasion}
                          {item.featured ? ' · Popular Choice' : ''}
                        </p>
                        <h3 className="font-display text-lg font-bold text-[#1D1B17] leading-snug" style={headingStyle}>
                          {item.name}
                        </h3>
                        <p className="text-xs text-[#52443D] leading-relaxed line-clamp-2">
                          {item.description}
                        </p>

                        {item.includesList && item.includesList.length > 0 && (
                          <ul className="flex flex-col gap-1 pt-1 text-[11.5px] text-[#411902]">
                            {item.includesList.slice(0, 3).map((inc) => (
                              <li key={inc} className="flex items-start gap-1.5">
                                <Check className="w-3.5 h-3.5 text-[#1E6B43] shrink-0 mt-0.5" />
                                <span className="leading-snug">{inc}</span>
                              </li>
                            ))}
                          </ul>
                        )}

                        {variants.length > 1 ? (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {variants.map((v, vIdx) => (
                              <button
                                key={v.label}
                                type="button"
                                onClick={() =>
                                  setDecorVariantIdx((prev) => ({ ...prev, [item.id]: vIdx }))
                                }
                                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                                  selectedIdx === vIdx
                                    ? 'bg-[#411902] text-white border-[#411902]'
                                    : 'bg-[#FFF8F0] text-[#52443D] border-[#D7C2B9]'
                                }`}
                              >
                                {v.label}
                                {v.priceDelta > 0 ? ` (+₹${v.priceDelta})` : ''}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <p className="font-mono text-[11px] text-[#85746C]">
                            Pack: {item.unit} · {item.stockQty > 0 ? `${item.stockQty} kits ready` : 'Out of Stock'}
                          </p>
                        )}

                        <input
                          type="text"
                          value={decorNotes[item.id] ?? ''}
                          onChange={(e) =>
                            setDecorNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          placeholder="Optional banner name / balloon shade note..."
                          className="h-9 px-3 rounded-xl border border-[#D7C2B9]/85 bg-[#FFF8F0]/55 text-xs text-[#1D1B17] placeholder:text-[#85746C] focus:outline-none focus:border-[#411902]"
                        />
                      </div>
                    </div>

                    <div className="mx-5 pt-3 pb-4 border-t border-[#D7C2B9]/50 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span className="font-mono text-lg font-bold text-[#1D1B17] tabular-nums">
                            ₹{finalPrice.toLocaleString('en-IN')}
                          </span>
                          {finalMrp && savingsInr > 0 && (
                            <span className="font-mono text-xs text-[#85746C] line-through tabular-nums">
                              MRP ₹{finalMrp.toLocaleString('en-IN')}
                            </span>
                          )}
                        </div>
                        <span className="block text-[10.5px] text-[#6E5C53] tabular-nums">
                          {savingsInr > 0 ? (
                            <>
                              <span className="font-semibold text-[#1E6B43]">
                                Save ₹{savingsInr.toLocaleString('en-IN')} ({discountPct}% OFF)
                              </span>
                              <span aria-hidden="true"> · </span>
                            </>
                          ) : null}
                          {item.stockQty > 0 ? `${item.stockQty} ready` : 'Sold out'}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={item.stockQty <= 0}
                        onClick={() => handleAddDecorKit(item)}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold transition-all hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                        style={
                          theme
                            ? getButtonInlineStyle(theme, 'primary')
                            : { backgroundColor: primary, color: '#fff', borderRadius: '9999px' }
                        }
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        <span>{item.stockQty > 0 ? 'Add Decor Kit' : 'Out of Stock'}</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* SECTION 2: SMART MULTI-CATEGORY GIFT FINDER (AGE GROUPS & EDUCATIONAL SPECIALS) */}
        <section
          ref={giftSectionRef}
          className="rounded-3xl bg-[#F9F3EB]/85 border border-[#D7C2B9]/75 p-5 sm:p-8 flex flex-col gap-6 scroll-mt-20"
        >
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p
                className="text-xs font-semibold uppercase tracking-[0.16em]"
                style={{ color: secondary }}
              >
                Curated by Age Group, Occasion &amp; Student Needs
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1D1B17] mt-1" style={headingStyle}>
                Smart Celebration &amp; Student Educational Gift Finder
              </h2>
              <p className="text-sm text-[#52443D] mt-1">
                Picking a birthday gift is effortless—filter by recipient age group, occasion, or explore dedicated Educational STEM &amp; Student Birthday hampers with handwritten wish cards.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setStudentEduOnly((v) => !v);
                  if (!studentEduOnly) {
                    setGiftCategory('All');
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  studentEduOnly
                    ? 'bg-[#1E6B43] text-white border-[#1E6B43] shadow-xs'
                    : 'bg-white text-[#1E6B43] border-[#1E6B43]/40 hover:bg-[#ECFDF5]'
                }`}
              >
                <GraduationCap className="w-4 h-4" />
                <span>Student &amp; Educational Specials</span>
              </button>

              <div className="relative w-full sm:w-60">
                <Search className="w-4 h-4 text-[#85746C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={giftSearch}
                  onChange={(e) => setGiftSearch(e.target.value)}
                  placeholder="Search STEM, pen, hamper..."
                  className="w-full h-10 pl-10 pr-4 rounded-full bg-white border border-[#D7C2B9] text-xs text-[#1D1B17] focus:outline-none focus:border-[#411902]"
                />
              </div>
            </div>
          </div>

          {/* 3-Axis Guided Gift Filters */}
          <div className="rounded-2xl bg-white border border-[#D7C2B9]/80 p-4 sm:p-5 flex flex-col gap-4 shadow-xs">
            {/* Axis 1: Occasion */}
            <div className="flex flex-col gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#411902]">
                1. Choose Occasion
              </span>
              <div className="flex flex-wrap gap-1.5">
                {GIFT_OCCASIONS.map((occ) => (
                  <button
                    key={occ}
                    type="button"
                    onClick={() => setGiftOccasion(occ)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      giftOccasion === occ
                        ? 'text-white'
                        : 'bg-[#F3EDE5] text-[#52443D] hover:text-[#1D1B17]'
                    }`}
                    style={giftOccasion === occ ? { backgroundColor: primary } : undefined}
                  >
                    {occ === 'All' ? 'All Occasions' : occ}
                  </button>
                ))}
              </div>
            </div>

            {/* Axis 2: Age Group (Highlighted for Birthday & Student Gifts) */}
            <div className="flex flex-col gap-2 pt-3 border-t border-[#D7C2B9]/40">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#A5374F]">
                2. Select Recipient Age Group (Birthday &amp; Student Matcher)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {GIFT_AGE_GROUPS.map((age) => (
                  <button
                    key={age}
                    type="button"
                    onClick={() => setGiftAgeGroup(age)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      giftAgeGroup === age
                        ? 'text-white'
                        : 'bg-[#FFF8F0] border border-[#D7C2B9] text-[#52443D] hover:border-[#A5374F]'
                    }`}
                    style={giftAgeGroup === age ? { backgroundColor: secondary } : undefined}
                  >
                    {age === 'All' ? 'Every Age Group' : age}
                  </button>
                ))}
              </div>
            </div>

            {/* Axis 3: Gift Category */}
            <div className="flex flex-col gap-2 pt-3 border-t border-[#D7C2B9]/40">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#411902]">
                  3. Gift Category ({filteredGifts.length} matches)
                </span>
                {hasActiveGiftFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setGiftOccasion('All');
                      setGiftAgeGroup('All');
                      setGiftCategory('All');
                      setStudentEduOnly(false);
                      setGiftSearch('');
                    }}
                    className="text-xs font-semibold text-[#A5374F] hover:underline cursor-pointer"
                  >
                    Reset All Filters
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {GIFT_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setGiftCategory(cat)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      giftCategory === cat
                        ? 'bg-[#411902] text-white border-[#411902]'
                        : 'bg-white text-[#52443D] border-[#D7C2B9]/80 hover:border-[#411902]'
                    }`}
                  >
                    {cat === 'All' ? 'All Gift Categories' : cat}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Gift Results Grid */}
          {filteredGifts.length === 0 ? (
            <div className="rounded-2xl bg-white border border-dashed border-[#D7C2B9] p-10 text-center flex flex-col items-center gap-3">
              <Gift className="w-8 h-8 text-[#A5374F]" />
              <p className="font-display text-lg font-bold text-[#1D1B17]">
                No gift hampers match this exact combination
              </p>
              <p className="text-xs text-[#52443D] max-w-md">
                Try clearing one filter (such as Age Group or Occasion) to view all available curated gift boxes.
              </p>
              <button
                type="button"
                onClick={() => {
                  setGiftOccasion('All');
                  setGiftAgeGroup('All');
                  setGiftCategory('All');
                  setStudentEduOnly(false);
                  setGiftSearch('');
                }}
                className="px-5 py-2 rounded-full text-xs font-semibold text-white cursor-pointer"
                style={{ backgroundColor: primary }}
              >
                View All {liveGifts.length} Gift Boxes
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
              {filteredGifts.map((gift) => {
                const variants =
                  gift.variants && gift.variants.length > 0
                    ? gift.variants
                    : [{ label: gift.unit, priceDelta: 0 }];
                const selectedIdx = giftVariantIdx[gift.id] ?? 0;
                const chosenVariant = variants[selectedIdx] ?? variants[0];
                const finalPrice = gift.price + chosenVariant.priceDelta;
                const finalMrp =
                  gift.mrp && gift.mrp > gift.price
                    ? gift.mrp + chosenVariant.priceDelta
                    : undefined;
                const savingsInr =
                  finalMrp && finalMrp > finalPrice ? finalMrp - finalPrice : 0;
                const discountPct =
                  finalMrp && savingsInr > 0
                    ? Math.round((savingsInr / finalMrp) * 100)
                    : 0;

                return (
                  <article
                    key={gift.id}
                    className={`overflow-hidden flex flex-col justify-between ${cardCls}`}
                    style={cardStyle}
                  >
                    <div>
                      <div className="relative aspect-[4/3] w-full bg-[#F9F3EB] overflow-hidden group">
                        {gift.image ? (
                          <img
                            src={gift.image}
                            alt={gift.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center p-5 text-center bg-gradient-to-br from-[#F4FBF6] to-[#F9F3EB]">
                            <BookOpen className="w-9 h-9 mb-2 text-[#1E6B43]" />
                            <span className="font-display text-sm font-bold text-[#411902]">
                              {gift.category}
                            </span>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedGiftModal(gift)}
                          aria-label={`View details for ${gift.name}`}
                          className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/60 hover:bg-black/85 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                        >
                          <ZoomIn className="w-3.5 h-3.5" />
                          <span>Gift Inside</span>
                        </button>
                      </div>

                      <div className="p-5 flex flex-col gap-2">
                        {/* Zero-pill clean typographic metadata */}
                        <p className="text-[11px] font-medium text-[#6E5C53] truncate">
                          {gift.category}
                          {gift.isEducationalSpecial ? ' · Educational Special' : ''}
                          {' · '}
                          {gift.ageGroups.slice(0, 2).join(', ')}
                        </p>

                        <h3 className="font-display text-lg font-bold text-[#1D1B17] leading-snug" style={headingStyle}>
                          {gift.name}
                        </h3>
                        <p className="text-xs text-[#52443D] leading-relaxed line-clamp-2">
                          {gift.description}
                        </p>

                        <p className="text-[11px] font-semibold text-[#1E6B43]">
                          Best for: {gift.occasions.join(' · ')}
                        </p>

                        {gift.highlights && gift.highlights.length > 0 && (
                          <ul className="flex flex-col gap-1 pt-0.5 text-[11.5px] text-[#411902]">
                            {gift.highlights.slice(0, 2).map((hl) => (
                              <li key={hl} className="flex items-start gap-1.5">
                                <Check className="w-3.5 h-3.5 text-[#1E6B43] shrink-0 mt-0.5" />
                                <span className="leading-snug">{hl}</span>
                              </li>
                            ))}
                          </ul>
                        )}

                        {variants.length > 1 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {variants.map((v, vIdx) => (
                              <button
                                key={v.label}
                                type="button"
                                onClick={() =>
                                  setGiftVariantIdx((prev) => ({ ...prev, [gift.id]: vIdx }))
                                }
                                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                                  selectedIdx === vIdx
                                    ? 'bg-[#411902] text-white border-[#411902]'
                                    : 'bg-[#FFF8F0] text-[#52443D] border-[#D7C2B9]'
                                }`}
                              >
                                {v.label}
                                {v.priceDelta > 0 ? ` (+₹${v.priceDelta})` : ''}
                              </button>
                            ))}
                          </div>
                        )}

                        <input
                          type="text"
                          value={giftWishNotes[gift.id] ?? ''}
                          onChange={(e) =>
                            setGiftWishNotes((prev) => ({ ...prev, [gift.id]: e.target.value }))
                          }
                          placeholder={
                            gift.isStudentRecommended
                              ? 'Complimentary Student Wish / Name Card note...'
                              : 'Complimentary Gift Card message...'
                          }
                          className="h-9 px-3 rounded-xl border border-[#D7C2B9]/85 bg-[#FFF8F0]/55 text-xs text-[#1D1B17] placeholder:text-[#85746C] focus:outline-none focus:border-[#411902]"
                        />
                      </div>
                    </div>

                    <div className="mx-5 pt-3 pb-4 border-t border-[#D7C2B9]/50 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span className="font-mono text-lg font-bold text-[#1D1B17] tabular-nums">
                            ₹{finalPrice.toLocaleString('en-IN')}
                          </span>
                          {finalMrp && savingsInr > 0 && (
                            <span className="font-mono text-xs text-[#85746C] line-through tabular-nums">
                              MRP ₹{finalMrp.toLocaleString('en-IN')}
                            </span>
                          )}
                        </div>
                        <span className="block text-[10.5px] text-[#6E5C53] tabular-nums">
                          {savingsInr > 0 ? (
                            <>
                              <span className="font-semibold text-[#1E6B43]">
                                Save ₹{savingsInr.toLocaleString('en-IN')} ({discountPct}% OFF)
                              </span>
                              <span aria-hidden="true"> · </span>
                            </>
                          ) : null}
                          {gift.unit} · {gift.stockQty > 0 ? `${gift.stockQty} left` : 'Out of Stock'}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={gift.stockQty <= 0}
                        onClick={() => handleAddGiftBox(gift)}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold transition-all hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                        style={
                          theme
                            ? getButtonInlineStyle(theme, 'primary')
                            : { backgroundColor: primary, color: '#fff', borderRadius: '9999px' }
                        }
                      >
                        <Gift className="w-3.5 h-3.5" />
                        <span>{gift.stockQty > 0 ? 'Add Gift to Cart' : 'Sold Out'}</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* SECTION 3: CONNECTED CAKE EXAMPLES & LIVE CATERING BRIDGE */}
        <section className="rounded-3xl bg-white border border-[#D7C2B9]/80 p-6 sm:p-8 flex flex-col gap-6 shadow-xs">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p
                className="text-xs font-semibold uppercase tracking-[0.16em]"
                style={{ color: secondary }}
              >
                Pair Your Decor &amp; Gifts with a Custom Eggless Cake
              </p>
              <h2 className="font-display text-2xl font-bold text-[#1D1B17] mt-1" style={headingStyle}>
                Signature Cake Designs Marked by Our Chefs
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('cake-studio')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-white cursor-pointer"
                style={{ backgroundColor: primary }}
              >
                <Cake className="w-3.5 h-3.5" />
                <span>Open Cake Studio</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('catering')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#D7C2B9] text-xs font-semibold text-[#411902] hover:bg-[#FFF8F0] cursor-pointer"
              >
                <span>Live Catering Counters</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {featuredCakes.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {featuredCakes.map((ex) => (
                <div
                  key={ex.id}
                  className="rounded-2xl border border-[#D7C2B9]/75 bg-[#FFF8F0]/50 overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="aspect-[4/3] w-full bg-[#F9F3EB] overflow-hidden">
                      <img
                        src={ex.imageUrl}
                        alt={ex.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-4 flex flex-col gap-1">
                      <p className="text-[11px] font-medium text-[#6E5C53]">
                        {ex.occasion} · {ex.weightKg} kg · {ex.tiers} {ex.tiers === 1 ? 'Tier' : 'Tiers'}
                      </p>
                      <h3 className="font-display text-base font-bold text-[#1D1B17]">
                        {ex.title}
                      </h3>
                      <p className="text-xs text-[#52443D] line-clamp-2">{ex.tagline}</p>
                    </div>
                  </div>
                  <div className="mx-4 pt-3 pb-4 border-t border-[#D7C2B9]/45 flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-bold text-[#411902] tabular-nums">
                      From ₹{ex.baseEstimateInr.toLocaleString('en-IN')}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (onSelectCakeExample) {
                          onSelectCakeExample(ex);
                        } else {
                          onNavigate('cake-studio');
                        }
                      }}
                      className="px-3.5 py-1.5 rounded-full text-xs font-semibold text-white cursor-pointer"
                      style={{ backgroundColor: secondary }}
                    >
                      Customize in 3D Studio →
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* DECOR GALLERY LIGHTBOX MODAL */}
      {lightboxDecor && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxDecor.name}
          onClick={() => setLightboxDecor(null)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-3xl bg-white overflow-hidden shadow-2xl border border-[#D7C2B9]"
          >
            <div className="relative aspect-[4/3] w-full bg-[#F9F3EB]">
              {(() => {
                const imgs =
                  lightboxDecor.galleryImages && lightboxDecor.galleryImages.length > 0
                    ? lightboxDecor.galleryImages
                    : lightboxDecor.image
                      ? [lightboxDecor.image]
                      : [];
                const activeSrc = imgs[lightboxImageIdx % Math.max(1, imgs.length)];
                return activeSrc ? (
                  <img
                    src={activeSrc}
                    alt={lightboxDecor.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : null;
              })()}
              <button
                type="button"
                onClick={() => setLightboxDecor(null)}
                aria-label="Close decor preview"
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/65 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              {lightboxDecor.galleryImages && lightboxDecor.galleryImages.length > 1 && (
                <div className="absolute bottom-3 left-3 flex gap-1.5">
                  {lightboxDecor.galleryImages.map((src, idx) => (
                    <button
                      key={`${src}-${idx}`}
                      type="button"
                      onClick={() => setLightboxImageIdx(idx)}
                      className={`w-12 h-9 rounded-lg overflow-hidden border-2 cursor-pointer ${
                        lightboxImageIdx === idx ? 'border-white scale-105' : 'border-white/40 opacity-80'
                      }`}
                    >
                      <img src={src} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="p-6 flex flex-col gap-3">
              <p className="text-xs font-semibold text-[#A5374F]">
                {lightboxDecor.category || 'Party Decor'} · {lightboxDecor.occasion} · {lightboxDecor.unit}
              </p>
              <h3 className="font-display text-2xl font-bold text-[#1D1B17]">
                {lightboxDecor.name}
              </h3>
              <p className="text-sm text-[#52443D] leading-relaxed">{lightboxDecor.description}</p>
              {lightboxDecor.includesList && lightboxDecor.includesList.length > 0 && (
                <div className="rounded-2xl bg-[#FFF8F0] border border-[#D7C2B9]/65 p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#411902] mb-1.5">
                    Included in This Setup
                  </p>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-[#1D1B17]">
                    {lightboxDecor.includesList.map((inc) => (
                      <li key={inc} className="flex items-start gap-1.5">
                        <Check className="w-3.5 h-3.5 text-[#1E6B43] shrink-0 mt-0.5" />
                        <span>{inc}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="flex items-center justify-between pt-2 gap-3">
                <div>
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                    <span className="font-mono text-xl font-bold text-[#411902] tabular-nums">
                      ₹{lightboxDecor.price.toLocaleString('en-IN')}
                    </span>
                    {lightboxDecor.mrp && lightboxDecor.mrp > lightboxDecor.price && (
                      <span className="font-mono text-sm text-[#85746C] line-through tabular-nums">
                        MRP ₹{lightboxDecor.mrp.toLocaleString('en-IN')}
                      </span>
                    )}
                  </div>
                  {lightboxDecor.mrp && lightboxDecor.mrp > lightboxDecor.price && (
                    <span className="text-xs font-semibold text-[#1E6B43] tabular-nums">
                      Offer Savings: ₹{(lightboxDecor.mrp - lightboxDecor.price).toLocaleString('en-IN')} (
                      {Math.round(((lightboxDecor.mrp - lightboxDecor.price) / lightboxDecor.mrp) * 100)}% OFF)
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    handleAddDecorKit(lightboxDecor);
                    setLightboxDecor(null);
                  }}
                  className="px-6 py-2.5 rounded-full text-xs font-bold text-white cursor-pointer"
                  style={{ backgroundColor: primary }}
                >
                  Add Setup to Cart →
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* GIFT DETAIL MODAL */}
      {selectedGiftModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedGiftModal.name}
          onClick={() => setSelectedGiftModal(null)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-3xl bg-white overflow-hidden shadow-2xl border border-[#D7C2B9]"
          >
            <div className="relative aspect-[4/3] w-full bg-[#F9F3EB]">
              {selectedGiftModal.image ? (
                <img
                  src={selectedGiftModal.image}
                  alt={selectedGiftModal.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <Heart className="w-10 h-10 text-[#A5374F]" />
                </div>
              )}
              <button
                type="button"
                onClick={() => setSelectedGiftModal(null)}
                aria-label="Close gift preview"
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/65 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 flex flex-col gap-3">
              <p className="text-xs font-semibold text-[#1E6B43]">
                {selectedGiftModal.category} · {selectedGiftModal.ageGroups.join(', ')}
              </p>
              <h3 className="font-display text-2xl font-bold text-[#1D1B17]">
                {selectedGiftModal.name}
              </h3>
              <p className="text-sm text-[#52443D] leading-relaxed">
                {selectedGiftModal.description}
              </p>
              {selectedGiftModal.highlights && selectedGiftModal.highlights.length > 0 && (
                <ul className="rounded-2xl bg-[#FFF8F0] border border-[#D7C2B9]/65 p-3.5 flex flex-col gap-1.5 text-xs text-[#1D1B17]">
                  {selectedGiftModal.highlights.map((hl) => (
                    <li key={hl} className="flex items-start gap-1.5">
                      <Check className="w-3.5 h-3.5 text-[#1E6B43] shrink-0 mt-0.5" />
                      <span>{hl}</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex items-center justify-between pt-2 gap-3">
                <div>
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                    <span className="font-mono text-xl font-bold text-[#411902] tabular-nums">
                      ₹{selectedGiftModal.price.toLocaleString('en-IN')}
                    </span>
                    {selectedGiftModal.mrp && selectedGiftModal.mrp > selectedGiftModal.price && (
                      <span className="font-mono text-sm text-[#85746C] line-through tabular-nums">
                        MRP ₹{selectedGiftModal.mrp.toLocaleString('en-IN')}
                      </span>
                    )}
                  </div>
                  {selectedGiftModal.mrp && selectedGiftModal.mrp > selectedGiftModal.price && (
                    <span className="text-xs font-semibold text-[#1E6B43] tabular-nums">
                      Offer Savings: ₹{(selectedGiftModal.mrp - selectedGiftModal.price).toLocaleString('en-IN')} (
                      {Math.round(((selectedGiftModal.mrp - selectedGiftModal.price) / selectedGiftModal.mrp) * 100)}% OFF)
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    handleAddGiftBox(selectedGiftModal);
                    setSelectedGiftModal(null);
                  }}
                  className="px-6 py-2.5 rounded-full text-xs font-bold text-white cursor-pointer"
                  style={{ backgroundColor: primary }}
                >
                  Add Gift Hamper to Cart →
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
