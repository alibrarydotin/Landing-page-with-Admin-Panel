import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Edit3,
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
import { CollectionHeroBanner } from './common/CollectionHeroBanner';
import {
  getCustomPageBackgroundStyle,
  getCustomPageButtonInlineStyle,
} from '../utils/customPages';
import { resolveVersionedImageUrl } from '../utils/smartCloudDedupe';
import {
  resolveUniqueItemImageUrl,
  resolveUniquePageBannerUrl,
} from '../utils/catalogueImageFallbacks';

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

  const pageUpdatedMs = useMemo(() => {
    const t = Date.parse(page.updatedAtIso || '');
    return Number.isFinite(t) ? t : 0;
  }, [page.updatedAtIso]);

  const masterUpdatedMs = useMemo(() => {
    const t = Date.parse(masterPage?.updatedAtIso || '');
    return Number.isFinite(t) ? t : 0;
  }, [masterPage?.updatedAtIso]);

  const preferPageOverMaster = !masterPage || pageUpdatedMs >= masterUpdatedMs;

  const effectiveBannerUrl = useMemo(() => {
    const chosenRaw = !masterPage
      ? page.bannerImageUrl || ''
      : pageUpdatedMs > masterUpdatedMs
      ? page.bannerImageUrl ?? ''
      : masterUpdatedMs > pageUpdatedMs
      ? masterPage.bannerImageUrl ?? ''
      : page.bannerImageUrl ?? masterPage.bannerImageUrl ?? '';
    return resolveUniquePageBannerUrl({
      id: masterPage?.id || page.id,
      slug: masterPage?.slug || page.slug,
      pageCode: masterPage?.pageCode || '',
      bannerImageUrl: chosenRaw,
    });
  }, [masterPage, masterUpdatedMs, page.bannerImageUrl, page.id, page.slug, pageUpdatedMs]);

  const effectiveBannerUpdatedAt = preferPageOverMaster
    ? page.updatedAtIso || masterPage?.updatedAtIso
    : masterPage?.updatedAtIso || page.updatedAtIso;

  const effectiveAdditionalBanners = useMemo(() => {
    const masterExtras = Array.isArray(masterPage?.additionalBannerUrls)
      ? masterPage.additionalBannerUrls
      : undefined;
    const pageExtras = Array.isArray(page.additionalBannerUrls)
      ? page.additionalBannerUrls
      : undefined;
    if (!masterPage) return pageExtras || [];
    if (pageUpdatedMs > masterUpdatedMs) {
      return pageExtras ?? masterExtras ?? [];
    }
    if (masterUpdatedMs > pageUpdatedMs) {
      return masterExtras ?? pageExtras ?? [];
    }
    return (pageExtras && pageExtras.length > 0 ? pageExtras : masterExtras) || [];
  }, [masterPage, masterUpdatedMs, page.additionalBannerUrls, pageUpdatedMs]);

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

  const masterItemImageMap = useMemo(() => {
    const used = new Set<string>();
    const map = new Map<string, string>();
    const pageRef = {
      id: masterPage?.id || page.id,
      slug: masterPage?.slug || page.slug,
      pageCode: masterPage?.pageCode || '',
      bannerImageUrl: effectiveBannerUrl,
    };
    activeMasterItems.forEach((it) => {
      map.set(it.id, resolveUniqueItemImageUrl(it, pageRef, used));
    });
    return map;
  }, [activeMasterItems, effectiveBannerUrl, masterPage?.id, masterPage?.pageCode, masterPage?.slug, page.id, page.slug]);

  const legacyItemImageMap = useMemo(() => {
    const used = new Set<string>();
    const map = new Map<string, string>();
    const pageRef = {
      id: masterPage?.id || page.id,
      slug: masterPage?.slug || page.slug,
      pageCode: masterPage?.pageCode || '',
      bannerImageUrl: effectiveBannerUrl,
    };
    visibleItems.forEach((it) => {
      map.set(
        it.id,
        resolveUniqueItemImageUrl(
          {
            id: it.id,
            skuCode: it.id,
            mainImageUrl: it.imageUrl || '',
            pageId: page.id,
            title: it.title,
          },
          pageRef,
          used
        )
      );
    });
    return map;
  }, [visibleItems, effectiveBannerUrl, masterPage?.id, masterPage?.pageCode, masterPage?.slug, page.id, page.slug]);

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

  const bannerCategoryCount = hasMasterHierarchy
    ? activeMasterCategories.length
    : categories.length;
  const bannerServiceCount = hasMasterHierarchy
    ? (masterItems || []).filter((it) => it.status === 'published').length
    : page.items.filter((it) => it.active !== false).length;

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
      className={`${effectivePreviewMode ? 'flex flex-col' : 'min-h-[420px] flex flex-col'} rounded-none md:rounded-2xl overflow-hidden border-0 md:border md:border-black/10 transition-colors`}
    >
      {/* Clean Breadcrumb & Back Navigation */}
      {onBackToCatalogue && (
        <div
          className="px-4 md:px-8 py-2.5 md:py-3 border-b flex items-center justify-between gap-3 backdrop-blur-sm overflow-x-auto no-scrollbar"
          style={{
            borderColor: `${page.primaryColor}18`,
            backgroundColor: 'rgba(255,253,249,0.96)',
          }}
        >
          <nav
            aria-label="Catalogue breadcrumb"
            className="flex flex-nowrap items-center gap-1.5 text-xs text-[#6E5B4F] min-w-0 whitespace-nowrap"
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
      {(page.showBrandLogo || page.customHeaderNote || onEditPageClick || (!page.showBanner && onEditBannerClick)) && (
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
                    src={resolveVersionedImageUrl(settings.theme.brandLogoUrl)}
                    alt="One More Scoop"
                    className="h-8 w-auto max-w-[96px] rounded-md object-contain border border-black/10 bg-white p-0.5 shrink-0"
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
            {!page.showBanner && onEditBannerClick && (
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
                <Edit3 className="w-3.5 h-3.5 text-[#A5374F]" />
                Change Banner Image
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

      {/* Unified Luxury Hero Banner */}
      {page.showBanner ? (
        <CollectionHeroBanner
          pageKey={page.id}
          updatedAtKey={effectiveBannerUpdatedAt}
          title={page.title}
          subtitle={page.subtitle}
          categoryLabel={page.categoryLabel}
          icon={page.icon}
          iconSizePx={page.iconSizePx}
          bannerImageUrl={effectiveBannerUrl}
          additionalBannerUrls={effectiveAdditionalBanners}
          bannerHeight={page.bannerHeight}
          bannerOverlayOpacity={page.bannerOverlayOpacity}
          primaryColor={page.primaryColor}
          displayFont={page.displayFont}
          bodyFont={page.bodyFont}
          titleClassName={scaleClasses.h1}
          subtitleClassName={scaleClasses.sub}
          categoryCount={bannerCategoryCount}
          serviceCount={bannerServiceCount}
          onChangeBannerClick={onEditBannerClick}
        />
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
      <div className="px-4 md:px-10 py-5 md:py-7 space-y-5">
        {hasMasterHierarchy ? (
          <>
            {/* Search & Level-1 Category Pills */}
            <div className="flex flex-col md:flex-row md:flex-wrap md:items-center md:justify-between gap-3">
              <div className="flex flex-nowrap md:flex-wrap items-center gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 pb-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategoryId('ALL');
                    setSelectedSubcategoryId('ALL');
                  }}
                  className="shrink-0 whitespace-nowrap min-h-[40px] md:min-h-0 px-4 md:px-3.5 py-2 md:py-1.5 rounded-full md:rounded-lg text-xs font-semibold transition-all border cursor-pointer"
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
                      className="shrink-0 whitespace-nowrap min-h-[40px] md:min-h-0 px-4 md:px-3.5 py-2 md:py-1.5 rounded-full md:rounded-lg text-xs font-semibold transition-all border cursor-pointer"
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
              <div className="flex flex-nowrap md:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 md:pl-2 md:border-l-2 pb-1" style={{ borderColor: `${page.primaryColor}45` }}>
                <button
                  type="button"
                  onClick={() => setSelectedSubcategoryId('ALL')}
                  className={`shrink-0 whitespace-nowrap min-h-[36px] md:min-h-0 px-3 md:px-2.5 py-1.5 md:py-1 rounded-full md:rounded-md text-[11px] font-semibold transition cursor-pointer ${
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
                      className={`shrink-0 whitespace-nowrap min-h-[36px] md:min-h-0 px-3 md:px-2.5 py-1.5 md:py-1 rounded-full md:rounded-md text-[11px] font-semibold transition cursor-pointer ${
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
                          {(() => {
                            const resolvedThumb =
                              masterItemImageMap.get(item.id) || item.mainImageUrl;
                            return resolvedThumb ? (
                              <img
                                src={resolveVersionedImageUrl(resolvedThumb, item.updatedAtIso)}
                                alt={item.title}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center opacity-45">
                                <PageIconDisplay icon={page.icon} sizePx={36} />
                              </div>
                            );
                          })()}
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
                          className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 sm:px-3.5 py-2.5 sm:py-2 text-sm sm:text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-opacity hover:opacity-90 whitespace-nowrap max-w-full shrink-0 cursor-pointer"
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
              <div className="flex flex-nowrap md:flex-wrap items-center gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('ALL')}
                  className="shrink-0 whitespace-nowrap min-h-[40px] md:min-h-0 px-4 md:px-3.5 py-2 md:py-1.5 rounded-full md:rounded-lg text-xs font-semibold transition-all border cursor-pointer"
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
                      className="shrink-0 whitespace-nowrap min-h-[40px] md:min-h-0 px-4 md:px-3.5 py-2 md:py-1.5 rounded-full md:rounded-lg text-xs font-semibold transition-all border cursor-pointer"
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
                      {(() => {
                        const resolvedThumb = legacyItemImageMap.get(item.id) || item.imageUrl;
                        return resolvedThumb ? (
                          <img
                            src={resolveVersionedImageUrl(resolvedThumb, page.updatedAtIso)}
                            alt={item.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center opacity-45">
                            <PageIconDisplay icon={page.icon} sizePx={40} />
                          </div>
                        );
                      })()}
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
                        {(() => {
                          const resolvedThumb = legacyItemImageMap.get(item.id) || item.imageUrl;
                          return resolvedThumb ? (
                            <img
                              src={resolveVersionedImageUrl(resolvedThumb, page.updatedAtIso)}
                              alt={item.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center opacity-45">
                              <PageIconDisplay icon={page.icon} sizePx={36} />
                            </div>
                          );
                        })()}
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

      {/* Booking Modal Fallback (Native bottom sheet on mobile) */}
      {bookingItem && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end md:items-center justify-center p-0 md:p-4">
          <form
            onSubmit={handleBookingSubmit}
            className="w-full max-w-md bg-white text-stone-900 rounded-t-3xl md:rounded-2xl shadow-2xl border-t md:border border-stone-200 overflow-hidden max-h-[90vh] md:max-h-[92vh] flex flex-col oms-safe-bottom"
          >
            <div className="md:hidden w-10 h-1.5 rounded-full bg-stone-300 mx-auto mt-2.5 mb-0.5 shrink-0" aria-hidden="true" />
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
