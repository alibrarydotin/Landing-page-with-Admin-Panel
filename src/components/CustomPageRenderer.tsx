import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  ImagePlus,
  Layers,
  Phone,
  Search,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { useOms } from '../context/OmsContext';
import { formatMasterPricingUnit } from '../services/masterCatalogueService';
import {
  CatalogueCategoryDoc,
  CatalogueItemDoc,
  CatalogueSubcategoryDoc,
  CustomBuiltPage,
  CustomPageItem,
  MasterCataloguePageDoc,
} from '../types/oms';
import { EventEnquiryBasketItem } from '../types/storefront';
import { PageIconDisplay } from './PageIconDisplay';
import {
  getCustomPageBackgroundStyle,
  getCustomPageButtonInlineStyle,
} from '../utils/customPages';

interface CustomPageRendererProps {
  page: CustomBuiltPage;
  isPreviewMode?: boolean;
  isAdminPreview?: boolean;
  onEditPageClick?: () => void;
  onEditBannerClick?: () => void;
  onBackToCatalogue?: () => void;
  masterPage?: MasterCataloguePageDoc;
  masterCategories?: CatalogueCategoryDoc[];
  masterSubcategories?: CatalogueSubcategoryDoc[];
  masterItems?: CatalogueItemDoc[];
  onSelectMasterItem?: (
    item: CatalogueItemDoc,
    categoryName: string,
    subcategoryName: string
  ) => void;
  onAddToEnquiryBasket?: (item: EventEnquiryBasketItem) => void;
}

export const CustomPageRenderer: React.FC<CustomPageRendererProps> = ({
  page,
  isPreviewMode = false,
  isAdminPreview = false,
  onEditPageClick,
  onEditBannerClick,
  onBackToCatalogue,
  masterPage,
  masterCategories,
  masterSubcategories,
  masterItems,
  onSelectMasterItem,
  onAddToEnquiryBasket,
}) => {
  const { settings, addBulkInquiry, showToast } = useOms();
  const effectivePreviewMode = isPreviewMode || isAdminPreview;
  const hasMasterHierarchy = Boolean(masterPage && masterItems);

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('ALL');
  const [selectedSubcategoryId, setSelectedSubcategoryId] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  const [bookingItem, setBookingItem] = useState<CustomPageItem | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [guestCountInput, setGuestCountInput] = useState('');
  const [venueName, setVenueName] = useState('');
  const [customerNotes, setCustomerNotes] = useState('');
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);

  const heroBannerSlides = useMemo(() => {
    const masterExtras = Array.isArray(masterPage?.additionalBannerUrls)
      ? masterPage.additionalBannerUrls
      : [];
    const pageExtras = Array.isArray(page.additionalBannerUrls)
      ? page.additionalBannerUrls
      : [];
    const effectiveExtras = masterExtras.length > 0 ? masterExtras : pageExtras;
    const raw = [
      masterPage?.bannerImageUrl || page.bannerImageUrl || '',
      ...effectiveExtras,
    ]
      .map((u) => (u || '').trim())
      .filter(Boolean);
    return Array.from(new Set(raw));
  }, [
    masterPage?.bannerImageUrl,
    masterPage?.additionalBannerUrls,
    page.bannerImageUrl,
    page.additionalBannerUrls,
  ]);

  useEffect(() => {
    setActiveSlideIdx(0);
  }, [page.id, heroBannerSlides.length]);

  useEffect(() => {
    if (heroBannerSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveSlideIdx((prev) => (prev + 1) % heroBannerSlides.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [heroBannerSlides.length]);

  const activeMasterCategories = useMemo(
    () =>
      (masterCategories || [])
        .filter((c) => c.active !== false)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [masterCategories]
  );

  const activeMasterSubcategories = useMemo(() => {
    const base = (masterSubcategories || [])
      .filter((s) => s.active !== false)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    if (selectedCategoryId === 'ALL') return base;
    return base.filter((s) => s.categoryId === selectedCategoryId);
  }, [masterSubcategories, selectedCategoryId]);

  const activeMasterItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (masterItems || [])
      .filter((it) => {
        if (it.status !== 'published') return false;
        if (selectedCategoryId !== 'ALL' && it.categoryId !== selectedCategoryId) return false;
        if (selectedSubcategoryId !== 'ALL' && it.subcategoryId !== selectedSubcategoryId) {
          return false;
        }
        if (q) {
          const hay = `${it.title} ${it.shortDescription} ${it.tags.join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [masterItems, selectedCategoryId, selectedSubcategoryId, searchQuery]);

  // Legacy items fallback when rendered without masterItems
  const visibleItems = useMemo(() => {
    const activeOnly = page.items.filter((it) => it.active !== false);
    if (selectedCategory === 'ALL') return activeOnly;
    return activeOnly.filter((it) => it.category === selectedCategory);
  }, [page.items, selectedCategory]);

  const categories = useMemo(() => {
    const set = new Set<string>(page.categories || []);
    page.items.forEach((it) => {
      if (it.active !== false && it.category) set.add(it.category);
    });
    return Array.from(set);
  }, [page.categories, page.items]);

  const bgStyle = useMemo(() => getCustomPageBackgroundStyle(page), [page]);
  const btnStyle = useMemo(() => getCustomPageButtonInlineStyle(page), [page]);

  const scaleClasses = useMemo(() => {
    if (page.fontSizeScale === 'compact') {
      return {
        h1: 'text-2xl md:text-3xl',
        sub: 'text-xs md:text-sm',
        cardTitle: 'text-base',
        price: 'text-lg',
      };
    }
    if (page.fontSizeScale === 'large') {
      return {
        h1: 'text-4xl md:text-5xl',
        sub: 'text-base md:text-lg',
        cardTitle: 'text-xl',
        price: 'text-2xl',
      };
    }
    return {
      h1: 'text-3xl md:text-4xl',
      sub: 'text-sm md:text-base',
      cardTitle: 'text-lg',
      price: 'text-xl',
    };
  }, [page.fontSizeScale]);

  const bannerHeightClass =
    page.bannerHeight === 'compact'
      ? 'min-h-[190px] py-8'
      : page.bannerHeight === 'tall'
        ? 'min-h-[340px] py-14'
        : 'min-h-[250px] py-11';

  const getCategoryName = (categoryId: string) =>
    activeMasterCategories.find((c) => c.id === categoryId)?.name || page.categoryLabel;

  const getSubcategoryName = (subcategoryId: string) =>
    (masterSubcategories || []).find((s) => s.id === subcategoryId)?.name || 'General';

  const handleOpenMasterItem = (item: CatalogueItemDoc) => {
    const catName = getCategoryName(item.categoryId);
    const subName = getSubcategoryName(item.subcategoryId);
    if (onSelectMasterItem) {
      onSelectMasterItem(item, catName, subName);
      return;
    }
    if (onAddToEnquiryBasket) {
      onAddToEnquiryBasket({
        basketItemId: `eb_${item.id}_${Date.now().toString(36)}`,
        catalogueItemId: item.id,
        pageId: item.pageId,
        pageTitle: masterPage?.title || page.title,
        categoryName: catName,
        subcategoryName: subName,
        title: item.title,
        image: item.mainImageUrl,
        basePrice: item.basePrice,
        selectedAddons: [],
        qty: Math.max(1, item.minQty || 1),
        unitPrice: item.basePrice,
        pricingType: item.pricingType,
        unitLabel: formatMasterPricingUnit(item.pricingType, item.unitLabel),
        functionPreference: 'Wedding / Reception',
      });
      showToast(`Added ${item.title} to Event Plan Basket`);
      return;
    }
    setBookingItem({
      id: item.id,
      title: item.title,
      category: catName,
      description: item.shortDescription,
      price: item.basePrice,
      unitLabel: formatMasterPricingUnit(item.pricingType, item.unitLabel),
      qualityGrade: subName,
      imageUrl: item.mainImageUrl,
      ctaLabel: item.ctaLabel || 'Add to Event Plan',
      active: item.status === 'published',
    });
  };

  const handleBookingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingItem) return;
    const trimmedName = customerName.trim();
    const digitsOnly = customerPhone.replace(/\D/g, '');
    const normalizedPhone =
      digitsOnly.length === 12 && digitsOnly.startsWith('91')
        ? digitsOnly.slice(2)
        : digitsOnly;

    if (!trimmedName) {
      setBookingError('Please enter your full name.');
      return;
    }
    if (normalizedPhone.length !== 10) {
      setBookingError('Please enter a valid 10-digit mobile / WhatsApp number.');
      return;
    }
    setBookingError(null);

    if (effectivePreviewMode) {
      showToast('Preview mode: switch to live website to submit real bookings.');
      setBookingItem(null);
      setCustomerName('');
      setCustomerPhone('');
      setEventDate('');
      setGuestCountInput('');
      setVenueName('');
      setCustomerNotes('');
      return;
    }

    const parsedGuests = Math.max(0, Number.parseInt(guestCountInput.trim(), 10) || 0);
    const finalGuests = parsedGuests > 0 ? parsedGuests : 100;
    const finalVenue = venueName.trim() || 'To be finalised with Studio Coordinator';
    const guestNote = parsedGuests > 0 ? `${parsedGuests} guests` : 'Guest count TBC';

    const inquiryId = addBulkInquiry({
      contactName: trimmedName,
      contactPhone: `+91 ${normalizedPhone}`,
      eventType: `${page.title} · ${bookingItem.title}`,
      guestTier: parsedGuests > 0 ? `${parsedGuests} Guests` : 'Custom Studio Setup',
      eventDate: eventDate || new Date().toISOString().slice(0, 10),
      eventTime: '06:00 PM',
      venueType: 'Banquet Hall',
      venue: finalVenue,
      menuMix: [page.buttonLabel, bookingItem.title, bookingItem.qualityGrade],
      guestCountNumber: finalGuests,
      estimatedQuote: bookingItem.price,
      advanceAmount: Math.round(bookingItem.price * 0.25),
      notes: `${page.buttonLabel} > ${bookingItem.title} (${bookingItem.qualityGrade}) · ₹${bookingItem.price.toLocaleString('en-IN')} ${bookingItem.unitLabel} · ${guestNote}${venueName.trim() ? ` · Venue: ${venueName.trim()}` : ''}${customerNotes.trim() ? ` | Note: ${customerNotes.trim()}` : ''}`,
    });
    setSubmittedRef(inquiryId);
    setBookingItem(null);
    setCustomerName('');
    setCustomerPhone('');
    setEventDate('');
    setGuestCountInput('');
    setVenueName('');
    setCustomerNotes('');
    setBookingError(null);
  };

  return (
    <div
      style={bgStyle}
      className={`${effectivePreviewMode ? 'flex flex-col' : 'min-h-[420px] flex flex-col'} rounded-2xl overflow-hidden border border-black/10 transition-colors`}
    >
      {/* Clean Breadcrumb & Back Navigation */}
      {onBackToCatalogue && (
        <div
          className="px-5 md:px-8 py-3 border-b flex flex-wrap items-center justify-between gap-3 backdrop-blur-sm"
          style={{
            borderColor: `${page.primaryColor}18`,
            backgroundColor: 'rgba(255,253,249,0.94)',
          }}
        >
          <nav
            aria-label="Catalogue breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs text-[#6E5B4F] min-w-0"
          >
            <button
              type="button"
              onClick={onBackToCatalogue}
              className="inline-flex items-center gap-1.5 font-semibold text-[#411902] hover:text-[#A5374F] transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>All Collections</span>
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-[#C7B2A5] shrink-0" aria-hidden="true" />
            <button
              type="button"
              onClick={() => {
                setSelectedCategoryId('ALL');
                setSelectedSubcategoryId('ALL');
                setSelectedCategory('ALL');
              }}
              className={`transition-colors cursor-pointer truncate max-w-[200px] sm:max-w-[300px] ${
                selectedCategoryId !== 'ALL' || selectedCategory !== 'ALL'
                  ? 'font-medium text-[#6E5B4F] hover:text-[#411902]'
                  : 'font-semibold text-[#A5374F]'
              }`}
            >
              {page.title}
            </button>
            {selectedCategoryId !== 'ALL' && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-[#C7B2A5] shrink-0" aria-hidden="true" />
                <span className="font-semibold text-[#A5374F] truncate max-w-[180px] sm:max-w-[260px]">
                  {getCategoryName(selectedCategoryId)}
                </span>
              </>
            )}
            {selectedCategoryId === 'ALL' && selectedCategory !== 'ALL' && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-[#C7B2A5] shrink-0" aria-hidden="true" />
                <span className="font-semibold text-[#A5374F] truncate max-w-[180px] sm:max-w-[260px]">
                  {selectedCategory}
                </span>
              </>
            )}
          </nav>

          <button
            type="button"
            onClick={onBackToCatalogue}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] border border-[#D7C2B9] bg-white hover:bg-[#411902] hover:text-[#FFF8F0] hover:border-[#411902] text-xs font-semibold text-[#411902] transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Browse All Collections</span>
          </button>
        </div>
      )}

      {/* Optional Brand Header Bar */}
      {(page.showBrandLogo || page.customHeaderNote || onEditPageClick || onEditBannerClick) && (
        <div
          className="px-5 md:px-8 py-3.5 border-b flex flex-wrap items-center justify-between gap-3 backdrop-blur-sm"
          style={{
            borderColor: `${page.primaryColor}20`,
            backgroundColor: 'rgba(255,255,255,0.72)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            {page.showBrandLogo && (
              <div className="flex items-center gap-2.5">
                {settings.theme.brandLogoUrl ? (
                  <img
                    src={settings.theme.brandLogoUrl}
                    alt="One More Scoop"
                    className="h-8 w-8 rounded-lg object-cover border border-black/10"
                  />
                ) : (
                  <div
                    className="h-8 w-8 rounded-lg flex items-center justify-center text-white font-bold text-xs"
                    style={{ backgroundColor: page.primaryColor }}
                  >
                    OMS
                  </div>
                )}
                <span
                  className="text-sm font-bold tracking-wide whitespace-nowrap"
                  style={{
                    fontFamily: `"${page.displayFont}", serif`,
                    color: page.primaryColor,
                  }}
                >
                  One More Scoop
                </span>
              </div>
            )}
            {page.customHeaderNote && (
              <span
                className="text-xs font-medium opacity-75 truncate"
                style={{ color: page.textColor }}
              >
                {page.showBrandLogo ? '· ' : ''}
                {page.customHeaderNote}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onEditBannerClick && (
              <button
                type="button"
                onClick={onEditBannerClick}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors hover:bg-[#FDF3DC] cursor-pointer"
                style={{
                  borderColor: '#D8B26E',
                  color: '#411902',
                  backgroundColor: '#FFF8F0',
                }}
              >
                <ImagePlus className="w-3.5 h-3.5 text-[#A5374F]" />
                Edit Banner
              </button>
            )}
            {onEditPageClick && (
              <button
                type="button"
                onClick={onEditPageClick}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors hover:opacity-90 cursor-pointer"
                style={{
                  borderColor: `${page.primaryColor}35`,
                  color: page.primaryColor,
                  backgroundColor: 'rgba(255,255,255,0.85)',
                }}
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit in Page Studio
              </button>
            )}
          </div>
        </div>
      )}

      {/* Optional Hero Banner */}
      {page.showBanner ? (
        <div
          className={`${onBackToCatalogue ? 'mx-4 sm:mx-6 mt-4' : 'mx-4 sm:mx-6 mt-4'} relative rounded-2xl overflow-hidden min-h-[180px] sm:min-h-[220px] border border-[#D8B26E]/40 border-b-[#D8B26E]/50 shadow-lg group px-6 sm:px-9 flex items-end ${bannerHeightClass}`}
        >
          {heroBannerSlides.length > 0 &&
            heroBannerSlides.map((slideUrl, sIdx) => {
              const isCurrent = sIdx === activeSlideIdx % heroBannerSlides.length;
              return (
                <img
                  key={`${slideUrl}-${sIdx}`}
                  src={slideUrl}
                  alt={page.title}
                  className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ease-in-out animate-[kenBurns_18s_ease-in-out_infinite_alternate] motion-reduce:animate-none will-change-transform ${
                    isCurrent ? 'opacity-100' : 'opacity-0 pointer-events-none'
                  }`}
                />
              );
            })}
          {/* Fallback brand gradient when no image */}
          {heroBannerSlides.length === 0 && (
            <div
              className="absolute inset-0"
              style={{
                background: `linear-gradient(135deg, ${page.primaryColor} 0%, #160A07 100%)`,
              }}
            />
          )}
          {/* Multi-layered directional espresso-velvet vignette directly driven by overlay slider */}
          {(() => {
            const rawPct = Number.isFinite(Number(page.bannerOverlayOpacity))
              ? Number(page.bannerOverlayOpacity)
              : 42;
            const factor = Math.max(0.1, Math.min(0.9, rawPct / 100));
            return (
              <>
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background: `linear-gradient(90deg, rgba(22,10,7,${Math.min(0.9, factor * 1.15).toFixed(2)}) 0%, rgba(22,10,7,${(factor * 0.52).toFixed(2)}) 48%, rgba(22,10,7,${(factor * 0.08).toFixed(2)}) 100%)`,
                  }}
                  aria-hidden="true"
                />
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background: `linear-gradient(0deg, rgba(22,10,7,${(factor * 0.62).toFixed(2)}) 0%, rgba(22,10,7,0) 58%, rgba(22,10,7,${(factor * 0.14).toFixed(2)}) 100%)`,
                  }}
                  aria-hidden="true"
                />
              </>
            );
          })()}
          {/* Soft champagne-gold ambient radial glow behind text */}
          <div
            className="absolute -left-16 -bottom-12 w-80 h-56 rounded-full bg-[#D8B26E]/15 blur-2xl pointer-events-none"
            aria-hidden="true"
          />
          {/* Delicate light-sweep shimmer */}
          <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
            <div className="oms-banner-shimmer motion-reduce:hidden absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-[#F3D79B]/18 to-transparent" />
          </div>
          {/* Delicate hairline bottom gold accent */}
          <div
            className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#D8B26E]/65 to-transparent pointer-events-none"
            aria-hidden="true"
          />
          {onEditBannerClick && (
            <button
              type="button"
              onClick={onEditBannerClick}
              className="absolute top-3.5 right-4 z-20 inline-flex items-center gap-1.5 bg-black/45 hover:bg-black/65 backdrop-blur-md border border-[#D8B26E]/50 text-[#FAF3E8] px-3.5 py-1.5 rounded-xl text-xs font-semibold shadow-md transition-all cursor-pointer"
            >
              <ImagePlus className="w-3.5 h-3.5 text-[#F3D79B]" />
              Edit Banner
            </button>
          )}
          {heroBannerSlides.length > 1 && (
            <>
              <button
                type="button"
                onClick={() =>
                  setActiveSlideIdx(
                    (prev) => (prev - 1 + heroBannerSlides.length) % heroBannerSlides.length
                  )
                }
                aria-label="Previous banner slide"
                className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-black/40 hover:bg-black/65 backdrop-blur-xs border border-[#D8B26E]/45 text-[#FAF3E8] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setActiveSlideIdx((prev) => (prev + 1) % heroBannerSlides.length)}
                aria-label="Next banner slide"
                className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-black/40 hover:bg-black/65 backdrop-blur-xs border border-[#D8B26E]/45 text-[#FAF3E8] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <div className="absolute bottom-3.5 right-5 z-20 flex items-center gap-1.5">
                {heroBannerSlides.map((_, dotIdx) => {
                  const active = dotIdx === activeSlideIdx % heroBannerSlides.length;
                  return (
                    <button
                      key={dotIdx}
                      type="button"
                      onClick={() => setActiveSlideIdx(dotIdx)}
                      aria-label={`Show banner ${dotIdx + 1}`}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        active
                          ? 'w-6 bg-[#F3D79B] shadow'
                          : 'w-1.5 bg-white/50 hover:bg-white/80'
                      }`}
                    />
                  );
                })}
              </div>
            </>
          )}
          <div className="relative z-10 max-w-3xl text-white">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/35 backdrop-blur-xs border border-[#D8B26E]/35 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#F3D79B] drop-shadow-xs mb-2.5">
              <PageIconDisplay icon={page.icon} sizePx={Math.min(18, page.iconSizePx || 15)} />
              <span>{page.categoryLabel}</span>
            </div>
            <h1
              className={`${scaleClasses.h1} font-bold tracking-tight text-white leading-tight drop-shadow-[0_2px_10px_rgba(0,0,0,0.6)]`}
              style={{ fontFamily: `"${page.displayFont}", serif` }}
            >
              {page.title}
            </h1>
            {page.subtitle && (
              <p
                className={`${scaleClasses.sub} text-[#FAF3E8]/90 mt-2.5 max-w-2xl leading-relaxed drop-shadow-[0_1px_4px_rgba(0,0,0,0.55)]`}
                style={{ fontFamily: `"${page.bodyFont}", sans-serif` }}
              >
                {page.subtitle}
              </p>
            )}
          </div>
        </div>
      ) : (
        <div
          className="px-6 md:px-10 pt-8 pb-6 border-b"
          style={{ borderColor: `${page.primaryColor}1A` }}
        >
          <div
            className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] mb-2"
            style={{ color: page.primaryColor }}
          >
            <PageIconDisplay icon={page.icon} sizePx={Math.min(20, page.iconSizePx || 16)} />
            <span>{page.categoryLabel}</span>
          </div>
          <h1
            className={`${scaleClasses.h1} font-bold tracking-tight leading-tight`}
            style={{
              fontFamily: `"${page.displayFont}", serif`,
              color: page.textColor,
            }}
          >
            {page.title}
          </h1>
          {page.subtitle && (
            <p
              className={`${scaleClasses.sub} opacity-80 mt-2 max-w-2xl leading-relaxed`}
              style={{
                fontFamily: `"${page.bodyFont}", sans-serif`,
                color: page.textColor,
              }}
            >
              {page.subtitle}
            </p>
          )}
        </div>
      )}

      {/* Confirmation Notice after Booking */}
      {submittedRef && (
        <div className="mx-6 md:mx-10 mt-6 p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3 text-emerald-950">
          <div className="flex items-center gap-2.5 text-sm">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>
              Booking request <strong>{submittedRef}</strong> logged with our Event Team.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSubmittedRef(null)}
            className="text-xs font-semibold text-emerald-700 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Category -> Subcategory Filter Row + Showcase Grid */}
      <div className="px-6 md:px-10 py-7 space-y-5">
        {hasMasterHierarchy ? (
          <>
            {/* Search & Level-1 Category Pills */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategoryId('ALL');
                    setSelectedSubcategoryId('ALL');
                  }}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all border cursor-pointer"
                  style={
                    selectedCategoryId === 'ALL'
                      ? {
                          backgroundColor: page.primaryColor,
                          borderColor: page.primaryColor,
                          color: '#FFFFFF',
                        }
                      : {
                          backgroundColor: 'rgba(255,255,255,0.8)',
                          borderColor: `${page.primaryColor}30`,
                          color: page.textColor,
                        }
                  }
                >
                  All ({(masterItems || []).filter((i) => i.status === 'published').length})
                </button>
                {activeMasterCategories.map((cat) => {
                  const active = selectedCategoryId === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setSelectedCategoryId(cat.id);
                        setSelectedSubcategoryId('ALL');
                      }}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all border cursor-pointer"
                      style={
                        active
                          ? {
                              backgroundColor: page.primaryColor,
                              borderColor: page.primaryColor,
                              color: '#FFFFFF',
                            }
                          : {
                              backgroundColor: 'rgba(255,255,255,0.8)',
                              borderColor: `${page.primaryColor}30`,
                              color: page.textColor,
                            }
                      }
                    >
                      {cat.name}
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search in ${page.title}...`}
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-black/15 bg-white/90 text-xs focus:outline-none"
                />
              </div>
            </div>

            {/* Level-2 Subcategory Pills */}
            {activeMasterSubcategories.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pl-1 border-l-2" style={{ borderColor: `${page.primaryColor}45` }}>
                <button
                  type="button"
                  onClick={() => setSelectedSubcategoryId('ALL')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                    selectedSubcategoryId === 'ALL'
                      ? 'bg-stone-800 text-white'
                      : 'bg-white/75 text-stone-700 hover:bg-white border border-black/10'
                  }`}
                >
                  All Subcategories
                </button>
                {activeMasterSubcategories.map((sub) => {
                  const active = selectedSubcategoryId === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setSelectedSubcategoryId(sub.id)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                        active
                          ? 'bg-stone-800 text-white'
                          : 'bg-white/75 text-stone-700 hover:bg-white border border-black/10'
                      }`}
                    >
                      {sub.name}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Master Items Grid */}
            {activeMasterItems.length === 0 ? (
              <div
                className="rounded-xl border border-dashed p-10 text-center"
                style={{
                  borderColor: `${page.primaryColor}35`,
                  backgroundColor: 'rgba(255,255,255,0.65)',
                }}
              >
                <Layers className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm font-semibold">No services match this selection yet.</p>
                <p className="text-xs opacity-70 mt-1">
                  Adjust category/subcategory filters or add items in Create Page Studio.
                </p>
              </div>
            ) : (
              <div
                className={
                  effectivePreviewMode
                    ? 'grid grid-cols-1 sm:grid-cols-2 gap-5'
                    : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6'
                }
              >
                {activeMasterItems.map((item) => {
                  const catName = getCategoryName(item.categoryId);
                  const subName = getSubcategoryName(item.subcategoryId);
                  const unitText = formatMasterPricingUnit(item.pricingType, item.unitLabel);
                  const hasVariantsOrAddons =
                    (item.variants?.filter((v) => v.active).length || 0) > 0 ||
                    (item.addons?.filter((a) => a.active).length || 0) > 0;
                  const galleryCount = new Set(
                    [item.mainImageUrl, ...(item.galleryImages || [])]
                      .map((u) => (typeof u === 'string' ? u.trim() : ''))
                      .filter(Boolean)
                  ).size;

                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl overflow-hidden border flex flex-col justify-between transition-transform hover:-translate-y-0.5 shadow-sm"
                      style={{
                        backgroundColor: page.cardBgColor || '#FFFFFF',
                        borderColor: `${page.primaryColor}20`,
                      }}
                    >
                      <div
                        className="cursor-pointer"
                        onClick={() => handleOpenMasterItem(item)}
                      >
                        <div className="aspect-[16/10] w-full bg-stone-100 overflow-hidden relative">
                          {item.mainImageUrl ? (
                            <img
                              src={item.mainImageUrl}
                              alt={item.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center opacity-45">
                              <PageIconDisplay icon={page.icon} sizePx={36} />
                            </div>
                          )}
                          <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
                            {item.featuredPopular && (
                              <span className="px-2 py-0.5 rounded bg-amber-500 text-white text-[10px] font-bold uppercase tracking-wider shadow-xs">
                                Popular
                              </span>
                            )}
                            {item.availabilityStatus && item.availabilityStatus !== 'available' && (
                              <span className="px-2 py-0.5 rounded bg-stone-900/80 text-white text-[10px] font-semibold capitalize">
                                {item.availabilityStatus.replace('_', ' ')}
                              </span>
                            )}
                          </div>
                          {galleryCount > 1 && (
                            <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/65 text-white text-[10px] font-mono">
                              {galleryCount} photos
                            </span>
                          )}
                        </div>
                        <div className="p-5 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[10.5px] font-bold uppercase tracking-[0.08em]">
                            <span style={{ color: page.primaryColor }}>
                              {catName} · {subName}
                            </span>
                            {hasVariantsOrAddons && (
                              <span className="opacity-70 text-[10px]">Customisable</span>
                            )}
                          </div>
                          <h3
                            className={`${scaleClasses.cardTitle} font-bold leading-snug`}
                            style={{
                              fontFamily: `"${page.displayFont}", serif`,
                              color: page.textColor,
                            }}
                          >
                            {item.title}
                          </h3>
                          {item.shortDescription && (
                            <p
                              className="text-xs opacity-80 leading-relaxed line-clamp-3"
                              style={{
                                fontFamily: `"${page.bodyFont}", sans-serif`,
                                color: page.textColor,
                              }}
                            >
                              {item.shortDescription}
                            </p>
                          )}
                        </div>
                      </div>

                      <div
                        className="px-4 sm:px-5 pb-5 pt-3 border-t flex flex-wrap items-center justify-between gap-2.5"
                        style={{ borderColor: `${page.primaryColor}14` }}
                      >
                        <div className="min-w-0">
                          <div
                            className={`${scaleClasses.price} font-bold tabular-nums`}
                            style={{ color: page.primaryColor }}
                          >
                            {item.pricingType === 'custom_quotation'
                              ? 'On Request'
                              : item.pricingType === 'starting_from'
                                ? `From ₹${item.basePrice.toLocaleString('en-IN')}`
                                : `₹${item.basePrice.toLocaleString('en-IN')}`}
                          </div>
                          <div className="text-[11px] opacity-65">{unitText}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleOpenMasterItem(item)}
                          style={btnStyle}
                          className="px-3.5 py-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-opacity hover:opacity-90 whitespace-nowrap max-w-full shrink-0 cursor-pointer"
                        >
                          {page.showIconOnButton && (
                            <PageIconDisplay
                              icon={page.icon}
                              sizePx={page.iconSizePx || 16}
                            />
                          )}
                          <span>{item.ctaLabel || 'View & Plan'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <>
            {categories.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('ALL')}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all border"
                  style={
                    selectedCategory === 'ALL'
                      ? {
                          backgroundColor: page.primaryColor,
                          borderColor: page.primaryColor,
                          color: '#FFFFFF',
                        }
                      : {
                          backgroundColor: 'rgba(255,255,255,0.75)',
                          borderColor: `${page.primaryColor}30`,
                          color: page.textColor,
                        }
                  }
                >
                  All ({page.items.filter((it) => it.active !== false).length})
                </button>
                {categories.map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all border"
                      style={
                        active
                          ? {
                              backgroundColor: page.primaryColor,
                              borderColor: page.primaryColor,
                              color: '#FFFFFF',
                            }
                          : {
                              backgroundColor: 'rgba(255,255,255,0.75)',
                              borderColor: `${page.primaryColor}30`,
                              color: page.textColor,
                            }
                      }
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            )}

            {visibleItems.length === 0 ? (
              <div
                className="rounded-xl border border-dashed p-10 text-center"
                style={{
                  borderColor: `${page.primaryColor}35`,
                  backgroundColor: 'rgba(255,255,255,0.65)',
                }}
              >
                <Layers className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm font-semibold">No showcase items in this category yet.</p>
                <p className="text-xs opacity-70 mt-1">
                  Add items inside Create Page &amp; Button Studio to display pricing and quality specs.
                </p>
              </div>
            ) : visibleItems.length === 1 ? (
              (() => {
                const item = visibleItems[0];
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl overflow-hidden border grid grid-cols-1 md:grid-cols-12 shadow-sm transition-transform hover:-translate-y-0.5"
                    style={{
                      backgroundColor: page.cardBgColor || '#FFFFFF',
                      borderColor: `${page.primaryColor}20`,
                    }}
                  >
                    <div className="md:col-span-5 aspect-[16/10] md:aspect-auto md:min-h-[240px] w-full bg-stone-100 overflow-hidden relative">
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center opacity-45">
                          <PageIconDisplay icon={page.icon} sizePx={40} />
                        </div>
                      )}
                    </div>
                    <div className="md:col-span-7 flex flex-col justify-between">
                      <div className="p-5 sm:p-6 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[10.5px] font-bold uppercase tracking-[0.1em]">
                          <span style={{ color: page.primaryColor }}>
                            {item.qualityGrade}
                          </span>
                          <span className="opacity-65">{item.category}</span>
                        </div>
                        <h3
                          className={`${scaleClasses.cardTitle} font-bold leading-snug`}
                          style={{
                            fontFamily: `"${page.displayFont}", serif`,
                            color: page.textColor,
                          }}
                        >
                          {item.title}
                        </h3>
                        {item.description && (
                          <p
                            className="text-xs sm:text-sm opacity-80 leading-relaxed"
                            style={{
                              fontFamily: `"${page.bodyFont}", sans-serif`,
                              color: page.textColor,
                            }}
                          >
                            {item.description}
                          </p>
                        )}
                      </div>
                      <div
                        className="px-5 sm:px-6 pb-5 pt-3.5 border-t flex flex-wrap items-center justify-between gap-3"
                        style={{ borderColor: `${page.primaryColor}14` }}
                      >
                        <div className="min-w-0">
                          <div
                            className={`${scaleClasses.price} font-bold tabular-nums`}
                            style={{ color: page.primaryColor }}
                          >
                            ₹{item.price.toLocaleString('en-IN')}
                          </div>
                          <div className="text-[11px] opacity-65">{item.unitLabel}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setBookingItem(item)}
                          style={btnStyle}
                          className="px-4 py-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-opacity hover:opacity-90 whitespace-nowrap max-w-full shrink-0"
                        >
                          {page.showIconOnButton && (
                            <PageIconDisplay
                              icon={page.icon}
                              sizePx={page.iconSizePx || 16}
                            />
                          )}
                          <span>{item.ctaLabel || 'Book Setup'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()
            ) : (
              <div
                className={
                  effectivePreviewMode
                    ? 'grid grid-cols-1 sm:grid-cols-2 gap-5'
                    : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6'
                }
              >
                {visibleItems.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl overflow-hidden border flex flex-col justify-between transition-transform hover:-translate-y-0.5 shadow-sm"
                    style={{
                      backgroundColor: page.cardBgColor || '#FFFFFF',
                      borderColor: `${page.primaryColor}20`,
                    }}
                  >
                    <div>
                      <div className="aspect-[16/10] w-full bg-stone-100 overflow-hidden relative">
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center opacity-45">
                            <PageIconDisplay icon={page.icon} sizePx={36} />
                          </div>
                        )}
                      </div>
                      <div className="p-5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[10.5px] font-bold uppercase tracking-[0.1em]">
                          <span style={{ color: page.primaryColor }}>
                            {item.qualityGrade}
                          </span>
                          <span className="opacity-65">{item.category}</span>
                        </div>
                        <h3
                          className={`${scaleClasses.cardTitle} font-bold leading-snug`}
                          style={{
                            fontFamily: `"${page.displayFont}", serif`,
                            color: page.textColor,
                          }}
                        >
                          {item.title}
                        </h3>
                        {item.description && (
                          <p
                            className="text-xs opacity-80 leading-relaxed line-clamp-3"
                            style={{
                              fontFamily: `"${page.bodyFont}", sans-serif`,
                              color: page.textColor,
                            }}
                          >
                            {item.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div
                      className="px-4 sm:px-5 pb-5 pt-3 border-t flex flex-wrap items-center justify-between gap-2.5"
                      style={{ borderColor: `${page.primaryColor}14` }}
                    >
                      <div className="min-w-0">
                        <div
                          className={`${scaleClasses.price} font-bold tabular-nums`}
                          style={{ color: page.primaryColor }}
                        >
                          ₹{item.price.toLocaleString('en-IN')}
                        </div>
                        <div className="text-[11px] opacity-65">{item.unitLabel}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setBookingItem(item)}
                        style={btnStyle}
                        className="px-3.5 py-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-opacity hover:opacity-90 whitespace-nowrap max-w-full shrink-0"
                      >
                        {page.showIconOnButton && (
                          <PageIconDisplay
                            icon={page.icon}
                            sizePx={page.iconSizePx || 16}
                          />
                        )}
                        <span>{item.ctaLabel || 'Book Setup'}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Booking Modal Fallback */}
      {bookingItem && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleBookingSubmit}
            className="w-full max-w-md bg-white text-stone-900 rounded-2xl shadow-2xl border border-stone-200 overflow-hidden max-h-[92vh] flex flex-col"
          >
            <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between bg-stone-50 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-4 h-4 text-[#411902] shrink-0" />
                <h4 className="font-bold text-sm text-[#411902] truncate">
                  Book: {bookingItem.title}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => {
                  setBookingItem(null);
                  setBookingError(null);
                }}
                className="p-1 rounded-lg text-stone-500 hover:bg-stone-200 cursor-pointer shrink-0"
                aria-label="Close booking form"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 text-sm overflow-y-auto flex-1 min-h-0">
              {effectivePreviewMode && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] font-medium text-amber-900">
                  Admin Preview Mode — submitting here will not create a real customer booking.
                </div>
              )}

              <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-amber-900 truncate">
                    {bookingItem.qualityGrade}
                  </div>
                  <div className="text-xs text-stone-700">{bookingItem.unitLabel}</div>
                </div>
                <div className="text-lg font-bold text-[#411902] tabular-nums shrink-0">
                  ₹{bookingItem.price.toLocaleString('en-IN')}
                </div>
              </div>

              {bookingError && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-medium text-rose-800">
                  {bookingError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Your Full Name *
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => {
                      setCustomerName(e.target.value);
                      if (bookingError) setBookingError(null);
                    }}
                    placeholder="e.g., Rajesh Tiwari"
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#411902]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Phone / WhatsApp * (10 digits)
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
                    <input
                      type="tel"
                      required
                      inputMode="tel"
                      value={customerPhone}
                      onChange={(e) => {
                        setCustomerPhone(e.target.value);
                        if (bookingError) setBookingError(null);
                      }}
                      placeholder="10-digit mobile number"
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#411902]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Event Date
                  </label>
                  <input
                    type="date"
                    min={new Date().toISOString().slice(0, 10)}
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#411902]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Expected Guests (Optional)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    inputMode="numeric"
                    value={guestCountInput}
                    onChange={(e) => setGuestCountInput(e.target.value)}
                    placeholder="e.g., 250"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#411902]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Venue / Area (Optional)
                  </label>
                  <input
                    type="text"
                    value={venueName}
                    onChange={(e) => setVenueName(e.target.value)}
                    placeholder="e.g., Hotel / Lawn name"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#411902]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Customization Note (Optional)
                </label>
                <textarea
                  rows={3}
                  value={customerNotes}
                  onChange={(e) => setCustomerNotes(e.target.value)}
                  placeholder="Preferred colour theme, timing, or special requests..."
                  className="w-full min-h-[82px] resize-y px-3 py-2 rounded-lg border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#411902]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setBookingItem(null);
                    setBookingError(null);
                  }}
                  className="px-4 py-2 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#411902] hover:bg-[#5B2606] text-[#FFF8F0] text-xs font-bold shadow-sm transition-colors cursor-pointer"
                >
                  Send Booking Request
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
